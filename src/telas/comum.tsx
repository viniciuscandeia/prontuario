// Peças usadas por mais de uma tela (fora das telas para não amarrar os chunks por rota).
import { useNavigate } from 'react-router'
import { Icone } from '../componentes/Icone'
import type { Acompanhamento, CodigoInstrumento, Evolucao, Sessao, TipoAtendimento, Uuid } from '../lib/contrato'
import { dataDeInstante, ddmm, hhmm, minutos, somarDias } from '../lib/datas'
import { INSTRUMENTOS } from '../lib/instrumentos'

export const TIPO: Record<TipoAtendimento, string> = { crianca: 'Individual', resp: 'Responsáveis', familia: 'Família', escola: 'Escola' }
export const HUMOR = ['Muito baixo', 'Baixo', 'Neutro', 'Bom', 'Muito bom']

export const fimDe = (s: Pick<Sessao, 'inicio' | 'duracao_min'>) => hhmm(minutos(s.inicio.slice(0, 5)) + s.duracao_min)

/** Última evolução por paciente (a lista vem da mais recente para a mais antiga). */
export function ultimas(evs: Evolucao[] | undefined) {
  const m = new Map<string, Evolucao>()
  for (const e of evs ?? []) if (!m.has(e.paciente_id)) m.set(e.paciente_id, e)
  return m
}

/** Estado de navegação para "Registrar evolução" (ids e flags; nada clínico na URL). */
export interface EstadoEvolucao {
  pacienteId?: Uuid
  voltar?: string
  sessao?: Pick<Sessao, 'id' | 'data' | 'tipo' | 'duracao_min'>
  /** Flag, não texto: history.state vai para o disco do navegador e não leva dado clínico em claro. */
  aviso?: 'item9'
  /** Editar (nas 24 h) ou retificar (depois) uma evolução existente. */
  corrigir?: { id: Uuid; modo: 'editar' | 'retificar' }
}
export const estadoEvolucao = (pacienteId: Uuid, voltar: string, sessao?: EstadoEvolucao['sessao'], aviso?: EstadoEvolucao['aviso']): EstadoEvolucao => ({
  pacienteId,
  voltar,
  sessao: sessao && { id: sessao.id, data: sessao.data, tipo: sessao.tipo, duracao_min: sessao.duracao_min },
  aviso,
})

export function ChipRisco({ risco, sufixo = '' }: { risco: number | undefined; sufixo?: string }) {
  if (risco === 2)
    return (
      <span className="chip-risk self-start">
        <Icone nome="risco" p />
        Risco: ação necessária{sufixo}
      </span>
    )
  if (risco === 1)
    return (
      <span className="chip-risk chip-warn self-start">
        <Icone nome="info" p />
        Risco: atenção{sufixo}
      </span>
    )
  return null
}

export function textoAcompanhamento(a: Pick<Acompanhamento, 'tipo' | 'instrumento_codigo' | 'descricao'>) {
  if (a.descricao) return a.descricao
  if (a.tipo === 'devolutiva') return 'Devolutiva aos responsáveis'
  return `Reaplicar ${a.instrumento_codigo ? INSTRUMENTOS[a.instrumento_codigo as CodigoInstrumento].nome : 'instrumento'}`
}

export function ListaAcompanhamentos(props: {
  itens: Acompanhamento[]
  nomes: Map<string, { nome: string }>
  hojeISO: string
  dias?: number
  painel?: boolean
}) {
  const navigate = useNavigate()
  const dias = props.dias ?? 15
  const lim = somarDias(props.hojeISO, dias)
  const l = props.itens.filter((a) => !a.concluido_em && a.previsto_para <= lim)
  if (!l.length) return <p className={`empty-line ${props.painel ? 'panel' : ''}`}>Nada nos próximos {dias} dias.</p>
  return (
    <ul className={`list ${props.painel ? 'panel p-list-pad' : ''}`}>
      {l.map((a) => (
        <li className="list-row" key={a.id}>
          <div>
            <button type="button" className="btn btn-text cell-link row-title" onClick={() => navigate(`/pacientes/${a.paciente_id}`)}>
              {props.nomes.get(a.paciente_id)?.nome ?? 'Paciente'}
            </button>
            <p className="row-sub">{textoAcompanhamento(a)}</p>
          </div>
          <span className={`meta num ${a.previsto_para < props.hojeISO ? 'status-warn' : ''}`}>
            {a.previsto_para < props.hojeISO ? `Atrasada · ${ddmm(a.previsto_para)}` : ddmm(a.previsto_para)}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Marca de retificação (a linha corrige outra; a original sai da lista). */
export function Retificada({ e }: { e: { retifica_id?: string | null; criado_em: string } }) {
  if (!e.retifica_id) return null
  return <span className="meta">Retificada em {ddmm(dataDeInstante(e.criado_em))}</span>
}

export function Voltar({ para, rotulo }: { para: string | number; rotulo: string }) {
  const navigate = useNavigate()
  return (
    <div>
      <button type="button" className="back" onClick={() => (typeof para === 'number' ? navigate(para) : navigate(para))}>
        <Icone nome="voltar" />
        {rotulo}
      </button>
    </div>
  )
}

const ROTULOS: Record<string, string> = {
  '/': 'Painel',
  '/pacientes': 'Pacientes',
  '/agenda': 'Agenda',
  '/evolucoes': 'Evoluções',
  '/avaliacoes': 'Avaliações',
  '/plano': 'Plano terapêutico',
}
/** "Voltar para Agenda" / "Ficha de Rafael". */
export function rotuloVoltar(para: string, primeiro?: string) {
  if (para.startsWith('/pacientes/') && primeiro) return `Ficha de ${primeiro}`
  return `Voltar para ${ROTULOS[para] ?? 'Painel'}`
}
