import { describe, expect, it } from 'vitest'
import {
  calculateRedemption,
  evaluateReport,
  getCampusMultiplier,
  isVenueOpen,
  isVenueReachable,
  runDormMonthlyDistribution,
} from '../engine'
import type { CampusState, DormMonthlyReading, RedemptionType, Venue, VisionResult, Zone } from '../types'

// Local fixtures keep these tests independent of the seed data in config.ts,
// which is owned by the data branch and may change.

const NOW = 1_766_000_000_000
const MINUTE = 60 * 1000

function makeZone(overrides: Partial<Zone> = {}): Zone {
  return {
    id: 'zone_test',
    code: 'TST-01',
    name: 'Test Lab',
    zoneType: 'FACULTY',
    studentCount: 0,
    currentKw: 18.4,
    baselineKw: 4.2,
    hasSmartBms: true,
    walkMinutes: 2,
    status: 'RED',
    lastReportedAt: null,
    ...overrides,
  }
}

function makeVenue(overrides: Partial<Venue> = {}): Venue {
  return {
    id: 'venue_test',
    name: 'Test Venue',
    area: 'Test Area',
    openHour: 8.5,
    closeHour: 17.5,
    avgPriceTry: 150,
    walkMinutes: 1,
    zones: ['FACULTY'],
    isoCertified: true,
    ...overrides,
  }
}

const lakeView = makeVenue({
  id: 'venue_lake_view',
  name: 'Lake View',
  openHour: 7,
  closeHour: 20,
  mealWindows: [
    [7, 9],
    [12, 14],
    [17.5, 19.5],
  ],
  avgPriceTry: 300,
  walkMinutes: 6,
})

const gusto = makeVenue({
  id: 'venue_gusto',
  name: 'Gusto',
  openHour: 8,
  closeHour: 5,
  overnight: true,
  avgPriceTry: 200,
  walkMinutes: 4,
})

const facultyCanteens = makeVenue({
  id: 'venue_faculty_canteens',
  name: 'Faculty Canteens',
  walkMinutes: 1,
})

type ReportInput = Parameters<typeof evaluateReport>[0]

function report(overrides: Partial<ReportInput> = {}) {
  return evaluateReport({
    zone: makeZone(),
    userId: 'user_1',
    mode: 'DETAILED',
    cosigned: false,
    campusState: 'NORMAL',
    simulatedHour: 11,
    breakMinutes: 15,
    weeklyEarned: 0,
    now: NOW,
    ...overrides,
  })
}

type RedemptionInput = Parameters<typeof calculateRedemption>[0]

function redeem(overrides: Partial<RedemptionInput> = {}) {
  return calculateRedemption({
    userId: 'user_1',
    venue: lakeView,
    mealPriceTry: 300,
    redemptionType: 'DISCOUNT',
    requestedPoints: 500,
    userBalance: 10_000,
    monthlyFullMealsUsed: 0,
    simulatedHour: 13,
    breakMinutes: 15,
    escrowAvailableTry: 10_000,
    now: NOW,
    ...overrides,
  })
}

function makeReading(overrides: Partial<DormMonthlyReading> = {}): DormMonthlyReading {
  return {
    id: 'reading_test',
    zoneId: 'zone_dorm_test',
    dormName: 'Test Dorm',
    studentCount: 100,
    usedKwh: 5000,
    perPersonKwh: 0,
    limitKwh: 0,
    submittedBy: 'Test Dorm Management',
    approvalStatus: 'PENDING',
    distributed: false,
    eligibility: 'UNDER_LIMIT',
    perStudentRewardPoints: 0,
    perStudentBonusPoints: 0,
    ...overrides,
  }
}

describe('getCampusMultiplier', () => {
  it.each<[CampusState, number]>([
    ['NORMAL', 1.0],
    ['PEAK_ALERT', 1.8],
    ['EXAM_WEEK', 1.0],
    ['HOLIDAY', 1.5],
  ])('returns %s -> %s', (state, expected) => {
    expect(getCampusMultiplier(state)).toBe(expected)
  })
})

