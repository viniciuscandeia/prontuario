import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Erro, Estado, Titulo } from '../componentes/Estados'
import { Icone } from '../componentes/Icone'
import { iniciais } from '../componentes/Shell'
import type { Situacao } from '../lib/contrato'
import { agoraHHMM, hoje, minutos, quando, somarDias } from '../lib/datas'
import { nomeIdade, principal, respTexto, useEvolucoes, usePacientes, useResponsaveis, useSessoes } from '../lib/dados'
import { ultimas } from './comum'

const FILTROS: [Situacao | 'todos', string][] = [
  ['todos', 'Todos'],
  ['ativo', 'Ativos'],
  ['pausa', 'Em pausa'],
  ['alta', 'Alta'],
]

export default function Pacientes() {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [filtro, setFiltro] = useState<Situacao | 'todos'>('todos')
  const h = hoje()
  const pac = usePacientes()
  const resp = useResponsaveis()
  const evs = useEvolucoes()
  const sess = useSessoes(h, somarDias(h, 60))

  const ativos = pac.data?.filter((p) => p.situacao === 'ativo').length ?? 0
  const pausa = pac.data?.filter((p) => p.situacao === 'pausa').length ?? 0
  const ult = ultimas(evs.data)
  const agora = minutos(agoraHHMM())
  const proxima = (pid: string) =>
    sess.data?.find((s) => s.paciente_id === pid && s.status === 'agendada' && (s.data > h || minutos(s.inicio.slice(0, 5)) >= agora))
  const ql = q.trim().toLocaleLowerCase('pt-BR')
  const lista = (pac.data ?? []).filter((p) => {
    if (filtro !== 'todos' && p.situacao !== filtro) return false
    const r = principal(resp.data, p.id)
    return !ql || `${p.nome} ${r?.nome ?? ''} ${p.queixa}`.toLocaleLowerCase('pt-BR').includes(ql)
  })

  return (
    <div className="screen narrow">
      <header className="page-head">
        <div>
          <Titulo>Pacientes</Titulo>
          <p className="subtitle">{pac.data ? `${ativos} em acompanhamento, ${pausa} em pausa.` : ' '}</p>
        </div>
        <div className="tl-actions">
          <button type="button" className="btn btn-primary" onClick={() => navigate('/pacientes/novo')}>
            <Icone nome="mais" />
            Novo paciente
          </button>
        </div>
      </header>
      <div className="stack-s">
        <div className="filters">
          <div className="field flex-1">
            <label className="label" htmlFor="p-q">
              Buscar paciente ou responsável
            </label>
            <input id="p-q" className="input" type="search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="chips" role="group" aria-label="Filtrar por situação">
            {FILTROS.map(([v, r]) => (
              <button key={v} type="button" className="choice" aria-pressed={filtro === v} onClick={() => setFiltro(v)}>
                {r}
              </button>
            ))}
          </div>
        </div>
        <p className="meta m0" role="status">
          {pac.data ? (lista.length === 1 ? '1 paciente' : `${lista.length} pacientes`) : ''}
        </p>
        <button type="button" className="btn btn-text mobile-only self-start" onClick={() => navigate('/plano')}>
          Ver plano de todos os pacientes
        </button>
      </div>
      {resp.error && <Erro erro={resp.error} oque="os responsáveis" tentar={() => void resp.refetch()} />}
      <Estado q={[pac]} oque="os pacientes" linhas={5}>
        {() =>
          pac.data!.length === 0 ? (
            <section className="panel empty">
              <h2 className="h2">Nenhum paciente cadastrado ainda.</h2>
              <p className="lead">Cadastre o primeiro paciente com o responsável e o consentimento para o tratamento.</p>
              <button type="button" className="btn btn-primary" onClick={() => navigate('/pacientes/novo')}>
                <Icone nome="mais" />
                Cadastrar primeiro paciente
              </button>
            </section>
          ) : lista.length === 0 ? (
            <p className="hint">
              Nenhum paciente encontrado.{' '}
              <button
                type="button"
                className="btn btn-text"
                onClick={() => {
                  setQ('')
                  setFiltro('todos')
                  document.getElementById('p-q')?.focus()
                }}
              >
                Limpar busca e filtro
              </button>
            </p>
          ) : (
            <ul className="p-list panel">
              {lista.map((p) => {
                const r = principal(resp.data, p.id)
                const s = proxima(p.id)
                const prox =
                  p.situacao === 'alta'
                    ? 'Alta'
                    : s
                      ? quando(s.data, s.inicio, h)
                      : p.situacao === 'pausa' && p.pausa_ate
                        ? `Volta em ${p.pausa_ate.slice(8)}/${p.pausa_ate.slice(5, 7)}`
                        : sess.isPending
                          ? '…'
                          : 'Não marcada'
                const sit = p.situacao === 'pausa' ? 'Em pausa · ' : p.situacao === 'alta' ? 'Alta · ' : ''
                return (
                  <li key={p.id}>
                    <button type="button" className="p-row" onClick={() => navigate(`/pacientes/${p.id}`)}>
                      <span className="avatar avatar-s" aria-hidden="true">
                        {iniciais(p.nome)}
                      </span>
                      <span className="p-main">
                        <span className="row-title block">{nomeIdade(p)}</span>
                        <span className="row-sub block">
                          {sit}
                          {p.queixa} · {respTexto(r)}
                        </span>
                        <span className="p-next-m num">Próxima sessão: {prox}</span>
                        {ult.get(p.id)?.risco === 2 && <span className="chip-risk mt-4">Risco: ação necessária</span>}
                      </span>
                      <span className="p-next num">
                        <span className="meta block">Próxima sessão</span>
                        {prox}
                      </span>
                      <span className="muted-ico">
                        <Icone nome="avancar" />
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )
        }
      </Estado>
    </div>
  )
}
