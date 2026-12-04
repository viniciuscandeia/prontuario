import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Estado, Titulo } from '../componentes/Estados'
import { Icone } from '../componentes/Icone'
import { ddmm } from '../lib/datas'
import { porId, useEvolucaoObjetivos, useEvolucoes, useObjetivos, usePacientes } from '../lib/dados'
import { ChipRisco, HUMOR, Retificada, TIPO } from './comum'

// ponytail: lista inteira na tela; paginar ou virtualizar quando passar de ~500 evoluções.
export default function Evolucoes() {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const evs = useEvolucoes()
  const pac = usePacientes()
  const obj = useObjetivos()
  const eo = useEvolucaoObjetivos()
  const pacientes = porId(pac.data)
  const textos = new Map((obj.data ?? []).map((o) => [o.id, o.texto]))
  const ql = q.trim().toLocaleLowerCase('pt-BR')

  return (
    <div className="screen narrow">
      <header className="page-head">
        <div>
          <Titulo>Evoluções</Titulo>
          <p className="subtitle">Registros mais recentes de todos os pacientes.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => navigate('/evolucoes/nova', { state: { voltar: '/evolucoes' } })}>
          <Icone nome="mais" />
          Registrar evolução
        </button>
      </header>
      <Estado q={[evs, pac]} oque="as evoluções" linhas={6}>
        {() => {
          const todas = evs.data!
          const lista = ql ? todas.filter((e) => (pacientes.get(e.paciente_id)?.nome ?? '').toLocaleLowerCase('pt-BR').includes(ql)) : todas
          if (!todas.length)
            return (
              <section className="panel empty">
                <h2 className="h2">Nenhuma evolução registrada ainda.</h2>
                <p className="lead">Registre a evolução logo após cada atendimento. Ela aparece aqui e na ficha do paciente.</p>
              </section>
            )
          return (
            <>
              <div className="stack-s">
                <div className="field">
                  <label className="label" htmlFor="e-q">
                    Buscar por paciente
                  </label>
                  <input id="e-q" className="input" type="search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                <p className="meta m0" role="status">
                  {ql ? (lista.length ? `${lista.length} de ${todas.length} registros.` : `Nenhum registro para “${q.trim()}”.`) : `${todas.length} registros.`}
                </p>
              </div>
              {lista.length > 0 ? (
                <div className="panel">
                  {lista.map((e) => {
                    const p = pacientes.get(e.paciente_id)
                    const objs = (eo.data ?? []).filter((x) => x.evolucao_id === e.id).map((x) => textos.get(x.objetivo_id))
                    const titulo = [e.tipo !== 'crianca' ? `Sessão: ${TIPO[e.tipo]}` : '', ...objs].filter(Boolean).join('; ') || 'Sessão'
                    return (
                      <article className="evo" key={e.id}>
                        <div className="evo-top">
                          <button type="button" className="btn btn-text cell-link" onClick={() => navigate(`/pacientes/${e.paciente_id}`)}>
                            {p?.nome ?? 'Paciente'}
                          </button>
                          <span className="meta num">{ddmm(e.data)}</span>
                        </div>
                        <span className="row-sub">{titulo}</span>
                        <Retificada e={e} />
                        <ChipRisco risco={e.risco} />
                        <p className="evo-text evo-clamp">{e.temas}</p>
                        {e.intervencoes && (
                          <p className="evo-extra evo-clamp">
                            <strong>Intervenções:</strong> {e.intervencoes}
                          </p>
                        )}
                        {e.combinados && (
                          <p className="evo-extra evo-clamp">
                            <strong>Combinados:</strong> {e.combinados}
                          </p>
                        )}
                        {e.humor && (
                          <p className="evo-extra">
                            Humor relatado: {e.humor} · {HUMOR[e.humor - 1]}
                          </p>
                        )}
                      </article>
                    )
                  })}
                </div>
              ) : (
                <p className="hint">
                  Nenhum registro encontrado.{' '}
                  <button type="button" className="btn btn-text" onClick={() => (setQ(''), document.getElementById('e-q')?.focus())}>
                    Limpar busca
                  </button>
                </p>
              )}
            </>
          )
        }}
      </Estado>
    </div>
  )
}
