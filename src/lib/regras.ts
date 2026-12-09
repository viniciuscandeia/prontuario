// Regras puras (sem React, sem rede): validações, alertas do painel, guarda de rota e erros do banco.
import type { CodigoInstrumento, DataISO, FormEvolucao, Frequencia, FrequenciaSemanal } from './contrato'
import { diaDaSemana, diasEntre, hhmm, minutos, segundaDe, somarDias } from './datas'
import { INSTRUMENTOS } from './instrumentos'

export type Erros<K extends string = string> = Partial<Record<K, string>>

/** Primeiro campo com erro, na ordem do formulário (para mover o foco). */
export const primeiroErro = <K extends string>(erros: Erros<K>, ordem: readonly K[]) =>
  ordem.find((k) => erros[k]) ?? null

const vazio = (s: string | null | undefined) => !s || !s.trim()

// ---------- Auth ----------

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const SENHA_MIN = 8

export function validarEmail(email: string): string | undefined {
  if (vazio(email)) return 'Informe o e-mail.'
  if (!EMAIL_RE.test(email.trim())) return 'Use um e-mail no formato nome@exemplo.com.'
}

export function validarSenha(senha: string): string | undefined {
  if (!senha) return 'Crie uma senha.'
  if ([...senha].length < SENHA_MIN) return `Use pelo menos ${SENHA_MIN} caracteres.`
}

export function validarCodigo(codigo: string): string | undefined {
  const c = codigo.replace(/\s/g, '')
  if (!c) return 'Informe o código de 6 dígitos.'
  if (!/^\d{6}$/.test(c)) return 'O código tem 6 dígitos, só números.'
}

export function validarCadastro(f: { nome: string; email: string; senha: string }) {
  const e: Erros<'nome' | 'email' | 'senha'> = {}
  if (vazio(f.nome)) e.nome = 'Informe seu nome.'
  e.email = validarEmail(f.email)
  e.senha = validarSenha(f.senha)
  return limpar(e)
}

function limpar<T extends Erros>(e: T): T {
  for (const k of Object.keys(e)) if (!e[k]) delete e[k]
  return e
}

// ---------- Paciente ----------

export interface FormPaciente {
  nome: string
  nascimento: string
  escola: string
  queixa: string
  respNome: string
  respParentesco: string
  respTelefone: string
  consentimento: boolean
  canal: 'presencial_assinado' | 'digital'
}

export type CampoPaciente = 'nome' | 'nascimento' | 'respNome' | 'respParentesco' | 'respTelefone' | 'queixa' | 'consentimento'
export const ORDEM_PACIENTE: CampoPaciente[] = ['nome', 'nascimento', 'respNome', 'respParentesco', 'respTelefone', 'queixa', 'consentimento']

export function validarPaciente(f: FormPaciente, hojeISO: DataISO, novo: boolean) {
  const e: Erros<CampoPaciente> = {}
  if (vazio(f.nome)) e.nome = 'Informe o nome completo do paciente.'
  if (f.nascimento && f.nascimento > hojeISO) e.nascimento = 'A data de nascimento não pode ser futura.'
  if (vazio(f.respNome)) e.respNome = 'Informe o nome do responsável.'
  if (vazio(f.respParentesco)) e.respParentesco = 'Informe o parentesco. Ex.: mãe, pai, avó.'
  const dig = f.respTelefone.replace(/\D/g, '')
  if (dig && (dig.length < 10 || dig.length > 13)) e.respTelefone = 'Use o telefone com DDD. Ex.: (11) 98765-4321.'
  if (vazio(f.queixa)) e.queixa = 'Descreva a queixa principal.'
  if (novo && !f.consentimento) e.consentimento = 'Registre o consentimento do responsável para iniciar o tratamento.'
  return e
}

/** Normaliza para E.164 (+55...) quando der; senão devolve o texto como veio. */
export function telefoneE164(t: string): string | null {
  const s = t.trim()
  if (!s) return null
  let d = s.replace(/\D/g, '')
  if (d.length === 10 || d.length === 11) d = '55' + d
  return d.length >= 12 && d.length <= 13 ? '+' + d : s
}

/** "+5511987654321" → "(11) 98765-4321" */
export function telefoneExibicao(t: string | null): string {
  if (!t) return ''
  const d = t.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return t
}

// ---------- Evolução ----------

export type CampoEvolucao = 'paciente' | 'data' | 'temas' | 'risco' | 'combinados'
export const ORDEM_EVOLUCAO: CampoEvolucao[] = ['paciente', 'data', 'temas', 'risco', 'combinados']

