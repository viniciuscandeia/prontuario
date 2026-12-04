// Datas civis ('YYYY-MM-DD') e horas ('HH:MM') como string, no fuso do consultório.
// Nunca `new Date('YYYY-MM-DD')` (vira UTC) nem `toISOString().slice(0, 10)` (vira o dia seguinte às 21h).

export const FUSO = 'America/Sao_Paulo'

const partes = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function campos(agora: Date) {
  const o: Record<string, string> = {}
  for (const p of partes.formatToParts(agora)) o[p.type] = p.value
  return o as { year: string; month: string; day: string; hour: string; minute: string }
}

/** Data de hoje no fuso do consultório. */
export function hoje(agora = new Date()): string {
  const c = campos(agora)
  return `${c.year}-${c.month}-${c.day}`
}

/** Hora atual 'HH:MM' no fuso do consultório. */
export function agoraHHMM(agora = new Date()): string {
  const c = campos(agora)
  return `${c.hour}:${c.minute}`
}

/** Dias desde a época, sem fuso (aritmética de calendário). */
function diaN(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  return Date.UTC(y, m - 1, d) / 864e5
}

function deDiaN(n: number): string {
  return new Date(n * 864e5).toISOString().slice(0, 10)
}

export const diasEntre = (de: string, ate: string) => Math.round(diaN(ate) - diaN(de))
export const somarDias = (iso: string, dias: number) => deDiaN(diaN(iso) + dias)

/** 1 = segunda ... 7 = domingo (ISO). */
export function diaDaSemana(iso: string): number {
  const d = new Date(diaN(iso) * 864e5).getUTCDay()
  return d === 0 ? 7 : d
}

/** Segunda-feira da semana de `iso`. */
export const segundaDe = (iso: string) => somarDias(iso, 1 - diaDaSemana(iso))

export function ddmm(iso: string): string {
  const [, m, d] = iso.split('-')
  return `${d}/${m}`
}

export function ddmmaaaa(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

const utcFmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-BR', { ...o, timeZone: 'UTC' })
const fmtLongo = utcFmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const fmtDiaSemana = utcFmt({ weekday: 'long' })
const fmtDiaCurto = utcFmt({ weekday: 'short' })
const fmtMesAno = utcFmt({ month: 'short', year: 'numeric' })
const utc = (iso: string) => new Date(diaN(iso) * 864e5)
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** "Quarta-feira, 2 de dezembro de 2026" */
export const dataLonga = (iso: string) => cap(fmtLongo.format(utc(iso)))
/** "quarta-feira, 02/12" */
export const diaLongo = (iso: string) => `${fmtDiaSemana.format(utc(iso))}, ${ddmm(iso)}`
/** "qua" */
export const diaCurto = (iso: string) => fmtDiaCurto.format(utc(iso)).replace('.', '')
/** "dez/2026" */
export const mesAno = (iso: string) => fmtMesAno.format(utc(iso)).replace('. de ', '/').replace(' de ', '/').replace('.', '')

export function minutos(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number) as [number, number]
  return h * 60 + m
}

export const hhmm = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

/** Idade em anos completos na data `em`. */
export function idade(nascimento: string, em: string): number {
  const [ny, nm, nd] = nascimento.split('-').map(Number) as [number, number, number]
  const [y, m, d] = em.split('-').map(Number) as [number, number, number]
  return y - ny - (m < nm || (m === nm && d < nd) ? 1 : 0)
}

export const idadeTexto = (anos: number) => `${anos} ${anos === 1 ? 'ano' : 'anos'}`

/** Instante (timestamptz) para 'YYYY-MM-DD' no fuso do consultório. */
export const dataDeInstante = (instante: string) => hoje(new Date(instante))

/** "Hoje, 14:00" / "Ontem, 16:00" / "Sex, 09:30" / "15/12, 08:00" */
export function quando(data: string, hora: string, ref: string): string {
  const d = diasEntre(ref, data)
  const h = hora.slice(0, 5)
  if (d === 0) return `Hoje, ${h}`
  if (d === -1) return `Ontem, ${h}`
  if (d === 1) return `Amanhã, ${h}`
  if (d > 1 && d < 7) return `${cap(diaCurto(data))}, ${h}`
  return `${ddmm(data)}, ${h}`
}
