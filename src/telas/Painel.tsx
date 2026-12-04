import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '../auth/Auth'
import { Carregando, Erro, Estado, Titulo } from '../componentes/Estados'
import { Icone } from '../componentes/Icone'
import { iniciais } from '../componentes/Shell'
import { BotaoTema } from '../componentes/Tema'
import type { Sessao } from '../lib/contrato'
import { agoraHHMM, dataLonga, hoje, minutos, quando, segundaDe, somarDias } from '../lib/datas'
import {
  primeiroNome,
  useAcompanhamentos,
  useEvolucoes,
  useEvolucoesTodas,
  useFrequencia,
  usePacientes,
  useSessoes,
  useSessoesPendentes,
  porId,
} from '../lib/dados'
import { diasSemEvolucao, frequenciaEmQueda, semEvolucaoRecente } from '../lib/regras'
import { estadoEvolucao, fimDe, ListaAcompanhamentos, ultimas } from './comum'

function spark(v: (number | null)[]) {
  const pts = v
    .map((x, i) => (x === null ? null : { x: Math.round((2 + (i * 68) / (v.length - 1)) * 10) / 10, y: Math.round((26 - (x / 100) * 24) * 10) / 10 }))
    .filter((p): p is { x: number; y: number } => p !== null)
  return { points: pts.map((q) => `${q.x},${q.y}`).join(' '), ultimo: pts[pts.length - 1] }
}

