import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { Campo, ErroCampo, focar } from '../componentes/Campo'
import { Carregando, Erro, Estado, Titulo } from '../componentes/Estados'
import { Grafico, Viewer } from '../componentes/Grafico'
import { Icone } from '../componentes/Icone'
import { useAviso } from '../componentes/Toast'
import { api } from '../lib/api'
import { VERSAO_TERMO, type Aplicacao, type CanalConsentimento, type CodigoInstrumento, type Evolucao, type Objetivo, type Paciente, type Situacao, type TipoAcompanhamento } from '../lib/contrato'
import { dataDeInstante, ddmm, ddmmaaaa, hoje, idadeTexto, mesAno } from '../lib/datas'
import {
  idadeDe,
  primeiroNome,
  principal,
  useAcao,
  useAcompanhamentos,
  useAplicacaoDominios,
  useAplicacoes,
  useAplicacoesTodas,
  useConsentimentos,
  useEvolucaoObjetivos,
  useEvolucoes,
  useEvolucoesTodas,
  useObjetivos,
  usePacientes,
  useResponsaveis,
} from '../lib/dados'
import { CODIGOS, faixa, INSTRUMENTOS, rotuloOpcao } from '../lib/instrumentos'
import { editavel, telefoneExibicao, traduzirErro } from '../lib/regras'
import { ChipRisco, estadoEvolucao, HUMOR, Retificada, textoAcompanhamento, TIPO } from './comum'
import { BlocoObjetivos } from './Plano'

export default function Ficha() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const loc = useLocation()
  const nova = ((loc.state ?? {}) as { nova?: string }).nova
  const pac = usePacientes()
  const resp = useResponsaveis()
  const p = pac.data?.find((x) => x.id === id)
  const historico = (window.history.state as { idx?: number } | null)?.idx ?? 0

  return (
    <div className="screen">
      <div>
        <button type="button" className="back" onClick={() => (historico > 0 ? navigate(-1) : navigate('/pacientes'))}>
          <Icone nome="voltar" />
          {historico > 0 ? 'Voltar' : 'Voltar para Pacientes'}
        </button>
      </div>
      {pac.error ? (
        <>
          <Titulo>Ficha</Titulo>
          <Erro erro={pac.error} oque="a ficha" tentar={() => void pac.refetch()} />
        </>
      ) : pac.isPending ? (
        <>
          <Titulo>Ficha</Titulo>
          <Carregando linhas={6} />
        </>
      ) : !p ? (
        <>
          <Titulo>Paciente não encontrado</Titulo>
          <p className="lead">A ficha não existe ou não está entre os seus pacientes.</p>
          <button type="button" className="btn btn-primary self-start" onClick={() => navigate('/pacientes')}>
            Ver pacientes
          </button>
        </>
      ) : (
        <Conteudo p={p} resp={principal(resp.data, p.id)} respErro={resp.error} nova={nova} />
      )}
    </div>
  )
}

