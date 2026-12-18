import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BatteryCharging, BedDouble, CircleCheck, GraduationCap, Info, Trees, Utensils } from 'lucide-react'
import { SIM_CONFIG } from '../sim/config'
import { computeImpactMetrics } from '../sim/engine'
import { useSimStore } from '../sim/useSimStore'
import { CiuLogo } from './CiuLogo'
import { CountUp } from './CountUp'
import { cx, fmtInt, fmtNum, fmtTry } from './format'
import { DORM_RESULT, ZONE_STATUS } from './status'
import { Card, CardHeader, ErrorCard, SimBadge, Stat, Status } from './ui'

// Display-only equivalents, modeled for the pitch and shown with a [SIMULATED] badge.
const TREE_KG_CO2_PER_YEAR = 21
const PHONE_CHARGE_KWH = 0.012

const WITHOUT = '#a1a1aa'
const WITH = '#ae1e2f'

export function AdminImpact() {
  const state = useSimStore()
  const metrics = computeImpactMetrics(state)
  const [dormResult, setDormResult] = useState<{ ok: true } | { ok: false; code: string; message: string } | null>(null)

  const savedTry = metrics.universitySavedTry
  const rewardPct = savedTry > 0 ? (metrics.studentRewardTry / savedTry) * 100 : 0
  const settlementTotal = Object.values(state.merchantSettlementTry).reduce((s, v) => s + v, 0)
  const policy = SIM_CONFIG.dormMonthlyPolicy
  const mealsSaved = Math.round(metrics.rescuedFoodKg / SIM_CONFIG.foodRescueKgPerMeal)
  const byWaste = [...state.zones].sort((a, b) => b.currentKw - b.baselineKw - (a.currentKw - a.baselineKw))
  const maxKw = Math.max(...state.zones.map((x) => x.currentKw), 1)
  const groups = [
    { title: 'Faculty buildings', icon: GraduationCap, zones: byWaste.filter((z) => z.zoneType !== 'DORM') },
    { title: 'Dormitories', icon: BedDouble, zones: byWaste.filter((z) => z.zoneType === 'DORM') },
  ]

  const charts = [
    {
      title: 'Energy (kWh / month)',
      data: [
        { name: 'Without', value: metrics.baselineMonthlyKwh },
        { name: 'With EcoPulse', value: metrics.withSolutionMonthlyKwh },
      ],
    },
    {
      title: 'Carbon (kg CO2 / month)',
      data: [
        { name: 'Without', value: Math.round(metrics.baselineMonthlyKwh * SIM_CONFIG.co2KgPerKwh) },
        { name: 'With EcoPulse', value: Math.round(metrics.withSolutionMonthlyKwh * SIM_CONFIG.co2KgPerKwh) },
      ],
    },
    {
      title: 'Power bill (TRY / month)',
      data: [
        { name: 'Without', value: Math.round(metrics.baselineMonthlyKwh * SIM_CONFIG.tariffTryPerKwh) },
        { name: 'With EcoPulse', value: Math.round(metrics.withSolutionMonthlyKwh * SIM_CONFIG.tariffTryPerKwh) },
      ],
    },
  ]

  const cheapestMeal = Math.min(...state.venues.map((v) => v.avgPriceTry))
  const equivalents = [
    { icon: Trees, value: Math.round((metrics.savedCo2Kg * 12) / TREE_KG_CO2_PER_YEAR), label: 'trees absorb this much CO2 in a year' },
    { icon: BatteryCharging, value: Math.round(metrics.savedMonthlyKwh / PHONE_CHARGE_KWH), label: 'phone charges of energy, every month' },
    { icon: Utensils, value: Math.floor(savedTry / cheapestMeal), label: 'canteen meals the savings could buy' },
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
        <h1 id="impact-title" className="mt-2 max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">
          EcoPulse pays for itself
        </h1>
        <p className="mt-2 max-w-xl text-white/85">
          Students find the waste, the university keeps the savings. Rewards never take more than half.
        </p>
        <p className="mt-6 text-sm text-white/80">Saved on CIU's power bill</p>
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

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Energy saved / month" value={<><CountUp value={metrics.savedMonthlyKwh} /> kWh</>} />
        <Stat label="CO2 avoided / month" value={<><CountUp value={metrics.savedCo2Kg} /> kg</>} />
        <Stat label="Student rewards paid" value={fmtTry(metrics.studentRewardTry)} hint={`${rewardPct.toFixed(1)}% of savings, cap ${SIM_CONFIG.escrowMaxPayoutRatio * 100}%`} />
        <Stat label="Meals saved from the bin" value={<CountUp value={mealsSaved} />} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card labelledBy="heatmap-title">
          <CardHeader
            id="heatmap-title"
            title="Campus Block Heatmap"
            subtitle="Where energy is being wasted right now, worst first."
            right={<SimBadge />}
          />
          <div className="space-y-5 p-5">
            {groups.map((g) => {
              const Icon = g.icon
              const excessTotal = g.zones.reduce((sum, z) => sum + Math.max(0, z.currentKw - z.baselineKw), 0)
              return (
                <div key={g.title}>
                  <h3 className="mb-2 flex items-center justify-between gap-2 text-xs font-medium tracking-wide text-zinc-500 uppercase">
                    <span className="flex items-center gap-1.5">
                      <Icon aria-hidden className="size-3.5" /> {g.title}
                    </span>
                    <span className="tabular-nums normal-case">{fmtNum(excessTotal, 1)} kW over normal</span>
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
                            {excess > 0.5 ? `${fmtNum(excess, 1)} kW over normal` : 'About normal'} · using {fmtNum(z.currentKw, 1)} kW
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

        <Card labelledBy="escrow-title">
          <CardHeader
            id="escrow-title"
            title="Escrow Self-Funding"
            subtitle="Rewards are paid out of the money saved, never more than half of it."
            right={<SimBadge />}
          />
          <div className="p-5">
          <p className="text-sm text-zinc-500">CIU saved on its power bill this month</p>
          <p className="text-2xl font-semibold tabular-nums">{fmtTry(savedTry)}</p>
          <div
            className="mt-3 flex h-5 overflow-hidden rounded-full bg-zinc-100"
            role="img"
            aria-label={`Student rewards ${rewardPct.toFixed(1)} percent, net surplus ${(100 - rewardPct).toFixed(1)} percent`}
          >
            <div className="h-full bg-ciu transition-[width] duration-500" style={{ width: `${rewardPct}%` }} />
            <div className="h-full flex-1 bg-save" />
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="flex items-center gap-2 text-zinc-500">
                <span aria-hidden className="size-2.5 rounded-full bg-ciu" />
                Student Rewards ≤ {SIM_CONFIG.escrowMaxPayoutRatio * 100}%
              </dt>
              <dd className="font-semibold tabular-nums">
                {fmtTry(metrics.studentRewardTry)} · {rewardPct.toFixed(1)}%
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-2 text-zinc-500">
                <span aria-hidden className="size-2.5 rounded-full bg-save" />
                Net Surplus ≥ {(1 - SIM_CONFIG.escrowMaxPayoutRatio) * 100}%
              </dt>
              <dd className="font-semibold tabular-nums">
                {fmtTry(metrics.universityNetSurplusTry)} · {(100 - rewardPct).toFixed(1)}%
              </dd>
            </div>
          </dl>

          <h3 className="mt-5 mb-2 text-sm font-semibold text-zinc-600">Merchant Settlement Ledger</h3>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-zinc-500">
              <tr>
                <th scope="col" className="py-1.5 font-medium">
                  Venue
                </th>
                <th scope="col" className="py-1.5 text-right font-medium">
                  Owed by CIU
                </th>
              </tr>
            </thead>
            <tbody>
              {state.venues.map((v) => (
                <tr key={v.id} className="border-t border-zinc-100">
                  <td className="py-1.5">{v.name}</td>
                  <td className="py-1.5 text-right tabular-nums">{fmtTry(state.merchantSettlementTry[v.id] ?? 0)}</td>
                </tr>
              ))}
              <tr className="border-t border-zinc-200 font-semibold">
                <td className="py-1.5">Total</td>
                <td className="py-1.5 text-right tabular-nums">{fmtTry(settlementTotal)}</td>
              </tr>
            </tbody>
          </table>
          </div>
        </Card>
      </div>

      <Card labelledBy="dorm-title">
        <CardHeader
          id="dorm-title"
          title="Dormitory Monthly Collective Cycle"
          subtitle={`Each month, dorms that stay under ${policy.perPersonLimitKwh} kWh per student share a points pool. Under ${policy.minActiveKwhFloor} kWh per student means rooms were likely empty, so no reward.`}
          right={<SimBadge />}
        />
        <div className="overflow-x-auto px-5 pt-2" tabIndex={0} aria-label="Dorm monthly readings">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="text-left text-xs text-zinc-500">
              <tr>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Dorm
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  Students
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  Used kWh
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  kWh / person
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  Limit
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Result
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Points / student
                </th>
              </tr>
            </thead>
            <tbody>
              {state.dormReadings.map((r) => {
                const e = DORM_RESULT[r.eligibility]
                const anomaly = r.eligibility === 'DISQUALIFIED_BELOW_MIN_KWH'
                return (
                  <tr key={r.id} className={cx('border-t border-zinc-100', anomaly && 'bg-danger-50')}>
                    <td className="py-2 pr-3 font-medium">{r.dormName}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{fmtInt(r.studentCount)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{fmtInt(r.usedKwh)}</td>
                    <td className={cx('py-2 pr-3 text-right font-semibold tabular-nums', anomaly && 'text-danger-700')}>
                      {fmtNum(r.perPersonKwh, 1)}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">{fmtInt(r.limitKwh)}</td>
                    <td className="py-2 pr-3">
                      <Status tone={e.tone}>{e.label}</Status>
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {r.distributed ? `${fmtInt(r.perStudentRewardPoints + r.perStudentBonusPoints)} CIU` : 'Pending'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center gap-3 p-5">
          <button type="button" className="btn btn-primary" onClick={distribute}>
            <CircleCheck aria-hidden className="size-4" />
            Dorm Management: Approve & Distribute Monthly Points
          </button>
          {dormResult?.ok === true && (
            <p role="status" className="text-sm font-medium text-save-700">
              Approved. Points are in the students' ledgers.
            </p>
          )}
        </div>
        {dormResult?.ok === false && (
          <div className="px-5 pb-5">
            <ErrorCard code={dormResult.code} message={dormResult.message} />
          </div>
        )}
      </Card>

      <Card labelledBy="charts-title">
        <CardHeader
          id="charts-title"
          title="Without vs With CIU EcoPulse"
          subtitle="Monthly campus baseline against the modeled result."
          right={<SimBadge />}
        />
        <div className="flex flex-wrap gap-4 px-5 pt-4 pb-3 text-sm text-zinc-600">
          <span className="flex items-center gap-2">
            <span aria-hidden className="size-3 rounded-sm" style={{ background: WITHOUT }} /> Without Solution (Baseline)
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden className="size-3 rounded-sm" style={{ background: WITH }} /> With CIU EcoPulse
          </span>
        </div>
        <div className="grid gap-6 px-5 pb-5 md:grid-cols-3">
          {charts.map((c) => (
            <figure key={c.title} className="min-w-0">
              <figcaption className="mb-2 flex items-center justify-between gap-2 text-sm font-semibold">
                {c.title} <SimBadge />
              </figcaption>
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={c.data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke="#f4f4f5" />
                      <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#71717a' }} tickLine={false} axisLine={false} />
                      <YAxis
                        width={52}
                        tick={{ fontSize: 12, fill: '#71717a' }}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v: number) => fmtInt(v)}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgb(174 30 47 / 0.06)' }}
                        formatter={(v) => [fmtNum(Number(v)), c.title]}
                        contentStyle={{ borderRadius: 10, borderColor: '#e4e4e7', fontSize: 13 }}
                      />
                      <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={56}>
                        {c.data.map((d) => (
                          <Cell key={d.name} fill={d.name === 'Without' ? WITHOUT : WITH} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
            </figure>
          ))}
        </div>
      </Card>

      <Card labelledBy="limits-title">
        <CardHeader id="limits-title" title="Known Limitation & Mitigation" right={<Info aria-hidden className="size-4 text-alert-700" />} />
        <div className="grid gap-4 p-5 text-sm text-zinc-600 md:grid-cols-2">
          <p>
            <strong className="font-semibold text-ink">Older buildings without a smart BMS</strong> cannot cut power
            remotely. Reports there go to floor staff, who check the room and confirm it.
          </p>
          <p>
            <strong className="font-semibold text-ink">Pilot venues without an integrated POS</strong> verify vouchers
            with the manual web cashier code. Students lose zero points on either fallback path.
          </p>
        </div>
      </Card>
    </div>
  )
}
