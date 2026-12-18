import { CircleCheck, Fingerprint, ShieldCheck, Utensils } from 'lucide-react'
import { SIM_CONFIG } from '../sim/config'
import type { LedgerEntry } from '../sim/types'
import { useSimStore } from '../sim/useSimStore'
import { cx, fmtClockTime, fmtInt, fmtTry } from './format'
import { Meter, Pill, SimBadge } from './ui'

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

  return (
    <div className="space-y-5 p-4">
      <div>
        <h2 id="wallet-title" className="text-xl font-semibold">
          Your points
        </h2>
        <p className="text-sm text-slate-600">{user?.label} · every point comes from a verified report.</p>
      </div>

      <div className="rounded-2xl bg-ciu p-5 text-white">
        <p className="text-sm text-white/85">Balance</p>
        <p className="mt-1 font-display text-[28px] leading-tight font-semibold tabular-nums">
          {fmtInt(balance)} <span className="text-neon">CIU</span>
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-white/85">
          Worth up to {fmtTry(balance / SIM_CONFIG.fullMealRateCiuPerTry)} as full meals
          <SimBadge />
        </p>
        <p className="mt-4 inline-flex rounded-md bg-white/10 px-2 py-1 font-mono text-xs text-white">
          Immutable Ledger SUM(deltaPoints)
        </p>
      </div>

      <div className="rounded-2xl border border-ink/10 bg-white p-4">
        <h3 className="text-sm font-semibold">What you can get right now</h3>
        <ul className="mt-2 space-y-1.5 text-sm">
          {venues.map((v) => {
            const cost = v.avgPriceTry * SIM_CONFIG.fullMealRateCiuPerTry
            const ok = balance >= cost
            return (
              <li key={v.id} className="flex items-center justify-between gap-2">
                <span className={cx('flex items-center gap-2', ok ? 'text-ink' : 'text-slate-600')}>
                  {ok ? <CircleCheck aria-hidden className="size-4 text-save" /> : <Utensils aria-hidden className="size-4" />}
                  Free meal at {v.name}
                </span>
                <span className="tabular-nums text-slate-600">{fmtInt(cost)} CIU</span>
              </li>
            )
          })}
        </ul>
        {onSpend && (
          <button type="button" className="btn btn-secondary mt-3 w-full" onClick={onSpend}>
            Spend points
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Pill tone="neutral" icon={<Fingerprint aria-hidden className="size-3.5" />}>
          <span className="font-mono">{user?.anonymousHash ?? 'anon_unknown'}</span>
        </Pill>
        <Pill tone="save" icon={<ShieldCheck aria-hidden className="size-3.5" />}>
          Zero-PII / Zero-GPS
        </Pill>
      </div>

      <div className="space-y-4 rounded-2xl border border-ink/10 bg-white p-4">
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
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-700">History</h3>
          <SimBadge />
        </div>
        <div className="max-h-80 overflow-auto rounded-2xl border border-ink/10 bg-white" tabIndex={0} aria-label="Ledger transactions">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-50 text-left text-xs text-slate-600">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  Time
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Entry
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  CIU
                </th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} className="border-t border-ink/5 align-top">
                  <td className="px-3 py-2 text-slate-600 tabular-nums">{fmtClockTime(e.createdAt)}</td>
                  <td className="px-3 py-2">
                    <span className="block font-medium">{TX_LABEL[e.txType]}</span>
                    <span className="block text-xs text-slate-600">{e.reason}</span>
                  </td>
                  <td
                    className={cx(
                      'px-3 py-2 text-right font-semibold tabular-nums',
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
      </div>
    </div>
  )
}
