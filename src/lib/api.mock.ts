// Implementação em memória do contrato, só para desenvolvimento (VITE_MOCK=1). Dados fictícios.
// Datas do protótipo (que fixava "hoje" em 02/12/2026) são deslocadas para a data real.
// Para simular falha de uma consulta: sessionStorage['prontuario:mock-falha'] = 'aplicacoes,sessoes'.
import type { Api, Conta } from './api'
import type {
  Acompanhamento,
  Aplicacao,
  AplicacaoDominio,
  Consentimento,
  Convite,
  Membro,
  Evolucao,
  FrequenciaSemanal,
  Objetivo,
  Paciente,
  RascunhoEvolucao,
  Responsavel,
  Sessao,
  SessaoPendente,
  StatusSessao,
  TipoAtendimento,
} from './contrato'
import { agoraHHMM, diaDaSemana, diasEntre, hhmm, hoje, minutos, segundaDe, somarDias } from './datas'
import { INSTRUMENTOS } from './instrumentos'
import { datasDaSerie, editavel, ERRO_PRAZO } from './regras'

const CLINICA = '00000000-0000-4000-8000-000000000001'
const EU = '00000000-0000-4000-8000-0000000000aa'
const HOJE = hoje()
const rel = (protoISO: string) => somarDias(HOJE, diasEntre('2026-12-02', protoISO))
const agoraISO = () => new Date().toISOString()
const uuid = () => crypto.randomUUID()
const esc = { clinica_id: CLINICA, terapeuta_id: EU }
const carimbo = () => ({ criado_em: agoraISO(), atualizado_em: agoraISO() })

function erro(code: string, message: string): never {
  throw { code, message }
}

// ---------- seed ----------

const P = (id: string, nome: string, anos: number, queixa: string, inicio: string, escola: string, extra: Partial<Paciente> = {}): Paciente => ({
  id,
  nome,
  nascimento: somarDias(HOJE, -Math.round(anos * 365.25) - 40),
  escola,
  queixa,
  inicio: rel(inicio),
  situacao: 'ativo',
  situacao_nota: null,
  pausa_ate: null,
  ...esc,
  ...carimbo(),
  ...extra,
})

const pacientes: Paciente[] = [
  P('p-rafael', 'Rafael Souza', 15, 'Ansiedade social', '2026-08-05', '1º ano do ensino médio'),
  P('p-livia', 'Lívia Martins', 9, 'Ansiedade de separação', '2026-03-04', '4º ano do fundamental'),
  P('p-helena', 'Helena Prado', 11, 'Luto (perda do avô)', '2026-05-13', '6º ano do fundamental'),
  P('p-tomas', 'Tomás Ribeiro', 16, 'Sintomas depressivos', '2026-07-01', '2º ano do ensino médio'),
  P('p-cecilia', 'Cecília Andrade', 13, 'Sintomas obsessivo-compulsivos', '2026-10-07', '8º ano do fundamental', {
    situacao: 'pausa',
    pausa_ate: rel('2026-12-15'),
    situacao_nota: 'Viagem da família',
  }),
]

const R = (pid: string, nome: string, parentesco: string, telefone: string): Responsavel => ({
  id: uuid(), paciente_id: pid, nome, parentesco, telefone, principal: true, ...esc, ...carimbo(),
})
const responsaveis: Responsavel[] = [
  R('p-rafael', 'Cláudia', 'mãe', '+5511987654321'),
  R('p-livia', 'Juliana', 'mãe', '+5511912345678'),
  R('p-helena', 'Paulo', 'pai', '+5511998887766'),
  R('p-tomas', 'André', 'pai', '+5511977771234'),
  R('p-cecilia', 'Renata', 'mãe', '+5511966665544'),
]

