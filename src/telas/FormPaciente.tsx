import { useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Campo, ErroCampo, focar } from '../componentes/Campo'
import { Erro, Estado, Titulo } from '../componentes/Estados'
import { Icone } from '../componentes/Icone'
import { useAviso } from '../componentes/Toast'
import { api } from '../lib/api'
import type { Paciente, Responsavel } from '../lib/contrato'
import { VERSAO_TERMO } from '../lib/contrato'
import { hoje } from '../lib/datas'
import { primeiroNome, principal, usePacientes, useResponsaveis } from '../lib/dados'
import { ORDEM_PACIENTE, primeiroErro, telefoneE164, telefoneExibicao, traduzirErro, validarPaciente, type CampoPaciente, type Erros, type FormPaciente as FormPacienteBase } from '../lib/regras'
import { Voltar } from './comum'

const PARENTESCOS = ['mãe', 'pai', 'avó', 'avô', 'tia', 'tio', 'madrasta', 'padrasto', 'responsável legal']

type Form = FormPacienteBase & { foto: boolean }

const formDe = (p?: Paciente, r?: Responsavel): Form => ({
  nome: p?.nome ?? '',
  nascimento: p?.nascimento ?? '',
  escola: p?.escola ?? '',
  queixa: p?.queixa ?? '',
  respNome: r?.nome ?? '',
  respParentesco: r?.parentesco ?? '',
  respTelefone: telefoneExibicao(r?.telefone ?? null),
  consentimento: false,
  canal: 'presencial_assinado',
  foto: false,
})

export default function FormPaciente() {
  const { id } = useParams()
  const pac = usePacientes()
  const resp = useResponsaveis()
  if (!id) return <Formulario />
  const p = pac.data?.find((x) => x.id === id)
  if (p && resp.data) return <Formulario p={p} r={principal(resp.data, p.id)} />
  return (
    <div className="screen">
      <Titulo>Editar paciente</Titulo>
      <Estado q={[pac, resp]} oque="a ficha">
        {() => <Erro erro={{ message: 'não encontrado' }} oque="este paciente" />}
      </Estado>
    </div>
  )
}

