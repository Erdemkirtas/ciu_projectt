import { SIM_CONFIG } from '../sim/config'

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

export function fmtInt(n: number): string {
  return Math.round(n).toLocaleString('en-US')
}

export function fmtNum(n: number, digits = 2): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: digits })
}

export function fmtTry(n: number): string {
  return `${fmtNum(n)} TRY`
}

export function fmtCiu(n: number): string {
  return `${fmtInt(n)} CIU`
}

/** One CIU rate across the app: 20 CIU = 1 TRY. */
export const CIU_PER_TRY = SIM_CONFIG.fullMealRateCiuPerTry

/** CIU needed to cover this many TRY. */
export function tryToCiu(tryAmount: number): number {
  return Math.round(tryAmount * CIU_PER_TRY)
}

/** TRY value of a CIU balance. */
export function ciuToTry(ciu: number): number {
  return ciu / CIU_PER_TRY
}

/** 13.58 -> "13:35", 0.5 -> "00:30" */
export function fmtHour(hour: number): string {
  const total = Math.round(hour * 60) % (24 * 60)
  const h = Math.floor(total / 60)
  const m = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** seconds -> "m:ss" */
export function fmtCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function fmtClockTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}