const O = (pid: string, texto: string, status: Objetivo['status'], desde: string): Objetivo => ({
  id: uuid(), paciente_id: pid, texto, status, desde: rel(desde),
  alcancado_em: status === 'alcancado' ? agoraISO() : null, ...esc, ...carimbo(),
})
const objetivos: Objetivo[] = [
  O('p-rafael', 'Apresentar trabalhos em sala sem faltar no dia', 'em_andamento', '2026-08-12'),
  O('p-rafael', 'Pedir ajuda ao professor quando tiver dúvida', 'em_andamento', '2026-09-09'),
  O('p-rafael', 'Reconhecer pensamentos catastróficos', 'alcancado', '2026-08-12'),
  O('p-livia', 'Dormir no próprio quarto sem a mãe por perto', 'em_andamento', '2026-03-04'),
  O('p-livia', 'Nomear o que sente com as cartas das emoções', 'alcancado', '2026-03-04'),
  O('p-helena', 'Voltar a brincar com os amigos no recreio', 'em_andamento', '2026-06-03'),
  O('p-helena', 'Falar sobre o avô sem evitar o assunto', 'em_andamento', '2026-05-13'),
  O('p-tomas', 'Manter a rotina de sono nos dias de aula', 'em_andamento', '2026-07-08'),
  O('p-tomas', 'Voltar a jogar futebol com os amigos', 'nao_iniciado', '2026-11-04'),
  O('p-cecilia', 'Reduzir as checagens da mochila antes da aula', 'em_andamento', '2026-10-14'),
]

const TEXTOS: Record<string, { temas: string; combinados?: string; risco?: 0 | 1; humor?: number }[]> = {
  'p-rafael': [
    { temas: 'Trouxe o registro de pensamentos da semana. Previu que travaria na apresentação de história e falou por dois minutos.', combinados: 'Levantar a mão uma vez na aula de sexta e anotar o que sentiu.', humor: 3 },
    { temas: 'Relata dormir por volta de 00h30 em véspera de prova. Revisamos higiene do sono e a técnica de adiar a preocupação para um horário fixo.' },
    { temas: 'Identificou sozinho dois pensamentos catastróficos e formulou alternativas mais realistas.' },
  ],
  'p-livia': [
    { temas: 'Brincou com bonecos de uma história sobre a hora de dormir. A mãe relata três noites no próprio quarto nesta semana.', combinados: 'Mãe mantém o quadro de estrelas; devolutiva com os responsáveis marcada.', humor: 4 },
    { temas: 'Usou as cartas para dizer que sente medo quando a mãe sai de casa à noite.' },
  ],
  'p-helena': [
    { temas: 'Contou que voltou a jogar queimada no recreio. Disse que ficou cansada, mas gostou.', combinados: 'Trazer uma foto ou objeto do avô para a próxima sessão.', humor: 3 },
    { temas: 'Trouxe fotos da pescaria com o avô e desenhou o lago. Chorou e disse que foi bom lembrar.' },
  ],
  'p-tomas': [
    { temas: 'Dormiu antes da meia-noite em 3 de 5 dias de aula. Relata humor melhor no fim de semana, mas disse que "às vezes não vê sentido" nas segundas.', combinados: 'Perguntar de novo sobre as segundas-feiras; combinar contato com o pai se o relato voltar.', risco: 1, humor: 2 },
  ],
  'p-cecilia': [
    { temas: 'Registrou cerca de 15 checagens da mochila por manhã.', combinados: 'Meta de 10 checagens até a volta da viagem, com apoio da mãe.', humor: 3 },
  ],
}

const sessoes: Sessao[] = []
const evolucoes: Evolucao[] = []
const evoObj: { evolucao_id: string; objetivo_id: string; clinica_id: string; terapeuta_id: string }[] = []
const usados: Record<string, number> = {}

