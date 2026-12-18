import type { DormMonthlyReading, Zone } from '../sim/types'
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
