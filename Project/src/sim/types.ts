// LOCKED CONTRACT — do not modify after Phase 0.
// Shared by feat/frontend, feat/sim-engine and feat/data-ai-docs.

export type DataOrigin = 'SIMULATED' | 'ESTIMATED'

export type ZoneType = 'FACULTY' | 'DORM' | 'SOCIAL'

export type CampusState = 'NORMAL' | 'PEAK_ALERT' | 'EXAM_WEEK' | 'HOLIDAY'

export type ReportMode = 'DETAILED' | 'QUICK' | 'CLEAN_EXIT'

export type RedemptionType = 'DISCOUNT' | 'FULL_MEAL' | 'GREEN_RESCUE'

export type Zone = {
  id: string
  code: string
  name: string
  zoneType: ZoneType
  studentCount: number
  currentKw: number
  baselineKw: number
  hasSmartBms: boolean
  walkMinutes: number
  isPrivateDormRoom?: boolean
  status: 'GREEN' | 'YELLOW' | 'RED'
  lastReportedAt: number | null
  scenarioHint?: string
}

export type Venue = {
  id: string
  name: string
  area: string
  openHour: number
  closeHour: number
  overnight?: boolean
  mealWindows?: Array<[number, number]>
  rescueWindows?: Array<[number, number]>
  avgPriceTry: number
  walkMinutes: number
  zones: ZoneType[]
  isoCertified: boolean
  extPhone?: string
}

export type UserProfile = {
  id: 'user_1' | 'user_2'
  label: string
  anonymousHash: string
  initialPoints: number
  weeklyEarnCap: number
  monthlyFullMealLimit: number
}

export type LedgerEntry = {
  id: string
  userId: 'user_1' | 'user_2'
  deltaPoints: number
  txType:
    | 'SEED'
    | 'FACULTY_EVENT'
    | 'DORM_REWARD'
    | 'DORM_BONUS'
    | 'COSIGN'
    | 'CLEAN_EXIT'
    | 'REDEMPTION'
    | 'OVERRIDE_REVERSAL'
  reason: string
  refId: string
  createdAt: number
}

export type EnergyEvent = {
  id: string
  zoneId: string
  zoneName: string
  userId: 'user_1' | 'user_2'
  mode: ReportMode
  aiVerified: boolean
  confidence: number
  estimatedKwh: number
  savedCo2Kg: number
  universitySavedTry: number
  multiplier: number
  cosigned: boolean
  pointsAwarded: number
  status: 'APPROVED' | 'PENDING_STAFF' | 'OVERRIDDEN'
  createdAt: number
}

export type RedemptionVoucher = {
  id: string
  code: string
  userId: 'user_1' | 'user_2'
  venueId: string
  venueName: string
  redemptionType: RedemptionType
  originalPriceTry: number
  usedPoints: number
  discountTry: number
  finalPriceTry: number
  rescuedFoodKg: number
  status: 'PENDING' | 'USED' | 'EXPIRED'
  expiresAt: number
  createdAt: number
}

export type DormMonthlyReading = {
  id: string
  zoneId: string
  dormName: string
  studentCount: number
  usedKwh: number
  perPersonKwh: number
  limitKwh: number
  submittedBy: string
  approvalStatus: 'PENDING' | 'APPROVED'
  distributed: boolean
  eligibility: 'UNDER_LIMIT' | 'OVER_LIMIT' | 'DISQUALIFIED_BELOW_MIN_KWH'
  perStudentRewardPoints: number
  perStudentBonusPoints: number
}

export type SimControls = {
  activeUserId: 'user_1' | 'user_2'
  zoneMode: 'FACULTY' | 'DORM'
  campusState: CampusState
  simulatedHour: number
  breakMinutes: number
  budgetTry: number
  viewMode: 'STUDENT' | 'ADMIN'
}

export type VisionResult = {
  isWasted: boolean
  confidence: number
  detectedDevices: string[]
  estimatedKwh: number
  reason: string
  dataOrigin: DataOrigin
}

export type AssistantReply = {
  answer: string
  supportingMetrics: Record<string, string | number>
  dataOrigin: DataOrigin
}

export type ImpactMetrics = {
  baselineMonthlyKwh: number
  withSolutionMonthlyKwh: number
  savedMonthlyKwh: number
  savedCo2Kg: number
  universitySavedTry: number
  studentRewardTry: number
  universityNetSurplusTry: number
  escrowPayoutRatio: number
  rescuedFoodKg: number
  rescuedFoodCo2Kg: number
  dataOrigin: DataOrigin
}

export type ActionResult<T = unknown> = {
  ok: boolean
  data?: T
  errorCode?: string
  errorMessage?: string
}

// PROVISIONAL: the Phase 0 spec was cut off after `tariff`.
// Only the fields named by the global rules are here; confirm the full shape before pushing main.
export type SimConfig = {
  dataOrigin: DataOrigin
  tariffTryPerKwh: number
  co2KgPerKwh: number
}
