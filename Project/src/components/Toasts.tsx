import { useEffect, useRef, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, X } from 'lucide-react'
import type { LedgerEntry } from '../sim/types'
import { useSimStore } from '../sim/useSimStore'
import { cx, fmtInt } from './format'
import { TX_LABEL } from './status'

type Toast = { id: string; delta: number; title: string; reason: string }

/** Announces every point that lands in or leaves the active student's wallet. */
export function LedgerToasts() {
  const [toasts, setToasts] = useState<Toast[]>([])
  const timers = useRef<number[]>([])

  useEffect(() => {
    const seen = new Set(useSimStore.getState().ledger.map((e) => e.id))
    const unsubscribe = useSimStore.subscribe((state) => {
      const fresh: LedgerEntry[] = state.ledger.filter((e) => !seen.has(e.id))
      if (fresh.length === 0) return
      fresh.forEach((e) => seen.add(e.id))
      const mine = fresh.filter((e) => e.userId === state.controls.activeUserId && e.txType !== 'SEED')
      if (mine.length === 0) return
      const next = mine.map((e) => ({ id: e.id, delta: e.deltaPoints, title: TX_LABEL[e.txType], reason: e.reason }))
      setToasts((t) => [...t, ...next].slice(-3))
      next.forEach((n) => {
        timers.current.push(window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== n.id)), 4500))
      })
    })
    const pending = timers.current
    return () => {
      unsubscribe()
      pending.forEach((t) => window.clearTimeout(t))
    }
  }, [])

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 top-16 z-50 flex flex-col items-end gap-2 sm:inset-x-auto sm:right-6 lg:top-24"
    >
      {toasts.map((t) => {
        const up = t.delta >= 0
        const Icon = up ? ArrowUpRight : ArrowDownRight
        return (
          <div
            key={t.id}
            className="toast-in pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3 pr-2 shadow-[0_12px_32px_-12px_rgb(24_24_27/0.35)]"
          >
            <span
              className={cx(
                'grid size-9 shrink-0 place-items-center rounded-lg',
                up ? 'bg-save-50 text-save-700' : 'bg-ciu-50 text-ciu',
              )}
            >
              <Icon aria-hidden className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{t.title}</span>
              <span className="block truncate text-xs text-zinc-500">{t.reason}</span>
            </span>
            <span className={cx('text-base font-semibold tabular-nums', up ? 'text-save-700' : 'text-ciu')}>
              {up ? '+' : '−'}
              {fmtInt(Math.abs(t.delta))}
            </span>
            <button
              type="button"
              aria-label="Dismiss"
              className="grid size-8 place-items-center rounded-md text-zinc-500 hover:bg-zinc-100"
              onClick={() => setToasts((all) => all.filter((x) => x.id !== t.id))}
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