export function validarEvolucao(f: FormEvolucao, hojeISO: DataISO) {
  const e: Erros<CampoEvolucao> = {}
  if (!f.paciente_id) e.paciente = 'Escolha o paciente.'
  if (!f.data) e.data = 'Informe a data da sessão.'
  else if (f.data > hojeISO) e.data = 'A data da sessão não pode ser futura.'
  if (vazio(f.temas)) e.temas = 'Descreva ao menos os temas da sessão.'
  if (f.risco === null) e.risco = 'Indique se há sinais de risco.'
  if (f.risco === 2 && vazio(f.combinados))
    e.combinados = 'Com risco marcado, registre o plano de segurança e os próximos passos.'
  return e
}

// ---------- Agenda ----------

export const H0 = 8
export const H1 = 20

export type CampoAgenda = 'paciente' | 'data' | 'inicio' | 'quantidade'
export const ORDEM_AGENDA: CampoAgenda[] = ['paciente', 'data', 'inicio', 'quantidade']

export const maxSessoes = (f: Frequencia) => (f === 'mensal' ? 12 : 26)

/** Datas da série (espelha a RPC agendar_sessoes). Mensal: mesmo dia da semana e posição no mês; 5ª inexistente vira a última. */
export function datasDaSerie(data: DataISO, freq: Frequencia, n: number): DataISO[] {
  return Array.from({ length: n }, (_, k) => {
    if (freq === 'semanal') return somarDias(data, 7 * k)
    if (freq === 'quinzenal') return somarDias(data, 14 * k)
    const [y, m, d] = data.split('-').map(Number) as [number, number, number]
    const primeiro = new Date(Date.UTC(y, m - 1 + k, 1)).toISOString().slice(0, 10)
    const cand = somarDias(primeiro, ((diaDaSemana(data) - diaDaSemana(primeiro) + 7) % 7) + 7 * Math.floor((d - 1) / 7))
    return cand.slice(0, 7) === primeiro.slice(0, 7) ? cand : somarDias(cand, -7)
  })
}

export function validarAgendamento(f: { paciente: string; data: string; inicio: string; duracao: number; repeticao: '' | Frequencia; quantidade: string }) {
  const e: Erros<CampoAgenda> = {}
  if (!f.paciente) e.paciente = 'Escolha o paciente.'
  if (!f.data) e.data = 'Informe a data.'
  else if (diaDaSemana(f.data) === 7) e.data = 'Domingo não tem atendimento. Escolha de segunda a sábado.'
  const ini = /^\d{2}:\d{2}$/.test(f.inicio) ? minutos(f.inicio) : NaN
  if (Number.isNaN(ini) || ini < H0 * 60 || ini + f.duracao > H1 * 60)
    e.inicio = `Use um horário entre ${hhmm(H0 * 60)} e ${hhmm(H1 * 60 - f.duracao)}.`
  if (f.repeticao) {
    const n = Number(f.quantidade)
    const max = maxSessoes(f.repeticao)
    if (!/^\d+$/.test(f.quantidade.trim()) || n < 2 || n > max) e.quantidade = `Use de 2 a ${max} sessões.`
  }
  return e
}

// ---------- Aplicação de instrumento ----------

export type CampoAplicacao = 'paciente' | 'instrumento' | 'data' | 'dominios' | 'pontuacao' | 'item9'
export const ORDEM_APLICACAO: CampoAplicacao[] = ['paciente', 'instrumento', 'data', 'dominios', 'pontuacao', 'item9']

const inteiro = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s) : NaN)

export function somaDominios(codigo: CodigoInstrumento, valores: string[]): number {
  return INSTRUMENTOS[codigo].dominios.reduce((t, d, i) => {
    const v = inteiro(valores[i] ?? '')
    return t + (v >= 0 && v <= d.maximo ? v : 0)
  }, 0)
}

export function dominioValido(codigo: CodigoInstrumento, i: number, valor: string) {
  const v = inteiro(valor)
  const d = INSTRUMENTOS[codigo].dominios[i]
  return !!d && v >= 0 && v <= d.maximo
}

export function validarAplicacao(
  f: { paciente: string; codigo: CodigoInstrumento; data: string; pontuacao: string; item9: string; dominios: string[] },
  ctx: { idade: number | null; primeiroNome: string; hoje: DataISO },
) {
  const e: Erros<CampoAplicacao> = {}
  const I = INSTRUMENTOS[f.codigo]
  if (!f.paciente) e.paciente = 'Escolha o paciente.'
  else if (I.idade && ctx.idade !== null && (ctx.idade < I.idade[0] || ctx.idade > I.idade[1]))
    e.instrumento = `${I.nome} é indicado de ${I.idade[0]} a ${I.idade[1]} anos; ${ctx.primeiroNome} tem ${ctx.idade}. Escolha outro instrumento.`
  if (!f.data) e.data = 'Informe a data da aplicação.'
  else if (f.data > ctx.hoje) e.data = 'A data da aplicação não pode ser futura.'
  if (I.dominios.length) {
    if (I.dominios.some((_, i) => !dominioValido(f.codigo, i, f.dominios[i] ?? '')))
      e.dominios = 'Preencha cada domínio com um número inteiro de 0 até o máximo indicado.'
  } else {
    const v = inteiro(f.pontuacao)
    if (!(v >= 0 && v <= I.maximo)) e.pontuacao = `Use um número inteiro de 0 a ${I.maximo}.`
  }
  if (f.codigo === 'PHQ-A' && f.item9 === '') e.item9 = 'Responda o item 9.'
  return e
}

