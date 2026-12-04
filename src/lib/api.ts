// Única porta de dados do app: toda chamada ao Supabase (auth incluído) passa por aqui.
// Com VITE_MOCK=1 (só em dev) a implementação em memória de api.mock.ts entra no lugar.
// ponytail: listas trazem tudo da terapeuta (sem paginação); paginar quando passar de algumas centenas de linhas.
import type {
  Acompanhamento,
  AgendarSessaoEntrada,
  Aplicacao,
  AplicacaoDominio,
  Convite,
  CriarPacienteEntrada,
  DataISO,
  Evolucao,
  FormEvolucao,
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
  Uuid,
} from './contrato'
import { BUCKET_FOTO } from './contrato'
import type { Garantia } from './regras'
import { STORAGE_KEY, supabase } from './supabase'

export interface Conta {
  usuarioId: Uuid
  email: string
  nome: string
  papel: Papel | null
  clinicaId: Uuid | null
  garantia: Garantia
}

export interface MfaNovo {
  factorId: string
  qr: string
  segredo: string
}

export type NovaEvolucao = Omit<Evolucao, 'id' | 'clinica_id' | 'terapeuta_id' | 'criado_em' | 'atualizado_em'>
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
    cadastrar(nome: string, email: string, senha: string): Promise<void>
    confirmarCadastro(email: string, codigo: string): Promise<void>
    reenviarCadastro(email: string): Promise<void>
    pedirRecuperacao(email: string): Promise<void>
    confirmarRecuperacao(email: string, codigo: string): Promise<void>
    novaSenha(senha: string): Promise<void>
    iniciarMfa(): Promise<MfaNovo>
    confirmarMfa(factorId: string, codigo: string): Promise<void>
    desafiarMfa(codigo: string): Promise<void>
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
  rascunho(pacienteId: Uuid): Promise<RascunhoEvolucao | null>

  criarPaciente(e: CriarPacienteEntrada): Promise<Uuid>
  atualizarPaciente(id: Uuid, e: EdicaoPaciente): Promise<void>
  atualizarResponsavel(id: Uuid, e: EdicaoResponsavel): Promise<void>
  criarObjetivo(pacienteId: Uuid, texto: string): Promise<void>
  atualizarObjetivo(id: Uuid, status: StatusObjetivo): Promise<void>
  criarEvolucao(e: NovaEvolucao, objetivos: Uuid[]): Promise<Uuid>
  salvarRascunho(pacienteId: Uuid, conteudo: FormEvolucao): Promise<void>
  apagarRascunho(pacienteId: Uuid): Promise<void>
  agendarSessoes(e: AgendarSessaoEntrada, semanas: number): Promise<Uuid[]>
  atualizarSessao(id: Uuid, status: StatusSessao): Promise<void>
  registrarAplicacao(e: RegistrarAplicacaoEntrada): Promise<Uuid>
  enviarFoto(foto: Blob, clinicaId: Uuid, usuarioId: Uuid): Promise<string>
  urlFoto(path: string): Promise<string>
  apagarFoto(path: string): Promise<void>
  criarAcompanhamento(e: NovoAcompanhamento): Promise<void>
  concluirAcompanhamento(id: Uuid, concluido: boolean): Promise<void>
  criarConvite(email: string, papel: Papel): Promise<void>
  apagarConvite(id: Uuid): Promise<void>
}

