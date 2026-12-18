import { CircleCheck, Fingerprint, ShieldCheck, Utensils } from 'lucide-react'
import { SIM_CONFIG } from '../sim/config'
import type { LedgerEntry } from '../sim/types'
import { useSimStore } from '../sim/useSimStore'
import { cx, fmtClockTime, fmtInt, fmtTry } from './format'
import { Meter, SimBadge } from './ui'

const TX_LABEL: Record<LedgerEntry['txType'], string> = {
  SEED: 'Starting balance',
  FACULTY_EVENT: 'Waste report',
  DORM_REWARD: 'Dorm reward',
  DORM_BONUS: 'Dorm bonus',
  COSIGN: 'Peer co-sign',
  CLEAN_EXIT: 'Clean exit',
  REDEMPTION: 'Meal redemption',
  OVERRIDE_REVERSAL: 'Shutdown reversal',
}

export function WalletLedger({ onSpend }: { onSpend?: () => void }) {
  const userId = useSimStore((s) => s.controls.activeUserId)
  const users = useSimStore((s) => s.users)
  const venues = useSimStore((s) => s.venues)
  const ledger = useSimStore((s) => s.ledger)
  const balance = useSimStore((s) => s.getUserBalance(s.controls.activeUserId))
  const weeklyEarned = useSimStore((s) => s.getWeeklyEarned(s.controls.activeUserId))
  const fullMealsUsed = useSimStore((s) => s.getMonthlyFullMealsUsed(s.controls.activeUserId))

  const user = users.find((u) => u.id === userId)
  const entries = ledger.filter((e) => e.userId === userId).slice().reverse()
  const weeklyCap = user?.weeklyEarnCap ?? SIM_CONFIG.weeklyEarnCap
  const mealLimit = user?.monthlyFullMealLimit ?? SIM_CONFIG.fullMealMonthlyLimit
  const earned = entries.filter((e) => e.deltaPoints > 0 && e.txType !== 'SEED').reduce((s, e) => s + e.deltaPoints, 0)
  const spent = entries.filter((e) => e.deltaPoints < 0).reduce((s, e) => s - e.deltaPoints, 0)

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
      <div className="space-y-4">
        <section aria-labelledby="balance-title" className="brand-surface overflow-hidden rounded-xl shadow-[0_12px_32px_-16px_rgb(139_34_54/0.6)]">
          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 id="balance-title" className="text-sm font-medium text-white/85">
                {user?.label} · balance
              </h2>
              <SimBadge />
            </div>
            <p className="mt-2 text-4xl font-semibold tracking-tight tabular-nums">
              <span className="text-neon">{fmtInt(balance)}</span> <span className="text-lg font-medium text-white/85">CIU</span>
            </p>
            <p className="mt-1 text-sm text-white/85">Worth up to {fmtTry(balance / SIM_CONFIG.fullMealRateCiuPerTry)} as full meals</p>
            <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-black/20 px-3 py-2">
                <dt className="text-xs text-white/80">Earned</dt>
                <dd className="font-semibold tabular-nums">+{fmtInt(earned)}</dd>
              </div>
              <div className="rounded-lg bg-black/20 px-3 py-2">
                <dt className="text-xs text-white/80">Spent</dt>
                <dd className="font-semibold tabular-nums">−{fmtInt(spent)}</dd>
              </div>
            </dl>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/10 px-5 py-3 text-xs text-white/85">
            <span className="flex items-center gap-1.5">
              <Fingerprint aria-hidden className="size-3.5" />
              <span className="font-mono">{user?.anonymousHash ?? 'anon_unknown'}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <ShieldCheck aria-hidden className="size-3.5" /> Zero-PII / Zero-GPS
            </span>
          </div>
        </section>

        <section aria-labelledby="limits-title" className="card space-y-4 p-5">
          <h2 id="limits-title" className="text-sm font-semibold">
            Limits
          </h2>
          <Meter
            label="Weekly earn cap"
            value={weeklyEarned}
            max={weeklyCap}
            tone={weeklyEarned >= weeklyCap ? 'alert' : 'ciu'}
            valueText={`${fmtInt(weeklyEarned)} / ${fmtInt(weeklyCap)} CIU`}
          />
          <Meter
            label="Monthly full meal quota"
            value={fullMealsUsed}
            max={mealLimit}
            tone={fullMealsUsed >= mealLimit ? 'alert' : 'save'}
            valueText={`${fullMealsUsed} / ${mealLimit}`}
          />
        </section>

        <section aria-labelledby="rewards-title" className="card p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 id="rewards-title" className="text-sm font-semibold">
              Free meals within reach
            </h2>
            <SimBadge />
          </div>
          <ul className="mt-3 space-y-2 text-sm">
            {venues.map((v) => {
              const cost = v.avgPriceTry * SIM_CONFIG.fullMealRateCiuPerTry
              const ok = balance >= cost
              return (
                <li key={v.id} className="flex items-center justify-between gap-2">
                  <span className={cx('flex items-center gap-2', ok ? 'text-ink' : 'text-zinc-500')}>
                    {ok ? <CircleCheck aria-hidden className="size-4 text-save" /> : <Utensils aria-hidden className="size-4" />}
                    {v.name}
                  </span>
                  <span className={cx('tabular-nums', ok ? 'font-medium text-save-700' : 'text-zinc-500')}>{fmtInt(cost)} CIU</span>
                </li>
              )
            })}
          </ul>
          {onSpend && (
            <button type="button" className="btn btn-primary mt-4 w-full" onClick={onSpend}>
              <Utensils aria-hidden className="size-4" />
              Spend points on a meal
            </button>
          )}
        </section>
      </div>

      <section aria-labelledby="history-title" className="card overflow-hidden">
        <header className="flex items-center justify-between gap-3 border-b border-zinc-100 px-5 py-3.5">
          <div>
            <h2 id="history-title" className="text-sm font-semibold">
              History
            </h2>
            <p className="font-mono text-xs text-zinc-500">Immutable Ledger SUM(deltaPoints)</p>
          </div>
          <SimBadge />
        </header>
        <div className="max-h-[36rem] overflow-auto" tabIndex={0} aria-label="Ledger transactions">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-zinc-50 text-left text-xs text-zinc-500">
              <tr>
                <th scope="col" className="px-5 py-2.5 font-medium">
                  Time
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Entry
                </th>
                <th scope="col" className="px-5 py-2.5 text-right font-medium">
                  CIU
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {entries.map((e) => (
                <tr key={e.id} className="align-top">
                  <td className="px-5 py-3 text-zinc-500 tabular-nums">{fmtClockTime(e.createdAt)}</td>
                  <td className="px-3 py-3">
                    <span className="block font-medium">{TX_LABEL[e.txType]}</span>
                    <span className="block text-xs text-zinc-500">{e.reason}</span>
                  </td>
                  <td
                    className={cx(
                      'px-5 py-3 text-right font-semibold tabular-nums',
                      e.deltaPoints >= 0 ? 'text-save-700' : 'text-danger-700',
                    )}
                  >
                    {e.deltaPoints >= 0 ? '+' : '−'}
                    {fmtInt(Math.abs(e.deltaPoints))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
