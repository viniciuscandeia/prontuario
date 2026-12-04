import { describe, expect, it } from 'vitest'
import { emAlerta, faixa } from './instrumentos'

describe('faixas dos instrumentos', () => {
  it('SCARED: corte 25', () => {
    expect(faixa('SCARED', 24)).toBe('abaixo do corte')
    expect(faixa('SCARED', 25)).toBe('no corte')
    expect(faixa('SCARED', 26)).toBe('acima do corte')
    expect(emAlerta('SCARED', 24)).toBe(false)
    expect(emAlerta('SCARED', 25)).toBe(true)
  })
  it('PHQ-A: limites 4/9/14/19', () => {
    expect([0, 4, 5, 9, 10, 14, 15, 19, 20, 27].map((p) => faixa('PHQ-A', p))).toEqual([
      'mínima', 'mínima', 'leve', 'leve', 'moderada', 'moderada', 'moderadamente grave', 'moderadamente grave', 'grave', 'grave',
    ])
    expect(emAlerta('PHQ-A', 9)).toBe(false)
    expect(emAlerta('PHQ-A', 10)).toBe(true)
  })
  it('Socially Savvy: percentual, sem alerta', () => {
    expect(faixa('SOCIALLY_SAVVY', 55)).toBe('50% das habilidades')
    expect(emAlerta('SOCIALLY_SAVVY', 110)).toBe(false)
  })
})
