import { RotateCcw } from 'lucide-react'
import { useSimStore } from '../sim/useSimStore'
import { CiuLogo } from './CiuLogo'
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

  return (
    <div className={cx('rounded-lg p-3', onBrand ? 'bg-white/10 ring-1 ring-white/15' : 'border border-zinc-200 bg-white')}>
      <div className="flex items-baseline justify-between gap-2">
        <span className={cx('text-xs', onBrand ? 'text-white/80' : 'text-zinc-500')}>Balance</span>
        <span className={cx('font-mono text-[11px]', onBrand ? 'text-white/80' : 'text-zinc-500')}>{user?.anonymousHash}</span>
      </div>
      <p className="mt-0.5 text-xl font-semibold tracking-tight tabular-nums">
        <span className={onBrand ? 'text-neon' : undefined}>{fmtInt(balanceOf(controls.activeUserId))}</span>{' '}
        <span className={cx('text-sm font-medium', onBrand ? 'text-white/80' : 'text-zinc-500')}>CIU</span>
      </p>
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

export function Sidebar({ page, onNavigate, onReset }: { page: Page; onNavigate: (p: Page) => void; onReset: () => void }) {
  return (
    <aside className="brand-surface-v fixed inset-y-0 left-0 z-30 hidden w-64 flex-col lg:flex">
      <div className="flex h-[4.5rem] shrink-0 items-center px-5">
        <Brand />
      </div>
      <div aria-hidden className="brand-line mx-5" />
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
          <span className="text-neon">{fmtInt(balance)}</span> CIU
        </p>
      </div>
      <div aria-hidden className="brand-line" />
    </header>
  )
}

export function MobileTabBar({ page, onNavigate }: { page: Page; onNavigate: (p: Page) => void }) {
  const order: Page[] = ['hunt', 'eat', 'wallet', 'impact']
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-zinc-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {order.map((p) => {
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
            {p === 'impact' ? 'Impact' : PAGES[p].label.replace('Energy hunt', 'Hunt')}
          </button>
        )
      })}
    </nav>
  )
}
