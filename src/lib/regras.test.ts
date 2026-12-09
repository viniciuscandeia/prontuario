import { describe, expect, it } from 'vitest'
import type { FormEvolucao, Frequencia } from './contrato'
import { somarDias } from './datas'
import {
  datasDaSerie,
  diasSemEvolucao,
  editavel,
  evolucoesVigentes,
  ERRO_PRAZO,
  frequenciaEmQueda,
  mailtoConvite,
  MSG_SOBREPOSICAO,
  primeiroErro,
  ORDEM_PACIENTE,
  semEvolucaoRecente,
  somaDominios,
  telefoneE164,
  telefoneExibicao,
  traduzirErro,
  validarAgendamento,
  validarAplicacao,
  validarCadastro,
  validarCodigo,
  validarEvolucao,
  validarPaciente,
  vigentes,
  type FormPaciente,
} from './regras'

const HOJE = '2026-12-04' // sexta

describe('validações de auth', () => {
  it('cadastro exige nome, e-mail válido e senha de 8+', () => {
    expect(validarCadastro({ nome: '', email: 'x', senha: '1234567' })).toEqual({
      nome: 'Informe seu nome.',
      email: 'Use um e-mail no formato nome@exemplo.com.',
      senha: 'Use pelo menos 8 caracteres.',
    })
    expect(validarCadastro({ nome: 'Ana', email: 'ana@ex.com', senha: '12345678' })).toEqual({})
    expect(validarCadastro({ nome: 'Ana', email: ' ana@ex.com ', senha: 'cavalo bateria grampo' })).toEqual({})
  })
  it('código tem 6 dígitos, espaços ignorados', () => {
    expect(validarCodigo('123 456')).toBeUndefined()
    expect(validarCodigo('12345a')).toBe('O código tem 6 dígitos, só números.')
    expect(validarCodigo('')).toBe('Informe o código de 6 dígitos.')
  })
})

describe('paciente', () => {
  const base: FormPaciente = {
    nome: 'Rafael Souza',
    nascimento: '2016-03-10',
    escola: '',
    queixa: 'Ansiedade na escola',
    respNome: 'Carla',
    respParentesco: 'mãe',
    respTelefone: '(11) 98765-4321',
    consentimento: true,
    canal: 'presencial_assinado',
  }
  it('válido não tem erro', () => expect(validarPaciente(base, HOJE, true)).toEqual({}))
  it('novo exige consentimento; edição não', () => {
    expect(validarPaciente({ ...base, consentimento: false }, HOJE, true).consentimento).toBeTruthy()
    expect(validarPaciente({ ...base, consentimento: false }, HOJE, false).consentimento).toBeUndefined()
  })
  it('nascimento futuro e telefone curto', () => {
    const e = validarPaciente({ ...base, nascimento: '2026-12-05', respTelefone: '1234' }, HOJE, true)
    expect(primeiroErro(e, ORDEM_PACIENTE)).toBe('nascimento')
    expect(e.respTelefone).toBeTruthy()
  })
  it('telefone vai e volta de E.164', () => {
    expect(telefoneE164('(11) 98765-4321')).toBe('+5511987654321')
    expect(telefoneExibicao('+5511987654321')).toBe('(11) 98765-4321')
    expect(telefoneE164('  ')).toBeNull()
  })
})

describe('evolução', () => {
  const f: FormEvolucao = {
    paciente_id: 'p1',
    data: HOJE,
    duracao_min: 50,
    tipo: 'crianca',
    temas: 'Rotina',
    intervencoes: '',
    humor: null,
    risco: 0,
    combinados: '',
    objetivos: [],
    sessao_id: null,
  }
  it('risco 2 exige combinados', () => {
    expect(validarEvolucao({ ...f, risco: 2 }, HOJE).combinados).toBeTruthy()
    expect(validarEvolucao({ ...f, risco: 2, combinados: 'Plano de segurança' }, HOJE)).toEqual({})
  })
  it('data futura e risco sem resposta', () => {
    const e = validarEvolucao({ ...f, data: '2026-12-05', risco: null }, HOJE)
    expect(e.data).toBeTruthy()
    expect(e.risco).toBeTruthy()
  })
})