function sessao(pid: string, data: string, inicio: string, tipo: TipoAtendimento, nota: string, status: StatusSessao, comEvolucao: boolean) {
  if (diaDaSemana(data) === 7) return
  const s: Sessao = {
    id: uuid(), paciente_id: pid, data, inicio: inicio + ':00', duracao_min: 50, fuso: 'America/Sao_Paulo',
    tipo, nota, status, ...esc, ...carimbo(),
  }
  sessoes.push(s)
  if (comEvolucao) {
    const k = usados[pid] ?? 0
    usados[pid] = k + 1
    const t = TEXTOS[pid]?.[k] ?? { temas: 'Sessão de acompanhamento. Retomamos os combinados da semana anterior.' }
    evolucoes.push({
      id: uuid(), paciente_id: pid, sessao_id: s.id, data, duracao_min: 50, tipo, temas: t.temas, intervencoes: null,
      humor: t.humor ?? null, risco: t.risco ?? 0, combinados: t.combinados ?? null, retifica_id: null, ...esc,
      // Registrada logo depois da sessão: as de hoje ainda editáveis, as antigas só por retificação.
      ...((c) => ({ criado_em: c, atualizado_em: c }))(new Date(Date.parse(`${data}T${inicio}:00-03:00`) + 50 * 60000).toISOString()),
    })
  }
}

// Semana corrente (padrão do protótipo, deslocado para hoje). Sessões já passadas: realizadas com evolução,
// exceto as pendentes (sem evolução) e uma falta.
type Slot = [string, number, string, TipoAtendimento, string, 'pend' | 'falta' | '']
const SEMANA: Slot[] = [
  ['p-rafael', 0, '14:00', 'crianca', 'Apresentações na escola', ''],
  ['p-tomas', 0, '16:00', 'crianca', 'Rotina de sono', 'falta'],
  ['p-livia', 1, '09:30', 'crianca', 'Sessão lúdica', ''],
  ['p-tomas', 1, '16:00', 'crianca', 'Humor e escola', 'pend'],
  ['p-helena', 2, '08:00', 'crianca', 'Luto e volta ao recreio', 'pend'],
  ['p-livia', 2, '09:30', 'crianca', 'Sessão lúdica sobre a hora de dormir', ''],
  ['p-rafael', 2, '14:00', 'crianca', 'Exposição: falar em sala', ''],
  ['p-tomas', 2, '16:00', 'crianca', 'Rotina de sono e humor', ''],
  ['p-helena', 3, '18:00', 'resp', 'Orientação ao pai', ''],
  ['p-helena', 4, '08:00', 'crianca', 'Recreio e amizades', ''],
  ['p-livia', 4, '09:30', 'resp', 'Sessão com a mãe', ''],
  ['p-rafael', 4, '15:00', 'resp', 'Sessão com os responsáveis', ''],
  ['p-livia', 5, '10:00', 'familia', 'Sessão com a família', ''],
]
const agora = agoraHHMM()
for (const [pid, d, ini, tipo, nota, marca] of SEMANA) {
  const data = rel(somarDias('2026-11-30', d))
  const passou = data < HOJE || (data === HOJE && minutos(ini) + 50 <= minutos(agora))
  if (!passou) sessao(pid, data, ini, tipo, nota, 'agendada', false)
  else if (marca === 'pend') sessao(pid, data, ini, tipo, nota, 'agendada', false)
  else if (marca === 'falta') sessao(pid, data, ini, tipo, nota, 'falta', false)
  else sessao(pid, data, ini, tipo, nota, 'realizada', true)
}

// 8 semanas anteriores: uma sessão semanal por paciente. Faltas recentes de Helena e Tomás.
const FIXO: [string, number, string][] = [['p-rafael', 2, '14:00'], ['p-livia', 1, '09:30'], ['p-helena', 4, '08:00'], ['p-tomas', 2, '16:00'], ['p-cecilia', 3, '10:00']]
const FALTAS: Record<string, Record<number, StatusSessao>> = {
  'p-helena': { 1: 'falta', 3: 'falta' },
  'p-tomas': { 1: 'falta_sem_aviso', 3: 'falta', 5: 'falta_sem_aviso' },
}
const segAtual = segundaDe(HOJE)
for (let k = 1; k <= 8; k++) {
  for (const [pid, d, ini] of FIXO) {
    if (pid === 'p-cecilia' && k < 3) continue
    const data = somarDias(segAtual, -7 * k + d)
    const st = FALTAS[pid]?.[k] ?? 'realizada'
    sessao(pid, data, ini, 'crianca', 'Sessão semanal', st, st === 'realizada')
  }
}
// Objetivo trabalhado na evolução mais recente de Rafael
{
  const e = evolucoes.filter((x) => x.paciente_id === 'p-rafael').sort((a, b) => b.data.localeCompare(a.data))[0]
  const o = objetivos[0]
  if (e && o) evoObj.push({ evolucao_id: e.id, objetivo_id: o.id, ...esc })
}

