import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { Carregando, Titulo } from '../componentes/Estados'
import { api, type Conta } from '../lib/api'

export const INATIVIDADE_MS = 15 * 60 * 1000
const ATIVIDADE = 'prontuario:atividade'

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

/** Apaga as chaves do app (sessão incluída) nos dois storages, sem tocar em chaves de outros apps. */
export function limparStorage() {
  for (const s of [sessionStorage, localStorage])
    for (const k of Object.keys(s)) if (k.startsWith(api.storageKey) || k.startsWith('prontuario:')) s.removeItem(k)
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [conta, setConta] = useState<Conta | null>(null)
  const [carregando, setCarregando] = useState(true)
  // undefined = ainda não se sabe quem está na aba (primeira leitura).
  const usuarioAnterior = useRef<string | null | undefined>(undefined)

  const recarregar = useCallback(
    () =>
      api.auth
        .conta()
        .catch(() => null)
        .then((c) => {
          const antes = usuarioAnterior.current
          const agora = c?.usuarioId ?? null
          // Saiu alguém (inclusive saída forçada, como token revogado): dados dele não ficam na aba.
          // Nunca na primeira leitura nem de ninguém para alguém, senão o reload derrubaria a sessão.
          if (antes && antes !== agora) {
            qc.clear()
            if (agora === null) limparStorage()
            else for (const k of Object.keys(sessionStorage)) if (k.startsWith('prontuario:')) sessionStorage.removeItem(k)
          }
          usuarioAnterior.current = agora
          setConta(c)
          setCarregando(false)
          return c
        }),
    [qc],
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
    return api.auth.aoMudar(() => void recarregar())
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

/** Guarda das telas clínicas: exige sessão e vínculo com clínica no JWT (sem MFA, docs/plano.md de 2026-12-04). */
export function Guarda() {
  const { conta, carregando, sair } = useAuth()
  const loc = useLocation()
  if (carregando)
    return (
      <main className="login">
        <Carregando rotulo="Conferindo a sessão…" />
      </main>
    )
  if (!conta) return <Navigate to="/entrar" replace state={{ de: loc.pathname }} />
  if (!conta.clinicaId)
    return (
      <main className="login" id="conteudo">
        <div className="login-card">
          <Titulo>Conta sem clínica</Titulo>
          <p className="lead">
            Sua conta ainda não está ligada a uma clínica. Peça um convite a quem administra o consultório e entre de novo depois de aceitar.
          </p>
          <button type="button" className="btn btn-primary btn-block" onClick={() => void sair()}>
            Sair
          </button>
        </div>
      </main>
    )
  return <Outlet />
}

/** Telas de entrada: quem já tem sessão vai para o painel. */
export function SoDeslogado() {
  const { conta, carregando } = useAuth()
  if (carregando) return null
  if (conta) return <Navigate to="/" replace />
  return <Outlet />
}