function Conteudo({ p, resp, respErro, nova }: { p: Paciente; resp: ReturnType<typeof principal>; respErro: unknown; nova?: string }) {
  const navigate = useNavigate()
  const evs = useEvolucoes()
  const eo = useEvolucaoObjetivos()
  const obj = useObjetivos()
  const [todas, setTodas] = useState(false)
  const [situacao, setSituacao] = useState(false)
  const minhas = (evs.data ?? []).filter((e) => e.paciente_id === p.id)
  const ultima = minhas[0]
  const anos = idadeDe(p)
  const objetivosDe = new Map((obj.data ?? []).map((o) => [o.id, o.texto]))
  const titulos = (e: Evolucao) => {
    const nomes = (eo.data ?? []).filter((x) => x.evolucao_id === e.id).map((x) => objetivosDe.get(x.objetivo_id)).filter(Boolean)
    return [e.tipo !== 'crianca' ? `Sessão: ${TIPO[e.tipo]}` : '', ...nomes].filter(Boolean).join('; ') || 'Sessão'
  }
  const registrar = () => navigate('/evolucoes/nova', { state: estadoEvolucao(p.id, `/pacientes/${p.id}`) })

  return (
    <>
      <header className="page-head">
        <div className="p-head">
          <Titulo aba="Ficha">
            {p.nome} {anos !== null && <span className="age">{idadeTexto(anos)}</span>}
          </Titulo>
          <div className="chips">
            <span className="tag">{p.queixa}</span>
            {p.situacao === 'pausa' && (
              <span className="tag">
                <Icone nome="pausa" p />
                Em pausa{p.pausa_ate ? ` até ${ddmm(p.pausa_ate)}` : ''}
                {p.situacao_nota ? ` (${p.situacao_nota})` : ''}
              </span>
            )}
            {p.situacao === 'alta' && <span className="tag tag-ok">Alta{p.situacao_nota ? ` (${p.situacao_nota})` : ''}</span>}
            {p.situacao === 'ativo' && <span className="tag">Em acompanhamento desde {mesAno(p.inicio)}</span>}
            <ChipRisco risco={ultima?.risco} sufixo=" na última sessão" />
          </div>
          {respErro ? (
            <p className="resp-line meta">Não foi possível carregar o responsável.</p>
          ) : (
            <p className="resp-line">
              Responsável: <strong>{resp ? `${resp.nome} (${resp.parentesco})` : '—'}</strong>
              {resp?.telefone && (
                <>
                  {' · '}
                  <a className="num" href={`tel:${resp.telefone.replace(/[^\d+]/g, '')}`}>
                    {telefoneExibicao(resp.telefone)}
                  </a>
                </>
              )}
            </p>
          )}
          {p.escola && <p className="resp-line meta">Escola: {p.escola}</p>}
          <FotoAutorizada p={p} responsavelId={resp?.id} />
        </div>
        <div className="tl-actions">
          <button type="button" className="btn btn-ghost" onClick={() => navigate(`/pacientes/${p.id}/editar`)}>
            <Icone nome="editar" p />
            Editar
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setSituacao(true)}>
            {p.situacao === 'ativo' ? 'Pausar ou dar alta' : 'Mudar situação'}
          </button>
          <button type="button" className="btn btn-primary" onClick={registrar}>
            <Icone nome="mais" />
            Registrar evolução
          </button>
        </div>
      </header>
      {situacao && <DialogoSituacao p={p} fechar={() => setSituacao(false)} />}

      <div className="ficha">
        <div className="side">
          <Estado q={[evs]} oque="as evoluções" linhas={4}>
            {() => (
              <>
                {ultima && (
                  <section className="section" aria-labelledby="ult-t">
                    <h2 className="h2" id="ult-t">
                      Última sessão <span className="meta num fw-400">· {ddmm(ultima.data)}</span>
                    </h2>
                    <CartaoEvolucao e={ultima} titulo={titulos(ultima)} nova={nova === ultima.id} painel />
                  </section>
                )}
                {minhas.length !== 1 && (
                  <section className="section" aria-labelledby="evo-t">
                    <h2 className="h2" id="evo-t">
                      {minhas.length ? 'Sessões anteriores' : 'Evoluções'}
                    </h2>
                    <div className="panel">
                      {minhas.length === 0 && <p className="empty-line">Nenhuma evolução registrada.</p>}
                      {(todas ? minhas.slice(1) : minhas.slice(1, 4)).map((e) => (
                        <CartaoEvolucao key={e.id} e={e} titulo={titulos(e)} nova={nova === e.id} />
                      ))}
                    </div>
                    {minhas.length > 4 && (
                      <button type="button" className="btn btn-text self-start" onClick={() => setTodas(!todas)}>
                        {todas ? 'Mostrar só as 3 mais recentes' : `Ver todas as sessões anteriores (${minhas.length - 1})`}
                      </button>
                    )}
                  </section>
                )}
              </>
            )}
          </Estado>
        </div>
        <div className="side">
          <section className="section" aria-labelledby="plano-t">
            <Estado q={[obj]} oque="o plano terapêutico">
              {() => <BlocoObjetivos paciente={p} objetivos={(obj.data ?? []).filter((o: Objetivo) => o.paciente_id === p.id)} tituloId="plano-t" ficha />}
            </Estado>
          </section>
          <Instrumentos p={p} />
          <Acompanhamentos p={p} />
        </div>
      </div>
    </>
  )
}

