import { useNavigate } from 'react-router'
import { Estado, Titulo } from '../componentes/Estados'
import { Icone } from '../componentes/Icone'
import type { Aplicacao } from '../lib/contrato'
import { ddmm, hoje } from '../lib/datas'
import { porId, useAcompanhamentos, useAplicacoes, usePacientes } from '../lib/dados'
import { emAlerta, faixa, INSTRUMENTOS } from '../lib/instrumentos'
import { ListaAcompanhamentos } from './comum'

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function Variacao({ atual, anterior }: { atual: Aplicacao; anterior?: Aplicacao }) {
  if (!anterior) return <span className="status status-muted">Primeira</span>
  const d = atual.pontuacao - anterior.pontuacao
  if (d === 0) return <span className="status status-muted">Igual</span>
  const bom = (d > 0) === INSTRUMENTOS[atual.instrumento_codigo].maiorMelhor
  return (
    <span className={`status ${bom ? 'status-ok' : 'status-warn'}`}>
      <Icone nome={d > 0 ? 'cima' : 'baixo'} p />
      {d > 0 ? `+${d}` : `−${-d}`}
      <span className="col-n"> desde {ddmm(anterior.data)}</span>
    </span>
  )
}

export default function Avaliacoes() {
  const navigate = useNavigate()
  const pac = usePacientes()
  const apl = useAplicacoes()
  const acomp = useAcompanhamentos()
  const hj = hoje()
  const aplicar = (pacienteId?: string) => navigate('/avaliacoes/nova', { state: { pacienteId, voltar: '/avaliacoes' } })

  return (
    <div className="screen narrow">
      <header className="page-head">
        <div>
          <Titulo>Avaliações</Titulo>
          <p className="subtitle">Aplicações de instrumentos padronizados.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => aplicar()}>
          <Icone nome="mais" />
          Registrar aplicação
        </button>
      </header>
      <section className="section" aria-labelledby="prox-t">
        <h2 className="h2" id="prox-t">
          Próximas reaplicações e devolutivas
        </h2>
        <Estado q={[acomp, pac]} oque="as reaplicações" linhas={2}>
          {() => <ListaAcompanhamentos itens={acomp.data!} nomes={porId(pac.data)} hojeISO={hj} painel />}
        </Estado>
      </section>
      <section className="section" aria-labelledby="hist-t">
        <h2 className="h2" id="hist-t">
          Última aplicação por paciente
        </h2>
        <Estado q={[apl, pac]} oque="as aplicações" linhas={4}>
          {() => {
            // Por paciente: série do instrumento aplicado por último (aplicacoes vem em ordem de data).
            const porPaciente = new Map<string, Aplicacao[]>()
            for (const a of apl.data!) porPaciente.set(a.paciente_id, [...(porPaciente.get(a.paciente_id) ?? []), a])
            const linhas = pac.data!
              .filter((p) => porPaciente.has(p.id))
              .map((p) => {
                const todas = porPaciente.get(p.id)!
                const ultima = todas.at(-1)!
                const serie = todas.filter((a) => a.instrumento_codigo === ultima.instrumento_codigo)
                return { p, ultima, anterior: serie.at(-2), n: serie.length, fotos: serie.filter((a) => a.foto_path).length }
              })
            const sem = pac.data!.filter((p) => p.situacao === 'ativo' && !porPaciente.has(p.id))
            return (
              <>
                {linhas.length === 0 ? (
                  <div className="panel empty">
                    <h3 className="h3">Nenhuma aplicação registrada ainda.</h3>
                    <p className="lead">Registre a pontuação de um instrumento para acompanhar a evolução do paciente na ficha.</p>
                  </div>
                ) : (
                  <div className="panel table-wrap" tabIndex={0} role="region" aria-labelledby="hist-t">
                    <table className="table">
                      <thead>
                        <tr>
                          <th scope="col">Paciente</th>
                          <th scope="col" className="col-n">
                            Instrumento
                          </th>
                          <th scope="col" className="col-n">
                            Data
                          </th>
                          <th scope="col" className="r">
                            Pontuação
                          </th>
                          <th scope="col">Variação</th>
                          <th scope="col">Faixa</th>
                          <th scope="col" className="r col-n">
                            Aplicações
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {linhas.map(({ p, ultima, anterior, n, fotos }) => {
                          const I = INSTRUMENTOS[ultima.instrumento_codigo]
                          const alto = emAlerta(ultima.instrumento_codigo, ultima.pontuacao)
                          return (
                            <tr key={p.id}>
                              <td>
                                <button type="button" className="btn btn-text cell-link" onClick={() => navigate(`/pacientes/${p.id}`)}>
                                  {p.nome}
                                </button>
                                {fotos > 0 && (
                                  <span className="photo-tag num" role="img" aria-label={`${fotos} foto(s) de aplicação`}>
                                    <Icone nome="camera" p />
                                    {fotos}
                                  </span>
                                )}
                                <span className="row-sub mobile-only">{I.nome}</span>
                              </td>
                              <td className="col-n">{I.nome}</td>
                              <td className="num col-n">{ddmm(ultima.data)}</td>
                              <td className="r num">
                                <strong>
                                  {ultima.pontuacao}/{I.maximo}
                                </strong>
                              </td>
                              <td className="num nowrap">
                                <Variacao atual={ultima} anterior={anterior} />
                              </td>
                              <td>
                                <span className={`tag band-tag ${alto ? 'tag-warn' : ''}`}>
                                  {alto && <Icone nome="info" p />}
                                  {cap(faixa(ultima.instrumento_codigo, ultima.pontuacao))}
                                </span>
                              </td>
                              <td className="r num col-n">{n}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                {sem.length > 0 && (
                  <div className="section gap-s">
                    <h3 className="h3">Sem instrumento aplicado</h3>
                    <ul className="list panel p-list-pad">
                      {sem.map((p) => (
                        <li className="list-row" key={p.id}>
                          <span className="row-title">{p.nome}</span>
                          <button type="button" className="btn btn-tonal" aria-label={`Aplicar instrumento em ${p.nome}`} onClick={() => aplicar(p.id)}>
                            Aplicar instrumento
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )
          }}
        </Estado>
      </section>
    </div>
  )
}
