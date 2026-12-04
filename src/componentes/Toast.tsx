import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { Icone } from './Icone'

type Avisar = (mensagem: string, desfazer?: () => void) => void
const Ctx = createContext<Avisar>(() => {})
export const useAviso = () => useContext(Ctx)

/** Toast do protótipo: 5 s (10 s com Desfazer), pausa com mouse ou foco, região viva sempre presente. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [aviso, setAviso] = useState<{ msg: string; desfazer?: () => void } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const dur = useRef(5000)

  const armar = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setAviso(null), dur.current)
  }, [])

  const avisar = useCallback<Avisar>(
    (msg, desfazer) => {
      dur.current = desfazer ? 10000 : 5000
      setAviso({ msg, desfazer })
      armar()
    },
    [armar],
  )

  const fechar = () => {
    clearTimeout(timer.current)
    setAviso(null)
    document.getElementById('conteudo')?.focus()
  }
  const segurar = () => clearTimeout(timer.current)

  return (
    <Ctx.Provider value={avisar}>
      {children}
      <div role="status" aria-live="polite">
        {aviso && (
          <p className="toast" onMouseEnter={segurar} onMouseLeave={armar} onFocus={segurar} onBlur={armar}>
            <span>{aviso.msg}</span>
            {aviso.desfazer && (
              <button
                type="button"
                className="toast-act"
                onClick={() => {
                  const f = aviso.desfazer
                  setAviso(null)
                  f?.()
                }}
              >
                Desfazer
              </button>
            )}
            <button type="button" className="toast-act toast-x" aria-label="Fechar aviso" onClick={fechar}>
              <Icone nome="x" p />
            </button>
          </p>
        )}
      </div>
    </Ctx.Provider>
  )
}
