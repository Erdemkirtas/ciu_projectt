import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Building2, ChartColumn, CircleCheck, Gauge, Info, Landmark, Leaf, Store, Zap } from 'lucide-react'
import { SIM_CONFIG } from '../sim/config'
import { computeImpactMetrics } from '../sim/engine'
import type { DormMonthlyReading, Zone } from '../sim/types'
import { useSimStore } from '../sim/useSimStore'
import { cx, fmtInt, fmtNum, fmtTry } from './format'
import { Card, CardHeader, ErrorCard, Pill, SimBadge } from './ui'
import type { Tone } from './ui'

const ZONE_TILE: Record<Zone['status'], string> = {
  RED: 'border-danger/40 bg-danger-50 text-danger-700',
  YELLOW: 'border-alert/40 bg-alert-50 text-alert-700',
  GREEN: 'border-save/40 bg-save-50 text-save-700',
}

const ELIGIBILITY: Record<DormMonthlyReading['eligibility'], { tone: Tone; label: string }> = {
  UNDER_LIMIT: { tone: 'save', label: 'Under limit' },
  OVER_LIMIT: { tone: 'alert', label: 'Over limit' },
  DISQUALIFIED_BELOW_MIN_KWH: { tone: 'danger', label: 'Empty-room anomaly' },
}

const WITHOUT = '#64748b'
const WITH = '#059669'