describe('agendamento', () => {
  const g = { paciente: 'p1', data: '2026-12-07', inicio: '14:00', duracao: 50, repeticao: '' as '' | Frequencia, quantidade: '4' }
  it('válido', () => expect(validarAgendamento(g)).toEqual({}))
  it('domingo não', () => expect(validarAgendamento({ ...g, data: '2026-12-06' }).data).toMatch(/Domingo/))
  it('fora de 08–20 contando a duração', () => {
    expect(validarAgendamento({ ...g, inicio: '07:45' }).inicio).toBeTruthy()
    expect(validarAgendamento({ ...g, inicio: '19:30', duracao: 50 }).inicio).toBe('Use um horário entre 08:00 e 19:10.')
    expect(validarAgendamento({ ...g, inicio: '19:10', duracao: 50 }).inicio).toBeUndefined()
  })
  it('repetir: 2 a 26 sessões (mensal até 12)', () => {
    expect(validarAgendamento({ ...g, repeticao: 'semanal', quantidade: '1' }).quantidade).toBeTruthy()
    expect(validarAgendamento({ ...g, repeticao: 'semanal', quantidade: '27' }).quantidade).toBeTruthy()
    expect(validarAgendamento({ ...g, repeticao: 'quinzenal', quantidade: '26' }).quantidade).toBeUndefined()
    expect(validarAgendamento({ ...g, repeticao: 'mensal', quantidade: '13' }).quantidade).toBe('Use de 2 a 12 sessões.')
    expect(validarAgendamento({ ...g, repeticao: 'mensal', quantidade: '12' }).quantidade).toBeUndefined()
  })
  it('série de datas', () => {
    expect(datasDaSerie('2026-12-07', 'semanal', 3)).toEqual(['2026-12-07', '2026-12-14', '2026-12-21'])
    expect(datasDaSerie('2026-12-28', 'quinzenal', 3)).toEqual(['2026-12-28', '2027-01-11', '2027-01-25'])
    // 1ª segunda de cada mês, virando o ano
    expect(datasDaSerie('2026-12-07', 'mensal', 3)).toEqual(['2026-12-07', '2027-01-04', '2027-02-01'])
    // 5ª terça: meses com só 4 usam a última
    expect(datasDaSerie('2030-07-30', 'mensal', 3)).toEqual(['2030-07-30', '2030-08-27', '2030-09-24'])
  })
})

describe('aplicação de instrumento', () => {
  const ctx = { idade: 12, primeiroNome: 'Rafael', hoje: HOJE }
  const a = { paciente: 'p1', codigo: 'SCARED' as const, data: HOJE, pontuacao: '30', item9: '', dominios: [] }
  it('pontuação dentro do máximo', () => {
    expect(validarAplicacao(a, ctx)).toEqual({})
    expect(validarAplicacao({ ...a, pontuacao: '83' }, ctx).pontuacao).toBe('Use um número inteiro de 0 a 82.')
  })
  it('faixa etária do instrumento', () => {
    expect(validarAplicacao({ ...a, codigo: 'PHQ-A', item9: '0', pontuacao: '5' }, { ...ctx, idade: 9 }).instrumento).toMatch(/11 a 17 anos; Rafael tem 9/)
  })
  it('PHQ-A exige item 9', () => {
    expect(validarAplicacao({ ...a, codigo: 'PHQ-A', pontuacao: '5' }, ctx).item9).toBe('Responda o item 9.')
  })
  it('Socially Savvy soma domínios e valida cada máximo', () => {
    const d = ['9', '24', '18', '6', '24', '23', '6']
    expect(somaDominios('SOCIALLY_SAVVY', d)).toBe(110)
    expect(validarAplicacao({ ...a, codigo: 'SOCIALLY_SAVVY', dominios: d }, ctx)).toEqual({})
    expect(validarAplicacao({ ...a, codigo: 'SOCIALLY_SAVVY', dominios: ['10', ...d.slice(1)] }, ctx).dominios).toBeTruthy()
  })
})

