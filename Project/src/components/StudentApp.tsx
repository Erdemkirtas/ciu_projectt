import { useRef, useState } from 'react'
import { BatteryFull, Signal, Utensils, Wallet, Wifi, Zap } from 'lucide-react'
import { useSimStore } from '../sim/useSimStore'
import { CheckoutPos } from './CheckoutPos'
import { CiuLogo } from './CiuLogo'
import { cx, fmtHour, fmtInt } from './format'
import { HuntSimulator } from './HuntSimulator'
import { WalletLedger } from './WalletLedger'

type Tab = 'hunt' | 'eat' | 'wallet'

const TABS: Array<{ value: Tab; label: string; icon: typeof Zap }> = [
  { value: 'hunt', label: 'Hunt', icon: Zap },
  { value: 'eat', label: 'Eat', icon: Utensils },
  { value: 'wallet', label: 'Wallet', icon: Wallet },
]

/** The student PWA: a phone on desktop, the whole screen on a phone. */
export function StudentApp() {
  const [tab, setTabState] = useState<Tab>('hunt')
  const scrollRef = useRef<HTMLDivElement>(null)
  const setTab = (next: Tab) => {
    setTabState(next)
    scrollRef.current?.scrollTo({ top: 0 })
    if (window.innerWidth < 1024) window.scrollTo({ top: 0 })
  }
  const hour = useSimStore((s) => s.controls.simulatedHour)
  const balance = useSimStore((s) => s.getUserBalance(s.controls.activeUserId))

  return (
    <div className="mx-auto flex w-full flex-col lg:h-[min(860px,calc(100dvh-6.5rem))] lg:w-[400px] lg:overflow-hidden lg:rounded-[46px] lg:border-[10px] lg:border-ink lg:bg-cream lg:shadow-[0_30px_80px_-30px_rgb(46_46_46/0.55)]">
      <div className="bg-ciu text-white">
        <div aria-hidden className="hidden items-center justify-between px-7 pt-3 text-xs font-semibold lg:flex">
          <span className="tabular-nums">{fmtHour(hour)}</span>
          <span className="flex items-center gap-1">
            <Signal className="size-3.5" />
            <Wifi className="size-3.5" />
            <BatteryFull className="size-4" />
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 px-4 pt-3 pb-4 lg:px-5">
          <div className="flex items-center gap-2.5">
            <CiuLogo className="h-8 w-auto text-white" />
            <div className="leading-tight">
              <p className="font-display text-sm font-semibold">EcoPulse</p>
              <p className="text-xs text-white/85">Cyprus International University</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTab('wallet')}
            className="rounded-full bg-ink/25 px-3 py-1.5 text-sm font-semibold text-white ring-1 ring-white/25 transition hover:bg-ink/40"
          >
            <span className="text-neon tabular-nums">{fmtInt(balance)}</span> CIU
          </button>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 pb-24 lg:overflow-y-auto lg:pb-4">
        <div hidden={tab !== 'hunt'}>
          <HuntSimulator />
        </div>
        <div hidden={tab !== 'eat'}>
          <CheckoutPos />
        </div>
        <div hidden={tab !== 'wallet'}>
          <WalletLedger onSpend={() => setTab('eat')} />
        </div>
      </div>

      <nav
        aria-label="App sections"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t border-ink/10 bg-white pb-[env(safe-area-inset-bottom)] lg:static lg:pb-2"
      >
        {TABS.map((t) => {
          const Icon = t.icon
          const active = tab === t.value
          return (
            <button
              key={t.value}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => setTab(t.value)}
              className={cx(
                'flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold transition',
                active ? 'text-ciu-700' : 'text-slate-600 hover:text-ink',
              )}
            >
              <span className={cx('grid h-8 w-14 place-items-center rounded-full transition', active && 'bg-ciu-100')}>
                <Icon aria-hidden className="size-5" />
              </span>
              {t.label}
            </button>
          )
        })}
      </nav>
    </div>
  )
}
