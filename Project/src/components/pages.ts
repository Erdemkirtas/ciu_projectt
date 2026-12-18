import type { LucideIcon } from 'lucide-react'
import { ChartColumn, Utensils, Wallet, Zap } from 'lucide-react'

export type Page = 'hunt' | 'eat' | 'wallet' | 'impact'

export const PAGES: Record<Page, { label: string; title: string; description: string; icon: LucideIcon }> = {
  hunt: {
    label: 'Energy hunt',
    title: 'Energy hunt',
    description: 'Report rooms that are wasting power. Points arrive once the room is verified.',
    icon: Zap,
  },
  eat: {
    label: 'Meals',
    title: 'Meals',
    description: 'Spend points at campus venues and show the QR voucher at the till.',
    icon: Utensils,
  },
  wallet: {
    label: 'Wallet',
    title: 'Wallet',
    description: 'Your anonymous balance, limits and every point in and out.',
    icon: Wallet,
  },
  impact: {
    label: 'Campus impact',
    title: 'Campus impact',
    description: 'What EcoPulse saves CIU each month, and where the rewards go.',
    icon: ChartColumn,
  },
}