const aplicacoes: Aplicacao[] = []
const dominios: AplicacaoDominio[] = []
const A = (pid: string, cod: Aplicacao['instrumento_codigo'], pts: number[], datas: string[]) =>
  pts.forEach((p, i) =>
    aplicacoes.push({
      id: uuid(), paciente_id: pid, instrumento_codigo: cod, data: rel(datas[i]!), pontuacao: p,
      item9: cod === 'PHQ-A' ? 0 : null, foto_path: null, retifica_id: null, criado_em: new Date(`${rel(datas[i]!)}T12:00:00-03:00`).toISOString(), ...esc,
    }),
  )
A('p-rafael', 'SCARED', [41, 39, 37, 34, 31, 29, 27, 25, 22], ['2026-08-12', '2026-08-26', '2026-09-09', '2026-09-23', '2026-10-07', '2026-10-21', '2026-11-04', '2026-11-11', '2026-11-25'])
A('p-helena', 'PHQ-A', [14, 13, 13, 11, 10, 9], ['2026-05-20', '2026-06-17', '2026-07-15', '2026-08-19', '2026-10-14', '2026-11-21'])
A('p-tomas', 'PHQ-A', [18, 17, 15, 14, 12, 12, 10], ['2026-07-08', '2026-07-22', '2026-08-12', '2026-09-02', '2026-09-30', '2026-10-28', '2026-11-25'])
A('p-cecilia', 'SCARED', [33, 29, 27], ['2026-10-14', '2026-10-28', '2026-11-18'])

const acompanhamentos: Acompanhamento[] = [
  { id: uuid(), paciente_id: 'p-livia', tipo: 'devolutiva', instrumento_codigo: null, previsto_para: rel('2026-12-10'), descricao: 'Devolutiva aos responsáveis', concluido_em: null, ...esc, ...carimbo() },
  { id: uuid(), paciente_id: 'p-rafael', tipo: 'reaplicacao', instrumento_codigo: 'SCARED', previsto_para: rel('2026-12-16'), descricao: null, concluido_em: null, ...esc, ...carimbo() },
  { id: uuid(), paciente_id: 'p-tomas', tipo: 'reaplicacao', instrumento_codigo: 'PHQ-A', previsto_para: rel('2026-12-17'), descricao: null, concluido_em: null, ...esc, ...carimbo() },
]

const C = (pid: string, finalidade: Consentimento['finalidade']): Consentimento => ({
  id: uuid(), paciente_id: pid, responsavel_id: responsaveis.find((x) => x.paciente_id === pid)!.id, finalidade,
  versao_texto: 'termo-v1-2026-12', canal: 'presencial_assinado', concedido_em: agoraISO(), revogado_em: null, ...esc,
})
// Lívia e Helena sem autorização de foto, para exercitar a tela.
const consentimentos: Consentimento[] = [
  ...pacientes.map((p) => C(p.id, 'tratamento')),
  ...['p-rafael', 'p-tomas', 'p-cecilia'].map((pid) => C(pid, 'registro_foto')),
]