describe('isVenueOpen', () => {
  it.each([7, 8.99, 12, 13.99, 17.5, 19.49])('is open inside a meal window at %s', (hour) => {
    expect(isVenueOpen(lakeView, hour)).toBe(true)
  })

  it.each([6.99, 9, 10, 14, 15, 19.5, 20])('is closed outside every meal window at %s', (hour) => {
    expect(isVenueOpen(lakeView, hour)).toBe(false)
  })

  it('uses meal windows instead of opening hours when both exist', () => {
    expect(isVenueOpen(lakeView, 10)).toBe(false)
  })

  it.each([8, 13, 23.99, 0, 4.99])('keeps an overnight venue open at %s', (hour) => {
    expect(isVenueOpen(gusto, hour)).toBe(true)
  })

  it.each([5, 6, 7.99])('closes an overnight venue at %s', (hour) => {
    expect(isVenueOpen(gusto, hour)).toBe(false)
  })

  it('uses opening hours for a regular venue', () => {
    expect(isVenueOpen(facultyCanteens, 8.49)).toBe(false)
    expect(isVenueOpen(facultyCanteens, 8.5)).toBe(true)
    expect(isVenueOpen(facultyCanteens, 17.49)).toBe(true)
    expect(isVenueOpen(facultyCanteens, 17.5)).toBe(false)
  })

  it('falls back to opening hours when meal windows are empty', () => {
    const venue = makeVenue({ mealWindows: [] })
    expect(isVenueOpen(venue, 10)).toBe(true)
    expect(isVenueOpen(venue, 18)).toBe(false)
  })
})

describe('isVenueReachable', () => {
  it('locks Lake View but keeps Faculty Canteens reachable in a 3-minute break', () => {
    expect(isVenueReachable(lakeView, 3)).toBe(false)
    expect(isVenueReachable(facultyCanteens, 3)).toBe(true)
  })

  it('requires the walk plus a 2-minute buffer to fit in the break', () => {
    expect(isVenueReachable(lakeView, 8)).toBe(true)
    expect(isVenueReachable(lakeView, 7)).toBe(false)
  })
})

describe('evaluateReport — anti-cheat guards', () => {
  it('rejects private dorm rooms', () => {
    const result = report({ zone: makeZone({ zoneType: 'DORM', isPrivateDormRoom: true }) })
    expect(result).toEqual({
      ok: false,
      errorCode: 'PRIVATE_DORM_FORBIDDEN',
      errorMessage: 'Private dormitory rooms are excluded from peer reporting for student privacy.',
    })
  })

  it('checks the private dorm guard before every other guard', () => {
    const result = report({
      zone: makeZone({ zoneType: 'DORM', isPrivateDormRoom: true, lastReportedAt: NOW - MINUTE }),
      weeklyEarned: 1500,
    })
    expect(result.errorCode).toBe('PRIVATE_DORM_FORBIDDEN')
  })

  it.each([8.49, 17.5, 22])('rejects faculty reports at %s', (hour) => {
    const result = report({ simulatedHour: hour })
    expect(result).toEqual({
      ok: false,
      errorCode: 'FACULTY_CLOSED_HOURS',
      errorMessage: 'Faculty buildings are closed outside 08:30–17:30. Switch to Dormitory mode.',
    })
  })

  it.each([8.5, 17.49])('accepts faculty reports at %s', (hour) => {
    expect(report({ simulatedHour: hour }).ok).toBe(true)
  })

  it('does not apply faculty hours to dorm zones', () => {
    expect(report({ zone: makeZone({ zoneType: 'DORM' }), simulatedHour: 23 }).ok).toBe(true)
  })

  it('checks faculty hours before the zone cooldown', () => {
    const result = report({ zone: makeZone({ lastReportedAt: NOW - MINUTE }), simulatedHour: 20 })
    expect(result.errorCode).toBe('FACULTY_CLOSED_HOURS')
  })

  it('rejects a zone reported less than 45 minutes ago', () => {
    const result = report({ zone: makeZone({ lastReportedAt: NOW - 45 * MINUTE + 1 }) })
    expect(result).toEqual({
      ok: false,
      errorCode: 'ZONE_COOLDOWN',
      errorMessage: 'Zone cooldown active: same room cannot be reported twice within 45 minutes.',
    })
  })

  it('accepts a zone once 45 minutes have passed', () => {
    expect(report({ zone: makeZone({ lastReportedAt: NOW - 45 * MINUTE }) }).ok).toBe(true)
  })

  it('checks the zone cooldown before the weekly cap', () => {
    const result = report({ zone: makeZone({ lastReportedAt: NOW - MINUTE }), weeklyEarned: 1500 })
    expect(result.errorCode).toBe('ZONE_COOLDOWN')
  })

  it('rejects reports once the weekly cap is reached', () => {
    expect(report({ weeklyEarned: 1500 })).toEqual({
      ok: false,
      errorCode: 'WEEKLY_CAP_REACHED',
      errorMessage: 'Weekly earn cap of 1,500 CIU Points reached.',
    })
  })
})

