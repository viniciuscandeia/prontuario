// Única porta de dados do app: toda chamada ao Supabase (auth incluído) passa por aqui.
// Com VITE_MOCK=1 (só em dev) a implementação em memória de api.mock.ts entra no lugar.
// ponytail: listas trazem tudo da terapeuta (sem paginação); paginar quando passar de algumas centenas de linhas.
import type {
  Acompanhamento,
  AgendarSessaoEntrada,
  Aplicacao,
  AplicacaoDominio,
  Convite,
  Membro,
  CriarPacienteEntrada,
  DataISO,
  Evolucao,
  FormEvolucao,
  Frequencia,
  FrequenciaSemanal,
  Objetivo,
  Paciente,
  Papel,
  RascunhoEvolucao,
  RegistrarAplicacaoEntrada,
  Responsavel,
  Sessao,
  SessaoPendente,
  StatusObjetivo,
  StatusSessao,
  TipoAcompanhamento,
  CodigoInstrumento,
  Consentimento,
  Uuid,
} from './contrato'
import { BUCKET_FOTO } from './contrato'
import type { Database, Json } from './database.types'
import { ERRO_PRAZO } from './regras'
import { STORAGE_KEY, supabase } from './supabase'

export interface Conta {
  usuarioId: Uuid
  email: string
  nome: string
  papel: Papel | null
  clinicaId: Uuid | null
}

export type CamposEvolucao = Pick<Evolucao, 'data' | 'duracao_min' | 'tipo' | 'temas' | 'intervencoes' | 'humor' | 'risco' | 'combinados'>
export type NovaEvolucao = Omit<Evolucao, 'id' | 'clinica_id' | 'terapeuta_id' | 'criado_em' | 'atualizado_em' | 'retifica_id'> & { retifica_id?: Uuid | null }
export type EdicaoPaciente = Partial<Pick<Paciente, 'nome' | 'nascimento' | 'escola' | 'queixa' | 'situacao' | 'situacao_nota' | 'pausa_ate'>>
export type EdicaoResponsavel = Partial<Pick<Responsavel, 'nome' | 'parentesco' | 'telefone'>>
export interface NovoAcompanhamento {
  paciente_id: Uuid
  tipo: TipoAcompanhamento
  instrumento_codigo: CodigoInstrumento | null
  previsto_para: DataISO
  descricao: string | null
}

export interface Api {
  modo: 'real' | 'mock'
  storageKey: string
  auth: {
    conta(): Promise<Conta | null>
    /** Avisa quando a sessão desta aba pode ter mudado. Devolve a função que cancela. */
    aoMudar(cb: () => void): () => void
    entrar(email: string, senha: string): Promise<void>
    /** Com o id do convite (link do e-mail da administradora); já abre a sessão. */
    cadastrar(nome: string, email: string, senha: string, convite: string): Promise<void>
    pedirRecuperacao(email: string): Promise<void>
    confirmarRecuperacao(email: string, codigo: string): Promise<void>
    novaSenha(senha: string): Promise<void>
    sair(): Promise<void>
  }
  pacientes(): Promise<Paciente[]>
  responsaveis(): Promise<Responsavel[]>
  objetivos(): Promise<Objetivo[]>
  evolucoes(): Promise<Evolucao[]>
  evolucaoObjetivos(): Promise<{ evolucao_id: Uuid; objetivo_id: Uuid }[]>
  sessoes(de: DataISO, ate: DataISO): Promise<Sessao[]>
  sessoesPendentes(): Promise<SessaoPendente[]>
  frequencia(desde: DataISO): Promise<FrequenciaSemanal[]>
  aplicacoes(): Promise<Aplicacao[]>
  aplicacaoDominios(): Promise<AplicacaoDominio[]>
  acompanhamentos(): Promise<Acompanhamento[]>
  convites(): Promise<Convite[]>
  consentimentos(): Promise<Consentimento[]>
  rascunho(pacienteId: Uuid): Promise<RascunhoEvolucao | null>