function CartaoEvolucao({ e, titulo, nova, painel }: { e: Evolucao; titulo: string; nova?: boolean; painel?: boolean }) {
  const navigate = useNavigate()
  // Prontuário não se apaga: nas 24 h edita; depois, retifica (linha nova, a anterior fica acessível).
  const modo = editavel(e.criado_em) ? 'editar' : 'retificar'
  const corrigir = () =>
    navigate('/evolucoes/nova', { state: { pacienteId: e.paciente_id, voltar: `/pacientes/${e.paciente_id}`, corrigir: { id: e.id, modo } } })
  return (
    <article className={`evo ${painel ? 'panel' : ''} ${nova ? 'is-new' : ''}`}>
      <div className="evo-top">
        <span className="row-title">{titulo}</span>
        <span className="evo-acoes">
          {!painel && <span className="meta num">{ddmm(e.data)}</span>}
          <button type="button" className="btn btn-text" onClick={corrigir}>
            {modo === 'editar' ? 'Editar' : 'Retificar'}
            <span className="sr-only"> evolução de {ddmm(e.data)}</span>
          </button>
        </span>
      </div>
      <Retificada e={e} />
      <CorpoEvolucao e={e} painel={painel} />
      {e.retifica_id && <VersaoAnterior id={e.retifica_id} />}
    </article>
  )
}

/** Versão que esta retificou, recolhida; em cadeia, cada uma abre a anterior. */
function VersaoAnterior({ id }: { id: string }) {
  const a = useEvolucoesTodas().data?.find((x) => x.id === id)
  if (!a) return null
  return (
    <details className="evo-anterior">
      <summary>Ver versão anterior (registrada em {ddmm(dataDeInstante(a.criado_em))})</summary>
      <CorpoEvolucao e={a} />
      {a.retifica_id && <VersaoAnterior id={a.retifica_id} />}
    </details>
  )
}

function CorpoEvolucao({ e, painel }: { e: Evolucao; painel?: boolean }) {
  return (
    <>
      <ChipRisco risco={e.risco} />
      <p className="evo-text">{e.temas}</p>
      {e.intervencoes && (
        <p className="evo-extra">
          <strong>Intervenções:</strong> {e.intervencoes}
        </p>
      )}
      {e.combinados && (
        <p className={painel ? 'evo-text' : 'evo-extra'}>
          <strong>Combinados:</strong> {e.combinados}
        </p>
      )}
      {e.humor && (
        <p className="evo-extra">
          Humor relatado: {e.humor} · {HUMOR[e.humor - 1]}
        </p>
      )}
    </>
  )
}

