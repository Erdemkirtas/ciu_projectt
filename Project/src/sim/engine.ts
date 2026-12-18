// PHASE 0 PLACEHOLDER — owned by Kemal (feat/sim-engine).
// Keep these export names and signatures; the frontend calls them.

import { SIM_CONFIG } from './config'
import type {
  ActionResult,
  CampusState,
  DormMonthlyReading,
  EnergyEvent,
  ImpactMetrics,
  RedemptionType,
  ReportMode,
  SimConfig,
  SimControls,
  SimStoreState,
  Venue,
  VisionResult,
  Zone,
} from './types'

export function getCampusMultiplier(campusState: CampusState, config: SimConfig = SIM_CONFIG): number {
  return config.campusStates[campusState]
}

function inWindow(hour: number, [start, end]: [number, number]): boolean {
  return start <= end ? hour >= start && hour < end : hour >= start || hour < end
}

export function isVenueOpen(venue: Venue, hour: number): boolean {
  if (venue.overnight || venue.closeHour < venue.openHour) {
    return inWindow(hour, [venue.openHour, venue.closeHour])
  }
  return hour >= venue.openHour && hour < venue.closeHour
}

export function isVenueInRescueWindow(venue: Venue, hour: number): boolean {
  return (venue.rescueWindows ?? []).some((w) => inWindow(hour, w))
}

const QUICK_BREAK_MAX_WALK_MINUTES = 3

export function isVenueReachable(venue: Venue, breakMinutes: number, config: SimConfig = SIM_CONFIG): boolean {
  if (breakMinutes < config.quickModeThresholdMinutes) return venue.walkMinutes <= QUICK_BREAK_MAX_WALK_MINUTES
  return venue.walkMinutes <= breakMinutes
}

type ReportOutcome = Pick<
  EnergyEvent,
  | 'aiVerified'
  | 'confidence'
  | 'estimatedKwh'
  | 'savedCo2Kg'
  | 'universitySavedTry'
  | 'multiplier'
  | 'pointsAwarded'
  | 'status'
>

export function evaluateReport(input: {
  zone: Zone
  mode: ReportMode
  cosigned: boolean
  controls: SimControls
  weeklyEarned: number
  now: number
  visionResult?: VisionResult
  config?: SimConfig
}): ActionResult<ReportOutcome> {
  const { zone, mode, cosigned, controls, weeklyEarned, now, visionResult } = input
  const config = input.config ?? SIM_CONFIG

  if (zone.isPrivateDormRoom) {
    return { ok: false, errorCode: 'PRIVACY_BLOCKED', errorMessage: 'Private dorm rooms cannot be reported by peers.' }
  }
  const hour = controls.simulatedHour
  if (zone.zoneType === 'FACULTY' && (hour < config.facultyOpenHour || hour >= config.facultyCloseHour)) {
    return { ok: false, errorCode: 'FACULTY_CLOSED', errorMessage: 'Faculty blocks are closed (08:30–17:30). Reports are not accepted.' }
  }
  if (zone.lastReportedAt !== null && now - zone.lastReportedAt < config.zoneCooldownMinutes * 60_000) {
    return { ok: false, errorCode: 'ZONE_COOLDOWN', errorMessage: `This zone was reported in the last ${config.zoneCooldownMinutes} minutes.` }
  }
  if (weeklyEarned >= config.weeklyEarnCap) {
    return { ok: false, errorCode: 'WEEKLY_CAP_REACHED', errorMessage: `Weekly earn cap of ${config.weeklyEarnCap} CIU reached.` }
  }
  if (visionResult && !visionResult.isWasted) {
    return { ok: false, errorCode: 'AI_REJECTED', errorMessage: visionResult.reason }
  }

  const modeMultiplier = mode === 'QUICK' ? config.quickModeMultiplier : 1
  const multiplier = +(modeMultiplier * getCampusMultiplier(controls.campusState, config)).toFixed(2)
  const base =
    mode === 'CLEAN_EXIT'
      ? config.cleanExitPoints
      : visionResult
        ? config.basePoints.facultyEmptyRoom
        : config.basePoints.facultySignal
  const raw = Math.round(base * multiplier) + (cosigned ? config.peerCosignPoints : 0)
  const pointsAwarded = Math.max(0, Math.min(raw, config.weeklyEarnCap - weeklyEarned))

  const estimatedKwh = +(visionResult?.estimatedKwh ?? Math.max(0, zone.currentKw - zone.baselineKw) * 0.25).toFixed(2)
  return {
    ok: true,
    data: {
      aiVerified: Boolean(visionResult?.isWasted),
      confidence: visionResult?.confidence ?? 0,
      estimatedKwh,
      savedCo2Kg: +(estimatedKwh * config.co2KgPerKwh).toFixed(2),
      universitySavedTry: +(estimatedKwh * config.tariffTryPerKwh).toFixed(2),
      multiplier,
      pointsAwarded,
      status: zone.hasSmartBms ? 'APPROVED' : 'PENDING_STAFF',
    },
  }
}