export function AdminImpact() {
  const state = useSimStore()
  const metrics = computeImpactMetrics(state)
  const [dormResult, setDormResult] = useState<{ ok: true } | { ok: false; code: string; message: string } | null>(null)

  const savedTry = metrics.universitySavedTry
  const rewardPct = savedTry > 0 ? (metrics.studentRewardTry / savedTry) * 100 : 0
  const settlementTotal = Object.values(state.merchantSettlementTry).reduce((s, v) => s + v, 0)
  const policy = SIM_CONFIG.dormMonthlyPolicy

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
      title: 'Food waste (kg)',
      data: [
        { name: 'Without', value: metrics.rescuedFoodKg },
        { name: 'With EcoPulse', value: 0 },
      ],
      empty: metrics.rescuedFoodKg === 0 ? 'Redeem a Green Rescue Meal to see surplus food saved.' : null,
    },
  ]

  function distribute() {
    const r = state.approveAndDistributeDorms()
    setDormResult(r.ok ? { ok: true } : { ok: false, code: r.errorCode ?? 'DISTRIBUTION_FAILED', message: r.errorMessage ?? 'Failed.' })
  }

  const kpis = [
    { icon: <Zap aria-hidden className="size-4" />, label: 'Energy saved / month', value: `${fmtInt(metrics.savedMonthlyKwh)} kWh` },
    { icon: <Leaf aria-hidden className="size-4" />, label: 'CO2 avoided / month', value: `${fmtInt(metrics.savedCo2Kg)} kg` },
    { icon: <Landmark aria-hidden className="size-4" />, label: 'CIU saves / month', value: fmtTry(savedTry) },
    { icon: <Store aria-hidden className="size-4" />, label: 'Food rescued', value: `${fmtNum(metrics.rescuedFoodKg)} kg` },
  ]

  return (
    <div className="space-y-6">
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k) => (
          <li key={k.label} className="rounded-2xl border border-ink/10 bg-white p-4">
            <p className="flex items-center gap-2 text-sm text-slate-600">
              <span className="text-ciu">{k.icon}</span>
              {k.label}
            </p>
            <p className="mt-2 text-xl font-semibold tabular-nums sm:text-2xl">{k.value}</p>
            <SimBadge className="mt-2" />
          </li>
        ))}
      </ul>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card labelledBy="heatmap-title">
          <CardHeader
            id="heatmap-title"
            icon={<Building2 aria-hidden className="size-5" />}
            title="Campus Block Heatmap"
            subtitle="Live load against each block's baseline."
            right={<SimBadge />}
          />
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {state.zones.map((z) => (
              <li key={z.id} className={cx('rounded-xl border p-3', ZONE_TILE[z.status])}>
                <p className="font-mono text-xs">{z.code}</p>
                <p className="mt-1 text-sm leading-snug font-semibold">{z.name}</p>
                <p className="mt-1 text-xs tabular-nums">
                  {fmtNum(z.currentKw, 1)} / {fmtNum(z.baselineKw, 1)} kW · {z.status}
                </p>
              </li>
            ))}
          </ul>
        </Card>

        <Card labelledBy="escrow-title">
          <CardHeader
            id="escrow-title"
            icon={<Gauge aria-hidden className="size-5" />}
            title="Escrow Self-Funding"
            subtitle="Student rewards are paid from savings, never more than half."
            right={<SimBadge />}
          />
          <p className="text-sm text-slate-600">University savings this month</p>
          <p className="text-2xl font-semibold tabular-nums">{fmtTry(savedTry)}</p>
          <div
            className="mt-3 flex h-5 overflow-hidden rounded-full bg-slate-200"
            role="img"
            aria-label={`Student rewards ${rewardPct.toFixed(1)} percent, net surplus ${(100 - rewardPct).toFixed(1)} percent`}
          >
            <div className="h-full bg-ciu transition-[width] duration-500" style={{ width: `${rewardPct}%` }} />
            <div className="h-full flex-1 bg-save" />
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="flex items-center gap-2 text-slate-600">
                <span aria-hidden className="size-2.5 rounded-full bg-ciu" />
                Student Rewards ≤ {SIM_CONFIG.escrowMaxPayoutRatio * 100}%
              </dt>
              <dd className="font-semibold tabular-nums">
                {fmtTry(metrics.studentRewardTry)} · {rewardPct.toFixed(1)}%
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-2 text-slate-600">
                <span aria-hidden className="size-2.5 rounded-full bg-save" />
                Net Surplus ≥ {(1 - SIM_CONFIG.escrowMaxPayoutRatio) * 100}%
              </dt>
              <dd className="font-semibold tabular-nums">
                {fmtTry(metrics.universityNetSurplusTry)} · {(100 - rewardPct).toFixed(1)}%
              </dd>
            </div>
          </dl>

          <h3 className="mt-5 mb-2 text-sm font-semibold text-slate-700">Merchant Settlement Ledger</h3>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-600">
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
                <tr key={v.id} className="border-t border-ink/5">
                  <td className="py-1.5">{v.name}</td>
                  <td className="py-1.5 text-right tabular-nums">{fmtTry(state.merchantSettlementTry[v.id] ?? 0)}</td>
                </tr>
              ))}
              <tr className="border-t border-ink/15 font-semibold">
                <td className="py-1.5">Total</td>
                <td className="py-1.5 text-right tabular-nums">{fmtTry(settlementTotal)}</td>
              </tr>
            </tbody>
          </table>
        </Card>
      </div>

      <Card labelledBy="dorm-title">
        <CardHeader
          id="dorm-title"
          icon={<Building2 aria-hidden className="size-5" />}
          title="Dormitory Monthly Collective Cycle"
          subtitle={`Dorms under ${policy.perPersonLimitKwh} kWh/person share the reward pool. Under ${policy.minActiveKwhFloor} kWh/person flags an empty-room anomaly.`}
          right={<SimBadge />}
        />
        <div className="overflow-x-auto" tabIndex={0} aria-label="Dorm monthly readings">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="text-left text-xs text-slate-600">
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
                const e = ELIGIBILITY[r.eligibility]
                const anomaly = r.eligibility === 'DISQUALIFIED_BELOW_MIN_KWH'
                return (
                  <tr key={r.id} className={cx('border-t border-ink/5', anomaly && 'bg-danger-50')}>
                    <td className="py-2 pr-3 font-medium">{r.dormName}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{fmtInt(r.studentCount)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{fmtInt(r.usedKwh)}</td>
                    <td className={cx('py-2 pr-3 text-right font-semibold tabular-nums', anomaly && 'text-danger-700')}>
                      {fmtNum(r.perPersonKwh, 1)}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">{fmtInt(r.limitKwh)}</td>
                    <td className="py-2 pr-3">
                      <Pill tone={e.tone}>{e.label}</Pill>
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
        <div className="mt-4 flex flex-wrap items-center gap-3">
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
          <div className="mt-3">
            <ErrorCard code={dormResult.code} message={dormResult.message} />
          </div>
        )}
      </Card>

      <Card labelledBy="charts-title">
        <CardHeader
          id="charts-title"
          icon={<ChartColumn aria-hidden className="size-5" />}
          title="Without vs With CIU EcoPulse"
          subtitle="Monthly campus baseline against the modeled result."
          right={<SimBadge />}
        />
        <div className="mb-3 flex flex-wrap gap-4 text-sm text-slate-700">
          <span className="flex items-center gap-2">
            <span aria-hidden className="size-3 rounded-sm" style={{ background: WITHOUT }} /> Without Solution (Baseline)
          </span>
          <span className="flex items-center gap-2">
            <span aria-hidden className="size-3 rounded-sm" style={{ background: WITH }} /> With CIU EcoPulse
          </span>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {charts.map((c) => (
            <figure key={c.title} className="min-w-0">
              <figcaption className="mb-2 flex items-center justify-between gap-2 text-sm font-semibold">
                {c.title} <SimBadge />
              </figcaption>
              {c.empty ? (
                <p className="grid h-48 place-items-center rounded-xl border border-dashed border-ink/20 p-4 text-center text-sm text-slate-600">
                  {c.empty}
                </p>
              ) : (
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={c.data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} axisLine={false} />
                      <YAxis
                        width={52}
                        tick={{ fontSize: 12, fill: '#475569' }}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v: number) => fmtInt(v)}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgb(92 31 226 / 0.06)' }}
                        formatter={(v) => [fmtNum(Number(v)), c.title]}
                        contentStyle={{ borderRadius: 12, borderColor: '#e2e8f0', fontSize: 13 }}
                      />
                      <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={56}>
                        {c.data.map((d) => (
                          <Cell key={d.name} fill={d.name === 'Without' ? WITHOUT : WITH} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </figure>
          ))}
        </div>
      </Card>

      <Card labelledBy="limits-title" className="border-alert/35">
        <CardHeader id="limits-title" icon={<Info aria-hidden className="size-5" />} title="Known Limitation & Mitigation" />
        <div className="grid gap-4 text-sm text-slate-700 md:grid-cols-2">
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