describe('evaluateReport — points', () => {
  it('awards 90 CIU for a faculty report during PEAK_ALERT', () => {
    const result = report({ campusState: 'PEAK_ALERT' })
    expect(result.data?.pointsAwarded).toBe(90)
    expect(result.data?.multiplier).toBe(1.8)
  })

  it.each<[Zone['zoneType'], CampusState, number]>([
    ['FACULTY', 'NORMAL', 50],
    ['SOCIAL', 'NORMAL', 50],
    ['DORM', 'NORMAL', 80],
    ['DORM', 'HOLIDAY', 120],
    ['DORM', 'EXAM_WEEK', 80],
  ])('awards base points for %s in %s -> %s', (zoneType, campusState, expected) => {
    const result = report({ zone: makeZone({ zoneType }), campusState })
    expect(result.data?.pointsAwarded).toBe(expected)
  })

  it('forces QUICK mode when the break is shorter than 5 minutes', () => {
    const result = report({ mode: 'DETAILED', breakMinutes: 4 })
    expect(result.data?.mode).toBe('QUICK')
    expect(result.data?.pointsAwarded).toBe(38)
    expect(result.data?.multiplier).toBe(0.75)
  })

  it('keeps DETAILED mode for a 5-minute break', () => {
    const result = report({ mode: 'DETAILED', breakMinutes: 5 })
    expect(result.data?.mode).toBe('DETAILED')
    expect(result.data?.pointsAwarded).toBe(50)
  })

  it('applies the QUICK multiplier when QUICK is chosen', () => {
    expect(report({ mode: 'QUICK' }).data?.pointsAwarded).toBe(38)
  })

  it('combines campus and QUICK multipliers before rounding', () => {
    const result = report({ mode: 'QUICK', campusState: 'PEAK_ALERT' })
    expect(result.data?.pointsAwarded).toBe(68)
    expect(result.data?.multiplier).toBe(1.35)
  })

  it('adds 15 CIU for a peer co-sign', () => {
    const result = report({ cosigned: true })
    expect(result.data?.pointsAwarded).toBe(65)
    expect(result.data?.cosigned).toBe(true)
  })

  it('awards a flat 15 CIU for CLEAN_EXIT regardless of campus state, break or co-sign', () => {
    const result = report({ mode: 'CLEAN_EXIT', campusState: 'PEAK_ALERT', breakMinutes: 3, cosigned: true })
    expect(result.data?.mode).toBe('CLEAN_EXIT')
    expect(result.data?.pointsAwarded).toBe(15)
    expect(result.data?.multiplier).toBe(1)
  })

  it('clamps points to the remaining weekly allowance', () => {
    expect(report({ campusState: 'PEAK_ALERT', weeklyEarned: 1450 }).data?.pointsAwarded).toBe(50)
  })

  it('clamps CLEAN_EXIT points to the remaining weekly allowance', () => {
    expect(report({ mode: 'CLEAN_EXIT', weeklyEarned: 1495 }).data?.pointsAwarded).toBe(5)
  })
})