export type RedemptionQuote = {
  usedPoints: number
  discountTry: number
  finalPriceTry: number
  rescuedFoodKg: number
}

export function calculateRedemption(input: {
  venue: Venue
  mealPriceTry: number
  redemptionType: RedemptionType
  requestedPoints: number
  availablePoints: number
  fullMealsUsed: number
  hour: number
  config?: SimConfig
}): ActionResult<RedemptionQuote> {
  const { venue, mealPriceTry, redemptionType, requestedPoints, availablePoints, fullMealsUsed, hour } = input
  const config = input.config ?? SIM_CONFIG

  if (redemptionType === 'DISCOUNT') {
    const capByPercent = (mealPriceTry * config.discountMaxPercent) / 100
    const capPoints =
      Math.floor((capByPercent * config.discountRateCiuPerTry) / config.discountStepCiu) * config.discountStepCiu
    const usedPoints = Math.min(
      Math.floor(requestedPoints / config.discountStepCiu) * config.discountStepCiu,
      config.discountMaxCiu,
      capPoints,
    )
    if (usedPoints < config.discountMinCiu) {
      return { ok: false, errorCode: 'BELOW_MIN_DISCOUNT', errorMessage: `Minimum discount is ${config.discountMinCiu} CIU.` }
    }
    if (usedPoints > availablePoints) {
      return { ok: false, errorCode: 'INSUFFICIENT_POINTS', errorMessage: `You need ${usedPoints} CIU but have ${availablePoints} CIU.` }
    }
    const discountTry = usedPoints / config.discountRateCiuPerTry
    return { ok: true, data: { usedPoints, discountTry, finalPriceTry: mealPriceTry - discountTry, rescuedFoodKg: 0 } }
  }

  if (redemptionType === 'FULL_MEAL') {
    if (fullMealsUsed >= config.fullMealMonthlyLimit) {
      return { ok: false, errorCode: 'FULL_MEAL_LIMIT', errorMessage: `Monthly limit of ${config.fullMealMonthlyLimit} full meals reached.` }
    }
    const usedPoints = mealPriceTry * config.fullMealRateCiuPerTry
    if (usedPoints > availablePoints) {
      return { ok: false, errorCode: 'INSUFFICIENT_POINTS', errorMessage: `You need ${usedPoints} CIU but have ${availablePoints} CIU.` }
    }
    return { ok: true, data: { usedPoints, discountTry: mealPriceTry, finalPriceTry: 0, rescuedFoodKg: 0 } }
  }

  if (!isVenueInRescueWindow(venue, hour)) {
    return { ok: false, errorCode: 'RESCUE_WINDOW_CLOSED', errorMessage: `${venue.name} has no surplus meals at this hour.` }
  }
  const usedPoints = Math.round(mealPriceTry * config.fullMealRateCiuPerTry * 0.5)
  if (usedPoints > availablePoints) {
    return { ok: false, errorCode: 'INSUFFICIENT_POINTS', errorMessage: `You need ${usedPoints} CIU but have ${availablePoints} CIU.` }
  }
  return {
    ok: true,
    data: { usedPoints, discountTry: mealPriceTry, finalPriceTry: 0, rescuedFoodKg: config.foodRescueKgPerMeal },
  }
}

