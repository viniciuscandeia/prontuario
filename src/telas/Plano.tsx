import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { ErroCampo, focar } from '../componentes/Campo'
import { Estado, Titulo } from '../componentes/Estados'
import { Icone } from '../componentes/Icone'
import { useAviso } from '../componentes/Toast'
import { api } from '../lib/api'
import type { Objetivo, Paciente, StatusObjetivo } from '../lib/contrato'
import { mesAno } from '../lib/datas'
import { primeiroNome, useAcao, useObjetivos, usePacientes } from '../lib/dados'
import { traduzirErro } from '../lib/regras'

const ROTULO: Record<StatusObjetivo, string> = { nao_iniciado: 'Não iniciado', em_andamento: 'Em andamento', alcancado: 'Alcançado' }

function Status({ s }: { s: StatusObjetivo }) {
  if (s === 'alcancado')
    return (
      <span className="status status-ok">
        <Icone nome="check" p />
        Alcançado
      </span>
    )
  return (
    <span className={`status ${s === 'em_andamento' ? 'status-next' : 'status-muted'}`}>
      <Icone nome={s === 'em_andamento' ? 'relogio' : 'circulo'} p />
      {ROTULO[s]}
    </span>
  )
}

/** Objetivos de um paciente: lista, alternar alcançado (com desfazer) e adicionar. Usado na ficha e no plano. */
export function BlocoObjetivos({ paciente, objetivos, tituloId, ficha }: { paciente: Paciente; objetivos: Objetivo[]; tituloId: string; ficha?: boolean }) {
  const navigate = useNavigate()
  const avisar = useAviso()
  const [adicionando, setAdicionando] = useState(false)
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState('')
  const status = useAcao(api.atualizarObjetivo, ['objetivo'])
  const criar = useAcao(api.criarObjetivo, ['objetivo'])
  const idAdd = `ga-${paciente.id}`
  const idIn = `goal-in-${paciente.id}`

  const alternar = (o: Objetivo) => {
    const novo: StatusObjetivo = o.status === 'alcancado' ? 'em_andamento' : 'alcancado'
    status.mutate([o.id, novo], {
      onSuccess: () =>
        avisar(`${novo === 'alcancado' ? 'Objetivo alcançado' : 'Objetivo reaberto'}: ${o.texto}.`, () =>
          status.mutate([o.id, o.status], { onSuccess: () => avisar('Alteração desfeita.') }),
        ),
      onError: (e) => avisar(traduzirErro(e).mensagem),
    })
  }

  async function adicionar(e: FormEvent) {
    e.preventDefault()
    if (!texto.trim()) {
      setErro('Escreva o objetivo.')
      focar(idIn)
      return
    }
    try {
      await criar.mutateAsync([paciente.id, texto.trim()])
      setTexto('')
      setErro('')
      setAdicionando(false)
      focar(idAdd)
      avisar(`Objetivo adicionado ao plano de ${primeiroNome(paciente.nome)}.`)
    } catch (err) {
      setErro(traduzirErro(err).mensagem)
    }
  }

  const botaoAdd = !adicionando && (
    <button type="button" className="btn btn-ghost" id={idAdd} onClick={() => (setAdicionando(true), focar(idIn))}>
      <Icone nome="mais" p />
      Adicionar objetivo
    </button>
  )

  const lista = (
    <>
      {objetivos.length === 0 && (
        <p className="empty-line">
          {ficha ? 'Nenhum objetivo definido ainda. Combine os objetivos com o paciente e a família e adicione aqui.' : 'Nenhum objetivo definido ainda.'}
        </p>
      )}
      {objetivos.map((o) => {
        const feito = o.status === 'alcancado'
        const acao = (
          <button type="button" className={`btn btn-text ${ficha ? 'ml-auto' : ''}`} aria-label={`${feito ? 'Reabrir' : 'Marcar como alcançado:'} ${o.texto}`} onClick={() => alternar(o)}>
            {feito ? 'Reabrir' : 'Marcar como alcançado'}
          </button>
        )
        return ficha ? (
          <div className="goal" key={o.id}>
            <h3 className="h3">{o.texto}</h3>
            <div className="goal-top">
              <Status s={o.status} />
              <span className="meta">Desde {mesAno(o.desde)}</span>
              {acao}
            </div>
          </div>
        ) : (
          <div className="goal-row" key={o.id}>
            <div className="min0 flex-1">
              <p className="row-title">{o.texto}</p>
              <Status s={o.status} />
            </div>
            {acao}
          </div>
        )
      })}
      {adicionando && (
        <form className="add-row" noValidate onSubmit={adicionar}>
          <label className="label basis-full" htmlFor={idIn}>
            Novo objetivo
          </label>
          <p className="hint basis-full" id={`${idIn}-h`}>
            Ex.: Ir à escola sem dor de barriga
          </p>
          <input
            id={idIn}
            className="input"
            type="text"
            autoComplete="off"
            aria-describedby={`${idIn}-h ${idIn}-e`}
            aria-invalid={erro ? true : undefined}
            value={texto}
            onChange={(e) => (setTexto(e.target.value), setErro(''))}
          />
          <button type="button" className="btn btn-ghost" onClick={() => (setAdicionando(false), setTexto(''), setErro(''), focar(idAdd))}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-tonal" disabled={criar.isPending}>
            Adicionar objetivo
          </button>
          <div className="basis-full">
            <ErroCampo id={`${idIn}-e`} erro={erro} />
          </div>
        </form>
      )}
    </>
  )

  if (ficha)
    return (
      <>
        <div className="section-head">
          <h2 className="h2" id={tituloId}>
            Plano terapêutico
          </h2>
          {botaoAdd}
        </div>
        <div className="panel">{lista}</div>
      </>
    )
  return (
    <section className="panel" aria-labelledby={tituloId}>
      <div className="plan-head">
        <h2 className="h3" id={tituloId}>
          {paciente.nome}
        </h2>
        <div className="tl-actions">
          {botaoAdd}
          <button type="button" className="btn btn-text" aria-label={`Abrir ficha de ${paciente.nome}`} onClick={() => navigate(`/pacientes/${paciente.id}`)}>
            Abrir ficha
          </button>
        </div>
      </div>
      {lista}
    </section>
  )
}

