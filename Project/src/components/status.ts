import { SIM_CONFIG } from '../sim/config'
import { evaluateReport } from '../sim/engine'
import type { DormMonthlyReading, LedgerEntry, RedemptionType, SimControls, Venue, Zone } from '../sim/types'
import type { Tone } from './ui'

export const ZONE_STATUS: Record<Zone['status'], { tone: Tone; label: string; bar: string }> = {
  RED: { tone: 'danger', label: 'High waste', bar: 'bg-danger' },
  YELLOW: { tone: 'alert', label: 'Some waste', bar: 'bg-alert' },
  GREEN: { tone: 'save', label: 'Normal', bar: 'bg-save' },
}

export const DORM_RESULT: Record<DormMonthlyReading['eligibility'], { tone: Tone; label: string; bar: string }> = {
  UNDER_LIMIT: { tone: 'save', label: 'Under limit · rewarded', bar: 'bg-save' },
  OVER_LIMIT: { tone: 'alert', label: 'Over limit', bar: 'bg-alert' },
  DISQUALIFIED_BELOW_MIN_KWH: { tone: 'danger', label: 'Too low · likely empty', bar: 'bg-danger' },
}

export const TX_LABEL: Record<LedgerEntry['txType'], string> = {
  SEED: 'Starting balance',
  FACULTY_EVENT: 'Waste report',
  DORM_REWARD: 'Dorm reward',
  DORM_BONUS: 'Dorm bonus',
  COSIGN: 'Peer co-sign',
  CLEAN_EXIT: 'Clean exit',
  REDEMPTION: 'Meal redemption',
  OVERRIDE_REVERSAL: 'Shutdown reversal',
}

/** The cheapest full meal on campus: the student's next goal. */
export function mealGoal(balance: number, venues: Venue[]): { venue: Venue | null; cost: number; left: number; pct: number } {
  const venue = venues.reduce<Venue | null>((best, v) => (!best || v.avgPriceTry < best.avgPriceTry ? v : best), null)
  const cost = venue ? venue.avgPriceTry * SIM_CONFIG.fullMealRateCiuPerTry : 0
  const left = Math.max(0, cost - balance)
  return { venue, cost, left, pct: cost > 0 ? Math.min(100, (balance / cost) * 100) : 0 }
}

export const TYPE_LABEL: Record<RedemptionType, string> = {
  DISCOUNT: 'Instant Discount',
  FULL_MEAL: 'Full Meal',
  GREEN_RESCUE: 'Green Rescue Meal',
}

/** Points a fresh report on this kind of room pays under the current scenario, straight from the engine. */
export function reportPoints(zone: Zone | undefined, controls: SimControls): number {
  if (!zone) return 0
  const r = evaluateReport({
    zone: { ...zone, lastReportedAt: null, isPrivateDormRoom: false },
    userId: controls.activeUserId,
    mode: 'DETAILED',
    cosigned: false,
    campusState: controls.campusState,
    simulatedHour: (SIM_CONFIG.facultyOpenHour + SIM_CONFIG.facultyCloseHour) / 2,
    breakMinutes: controls.breakMinutes,
    weeklyEarned: 0,
    now: 0,
  })
  return r.ok && r.data ? r.data.pointsAwarded : 0
}
