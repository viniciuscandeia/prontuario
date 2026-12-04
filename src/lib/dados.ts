// Queries e mutações (TanStack Query) sobre a api. Uma chave por tabela/view; mutações invalidam o que tocam.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Paciente, Responsavel, Uuid } from './contrato'
import { api } from './api'
import { idade, idadeTexto, hoje } from './datas'
import { evolucoesVigentes, vigentes } from './regras'

export const usePacientes = () => useQuery({ queryKey: ['paciente'], queryFn: api.pacientes })
export const useResponsaveis = () => useQuery({ queryKey: ['responsavel'], queryFn: api.responsaveis })
export const useObjetivos = () => useQuery({ queryKey: ['objetivo'], queryFn: api.objetivos })
export const useEvolucoes = () => useQuery({ queryKey: ['evolucao'], queryFn: api.evolucoes, select: evolucoesVigentes })
/** Inclui as versões retificadas (para "ver versão anterior"). */
export const useEvolucoesTodas = () => useQuery({ queryKey: ['evolucao'], queryFn: api.evolucoes })
export const useEvolucaoObjetivos = () => useQuery({ queryKey: ['evolucao_objetivo'], queryFn: api.evolucaoObjetivos })
export const useSessoes = (de: string, ate: string) => useQuery({ queryKey: ['sessao', de, ate], queryFn: () => api.sessoes(de, ate) })
export const useSessoesPendentes = () => useQuery({ queryKey: ['sessao', 'pendente'], queryFn: api.sessoesPendentes })
export const useFrequencia = (desde: string) => useQuery({ queryKey: ['sessao', 'frequencia', desde], queryFn: () => api.frequencia(desde) })
export const useAplicacoes = () => useQuery({ queryKey: ['aplicacao'], queryFn: api.aplicacoes, select: vigentes })
export const useAplicacoesTodas = () => useQuery({ queryKey: ['aplicacao'], queryFn: api.aplicacoes })
export const useAplicacaoDominios = () => useQuery({ queryKey: ['aplicacao_dominio'], queryFn: api.aplicacaoDominios })
export const useAcompanhamentos = () => useQuery({ queryKey: ['acompanhamento'], queryFn: api.acompanhamentos })
export const useConvites = () => useQuery({ queryKey: ['convite'], queryFn: api.convites })
export const useMembros = () => useQuery({ queryKey: ['membro'], queryFn: api.membros })
export const useConsentimentos = () => useQuery({ queryKey: ['consentimento'], queryFn: api.consentimentos })
/** Autorização ativa do responsável para fotografar as folhas dos instrumentos. */
export const temFotoAutorizada = (l: { paciente_id: string; finalidade: string; revogado_em: string | null }[] | undefined, pid: string) =>
  !!l?.some((c) => c.paciente_id === pid && c.finalidade === 'registro_foto' && !c.revogado_em)

/** Mutação que invalida as tabelas informadas ao terminar (com sucesso ou não). */
export function useAcao<A extends unknown[], R>(fn: (...a: A) => Promise<R>, tabelas: string[]) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (a: A) => fn(...a),
    onSettled: () => Promise.all(tabelas.map((t) => qc.invalidateQueries({ queryKey: [t] }))),
  })
}

export const primeiroNome = (nome: string) => nome.split(' ')[0] ?? nome

export function idadeDe(p: Pick<Paciente, 'nascimento'>, em = hoje()): number | null {
  return p.nascimento ? idade(p.nascimento, em) : null
}

export function nomeIdade(p: Pick<Paciente, 'nome' | 'nascimento'>): string {
  const i = idadeDe(p)
  return i === null ? p.nome : `${p.nome}, ${idadeTexto(i)}`
}

export function principal(resps: Responsavel[] | undefined, pacienteId: Uuid): Responsavel | undefined {
  const d = resps?.filter((r) => r.paciente_id === pacienteId) ?? []
  return d.find((r) => r.principal) ?? d[0]
}

export const respTexto = (r: Responsavel | undefined) => (r ? `${r.nome} (${r.parentesco})` : 'Sem responsável')

/** Mapa id → item. */
export const porId = <T extends { id: string }>(l: T[] | undefined) => new Map((l ?? []).map((x) => [x.id, x]))