export default function Plano() {
  const pac = usePacientes()
  const obj = useObjetivos()
  const navigate = useNavigate()
  return (
    <div className="screen narrow">
      <header>
        <Titulo>Plano terapêutico</Titulo>
        <p className="subtitle">Objetivos combinados com cada paciente e a família.</p>
      </header>
      <Estado q={[pac, obj]} oque="os planos" linhas={5}>
        {() => {
          const ativos = pac.data!.filter((p) => p.situacao === 'ativo')
          const pausados = pac.data!.filter((p) => p.situacao === 'pausa').map((p) => p.nome)
          if (!ativos.length)
            return (
              <section className="panel empty">
                <h2 className="h2">Nenhum paciente ativo.</h2>
                <p className="lead">Os objetivos aparecem aqui quando houver pacientes em acompanhamento.</p>
                <button type="button" className="btn btn-primary" onClick={() => navigate('/pacientes')}>
                  Ver pacientes
                </button>
              </section>
            )
          return (
            <>
              <div className="plans">
                {ativos.map((p) => (
                  <BlocoObjetivos key={p.id} paciente={p} objetivos={obj.data!.filter((o) => o.paciente_id === p.id)} tituloId={`pl-${p.id}`} />
                ))}
              </div>
              {pausados.length > 0 && (
                <p className="hint">
                  {pausados.join(', ')}
                  {pausados.length === 1 ? ' está em pausa e não aparece aqui. O plano continua na ficha.' : ' estão em pausa e não aparecem aqui. Os planos continuam nas fichas.'}
                </p>
              )}
            </>
          )
        }}
      </Estado>
    </div>
  )
}