// ---------- Alertas do painel ----------

export interface Queda {
  antes: number
  depois: number
  /** Percentuais das 8 semanas, da mais antiga à mais recente (null = sem sessão prevista). */
  serie: (number | null)[]
}

const media = (v: (number | null)[]) => {
  const n = v.filter((x): x is number => x !== null)
  return n.length ? n.reduce((a, b) => a + b, 0) / n.length : null
}

/**
 * Frequência em queda: média das 4 últimas semanas completas menos a das 4 anteriores ≤ −15 pontos.
 * A semana corrente fica de fora (ainda incompleta). Semana sem sessão prevista não entra na média.
 */
export function frequenciaEmQueda(semanas: Pick<FrequenciaSemanal, 'semana' | 'percentual'>[], hojeISO: DataISO): Queda | null {
  const seg = segundaDe(hojeISO)
  const porSemana = new Map(semanas.map((s) => [s.semana, s.percentual]))
  const serie = [8, 7, 6, 5, 4, 3, 2, 1].map((k) => porSemana.get(somarDias(seg, -7 * k)) ?? null)
  const antes = media(serie.slice(0, 4))
  const depois = media(serie.slice(4))
  // Compara as médias exatas; arredonda só para mostrar (80,5 → 66,49 é −14,01, não −15).
  if (antes === null || depois === null || depois - antes > -15) return null
  return { antes: Math.round(antes), depois: Math.round(depois), serie }
}

/** Dias desde a última evolução; sem nenhuma, desde o início do acompanhamento. */
export function diasSemEvolucao(ultima: DataISO | null, inicio: DataISO, hojeISO: DataISO): number {
  return diasEntre(ultima ?? inicio, hojeISO)
}

export const LIMITE_SEM_EVOLUCAO = 7
export const semEvolucaoRecente = (dias: number) => dias >= LIMITE_SEM_EVOLUCAO

// ---------- Prontuário imutável ----------

/** Contrato: evolução só aceita update nas 24 h após `criado_em`; depois, retificação. */
export const PRAZO_EDICAO_MS = 24 * 3600 * 1000
export const editavel = (criadoEm: string, agora = Date.now()) => agora - Date.parse(criadoEm) < PRAZO_EDICAO_MS
/** Código próprio do front: o update fora do prazo não dá erro no banco (a RLS só não acha a linha). */
export const ERRO_PRAZO = 'prazo_24h'

/** Some com as linhas que outra retificou (retifica_id aponta a original); fica a versão vigente. */
export function vigentes<T extends { id: string; retifica_id?: string | null }>(l: T[]): T[] {
  const corrigidas = new Set(l.map((x) => x.retifica_id).filter(Boolean))
  return l.filter((x) => !corrigidas.has(x.id))
}

/**
 * Evoluções vigentes, cada uma ligada à sessão da agenda. A retificação é gravada sem `sessao_id`
 * (o banco tem índice único por sessão e a original já ocupa a vaga); aqui ela herda a sessão
 * da primeira versão da cadeia `retifica_id` que tiver uma.
 */
export function evolucoesVigentes<T extends { id: string; retifica_id?: string | null; sessao_id: string | null }>(l: T[]): T[] {
  const porId = new Map(l.map((x) => [x.id, x]))
  const sessaoDa = (x: T | undefined, visto = new Set<string>()): string | null => {
    if (!x || visto.has(x.id)) return null
    visto.add(x.id)
    return x.sessao_id ?? sessaoDa(x.retifica_id ? porId.get(x.retifica_id) : undefined, visto)
  }
  return vigentes(l).map((x) => (x.sessao_id || !x.retifica_id ? x : { ...x, sessao_id: sessaoDa(x) }))
}

// ---------- Erros do banco ----------

export interface ErroTraduzido {
  mensagem: string
  /** Campo do formulário a destacar, quando o erro aponta um. */
  campo?: string
  /** 42501: sem permissão sobre o registro. */
  permissao?: boolean
}

export const MSG_SOBREPOSICAO = 'Já existe sessão nesse horário. Escolha outro horário.'