// ---------------- implementação real ----------------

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
      const aal = await db.auth.mfa.getAuthenticatorAssuranceLevel()
      const c = claims(s.access_token)
      return {
        usuarioId: s.user.id,
        email: s.user.email ?? '',
        nome: String(s.user.user_metadata?.nome ?? s.user.email ?? ''),
        papel: (c.papel as Papel | undefined) ?? null,
        clinicaId: (c.clinica_id as string | undefined) ?? null,
        garantia: {
          aal: aal.data?.currentLevel === 'aal2' ? 'aal2' : 'aal1',
          temFator: aal.data?.nextLevel === 'aal2',
        },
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
    async cadastrar(nome, email, senha) {
      ok(await db.auth.signUp({ email: email.trim(), password: senha, options: { data: { nome: nome.trim() } } }))
    },
    async confirmarCadastro(email, codigo) {
      ok(await db.auth.verifyOtp({ email: email.trim(), token: codigo.replace(/\s/g, ''), type: 'signup' }))
    },
    async reenviarCadastro(email) {
      ok(await db.auth.resend({ type: 'signup', email: email.trim() }))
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
    async iniciarMfa() {
      // Fator não verificado de tentativa anterior bloqueia novo enroll: remove antes.
      const lista = ok<{ all: { id: string; factor_type: string; status: string }[] }>(await db.auth.mfa.listFactors())
      for (const f of lista.all.filter((f) => f.factor_type === 'totp' && f.status !== 'verified'))
        ok(await db.auth.mfa.unenroll({ factorId: f.id }))
      const d = ok<{ id: string; totp: { qr_code: string; secret: string } }>(
        await db.auth.mfa.enroll({ factorType: 'totp', friendlyName: `App autenticador ${Date.now()}` }),
      )
      return { factorId: d.id, qr: d.totp.qr_code, segredo: d.totp.secret }
    },
    async confirmarMfa(factorId, codigo) {
      ok(await db.auth.mfa.challengeAndVerify({ factorId, code: codigo.replace(/\s/g, '') }))
    },
    async desafiarMfa(codigo) {
      const lista = ok<{ totp: { id: string; status: string }[] }>(await db.auth.mfa.listFactors())
      const f = lista.totp.find((x) => x.status === 'verified')
      if (!f) throw { code: 'mfa_factor_not_found', message: 'Sem fator' }
      ok(await db.auth.mfa.challengeAndVerify({ factorId: f.id, code: codigo.replace(/\s/g, '') }))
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
  frequencia: async (desde) => ok(await db.from('frequencia_semanal').select('*').gte('semana', desde)),
  aplicacoes: async () => ok(await db.from('aplicacao').select('*').order('data').order('criado_em')),
  aplicacaoDominios: async () => ok(await db.from('aplicacao_dominio').select('*')),
  acompanhamentos: async () => ok(await db.from('acompanhamento').select('*').order('previsto_para')),
  convites: async () => ok(await db.from('convite').select('*').is('usado_em', null).order('criado_em', { ascending: false })),
  rascunho: async (pacienteId) =>
    ok(await db.from('rascunho_evolucao').select('*').eq('paciente_id', pacienteId).maybeSingle()),

  criarPaciente: async (e) => ok(await db.rpc('criar_paciente', { p: e })),
  atualizarPaciente: async (id, e) => void ok(await db.from('paciente').update(e).eq('id', id)),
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
  salvarRascunho: async (paciente_id, conteudo) =>
    void ok(
      await db
        .from('rascunho_evolucao')
        .upsert({ paciente_id, conteudo, atualizado_em: new Date().toISOString() }, { onConflict: 'usuario_id,paciente_id' }),
    ),
  apagarRascunho: async (pacienteId) => void ok(await db.from('rascunho_evolucao').delete().eq('paciente_id', pacienteId)),
  agendarSessoes: async (e, semanas) => ok(await db.rpc('agendar_sessoes', { p: e, semanas })),
  atualizarSessao: async (id, status) => void ok(await db.from('sessao').update({ status }).eq('id', id)),
  registrarAplicacao: async (e) => ok(await db.rpc('registrar_aplicacao', { p: e })),
  async enviarFoto(foto, clinicaId, usuarioId) {
    const path = `${clinicaId}/${usuarioId}/${crypto.randomUUID()}.jpg`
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
}

export const api: Api = import.meta.env.VITE_MOCK === '1' ? (await import('./api.mock')).apiMock : apiReal