describe('evaluateReport — savings and status', () => {
  it('estimates kWh from current load when no vision result is given', () => {
    const result = report({ zone: makeZone({ currentKw: 18.4 }) })
    expect(result.data?.estimatedKwh).toBe(13.8)
    expect(result.data?.savedCo2Kg).toBe(6.21)
    expect(result.data?.universitySavedTry).toBe(96.6)
  })

  it('never estimates less than 2.0 kWh', () => {
    const result = report({ zone: makeZone({ currentKw: 1 }) })
    expect(result.data?.estimatedKwh).toBe(2)
    expect(result.data?.savedCo2Kg).toBe(0.9)
    expect(result.data?.universitySavedTry).toBe(14)
  })

  it('uses the vision estimate and verification when provided', () => {
    const visionResult: VisionResult = {
      isWasted: true,
      confidence: 0.92,
      detectedDevices: ['projector'],
      estimatedKwh: 4,
      reason: 'Projector on in an empty room.',
      dataOrigin: 'SIMULATED',
    }
    const result = report({ visionResult })
    expect(result.data?.estimatedKwh).toBe(4)
    expect(result.data?.savedCo2Kg).toBe(1.8)
    expect(result.data?.universitySavedTry).toBe(28)
    expect(result.data?.aiVerified).toBe(true)
    expect(result.data?.confidence).toBe(0.92)
  })

  it('marks reports without vision as not AI-verified', () => {
    const result = report()
    expect(result.data?.aiVerified).toBe(false)
    expect(result.data?.confidence).toBe(0)
  })

  it('approves reports from zones with a smart BMS', () => {
    expect(report({ zone: makeZone({ hasSmartBms: true }) }).data?.status).toBe('APPROVED')
  })

  it('sends zones without a smart BMS to staff with full points', () => {
    const smart = report({ zone: makeZone({ hasSmartBms: true }) })
    const manual = report({ zone: makeZone({ hasSmartBms: false }) })
    expect(manual.data?.status).toBe('PENDING_STAFF')
    expect(manual.data?.pointsAwarded).toBe(smart.data?.pointsAwarded)
  })

  it('returns a complete event for the reporting user', () => {
    const result = report({ userId: 'user_2' })
    expect(result.ok).toBe(true)
    expect(result.data).toMatchObject({
      zoneId: 'zone_test',
      zoneName: 'Test Lab',
      userId: 'user_2',
      mode: 'DETAILED',
      cosigned: false,
      createdAt: NOW,
    })
  })

  it('gives every event a unique id', () => {
    expect(report().data?.id).not.toBe(report().data?.id)
  })
})

describe('calculateRedemption — venue checks', () => {
  it('rejects a closed venue', () => {
    const result = redeem({ simulatedHour: 10 })
    expect(result.ok).toBe(false)
    expect(result.errorCode).toBe('VENUE_CLOSED')
  })

  it('rejects a venue that does not fit in the break and explains why', () => {
    const result = redeem({ breakMinutes: 3 })
    expect(result.errorCode).toBe('VENUE_UNREACHABLE_IN_BREAK')
    expect(result.errorMessage).toMatch(/6-minute walk/)
    expect(result.errorMessage).toMatch(/3-minute break/)
  })

  it('checks opening hours before reachability', () => {
    expect(redeem({ simulatedHour: 10, breakMinutes: 3 }).errorCode).toBe('VENUE_CLOSED')
  })
})

