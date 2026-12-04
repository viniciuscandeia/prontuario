import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { Carregando } from '../componentes/Estados'
import { api, type Conta } from '../lib/api'
import { destinoGuarda } from '../lib/regras'

export const INATIVIDADE_MS = 15 * 60 * 1000
const ATIVIDADE = 'prontuario:atividade'
export const EVENTO_RECONFERIR = 'prontuario:reconferir'

interface Auth {
  conta: Conta | null
  carregando: boolean
  recarregar: () => Promise<Conta | null>
  sair: (motivo?: 'inatividade') => Promise<void>
}
const Ctx = createContext<Auth | null>(null)
export function useAuth() {
  const a = useContext(Ctx)
  if (!a) throw new Error('useAuth fora do AuthProvider')
  return a
}

/** Apaga tudo do app nos dois storages, sem tocar em chaves de outros sites da mesma origem. */
export function limparStorage() {
  for (const s of [sessionStorage, localStorage])
    for (const k of Object.keys(s)) if (k.startsWith('sb-') || k.startsWith('prontuario:')) s.removeItem(k)
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [conta, setConta] = useState<Conta | null>(null)
  const [carregando, setCarregando] = useState(true)

  const recarregar = useCallback(
    () =>
      api.auth
        .conta()
        .catch(() => null)
        .then((c) => {
          setConta(c)
          setCarregando(false)
          return c
        }),
    [],
  )

  const sair = useCallback(
    async (motivo?: 'inatividade') => {
      await api.auth.sair().catch(() => {})
      qc.clear()
      limparStorage()
      setConta(null)
      navigate('/entrar', { replace: true, state: motivo ? { motivo } : undefined })
    },
    [qc, navigate],
  )

  useEffect(() => {
    void recarregar()
    const parar = api.auth.aoMudar(() => void recarregar())
    const reconferir = () => void recarregar()
    window.addEventListener(EVENTO_RECONFERIR, reconferir)
    return () => {
      parar()
      window.removeEventListener(EVENTO_RECONFERIR, reconferir)
    }
  }, [recarregar])

  useInatividade(conta !== null, sair)

  return <Ctx.Provider value={{ conta, carregando, recarregar, sair }}>{children}</Ctx.Provider>
}

/**
 * Logout após 15 min sem interação. Guarda o último toque no sessionStorage e confere ao voltar à aba,
 * ao focar e a cada 30 s: um setTimeout sozinho fica suspenso com o iPad dormindo.
 */
function useInatividade(ativo: boolean, sair: (m: 'inatividade') => Promise<void>) {
  const ultimoGravado = useRef(0)
  useEffect(() => {
    if (!ativo) return
    const marcar = () => {
      const agora = Date.now()
      if (agora - ultimoGravado.current < 5000) return
      ultimoGravado.current = agora
      sessionStorage.setItem(ATIVIDADE, String(agora))
    }
    const conferir = () => {
      const ultimo = Number(sessionStorage.getItem(ATIVIDADE) ?? Date.now())
      if (Date.now() - ultimo >= INATIVIDADE_MS) void sair('inatividade')
    }
    if (!sessionStorage.getItem(ATIVIDADE)) marcar()
    conferir()
    const eventos = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'input'] as const
    eventos.forEach((e) => window.addEventListener(e, marcar, { passive: true }))
    const vis = () => document.visibilityState === 'visible' && conferir()
    document.addEventListener('visibilitychange', vis)
    window.addEventListener('focus', conferir)
    const t = setInterval(conferir, 30000)
    return () => {
      eventos.forEach((e) => window.removeEventListener(e, marcar))
      document.removeEventListener('visibilitychange', vis)
      window.removeEventListener('focus', conferir)
      clearInterval(t)
    }
  }, [ativo, sair])
}

/** Guarda das telas clínicas: exige sessão em aal2 (MFA). */
export function Guarda() {
  const { conta, carregando } = useAuth()
  const loc = useLocation()
  if (carregando)
    return (
      <main className="login">
        <Carregando rotulo="Conferindo a sessão…" />
      </main>
    )
  const destino = destinoGuarda(conta?.garantia ?? null)
  if (destino === 'entrar') return <Navigate to="/entrar" replace state={{ de: loc.pathname }} />
  if (destino) return <Navigate to="/mfa" replace state={{ de: loc.pathname }} />
  return <Outlet />
}

/** Telas de entrada: quem já está em aal2 vai para o painel. */
export function SoDeslogado() {
  const { conta, carregando } = useAuth()
  if (carregando) return null
  if (conta?.garantia.aal === 'aal2') return <Navigate to="/" replace />
  return <Outlet />
}
