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
  coordinates?: { lng: number; lat: number }
  campusArea?: string
  walkingDirections?: string
  mapsQuery?: string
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

export type SimConfig = {
  dataOrigin: DataOrigin
  tariffTryPerKwh: number
  co2KgPerKwh: number
  discountRateCiuPerTry: number
  fullMealRateCiuPerTry: number
  discountMinCiu: number
  discountStepCiu: number
  discountMaxCiu: number
  discountMaxPercent: number
  fullMealMonthlyLimit: number
  escrowMaxPayoutRatio: number
  foodRescueKgPerMeal: number
  foodCo2KgPerKg: number
  facultyOpenHour: number
  facultyCloseHour: number
  zoneCooldownMinutes: number
  weeklyEarnCap: number
  qrTtlSeconds: number
  quickModeThresholdMinutes: number
  quickModeMultiplier: number
  cleanExitPoints: number
  peerCosignPoints: number
  campusStates: Record<CampusState, number>
  basePoints: { facultySignal: number; facultyEmptyRoom: number; dormBonus: number }
  dormMonthlyPolicy: {
    perPersonLimitKwh: number
    minActiveKwhFloor: number
    dormRewardPool: number
    monthlyBonusPool: number
  }
}

export type SimStoreState = {
  controls: SimControls
  users: UserProfile[]
  zones: Zone[]
  venues: Venue[]
  events: EnergyEvent[]
  ledger: LedgerEntry[]
  vouchers: RedemptionVoucher[]
  dormReadings: DormMonthlyReading[]
  merchantSettlementTry: Record<string, number>
  activeSoftShutdownEventId: string | null
}

export type SimStoreActions = {
  setControls: (partial: Partial<SimControls>) => void
  getUserBalance: (userId: 'user_1' | 'user_2') => number
  getWeeklyEarned: (userId: 'user_1' | 'user_2') => number
  getMonthlyFullMealsUsed: (userId: 'user_1' | 'user_2') => number
  submitReport: (payload: {
    zoneId: string
    mode: ReportMode
    cosigned: boolean
    visionResult?: VisionResult
  }) => ActionResult<EnergyEvent>
  confirmStaffFallback: (eventId: string) => ActionResult<EnergyEvent>
  overrideSoftShutdown: (eventId: string) => ActionResult<EnergyEvent>
  createVoucher: (payload: {
    venueId: string
    mealPriceTry: number
    redemptionType: RedemptionType
    requestedPoints: number
  }) => ActionResult<RedemptionVoucher>
  confirmCashierVoucher: (code: string) => ActionResult<RedemptionVoucher>
  approveAndDistributeDorms: () => ActionResult<DormMonthlyReading[]>
  resetSimulation: () => void
}
