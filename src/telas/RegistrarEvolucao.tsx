import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { Campo, DURACOES, ErroCampo, focar, OPCOES_TIPO } from '../componentes/Campo'
import { Carregando, Erro, Titulo } from '../componentes/Estados'
import { Icone } from '../componentes/Icone'
import { useAviso } from '../componentes/Toast'
import { api } from '../lib/api'
import type { Duracao, FormEvolucao, Risco, TipoAtendimento } from '../lib/contrato'
import { agoraHHMM, dataDeInstante, ddmm, hoje } from '../lib/datas'
import { nomeIdade, primeiroNome, porId, useObjetivos, usePacientes } from '../lib/dados'
import { ORDEM_EVOLUCAO, PRAZO_EDICAO_MS, primeiroErro, traduzirErro, validarEvolucao, type CampoEvolucao, type Erros } from '../lib/regras'
import { HUMOR, rotuloVoltar, Voltar, type EstadoEvolucao } from './comum'

const RISCO = [
  ['Nenhum sinal', 'Nada a registrar'],
  ['Atenção', 'Observar na próxima sessão'],
  ['Ação necessária', 'Agir nesta sessão'],
] as const

const vazio = (pid: string, st: EstadoEvolucao): FormEvolucao => ({
  paciente_id: pid,
  sessao_id: st.sessao?.id ?? null,
  tipo: st.sessao?.tipo ?? 'crianca',
  data: st.sessao?.data ?? hoje(),
  duracao_min: st.sessao?.duracao_min ?? 50,
  objetivos: [],
  temas: '',
  intervencoes: '',
  humor: null,
  risco: null,
  combinados: '',
})

/** "05/12 às 14:50": fim do prazo de edição, no fuso do consultório. */
function limite(criadoEm: string) {
  const fim = new Date(Date.parse(criadoEm) + PRAZO_EDICAO_MS)
  return `${ddmm(dataDeInstante(fim.toISOString()))} às ${fim.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })}`
}

type Rascunho = { estado: 'nenhum' | 'guardando' | 'guardado' | 'falhou'; em?: string }

export default function RegistrarEvolucao() {
  const estado = useLocation().state as EstadoEvolucao | null
  const st = useMemo(() => estado ?? {}, [estado])
  return st.corrigir ? <Corrigir st={st} corrigir={st.corrigir} /> : <Tela st={st} />
}

/** Carrega a evolução a editar ou retificar e abre o formulário já preenchido. */
function Corrigir({ st, corrigir }: { st: EstadoEvolucao; corrigir: NonNullable<EstadoEvolucao['corrigir']> }) {
  const ev = useQuery({ queryKey: ['evolucao'], queryFn: api.evolucoes })
  const eo = useQuery({ queryKey: ['evolucao_objetivo'], queryFn: api.evolucaoObjetivos })
  const titulo = corrigir.modo === 'editar' ? 'Editar evolução' : 'Retificar evolução'
  const falha = ev.error ?? eo.error
  if (falha || ev.isPending || eo.isPending)
    return (
      <div className="screen">
        <Titulo>{titulo}</Titulo>
        {falha ? <Erro erro={falha} oque="a evolução" tentar={() => void Promise.all([ev.refetch(), eo.refetch()])} /> : <Carregando linhas={6} />}
      </div>
    )
  const e = ev.data?.find((x) => x.id === corrigir.id)
  // Alvo já retificado (ex.: Voltar depois de salvar): corrigir de novo criaria duas versões vigentes, para sempre.
  const jaRetificada = ev.data?.some((x) => x.retifica_id === corrigir.id)
  if (!e || jaRetificada)
    return (
      <div className="screen">
        <Titulo>{titulo}</Titulo>
        <p className="lead">{e ? 'Essa evolução já foi retificada. Para corrigir de novo, use a versão mais recente na ficha.' : 'Essa evolução não foi encontrada.'}</p>
      </div>
    )
  const base: FormEvolucao = {
    paciente_id: e.paciente_id,
    sessao_id: e.sessao_id,
    tipo: e.tipo,
    data: e.data,
    duracao_min: e.duracao_min,
    objetivos: (eo.data ?? []).filter((x) => x.evolucao_id === e.id).map((x) => x.objetivo_id),
    temas: e.temas,
    intervencoes: e.intervencoes ?? '',
    humor: e.humor,
    risco: e.risco,
    combinados: e.combinados ?? '',
  }
  return <Tela st={st} base={base} criadoEm={e.criado_em} />
}