describe('calculateRedemption — DISCOUNT', () => {
  it('turns 500 CIU into a 25 TRY discount on a 300 TRY meal', () => {
    const result = redeem({ requestedPoints: 500 })
    expect(result.ok).toBe(true)
    expect(result.data).toMatchObject({
      userId: 'user_1',
      venueId: 'venue_lake_view',
      venueName: 'Lake View',
      redemptionType: 'DISCOUNT',
      originalPriceTry: 300,
      usedPoints: 500,
      discountTry: 25,
      finalPriceTry: 275,
      rescuedFoodKg: 0,
      status: 'PENDING',
      createdAt: NOW,
      expiresAt: NOW + 900 * 1000,
    })
    expect(result.data?.code).toMatch(/^CIU-[A-Z0-9]{4}$/)
  })

  it('rejects less than 250 CIU', () => {
    expect(redeem({ requestedPoints: 200 }).errorCode).toBe('DISCOUNT_BELOW_MIN')
  })

  it('rejects amounts that are not a multiple of 250 CIU', () => {
    expect(redeem({ requestedPoints: 600 }).errorCode).toBe('DISCOUNT_INVALID_STEP')
  })

  it('allows up to 20% of the meal price', () => {
    expect(redeem({ mealPriceTry: 300, requestedPoints: 1000 }).data?.finalPriceTry).toBe(250)
    expect(redeem({ mealPriceTry: 125, requestedPoints: 500 }).data?.finalPriceTry).toBe(100)
  })

  it('rejects discounts above 20% of the meal price', () => {
    expect(redeem({ mealPriceTry: 100, requestedPoints: 750 }).errorCode).toBe('DISCOUNT_EXCEEDS_CAP')
  })

  it('never allows more than 1,200 CIU even on expensive meals', () => {
    expect(redeem({ mealPriceTry: 1000, requestedPoints: 1000 }).ok).toBe(true)
    expect(redeem({ mealPriceTry: 1000, requestedPoints: 1250 }).errorCode).toBe('DISCOUNT_EXCEEDS_CAP')
  })
})

describe('calculateRedemption — FULL_MEAL and GREEN_RESCUE', () => {
  it('covers a 300 TRY meal with 6,000 CIU', () => {
    const result = redeem({ redemptionType: 'FULL_MEAL' })
    expect(result.data).toMatchObject({ usedPoints: 6000, discountTry: 300, finalPriceTry: 0, rescuedFoodKg: 0 })
  })

  it('ignores requested points for full meals', () => {
    expect(redeem({ redemptionType: 'FULL_MEAL', requestedPoints: 250 }).data?.usedPoints).toBe(6000)
  })

  it('allows a second full meal in the same month', () => {
    expect(redeem({ redemptionType: 'FULL_MEAL', monthlyFullMealsUsed: 1 }).ok).toBe(true)
  })

  it('rejects a third full meal in the same month', () => {
    expect(redeem({ redemptionType: 'FULL_MEAL', monthlyFullMealsUsed: 2 }).errorCode).toBe('MONTHLY_FULL_MEAL_LIMIT')
  })

  it('charges half the full-meal points for a green rescue meal', () => {
    const result = redeem({ redemptionType: 'GREEN_RESCUE' })
    expect(result.data).toMatchObject({
      redemptionType: 'GREEN_RESCUE',
      usedPoints: 3000,
      discountTry: 150,
      finalPriceTry: 0,
      rescuedFoodKg: 0.35,
    })
  })
})

describe('calculateRedemption — balance and escrow', () => {
  it.each<[RedemptionType, number]>([
    ['DISCOUNT', 499],
    ['FULL_MEAL', 5999],
    ['GREEN_RESCUE', 2999],
  ])('rejects %s when the balance is %s', (redemptionType, userBalance) => {
    expect(redeem({ redemptionType, userBalance }).errorCode).toBe('INSUFFICIENT_BALANCE')
  })

  it('accepts a balance that exactly covers the points', () => {
    expect(redeem({ redemptionType: 'FULL_MEAL', userBalance: 6000 }).ok).toBe(true)
  })

  it('rejects when the discount exceeds the available escrow', () => {
    expect(redeem({ redemptionType: 'FULL_MEAL', escrowAvailableTry: 299.99 }).errorCode).toBe('ESCROW_LIMIT_EXCEEDED')
  })

  it('accepts a discount that exactly matches the available escrow', () => {
    expect(redeem({ redemptionType: 'FULL_MEAL', escrowAvailableTry: 300 }).ok).toBe(true)
  })

  it('checks the balance before the escrow', () => {
    const result = redeem({ redemptionType: 'FULL_MEAL', userBalance: 0, escrowAvailableTry: 0 })
    expect(result.errorCode).toBe('INSUFFICIENT_BALANCE')
  })

  it('checks the monthly full-meal limit before the balance', () => {
    const result = redeem({ redemptionType: 'FULL_MEAL', monthlyFullMealsUsed: 2, userBalance: 0 })
    expect(result.errorCode).toBe('MONTHLY_FULL_MEAL_LIMIT')
  })

  it('gives every voucher a unique id', () => {
    expect(redeem().data?.id).not.toBe(redeem().data?.id)
  })
})

