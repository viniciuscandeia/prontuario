import { useRef, useState, type MouseEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { Erro, Estado, Titulo } from '../componentes/Estados'
import { Icone } from '../componentes/Icone'
import { useAviso } from '../componentes/Toast'
import { api } from '../lib/api'
import type { Sessao, StatusSessao } from '../lib/contrato'
import { agoraHHMM, ddmm, diaCurto, diaLongo, hhmm, hoje, minutos, segundaDe, somarDias } from '../lib/datas'
import { porId, primeiroNome, useAcao, usePacientes, useSessoes, useSessoesPendentes } from '../lib/dados'
import { H0, H1, traduzirErro } from '../lib/regras'
import { estadoEvolucao, fimDe, TIPO } from './comum'

const HPX = 64
const MARCA: Record<string, string> = { resp: 'Resp.', familia: 'Fam.', escola: 'Esc.' }
const PRESENCA: [StatusSessao, string][] = [
  ['realizada', 'Compareceu'],
  ['falta', 'Faltou'],
  ['falta_sem_aviso', 'Faltou sem aviso'],
]
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export default function Agenda() {
  const navigate = useNavigate()
  const avisar = useAviso()
  const st = (useLocation().state ?? {}) as { semana?: string; sel?: string }
  const h = hoje()
  const [seg, setSeg] = useState(st.semana ?? segundaDe(h))
  const [dia, setDia] = useState(() => (st.semana ? st.semana : h <= somarDias(segundaDe(h), 5) ? h : segundaDe(h)))
  const [sel, setSel] = useState<string | null>(st.sel ?? null)
  const ultimoEv = useRef<HTMLElement | null>(null)
  const sess = useSessoes(seg, somarDias(seg, 5))
  const pac = usePacientes()
  const pend = useSessoesPendentes()
  const mudar = useAcao(api.atualizarSessao, ['sessao'])
  const pacientes = porId(pac.data)
  const pendentes = new Set((pend.data ?? []).map((p) => p.id))
  const dias = [0, 1, 2, 3, 4, 5].map((i) => somarDias(seg, i))
  const agora = agoraHHMM()
  const visiveis = (sess.data ?? []).filter((s) => s.status !== 'cancelada')
  const passou = (s: Sessao) => s.data < h || (s.data === h && minutos(fimDe(s)) <= minutos(agora))

  const irSemana = (n: number) => {
    const nova = n === 0 ? segundaDe(h) : somarDias(seg, 7 * n)
    setSeg(nova)
    setDia(n === 0 && h <= somarDias(nova, 5) ? h : nova)
    setSel(null)
  }
  const agendar = (patch: { data?: string; inicio?: string } = {}) =>
    navigate('/agenda/nova', { state: { data: patch.data ?? (seg === segundaDe(h) ? somarDias(h, 1) : seg), inicio: patch.inicio } })
  const escolher = (e: MouseEvent<HTMLElement>, id: string) => {
    ultimoEv.current = e.currentTarget
    setSel(id)
    setTimeout(() => {
      const el = document.getElementById('sel-t')
      el?.focus({ preventScroll: true })
      el?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    }, 0)
  }
  const livre = (e: MouseEvent<HTMLDivElement>, data: string) => {
    if (e.target !== e.currentTarget) return
    const r = e.currentTarget.getBoundingClientRect()
    const hr = Math.max(H0, Math.min(H1 - 1, Math.floor((e.clientY - r.top) / HPX) + H0))
    agendar({ data, inicio: hhmm(hr * 60) })
  }

  const info = (s: Sessao) => {
    const p = pacientes.get(s.paciente_id)
    const pendente = pendentes.has(s.id)
    return { nome: p?.nome ?? 'Paciente', primeiro: primeiroNome(p?.nome ?? 'Paciente'), tipo: TIPO[s.tipo], pendente, falta: s.status === 'falta' || s.status === 'falta_sem_aviso' }
  }
  const selS = visiveis.find((s) => s.id === sel)

  function status(s: Sessao, novo: StatusSessao, msg: string) {
    const antes = s.status
    mudar.mutate([s.id, novo], {
      onSuccess: () => avisar(msg, () => mudar.mutate([s.id, antes], { onSuccess: () => avisar('Alteração desfeita.') })),
      onError: (e) => avisar(traduzirErro(e).mensagem),
    })
  }

  const resumo = sess.data ? (visiveis.length ? `${visiveis.length} ${visiveis.length === 1 ? 'sessão marcada' : 'sessões marcadas'} nesta semana.` : 'Semana sem sessões.') : ' '

  return (
    <div className="screen">
      <header className="page-head">
        <div>
          <Titulo>Agenda</Titulo>
          <p className="subtitle">{resumo}</p>
        </div>
        <div className="ag-bar">
          <button type="button" className="icon-btn" aria-label="Semana anterior" onClick={() => irSemana(-1)}>
            <Icone nome="voltar" />
          </button>
          <span className="ag-range num" role="status">
            {ddmm(seg)} a {ddmm(somarDias(seg, 5))}
          </span>
          <button type="button" className="icon-btn" aria-label="Próxima semana" onClick={() => irSemana(1)}>
            <Icone nome="avancar" />
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => irSemana(0)}>
            Hoje
          </button>
          <button type="button" className="btn btn-primary" onClick={() => agendar()}>
            <Icone nome="mais" />
            Agendar sessão
          </button>
        </div>
      </header>
      {pend.error && <Erro erro={pend.error} oque="as evoluções pendentes" tentar={() => void pend.refetch()} />}
      <Estado q={[sess, pac]} oque="a agenda" linhas={6}>
        {() =>
          !visiveis.length ? (
            <section className="panel empty">
              <h2 className="h2">Nenhuma sessão marcada nesta semana.</h2>
              <p className="lead">Use Agendar sessão para marcar um atendimento.</p>
            </section>
          ) : (
            <>
              <div className="days" role="group" aria-label="Dia da semana">
                {dias.map((d) => (
                  <button key={d} type="button" className="day-chip" aria-pressed={dia === d} aria-current={d === h ? 'date' : undefined} onClick={() => (setDia(d), setSel(null))}>
                    <span>{diaCurto(d)}</span>
                    <span className="day-num num">{d.slice(8)}</span>
                  </button>
                ))}
              </div>
              <h2 className="h3 only-mobile m0">{cap(diaLongo(dia))}</h2>
              <div className="slot-list only-mobile">
                {visiveis
                  .filter((s) => s.data === dia)
                  .map((s) => {
                    const i = info(s)
                    return (
                      <button key={s.id} type="button" className="slot" aria-pressed={sel === s.id} onClick={(e) => escolher(e, s.id)}>
                        <span className="meta num">
                          {s.inicio.slice(0, 5)} até {fimDe(s)} · {i.tipo}
                        </span>
                        <span className="row-title">{i.nome}</span>
                        {s.nota && <span className="row-sub">{s.nota}</span>}
                        {i.pendente && (
                          <span className="status status-muted">
                            <Icone nome="info" p />
                            Evolução pendente
                          </span>
                        )}
                        {i.falta && <span className="status status-muted">{s.status === 'falta' ? 'Falta' : 'Falta sem aviso'}</span>}
                      </button>
                    )
                  })}
                {!visiveis.some((s) => s.data === dia) && (
                  <p className="hint">
                    Dia livre. Nenhuma sessão marcada.{' '}
                    <button type="button" className="btn btn-text" onClick={() => agendar({ data: dia })}>
                      Agendar neste dia
                    </button>
                  </p>
                )}
              </div>
              <p className="hint wk-hint">
                Clique ou toque num horário vazio para agendar nele. <Icone nome="info" p /> marca evolução pendente.
              </p>
              <div className="week">
                <div />
                {dias.map((d) => (
                  <div key={d} className={`wk-head ${d === h ? 'is-today' : ''}`} aria-current={d === h ? 'date' : undefined}>
                    {diaCurto(d)} <span className="num">{d.slice(8)}</span>
                  </div>
                ))}
                <div className="wk-hours" aria-hidden="true">
                  {Array.from({ length: H1 - H0 + 1 }, (_, k) => (
                    <span key={k} className="wk-hour num" style={{ top: k * HPX }}>
                      {hhmm((H0 + k) * 60)}
                    </span>
                  ))}
                </div>
                {dias.map((d) => (
                  // Clique no vazio é atalho de mouse; teclado e leitor usam "Agendar sessão".
                  <div key={d} className={`wk-col ${d === h ? 'is-today' : ''}`} role="group" aria-label={diaLongo(d)} onClick={(e) => livre(e, d)}>
                    {visiveis
                      .filter((s) => s.data === d)
                      .map((s) => {
                        const i = info(s)
                        const top = ((minutos(s.inicio.slice(0, 5)) - H0 * 60) / 60) * HPX + 2
                        const alt = (s.duracao_min / 60) * HPX - 4
                        return (
                          <button
                            key={s.id}
                            type="button"
                            className={`wk-ev ${alt < 40 ? 'wk-short' : ''} ${i.falta ? 'is-off' : ''}`}
                            aria-pressed={sel === s.id}
                            aria-label={`${s.inicio.slice(0, 5)}, ${i.nome}, ${i.tipo}${i.pendente ? ', evolução pendente' : ''}${i.falta ? ', falta' : ''}`}
                            style={{ top, height: alt }}
                            onClick={(e) => escolher(e, s.id)}
                          >
                            <strong>
                              <span className="wk-full">{i.nome}</span>
                              <span className="wk-first">{i.primeiro}</span>
                            </strong>
                            <span className="num wk-line">
                              {i.pendente && (
                                <>
                                  <Icone nome="info" p />{' '}
                                </>
                              )}
                              {s.inicio.slice(0, 5)}
                              <span className="wk-mark">{MARCA[s.tipo] ?? ''}</span>
                              <span className="wk-tipo"> · {i.tipo}</span>
                            </span>
                          </button>
                        )
                      })}
                  </div>
                ))}
              </div>
            </>
          )
        }
      </Estado>

      {selS && (
        <section className="panel detail" id="sel-panel" aria-labelledby="sel-t">
          <div className="evo-top">
            <h2 className="h3" id="sel-t" tabIndex={-1}>
              {info(selS).nome}
            </h2>
            <button
              type="button"
              className="icon-btn"
              aria-label="Fechar detalhes da sessão"
              onClick={() => {
                setSel(null)
                setTimeout(() => ultimoEv.current?.focus(), 0)
              }}
            >
              <Icone nome="x" />
            </button>
          </div>
          <p className="meta num m0">
            {diaLongo(selS.data)}, {selS.inicio.slice(0, 5)} até {fimDe(selS)} · {TIPO[selS.tipo]}
          </p>
          {selS.nota && <p className="lead">{selS.nota}</p>}
          {info(selS).pendente && (
            <span className="status status-muted">
              <Icone nome="info" p />
              Evolução pendente
            </span>
          )}
          {(passou(selS) || selS.data === h) && (
            <div className="chips" role="group" aria-label="Presença">
              {PRESENCA.map(([v, r]) => (
                <button
                  key={v}
                  type="button"
                  className="choice"
                  aria-pressed={selS.status === v}
                  disabled={mudar.isPending}
                  onClick={() => (selS.status === v ? status(selS, 'agendada', 'Presença desmarcada.') : status(selS, v, `${info(selS).primeiro}: ${r.toLowerCase()}.`))}
                >
                  {r}
                </button>
              ))}
            </div>
          )}
          <div className="detail-actions">
            <button
              type="button"
              className={`btn ${passou(selS) ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => navigate('/evolucoes/nova', { state: estadoEvolucao(selS.paciente_id, '/agenda', selS) })}
            >
              Registrar evolução
            </button>
            <button type="button" className={`btn ${passou(selS) ? 'btn-ghost' : 'btn-primary'}`} onClick={() => navigate(`/pacientes/${selS.paciente_id}`)}>
              Abrir ficha
            </button>
            <button
              type="button"
              className="btn btn-text ml-auto danger-text"
              onClick={() => {
                const s = selS
                setSel(null)
                mudar.mutate([s.id, 'cancelada'], {
                  onSuccess: () =>
                    avisar(`Sessão de ${info(s).primeiro} desmarcada.`, () =>
                      mudar.mutate([s.id, s.status], {
                        onSuccess: () => {
                          setSel(s.id)
                          avisar('Sessão restaurada.')
                          setTimeout(() => document.getElementById('sel-t')?.focus(), 0)
                        },
                      }),
                    ),
                  onError: (e) => avisar(traduzirErro(e).mensagem),
                })
                setTimeout(() => document.querySelector<HTMLElement>('#conteudo h1')?.focus({ preventScroll: true }), 0)
              }}
            >
              Desmarcar sessão
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