function Tela({ st, base, criadoEm }: { st: EstadoEvolucao; base?: FormEvolucao; criadoEm?: string }) {
  const navigate = useNavigate()
  const avisar = useAviso()
  const qc = useQueryClient()
  const corrigir = st.corrigir
  const pac = usePacientes()
  const obj = useObjetivos()
  const [f, setF] = useState<FormEvolucao>(() => base ?? vazio(st.pacienteId ?? '', st))
  const [erros, setErros] = useState<Erros<CampoEvolucao | 'form'>>({})
  const [rascunho, setRascunho] = useState<Rascunho>({ estado: 'nenhum' })
  const [carregandoRascunho, setCarregandoRascunho] = useState(false)
  const [salvando, setSalvando] = useState(false)

  // --- rascunho no banco, com debounce de 1 s ---
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const pendente = useRef<FormEvolucao | null>(null)
  const gravar = useCallback(async (c: FormEvolucao) => {
    if (!c.paciente_id) return
    setRascunho({ estado: 'guardando' })
    try {
      await api.salvarRascunho(c.paciente_id, c)
      setRascunho({ estado: 'guardado', em: agoraHHMM() })
    } catch {
      setRascunho({ estado: 'falhou' })
    }
  }, [])
  const descarregar = useCallback(() => {
    clearTimeout(timer.current)
    const c = pendente.current
    pendente.current = null
    return c ? gravar(c) : Promise.resolve()
  }, [gravar])
  /** Cancela a gravação pendente (antes de apagar o rascunho, para não ressuscitá-lo). */
  const cancelar = () => {
    clearTimeout(timer.current)
    pendente.current = null
  }
  useEffect(() => () => void descarregar(), [descarregar])

  const editar = (patch: Partial<FormEvolucao>) => {
    setF((atual) => {
      const novo = { ...atual, ...patch }
      // Corrigir não usa rascunho: ele é por paciente e pertence à próxima evolução nova.
      if (novo.paciente_id && !corrigir) {
        pendente.current = novo
        clearTimeout(timer.current)
        timer.current = setTimeout(() => void descarregar(), 1000)
      }
      return novo
    })
  }

  const carregarRascunho = useCallback(
    async (pid: string, base: FormEvolucao) => {
      setCarregandoRascunho(true)
      try {
        const r = await api.rascunho(pid)
        if (r) {
          setF({ ...vazio(pid, st), ...r.conteudo, paciente_id: pid, sessao_id: r.conteudo.sessao_id ?? base.sessao_id })
          setRascunho({ estado: 'guardado', em: new Date(r.atualizado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) })
        } else setRascunho({ estado: 'nenhum' })
      } catch {
        setRascunho({ estado: 'falhou' })
      } finally {
        setCarregandoRascunho(false)
      }
    },
    [st],
  )

  const inicial = useRef(false)
  useEffect(() => {
    if (inicial.current || !st.pacienteId || corrigir) return
    inicial.current = true
    void carregarRascunho(st.pacienteId, f)
  }, [st.pacienteId, carregarRascunho, f, corrigir])

  async function trocarPaciente(pid: string) {
    await descarregar()
    setErros({})
    const base = { ...vazio(pid, st), tipo: f.tipo, data: f.data, duracao_min: f.duracao_min, sessao_id: pid === st.pacienteId ? (st.sessao?.id ?? null) : null }
    setF(base)
    if (pid) await carregarRascunho(pid, base)
    else setRascunho({ estado: 'nenhum' })
  }

  const pacientes = porId(pac.data)
  const p = f.paciente_id ? pacientes.get(f.paciente_id) : undefined
  const objetivos = (obj.data ?? []).filter((o) => o.paciente_id === f.paciente_id && (o.status !== 'alcancado' || f.objetivos.includes(o.id)))
  const voltar = st.voltar ?? (st.pacienteId ? `/pacientes/${st.pacienteId}` : '/evolucoes')
  const pVoltar = st.pacienteId ? pacientes.get(st.pacienteId) : undefined

  async function salvar(e: FormEvent) {
    e.preventDefault()
    const ee = validarEvolucao(f, hoje())
    const pe = primeiroErro(ee, ORDEM_EVOLUCAO)
    if (pe) {
      setErros(ee)
      focar(pe === 'risco' ? 'risco-0' : 'f-' + pe)
      return
    }
    setSalvando(true)
    try {
      cancelar()
      const pid = f.paciente_id as string
      const campos = {
        data: f.data,
        duracao_min: f.duracao_min,
        tipo: f.tipo,
        temas: f.temas.trim(),
        intervencoes: f.intervencoes.trim() || null,
        humor: f.humor,
        risco: f.risco as Risco,
        combinados: f.combinados.trim() || null,
      }
      let id: string
      if (corrigir?.modo === 'editar') {
        const antes = base?.objetivos ?? []
        await api.atualizarEvolucao(corrigir.id, campos, {
          incluir: f.objetivos.filter((o) => !antes.includes(o)),
          tirar: antes.filter((o) => !f.objetivos.includes(o)),
        })
        id = corrigir.id
      } else if (corrigir) {
        // Retificação: linha nova apontando a anterior. Sem sessao_id (índice único por sessão, ocupado pela original);
        // a ligação com a agenda vem pela cadeia retifica_id (evolucoesVigentes).
        id = await api.criarEvolucao({ ...campos, paciente_id: pid, sessao_id: null, retifica_id: corrigir.id }, f.objetivos)
      } else {
        id = await api.criarEvolucao({ ...campos, paciente_id: pid, sessao_id: f.sessao_id }, f.objetivos)
        await api.apagarRascunho(pid).catch(() => {})
      }
      await Promise.all(['evolucao', 'evolucao_objetivo', 'sessao'].map((t) => qc.invalidateQueries({ queryKey: [t] })))
      navigate(corrigir || voltar.startsWith('/pacientes/') || !['/', '/agenda'].includes(voltar) ? `/pacientes/${pid}` : voltar, { state: { nova: id }, replace: !!corrigir })
      const n = primeiroNome(p?.nome ?? '')
      avisar(corrigir?.modo === 'editar' ? `Evolução de ${n} atualizada.` : corrigir ? `Retificação da evolução de ${n} salva.` : `Evolução de ${n} salva.`)
    } catch (err) {
      const t = traduzirErro(err)
      if (t.campo === 'combinados') {
        setErros({ combinados: t.mensagem })
        focar('f-combinados')
      } else setErros({ form: t.mensagem })
    } finally {
      setSalvando(false)
    }
  }

  async function descartar() {
    cancelar()
    if (corrigir) return navigate(voltar)
    const antigo = f
    if (antigo.paciente_id) await api.apagarRascunho(antigo.paciente_id).catch(() => {})
    navigate(voltar)
    if (antigo.paciente_id && rascunho.estado !== 'nenhum')
      avisar('Rascunho descartado.', () => {
        void api.salvarRascunho(antigo.paciente_id as string, antigo).then(() => avisar('Rascunho recuperado.'))
      })
  }

  const textoRascunho = corrigir
    ? corrigir.modo === 'editar' && criadoEm
      ? `Dá para editar até ${limite(criadoEm)} (24 h após o registro). Depois, só por retificação.`
      : 'A versão atual continua guardada na ficha, marcada como retificada.'
    : !f.paciente_id
    ? 'Escolha o paciente para guardar o rascunho.'
    : rascunho.estado === 'guardando'
      ? 'Guardando rascunho…'
      : rascunho.estado === 'guardado'
        ? `Rascunho guardado às ${rascunho.em}.`
        : rascunho.estado === 'falhou'
          ? 'Não foi possível guardar o rascunho. Ele será tentado de novo ao editar.'
          : 'Ainda sem rascunho.'

  return (
    <div className="screen">
      <Voltar para={voltar} rotulo={rotuloVoltar(voltar, pVoltar && primeiroNome(pVoltar.nome))} />
      <header>
        <Titulo>{corrigir?.modo === 'editar' ? 'Editar evolução' : corrigir ? 'Retificar evolução' : 'Registrar evolução'}</Titulo>
        <p className="subtitle">
          {corrigir && p ? `Sessão de ${ddmm(f.data)} de ${nomeIdade(p)}.` : p ? `Registro da sessão de ${nomeIdade(p)}.` : 'Escolha o paciente para começar.'}
        </p>
        <div role="status">
          {st.aviso === 'item9' && st.pacienteId === f.paciente_id && (
            <p className="field-error mt-12">
              <Icone nome="risco" p />
              Item 9 positivo no PHQ-A{p ? ` de ${primeiroNome(p.nome)}` : ''}. Registre a avaliação de risco nesta evolução.
            </p>
          )}
        </div>
      </header>
      {pac.error ? (
        <Erro erro={pac.error} oque="os pacientes" tentar={() => void pac.refetch()} />
      ) : pac.isPending ? (
        <Carregando linhas={6} />
      ) : (
        <form className="form grouped" noValidate onSubmit={salvar} aria-busy={carregandoRascunho}>
          <section className="form-group" aria-labelledby="g1-t">
            <h2 className="h2" id="g1-t">
              Sessão
            </h2>
            <Campo id="f-paciente" rotulo="Paciente" erro={erros.paciente}>
              {(a) => (
                <select {...a} aria-required="true" className="input" disabled={!!corrigir} value={f.paciente_id} onChange={(e) => void trocarPaciente(e.target.value)}>
                  <option value="">Escolha o paciente</option>
                  {(pac.data ?? [])
                    .filter((x) => x.situacao !== 'alta' || x.id === f.paciente_id)
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {nomeIdade(x)}
                      </option>
                    ))}
                </select>
              )}
            </Campo>
            <Campo id="f-tipo" rotulo="Atendimento com">
              {(a) => (
                <select {...a} className="input" value={f.tipo} onChange={(e) => editar({ tipo: e.target.value as TipoAtendimento })}>
                  {OPCOES_TIPO.map(([v, r]) => (
                    <option key={v} value={v}>
                      {r}
                    </option>
                  ))}
                </select>
              )}
            </Campo>
            <div className="field-row">
              <Campo id="f-data" rotulo="Data da sessão" erro={erros.data}>
                {(a) => <input {...a} className="input num" type="date" max={hoje()} value={f.data} onChange={(e) => editar({ data: e.target.value })} />}
              </Campo>
              <Campo id="f-dur" rotulo="Duração">
                {(a) => (
                  <select {...a} className="input" value={f.duracao_min} onChange={(e) => editar({ duracao_min: Number(e.target.value) as Duracao })}>
                    {DURACOES.map((d) => (
                      <option key={d} value={d}>
                        {d} minutos
                      </option>
                    ))}
                  </select>
                )}
              </Campo>
            </div>
            {objetivos.length > 0 && (
              <fieldset className="field fieldset">
                <legend className="label legend">
                  Objetivos trabalhados <span className="meta">(opcional)</span>
                </legend>
                <div className="chips">
                  {objetivos.map((o) => {
                    const on = f.objetivos.includes(o.id)
                    return (
                      <button
                        key={o.id}
                        type="button"
                        className="choice"
                        aria-pressed={on}
                        onClick={() => editar({ objetivos: on ? f.objetivos.filter((x) => x !== o.id) : [...f.objetivos, o.id] })}
                      >
                        {o.texto}
                      </button>
                    )
                  })}
                </div>
              </fieldset>
            )}
            {p && !obj.isPending && objetivos.length === 0 && <p className="hint">Sem objetivos no plano de {primeiroNome(p.nome)}. Adicione na ficha depois de salvar.</p>}
          </section>

          <section className="form-group" aria-labelledby="g2-t">
            <h2 className="h2" id="g2-t">
              Registro
            </h2>
            <Campo id="f-temas" rotulo="Temas da sessão" dica="Ex.: medo de apresentar trabalho na escola; briga com o irmão." erro={erros.temas}>
              {(a) => <textarea {...a} aria-required="true" className="input" value={f.temas} onChange={(e) => editar({ temas: e.target.value })} />}
            </Campo>
            <Campo id="f-interv" rotulo="Intervenções e observações clínicas" opcional>
              {(a) => <textarea {...a} className="input" value={f.intervencoes} onChange={(e) => editar({ intervencoes: e.target.value })} />}
            </Campo>
          </section>

          <section className="form-group" aria-labelledby="g3-t">
            <h2 className="h2" id="g3-t">
              Humor e risco
            </h2>
            <fieldset className="field fieldset">
              <legend className="label legend">
                Humor relatado <span className="meta">(opcional)</span>
              </legend>
              <div className="scale">
                {HUMOR.map((sub, i) => (
                  <label className="opt" key={sub}>
                    <input type="radio" name="humor" id={`humor-${i + 1}`} checked={f.humor === i + 1} onChange={() => editar({ humor: i + 1 })} />
                    <span className="choice">
                      <span className="num">{i + 1}</span>
                      <span className="scale-sub">{sub}</span>
                    </span>
                  </label>
                ))}
              </div>
              {f.humor !== null && (
                <button
                  type="button"
                  className="btn btn-text self-start"
                  onClick={() => {
                    editar({ humor: null })
                    focar('humor-1')
                  }}
                >
                  Limpar humor
                </button>
              )}
            </fieldset>
            <fieldset className="field fieldset" aria-describedby="risco-h f-risco-e">
              <legend className="label legend">Sinais de risco</legend>
              <p className="hint m0" id="risco-h">
                Considere ideação ou tentativa de suicídio, autolesão, violência, abuso, negligência e risco a terceiros.
              </p>
              <div className="scale scale-3">
                {RISCO.map(([r, sub], i) => (
                  <label className="opt" key={r}>
                    <input
                      type="radio"
                      name="risco"
                      required
                      className={i === 2 ? 'risk-high' : undefined}
                      id={`risco-${i}`}
                      checked={f.risco === i}
                      onChange={() => {
                        setErros((x) => ({ ...x, risco: undefined, combinados: i < 2 ? undefined : x.combinados }))
                        editar({ risco: i as Risco })
                      }}
                    />
                    <span className="choice">
                      <span>{r}</span>
                      <span className="scale-sub">{sub}</span>
                    </span>
                  </label>
                ))}
              </div>
              <ErroCampo id="f-risco-e" erro={erros.risco} />
              <div role="status">
                {f.risco === 2 && (
                  <p className="field-error">
                    <Icone nome="info" p />
                    Registre o plano de segurança em{' '}
                    <button type="button" className="btn btn-text cell-link danger-text" onClick={() => focar('f-combinados')}>
                      Combinados e próximos passos
                    </button>
                    .
                  </p>
                )}
              </div>
            </fieldset>
          </section>

          <section className="form-group" aria-labelledby="g4-t">
            <h2 className="h2" id="g4-t">
              Próximos passos
            </h2>
            <Campo
              id="f-combinados"
              rotulo={
                <>
                  Combinados e próximos passos <span className="meta">{f.risco === 2 ? '(obrigatório com “Ação necessária”)' : '(opcional)'}</span>
                </>
              }
              erro={erros.combinados}
            >
              {(a) => (
                <textarea
                  {...a}
                  aria-required={f.risco === 2}
                  className="input"
                  value={f.combinados}
                  onChange={(e) => {
                    if (e.target.value.trim()) setErros((x) => ({ ...x, combinados: undefined }))
                    editar({ combinados: e.target.value })
                  }}
                />
              )}
            </Campo>
          </section>

          <ErroCampo id="f-form" erro={erros.form} />
          <div className="form-foot">
            <p className="draft" role="status">
              {textoRascunho}
            </p>
            <div className="tl-actions">
              <button type="button" className="btn btn-ghost" onClick={() => void descartar()}>
                {corrigir ? 'Cancelar' : 'Descartar rascunho'}
              </button>
              <button type="submit" className="btn btn-primary" disabled={salvando}>
                <Icone nome="check" />
                {salvando ? 'Salvando…' : corrigir?.modo === 'editar' ? 'Salvar alterações' : corrigir ? 'Salvar retificação' : 'Salvar evolução'}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  )
}
