// Linhas do banco: vêm de `database.types.ts` (supabase gen types, gerado pela sessão de banco; não editar).
// O banco usa text + check em vez de enum, então o gerado diz `string`; aqui só se estreitam essas colunas
// para os valores do contrato. Colunas de escopo (clinica_id, terapeuta_id) vêm dos defaults: o cliente nunca as envia.
import type { Database } from './database.types'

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
export type FinalidadeConsentimento = 'tratamento' | 'registro_foto'

type T = Database['public']['Tables']
type V = Database['public']['Views']
/** Linha gerada com as colunas de check trocadas pelos valores do contrato. */
type Com<R, O> = Omit<R, keyof O> & O

export type Clinica = T['clinica']['Row']
export type Membro = Com<T['membro']['Row'], { papel: Papel }>
export type Convite = Com<T['convite']['Row'], { papel: Papel }>
export type Paciente = Com<T['paciente']['Row'], { situacao: Situacao }>
export type Responsavel = T['responsavel']['Row']
export type Objetivo = Com<T['objetivo']['Row'], { status: StatusObjetivo }>
/** `periodo` é do banco (default + trigger): o front não lê nem envia. */
export type Sessao = Com<Omit<T['sessao']['Row'], 'periodo'>, { duracao_min: Duracao; tipo: TipoAtendimento; status: StatusSessao }>
/** `retifica_id`: esta linha corrige outra (retificação). */
export type Evolucao = Com<T['evolucao']['Row'], { duracao_min: Duracao; tipo: TipoAtendimento; risco: Risco }>
export type RascunhoEvolucao = Com<T['rascunho_evolucao']['Row'], { conteudo: FormEvolucao }>
export type Aplicacao = Com<T['aplicacao']['Row'], { instrumento_codigo: CodigoInstrumento }>
export type AplicacaoDominio = T['aplicacao_dominio']['Row']
export type Consentimento = Com<T['consentimento']['Row'], { finalidade: FinalidadeConsentimento; canal: CanalConsentimento }>
export type Acompanhamento = Com<T['acompanhamento']['Row'], { tipo: TipoAcompanhamento; instrumento_codigo: CodigoInstrumento | null }>

/** view sessao_pendente */
export type SessaoPendente = Com<V['sessao_pendente']['Row'], { tipo: TipoAtendimento }>

/**
 * view frequencia_semanal. O gerado traz as colunas de view como anuláveis; `api.frequencia` normaliza.
 * previstas: sessões passadas com presença informada; nao_informadas: passadas, ainda 'agendada' e sem evolução.
 */
export type FrequenciaSemanal = Com<V['frequencia_semanal']['Row'], { semana: DataISO; previstas: number; presentes: number; nao_informadas: number }>

// ---- Entradas das RPCs ----
// Forma usada pelas telas; api.ts traduz para os parâmetros nomeados p_* do contrato.

export interface CriarPacienteEntrada {
  nome: string
  nascimento: DataISO | null
  escola: string | null
  queixa: string
  inicio?: DataISO
  responsavel: { nome: string; parentesco: string; telefone: string | null }
  consentimento: { versao_texto: string; canal: CanalConsentimento; foto: boolean }
}

export type Frequencia = 'semanal' | 'quinzenal' | 'mensal'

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
