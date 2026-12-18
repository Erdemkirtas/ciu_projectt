import { useState } from 'react'
import { BatteryCharging, BedDouble, CircleCheck, GraduationCap, Info, Trees, Utensils } from 'lucide-react'
import { SIM_CONFIG } from '../sim/config'
import { computeImpactMetrics } from '../sim/engine'
import { useSimStore } from '../sim/useSimStore'
import { CiuLogo } from './CiuLogo'
import { CountUp } from './CountUp'
import { cx, fmtInt, fmtNum, fmtTry } from './format'
import { DORM_RESULT, ZONE_STATUS } from './status'
import { Card, CardHeader, ErrorCard, SimBadge, Status } from './ui'

// Display-only equivalents, modeled for the pitch and shown with a [SIMULATED] badge.
const TREE_KG_CO2_PER_YEAR = 21
const PHONE_CHARGE_KWH = 0.012

export function AdminImpact() {
  const state = useSimStore()
  const metrics = computeImpactMetrics(state)
  const [dormResult, setDormResult] = useState<{ ok: true } | { ok: false; code: string; message: string } | null>(null)

  const savedTry = metrics.universitySavedTry
  const rewardPct = savedTry > 0 ? (metrics.studentRewardTry / savedTry) * 100 : 0
  const capPct = SIM_CONFIG.escrowMaxPayoutRatio * 100
  const policy = SIM_CONFIG.dormMonthlyPolicy
  const mealsSaved = Math.round(metrics.rescuedFoodKg / SIM_CONFIG.foodRescueKgPerMeal)
  const cheapestMeal = Math.min(...state.venues.map((v) => v.avgPriceTry))
  const settlement = state.venues.map((v) => ({ name: v.name, owed: state.merchantSettlementTry[v.id] ?? 0 }))
  const settlementTotal = settlement.reduce((s, v) => s + v.owed, 0)

  const byWaste = [...state.zones].sort((a, b) => b.currentKw - b.baselineKw - (a.currentKw - a.baselineKw))
  const maxKw = Math.max(...state.zones.map((x) => x.currentKw), 1)
  const groups = [
    { title: 'Faculty buildings', icon: GraduationCap, zones: byWaste.filter((z) => z.zoneType !== 'DORM') },
    { title: 'Dormitories', icon: BedDouble, zones: byWaste.filter((z) => z.zoneType === 'DORM') },
  ]

  const equivalents = [
    { icon: Trees, value: Math.round((metrics.savedCo2Kg * 12) / TREE_KG_CO2_PER_YEAR), label: 'trees absorb this much CO2 in a year' },
    { icon: BatteryCharging, value: Math.round(metrics.savedMonthlyKwh / PHONE_CHARGE_KWH), label: 'phone charges of energy' },
    { icon: Utensils, value: Math.floor(savedTry / cheapestMeal), label: 'canteen meals the savings could buy' },
  ]

  const compare = [
    { label: 'Energy', unit: 'kWh', without: metrics.baselineMonthlyKwh, with: metrics.withSolutionMonthlyKwh },
    {
      label: 'Carbon',
      unit: 'kg CO2',
      without: metrics.baselineMonthlyKwh * SIM_CONFIG.co2KgPerKwh,
      with: metrics.withSolutionMonthlyKwh * SIM_CONFIG.co2KgPerKwh,
    },
    {
      label: 'Power bill',
      unit: 'TRY',
      without: metrics.baselineMonthlyKwh * SIM_CONFIG.tariffTryPerKwh,
      with: metrics.withSolutionMonthlyKwh * SIM_CONFIG.tariffTryPerKwh,
    },
  ]

  function distribute() {
    const r = state.approveAndDistributeDorms()
    setDormResult(r.ok ? { ok: true } : { ok: false, code: r.errorCode ?? 'DISTRIBUTION_FAILED', message: r.errorMessage ?? 'Failed.' })
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby="impact-title" className="brand-surface relative isolate overflow-hidden rounded-2xl p-6 sm:p-8">
        <CiuLogo aria-hidden title="" className="pointer-events-none absolute -right-10 -bottom-20 -z-10 h-80 w-auto text-white/[0.07]" />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className="text-xs font-medium tracking-wide text-white/85 uppercase">Campus impact · this month</p>
          <SimBadge />
        </div>
        <h1 id="impact-title" className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          EcoPulse pays for itself
        </h1>
        <p className="mt-2 max-w-xl text-white/85">
          Students switch off wasted power. CIU pays a smaller bill and shares part of the savings back as meal points.
        </p>
        <p className="mt-6 text-sm text-white/80">Saved on CIU's power bill this month</p>
        <p className="text-5xl font-semibold tracking-tight text-neon sm:text-6xl">
          <CountUp value={savedTry} duration={1400} /> <span className="text-2xl font-medium text-white/85">TRY</span>
        </p>
        <ul className="mt-6 grid gap-3 sm:grid-cols-3">
          {equivalents.map((e) => {
            const Icon = e.icon
            return (
              <li key={e.label} className="flex items-center gap-3 rounded-xl bg-black/20 p-3 ring-1 ring-white/10">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-white/10">
                  <Icon aria-hidden className="size-5 text-neon" />
                </span>
                <span>
                  <span className="block text-xl font-semibold tabular-nums">
                    <CountUp value={e.value} duration={1400} />
                  </span>
                  <span className="block text-xs text-white/80">{e.label}</span>
                </span>
              </li>
            )
          })}
        </ul>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card labelledBy="compare-title">
          <CardHeader
            id="compare-title"
            title="Before and after, per month"
            subtitle="The same campus without and with EcoPulse."
            right={<SimBadge />}
          />
          <div className="space-y-5 p-5">
            {compare.map((c) => {
              const max = Math.max(c.without, c.with, 1)
              const drop = c.without > 0 ? ((c.without - c.with) / c.without) * 100 : 0
              return (
                <div key={c.label}>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-sm font-semibold">{c.label}</p>
                    <p className="text-sm font-semibold text-save-700 tabular-nums">−{fmtNum(drop, 1)}%</p>
                  </div>
                  <div className="mt-2 space-y-1.5 text-xs">
                    {[
                      { name: 'Without', value: c.without, bar: 'bg-zinc-400' },
                      { name: 'With EcoPulse', value: c.with, bar: 'bg-ciu' },
                    ].map((row) => (
                      <div key={row.name} className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-center gap-3">
                        <span className="text-zinc-500">{row.name}</span>
                        <span aria-hidden className="h-2 overflow-hidden rounded-full bg-zinc-100">
                          <span className={cx('block h-full rounded-full', row.bar)} style={{ width: `${(row.value / max) * 100}%` }} />
                        </span>
                        <span className="text-right font-medium text-ink tabular-nums">
                          {fmtInt(row.value)} {c.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
            <p className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-4 text-sm">
              <span className="text-zinc-500">Leftover meals saved from the bin</span>
              <span className="font-semibold tabular-nums">{fmtInt(mealsSaved)}</span>
            </p>
          </div>
        </Card>

        <Card labelledBy="split-title">
          <CardHeader id="split-title" title="Where the savings go" subtitle="Escrow Self-Funding" right={<SimBadge />} />
          <div className="p-5">
            <p className="text-sm text-zinc-600">
              Of every 100 TRY saved, students get at most {capPct} TRY back as meal points. The rest stays with CIU, so the
              system never costs the university money.
            </p>
            <div
              className="mt-4 flex h-4 overflow-hidden rounded-full bg-zinc-100"
              role="img"
              aria-label={`Student rewards ${rewardPct.toFixed(1)} percent, CIU keeps ${(100 - rewardPct).toFixed(1)} percent`}
            >
              <div className="h-full bg-ember transition-[width] duration-500" style={{ width: `${rewardPct}%` }} />
              <div className="h-full flex-1 bg-ciu" />
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-zinc-50 p-3">
                <dt className="flex items-center gap-2 text-xs text-zinc-500">
                  <span aria-hidden className="size-2 rounded-full bg-ember" /> Student Rewards (max {capPct}%)
                </dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums">{fmtTry(metrics.studentRewardTry)}</dd>
              </div>
              <div className="rounded-lg bg-zinc-50 p-3">
                <dt className="flex items-center gap-2 text-xs text-zinc-500">
                  <span aria-hidden className="size-2 rounded-full bg-ciu" /> Net Surplus, CIU keeps
                </dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums">{fmtTry(metrics.universityNetSurplusTry)}</dd>
              </div>
            </dl>
            <details className="group mt-4 rounded-lg border border-zinc-200">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-medium">
                Owed to canteens for redeemed meals: {fmtTry(settlementTotal)}
                <span aria-hidden className="text-lg leading-none text-zinc-400 transition group-open:rotate-45">
                  +
                </span>
              </summary>
              <ul className="divide-y divide-zinc-100 border-t border-zinc-100 text-sm">
                {settlement.map((v) => (
                  <li key={v.name} className="flex justify-between px-3 py-2">
                    <span>{v.name}</span>
                    <span className="tabular-nums">{fmtTry(v.owed)}</span>
                  </li>
                ))}
              </ul>
            </details>
          </div>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card labelledBy="heatmap-title">
          <CardHeader
            id="heatmap-title"
            title="Where energy is wasted now"
            subtitle="Campus Block Heatmap, worst first."
            right={<SimBadge />}
          />
          <div className="space-y-5 p-5">
            {groups.map((g) => {
              const Icon = g.icon
              return (
                <div key={g.title}>
                  <h3 className="mb-2 flex items-center gap-1.5 text-xs font-medium tracking-wide text-zinc-500 uppercase">
                    <Icon aria-hidden className="size-3.5" /> {g.title}
                  </h3>
                  <ul className="space-y-3">
                    {g.zones.map((z) => {
                      const st = ZONE_STATUS[z.status]
                      const excess = Math.max(0, z.currentKw - z.baselineKw)
                      return (
                        <li key={z.id}>
                          <div className="flex items-center justify-between gap-2 text-sm">
                            <span className="font-medium">{z.name}</span>
                            <Status tone={st.tone}>{st.label}</Status>
                          </div>
                          <div aria-hidden className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-zinc-100">
                            <div className="h-full bg-zinc-300" style={{ width: `${(Math.min(z.currentKw, z.baselineKw) / maxKw) * 100}%` }} />
                            <div className={cx('h-full', st.bar)} style={{ width: `${(excess / maxKw) * 100}%` }} />
                          </div>
                          <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                            {excess > 0.5 ? `${fmtNum(excess, 1)} kW more than normal` : 'About normal'}
                          </p>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )
            })}
          </div>
        </Card>

        <Card labelledBy="dorm-title">
          <CardHeader id="dorm-title" title="Dorms this month" subtitle="Dormitory Monthly Collective Cycle" right={<SimBadge />} />
          <div className="p-5">
            <p className="text-sm text-zinc-600">
              Dorms that stay under {policy.perPersonLimitKwh} kWh per student share {fmtInt(policy.dormRewardPool)} CIU. Under{' '}
              {policy.minActiveKwhFloor} kWh means the rooms were probably empty, so no reward.
            </p>
            <ul className="mt-4 space-y-4">
              {state.dormReadings.map((r) => {
                const res = DORM_RESULT[r.eligibility]
                const limit = policy.perPersonLimitKwh
                const max = limit * 1.5
                return (
                  <li key={r.id}>
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="font-medium">{r.dormName}</span>
                      <Status tone={res.tone}>{res.label}</Status>
                    </div>
                    <div className="relative mt-2 h-1.5 rounded-full bg-zinc-100" aria-hidden>
                      <div className={cx('h-full rounded-full', res.bar)} style={{ width: `${Math.min(100, (r.perPersonKwh / max) * 100)}%` }} />
                      <div className="absolute -top-1 h-3.5 w-px bg-ink" style={{ left: `${(limit / max) * 100}%` }} />
                    </div>
                    <p className="mt-1 flex justify-between gap-2 text-xs text-zinc-500 tabular-nums">
                      <span>
                        {fmtNum(r.perPersonKwh, 1)} kWh per student · {fmtInt(r.studentCount)} students
                      </span>
                      <span className="font-medium text-ink">
                        {r.distributed ? `${fmtInt(r.perStudentRewardPoints + r.perStudentBonusPoints)} CIU each` : 'Not paid yet'}
                      </span>
                    </p>
                  </li>
                )
              })}
            </ul>
            <button type="button" className="btn btn-primary mt-5 w-full" onClick={distribute}>
              <CircleCheck aria-hidden className="size-4" />
              Dorm Management: Approve & Distribute Monthly Points
            </button>
            {dormResult?.ok === true && (
              <p role="status" className="mt-3 text-sm font-medium text-save-700">
                Approved. Points are in the students' wallets.
              </p>
            )}
            {dormResult?.ok === false && (
              <div className="mt-3">
                <ErrorCard code={dormResult.code} message={dormResult.message} />
              </div>
            )}
          </div>
        </Card>
      </div>

      <Card labelledBy="limits-title">
        <CardHeader id="limits-title" title="Known Limitation & Mitigation" right={<Info aria-hidden className="size-4 text-alert-700" />} />
        <ul className="grid gap-4 p-5 text-sm text-zinc-600 md:grid-cols-2">
          <li>
            <span className="font-semibold text-ink">Older buildings without a smart BMS</span> cannot switch power off remotely.
            Floor staff check the room instead, and the student still gets full points.
          </li>
          <li>
            <span className="font-semibold text-ink">Canteens without a POS</span> check vouchers by typing the code. Students
            lose no points either way.
          </li>
        </ul>
      </Card>
    </div>
  )
}
