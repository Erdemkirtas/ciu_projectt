// Pure simulation engine — owned by Kemal (feat/sim-engine).
// No React or DOM dependencies: every function is driven by its arguments and SIM_CONFIG.

import { SIM_CONFIG } from './config'
import type {
  ActionResult,
  CampusState,
  DormMonthlyReading,
  EnergyEvent,
  ImpactMetrics,
  RedemptionType,
  RedemptionVoucher,
  ReportMode,
  SimConfig,
  SimStoreState,
  Venue,
  VisionResult,
  Zone,
} from './types'

type UserId = 'user_1' | 'user_2'

// Spec values that are not (or not yet) represented in SIM_CONFIG.
const ZONE_COOLDOWN_MINUTES = 45
const DORM_BASE_POINTS = 80
const DEFAULT_BASE_POINTS = 50
const WALK_BUFFER_MINUTES = 2
const MIN_ESTIMATED_KWH = 2.0
const LOAD_TO_KWH_FACTOR = 0.75
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

let idSeq = 0
function makeId(prefix: string, now: number): string {
  idSeq += 1
  return `${prefix}_${now.toString(36)}_${idSeq.toString(36)}`
}

export function generateVoucherCode(): string {
  let code = ''
  for (let i = 0; i < 4; i++) code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
  return `CIU-${code}`
}

function reject<T>(errorCode: string, errorMessage: string): ActionResult<T> {
  return { ok: false, errorCode, errorMessage }
}

const formatCiu = (points: number) => points.toLocaleString('en-US')
const formatTry = (amount: number) => `${amount.toFixed(2)} TRY`

export function getCampusMultiplier(state: CampusState): number {
  return SIM_CONFIG.campusStates[state]
}

function inWindow(hour: number, [start, end]: [number, number]): boolean {
  return start <= end ? hour >= start && hour < end : hour >= start || hour < end
}

export function isVenueOpen(venue: Venue, simulatedHour: number): boolean {
  if (venue.mealWindows && venue.mealWindows.length > 0) {
    return venue.mealWindows.some((window) => inWindow(simulatedHour, window))
  }
  if (venue.overnight) {
    return simulatedHour >= venue.openHour || simulatedHour < venue.closeHour
  }
  return simulatedHour >= venue.openHour && simulatedHour < venue.closeHour
}

export function isVenueInRescueWindow(venue: Venue, hour: number): boolean {
  return (venue.rescueWindows ?? []).some((w) => inWindow(hour, w))
}

export function isVenueReachable(venue: Venue, breakMinutes: number): boolean {
  return venue.walkMinutes + WALK_BUFFER_MINUTES <= breakMinutes
}