  criarPaciente(e: CriarPacienteEntrada): Promise<Uuid>
  atualizarPaciente(id: Uuid, e: EdicaoPaciente): Promise<void>
  apagarPaciente(id: Uuid): Promise<void>
  atualizarResponsavel(id: Uuid, e: EdicaoResponsavel): Promise<void>
  criarObjetivo(pacienteId: Uuid, texto: string): Promise<void>
  atualizarObjetivo(id: Uuid, status: StatusObjetivo): Promise<void>
  criarEvolucao(e: NovaEvolucao, objetivos: Uuid[]): Promise<Uuid>
  /** Só nas 24 h após o registro; fora do prazo lança `{ code: ERRO_PRAZO }`. */
  atualizarEvolucao(id: Uuid, e: CamposEvolucao, objetivos: { incluir: Uuid[]; tirar: Uuid[] }): Promise<void>
  salvarRascunho(pacienteId: Uuid, conteudo: FormEvolucao): Promise<void>
  apagarRascunho(pacienteId: Uuid): Promise<void>
  agendarSessoes(e: AgendarSessaoEntrada, quantidade: number, frequencia: Frequencia): Promise<Uuid[]>
  atualizarSessao(id: Uuid, status: StatusSessao): Promise<void>
  registrarAplicacao(e: RegistrarAplicacaoEntrada): Promise<Uuid>
  /** Caminho {clinica}/{terapeuta}/{paciente}/{uuid}.jpg; o Storage recusa sem consentimento 'registro_foto' ativo. */
  enviarFoto(foto: Blob, clinicaId: Uuid, usuarioId: Uuid, pacienteId: Uuid): Promise<string>
  urlFoto(path: string): Promise<string>
  apagarFoto(path: string): Promise<void>
  criarAcompanhamento(e: NovoAcompanhamento): Promise<void>
  concluirAcompanhamento(id: Uuid, concluido: boolean): Promise<void>
  criarConvite(email: string, papel: Papel): Promise<void>
  apagarConvite(id: Uuid): Promise<void>
  /** Consentimento 'registro_foto' para paciente já cadastrado, dado pelo responsável principal. */
  autorizarFoto(pacienteId: Uuid, responsavelId: Uuid, canal: Consentimento['canal'], versao: string): Promise<void>
  /** Definitivo: o banco grava a hora do servidor e não deixa desfazer. Autorizar de novo = autorizarFoto. */
  revogarConsentimento(id: Uuid): Promise<void>
  membros(): Promise<Membro[]>
  /** Só a administração, e nunca na própria linha (trigger no banco). */
  atualizarMembro(usuarioId: Uuid, e: { ativo?: boolean; papel?: Papel }): Promise<void>
}

// ---------------- implementação real ----------------

// Os tipos gerados não marcam argumento de função como anulável. Sem default no SQL: o banco aceita null,
// então só se ajusta o tipo. Com default: omitir (undefined) dá o mesmo null do default.
const nulo = (v: string | null) => v as string
const omitir = <X,>(v: X | null) => v ?? undefined

function ok<T>(r: { data: unknown; error: unknown }): T {
  if (r.error) throw r.error
  return r.data as T
}

/** Lê as claims do access token (clinica_id, papel) sem rede. */
function claims(token: string): Record<string, unknown> {
  try {
    const b = token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b), (c) => c.charCodeAt(0))))
  } catch {
    return {}
  }
}

const db = supabase