const convites: Convite[] = [
  { id: uuid(), clinica_id: CLINICA, email: 'beatriz.lima@exemplo.com', papel: 'terapeuta', expira_em: new Date(Date.now() + 5 * 864e5).toISOString(), usado_em: null, criado_por: EU, criado_em: agoraISO() },
]
const membros: Membro[] = [
  { clinica_id: CLINICA, usuario_id: EU, papel: 'admin', nome_exibicao: 'Ana Moreira', registro_crp: '06/123456', ativo: true, criado_em: agoraISO(), atualizado_em: agoraISO() },
  { clinica_id: CLINICA, usuario_id: uuid(), papel: 'terapeuta', nome_exibicao: 'Carla Dias', registro_crp: null, ativo: true, criado_em: agoraISO(), atualizado_em: agoraISO() },
  { clinica_id: CLINICA, usuario_id: uuid(), papel: 'terapeuta', nome_exibicao: 'Júlio Prado', registro_crp: null, ativo: false, criado_em: agoraISO(), atualizado_em: agoraISO() },
]
const rascunhos = new Map<string, RascunhoEvolucao>()
const fotos = new Map<string, string>()

// ---------- infraestrutura ----------

const espera = (ms = 250) => new Promise<void>((r) => setTimeout(r, ms))
async function q<T>(nome: string, f: () => T): Promise<T> {
  await espera()
  if ((sessionStorage.getItem('prontuario:mock-falha') ?? '').split(',').includes(nome))
    throw { message: 'Failed to fetch (simulado)' }
  return structuredClone(f())
}

// ---------- auth simulado ----------
// Senha "errada" falha; código "000000" falha.
// Chave própria: o cliente supabase-js também sobe e apagaria uma sessão inválida em 'sb-prontuario-auth'.
const CHAVE = 'prontuario:mock-auth'
interface EstadoMock { email: string; nome: string }
const ouvintes = new Set<() => void>()
const lerAuth = (): EstadoMock | null => JSON.parse(sessionStorage.getItem(CHAVE) ?? 'null')
function gravarAuth(e: EstadoMock | null) {
  if (e) sessionStorage.setItem(CHAVE, JSON.stringify(e))
  else sessionStorage.removeItem(CHAVE)
  ouvintes.forEach((f) => setTimeout(f, 0))
}
const codigoOk = async (c: string, code: string) => {
  await espera()
  if (c.replace(/\s/g, '') === '000000') erro(code, 'Token has expired or is invalid')
}

function frequencia(): FrequenciaSemanal[] {
  const m = new Map<string, FrequenciaSemanal>()
  const fim = (s: Sessao) => s.data < HOJE || (s.data === HOJE && minutos(s.inicio.slice(0, 5)) + s.duracao_min <= minutos(agoraHHMM()))
  for (const s of sessoes) {
    if (s.status === 'cancelada' || !fim(s)) continue
    const semana = segundaDe(s.data)
    const k = s.paciente_id + semana
    const f = m.get(k) ?? { paciente_id: s.paciente_id, semana, previstas: 0, presentes: 0, nao_informadas: 0, percentual: null }
    const comEvolucao = evolucoes.some((e) => e.sessao_id === s.id)
    if (s.status === 'agendada' && !comEvolucao) f.nao_informadas++
    else {
      f.previstas++
      if (s.status === 'realizada' || comEvolucao) f.presentes++
    }
    f.percentual = f.previstas ? Math.round((f.presentes / f.previstas) * 100) : null
    m.set(k, f)
  }
  return [...m.values()]
}

function pendentes(): SessaoPendente[] {
  const agora = agoraHHMM()
  return sessoes
    .filter((s) => ['agendada', 'realizada'].includes(s.status))
    .filter((s) => s.data < HOJE || (s.data === HOJE && minutos(s.inicio.slice(0, 5)) + s.duracao_min <= minutos(agora)))
    .filter((s) => !evolucoes.some((e) => e.sessao_id === s.id))
    .map((s) => ({
      id: s.id, paciente_id: s.paciente_id, paciente_nome: pacientes.find((p) => p.id === s.paciente_id)!.nome,
      data: s.data, inicio: s.inicio, fim: hhmm(minutos(s.inicio.slice(0, 5)) + s.duracao_min) + ':00', tipo: s.tipo, nota: s.nota,
    }))
    .sort((a, b) => (a.data + a.inicio).localeCompare(b.data + b.inicio))
}