/** Traduz erro do PostgREST/Postgres (contrato: 23P01, 23514, 42501, P0001). */
export function traduzirErro(e: unknown): ErroTraduzido {
  const err = (e ?? {}) as { code?: string; message?: string }
  const msg = err.message ?? ''
  switch (err.code) {
    case '23P01':
      return { mensagem: MSG_SOBREPOSICAO, campo: 'inicio' }
    case '23514': {
      const m = msg.toLowerCase()
      if (m.includes('risco') || m.includes('combinados'))
        return { mensagem: 'Com risco marcado, registre o plano de segurança e os próximos passos.', campo: 'combinados' }
      if (m.includes('domingo') || m.includes('dow') || m.includes('dia_semana'))
        return { mensagem: 'Domingo não tem atendimento. Escolha de segunda a sábado.', campo: 'data' }
      if (m.includes('horario') || m.includes('inicio'))
        return { mensagem: `Use um horário entre ${hhmm(H0 * 60)} e ${hhmm(H1 * 60)}, contando a duração.`, campo: 'inicio' }
      if (m.includes('item9')) return { mensagem: 'Responda o item 9 (só existe no PHQ-A).', campo: 'item9' }
      if (m.includes('foto_path')) return { mensagem: 'A foto não pôde ser ligada a esta aplicação. Envie de novo.' }
      if (m.includes('preenchido')) return { mensagem: 'Preencha os campos obrigatórios.' }
      return { mensagem: 'Algum valor está fora do permitido. Revise o formulário.' }
    }
    case '42501':
      return { mensagem: 'Você não tem acesso a este registro.', permissao: true }
    case 'P0001':
      return { mensagem: msg || 'Não foi possível salvar. Revise os dados.' }
    case '23505':
      if (msg.includes('retifica')) return { mensagem: 'Esse registro já foi retificado. Volte à ficha e corrija a versão mais recente.' }
      return { mensagem: 'Já existe um registro igual. Confira a lista antes de repetir.' }
    case ERRO_PRAZO:
      return { mensagem: 'Passaram 24 h desde o registro e a evolução não pode mais ser editada. Volte à ficha e use “Retificar”.' }
  }
  if (msg.includes('Failed to fetch') || msg.includes('NetworkError'))
    return { mensagem: 'Sem conexão com o servidor. Verifique a internet e tente de novo.' }
  return { mensagem: 'Não foi possível concluir. Tente de novo em instantes.' }
}

/** Erros do Supabase Auth (campo `code` do AuthError) em pt-BR. */
export function traduzirErroAuth(e: unknown): string {
  const err = (e ?? {}) as { code?: string; message?: string; status?: number }
  switch (err.code) {
    case 'invalid_credentials':
      return 'E-mail ou senha incorretos.'
    case 'email_not_confirmed':
      return 'Este cadastro não foi concluído. Peça um novo convite à administradora.'
    case 'otp_expired':
    case 'otp_disabled':
      return 'Código incorreto ou expirado. Confira o e-mail mais recente ou peça um novo código.'
    case 'weak_password':
      return `Senha fraca. Use pelo menos ${SENHA_MIN} caracteres, de preferência uma frase.`
    case 'same_password':
      return 'A nova senha precisa ser diferente da anterior.'
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Muitas tentativas seguidas. Aguarde um minuto e tente de novo.'
    case 'user_already_exists':
    case 'email_exists':
      return 'Esse e-mail já tem cadastro. Entre ou recupere a senha.'
    case 'signup_disabled':
    case 'hook_payload_invalid_content_type':
    case 'hook_timeout':
      return 'Cadastro só por convite. Use o e-mail que recebeu o convite.'
    case 'session_not_found':
    case 'refresh_token_not_found':
      return 'Sua sessão terminou. Entre de novo.'
  }
  // Hook "before user created" sem convite: HTTP 400 com mensagem genérica (contrato).
  if (/invite|convite|concluir o cadastro/i.test(err.message ?? ''))
    return 'Cadastro só por convite. Use o e-mail que recebeu o convite.'
  if ((err.message ?? '').includes('fetch')) return 'Sem conexão com o servidor. Verifique a internet e tente de novo.'
  return 'Não foi possível concluir. Tente de novo em instantes.'
}

/** Link mailto: com o convite pronto; sai do programa de e-mail da administradora. Só e-mail, link e prazo: nenhum dado clínico. */
export function mailtoConvite(email: string, siteUrl: string, validoAte: string, conviteId: string): string {
  const assunto = 'Convite para o Prontuário infantojuvenil'
  const corpo = [
    'Olá!',
    '',
    'Você foi convidada(o) para usar o Prontuário infantojuvenil.',
    '',
    `1. Abra este link (ele é pessoal, não repasse): ${siteUrl}cadastro?convite=${conviteId}`,
    `2. Cadastre-se com este e-mail: ${email}`,
    '',
    `O convite vale até ${validoAte}.`,
  ].join('\n')
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(corpo)}`
}