const apiReal: Api = {
  modo: 'real',
  storageKey: STORAGE_KEY,
  auth: {
    async conta() {
      const { data } = await db.auth.getSession()
      const s = data.session
      if (!s) return null
      const c = claims(s.access_token)
      return {
        usuarioId: s.user.id,
        email: s.user.email ?? '',
        // sem nome no cadastro: parte antes do @ (como membro.nome_exibicao), nunca o e-mail inteiro
        nome: String(s.user.user_metadata?.nome || (s.user.email ?? '').split('@')[0]),
        papel: (c.papel as Papel | undefined) ?? null,
        clinicaId: (c.clinica_id as string | undefined) ?? null,
      }
    },
    aoMudar(cb) {
      // O argumento `session` pode vir de outra aba (BroadcastChannel); ignorado de propósito.
      // setTimeout: o callback roda dentro do lock do auth (ver docs/auth.md).
      const { data } = db.auth.onAuthStateChange(() => void setTimeout(cb, 0))
      return () => data.subscription.unsubscribe()
    },
    async entrar(email, senha) {
      ok(await db.auth.signInWithPassword({ email: email.trim(), password: senha }))
    },
    async cadastrar(nome, email, senha, convite) {
      ok(await db.auth.signUp({ email: email.trim(), password: senha, options: { data: { nome: nome.trim(), convite } } }))
    },
    async pedirRecuperacao(email) {
      ok(await db.auth.resetPasswordForEmail(email.trim()))
    },
    async confirmarRecuperacao(email, codigo) {
      ok(await db.auth.verifyOtp({ email: email.trim(), token: codigo.replace(/\s/g, ''), type: 'recovery' }))
    },
    async novaSenha(senha) {
      ok(await db.auth.updateUser({ password: senha }))
    },
    async sair() {
      await db.auth.signOut({ scope: 'local' })
    },
  },

  pacientes: async () => ok(await db.from('paciente').select('*').order('nome')),
  responsaveis: async () => ok(await db.from('responsavel').select('*')),
  objetivos: async () => ok(await db.from('objetivo').select('*').order('criado_em')),
  evolucoes: async () => ok(await db.from('evolucao').select('*').order('data', { ascending: false }).order('criado_em', { ascending: false })),
  evolucaoObjetivos: async () => ok(await db.from('evolucao_objetivo').select('evolucao_id, objetivo_id')),
  sessoes: async (de, ate) =>
    ok(await db.from('sessao').select('*').gte('data', de).lte('data', ate).order('data').order('inicio')),
  sessoesPendentes: async () => ok(await db.from('sessao_pendente').select('*').order('data').order('inicio')),
  // Colunas de view chegam anuláveis nos tipos gerados; na prática só percentual é null.
  frequencia: async (desde) =>
    ok<Database['public']['Views']['frequencia_semanal']['Row'][]>(await db.from('frequencia_semanal').select('*').gte('semana', desde)).map((f) => ({
      ...f,
      semana: f.semana ?? '',
      previstas: f.previstas ?? 0,
      presentes: f.presentes ?? 0,
      nao_informadas: f.nao_informadas ?? 0,
    })),
  aplicacoes: async () => ok(await db.from('aplicacao').select('*').order('data').order('criado_em')),
  aplicacaoDominios: async () => ok(await db.from('aplicacao_dominio').select('*')),
  acompanhamentos: async () => ok(await db.from('acompanhamento').select('*').order('previsto_para')),
  convites: async () => ok(await db.from('convite').select('*').is('usado_em', null).order('criado_em', { ascending: false })),
  consentimentos: async () => ok(await db.from('consentimento').select('*').is('revogado_em', null)),
  rascunho: async (pacienteId) =>
    ok(await db.from('rascunho_evolucao').select('*').eq('paciente_id', pacienteId).maybeSingle()),

  criarPaciente: async (e) =>
    ok(
      await db.rpc('criar_paciente', {
        p_nome: e.nome,
        p_nascimento: nulo(e.nascimento),
        p_escola: nulo(e.escola),
        p_queixa: e.queixa,
        p_resp_nome: e.responsavel.nome,
        p_resp_parentesco: e.responsavel.parentesco,
        p_resp_telefone: nulo(e.responsavel.telefone),
        p_consent_versao: e.consentimento.versao_texto,
        p_consent_canal: e.consentimento.canal,
        p_consent_foto: e.consentimento.foto,
      }),
    ),
  atualizarPaciente: async (id, e) => void ok(await db.from('paciente').update(e).eq('id', id)),
  apagarPaciente: async (id) => void ok(await db.rpc('apagar_paciente', { p_paciente_id: id })),
  atualizarResponsavel: async (id, e) => void ok(await db.from('responsavel').update(e).eq('id', id)),
  criarObjetivo: async (paciente_id, texto) => void ok(await db.from('objetivo').insert({ paciente_id, texto })),
  atualizarObjetivo: async (id, status) => void ok(await db.from('objetivo').update({ status }).eq('id', id)),
  async criarEvolucao(e, objetivos) {
    // ponytail: dois inserts sem transação; se o segundo falhar a evolução fica sem objetivos marcados
    // (o erro aparece na tela). RPC dedicada se isso incomodar.
    const { id } = ok<{ id: Uuid }>(await db.from('evolucao').insert(e).select('id').single())
    if (objetivos.length)
      ok(await db.from('evolucao_objetivo').insert(objetivos.map((objetivo_id) => ({ evolucao_id: id, objetivo_id }))))
    return id
  },
  async atualizarEvolucao(id, e, { incluir, tirar }) {
    // Fora das 24 h a RLS não acha a linha: o update volta vazio, sem erro. Por isso o select.
    const l = ok<{ id: Uuid }[]>(await db.from('evolucao').update(e).eq('id', id).select('id'))
    if (!l.length) throw { code: ERRO_PRAZO, message: 'evolucao fora do prazo de edicao' }
    if (tirar.length) ok(await db.from('evolucao_objetivo').delete().eq('evolucao_id', id).in('objetivo_id', tirar))
    if (incluir.length) ok(await db.from('evolucao_objetivo').insert(incluir.map((objetivo_id) => ({ evolucao_id: id, objetivo_id }))))
  },
  salvarRascunho: async (paciente_id, conteudo) =>
    void ok(
      await db
        .from('rascunho_evolucao')
        .upsert({ paciente_id, conteudo: conteudo as unknown as NonNullable<Json>, atualizado_em: new Date().toISOString() }, { onConflict: 'usuario_id,paciente_id' }),
    ),
  apagarRascunho: async (pacienteId) => void ok(await db.from('rascunho_evolucao').delete().eq('paciente_id', pacienteId)),
  async agendarSessoes(e, quantidade, frequencia) {
    const r = ok<unknown[]>(
      await db.rpc('agendar_sessoes', {
        p_paciente_id: e.paciente_id,
        p_data: e.data,
        p_inicio: e.inicio,
        p_duracao_min: e.duracao_min,
        p_tipo: e.tipo,
        p_nota: omitir(e.nota),
        p_quantidade: quantidade,
        p_frequencia: frequencia,
      }),
    )
    // setof uuid: PostgREST devolve os valores; aceita também [{ agendar_sessoes: id }].
    return r.map((x) => (typeof x === 'string' ? x : (Object.values(x as object)[0] as string)))
  },
  atualizarSessao: async (id, status) => void ok(await db.from('sessao').update({ status }).eq('id', id)),
  registrarAplicacao: async (e) =>
    ok(
      await db.rpc('registrar_aplicacao', {
        p_paciente_id: e.paciente_id,
        p_instrumento_codigo: e.instrumento_codigo,
        p_data: e.data,
        p_pontuacao: e.dominios ? undefined : e.pontuacao,
        p_item9: omitir(e.item9),
        p_dominios: omitir(e.dominios),
        p_foto_path: omitir(e.foto_path),
        p_retifica_id: omitir(e.retifica_id ?? null),
      }),
    ),
  async enviarFoto(foto, clinicaId, usuarioId, pacienteId) {
    const path = `${clinicaId}/${usuarioId}/${pacienteId}/${crypto.randomUUID()}.jpg`
    ok(await db.storage.from(BUCKET_FOTO).upload(path, foto, { contentType: 'image/jpeg', upsert: false }))
    return path
  },
  async urlFoto(path) {
    return ok<{ signedUrl: string }>(await db.storage.from(BUCKET_FOTO).createSignedUrl(path, 60)).signedUrl
  },
  apagarFoto: async (path) => void ok(await db.storage.from(BUCKET_FOTO).remove([path])),
  criarAcompanhamento: async (e) => void ok(await db.from('acompanhamento').insert(e)),
  concluirAcompanhamento: async (id, concluido) =>
    void ok(await db.from('acompanhamento').update({ concluido_em: concluido ? new Date().toISOString() : null }).eq('id', id)),
  criarConvite: async (email, papel) => void ok(await db.from('convite').insert({ email: email.trim().toLowerCase(), papel })),
  apagarConvite: async (id) => void ok(await db.from('convite').delete().eq('id', id)),
  autorizarFoto: async (paciente_id, responsavel_id, canal, versao_texto) =>
    void ok(await db.from('consentimento').insert({ paciente_id, responsavel_id, finalidade: 'registro_foto', canal, versao_texto })),
  async revogarConsentimento(id) {
    const l = ok<unknown[]>(await db.from('consentimento').update({ revogado_em: new Date().toISOString() }).eq('id', id).is('revogado_em', null).select('id'))
    if (!l.length) throw { code: 'P0001', message: 'Essa autorização já tinha sido revogada.' }
  },
  membros: async () => ok(await db.from('membro').select('*').order('nome_exibicao')),
  atualizarMembro: async (usuario_id, e) => void ok(await db.from('membro').update(e).eq('usuario_id', usuario_id)),
}

export const api: Api = import.meta.env.VITE_MOCK === '1' ? (await import('./api.mock')).apiMock : apiReal