export function evaluateReport(params: {
  zone: Zone
  userId: UserId
  mode: ReportMode
  cosigned: boolean
  campusState: CampusState
  simulatedHour: number
  breakMinutes: number
  weeklyEarned: number
  now: number
  visionResult?: VisionResult
}): ActionResult<EnergyEvent> {
  const { zone, userId, mode, cosigned, campusState, simulatedHour, breakMinutes, weeklyEarned, now, visionResult } =
    params

  if (zone.isPrivateDormRoom === true) {
    return reject(
      'PRIVATE_DORM_FORBIDDEN',
      'Private dormitory rooms are excluded from peer reporting for student privacy.',
    )
  }
  if (
    zone.zoneType === 'FACULTY' &&
    (simulatedHour < SIM_CONFIG.facultyOpenHour || simulatedHour >= SIM_CONFIG.facultyCloseHour)
  ) {
    return reject(
      'FACULTY_CLOSED_HOURS',
      'Faculty buildings are closed outside 08:30–17:30. Switch to Dormitory mode.',
    )
  }
  if (zone.lastReportedAt !== null && now - zone.lastReportedAt < ZONE_COOLDOWN_MINUTES * 60 * 1000) {
    return reject(
      'ZONE_COOLDOWN',
      `Zone cooldown active: same room cannot be reported twice within ${ZONE_COOLDOWN_MINUTES} minutes.`,
    )
  }
  if (weeklyEarned >= SIM_CONFIG.weeklyEarnCap) {
    return reject('WEEKLY_CAP_REACHED', `Weekly earn cap of ${formatCiu(SIM_CONFIG.weeklyEarnCap)} CIU Points reached.`)
  }

  const effectiveMode: ReportMode =
    mode !== 'CLEAN_EXIT' && breakMinutes < SIM_CONFIG.quickModeThresholdMinutes ? 'QUICK' : mode

  let rawPoints: number
  let multiplier: number
  if (effectiveMode === 'CLEAN_EXIT') {
    rawPoints = SIM_CONFIG.cleanExitPoints
    multiplier = 1.0
  } else {
    const campusMult = getCampusMultiplier(campusState)
    const modeMult = effectiveMode === 'QUICK' ? SIM_CONFIG.quickModeMultiplier : 1.0
    const base = zone.zoneType === 'DORM' ? DORM_BASE_POINTS : DEFAULT_BASE_POINTS
    rawPoints = Math.round(base * campusMult * modeMult) + (cosigned ? SIM_CONFIG.peerCosignPoints : 0)
    multiplier = Number((campusMult * modeMult).toFixed(2))
  }
  const pointsAwarded = Math.min(rawPoints, Math.max(0, SIM_CONFIG.weeklyEarnCap - weeklyEarned))

  const estimatedKwh =
    visionResult?.estimatedKwh ?? Math.max(MIN_ESTIMATED_KWH, Number((zone.currentKw * LOAD_TO_KWH_FACTOR).toFixed(2)))

  return {
    ok: true,
    data: {
      id: makeId('evt', now),
      zoneId: zone.id,
      zoneName: zone.name,
      userId,
      mode: effectiveMode,
      aiVerified: visionResult?.isWasted === true,
      confidence: visionResult?.confidence ?? 0,
      estimatedKwh,
      savedCo2Kg: Number((estimatedKwh * SIM_CONFIG.co2KgPerKwh).toFixed(2)),
      universitySavedTry: Number((estimatedKwh * SIM_CONFIG.tariffTryPerKwh).toFixed(2)),
      multiplier,
      cosigned,
      pointsAwarded,
      status: zone.hasSmartBms ? 'APPROVED' : 'PENDING_STAFF',
      createdAt: now,
    },
  }
}

type RedemptionQuote = Pick<RedemptionVoucher, 'usedPoints' | 'discountTry' | 'finalPriceTry' | 'rescuedFoodKg'>

function quoteRedemption(
  redemptionType: RedemptionType,
  mealPriceTry: number,
  requestedPoints: number,
  monthlyFullMealsUsed: number,
): ActionResult<RedemptionQuote> {
  switch (redemptionType) {
    case 'DISCOUNT': {
      const capPoints = Math.min(
        SIM_CONFIG.discountMaxCiu,
        Math.floor((mealPriceTry * SIM_CONFIG.discountMaxPercent) / 100) * SIM_CONFIG.discountRateCiuPerTry,
      )
      if (requestedPoints < SIM_CONFIG.discountMinCiu) {
        return reject('DISCOUNT_BELOW_MIN', `The minimum discount is ${formatCiu(SIM_CONFIG.discountMinCiu)} CIU Points.`)
      }
      if (requestedPoints % SIM_CONFIG.discountStepCiu !== 0) {
        return reject(
          'DISCOUNT_INVALID_STEP',
          `Discounts are redeemed in steps of ${formatCiu(SIM_CONFIG.discountStepCiu)} CIU Points.`,
        )
      }
      if (requestedPoints > capPoints) {
        return reject(
          'DISCOUNT_EXCEEDS_CAP',
          `This meal allows at most ${formatCiu(capPoints)} CIU Points (${SIM_CONFIG.discountMaxPercent}% of the price, up to ${formatCiu(SIM_CONFIG.discountMaxCiu)}).`,
        )
      }
      const discountTry = requestedPoints / SIM_CONFIG.discountRateCiuPerTry
      return {
        ok: true,
        data: { usedPoints: requestedPoints, discountTry, finalPriceTry: mealPriceTry - discountTry, rescuedFoodKg: 0 },
      }
    }
    case 'FULL_MEAL': {
      if (monthlyFullMealsUsed >= SIM_CONFIG.fullMealMonthlyLimit) {
        return reject(
          'MONTHLY_FULL_MEAL_LIMIT',
          `The monthly limit of ${SIM_CONFIG.fullMealMonthlyLimit} full meals has been reached.`,
        )
      }
      return {
        ok: true,
        data: {
          usedPoints: Math.round(mealPriceTry * SIM_CONFIG.fullMealRateCiuPerTry),
          discountTry: mealPriceTry,
          finalPriceTry: 0,
          rescuedFoodKg: 0,
        },
      }
    }
    case 'GREEN_RESCUE':
      return {
        ok: true,
        data: {
          usedPoints: Math.round(mealPriceTry * SIM_CONFIG.fullMealRateCiuPerTry * 0.5),
          discountTry: mealPriceTry * 0.5,
          finalPriceTry: 0,
          rescuedFoodKg: SIM_CONFIG.foodRescueKgPerMeal,
        },
      }
  }
}

