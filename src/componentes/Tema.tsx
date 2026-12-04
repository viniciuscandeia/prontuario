import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Icone } from './Icone'

// Segue o sistema; o botão grava uma escolha manual (não clínica) no localStorage. O logout apaga.
const CHAVE = 'prontuario:tema'
const mq = () => window.matchMedia('(prefers-color-scheme: dark)')

const Ctx = createContext<{ escuro: boolean; alternar: () => void }>({ escuro: false, alternar: () => {} })
export const useTema = () => useContext(Ctx)

export function TemaProvider({ children }: { children: ReactNode }) {
  const [sistema, setSistema] = useState(() => mq().matches)
  const [manual, setManual] = useState<string | null>(() => localStorage.getItem(CHAVE))
  useEffect(() => {
    const m = mq()
    const f = () => setSistema(m.matches)
    m.addEventListener('change', f)
    // O logout limpa a chave; reler ao trocar de aba ou voltar.
    const ler = () => setManual(localStorage.getItem(CHAVE))
    window.addEventListener('storage', ler)
    window.addEventListener('focus', ler)
    return () => {
      m.removeEventListener('change', f)
      window.removeEventListener('storage', ler)
      window.removeEventListener('focus', ler)
    }
  }, [])
  const escuro = manual ? manual === 'escuro' : sistema
  const alternar = () => {
    const v = escuro ? 'claro' : 'escuro'
    localStorage.setItem(CHAVE, v)
    setManual(v)
  }
  return (
    <Ctx.Provider value={{ escuro, alternar }}>
      <div className={`app ${escuro ? 't-dark' : 't-light'}`}>{children}</div>
    </Ctx.Provider>
  )
}

export function BotaoTema({ comTexto }: { comTexto?: 'sempre' | 'largo' }) {
  const { escuro, alternar } = useTema()
  const rotulo = escuro ? 'Usar tema claro' : 'Usar tema escuro'
  return (
    <button type="button" className="theme-btn" onClick={alternar} aria-label={comTexto === 'sempre' ? undefined : rotulo}>
      <Icone nome={escuro ? 'sol' : 'lua'} />
      {comTexto === 'sempre' ? rotulo : <span className="profile-text">{rotulo}</span>}
    </button>
  )
}