export const apiMock: Api = {
  modo: 'mock',
  storageKey: CHAVE,
  auth: {
    async conta(): Promise<Conta | null> {
      const e = lerAuth()
      if (!e) return null
      return { usuarioId: EU, email: e.email, nome: e.nome, papel: 'admin', clinicaId: CLINICA }
    },
    aoMudar(cb) {
      ouvintes.add(cb)
      return () => void ouvintes.delete(cb)
    },
    async entrar(email, senha) {
      await espera()
      if (senha === 'errada') erro('invalid_credentials', 'Invalid login credentials')
      gravarAuth({ email, nome: 'Ana Moreira' })
    },
    async cadastrar(nome, email) {
      await espera()
      gravarAuth({ email, nome })
    },
    pedirRecuperacao: () => espera(),
    async confirmarRecuperacao(email, codigo) {
      await codigoOk(codigo, 'otp_expired')
      gravarAuth({ email, nome: 'Ana Moreira' })
    },
    novaSenha: () => espera(),
    async sair() {
      gravarAuth(null)
    },
  },

  pacientes: () => q('pacientes', () => [...pacientes].sort((a, b) => a.nome.localeCompare(b.nome))),
  responsaveis: () => q('responsaveis', () => responsaveis),
  objetivos: () => q('objetivos', () => objetivos),
  evolucoes: () => q('evolucoes', () => [...evolucoes].sort((a, b) => b.data.localeCompare(a.data) || b.criado_em.localeCompare(a.criado_em))),
  evolucaoObjetivos: () => q('evolucaoObjetivos', () => evoObj.map(({ evolucao_id, objetivo_id }) => ({ evolucao_id, objetivo_id }))),
  sessoes: (de, ate) => q('sessoes', () => sessoes.filter((s) => s.data >= de && s.data <= ate).sort((a, b) => (a.data + a.inicio).localeCompare(b.data + b.inicio))),
  sessoesPendentes: () => q('sessoesPendentes', pendentes),
  frequencia: (desde) => q('frequencia', () => frequencia().filter((f) => f.semana >= desde)),
  aplicacoes: () => q('aplicacoes', () => [...aplicacoes].sort((a, b) => a.data.localeCompare(b.data) || a.criado_em.localeCompare(b.criado_em))),
  aplicacaoDominios: () => q('aplicacaoDominios', () => dominios),
  acompanhamentos: () => q('acompanhamentos', () => [...acompanhamentos].sort((a, b) => a.previsto_para.localeCompare(b.previsto_para))),
  convites: () => q('convites', () => convites.filter((c) => !c.usado_em)),
  consentimentos: () => q('consentimentos', () => consentimentos.filter((c) => !c.revogado_em)),
  rascunho: (pid) => q('rascunho', () => rascunhos.get(pid) ?? null),

  criarPaciente: (e) =>
    q('criarPaciente', () => {
      const id = uuid()
      pacientes.push({ id, nome: e.nome, nascimento: e.nascimento, escola: e.escola, queixa: e.queixa, inicio: e.inicio ?? HOJE, situacao: 'ativo', situacao_nota: null, pausa_ate: null, ...esc, ...carimbo() })
      responsaveis.push({ id: uuid(), paciente_id: id, ...e.responsavel, principal: true, ...esc, ...carimbo() })
      consentimentos.push(C(id, 'tratamento'))
      if (e.consentimento.foto) consentimentos.push(C(id, 'registro_foto'))
      return id
    }),
  atualizarPaciente: (id, e) => q('atualizarPaciente', () => void Object.assign(pacientes.find((p) => p.id === id)!, e)),
  apagarPaciente: (id) =>
    q('apagarPaciente', () => {
      const de = (x: { paciente_id: string }) => x.paciente_id === id
      if (evolucoes.some(de) || aplicacoes.some(de) || objetivos.some(de) || sessoes.some((s) => de(s) && ['realizada', 'falta', 'falta_sem_aviso'].includes(s.status)))
        erro('P0001', 'Este paciente já tem registro clínico (sessão com presença, evolução, avaliação ou objetivo) e não pode ser apagado. Use a alta.')
      for (const l of [acompanhamentos, sessoes, consentimentos, responsaveis] as { paciente_id: string }[][])
        for (let i = l.length - 1; i >= 0; i--) if (de(l[i]!)) l.splice(i, 1)
      pacientes.splice(pacientes.findIndex((p) => p.id === id), 1)
    }),
  atualizarResponsavel: (id, e) => q('atualizarResponsavel', () => void Object.assign(responsaveis.find((r) => r.id === id)!, e)),
  criarObjetivo: (pid, texto) => q('criarObjetivo', () => void objetivos.push(O(pid, texto, 'nao_iniciado', '2026-12-02'))),
  atualizarObjetivo: (id, status) =>
    q('atualizarObjetivo', () => void Object.assign(objetivos.find((o) => o.id === id)!, { status, alcancado_em: status === 'alcancado' ? agoraISO() : null })),
  criarEvolucao: (e, objs) =>
    q('criarEvolucao', () => {
      if (e.risco === 2 && !e.combinados?.trim()) erro('23514', 'violates check constraint "ck_evolucao_risco_combinados"')
      const id = uuid()
      evolucoes.push({ ...e, retifica_id: e.retifica_id ?? null, id, ...esc, ...carimbo() })
      objs.forEach((objetivo_id) => evoObj.push({ evolucao_id: id, objetivo_id, ...esc }))
      const s = sessoes.find((x) => x.id === e.sessao_id)
      if (s?.status === 'agendada') s.status = 'realizada'
      return id
    }),
  atualizarEvolucao: (id, e, { incluir, tirar }) =>
    q('atualizarEvolucao', () => {
      const ev = evolucoes.find((x) => x.id === id)
      if (!ev || !editavel(ev.criado_em)) erro(ERRO_PRAZO, 'evolucao fora do prazo de edicao')
      if (e.risco === 2 && !e.combinados?.trim()) erro('23514', 'violates check constraint "ck_evolucao_risco_combinados"')
      Object.assign(ev, e, { atualizado_em: agoraISO() })
      const fica = evoObj.filter((x) => !(x.evolucao_id === id && tirar.includes(x.objetivo_id)))
      evoObj.splice(0, evoObj.length, ...fica)
      incluir.forEach((objetivo_id) => evoObj.push({ evolucao_id: id, objetivo_id, ...esc }))
    }),
  salvarRascunho: (pid, conteudo) =>
    q('salvarRascunho', () => void rascunhos.set(pid, { usuario_id: EU, clinica_id: CLINICA, paciente_id: pid, conteudo, atualizado_em: agoraISO() })),
  apagarRascunho: (pid) => q('apagarRascunho', () => void rascunhos.delete(pid)),
  agendarSessoes: (e, quantidade, frequencia) =>
    q('agendarSessoes', () => {
      const novas: Sessao[] = []
      for (const data of datasDaSerie(e.data, frequencia, quantidade)) {
        if (diaDaSemana(data) === 7) erro('23514', 'violates check constraint "ck_sessao_sem_domingo"')
        const ini = minutos(e.inicio)
        const choque = [...sessoes, ...novas].some(
          (s) => s.data === data && s.status !== 'cancelada' && minutos(s.inicio.slice(0, 5)) < ini + e.duracao_min && ini < minutos(s.inicio.slice(0, 5)) + s.duracao_min,
        )
        if (choque) erro('23P01', 'conflicting key value violates exclusion constraint "ex_sessao_sobreposta"')
        novas.push({ id: uuid(), ...e, data, inicio: e.inicio + ':00', fuso: 'America/Sao_Paulo', status: 'agendada', ...esc, ...carimbo() })
      }
      sessoes.push(...novas)
      return novas.map((s) => s.id)
    }),
  atualizarSessao: (id, status) => q('atualizarSessao', () => void (sessoes.find((s) => s.id === id)!.status = status)),
  registrarAplicacao: (e) =>
    q('registrarAplicacao', () => {
      const I = INSTRUMENTOS[e.instrumento_codigo]
      if (e.foto_path && !consentimentos.some((c) => c.paciente_id === e.paciente_id && c.finalidade === 'registro_foto' && !c.revogado_em))
        erro('P0001', 'Sem consentimento do responsável para registrar foto.')
      if (e.pontuacao > I.maximo) erro('P0001', `Pontuação acima do máximo do ${I.nome} (${I.maximo}).`)
      if ((e.instrumento_codigo === 'PHQ-A') !== (e.item9 !== null)) erro('23514', 'new row for relation "aplicacao" violates check constraint "ck_aplicacao_item9_phq_a"')
      const id = uuid()
      aplicacoes.push({ id, paciente_id: e.paciente_id, instrumento_codigo: e.instrumento_codigo, data: e.data, pontuacao: e.dominios ? e.dominios.reduce((a, b) => a + b, 0) : e.pontuacao, item9: e.item9, foto_path: e.foto_path, retifica_id: e.retifica_id ?? null, criado_em: agoraISO(), ...esc })
      e.dominios?.forEach((contagem, dominio) => dominios.push({ aplicacao_id: id, dominio, contagem, ...esc }))
      return id
    }),
  enviarFoto: async (foto, clinicaId, usuarioId, pacienteId) => {
    await espera()
    if (!consentimentos.some((c) => c.paciente_id === pacienteId && c.finalidade === 'registro_foto' && !c.revogado_em))
      erro('403', 'new row violates row-level security policy')
    const path = `${clinicaId}/${usuarioId}/${pacienteId}/${uuid()}.jpg`
    fotos.set(path, URL.createObjectURL(foto))
    return path
  },
  urlFoto: (path) => q('urlFoto', () => fotos.get(path) ?? erro('404', 'Object not found')),
  apagarFoto: (path) => q('apagarFoto', () => void fotos.delete(path)),
  criarAcompanhamento: (e) => q('criarAcompanhamento', () => void acompanhamentos.push({ id: uuid(), ...e, concluido_em: null, ...esc, ...carimbo() })),
  concluirAcompanhamento: (id, c) =>
    q('concluirAcompanhamento', () => void (acompanhamentos.find((a) => a.id === id)!.concluido_em = c ? agoraISO() : null)),
  criarConvite: (email, papel) =>
    q('criarConvite', () => {
      if (convites.some((c) => c.email === email.toLowerCase() && !c.usado_em)) erro('23505', 'duplicate key value violates unique constraint')
      convites.unshift({ id: uuid(), clinica_id: CLINICA, email: email.toLowerCase(), papel, expira_em: new Date(Date.now() + 7 * 864e5).toISOString(), usado_em: null, criado_por: EU, criado_em: agoraISO() })
    }),
  autorizarFoto: (pid, responsavel_id, canal, versao_texto) =>
    q('autorizarFoto', () => void consentimentos.push({ ...C(pid, 'registro_foto'), responsavel_id, canal, versao_texto })),
  revogarConsentimento: (id) =>
    q('revogarConsentimento', () => {
      const c = consentimentos.find((x) => x.id === id)
      if (!c || c.revogado_em) erro('P0001', 'Essa autorização já tinha sido revogada.')
      c.revogado_em = agoraISO()
    }),
  membros: () => q('membros', () => [...membros].sort((a, b) => a.nome_exibicao.localeCompare(b.nome_exibicao))),
  atualizarMembro: (usuarioId, e) =>
    q('atualizarMembro', () => {
      if (usuarioId === EU) erro('P0001', 'Você não pode alterar o próprio papel ou situação.')
      Object.assign(membros.find((m) => m.usuario_id === usuarioId)!, e, { atualizado_em: agoraISO() })
    }),
  apagarConvite: (id) => q('apagarConvite', () => void convites.splice(convites.findIndex((c) => c.id === id), 1)),
}