describe('runDormMonthlyDistribution', () => {
  const underLimit = makeReading({ id: 'r1', dormName: 'Dorm 1', studentCount: 120, usedKwh: 6000 })
  const overLimit = makeReading({ id: 'r3', dormName: 'Dorm 3', studentCount: 200, usedKwh: 22000 })
  const belowFloor = makeReading({ id: 'r5', dormName: 'Dorm 5', studentCount: 80, usedKwh: 2400 })

  it('rewards a dorm under its limit and gives it the best-dorm bonus', () => {
    const [dorm1] = runDormMonthlyDistribution([underLimit, overLimit, belowFloor])
    expect(dorm1).toMatchObject({
      perPersonKwh: 50,
      limitKwh: 12000,
      eligibility: 'UNDER_LIMIT',
      perStudentRewardPoints: 83,
      perStudentBonusPoints: 50,
    })
  })

  it('gives nothing to a dorm over its limit', () => {
    const [, dorm3] = runDormMonthlyDistribution([underLimit, overLimit, belowFloor])
    expect(dorm3).toMatchObject({
      perPersonKwh: 110,
      limitKwh: 20000,
      eligibility: 'OVER_LIMIT',
      perStudentRewardPoints: 0,
      perStudentBonusPoints: 0,
    })
  })

  it('disqualifies a dorm below the minimum active usage even if it has the lowest usage', () => {
    const [, , dorm5] = runDormMonthlyDistribution([underLimit, overLimit, belowFloor])
    expect(dorm5).toMatchObject({
      perPersonKwh: 30,
      eligibility: 'DISQUALIFIED_BELOW_MIN_KWH',
      perStudentRewardPoints: 0,
      perStudentBonusPoints: 0,
    })
  })

  it('treats exactly 35 kWh per person as active', () => {
    const [reading] = runDormMonthlyDistribution([makeReading({ studentCount: 100, usedKwh: 3500 })])
    expect(reading.eligibility).toBe('UNDER_LIMIT')
  })

  it('treats usage equal to the limit as over the limit', () => {
    const [reading] = runDormMonthlyDistribution([makeReading({ studentCount: 100, usedKwh: 10000 })])
    expect(reading.eligibility).toBe('OVER_LIMIT')
    expect(reading.perStudentRewardPoints).toBe(0)
  })

  it('gives the bonus to every dorm tied for the lowest usage', () => {
    const results = runDormMonthlyDistribution([
      makeReading({ id: 'a', studentCount: 100, usedKwh: 4000 }),
      makeReading({ id: 'b', studentCount: 50, usedKwh: 2000 }),
      makeReading({ id: 'c', studentCount: 100, usedKwh: 5000 }),
    ])
    expect(results.map((r) => r.perStudentBonusPoints)).toEqual([60, 120, 0])
  })

  it('gives the bonus to the lowest non-disqualified dorm even when it is over the limit', () => {
    const [reading] = runDormMonthlyDistribution([makeReading({ studentCount: 100, usedKwh: 11000 })])
    expect(reading.eligibility).toBe('OVER_LIMIT')
    expect(reading.perStudentBonusPoints).toBe(60)
  })

  it('approves and distributes every reading without mutating the input', () => {
    const input = [underLimit, overLimit, belowFloor]
    const results = runDormMonthlyDistribution(input)
    expect(results.every((r) => r.approvalStatus === 'APPROVED' && r.distributed)).toBe(true)
    expect(underLimit.approvalStatus).toBe('PENDING')
    expect(underLimit.distributed).toBe(false)
  })

  it('accepts a custom policy', () => {
    const [reading] = runDormMonthlyDistribution([underLimit], {
      perPersonLimitKwh: 40,
      minActiveKwhFloor: 10,
      dormRewardPool: 1200,
      monthlyBonusPool: 600,
    })
    expect(reading).toMatchObject({ limitKwh: 4800, eligibility: 'OVER_LIMIT', perStudentBonusPoints: 5 })
  })

  it('returns an empty list for no readings', () => {
    expect(runDormMonthlyDistribution([])).toEqual([])
  })
})
