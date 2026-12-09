import { useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { Campo, DURACOES, ErroCampo, focar, OPCOES_TIPO } from '../componentes/Campo'
import { Estado, Titulo } from '../componentes/Estados'
import { Icone } from '../componentes/Icone'
import { useAviso } from '../componentes/Toast'
import { api } from '../lib/api'
import type { Duracao, Frequencia, TipoAtendimento } from '../lib/contrato'
import { ddmm, hoje, segundaDe, somarDias } from '../lib/datas'
import { nomeIdade, primeiroNome, usePacientes } from '../lib/dados'
import { maxSessoes, ORDEM_AGENDA, primeiroErro, traduzirErro, validarAgendamento, type CampoAgenda, type Erros } from '../lib/regras'
import { Voltar } from './comum'

export default function Agendar() {
  const navigate = useNavigate()
  const avisar = useAviso()
  const qc = useQueryClient()
  const st = (useLocation().state ?? {}) as { data?: string; inicio?: string; pacienteId?: string }
  const pac = usePacientes()
  const [f, setF] = useState({
    paciente: st.pacienteId ?? '',
    data: st.data ?? somarDias(hoje(), 1),
    inicio: st.inicio ?? '14:00',
    duracao: 50 as Duracao,
    tipo: 'crianca' as TipoAtendimento,
    nota: '',
    repeticao: '' as '' | Frequencia,
    quantidade: '4',
  })
  const [erros, setErros] = useState<Erros<CampoAgenda | 'form'>>({})
  const [salvando, setSalvando] = useState(false)
  const mudar = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setF((x) => ({ ...x, [k]: v }))
    if (erros[k as CampoAgenda]) setErros((x) => ({ ...x, [k]: undefined }))
  }
  const nome = (id: string) => pac.data?.find((p) => p.id === id)?.nome ?? ''

  async function salvar(e: FormEvent) {
    e.preventDefault()
    const ee = validarAgendamento(f)
    const pe = primeiroErro(ee, ORDEM_AGENDA)
    if (pe) {
      setErros(ee)
      focar('g-' + pe)
      return
    }
    setSalvando(true)
    const n = f.repeticao ? Number(f.quantidade) : 1
    try {
      const ids = await api.agendarSessoes(
        { paciente_id: f.paciente, data: f.data, inicio: f.inicio, duracao_min: f.duracao, tipo: f.tipo, nota: f.nota.trim() || null },
        n,
        f.repeticao || 'semanal',
      )
      await qc.invalidateQueries({ queryKey: ['sessao'] })
      navigate('/agenda', { state: { semana: segundaDe(f.data), sel: ids[0] } })
      avisar(
        n > 1
          ? `${n} sessões de ${primeiroNome(nome(f.paciente))} agendadas, a partir de ${ddmm(f.data)} às ${f.inicio}.`
          : `Sessão de ${primeiroNome(nome(f.paciente))} agendada para ${ddmm(f.data)} às ${f.inicio}.`,
      )
    } catch (err) {
      const t = traduzirErro(err)
      const campo = t.campo as CampoAgenda | undefined
      const msg = t.campo === 'inicio' && n > 1 ? `${t.mensagem} Uma das ${n} datas já tem sessão nesse horário; nenhuma foi criada.` : t.mensagem
      if (campo && ORDEM_AGENDA.includes(campo)) {
        setErros({ [campo]: msg })
        focar('g-' + campo)
      } else setErros({ form: msg })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="screen narrow">
      <Voltar para="/agenda" rotulo="Voltar para Agenda" />
      <header>
        <Titulo>Agendar sessão</Titulo>
        <p className="subtitle">Escolha o paciente, o dia e o horário.</p>
      </header>
      <Estado q={[pac]} oque="os pacientes" linhas={4}>
        {() => (
          <form className="form" noValidate onSubmit={salvar}>
            <Campo id="g-paciente" rotulo="Paciente" erro={erros.paciente}>
              {(a) => (
                <select {...a} aria-required="true" className="input" value={f.paciente} onChange={(e) => mudar('paciente', e.target.value)}>
                  <option value="">Escolha o paciente</option>
                  {pac.data!
                    .filter((p) => p.situacao === 'ativo')
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {nomeIdade(p)}
                      </option>
                    ))}
                </select>
              )}
            </Campo>
            <div className="field-row">
              <Campo id="g-data" rotulo="Data" erro={erros.data}>
                {(a) => <input {...a} aria-required="true" className="input num" type="date" value={f.data} onChange={(e) => mudar('data', e.target.value)} />}
              </Campo>
              <Campo id="g-inicio" rotulo="Início" erro={erros.inicio}>
                {(a) => <input {...a} aria-required="true" className="input num" type="time" step={900} min="08:00" max="19:30" value={f.inicio} onChange={(e) => mudar('inicio', e.target.value)} />}
              </Campo>
            </div>
            <div className="field-row">
              <Campo id="g-dur" rotulo="Duração">
                {(a) => (
                  <select {...a} className="input" value={f.duracao} onChange={(e) => mudar('duracao', Number(e.target.value) as Duracao)}>
                    {DURACOES.map((d) => (
                      <option key={d} value={d}>
                        {d} minutos
                      </option>
                    ))}
                  </select>
                )}
              </Campo>
              <Campo id="g-tipo" rotulo="Atendimento com">
                {(a) => (
                  <select {...a} className="input" value={f.tipo} onChange={(e) => mudar('tipo', e.target.value as TipoAtendimento)}>
                    {OPCOES_TIPO.map(([v, r]) => (
                      <option key={v} value={v}>
                        {r}
                      </option>
                    ))}
                  </select>
                )}
              </Campo>
            </div>
            <Campo id="g-nota" rotulo="Objetivo do encontro" opcional dica="Ex.: Sessão lúdica; orientação aos pais">
              {(a) => <input {...a} className="input" type="text" autoComplete="off" value={f.nota} onChange={(e) => mudar('nota', e.target.value)} />}
            </Campo>
            <fieldset className="field fieldset">
              <legend className="sr-only">Repetição</legend>
              <Campo id="g-repeticao" rotulo="Repetição" opcional>
                {(a) => (
                  <select {...a} className="input" value={f.repeticao} onChange={(e) => mudar('repeticao', e.target.value as '' | Frequencia)}>
                    <option value="">Não repete</option>
                    <option value="semanal">Toda semana, mesmo dia e horário</option>
                    <option value="quinzenal">A cada 15 dias, mesmo dia e horário</option>
                    <option value="mensal">Todo mês, mesmo dia da semana e horário</option>
                  </select>
                )}
              </Campo>
              {f.repeticao && (
                <Campo
                  id="g-quantidade"
                  rotulo="Quantas sessões"
                  dica={`Contando esta. De 2 a ${maxSessoes(f.repeticao)}. Se alguma data já tiver sessão no horário, nenhuma é criada.`}
                  erro={erros.quantidade}
                >
                  {(a) => <input {...a} className="input num" type="text" inputMode="numeric" value={f.quantidade} onChange={(e) => mudar('quantidade', e.target.value.replace(/\D/g, ''))} />}
                </Campo>
              )}
            </fieldset>
            <ErroCampo id="g-form" erro={erros.form} />
            <div className="form-foot">
              <button type="button" className="btn btn-ghost" onClick={() => navigate('/agenda')}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary" disabled={salvando}>
                <Icone nome="check" p />
                {salvando ? 'Agendando…' : f.repeticao && Number(f.quantidade) > 1 ? `Agendar ${f.quantidade} sessões` : 'Agendar sessão'}
              </button>
            </div>
          </form>
        )}
      </Estado>
    </div>
  )
}