describe('frequência em queda', () => {
  // semanas completas antes da segunda 2026-11-30
  const semanas = (v: (number | null)[]) => v.map((p, i) => ({ semana: somarDias('2026-11-30', -7 * (8 - i)), percentual: p }))
  it('queda de 15 pontos ou mais alerta', () => {
    expect(frequenciaEmQueda(semanas([100, 100, 100, 100, 100, 50, 100, 90]), HOJE)).toMatchObject({ antes: 100, depois: 85 })
  })
  it('compara médias exatas, não arredondadas (−14,01 não alerta)', () => {
    expect(frequenciaEmQueda(semanas([80.5, 80.5, 80.5, 80.5, 66.49, 66.49, 66.49, 66.49]), HOJE)).toBeNull()
  })
  it('queda de 14 não alerta', () => {
    expect(frequenciaEmQueda(semanas([100, 100, 100, 100, 86, 86, 86, 86]), HOJE)).toBeNull()
  })
  it('semana sem sessão prevista não entra na média', () => {
    expect(frequenciaEmQueda(semanas([100, null, 100, 100, null, null, 50, null]), HOJE)).toMatchObject({ antes: 100, depois: 50 })
  })
  it('semana corrente fica de fora', () => {
    const s = [...semanas([100, 100, 100, 100, 100, 100, 100, 100]), { semana: '2026-11-30', percentual: 0 }]
    expect(frequenciaEmQueda(s, HOJE)).toBeNull()
  })
  it('sem dados nas duas metades não alerta', () => {
    expect(frequenciaEmQueda(semanas([null, null, null, null, 0, 0, 0, 0]), HOJE)).toBeNull()
  })
})

describe('sem evolução há 7 dias ou mais', () => {
  it('conta da última evolução', () => {
    expect(diasSemEvolucao('2026-11-27', '2026-01-01', HOJE)).toBe(7)
    expect(semEvolucaoRecente(7)).toBe(true)
    expect(semEvolucaoRecente(6)).toBe(false)
  })
  it('sem nenhuma evolução conta do início', () => {
    expect(diasSemEvolucao(null, '2026-12-01', HOJE)).toBe(3)
  })
})

describe('erros do banco', () => {
  it.each([
    [{ code: '23P01' }, MSG_SOBREPOSICAO, 'inicio'],
    [{ code: '23514', message: 'new row violates check constraint "evolucao_risco_combinados"' }, /plano de segurança/, 'combinados'],
    [{ code: '23514', message: 'violates check constraint "ck_aplicacao_item9_phq_a"' }, /item 9/, 'item9'],
    [{ code: 'P0001', message: 'Paciente em alta.' }, 'Paciente em alta.', undefined],
  ])('%o', (e, msg, campo) => {
    const t = traduzirErro(e)
    expect(t.mensagem).toMatch(msg)
    expect(t.campo).toBe(campo)
  })
  it('42501 é falta de acesso', () => expect(traduzirErro({ code: '42501' })).toEqual({ mensagem: 'Você não tem acesso a este registro.', permissao: true }))
})

describe('prontuário imutável', () => {
  it('a retificação substitui a original na lista', () => {
    const l = [
      { id: 'b', retifica_id: 'a' },
      { id: 'a', retifica_id: null },
      { id: 'c' },
    ]
    expect(vigentes(l).map((x) => x.id)).toEqual(['b', 'c'])
  })
  it('a retificação herda a sessão da original, mesmo em cadeia', () => {
    const l = [
      { id: 'c', retifica_id: 'b', sessao_id: null },
      { id: 'b', retifica_id: 'a', sessao_id: null },
      { id: 'a', retifica_id: null, sessao_id: 's1' },
      { id: 'd', retifica_id: null, sessao_id: null },
    ]
    expect(evolucoesVigentes(l)).toEqual([
      { id: 'c', retifica_id: 'b', sessao_id: 's1' },
      { id: 'd', retifica_id: null, sessao_id: null },
    ])
  })
  it('evolução editável só nas 24 h após o registro', () => {
    const agora = Date.parse('2026-12-04T15:00:00-03:00')
    expect(editavel('2026-12-03T15:01:00-03:00', agora)).toBe(true)
    expect(editavel('2026-12-03T15:00:00-03:00', agora)).toBe(false)
    expect(traduzirErro({ code: ERRO_PRAZO }).mensagem).toContain('Retificar')
  })
})

describe('mailtoConvite', () => {
  it('monta o link com destinatário, endereço do cadastro e prazo', () => {
    const u = new URL(mailtoConvite('bia@exemplo.com', 'https://site.test/', '09/12', 'abc-123'))
    expect(u.protocol).toBe('mailto:')
    expect(decodeURIComponent(u.pathname)).toBe('bia@exemplo.com')
    expect(u.searchParams.get('subject')).toContain('Convite')
    const corpo = u.searchParams.get('body')!
    expect(corpo).toContain('https://site.test/cadastro?convite=abc-123')
    expect(corpo).toContain('bia@exemplo.com')
    expect(corpo).toContain('09/12')
  })
})