function DialogoSituacao({ p, fechar }: { p: Paciente; fechar: () => void }) {
  const avisar = useAviso()
  const ref = useRef<HTMLDialogElement>(null)
  const [sit, setSit] = useState<Situacao>(p.situacao === 'ativo' ? 'pausa' : p.situacao)
  const [ate, setAte] = useState(p.pausa_ate ?? '')
  const [nota, setNota] = useState(p.situacao_nota ?? '')
  const [erro, setErro] = useState('')
  const acao = useAcao(api.atualizarPaciente, ['paciente'])
  const abrir = (el: HTMLDialogElement | null) => {
    ref.current = el
    if (el && !el.open) el.showModal()
  }

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (sit === 'pausa' && ate && ate < hoje()) {
      setErro('A volta da pausa não pode ser no passado.')
      focar('s-ate')
      return
    }
    const antes = { situacao: p.situacao, pausa_ate: p.pausa_ate, situacao_nota: p.situacao_nota }
    const depois = { situacao: sit, pausa_ate: sit === 'pausa' ? ate || null : null, situacao_nota: sit === 'ativo' ? null : nota.trim() || null }
    try {
      await acao.mutateAsync([p.id, depois])
      ref.current?.close()
      const n = primeiroNome(p.nome)
      avisar(sit === 'ativo' ? `${n} voltou ao acompanhamento.` : sit === 'pausa' ? `${n} está em pausa.` : `Alta de ${n} registrada.`, () =>
        void acao.mutateAsync([p.id, antes]).then(() => avisar('Alteração desfeita.')),
      )
    } catch (err) {
      setErro(traduzirErro(err).mensagem)
    }
  }

  return (
    <dialog ref={abrir} className="dlg" aria-labelledby="sit-t" onClose={fechar}>
      <form className="form" noValidate onSubmit={salvar}>
        <h2 className="h2" id="sit-t">
          Situação de {primeiroNome(p.nome)}
        </h2>
        <fieldset className="field fieldset">
          <legend className="label legend">Situação</legend>
          <div className="scale scale-3">
            {(
              [
                ['ativo', 'Ativo', 'Em acompanhamento'],
                ['pausa', 'Em pausa', 'Volta depois'],
                ['alta', 'Alta', 'Encerrado'],
              ] as const
            ).map(([v, r, sub]) => (
              <label className="opt" key={v}>
                <input type="radio" name="situacao" checked={sit === v} onChange={() => setSit(v)} />
                <span className="choice">
                  <span>{r}</span>
                  <span className="scale-sub">{sub}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {sit === 'pausa' && (
          <Campo id="s-ate" rotulo="Volta prevista" opcional erro={erro}>
            {(a) => <input {...a} className="input num" type="date" min={hoje()} value={ate} onChange={(e) => setAte(e.target.value)} />}
          </Campo>
        )}
        {sit !== 'ativo' && (
          <Campo id="s-nota" rotulo="Motivo" opcional dica={sit === 'pausa' ? 'Ex.: viagem da família' : 'Ex.: objetivos alcançados'}>
            {(a) => <input {...a} className="input" type="text" autoComplete="off" value={nota} onChange={(e) => setNota(e.target.value)} />}
          </Campo>
        )}
        {sit !== 'pausa' && <ErroCampo id="s-erro" erro={erro} />}
        <ApagarPaciente p={p} />
        <div className="form-foot">
          <button type="button" className="btn btn-ghost" onClick={() => ref.current?.close()}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={acao.isPending}>
            Salvar situação
          </button>
        </div>
      </form>
    </dialog>
  )
}

function Instrumentos({ p }: { p: Paciente }) {
  const navigate = useNavigate()
  const ap = useAplicacoes()
  const dom = useAplicacaoDominios()
  const [ver, setVer] = useState<{ path: string; rotulo: string } | null>(null)
  const minhas = (ap.data ?? []).filter((a) => a.paciente_id === p.id)
  const codigos = CODIGOS.filter((c) => minhas.some((a) => a.instrumento_codigo === c))
  const aplicar = () => navigate('/avaliacoes/nova', { state: { pacienteId: p.id, voltar: `/pacientes/${p.id}` } })

  return (
    <section className="section" aria-labelledby="inst-t">
      <div className="section-head">
        <h2 className="h2" id="inst-t">
          {codigos.length === 1 ? `${INSTRUMENTOS[codigos[0]!].nome} ao longo do acompanhamento` : 'Instrumentos'}
        </h2>
        {codigos.length > 0 && (
          <button type="button" className="btn btn-ghost" onClick={aplicar}>
            <Icone nome="mais" p />
            Registrar aplicação
          </button>
        )}
      </div>
      <Estado q={[ap]} oque="as aplicações">
        {() =>
          codigos.length === 0 ? (
            <>
              <p className="hint">
                Nenhum instrumento aplicado até agora. SCARED avalia ansiedade (8 a 18 anos); PHQ-A, depressão (11 a 17); Socially Savvy, habilidades sociais.
              </p>
              <button type="button" className="btn btn-ghost self-start" onClick={aplicar}>
                Registrar primeira aplicação
              </button>
            </>
          ) : (
            <>
              {codigos.map((c) => {
                const l = minhas.filter((a) => a.instrumento_codigo === c)
                return (
                  <div key={c} className="stack-s">
                    {codigos.length > 1 && <h3 className="h3">{INSTRUMENTOS[c].nome}</h3>}
                    <Grafico codigo={c} pontos={l} />
                    {INSTRUMENTOS[c].dominios.length > 0 && <Dominios codigo={c} l={l} dom={dom} />}
                    <Fotos l={l} codigo={c} abrir={setVer} />
                    <ListaAplicacoes l={l} codigo={c} />
                  </div>
                )
              })}
            </>
          )
        }
      </Estado>
      {ver && <VerFoto {...ver} fechar={() => setVer(null)} />}
    </section>
  )
}

function Dominios({ codigo, l, dom }: { codigo: CodigoInstrumento; l: Aplicacao[]; dom: ReturnType<typeof useAplicacaoDominios> }) {
  const I = INSTRUMENTOS[codigo]
  const ult = l[l.length - 1]!
  const ant = l.length > 1 ? l[l.length - 2] : undefined
  const de = (a: Aplicacao | undefined, i: number) => dom.data?.find((d) => d.aplicacao_id === a?.id && d.dominio === i)?.contagem
  if (dom.error) return <Erro erro={dom.error} oque="os domínios" tentar={() => void dom.refetch()} />
  if (dom.isPending) return <Carregando linhas={2} />
  if (de(ult, 0) === undefined) return null
  const fmt = (d: number) => (d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '0')
  return (
    <div className="panel photos">
      <h3 className="h3">Por domínio</h3>
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Itens marcados por domínio nas duas últimas aplicações">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Domínio</th>
              <th scope="col" className="r">
                {ant ? ddmm(ant.data) : 'Anterior'}
              </th>
              <th scope="col" className="r">
                {ddmm(ult.data)}
              </th>
              <th scope="col" className="r">
                Variação
              </th>
            </tr>
          </thead>
          <tbody>
            {I.dominios.map((d, i) => {
              const u = de(ult, i) ?? 0
              const a = de(ant, i)
              return (
                <tr key={d.nome}>
                  <td>{d.nome}</td>
                  <td className="r num">{a ?? '—'}</td>
                  <td className="r num">
                    <strong>{u}</strong>/{d.maximo}
                  </td>
                  <td className="r num">{a === undefined ? '—' : fmt(u - a)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const useUrlFoto = (path: string) =>
  useQuery({ queryKey: ['foto', path], queryFn: () => api.urlFoto(path), staleTime: 45_000, gcTime: 60_000, refetchInterval: 50_000 })

/** Aplicações uma a uma, recolhidas: aplicação não se edita nem se apaga, retifica-se. */
function ListaAplicacoes({ l, codigo }: { l: Aplicacao[]; codigo: CodigoInstrumento }) {
  const navigate = useNavigate()
  const I = INSTRUMENTOS[codigo]
  return (
    <details className="panel apl-lista">
      <summary className="h3">Aplicações do {I.nome} ({l.length})</summary>
      <ul className="list">
        {[...l].reverse().map((a) => (
          <li className="list-row" key={a.id}>
            <div className="min0">
              <p className="row-title num">
                {ddmm(a.data)} · {a.pontuacao}/{I.maximo} · {faixa(codigo, a.pontuacao)}
              </p>
              <Retificada e={a} />
              {a.retifica_id && <AplicacaoAnterior id={a.retifica_id} codigo={codigo} />}
            </div>
            <button
              type="button"
              className="btn btn-text"
              onClick={() => navigate('/avaliacoes/nova', { state: { pacienteId: a.paciente_id, voltar: `/pacientes/${a.paciente_id}`, retificar: a.id } })}
            >
              Retificar<span className="sr-only"> aplicação de {ddmm(a.data)}</span>
            </button>
          </li>
        ))}
      </ul>
    </details>
  )
}

function AplicacaoAnterior({ id, codigo }: { id: string; codigo: CodigoInstrumento }) {
  const a = useAplicacoesTodas().data?.find((x) => x.id === id)
  if (!a) return null
  return (
    <details className="evo-anterior">
      <summary>Ver versão anterior (registrada em {ddmm(dataDeInstante(a.criado_em))})</summary>
      <p className="meta num">
        {ddmm(a.data)} · {a.pontuacao}/{INSTRUMENTOS[codigo].maximo} · {faixa(codigo, a.pontuacao)}
        {a.item9 !== null && ` · item 9: ${a.item9}`}
      </p>
      {a.retifica_id && <AplicacaoAnterior id={a.retifica_id} codigo={codigo} />}
    </details>
  )
}

function Fotos({ l, codigo, abrir }: { l: Aplicacao[]; codigo: CodigoInstrumento; abrir: (v: { path: string; rotulo: string }) => void }) {
  const com = l.filter((a) => a.foto_path)
  if (!com.length) return null
  return (
    <div className="panel photos">
      <h3 className="h3">Fotos das aplicações</h3>
      <ul className="photo-strip">
        {com.map((a) => {
          const rotulo = `${INSTRUMENTOS[codigo].nome}, ${ddmm(a.data)}, pontuação ${a.pontuacao}`
          return <Miniatura key={a.id} path={a.foto_path!} rotulo={rotulo} legenda={`${ddmm(a.data)} · ${a.pontuacao}/${INSTRUMENTOS[codigo].maximo}`} abrir={abrir} />
        })}
      </ul>
    </div>
  )
}

function Miniatura({ path, rotulo, legenda, abrir }: { path: string; rotulo: string; legenda: string; abrir: (v: { path: string; rotulo: string }) => void }) {
  const u = useUrlFoto(path)
  return (
    <li>
      {u.data ? (
        <button type="button" className="photo-btn" aria-label={`Ampliar foto: ${rotulo}`} onClick={() => abrir({ path, rotulo })}>
          <img src={u.data} alt="" />
        </button>
      ) : u.error ? (
        <button type="button" className="photo-btn" aria-label={`Foto indisponível: ${rotulo}. Tentar de novo`} onClick={() => void u.refetch()}>
          <span className="meta">Foto indisponível. Tocar para tentar.</span>
        </button>
      ) : (
        <span className="photo-btn skeleton" aria-label="Carregando foto" role="img" />
      )}
      <span className="meta num">{legenda}</span>
    </li>
  )
}

function VerFoto({ path, rotulo, fechar }: { path: string; rotulo: string; fechar: () => void }) {
  // URL assinada vale 60 s: pede uma nova ao ampliar.
  const u = useQuery({ queryKey: ['foto', 'ampliar', path], queryFn: () => api.urlFoto(path), gcTime: 0, staleTime: 0 })
  if (!u.data) return null
  return <Viewer src={u.data} rotulo={rotulo} fechar={fechar} />
}

function Acompanhamentos({ p }: { p: Paciente }) {
  const ac = useAcompanhamentos()
  const avisar = useAviso()
  const qc = useQueryClient()
  const [novo, setNovo] = useState(false)
  const [f, setF] = useState<{ tipo: TipoAcompanhamento; codigo: CodigoInstrumento; data: string; descricao: string }>({ tipo: 'reaplicacao', codigo: 'SCARED', data: '', descricao: '' })
  const [erro, setErro] = useState<{ data?: string; form?: string }>({})
  const concluir = useAcao(api.concluirAcompanhamento, ['acompanhamento'])
  const criar = useAcao(api.criarAcompanhamento, ['acompanhamento'])
  const meus = (ac.data ?? []).filter((a) => a.paciente_id === p.id && !a.concluido_em)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (!f.data) {
      setErro({ data: 'Informe a data prevista.' })
      focar('ac-data')
      return
    }
    try {
      await criar.mutateAsync([
        { paciente_id: p.id, tipo: f.tipo, instrumento_codigo: f.tipo === 'reaplicacao' ? f.codigo : null, previsto_para: f.data, descricao: f.descricao.trim() || null },
      ])
      setNovo(false)
      setF((x) => ({ ...x, data: '', descricao: '' }))
      setErro({})
      avisar(f.tipo === 'reaplicacao' ? `Reaplicação marcada para ${ddmm(f.data)}.` : `Devolutiva marcada para ${ddmm(f.data)}.`)
      focar('ac-novo')
    } catch (err) {
      setErro({ form: traduzirErro(err).mensagem })
    }
  }

  return (
    <section className="section" aria-labelledby="ac-t">
      <div className="section-head">
        <h2 className="h2" id="ac-t">
          Reaplicações e devolutivas
        </h2>
        {!novo && (
          <button type="button" id="ac-novo" className="btn btn-ghost" onClick={() => (setNovo(true), focar('ac-tipo'))}>
            <Icone nome="mais" p />
            Marcar
          </button>
        )}
      </div>
      <div className="panel">
        <Estado q={[ac]} oque="as reaplicações">
          {() => (
            <>
              {meus.length === 0 && !novo && <p className="empty-line">Nenhuma reaplicação ou devolutiva marcada.</p>}
              {meus.map((a) => (
                <div className="goal-row" key={a.id}>
                  <div className="min0 flex-1">
                    <p className="row-title m0">{textoAcompanhamento(a)}</p>
                    <span className={`meta num ${a.previsto_para < hoje() ? 'status-warn' : ''}`}>
                      {a.previsto_para < hoje() ? 'Atrasada · ' : 'Prevista para '}
                      {ddmmaaaa(a.previsto_para)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-text"
                    aria-label={`Marcar como feita: ${textoAcompanhamento(a)}`}
                    onClick={() =>
                      void concluir.mutateAsync([a.id, true]).then(
                        () => {
                          void qc.invalidateQueries({ queryKey: ['acompanhamento'] })
                          avisar(`${textoAcompanhamento(a)}: feita.`, () => void concluir.mutateAsync([a.id, false]).then(() => avisar('Alteração desfeita.')))
                        },
                        (err) => avisar(traduzirErro(err).mensagem),
                      )
                    }
                  >
                    Marcar como feita
                  </button>
                </div>
              ))}
              {novo && (
                <form className="add-row" noValidate onSubmit={salvar}>
                  <div className="field-row basis-full">
                    <Campo id="ac-tipo" rotulo="O que">
                      {(a) => (
                        <select {...a} className="input" value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value as TipoAcompanhamento })}>
                          <option value="reaplicacao">Reaplicação de instrumento</option>
                          <option value="devolutiva">Devolutiva aos responsáveis</option>
                        </select>
                      )}
                    </Campo>
                    {f.tipo === 'reaplicacao' ? (
                      <Campo id="ac-inst" rotulo="Instrumento">
                        {(a) => (
                          <select {...a} className="input" value={f.codigo} onChange={(e) => setF({ ...f, codigo: e.target.value as CodigoInstrumento })}>
                            {CODIGOS.map((c) => (
                              <option key={c} value={c}>
                                {rotuloOpcao(INSTRUMENTOS[c])}
                              </option>
                            ))}
                          </select>
                        )}
                      </Campo>
                    ) : (
                      <Campo id="ac-desc" rotulo="Descrição" opcional>
                        {(a) => <input {...a} className="input" type="text" autoComplete="off" value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} />}
                      </Campo>
                    )}
                  </div>
                  <Campo id="ac-data" rotulo="Data prevista" erro={erro.data} className="field basis-full">
                    {(a) => <input {...a} className="input num" type="date" min={hoje()} value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} />}
                  </Campo>
                  <ErroCampo id="ac-form" erro={erro.form} />
                  <button type="button" className="btn btn-ghost" onClick={() => (setNovo(false), setErro({}), focar('ac-novo'))}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-tonal" disabled={criar.isPending}>
                    Marcar
                  </button>
                </form>
              )}
            </>
          )}
        </Estado>
      </div>
    </section>
  )
}

/** Só para cadastro feito por engano: o banco recusa se já houver registro clínico. Não se desfaz. */
function ApagarPaciente({ p }: { p: Paciente }) {
  const avisar = useAviso()
  const navigate = useNavigate()
  const ref = useRef<HTMLDialogElement>(null)
  const apagar = useAcao(api.apagarPaciente, ['paciente', 'sessao', 'responsavel', 'consentimento', 'acompanhamento'])
  const [erro, setErro] = useState('')
  const confirmar = () =>
    apagar.mutate([p.id], {
      onSuccess: () => {
        ref.current?.close()
        navigate('/pacientes', { replace: true })
        avisar(`Cadastro de ${primeiroNome(p.nome)} apagado.`)
      },
      onError: (err) => setErro(traduzirErro(err).mensagem),
    })
  return (
    <>
      <p className="meta m0">
        Cadastro feito por engano?{' '}
        <button type="button" className="btn btn-text" onClick={() => (setErro(''), ref.current?.showModal())}>
          Apagar paciente
        </button>
      </p>
      <dialog ref={ref} className="dlg" aria-labelledby="ap-t" aria-describedby="ap-d">
        <div className="form">
          <h2 className="h2" id="ap-t">
            Apagar {p.nome}?
          </h2>
          <p id="ap-d" className="m0">
            Some o cadastro, os responsáveis, as autorizações e as sessões agendadas. Não se desfaz. Só funciona se ainda não houver sessão com presença, evolução,
            avaliação ou objetivo; nesse caso, use a alta.
          </p>
          <ErroCampo id="ap-e" erro={erro} />
          <div className="form-foot">
            <button type="button" className="btn btn-ghost" onClick={() => ref.current?.close()}>
              Cancelar
            </button>
            <button type="button" className="btn btn-primary" disabled={apagar.isPending} onClick={confirmar}>
              {apagar.isPending ? 'Apagando…' : 'Apagar'}
            </button>
          </div>
        </div>
      </dialog>
    </>
  )
}

/** Revogar é definitivo (o banco não desfaz): confirma num diálogo em vez de toast com desfazer. */
function FotoRevogavel({ p, consentimentoId }: { p: Paciente; consentimentoId: string }) {
  const avisar = useAviso()
  const ref = useRef<HTMLDialogElement>(null)
  const revogar = useAcao(api.revogarConsentimento, ['consentimento'])
  const [erro, setErro] = useState('')
  const confirmar = () =>
    revogar.mutate([consentimentoId], {
      onSuccess: () => (ref.current?.close(), avisar(`Autorização de foto de ${primeiroNome(p.nome)} revogada.`)),
      onError: (err) => setErro(traduzirErro(err).mensagem),
    })
  return (
    <>
      <p className="resp-line meta">
        Foto das folhas: autorizada pelo responsável.{' '}
        <button type="button" className="btn btn-text" onClick={() => (setErro(''), ref.current?.showModal())}>
          Revogar autorização
        </button>
      </p>
      <dialog ref={ref} className="dlg" aria-labelledby="rv-t" aria-describedby="rv-d">
        <div className="form">
          <h2 className="h2" id="rv-t">
            Revogar autorização de foto?
          </h2>
          <p id="rv-d" className="m0">
            Novas fotos das folhas de {primeiroNome(p.nome)} ficam bloqueadas. As fotos já ligadas a aplicações continuam no prontuário. A revogação não se desfaz:
            para voltar a fotografar, registre uma nova autorização do responsável.
          </p>
          <ErroCampo id="rv-e" erro={erro} />
          <div className="form-foot">
            <button type="button" className="btn btn-ghost" onClick={() => ref.current?.close()}>
              Cancelar
            </button>
            <button type="button" className="btn btn-primary" disabled={revogar.isPending} onClick={confirmar}>
              {revogar.isPending ? 'Revogando…' : 'Revogar'}
            </button>
          </div>
        </div>
      </dialog>
    </>
  )
}

/** Autorização do responsável para fotografar as folhas (consentimento 'registro_foto'). */
function FotoAutorizada({ p, responsavelId }: { p: Paciente; responsavelId?: string }) {
  const avisar = useAviso()
  const cons = useConsentimentos()
  const autorizar = useAcao(api.autorizarFoto, ['consentimento'])
  const [abrindo, setAbrindo] = useState(false)
  const [canal, setCanal] = useState<CanalConsentimento>('presencial_assinado')
  const [erro, setErro] = useState('')
  if (!cons.isSuccess) return null
  const ativa = cons.data.find((c) => c.paciente_id === p.id && c.finalidade === 'registro_foto' && !c.revogado_em)
  if (ativa) return <FotoRevogavel p={p} consentimentoId={ativa.id} />
  if (!abrindo)
    return (
      <p className="resp-line meta">
        Foto das folhas: sem autorização.{' '}
        {responsavelId && (
          <button type="button" className="btn btn-text" onClick={() => (setAbrindo(true), focar('fa-canal'))}>
            Registrar autorização
          </button>
        )}
      </p>
    )
  const salvar = (e: FormEvent) => {
    e.preventDefault()
    autorizar.mutate([p.id, responsavelId!, canal, VERSAO_TERMO], {
      onSuccess: () => (setAbrindo(false), avisar(`Autorização de foto registrada para ${p.nome}.`)),
      onError: (err) => setErro(traduzirErro(err).mensagem),
    })
  }
  return (
    <form className="add-row" noValidate onSubmit={salvar}>
      <label className="label basis-full" htmlFor="fa-canal">
        O responsável autorizou fotografar as folhas dos instrumentos. Como foi dado?
      </label>
      <select id="fa-canal" className="input" value={canal} onChange={(e) => setCanal(e.target.value as CanalConsentimento)}>
        <option value="presencial_assinado">Termo assinado presencialmente</option>
        <option value="digital">Aceite digital</option>
      </select>
      <button type="button" className="btn btn-ghost" onClick={() => (setAbrindo(false), setErro(''))}>
        Cancelar
      </button>
      <button type="submit" className="btn btn-tonal" disabled={autorizar.isPending}>
        Registrar
      </button>
      <div className="basis-full">
        <ErroCampo id="fa-e" erro={erro} />
      </div>
    </form>
  )
}
