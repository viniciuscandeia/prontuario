import type { ReactNode } from 'react'
import { Icone } from './Icone'

export interface AriaCampo {
  id: string
  'aria-describedby'?: string
  'aria-invalid'?: true
}

/** Mensagem de erro do campo. A região com role="alert" existe sempre, para o leitor anunciar ao aparecer. */
export function ErroCampo({ id, erro }: { id: string; erro?: string }) {
  return (
    <div id={id} role="alert">
      {erro && (
        <p className="field-error">
          <Icone nome="info" p />
          {erro}
        </p>
      )}
    </div>
  )
}

/** Rótulo, dica e erro ligados ao controle por id (formulários do protótipo). */
export function Campo(props: {
  id: string
  rotulo: ReactNode
  dica?: ReactNode
  erro?: string
  opcional?: boolean
  className?: string
  children: (a: AriaCampo) => ReactNode
}) {
  const { id, rotulo, dica, erro, opcional, className, children } = props
  const dicaId = dica ? `${id}-h` : undefined
  const erroId = `${id}-e`
  return (
    <div className={className ?? 'field'}>
      <label className="label" htmlFor={id}>
        {rotulo} {opcional && <span className="meta">(opcional)</span>}
      </label>
      {dica && (
        <p className="hint" id={dicaId}>
          {dica}
        </p>
      )}
      {children({
        id,
        'aria-describedby': [dicaId, erroId].filter(Boolean).join(' '),
        'aria-invalid': erro ? true : undefined,
      })}
      <ErroCampo id={erroId} erro={erro} />
    </div>
  )
}

export const OPCOES_TIPO = [
  ['crianca', 'A criança ou o adolescente'],
  ['resp', 'Os responsáveis'],
  ['familia', 'A família'],
  ['escola', 'A escola'],
] as const

export const DURACOES = [30, 45, 50, 60] as const

/** Foca o controle do primeiro campo com erro (id = prefixo + campo). */
export function focar(id: string | null) {
  if (id) setTimeout(() => document.getElementById(id)?.focus(), 0)
}
