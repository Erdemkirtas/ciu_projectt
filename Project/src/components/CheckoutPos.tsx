import { Suspense, lazy, useId, useState } from 'react'
import { BadgeCheck, Footprints, Leaf, Lock, MapPin, Percent, QrCode, Ticket, Utensils } from 'lucide-react'
import { SIM_CONFIG } from '../sim/config'
import { calculateRedemption, computeImpactMetrics, isVenueInRescueWindow, isVenueOpen, isVenueReachable } from '../sim/engine'
import type { RedemptionType, RedemptionVoucher, Venue } from '../sim/types'
import { useSimStore } from '../sim/useSimStore'
import { CIU_PER_TRY, cx, fmtCiu, fmtClockTime, fmtHour, fmtNum, fmtTry, tryToCiu } from './format'
import { TYPE_LABEL } from './status'
import { VoucherModal } from './VoucherModal'
import { ErrorCard, Pill, SimBadge, Status } from './ui'
import type { Tone } from './ui'

// The map library is large: load it only when a student opens a venue map.
const VenueLocationModal = lazy(() => import('./VenueLocationModal').then((m) => ({ default: m.VenueLocationModal })))

type Problem = { code: string; message: string }

const VOUCHER_STATUS: Record<RedemptionVoucher['status'], { tone: Tone; label: string }> = {
  PENDING: { tone: 'ciu', label: 'Ready to scan' },
  USED: { tone: 'save', label: 'Paid' },
  EXPIRED: { tone: 'neutral', label: 'Expired' },
}

function hours(v: Venue): string {
  return `${fmtHour(v.openHour)}–${fmtHour(v.closeHour)}`
}

