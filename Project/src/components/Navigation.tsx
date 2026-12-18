import { QrCode, RotateCcw } from 'lucide-react'
import { useSimStore } from '../sim/useSimStore'
import { CiuLogo } from './CiuLogo'
import { CountUp } from './CountUp'
import { mealGoal } from './status'
import { cx, fmtInt } from './format'
import { PAGES } from './pages'
import type { Page } from './pages'

const GROUPS: Array<{ title: string; pages: Page[] }> = [
  { title: 'Student app', pages: ['hunt', 'eat', 'wallet'] },
  { title: 'University', pages: ['impact'] },
]

function Brand() {
  return (
    <div className="flex items-center gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white shadow-[0_4px_14px_-4px_rgb(0_0_0/0.45)]">
        <CiuLogo variant="color" className="h-7 w-auto" />
      </span>
      <div className="leading-tight">
        <p className="font-display text-[13px] tracking-tight">
          Eco<span className="text-neon">Pulse</span>
        </p>
        <p className="mt-0.5 text-[11px] text-white/80">Cyprus International University</p>
      </div>
    </div>
  )
}

export function UserSwitcher({ onBrand = false }: { onBrand?: boolean }) {
  const controls = useSimStore((s) => s.controls)
  const users = useSimStore((s) => s.users)
  const ledger = useSimStore((s) => s.ledger)
  const setControls = useSimStore((s) => s.setControls)
  const balanceOf = (id: 'user_1' | 'user_2') =>
    ledger.filter((e) => e.userId === id).reduce((sum, e) => sum + e.deltaPoints, 0)
  const user = users.find((u) => u.id === controls.activeUserId)
  const venues = useSimStore((s) => s.venues)
  const balance = balanceOf(controls.activeUserId)
  const goal = mealGoal(balance, venues)

  return (
    <div className={cx('rounded-lg p-3', onBrand ? 'bg-white/10 ring-1 ring-white/15' : 'border border-zinc-200 bg-white')}>
      <div className="flex items-baseline justify-between gap-2">
        <span className={cx('text-xs', onBrand ? 'text-white/80' : 'text-zinc-500')}>Balance</span>
        <span className={cx('font-mono text-[11px]', onBrand ? 'text-white/80' : 'text-zinc-500')}>{user?.anonymousHash}</span>
      </div>
      <p className="mt-0.5 text-xl font-semibold tracking-tight tabular-nums">
        <span className={onBrand ? 'text-neon' : undefined}>
          <CountUp value={balance} />
        </span>{' '}
        <span className={cx('text-sm font-medium', onBrand ? 'text-white/80' : 'text-zinc-500')}>CIU</span>
      </p>
      {onBrand && goal.venue && (
        <div className="mt-2">
          <div className="h-1 overflow-hidden rounded-full bg-white/15" aria-hidden>
            <div className="h-full rounded-full bg-gradient-to-r from-ember to-neon transition-[width] duration-700" style={{ width: `${goal.pct}%` }} />
          </div>
          <p className="mt-1 text-[11px] text-white/80">
            {goal.left > 0 ? `${fmtInt(goal.left)} CIU to a full meal` : 'A full meal is ready to claim'}
          </p>
        </div>
      )}
      <label className="mt-2 block">
        <span className="sr-only">Demo student</span>
        <select
          className="field w-full"
          value={controls.activeUserId}
          onChange={(e) => setControls({ activeUserId: e.target.value === 'user_2' ? 'user_2' : 'user_1' })}
        >
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.label} · {fmtInt(balanceOf(u.id))} CIU
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

function usePendingQr(): boolean {
  return useSimStore((s) => s.vouchers.some((v) => v.userId === s.controls.activeUserId && v.status === 'PENDING'))
}

export function Sidebar({
  page,
  onNavigate,
  onReset,
  onOpenQr,
}: {
  page: Page
  onNavigate: (p: Page) => void
  onReset: () => void
  onOpenQr: () => void
}) {
  const pending = usePendingQr()
  return (
    <aside className="brand-surface-v fixed inset-y-0 left-0 z-30 hidden w-64 flex-col lg:flex">
      <div className="flex h-[4.5rem] shrink-0 items-center px-5">
        <Brand />
      </div>
      <div aria-hidden className="brand-line mx-5" />
      <div className="px-4 pt-4">
        <button
          type="button"
          onClick={onOpenQr}
          className="btn relative w-full bg-white text-ciu-700 shadow-[0_6px_18px_-8px_rgb(0_0_0/0.6)] hover:bg-ciu-50"
        >
          <QrCode aria-hidden className="size-4" />
          {pending ? 'Show my QR voucher' : 'Pay with QR'}
          {pending && <span aria-hidden className="absolute top-2 right-2 size-2 rounded-full bg-ember" />}
        </button>
      </div>
      <nav aria-label="Main" className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {GROUPS.map((g) => (
          <div key={g.title}>
            <p className="px-3 pb-1.5 text-xs font-medium tracking-wide text-white/75 uppercase">{g.title}</p>
            <ul className="space-y-0.5">
              {g.pages.map((p) => {
                const Icon = PAGES[p].icon
                const active = p === page
                return (
                  <li key={p}>
                    <button
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => onNavigate(p)}
                      className={cx(
                        'relative flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium transition',
                        active ? 'bg-white/15 text-white' : 'text-white/80 hover:bg-white/10 hover:text-white',
                      )}
                    >
                      {active && <span aria-hidden className="absolute inset-y-2 left-0 w-1 rounded-full bg-ember" />}
                      <Icon aria-hidden className={cx('size-4', active && 'text-neon')} />
                      {PAGES[p].label}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="space-y-2 border-t border-white/10 p-4">
        <p className="text-xs font-medium tracking-wide text-white/75 uppercase">Demo student</p>
        <UserSwitcher onBrand />
        <button
          type="button"
          className="btn w-full bg-white/10 text-white ring-1 ring-white/15 hover:bg-white/20"
          onClick={onReset}
        >
          <RotateCcw aria-hidden className="size-4" />
          Reset demo
        </button>
      </div>
    </aside>
  )
}

export function MobileHeader() {
  const balance = useSimStore((s) => s.getUserBalance(s.controls.activeUserId))
  return (
    <header className="brand-surface sticky top-0 z-30 lg:hidden">
      <div className="flex h-14 items-center justify-between px-4">
        <Brand />
        <p className="rounded-full bg-black/25 px-3 py-1 text-sm font-semibold tabular-nums ring-1 ring-white/15">
          <span className="text-neon">
            <CountUp value={balance} />
          </span>{' '}
          CIU
        </p>
      </div>
      <div aria-hidden className="brand-line" />
    </header>
  )
}

export function MobileTabBar({ page, onNavigate, onOpenQr }: { page: Page; onNavigate: (p: Page) => void; onOpenQr: () => void }) {
  const pending = usePendingQr()
  const item = (p: Page, label: string) => {
    const Icon = PAGES[p].icon
    const active = p === page
    return (
      <button
        key={p}
        type="button"
        aria-current={active ? 'page' : undefined}
        onClick={() => onNavigate(p)}
        className={cx(
          'flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium',
          active ? 'text-ciu-700' : 'text-zinc-500',
        )}
      >
        <Icon aria-hidden className="size-5" />
        {label}
      </button>
    )
  }
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-zinc-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {item('hunt', 'Hunt')}
      {item('eat', 'Meals')}
      <div className="flex justify-center">
        <button
          type="button"
          onClick={onOpenQr}
          aria-label={pending ? 'Show my QR voucher' : 'Pay with QR'}
          className="brand-surface relative -mt-5 grid size-14 place-items-center rounded-full shadow-[0_8px_20px_-6px_rgb(139_34_54/0.7)] ring-4 ring-white transition active:scale-95"
        >
          <QrCode aria-hidden className="size-6" />
          {pending && <span aria-hidden className="absolute top-1 right-1 size-3 rounded-full bg-ember ring-2 ring-white" />}
        </button>
      </div>
      {item('wallet', 'Wallet')}
      {item('impact', 'Impact')}
    </nav>
  )
}