export function calculateRedemption(params: {
  userId: UserId
  venue: Venue
  mealPriceTry: number
  redemptionType: RedemptionType
  requestedPoints: number
  userBalance: number
  monthlyFullMealsUsed: number
  simulatedHour: number
  breakMinutes: number
  escrowAvailableTry: number
  now: number
}): ActionResult<RedemptionVoucher> {
  const { userId, venue, mealPriceTry, redemptionType, requestedPoints, userBalance, monthlyFullMealsUsed } = params
  const { simulatedHour, breakMinutes, escrowAvailableTry, now } = params

  if (!isVenueOpen(venue, simulatedHour)) {
    return reject('VENUE_CLOSED', `${venue.name} is closed at this hour.`)
  }
  if (!isVenueReachable(venue, breakMinutes)) {
    return reject(
      'VENUE_UNREACHABLE_IN_BREAK',
      `${venue.name} needs a ${venue.walkMinutes}-minute walk plus a ${WALK_BUFFER_MINUTES}-minute buffer, which does not fit in a ${breakMinutes}-minute break.`,
    )
  }

  const quote = quoteRedemption(redemptionType, mealPriceTry, requestedPoints, monthlyFullMealsUsed)
  if (!quote.data) return reject(quote.errorCode ?? 'REDEMPTION_INVALID', quote.errorMessage ?? 'Invalid redemption.')
  const { usedPoints, discountTry, finalPriceTry, rescuedFoodKg } = quote.data

  if (userBalance < usedPoints) {
    return reject(
      'INSUFFICIENT_BALANCE',
      `This voucher needs ${formatCiu(usedPoints)} CIU Points but the balance is ${formatCiu(userBalance)}.`,
    )
  }
  if (discountTry > escrowAvailableTry) {
    return reject(
      'ESCROW_LIMIT_EXCEEDED',
      `The savings escrow can fund ${formatTry(escrowAvailableTry)} right now; this voucher needs ${formatTry(discountTry)}.`,
    )
  }

  return {
    ok: true,
    data: {
      id: makeId('vch', now),
      code: generateVoucherCode(),
      userId,
      venueId: venue.id,
      venueName: venue.name,
      redemptionType,
      originalPriceTry: mealPriceTry,
      usedPoints,
      discountTry,
      finalPriceTry,
      rescuedFoodKg,
      status: 'PENDING',
      expiresAt: now + SIM_CONFIG.qrTtlSeconds * 1000,
      createdAt: now,
    },
  }
}

export function runDormMonthlyDistribution(
  readings: DormMonthlyReading[],
  policy = SIM_CONFIG.dormMonthlyPolicy,
): DormMonthlyReading[] {
  const scored = readings.map((r): DormMonthlyReading => {
    const limitKwh = policy.perPersonLimitKwh * r.studentCount
    const perPersonKwh = Number((r.usedKwh / r.studentCount).toFixed(1))
    const eligibility: DormMonthlyReading['eligibility'] =
      perPersonKwh < policy.minActiveKwhFloor
        ? 'DISQUALIFIED_BELOW_MIN_KWH'
        : r.usedKwh < limitKwh
          ? 'UNDER_LIMIT'
          : 'OVER_LIMIT'
    return {
      ...r,
      limitKwh,
      perPersonKwh,
      eligibility,
      perStudentRewardPoints: eligibility === 'UNDER_LIMIT' ? Math.floor(policy.dormRewardPool / r.studentCount) : 0,
      perStudentBonusPoints: 0,
      approvalStatus: 'APPROVED',
      distributed: true,
    }
  })

  const isContender = (r: DormMonthlyReading) => r.eligibility !== 'DISQUALIFIED_BELOW_MIN_KWH'
  const lowestPerPersonKwh = Math.min(...scored.filter(isContender).map((r) => r.perPersonKwh))

  return scored.map((r) =>
    isContender(r) && r.perPersonKwh === lowestPerPersonKwh
      ? { ...r, perStudentBonusPoints: Math.floor(policy.monthlyBonusPool / r.studentCount) }
      : r,
  )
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
