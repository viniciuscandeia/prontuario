// Espelho da tabela `instrumento` (seed da migration). Trocar instrumento no banco exige atualizar aqui.
import type { CodigoInstrumento } from './contrato'

export interface Instrumento {
  codigo: CodigoInstrumento
  nome: string
  resumo: string
  maximo: number
  corte: number | null
  idade: [number, number] | null
  maiorMelhor: boolean
  /** Limites superiores em ordem: pontuação <= ate recebe o rótulo. */
  faixas: { ate: number; rotulo: string }[]
  /** A partir de que pontuação a faixa merece destaque na tabela. */
  alerta: number | null
  dominios: { nome: string; maximo: number }[]
  ticks: [number, number, number]
}

export const INSTRUMENTOS: Record<CodigoInstrumento, Instrumento> = {
  SCARED: {
    codigo: 'SCARED',
    nome: 'SCARED',
    resumo: 'ansiedade',
    maximo: 82,
    corte: 25,
    idade: [8, 18],
    maiorMelhor: false,
    faixas: [
      { ate: 24, rotulo: 'abaixo do corte' },
      { ate: 25, rotulo: 'no corte' },
      { ate: 82, rotulo: 'acima do corte' },
    ],
    alerta: 25,
    dominios: [],
    ticks: [0, 40, 80],
  },
  'PHQ-A': {
    codigo: 'PHQ-A',
    nome: 'PHQ-A',
    resumo: 'depressão',
    maximo: 27,
    corte: null,
    idade: [11, 17],
    maiorMelhor: false,
    faixas: [
      { ate: 4, rotulo: 'mínima' },
      { ate: 9, rotulo: 'leve' },
      { ate: 14, rotulo: 'moderada' },
      { ate: 19, rotulo: 'moderadamente grave' },
      { ate: 27, rotulo: 'grave' },
    ],
    alerta: 10,
    dominios: [],
    ticks: [0, 10, 20],
  },
  SOCIALLY_SAVVY: {
    codigo: 'SOCIALLY_SAVVY',
    nome: 'Socially Savvy',
    resumo: 'habilidades sociais',
    maximo: 110,
    corte: null,
    idade: null,
    maiorMelhor: true,
    faixas: [],
    alerta: null,
    dominios: [
      { nome: 'Joint Attending', maximo: 9 },
      { nome: 'Social Play', maximo: 24 },
      { nome: 'Self-regulation', maximo: 18 },
      { nome: 'Social / Emotional', maximo: 6 },
      { nome: 'Social Language', maximo: 24 },
      { nome: 'Classroom / Group Behavior', maximo: 23 },
      { nome: 'Non Verbal', maximo: 6 },
    ],
    ticks: [0, 50, 100],
  },
}

export const CODIGOS = Object.keys(INSTRUMENTOS) as CodigoInstrumento[]

/** Rótulo da faixa; sem faixas (Socially Savvy), percentual das habilidades. */
export function faixa(codigo: CodigoInstrumento, pontuacao: number): string {
  const i = INSTRUMENTOS[codigo]
  if (!i.faixas.length) return `${Math.round((pontuacao / i.maximo) * 100)}% das habilidades`
  return i.faixas.find((f) => pontuacao <= f.ate)?.rotulo ?? ''
}

export const emAlerta = (codigo: CodigoInstrumento, pontuacao: number) => {
  const a = INSTRUMENTOS[codigo].alerta
  return a !== null && pontuacao >= a
}

export function rotuloOpcao(i: Instrumento): string {
  return i.idade ? `${i.nome}, ${i.resumo} (${i.idade[0]}–${i.idade[1]})` : `${i.nome}, ${i.resumo}`
}