function Formulario({ p, r }: { p?: Paciente; r?: Responsavel }) {
  const novo = !p
  const navigate = useNavigate()
  const avisar = useAviso()
  const qc = useQueryClient()
  const [f, setF] = useState<Form>(() => formDe(p, r))
  const [erros, setErros] = useState<Erros<CampoPaciente | 'form'>>({})
  const [salvando, setSalvando] = useState(false)
  const voltar = novo ? '/pacientes' : `/pacientes/${p.id}`
  const mudar = <K extends keyof Form>(k: K, v: Form[K]) => {
    setF((x) => ({ ...x, [k]: v }))
    if (erros[k as CampoPaciente] && String(v).trim()) setErros((x) => ({ ...x, [k]: undefined }))
  }
  const texto = (k: 'nome' | 'nascimento' | 'escola' | 'queixa' | 'respNome' | 'respParentesco' | 'respTelefone') => ({
    value: f[k],
    onChange: (e: { target: { value: string } }) => mudar(k, e.target.value),
  })

  async function salvar(e: FormEvent) {
    e.preventDefault()
    const ee = validarPaciente(f, hoje(), novo)
    const pe = primeiroErro(ee, ORDEM_PACIENTE)
    if (pe) {
      setErros(ee)
      focar('n-' + pe)
      return
    }
    setSalvando(true)
    const dados = {
      nome: f.nome.trim().replace(/\s+/g, ' '),
      nascimento: f.nascimento || null,
      escola: f.escola.trim() || null,
      queixa: f.queixa.trim(),
    }
    const responsavel = { nome: f.respNome.trim(), parentesco: f.respParentesco.trim(), telefone: telefoneE164(f.respTelefone) }
    try {
      let pid: string
      if (novo) {
        pid = await api.criarPaciente({ ...dados, responsavel, consentimento: { versao_texto: VERSAO_TERMO, canal: f.canal, foto: f.foto } })
      } else {
        pid = p.id
        await api.atualizarPaciente(p.id, dados)
        if (r) await api.atualizarResponsavel(r.id, responsavel)
      }
      await Promise.all(['paciente', 'responsavel'].map((t) => qc.invalidateQueries({ queryKey: [t] })))
      navigate(`/pacientes/${pid}`, { replace: novo })
      avisar(novo ? `Ficha de ${primeiroNome(dados.nome)} criada.` : 'Dados do paciente atualizados.')
    } catch (err) {
      setErros({ form: traduzirErro(err).mensagem })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="screen">
      <Voltar para={voltar} rotulo={novo ? 'Voltar para Pacientes' : `Ficha de ${primeiroNome(p.nome)}`} />
      <header>
        <Titulo>{novo ? 'Novo paciente' : 'Editar paciente'}</Titulo>
        <p className="subtitle">Dados da criança ou do adolescente e do responsável. Os opcionais podem ficar para depois.</p>
      </header>
      <form className="form" noValidate onSubmit={salvar}>
        <Campo id="n-nome" rotulo="Nome completo" erro={erros.nome}>
          {(a) => <input {...a} aria-required="true" className="input" type="text" autoComplete="off" {...texto('nome')} />}
        </Campo>
        <div className="field-row">
          <Campo id="n-nascimento" rotulo="Data de nascimento" opcional erro={erros.nascimento}>
            {(a) => <input {...a} className="input num" type="date" max={hoje()} {...texto('nascimento')} />}
          </Campo>
          <Campo id="n-escola" rotulo="Escola e série" opcional dica="Ex.: 4º ano do fundamental">
            {(a) => <input {...a} className="input" type="text" autoComplete="off" {...texto('escola')} />}
          </Campo>
        </div>
        <div className="field-row">
          <Campo id="n-respNome" rotulo="Nome do responsável" dica="Ex.: Juliana" erro={erros.respNome}>
            {(a) => <input {...a} aria-required="true" className="input" type="text" autoComplete="off" {...texto('respNome')} />}
          </Campo>
          <Campo id="n-respParentesco" rotulo="Parentesco" dica="Ex.: mãe, pai, avó" erro={erros.respParentesco}>
            {(a) => <input {...a} aria-required="true" className="input" type="text" list="parentescos" autoComplete="off" {...texto('respParentesco')} />}
          </Campo>
          <datalist id="parentescos">
            {PARENTESCOS.map((x) => (
              <option key={x} value={x} />
            ))}
          </datalist>
        </div>
        <Campo id="n-respTelefone" rotulo="Telefone do responsável" opcional dica="Com DDD. Ex.: (11) 98765-4321" erro={erros.respTelefone}>
          {(a) => <input {...a} className="input num" type="tel" inputMode="tel" autoComplete="off" {...texto('respTelefone')} />}
        </Campo>
        <Campo id="n-queixa" rotulo="Queixa principal" dica="Em poucas palavras. Ex.: Ansiedade de separação" erro={erros.queixa}>
          {(a) => <input {...a} aria-required="true" className="input" type="text" autoComplete="off" {...texto('queixa')} />}
        </Campo>
        {novo && (
          <fieldset className="field fieldset" aria-describedby="n-consentimento-h n-consentimento-e">
            <legend className="label legend">Consentimento do responsável</legend>
            <p className="hint" id="n-consentimento-h">
              Dados de saúde de criança ou adolescente só com consentimento do responsável (LGPD, art. 14). Registre aqui que o termo foi aceito.
            </p>
            <label className="check">
              <input
                id="n-consentimento"
                type="checkbox"
                aria-invalid={erros.consentimento ? true : undefined}
                checked={f.consentimento}
                onChange={(e) => mudar('consentimento', e.target.checked)}
              />
              <span>O responsável autorizou o tratamento e o registro em prontuário (termo {VERSAO_TERMO.replace('termo-', '')}).</span>
            </label>
            <div className="field">
              <label className="label" htmlFor="n-canal">
                Como foi dado
              </label>
              <select id="n-canal" className="input" value={f.canal} onChange={(e) => mudar('canal', e.target.value as Form['canal'])}>
                <option value="presencial_assinado">Termo assinado presencialmente</option>
                <option value="digital">Aceite digital</option>
              </select>
            </div>
            <ErroCampo id="n-consentimento-e" erro={erros.consentimento} />
            <label className="check">
              <input type="checkbox" checked={f.foto} onChange={(e) => mudar('foto', e.target.checked)} />
              <span>
                O responsável também autorizou fotografar as folhas dos instrumentos aplicados <span className="meta">(opcional; dá para registrar depois na ficha)</span>.
              </span>
            </label>
          </fieldset>
        )}
        <ErroCampo id="n-form" erro={erros.form} />
        <div className="form-foot">
          <button type="button" className="btn btn-ghost" onClick={() => navigate(voltar)}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={salvando}>
            <Icone nome="check" p />
            {salvando ? 'Salvando…' : novo ? 'Cadastrar paciente' : 'Salvar alterações'}
          </button>
        </div>
      </form>
    </div>
  )
}