export default function Painel() {
  const navigate = useNavigate()
  const { conta, sair } = useAuth()
  const [menu, setMenu] = useState(false)
  const h = hoje()
  const seg = segundaDe(h)
  const agora = agoraHHMM()
  const pac = usePacientes()
  const evs = useEvolucoes()
  // Sessão com evolução: conta a original mesmo retificada (a retificação não leva sessao_id).
  const todasEvs = useEvolucoesTodas()
  const sessHoje = useSessoes(h, h)
  const sessSemana = useSessoes(seg, somarDias(seg, 5))
  const pend = useSessoesPendentes()
  const freq = useFrequencia(somarDias(seg, -56))
  const acomp = useAcompanhamentos()

  const hora = Number(agora.slice(0, 2))
  const saudacao = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite'
  const nome = primeiroNome(conta?.nome ?? '')
  const pacientes = porId(pac.data)
  const ult = ultimas(evs.data)
  const risco = (pid: string) => ult.get(pid)?.risco ?? 0
  const vazio = pac.data?.length === 0
  const registrar = (pid: string, s?: Pick<Sessao, 'id' | 'data' | 'tipo' | 'duracao_min'>) =>
    navigate('/evolucoes/nova', { state: estadoEvolucao(pid, '/', s) })
  const abrir = (pid: string) => navigate(`/pacientes/${pid}`)

  return (
    <div className="screen">
      <header className="page-head">
        <div>
          <Titulo>
            {saudacao}
            {nome ? `, ${nome}` : ''}.
          </Titulo>
          <p className="subtitle">{dataLonga(h)}</p>
        </div>
        <div className="m-acct mobile-only">
          <button
            type="button"
            className="avatar avatar-btn"
            aria-label={`${iniciais(conta?.nome ?? '')}, conta de ${conta?.nome ?? ''}: tema e sair`}
            aria-expanded={menu}
            aria-controls="acct-menu"
            onClick={() => setMenu(!menu)}
          >
            {iniciais(conta?.nome ?? '')}
          </button>
          {menu && (
            <div className="acct-menu" id="acct-menu">
              <BotaoTema comTexto="sempre" />
              {conta?.papel === 'admin' && (
                <button type="button" className="theme-btn" onClick={() => navigate('/convidar')}>
                  <Icone nome="convidar" />
                  Convidar
                </button>
              )}
              <button type="button" className="theme-btn" onClick={() => void sair()}>
                <Icone nome="sair" />
                Sair
              </button>
            </div>
          )}
        </div>
        {!vazio && (
          <div className="tl-actions">
            <button type="button" className="btn btn-primary" onClick={() => navigate('/evolucoes/nova', { state: { voltar: '/' } })}>
              <Icone nome="mais" />
              Registrar evolução
            </button>
          </div>
        )}
      </header>

      {pac.error ? (
        <Erro erro={pac.error} oque="os pacientes" tentar={() => void pac.refetch()} />
      ) : pac.isPending ? (
        <Carregando linhas={5} />
      ) : vazio ? (
        <section className="panel empty" aria-labelledby="vazio-t">
          <h2 className="h2" id="vazio-t">
            Seu consultório está pronto para começar.
          </h2>
          <p className="lead">
            Cadastre o primeiro paciente e o responsável. Depois, marque as sessões na agenda e registre cada evolução logo após o atendimento.
          </p>
          <div className="tl-actions">
            <button type="button" className="btn btn-primary" onClick={() => navigate('/pacientes/novo')}>
              <Icone nome="mais" />
              Cadastrar primeiro paciente
            </button>
          </div>
        </section>
      ) : (
        <div className="dash">
          <div className="side">
            {pend.error ? (
              <Erro erro={pend.error} oque="as evoluções pendentes" tentar={() => void pend.refetch()} />
            ) : (
              (() => {
                const lista = (pend.data ?? []).filter((p) => p.data < h)
                if (!lista.length) return null
                return (
                  <section className="pend" aria-labelledby="pend-t">
                    <h2 className="pend-head h3" id="pend-t">
                      <Icone nome="info" />
                      {lista.length === 1 ? '1 evolução de dia anterior a registrar' : `${lista.length} evoluções de dias anteriores a registrar`}
                    </h2>
                    <ul className="list">
                      {lista.map((p) => (
                        <li className="list-row" key={p.id}>
                          <div>
                            <button type="button" className="btn btn-text cell-link row-title" onClick={() => abrir(p.paciente_id)}>
                              {p.paciente_nome}
                            </button>
                            <p className="row-sub num">{quando(p.data, p.inicio, h)}</p>
                          </div>
                          <button
                            type="button"
                            className="btn btn-tonal"
                            aria-label={`Registrar evolução de ${p.paciente_nome}`}
                            onClick={() => registrar(p.paciente_id, { id: p.id, data: p.data, tipo: p.tipo, duracao_min: (minutos(p.fim.slice(0, 5)) - minutos(p.inicio.slice(0, 5))) as Sessao['duracao_min'] })}
                          >
                            Registrar evolução
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )
              })()
            )}

            <section className="section" aria-labelledby="hoje-t">
              <Estado q={[sessHoje, evs]} oque="as sessões de hoje" linhas={4}>
                {() => {
                  const lista = (sessHoje.data ?? []).filter((s) => s.status !== 'cancelada')
                  const comEvo = new Set((todasEvs.data ?? []).map((e) => e.sessao_id))
                  const itens = lista.map((s) => {
                    const fim = fimDe(s)
                    const estado =
                      s.status === 'realizada' || comEvo.has(s.id)
                        ? 'registrada'
                        : s.status === 'falta' || s.status === 'falta_sem_aviso'
                          ? 'falta'
                          : minutos(fim) <= minutos(agora)
                            ? 'pendente'
                            : 'agendada'
                    return { s, fim, estado }
                  })
                  const prox = itens.find((i) => i.estado === 'agendada' && minutos(i.s.inicio.slice(0, 5)) >= minutos(agora))
                  const nomeP = (pid: string) => pacientes.get(pid)?.nome ?? 'Paciente'
                  const resumo = !itens.length
                    ? ''
                    : `${itens.length === 1 ? '1 sessão' : `${itens.length} sessões`}. ${prox ? `A próxima é às ${prox.s.inicio.slice(0, 5)}, com ${primeiroNome(nomeP(prox.s.paciente_id))}.` : 'Nenhuma outra hoje.'}`
                  return (
                    <>
                      <div className="section-head">
                        <h2 className="h2" id="hoje-t">
                          Hoje
                        </h2>
                        <p className="meta m0">{resumo}</p>
                      </div>
                      {!itens.length ? (
                        <p className="empty-line panel">
                          Nenhuma sessão hoje.{' '}
                          <button type="button" className="btn btn-text" onClick={() => navigate('/agenda')}>
                            Abrir agenda
                          </button>
                        </p>
                      ) : (
                        <ol className="timeline panel">
                          {itens.map(({ s, fim, estado }) => {
                            const n = nomeP(s.paciente_id)
                            return (
                              <li key={s.id} className={`tl-item ${prox?.s.id === s.id ? 'is-next' : ''}`}>
                                <div className="tl-time num">
                                  {s.inicio.slice(0, 5)}
                                  <span className="tl-end">até {fim}</span>
                                </div>
                                <div className="tl-body tl-today">
                                  <div className="min0">
                                    <button type="button" className="btn btn-text cell-link tl-name" aria-label={`Abrir ficha de ${n}`} onClick={() => abrir(s.paciente_id)}>
                                      {n}
                                    </button>
                                    <div className="tl-flags">
                                      {risco(s.paciente_id) === 2 && (
                                        <span className="chip-risk">
                                          <Icone nome="risco" p />
                                          Risco: ação necessária
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  <div className="tl-side">
                                    {estado === 'registrada' && (
                                      <button type="button" className="btn btn-text" aria-label={`Ver evolução de ${n}`} onClick={() => abrir(s.paciente_id)}>
                                        Ver evolução
                                      </button>
                                    )}
                                    {estado === 'pendente' && (
                                      <button type="button" className="btn btn-tonal" aria-label={`Registrar evolução de ${n}`} onClick={() => registrar(s.paciente_id, s)}>
                                        Registrar evolução
                                      </button>
                                    )}
                                    {estado === 'falta' && <span className="status status-muted">{s.status === 'falta' ? 'Falta' : 'Falta sem aviso'}</span>}
                                  </div>
                                </div>
                              </li>
                            )
                          })}
                        </ol>
                      )}
                    </>
                  )
                }}
              </Estado>
            </section>
          </div>

          <div className="side">
            <Estado q={[freq, evs]} oque="os alertas" linhas={3}>
              {() => {
                const ativos = (pac.data ?? []).filter((p) => p.situacao === 'ativo')
                const quedas = ativos
                  .map((p) => {
                    const linhas = (freq.data ?? []).filter((f) => f.paciente_id === p.id)
                    const q = frequenciaEmQueda(linhas, h)
                    if (!q) return null
                    const ult4 = linhas.filter((f) => f.semana >= somarDias(seg, -28) && f.semana < seg)
                    const faltas = ult4.reduce((t, f) => t + f.previstas - f.presentes, 0)
                    return { p, q, faltas, sp: spark(q.serie) }
                  })
                  .filter((x) => x !== null)
                  .sort((a, b) => a.q.depois - a.q.antes - (b.q.depois - b.q.antes))
                const sem = ativos
                  .map((p) => {
                    const u = ult.get(p.id)
                    return { p, u, dias: diasSemEvolucao(u?.data ?? null, p.inicio, h) }
                  })
                  .filter((x) => semEvolucaoRecente(x.dias))
                  .sort((a, b) => b.dias - a.dias)
                // Sessões passadas sem presença marcada ficam fora do percentual; avisa sem alarde.
                const idsAtivos = new Set(ativos.map((p) => p.id))
                const naoInf = (freq.data ?? []).filter((f) => idsAtivos.has(f.paciente_id)).reduce((t, f) => t + f.nao_informadas, 0)
                const avisoNaoInf = naoInf > 0 && (
                  <p className="hint att-hint">
                    {naoInf === 1 ? '1 sessão passada está' : `${naoInf} sessões passadas estão`} sem presença marcada e não entram na frequência.{' '}
                    <button type="button" className="btn btn-text cell-link" onClick={() => navigate('/agenda')}>
                      Marcar na agenda
                    </button>
                  </p>
                )
                if (!quedas.length && !sem.length) return avisoNaoInf || null
                return (
                  <section className="section" aria-labelledby="att-t">
                    <h2 className="h3" id="att-t">
                      Atenção <span className="meta num">({quedas.length + sem.length})</span>
                    </h2>
                    {quedas.length > 0 && (
                      <>
                        <h3 className="att-sub">Frequência em queda</h3>
                        <p className="hint att-hint">Presença nas últimas 4 semanas contra as 4 anteriores.</p>
                        <ul className="list">
                          {quedas.map(({ p, q, faltas, sp }) => (
                            <li className="att-row" key={p.id}>
                              <span className="avatar avatar-s" aria-hidden="true">
                                {iniciais(p.nome)}
                              </span>
                              <div className="att-main">
                                <button type="button" className="btn btn-text cell-link row-title" onClick={() => abrir(p.id)}>
                                  {p.nome}
                                </button>
                                {faltas > 0 && <span className="row-sub">{faltas === 1 ? '1 falta' : `${faltas} faltas`} nas últimas 4 semanas</span>}
                              </div>
                              <svg className="att-spark" viewBox="0 0 72 28" role="img" aria-label={`${p.nome}: presença caiu de ${q.antes}% para ${q.depois}% nas últimas 4 semanas.`}>
                                <polyline className="c-line" strokeWidth={2} points={sp.points} />
                                {sp.ultimo && <circle className="c-dot" cx={sp.ultimo.x} cy={sp.ultimo.y} r="3" />}
                              </svg>
                              <div className="att-num num">
                                <strong>−{q.antes - q.depois} pts</strong>
                                <span className="meta">
                                  {q.antes}% → {q.depois}%
                                </span>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                    {sem.length > 0 && (
                      <>
                        <h3 className="att-sub">Sem evolução recente</h3>
                        <ul className="list">
                          {sem.map(({ p, u, dias }) => (
                            <li className="att-row" key={p.id}>
                              <span className="avatar avatar-s" aria-hidden="true">
                                {iniciais(p.nome)}
                              </span>
                              <div className="att-main">
                                <button type="button" className="btn btn-text cell-link row-title" onClick={() => abrir(p.id)}>
                                  {p.nome}
                                </button>
                              </div>
                              <span className="meta num">{u ? `${dias} dias sem evolução` : `Nenhuma evolução em ${dias} dias`}</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                    {avisoNaoInf}
                  </section>
                )
              }}
            </Estado>

            <section className="section" aria-labelledby="reav-t">
              <h2 className="h3" id="reav-t">
                Reaplicações e devolutivas nos próximos 15 dias
              </h2>
              <Estado q={[acomp]} oque="as reaplicações">
                {() => <ListaAcompanhamentos itens={acomp.data ?? []} nomes={pacientes} hojeISO={h} />}
              </Estado>
            </section>

            <section className="section" aria-labelledby="cons-t">
              <h2 className="h3" id="cons-t">
                Consultório
              </h2>
              <p className="meta m0">
                <span className="num">{(pac.data ?? []).filter((p) => p.situacao === 'ativo').length}</span> pacientes ativos ·{' '}
                <span className="num">{(pac.data ?? []).filter((p) => p.situacao === 'pausa').length}</span> em pausa ·{' '}
                <span className="num">{sessSemana.data ? sessSemana.data.filter((s) => s.status !== 'cancelada').length : '…'}</span> sessões nesta semana
              </p>
            </section>
          </div>
        </div>
      )}
    </div>
  )
}

