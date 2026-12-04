import { useEffect, useRef } from 'react'
import type { CodigoInstrumento, DataISO } from '../lib/contrato'
import { ddmm, diasEntre } from '../lib/datas'
import { faixa, INSTRUMENTOS } from '../lib/instrumentos'

/** Linha de pontuação ao longo do tempo (geometria do protótipo: viewBox 320×140). */
export function Grafico({ codigo, pontos }: { codigo: CodigoInstrumento; pontos: { data: DataISO; pontuacao: number }[] }) {
  const I = INSTRUMENTOS[codigo]
  const n = pontos.length
  const x0 = 32, x1 = 300, H = 140, yb = 128, span = 116
  const Y = (v: number) => Math.round((yb - (v / I.maximo) * span) * 10) / 10
  const d0 = pontos[0]!.data
  const total = diasEntre(d0, pontos[n - 1]!.data)
  const pts = pontos.map((p) => ({ x: Math.round((x0 + (total > 0 ? diasEntre(d0, p.data) / total : 0) * (x1 - x0)) * 10) / 10, y: Y(p.pontuacao) }))
  const last = pts[n - 1]!
  const a = pontos[0]!.pontuacao
  const b = pontos[n - 1]!.pontuacao
  const verbo = b < a ? 'caiu' : b > a ? 'subiu' : 'ficou estável'
  const resumo =
    n === 1
      ? `Primeira aplicação: ${b} (${faixa(codigo, b)}) em ${ddmm(d0)}.`
      : `Pontuação ${verbo} de ${a} (${faixa(codigo, a)}) em ${ddmm(d0)} para ${b} (${faixa(codigo, b)}) em ${ddmm(pontos[n - 1]!.data)}, em ${n} aplicações.`
  const pct = (v: number) => `${Math.round((v / H) * 1000) / 10}%`
  return (
    <div className="panel chart">
      <p className="evo-text">
        {resumo} {I.maiorMelhor ? 'Quanto maior, mais habilidades.' : 'Quanto menor, menos sintomas.'}
      </p>
      <div className="chart-box">
        {[...I.ticks].reverse().map((t) => (
          <span key={t} className="c-y num" aria-hidden="true" style={{ top: pct(Y(t)) }}>
            {t}
          </span>
        ))}
        {I.corte !== null && (
          <span className="c-cut-l" aria-hidden="true" style={{ top: pct(Y(I.corte)) }}>
            corte {I.corte}
          </span>
        )}
        <span className="c-v num" aria-hidden="true" style={{ left: `${Math.round((last.x / 320) * 1000) / 10}%`, top: pct(last.y) }}>
          {b}
        </span>
        <svg viewBox="0 0 320 140" role="img" aria-label={`Gráfico de linha de ${I.nome}, ${n} ${n === 1 ? 'aplicação' : 'aplicações'} por data.`}>
          {I.ticks.map((t) => (
            <line key={t} className="c-grid" x1="32" y1={Y(t)} x2="316" y2={Y(t)} />
          ))}
          {I.corte !== null && <line className="c-cut" x1="32" y1={Y(I.corte)} x2="316" y2={Y(I.corte)} />}
          <polyline className="c-line" points={pts.map((q) => `${q.x},${q.y}`).join(' ')} />
          <circle className="c-dot" cx={last.x} cy={last.y} r="4.5" />
        </svg>
      </div>
      <div className="c-x num" aria-hidden="true">
        <span>{ddmm(d0)}</span>
        <span>{ddmm(pontos[n - 1]!.data)}</span>
      </div>
    </div>
  )
}

/** Foto ampliada em tela cheia. Esc fecha; o foco volta ao botão que abriu. */
export function Viewer({ src, rotulo, fechar }: { src: string; rotulo: string; fechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const volta = document.activeElement as HTMLElement | null
    ref.current?.showModal()
    return () => volta?.focus()
  }, [])
  return (
    <dialog ref={ref} className="viewer" aria-labelledby="viewer-t" onClose={fechar}>
      <div className="viewer-top">
        <p id="viewer-t" className="m0">
          {rotulo}
        </p>
        <button type="button" className="btn btn-ghost" autoFocus onClick={() => ref.current?.close()}>
          Fechar
        </button>
      </div>
      <img src={src} alt={rotulo} />
    </dialog>
  )
}