export function runDormMonthlyDistribution(
  readings: DormMonthlyReading[],
  config: SimConfig = SIM_CONFIG,
): DormMonthlyReading[] {
  const policy = config.dormMonthlyPolicy
  const scored = readings.map((r) => {
    const perPersonKwh = +(r.usedKwh / r.studentCount).toFixed(1)
    const eligibility: DormMonthlyReading['eligibility'] =
      perPersonKwh < policy.minActiveKwhFloor
        ? 'DISQUALIFIED_BELOW_MIN_KWH'
        : perPersonKwh <= policy.perPersonLimitKwh
          ? 'UNDER_LIMIT'
          : 'OVER_LIMIT'
    return { ...r, perPersonKwh, limitKwh: policy.perPersonLimitKwh, eligibility }
  })
  const eligible = scored.filter((r) => r.eligibility === 'UNDER_LIMIT')
  const eligibleStudents = eligible.reduce((s, r) => s + r.studentCount, 0)
  const best = [...eligible].sort((a, b) => a.perPersonKwh - b.perPersonKwh)[0]
  return scored.map((r) => ({
    ...r,
    approvalStatus: 'APPROVED',
    distributed: true,
    perStudentRewardPoints:
      r.eligibility === 'UNDER_LIMIT' && eligibleStudents > 0 ? Math.floor(policy.dormRewardPool / eligibleStudents) : 0,
    perStudentBonusPoints: best && r.id === best.id ? Math.floor(policy.monthlyBonusPool / r.studentCount) : 0,
  }))
}

const OPERATING_HOURS_PER_DAY = 10
const OPERATING_DAYS_PER_MONTH = 22
const WASTE_CAPTURE_RATE = 0.6

export function computeImpactMetrics(state: SimStoreState, config: SimConfig = SIM_CONFIG): ImpactMetrics {
  const hours = OPERATING_HOURS_PER_DAY * OPERATING_DAYS_PER_MONTH
  const baselineMonthlyKwh = Math.round(state.zones.reduce((s, z) => s + z.currentKw, 0) * hours)
  const wasteKwh = state.zones.reduce((s, z) => s + Math.max(0, z.currentKw - z.baselineKw), 0) * hours
  const eventKwh = state.events.filter((e) => e.status === 'APPROVED').reduce((s, e) => s + e.estimatedKwh, 0)
  const savedMonthlyKwh = Math.round(wasteKwh * WASTE_CAPTURE_RATE + eventKwh)
  const universitySavedTry = Math.round(savedMonthlyKwh * config.tariffTryPerKwh)

  const earnedPoints = state.ledger
    .filter((e) => e.txType !== 'SEED' && e.txType !== 'REDEMPTION')
    .reduce((s, e) => s + e.deltaPoints, 0)
  const studentRewardTry = Math.min(
    Math.round(earnedPoints / config.discountRateCiuPerTry),
    Math.round(universitySavedTry * config.escrowMaxPayoutRatio),
  )
  const rescuedFoodKg = +state.vouchers.reduce((s, v) => s + v.rescuedFoodKg, 0).toFixed(2)

  return {
    baselineMonthlyKwh,
    withSolutionMonthlyKwh: baselineMonthlyKwh - savedMonthlyKwh,
    savedMonthlyKwh,
    savedCo2Kg: Math.round(savedMonthlyKwh * config.co2KgPerKwh),
    universitySavedTry,
    studentRewardTry,
    universityNetSurplusTry: universitySavedTry - studentRewardTry,
    escrowPayoutRatio: universitySavedTry > 0 ? +(studentRewardTry / universitySavedTry).toFixed(3) : 0,
    rescuedFoodKg,
    rescuedFoodCo2Kg: +(rescuedFoodKg * config.foodCo2KgPerKg).toFixed(2),
    dataOrigin: 'SIMULATED',
  }
}
