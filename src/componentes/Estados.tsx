import { useEffect, useRef, type ReactNode } from 'react'
import { traduzirErro } from '../lib/regras'
import { Icone } from './Icone'

/**
 * h1 da tela. Ao montar (= ao navegar), recebe o foco e dá nome à aba, como o afterNav do protótipo.
 * Mantém o mesmo elemento entre carregando e carregado, para não roubar o foco duas vezes.
 */
export function Titulo({ children, className = 'title serif', aba }: { children: ReactNode; className?: string; aba?: string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    ref.current?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    // `aba`: título fixo quando o h1 traz dado de paciente (o histórico do navegador grava títulos em disco).
    const t = aba ?? ref.current?.textContent?.replace(/\s+/g, ' ').trim()
    if (t) document.title = `${t} — Consultório`
  })
  return (
    <h1 ref={ref} className={className} tabIndex={-1}>
      {children}
    </h1>
  )
}

export function Carregando({ linhas = 3, rotulo = 'Carregando…' }: { linhas?: number; rotulo?: string }) {
  return (
    <div className="loading" role="status" aria-label={rotulo}>
      {Array.from({ length: linhas }, (_, i) => (
        <span key={i} className="skeleton" aria-hidden="true" style={{ width: `${90 - i * 15}%` }} />
      ))}
    </div>
  )
}

/** Falha de carga com botão de tentar de novo. Em seção, é o estado "parcial": o resto da tela segue. */
export function Erro({ erro, tentar, oque = 'os dados' }: { erro: unknown; tentar?: () => void; oque?: string }) {
  const t = traduzirErro(erro)
  return (
    <div className="alert" role="alert">
      <p className="h3 m0 pend-head">
        <Icone nome="info" />
        Não foi possível carregar {oque}.
      </p>
      <p className="m0">{t.mensagem}</p>
      {tentar && (
        <button type="button" className="btn btn-ghost self-start" onClick={tentar}>
          Tentar de novo
        </button>
      )}
    </div>
  )
}

/** Carregando / erro / conteúdo para um conjunto de queries. */
export function Estado(props: {
  q: { isPending: boolean; error: unknown; refetch: () => unknown }[]
  oque?: string
  linhas?: number
  children: () => ReactNode
}) {
  const erro = props.q.find((x) => x.error)
  if (erro) return <Erro erro={erro.error} oque={props.oque} tentar={() => props.q.forEach((x) => x.error && x.refetch())} />
  if (props.q.some((x) => x.isPending)) return <Carregando linhas={props.linhas} />
  return <>{props.children()}</>
}
