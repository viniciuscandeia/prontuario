import { describe, expect, it } from 'vitest'
import { diaDaSemana, diasEntre, hoje, idade, segundaDe, somarDias } from './datas'

describe('datas no fuso de São Paulo', () => {
  it('21h em São Paulo ainda é o mesmo dia (UTC já virou)', () => {
    expect(hoje(new Date('2026-12-05T00:30:00Z'))).toBe('2026-12-04')
    expect(hoje(new Date('2026-12-05T03:00:00Z'))).toBe('2026-12-05')
  })
  it('aritmética de calendário', () => {
    expect(somarDias('2026-12-31', 1)).toBe('2027-01-01')
    expect(diasEntre('2026-02-28', '2026-03-01')).toBe(1)
    expect(diaDaSemana('2026-12-06')).toBe(7)
    expect(segundaDe('2026-12-06')).toBe('2026-11-30')
  })
  it('idade fecha no aniversário', () => {
    expect(idade('2014-12-05', '2026-12-04')).toBe(11)
    expect(idade('2014-12-04', '2026-12-04')).toBe(12)
  })
})
