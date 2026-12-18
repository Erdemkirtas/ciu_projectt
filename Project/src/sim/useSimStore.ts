// PHASE 0 PLACEHOLDER — owned by Kemal (feat/sim-engine).
// Keep the `useSimStore` export and the SimStoreState & SimStoreActions shape; the frontend calls it.

import { create } from 'zustand'
import { CIU_VENUES, CIU_ZONES, SEED_DORM_READINGS, SEED_USERS, SIM_CONFIG } from './config'
import {
  calculateRedemption,
  computeImpactMetrics,
  evaluateReport,
  generateVoucherCode,
  runDormMonthlyDistribution,
} from './engine'
import type { EnergyEvent, LedgerEntry, RedemptionVoucher, SimStoreActions, SimStoreState } from './types'

type UserId = 'user_1' | 'user_2'

const WEEK_MS = 7 * 24 * 60 * 60 * 1000
const MONTH_MS = 30 * 24 * 60 * 60 * 1000
const WEEKLY_TX: LedgerEntry['txType'][] = ['FACULTY_EVENT', 'COSIGN', 'CLEAN_EXIT', 'OVERRIDE_REVERSAL']

let seq = 0
const nextId = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${(seq++).toString(36)}`

// Self-funding escrow: vouchers are paid from the modeled savings payout share,
// minus what merchants were already settled and what pending vouchers have reserved.
function escrowAvailableTry(state: SimStoreState): number {
  const budget = computeImpactMetrics(state).universitySavedTry * SIM_CONFIG.escrowMaxPayoutRatio
  const settled = Object.values(state.merchantSettlementTry).reduce((s, v) => s + v, 0)
  const reserved = state.vouchers.filter((v) => v.status === 'PENDING').reduce((s, v) => s + v.discountTry, 0)
  return Math.max(0, budget - settled - reserved)
}

function ledgerEntry(userId: UserId, deltaPoints: number, txType: LedgerEntry['txType'], reason: string, refId: string): LedgerEntry {
  return { id: nextId('tx'), userId, deltaPoints, txType, reason, refId, createdAt: Date.now() }
}

function initialState(): SimStoreState {
  return {
    controls: {
      activeUserId: 'user_1',
      zoneMode: 'FACULTY',
      campusState: 'NORMAL',
      simulatedHour: 13.58,
      breakMinutes: 15,
      budgetTry: 300,
      viewMode: 'STUDENT',
    },
    users: SEED_USERS.map((u) => ({ ...u })),
    zones: CIU_ZONES.map((z) => ({ ...z })),
    venues: CIU_VENUES.map((v) => ({ ...v })),
    events: [],
    ledger: SEED_USERS.map((u) => ledgerEntry(u.id, u.initialPoints, 'SEED', 'Demo starting balance', 'seed')),
    vouchers: [],
    dormReadings: SEED_DORM_READINGS.map((r) => ({ ...r })),
    merchantSettlementTry: {},
    activeSoftShutdownEventId: null,
  }
}

export const useSimStore = create<SimStoreState & SimStoreActions>()((set, get) => ({
  ...initialState(),

  setControls: (partial) => set((s) => ({ controls: { ...s.controls, ...partial } })),

  getUserBalance: (userId) => get().ledger.filter((e) => e.userId === userId).reduce((s, e) => s + e.deltaPoints, 0),

  getWeeklyEarned: (userId) => {
    const since = Date.now() - WEEK_MS
    return get()
      .ledger.filter((e) => e.userId === userId && e.createdAt >= since && WEEKLY_TX.includes(e.txType))
      .reduce((s, e) => s + e.deltaPoints, 0)
  },

  getMonthlyFullMealsUsed: (userId) => {
    const since = Date.now() - MONTH_MS
    return get().vouchers.filter(
      (v) => v.userId === userId && v.redemptionType === 'FULL_MEAL' && v.status !== 'EXPIRED' && v.createdAt >= since,
    ).length
  },

  submitReport: ({ zoneId, mode, cosigned, visionResult }) => {
    const state = get()
    const zone = state.zones.find((z) => z.id === zoneId)
    if (!zone) return { ok: false, errorCode: 'ZONE_NOT_FOUND', errorMessage: 'Unknown zone.' }
    const { activeUserId: userId, campusState, simulatedHour, breakMinutes } = state.controls
    const now = Date.now()
    const outcome = evaluateReport({
      zone,
      userId,
      mode,
      cosigned,
      campusState,
      simulatedHour,
      breakMinutes,
      weeklyEarned: state.getWeeklyEarned(userId),
      now,
      visionResult,
    })
    if (!outcome.ok || !outcome.data) return outcome

    const event = outcome.data
    const approved = event.status === 'APPROVED'
    const isCleanExit = event.mode === 'CLEAN_EXIT'
    const cosignPts = cosigned && !isCleanExit ? Math.min(SIM_CONFIG.peerCosignPoints, event.pointsAwarded) : 0
    const newEntries: LedgerEntry[] = approved
      ? [
          ledgerEntry(userId, event.pointsAwarded - cosignPts, isCleanExit ? 'CLEAN_EXIT' : 'FACULTY_EVENT', `Waste report: ${zone.name}`, event.id),
          ...(cosignPts > 0 ? [ledgerEntry(userId, cosignPts, 'COSIGN', `Peer co-sign: ${zone.name}`, event.id)] : []),
        ]
      : []

    set((s) => ({
      events: [event, ...s.events],
      ledger: [...s.ledger, ...newEntries],
      zones: s.zones.map((z) =>
        z.id !== zone.id
          ? z
          : approved && z.hasSmartBms
            ? { ...z, lastReportedAt: now, currentKw: z.baselineKw, status: 'GREEN' }
            : { ...z, lastReportedAt: now },
      ),
      activeSoftShutdownEventId: approved && zone.hasSmartBms ? event.id : s.activeSoftShutdownEventId,
    }))
    return { ok: true, data: event }
  },

  confirmStaffFallback: (eventId) => {
    const event = get().events.find((e) => e.id === eventId)
    if (!event) return { ok: false, errorCode: 'EVENT_NOT_FOUND', errorMessage: 'Unknown event.' }
    if (event.status !== 'PENDING_STAFF') {
      return { ok: false, errorCode: 'NOT_PENDING_STAFF', errorMessage: 'This report is not waiting for staff confirmation.' }
    }
    const confirmed: EnergyEvent = { ...event, status: 'APPROVED' }
    set((s) => ({
      events: s.events.map((e) => (e.id === eventId ? confirmed : e)),
      ledger: [...s.ledger, ledgerEntry(event.userId, event.pointsAwarded, 'FACULTY_EVENT', `Staff confirmed: ${event.zoneName}`, event.id)],
      zones: s.zones.map((z) => (z.id === event.zoneId ? { ...z, currentKw: z.baselineKw, status: 'GREEN' } : z)),
    }))
    return { ok: true, data: confirmed }
  },

  overrideSoftShutdown: (eventId) => {
    const state = get()
    const event = state.events.find((e) => e.id === eventId)
    if (!event || state.activeSoftShutdownEventId !== eventId) {
      return { ok: false, errorCode: 'NO_ACTIVE_SHUTDOWN', errorMessage: 'There is no pending shutdown for this report.' }
    }
    const overridden: EnergyEvent = { ...event, status: 'OVERRIDDEN' }
    set((s) => ({
      events: s.events.map((e) => (e.id === eventId ? overridden : e)),
      ledger: [...s.ledger, ledgerEntry(event.userId, -event.pointsAwarded, 'OVERRIDE_REVERSAL', `Shutdown cancelled: ${event.zoneName}`, event.id)],
      zones: s.zones.map((z) => (z.id === event.zoneId ? { ...z, status: 'YELLOW' } : z)),
      activeSoftShutdownEventId: null,
    }))
    return { ok: true, data: overridden }
  },

  createVoucher: ({ venueId, mealPriceTry, redemptionType, requestedPoints }) => {
    const state = get()
    const venue = state.venues.find((v) => v.id === venueId)
    if (!venue) return { ok: false, errorCode: 'VENUE_NOT_FOUND', errorMessage: 'Unknown venue.' }
    const { activeUserId: userId, simulatedHour, breakMinutes } = state.controls
    const reserved = state.vouchers
      .filter((v) => v.userId === userId && v.status === 'PENDING')
      .reduce((s, v) => s + v.usedPoints, 0)
    const result = calculateRedemption({
      userId,
      venue,
      mealPriceTry,
      redemptionType,
      requestedPoints,
      userBalance: state.getUserBalance(userId) - reserved,
      monthlyFullMealsUsed: state.getMonthlyFullMealsUsed(userId),
      simulatedHour,
      breakMinutes,
      escrowAvailableTry: escrowAvailableTry(state),
      now: Date.now(),
    })
    if (!result.ok || !result.data) return result

    const usedCodes = new Set(state.vouchers.map((v) => v.code))
    let code = result.data.code
    while (usedCodes.has(code)) code = generateVoucherCode()
    const voucher: RedemptionVoucher = { ...result.data, code }
    set((s) => ({ vouchers: [voucher, ...s.vouchers] }))
    return { ok: true, data: voucher }
  },

  confirmCashierVoucher: (code) => {
    const normalized = code.trim().toUpperCase()
    const voucher = get().vouchers.find((v) => v.code === normalized)
    if (!voucher) return { ok: false, errorCode: 'VOUCHER_NOT_FOUND', errorMessage: `No voucher matches ${normalized || 'that code'}.` }
    if (voucher.status === 'USED') {
      return { ok: false, errorCode: 'VOUCHER_REPLAY', errorMessage: `${voucher.code} was already redeemed. Replay blocked.` }
    }
    if (voucher.status === 'EXPIRED' || Date.now() > voucher.expiresAt) {
      set((s) => ({ vouchers: s.vouchers.map((v) => (v.id === voucher.id ? { ...v, status: 'EXPIRED' } : v)) }))
      return { ok: false, errorCode: 'VOUCHER_EXPIRED', errorMessage: `${voucher.code} has expired.` }
    }
    const used: RedemptionVoucher = { ...voucher, status: 'USED' }
    set((s) => ({
      vouchers: s.vouchers.map((v) => (v.id === voucher.id ? used : v)),
      ledger: [...s.ledger, ledgerEntry(voucher.userId, -voucher.usedPoints, 'REDEMPTION', `${voucher.venueName} voucher ${voucher.code}`, voucher.id)],
      merchantSettlementTry: {
        ...s.merchantSettlementTry,
        [voucher.venueId]: (s.merchantSettlementTry[voucher.venueId] ?? 0) + voucher.discountTry,
      },
    }))
    return { ok: true, data: used }
  },

  approveAndDistributeDorms: () => {
    const state = get()
    if (state.dormReadings.every((r) => r.distributed)) {
      return { ok: false, errorCode: 'ALREADY_DISTRIBUTED', errorMessage: 'This month has already been distributed.' }
    }
    const distributed = runDormMonthlyDistribution(state.dormReadings)
    const homeDorm = distributed.find((r) => r.eligibility === 'UNDER_LIMIT')
    const entries: LedgerEntry[] = homeDorm
      ? state.users.flatMap((u) => [
          ledgerEntry(u.id, homeDorm.perStudentRewardPoints, 'DORM_REWARD', `${homeDorm.dormName} monthly reward`, homeDorm.id),
          ...(homeDorm.perStudentBonusPoints > 0
            ? [ledgerEntry(u.id, homeDorm.perStudentBonusPoints, 'DORM_BONUS', `${homeDorm.dormName} best-dorm bonus`, homeDorm.id)]
            : []),
        ])
      : []
    set((s) => ({ dormReadings: distributed, ledger: [...s.ledger, ...entries] }))
    return { ok: true, data: distributed }
  },

  resetSimulation: () => set(initialState()),
}))
