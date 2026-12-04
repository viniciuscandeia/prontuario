import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Icone } from './Icone'

// Padrão: tema claro. O botão grava a escolha (não clínica) no localStorage. O logout apaga.
const CHAVE = 'prontuario:tema'

const Ctx = createContext<{ escuro: boolean; alternar: (de?: Element) => void }>({ escuro: false, alternar: () => {} })
export const useTema = () => useContext(Ctx)

export function TemaProvider({ children }: { children: ReactNode }) {
  const [manual, setManual] = useState<string | null>(() => localStorage.getItem(CHAVE))
  useEffect(() => {
    // O logout limpa a chave; reler ao trocar de aba ou voltar.
    const ler = () => setManual(localStorage.getItem(CHAVE))
    window.addEventListener('storage', ler)
    window.addEventListener('focus', ler)
    return () => {
      window.removeEventListener('storage', ler)
      window.removeEventListener('focus', ler)
    }
  }, [])
  const escuro = manual === 'escuro'
  /** Revelação circular a partir do botão (View Transitions); sem suporte ou com movimento reduzido, troca direta. */
  const alternar = (de?: Element) => {
    const v = escuro ? 'claro' : 'escuro'
    const aplicar = () => {
      localStorage.setItem(CHAVE, v)
      flushSync(() => setManual(v))
    }
    if (!de || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return aplicar()
    const r = de.getBoundingClientRect()
    const x = r.left + r.width / 2
    const y = r.top + r.height / 2
    const fim = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
    document
      .startViewTransition(aplicar)
      .ready.then(() =>
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${fim}px at ${x}px ${y}px)`] },
          { duration: 550, easing: 'cubic-bezier(0.2,0,0,1)', pseudoElement: '::view-transition-new(root)' },
        ),
      )
      .catch(() => {}) // transição abortada (aba oculta): o tema já foi aplicado, só sem animação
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
    <button type="button" className="theme-btn" onClick={(e) => alternar(e.currentTarget)} aria-label={comTexto === 'sempre' ? undefined : rotulo}>
      <Icone nome={escuro ? 'sol' : 'lua'} />
      {comTexto === 'sempre' ? rotulo : <span className="profile-text">{rotulo}</span>}
    </button>
  )
}
