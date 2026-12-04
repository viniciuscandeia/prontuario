// Tipos escritos à mão a partir de docs/contrato-schema.md.
// Trocar por `src/lib/database.types.ts` (supabase gen types) quando a sessão de banco publicar.
// Colunas de escopo (clinica_id, terapeuta_id) vêm dos defaults: o cliente nunca as envia.

export type Uuid = string
export type DataISO = string // 'YYYY-MM-DD'
export type Instante = string // timestamptz ISO

export type Papel = 'admin' | 'terapeuta'
export type Situacao = 'ativo' | 'pausa' | 'alta'
export type TipoAtendimento = 'crianca' | 'resp' | 'familia' | 'escola'
export type Duracao = 30 | 45 | 50 | 60
export type StatusSessao = 'agendada' | 'realizada' | 'cancelada' | 'falta' | 'falta_sem_aviso'
export type StatusObjetivo = 'nao_iniciado' | 'em_andamento' | 'alcancado'
export type CodigoInstrumento = 'SCARED' | 'PHQ-A' | 'SOCIALLY_SAVVY'
export type Risco = 0 | 1 | 2
export type CanalConsentimento = 'presencial_assinado' | 'digital'
export type TipoAcompanhamento = 'reaplicacao' | 'devolutiva'

interface Escopo {
  clinica_id: Uuid
  terapeuta_id: Uuid
}
interface Datas {
  criado_em: Instante
  atualizado_em: Instante
}

export interface Clinica {
  id: Uuid
  nome: string
}

export interface Membro extends Datas {
  clinica_id: Uuid
  usuario_id: Uuid
  papel: Papel
  nome_exibicao: string
  registro_crp: string | null
  ativo: boolean
}

export interface Convite {
  id: Uuid
  clinica_id: Uuid
  email: string
  papel: Papel
  expira_em: Instante
  usado_em: Instante | null
  criado_por: Uuid
  criado_em: Instante
}

export interface Paciente extends Escopo, Datas {
  id: Uuid
  nome: string
  nascimento: DataISO | null
  escola: string | null
  queixa: string
  inicio: DataISO
  situacao: Situacao
  situacao_nota: string | null
  pausa_ate: DataISO | null
}

export interface Responsavel extends Escopo, Datas {
  id: Uuid
  paciente_id: Uuid
  nome: string
  parentesco: string
  telefone: string | null
  principal: boolean
}

export interface Objetivo extends Escopo, Datas {
  id: Uuid
  paciente_id: Uuid
  texto: string
  status: StatusObjetivo
  desde: DataISO
  alcancado_em: Instante | null
}

export interface Sessao extends Escopo, Datas {
  id: Uuid
  paciente_id: Uuid
  data: DataISO
  inicio: string // 'HH:MM:SS'
  duracao_min: Duracao
  fuso: string
  tipo: TipoAtendimento
  nota: string | null
  status: StatusSessao
}

export interface Evolucao extends Escopo, Datas {
  id: Uuid
  paciente_id: Uuid
  sessao_id: Uuid | null
  /** Esta linha corrige outra (retificação). */
  retifica_id?: Uuid | null
  data: DataISO
  duracao_min: Duracao
  tipo: TipoAtendimento
  temas: string
  intervencoes: string | null
  humor: number | null
  risco: Risco
  combinados: string | null
}

export interface RascunhoEvolucao {
  usuario_id: Uuid
  paciente_id: Uuid
  conteudo: FormEvolucao
  atualizado_em: Instante
}

export interface Aplicacao extends Escopo {
  id: Uuid
  paciente_id: Uuid
  instrumento_codigo: CodigoInstrumento
  data: DataISO
  pontuacao: number
  item9: number | null
  foto_path: string | null
  retifica_id?: Uuid | null
  criado_em: Instante
}

export interface AplicacaoDominio extends Escopo {
  aplicacao_id: Uuid
  dominio: number
  contagem: number
}

export type FinalidadeConsentimento = 'tratamento' | 'registro_foto'

export interface Consentimento extends Escopo {
  id: Uuid
  paciente_id: Uuid
  responsavel_id: Uuid
  finalidade: FinalidadeConsentimento
  versao_texto: string
  canal: CanalConsentimento
  concedido_em: Instante
  revogado_em: Instante | null
}

export interface Acompanhamento extends Escopo, Datas {
  id: Uuid
  paciente_id: Uuid
  tipo: TipoAcompanhamento
  instrumento_codigo: CodigoInstrumento | null
  previsto_para: DataISO
  descricao: string | null
  concluido_em: Instante | null
}

/** view sessao_pendente */
export interface SessaoPendente {
  id: Uuid
  paciente_id: Uuid
  paciente_nome: string
  data: DataISO
  inicio: string
  fim: string
  tipo: TipoAtendimento
  nota: string | null
}

/** view frequencia_semanal */
export interface FrequenciaSemanal {
  paciente_id: Uuid
  semana: DataISO
  /** Sessões passadas com presença informada (realizada, falta, falta sem aviso ou com evolução). */
  previstas: number
  presentes: number
  /** Passadas, ainda 'agendada' e sem evolução: fora do denominador. */
  nao_informadas: number
  percentual: number | null
}

// ---- Entradas das RPCs ----
// Forma usada pelas telas; api.ts traduz para os parâmetros nomeados p_* do contrato.
// Trocar pelos tipos gerados (database.types.ts) quando chegarem.

export interface CriarPacienteEntrada {
  nome: string
  nascimento: DataISO | null
  escola: string | null
  queixa: string
  inicio?: DataISO
  responsavel: { nome: string; parentesco: string; telefone: string | null }
  consentimento: { versao_texto: string; canal: CanalConsentimento; foto: boolean }
}

export interface AgendarSessaoEntrada {
  paciente_id: Uuid
  data: DataISO
  inicio: string // 'HH:MM'
  duracao_min: Duracao
  tipo: TipoAtendimento
  nota: string | null
}

export interface RegistrarAplicacaoEntrada {
  paciente_id: Uuid
  instrumento_codigo: CodigoInstrumento
  data: DataISO
  pontuacao: number
  item9: number | null
  foto_path: string | null
  /** Contagens na ordem de instrumento.dominios; com domínios o banco soma e ignora `pontuacao`. */
  dominios: number[] | null
  /** Retificação: id da aplicação que esta corrige. */
  retifica_id?: Uuid | null
}

/** Forma do formulário de evolução (vai inteira para rascunho_evolucao.conteudo). */
export interface FormEvolucao {
  paciente_id: Uuid | ''
  sessao_id: Uuid | null
  tipo: TipoAtendimento
  data: DataISO
  duracao_min: Duracao
  objetivos: Uuid[]
  temas: string
  intervencoes: string
  humor: number | null
  risco: Risco | null
  combinados: string
}

export const VERSAO_TERMO = 'termo-v1-2026-12'
export const BUCKET_FOTO = 'aplicacao-foto'

/** Erro do PostgREST/Postgres como chega do supabase-js. */
export interface ErroBanco {
  code?: string
  message: string
  details?: string | null
  hint?: string | null
}