export function CheckoutPos() {
  const state = useSimStore()
  const { venues, vouchers, controls, merchantSettlementTry } = state
  const balance = useSimStore((s) => s.getUserBalance(s.controls.activeUserId))
  const fullMealsUsed = useSimStore((s) => s.getMonthlyFullMealsUsed(s.controls.activeUserId))
  const createVoucher = useSimStore((s) => s.createVoucher)

  const { simulatedHour: hour, breakMinutes, budgetTry, activeUserId } = controls
  const [venueId, setVenueId] = useState(venues[0]?.id ?? '')
  const [tab, setTab] = useState<RedemptionType>('DISCOUNT')
  const [requested, setRequested] = useState(500)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [voucherId, setVoucherId] = useState<string | null>(null)
  const [mapVenueId, setMapVenueId] = useState<string | null>(null)
  const [now] = useState(() => Date.now())
  const sliderId = useId()

  const venue = venues.find((v) => v.id === venueId) ?? venues[0]
  if (!venue) return null

  const price = venue.avgPriceTry
  const open = isVenueOpen(venue, hour)
  const reachable = isVenueReachable(venue, breakMinutes)
  const myVouchers = vouchers.filter((v) => v.userId === activeUserId).slice().reverse()
  const reserved = myVouchers.filter((v) => v.status === 'PENDING').reduce((s, v) => s + v.usedPoints, 0)
  const available = balance - reserved
  const escrowBudget = computeImpactMetrics(state).universitySavedTry * SIM_CONFIG.escrowMaxPayoutRatio
  const settledTry = Object.values(merchantSettlementTry).reduce((s, v) => s + v, 0)
  const pendingTry = vouchers.filter((v) => v.status === 'PENDING').reduce((s, v) => s + v.discountTry, 0)
  const escrowAvailableTry = Math.max(0, escrowBudget - settledTry - pendingTry)

  const capByPercent =
    Math.floor(((price * SIM_CONFIG.discountMaxPercent) / 100) * SIM_CONFIG.discountRateCiuPerTry / SIM_CONFIG.discountStepCiu) *
    SIM_CONFIG.discountStepCiu
  const sliderMax = Math.max(SIM_CONFIG.discountMinCiu, Math.min(SIM_CONFIG.discountMaxCiu, capByPercent))
  const points = Math.min(Math.max(requested, SIM_CONFIG.discountMinCiu), sliderMax)

  const quoteFor = (type: RedemptionType) =>
    calculateRedemption({
      userId: activeUserId,
      venue,
      mealPriceTry: price,
      redemptionType: type,
      requestedPoints: points,
      userBalance: available,
      monthlyFullMealsUsed: fullMealsUsed,
      simulatedHour: hour,
      breakMinutes,
      escrowAvailableTry,
      now,
    })
  const quote = quoteFor(tab)
  const overBudget = quote.ok && quote.data ? quote.data.finalPriceTry > budgetTry : false
  const voucher = vouchers.find((v) => v.id === voucherId) ?? null
  const mapVenue = venues.find((v) => v.id === mapVenueId) ?? null
  const blocked = !open
    ? `${venue.name} is closed now. It opens at ${fmtHour(venue.openHour)}.`
    : !reachable
      ? `${venue.name} is a ${venue.walkMinutes}-min walk, too far for a ${breakMinutes}-min break. Try Faculty Canteens.`
      : null

  const alternative = blocked
    ? (venues.find((v) => v.id !== venue.id && isVenueOpen(v, hour) && isVenueReachable(v, breakMinutes)) ?? null)
    : null

  const create = () => {
    const r = createVoucher({ venueId: venue.id, mealPriceTry: price, redemptionType: tab, requestedPoints: points })
    if (r.ok && r.data) {
      setProblem(null)
      setVoucherId(r.data.id)
    } else setProblem({ code: r.errorCode ?? 'VOUCHER_FAILED', message: r.errorMessage ?? 'Could not create the voucher.' })
  }

  const rescueWindow = (venue.rescueWindows ?? []).map(([a, b]) => `${fmtHour(a)}–${fmtHour(b)}`).join(', ')
  const OPTIONS: Array<{ value: RedemptionType; title: string; body: string; icon: typeof Percent; badge?: string }> = [
    {
      value: 'DISCOUNT',
      title: 'Instant Discount',
      body: `Points cut the bill. ${SIM_CONFIG.discountRateCiuPerTry} CIU = 1 TRY, up to ${SIM_CONFIG.discountMaxPercent}% off.`,
      icon: Percent,
    },
    {
      value: 'FULL_MEAL',
      title: 'Full Meal',
      body: `The whole meal in points. ${SIM_CONFIG.fullMealRateCiuPerTry} CIU = 1 TRY, ${SIM_CONFIG.fullMealMonthlyLimit} per month.`,
      icon: Utensils,
      badge: '20% Loyalty Bonus!',
    },
    {
      value: 'GREEN_RESCUE',
      title: 'Green Rescue Meal — Track 01',
      body: rescueWindow
        ? `A fresh leftover meal at closing time for half the points, saved from the bin. ${rescueWindow}.`
        : 'A leftover meal at closing time for half the points. Not offered here.',
      icon: Leaf,
    },
  ]

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-6">
        <section aria-labelledby="where-title">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="where-title" className="text-sm font-semibold">
              1. Choose a venue
            </h2>
            <span className="flex items-center gap-2 text-xs text-zinc-500">
              Average meal prices <SimBadge />
            </span>
          </div>
          <ul className="grid gap-3 sm:grid-cols-3">
            {venues.map((v) => {
              const vOpen = isVenueOpen(v, hour)
              const vReach = isVenueReachable(v, breakMinutes)
              const selected = v.id === venue.id
              const rescueNow = isVenueInRescueWindow(v, hour)
              return (
                <li
                  key={v.id}
                  className={cx(
                    'card flex h-full flex-col overflow-hidden transition hover:-translate-y-0.5',
                    selected ? 'border-ciu ring-2 ring-ciu/20' : 'hover:border-zinc-300',
                  )}
                >
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setVenueId(v.id)
                      setProblem(null)
                    }}
                    className="flex w-full flex-1 flex-col p-4 text-left"
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold">{v.name}</span>
                      <Status tone={vOpen ? 'save' : 'neutral'}>{vOpen ? 'Open' : 'Closed'}</Status>
                    </span>
                    <span className="mt-0.5 text-xs text-zinc-500">
                      {v.area} · {hours(v)}
                    </span>
                    <span className="mt-3 flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
                      <span className="text-lg font-semibold">{fmtTry(v.avgPriceTry)}</span>
                      <span className="text-sm font-medium text-zinc-500">· {fmtCiu(tryToCiu(v.avgPriceTry))}</span>
                    </span>
                    {(v.rescueWindows?.length ?? 0) > 0 && (
                      <span className={cx('mt-1 flex items-center gap-1.5 text-xs tabular-nums', rescueNow ? 'font-medium text-save-700' : 'text-zinc-500')}>
                        <Leaf aria-hidden className="size-3.5" />
                        Green Rescue {fmtCiu(tryToCiu(v.avgPriceTry * 0.5))}
                        {rescueNow ? ' · now' : ''}
                      </span>
                    )}
                    <span className="mt-auto flex flex-col gap-1 pt-3 text-xs">
                      {vReach ? (
                        <span className="flex items-center gap-1.5 text-zinc-600">
                          <Footprints aria-hidden className="size-3.5" /> WALKABLE · {v.walkMinutes} min
                        </span>
                      ) : (
                        <span className="flex items-center gap-1.5 font-medium text-alert-700">
                          <Lock aria-hidden className="size-3.5" /> LOCKED ({breakMinutes}-min break)
                        </span>
                      )}
                      {v.isoCertified && (
                        <span className="flex items-center gap-1.5 text-zinc-600">
                          <BadgeCheck aria-hidden className="size-3.5 text-save" /> ISO 22000 & ISO 9001
                        </span>
                      )}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="flex min-h-11 items-center justify-center gap-1.5 border-t border-zinc-100 text-xs font-medium text-ciu transition hover:bg-ciu-50/70"
                    aria-label={`Show ${v.name} on the campus map`}
                    onClick={() => setMapVenueId(v.id)}
                  >
                    <MapPin aria-hidden className="size-3.5" /> Map & directions
                  </button>
                </li>
              )
            })}
          </ul>
        </section>

        <section aria-labelledby="pay-title">
          <h2 id="pay-title" className="mb-3 text-sm font-semibold">
            2. How to pay
          </h2>
          <div role="radiogroup" aria-labelledby="pay-title" className="card divide-y divide-zinc-100 overflow-hidden">
            {OPTIONS.map((o) => {
              const q = quoteFor(o.value)
              const selected = tab === o.value
              const Icon = o.icon
              return (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => {
                    setTab(o.value)
                    setProblem(null)
                  }}
                  className={cx('flex w-full items-start gap-3 p-4 text-left transition', selected ? 'bg-ciu-50/70' : 'hover:bg-zinc-50')}
                >
                  <span
                    aria-hidden
                    className={cx(
                      'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2',
                      selected ? 'border-ciu' : 'border-zinc-300',
                    )}
                  >
                    {selected && <span className="size-2.5 rounded-full bg-ciu" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <Icon aria-hidden className={cx('size-4', selected ? 'text-ciu' : 'text-zinc-400')} />
                      <span className="text-sm font-semibold">{o.title}</span>
                      {o.badge && <Pill tone="save">{o.badge}</Pill>}
                    </span>
                    <span className="mt-0.5 block text-sm text-zinc-500">{o.body}</span>
                  </span>
                  <span className="shrink-0 text-right text-sm tabular-nums">
                    {q.ok && q.data ? (
                      <>
                        <span className="block font-semibold">{fmtTry(q.data.finalPriceTry)}</span>
                        <span className="block text-xs text-zinc-500">+ {fmtCiu(q.data.usedPoints)}</span>
                      </>
                    ) : (
                      <span className="block max-w-36 text-xs text-zinc-500">{q.errorMessage}</span>
                    )}
                  </span>
                </button>
              )
            })}
            {tab === 'DISCOUNT' && (
              <div className="bg-ciu-50/70 px-4 pb-4 pl-12">
                <label htmlFor={sliderId} className="text-sm font-medium">
                  Points to use: <span className="tabular-nums">{fmtCiu(points)}</span>
                </label>
                <input
                  id={sliderId}
                  type="range"
                  min={SIM_CONFIG.discountMinCiu}
                  max={sliderMax}
                  step={SIM_CONFIG.discountStepCiu}
                  value={points}
                  onChange={(e) => setRequested(Number(e.target.value))}
                  aria-valuetext={fmtCiu(points)}
                  className="h-10 w-full accent-ciu"
                />
                <p className="text-xs text-zinc-500">
                  Up to {fmtCiu(sliderMax)} ({fmtTry(sliderMax / SIM_CONFIG.discountRateCiuPerTry)}) on this meal: max{' '}
                  {fmtCiu(SIM_CONFIG.discountMaxCiu)} and {SIM_CONFIG.discountMaxPercent}% of the bill, in{' '}
                  {fmtCiu(SIM_CONFIG.discountStepCiu)} steps
                </p>
              </div>
            )}
          </div>
        </section>

        {myVouchers.length > 0 && (
          <section aria-labelledby="vouchers-title" className="card overflow-hidden">
            <header className="flex items-center justify-between gap-3 border-b border-zinc-100 px-5 py-3.5">
              <h2 id="vouchers-title" className="text-sm font-semibold">
                Your vouchers
              </h2>
              <span className="text-xs text-zinc-500">{myVouchers.length} total</span>
            </header>
            <ul className="divide-y divide-zinc-100">
              {myVouchers.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
                  <Ticket aria-hidden className="size-4 shrink-0 text-zinc-400" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">
                      {v.venueName} · {TYPE_LABEL[v.redemptionType]}
                    </span>
                    <span className="block text-xs text-zinc-500 tabular-nums">
                      <span className="font-mono">{v.code}</span> · {fmtTry(v.finalPriceTry)} + {fmtCiu(v.usedPoints)} · {fmtClockTime(v.createdAt)}
                    </span>
                  </span>
                  <Status tone={VOUCHER_STATUS[v.status].tone}>{VOUCHER_STATUS[v.status].label}</Status>
                  <button type="button" className="btn btn-secondary min-h-9" onClick={() => setVoucherId(v.id)}>
                    {v.status === 'PENDING' ? 'Show QR' : 'Receipt'}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <aside aria-label="Order summary" className="space-y-3 lg:sticky lg:top-28">
        <section className="brand-surface overflow-hidden rounded-xl shadow-[0_12px_32px_-16px_rgb(139_34_54/0.6)]">
          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-white/85">Order summary</p>
              <SimBadge />
            </div>
            <p className="mt-3 text-sm text-white/85">
              {venue.name} · {TYPE_LABEL[tab]}
            </p>
            {quote.ok && quote.data ? (
              <>
                <p className="mt-1 flex items-baseline gap-2 tabular-nums">
                  <span className="text-3xl font-semibold tracking-tight text-neon">{fmtTry(quote.data.finalPriceTry)}</span>
                  <span className="text-sm text-white/75 line-through">{fmtTry(price)}</span>
                </p>
                <dl className="mt-4 space-y-1.5 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-white/80">Rate</dt>
                    <dd className="text-right font-medium tabular-nums">
                      {CIU_PER_TRY} CIU = 1 TRY ({fmtNum(1 / CIU_PER_TRY)} TRY / CIU)
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-white/80">Meal price</dt>
                    <dd className="text-right font-medium tabular-nums">
                      {fmtTry(price)} · {fmtCiu(tryToCiu(price))}
                    </dd>
                  </div>
                  {tab === 'GREEN_RESCUE' && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-white/80">Green Rescue (50% off)</dt>
                      <dd className="font-medium tabular-nums">-{fmtTry(price - quote.data.discountTry)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-3">
                    <dt className="text-white/80">Points used</dt>
                    <dd className="text-right font-medium tabular-nums">
                      {fmtCiu(quote.data.usedPoints)} (-{fmtTry(quote.data.discountTry)})
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 border-t border-white/15 pt-1.5">
                    <dt className="font-medium text-white">You pay</dt>
                    <dd className="font-semibold text-neon tabular-nums">{fmtTry(quote.data.finalPriceTry)}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-white/80">Points left after</dt>
                    <dd className="font-medium tabular-nums">{fmtCiu(available - quote.data.usedPoints)}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-white/80">Cash on hand</dt>
                    <dd className="font-medium tabular-nums">{fmtTry(budgetTry)}</dd>
                  </div>
                </dl>
                {overBudget && (
                  <p className="mt-3 rounded-lg bg-black/20 p-2.5 text-sm text-[#ffd18a]">
                    {budgetTry === 0
                      ? 'Points-only budget: pick Full Meal or Rescue Meal to pay 0 TRY.'
                      : `That is over your ${fmtTry(budgetTry)} cash.`}
                  </p>
                )}
              </>
            ) : (
              <p className="mt-2 rounded-lg bg-black/20 p-2.5 text-sm">
                <span className="font-mono font-semibold text-[#ffc2c2]">{quote.errorCode}</span> {quote.errorMessage}
              </p>
            )}
            {blocked && (
              <div className="mt-3 rounded-lg bg-black/20 p-2.5 text-sm text-[#ffd18a]">
                <p>{blocked}</p>
                {alternative && (
                  <button
                    type="button"
                    className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-md bg-white/15 px-2.5 text-sm font-medium text-white ring-1 ring-white/20 hover:bg-white/25"
                    onClick={() => {
                      setVenueId(alternative.id)
                      setProblem(null)
                    }}
                  >
                    Switch to {alternative.name}, open and {alternative.walkMinutes} min away
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="border-t border-white/10 p-4">
            <button type="button" className="btn btn-neon w-full" disabled={!quote.ok || blocked !== null} onClick={create}>
              <QrCode aria-hidden className="size-4" />
              Create QR Voucher
            </button>
            <p className="mt-2 text-center text-xs text-white/75">Valid for {SIM_CONFIG.qrTtlSeconds / 60} minutes. Points leave only when the cashier scans it.</p>
          </div>
        </section>
        {problem && <ErrorCard code={problem.code} message={problem.message} />}
      </aside>

      {mapVenue && (
        <Suspense fallback={null}>
          <VenueLocationModal key={mapVenue.id} venue={mapVenue} venues={venues} onClose={() => setMapVenueId(null)} />
        </Suspense>
      )}

      {voucher && (
        <VoucherModal key={voucher.id} voucher={voucher} onClose={() => setVoucherId(null)} onRenewed={(v) => setVoucherId(v.id)} />
      )}
    </div>
  )
}
