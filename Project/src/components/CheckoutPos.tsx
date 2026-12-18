import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { BadgeCheck, Check, Footprints, Leaf, Lock, Percent, QrCode, Receipt, ScanLine, Ticket, Utensils, X } from 'lucide-react'
import { SIM_CONFIG } from '../sim/config'
import { calculateRedemption, computeImpactMetrics, isVenueOpen, isVenueReachable } from '../sim/engine'
import type { RedemptionType, RedemptionVoucher, Venue } from '../sim/types'
import { useSimStore } from '../sim/useSimStore'
import { cx, fmtCiu, fmtClockTime, fmtCountdown, fmtHour, fmtInt, fmtTry } from './format'
import { ErrorCard, Pill, SimBadge, Status } from './ui'
import type { Tone } from './ui'

type Problem = { code: string; message: string }

const TYPE_LABEL: Record<RedemptionType, string> = {
  DISCOUNT: 'Instant Discount',
  FULL_MEAL: 'Full Meal',
  GREEN_RESCUE: 'Green Rescue Meal',
}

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
  const blocked = !open
    ? `${venue.name} is closed now. It opens at ${fmtHour(venue.openHour)}.`
    : !reachable
      ? `${venue.name} is a ${venue.walkMinutes}-min walk, too far for a ${breakMinutes}-min break. Try Faculty Canteens.`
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
              return (
                <li key={v.id}>
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setVenueId(v.id)
                      setProblem(null)
                    }}
                    className={cx(
                      'card flex h-full w-full flex-col p-4 text-left transition hover:-translate-y-0.5',
                      selected ? 'border-ciu ring-2 ring-ciu/20' : 'hover:border-zinc-300',
                    )}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold">{v.name}</span>
                      <Status tone={vOpen ? 'save' : 'neutral'}>{vOpen ? 'Open' : 'Closed'}</Status>
                    </span>
                    <span className="mt-0.5 text-xs text-zinc-500">
                      {v.area} · {hours(v)}
                    </span>
                    <span className="mt-3 text-lg font-semibold tabular-nums">{fmtTry(v.avgPriceTry)}</span>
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
                  Max {fmtCiu(SIM_CONFIG.discountMaxCiu)} ({fmtTry(SIM_CONFIG.discountMaxCiu / SIM_CONFIG.discountRateCiuPerTry)}) and{' '}
                  {SIM_CONFIG.discountMaxPercent}% of the bill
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
                    <dt className="text-white/80">Points used</dt>
                    <dd className="font-medium tabular-nums">{fmtCiu(quote.data.usedPoints)}</dd>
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
            {blocked && <p className="mt-3 rounded-lg bg-black/20 p-2.5 text-sm text-[#ffd18a]">{blocked}</p>}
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

      {voucher && <VoucherModal voucher={voucher} onClose={() => setVoucherId(null)} />}
    </div>
  )
}

type ScanState = { kind: 'idle' } | { kind: 'scanning' } | { kind: 'error'; code: string; message: string }

function VoucherModal({ voucher, onClose }: { voucher: RedemptionVoucher; onClose: () => void }) {
  const confirmCashierVoucher = useSimStore((s) => s.confirmCashierVoucher)
  const settlement = useSimStore((s) => s.merchantSettlementTry[voucher.venueId] ?? 0)
  const balance = useSimStore((s) => s.getUserBalance(voucher.userId))
  const ref = useRef<HTMLDialogElement>(null)
  const timer = useRef<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [code, setCode] = useState('')
  const [scan, setScan] = useState<ScanState>({ kind: 'idle' })
  const titleId = useId()
  const codeId = useId()

  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => {
      window.clearInterval(t)
      if (timer.current) window.clearTimeout(timer.current)
    }
  }, [])

  const left = Math.max(0, (voucher.expiresAt - now) / 1000)
  const paid = voucher.status === 'USED'
  const expired = !paid && (voucher.status === 'EXPIRED' || left <= 0)
  const step = paid ? 3 : scan.kind === 'scanning' ? 2 : 1

  function verify(value: string) {
    const r = confirmCashierVoucher(value)
    if (r.ok) setScan({ kind: 'idle' })
    else setScan({ kind: 'error', code: r.errorCode ?? 'SCAN_FAILED', message: r.errorMessage ?? 'The voucher was rejected.' })
  }

  function cashierScan() {
    setScan({ kind: 'scanning' })
    timer.current = window.setTimeout(() => verify(voucher.code), 1100)
  }

  function onManual(e: FormEvent) {
    e.preventDefault()
    verify(code)
  }

  const steps = ['QR created', 'Scanned at the till', 'Paid']

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[min(100%-2rem,30rem)] overflow-hidden rounded-2xl bg-white p-0 text-ink shadow-2xl backdrop:bg-[#2a0710]/60 backdrop:backdrop-blur-sm"
    >
      <div className="max-h-[92dvh] overflow-y-auto">
        <div className="brand-surface px-5 pt-5 pb-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium tracking-wide text-white/80 uppercase">{TYPE_LABEL[voucher.redemptionType]}</p>
              <h2 id={titleId} className="text-lg font-semibold">
                {voucher.venueName}
              </h2>
            </div>
            <button
              type="button"
              className="btn size-9 min-h-9 bg-white/10 px-0 text-white ring-1 ring-white/20 hover:bg-white/20"
              aria-label="Close voucher"
              onClick={() => ref.current?.close()}
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
          <ol className="mt-4 grid grid-cols-3 gap-2" aria-label="Voucher progress">
            {steps.map((label, i) => {
              const n = i + 1
              const done = n < step || (paid && n === 3)
              const current = n === step && !done
              return (
                <li key={label} aria-current={current ? 'step' : undefined}>
                  <span className={cx('block h-1 rounded-full', done ? 'bg-neon' : current ? 'bg-white' : 'bg-white/25')} />
                  <span className={cx('mt-1.5 flex items-center gap-1 text-xs', done || current ? 'text-white' : 'text-white/75')}>
                    {done && <Check aria-hidden className="size-3 text-neon" />}
                    {label}
                  </span>
                </li>
              )
            })}
          </ol>
        </div>

        {paid ? (
          <div className="p-5">
            <div className="flex items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-save-50 text-save-700">
                <Receipt aria-hidden className="size-5" />
              </span>
              <div>
                <p className="font-semibold">Payment complete</p>
                <p className="text-sm text-zinc-500">
                  Voucher <span className="font-mono">{voucher.code}</span> is now USED and cannot be scanned again.
                </p>
              </div>
            </div>

            <dl className="mt-5 divide-y divide-dashed divide-zinc-200 rounded-xl border border-zinc-200 text-sm">
              {[
                ['Meal price', fmtTry(voucher.originalPriceTry)],
                ['Paid with points', `−${fmtCiu(voucher.usedPoints)}`],
                ['Discount from CIU', fmtTry(voucher.discountTry)],
                ['You paid in cash', fmtTry(voucher.finalPriceTry)],
                ['New balance', fmtCiu(balance)],
                [`${voucher.venueName} is owed by CIU`, fmtTry(settlement)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 px-4 py-2.5">
                  <dt className="text-zinc-500">{k}</dt>
                  <dd className="font-medium tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 flex items-center justify-between gap-2 text-xs text-zinc-500">
              Merchant is paid from the university's savings escrow. <SimBadge />
            </p>

            {scan.kind === 'error' && (
              <div className="mt-4">
                <ErrorCard code={scan.code} message={scan.message} />
              </div>
            )}

            <div className="mt-5 grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-secondary" onClick={() => verify(voucher.code)}>
                <ScanLine aria-hidden className="size-4" />
                Scan again (replay test)
              </button>
              <button type="button" className="btn btn-primary" onClick={() => ref.current?.close()}>
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="p-5">
            <div className="flex flex-col items-center">
              <div className="relative rounded-xl border border-zinc-200 bg-white p-3 shadow-[0_1px_2px_rgb(24_24_27/0.04)]">
                <QRCodeSVG
                  value={`ciu-ecopulse:voucher:${voucher.code}`}
                  size={188}
                  level="M"
                  fgColor="#4e0f1d"
                  bgColor="#ffffff"
                  marginSize={1}
                  title={`QR code for voucher ${voucher.code}`}
                  className={cx(expired && 'opacity-25')}
                />
                {scan.kind === 'scanning' && (
                  <div aria-hidden className="absolute inset-3 overflow-hidden">
                    <div className="scan-line absolute inset-x-0 h-0.5 bg-ember shadow-[0_0_14px_3px_rgb(241_90_36/0.7)]" />
                  </div>
                )}
              </div>
              <p className="mt-3 font-mono text-2xl font-semibold tracking-[0.2em]">{voucher.code}</p>
              <p role="status" className={cx('mt-1 text-sm tabular-nums', expired ? 'text-danger-700' : 'text-zinc-500')}>
                {scan.kind === 'scanning' ? 'Cashier is scanning…' : expired ? 'Expired. Create a new voucher.' : `Expires in ${fmtCountdown(left)}`}
              </p>
            </div>

            <dl className="mt-5 grid grid-cols-3 gap-3 rounded-xl bg-zinc-50 p-3 text-sm">
              <div>
                <dt className="text-xs text-zinc-500">Meal</dt>
                <dd className="font-semibold tabular-nums">{fmtTry(voucher.originalPriceTry)}</dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">You pay</dt>
                <dd className="font-semibold text-save-700 tabular-nums">{fmtTry(voucher.finalPriceTry)}</dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Points</dt>
                <dd className="font-semibold tabular-nums">{fmtInt(voucher.usedPoints)}</dd>
              </div>
            </dl>
            <p className="mt-2 text-right">
              <SimBadge />
            </p>

            {scan.kind === 'error' && (
              <div className="mt-3">
                <ErrorCard code={scan.code} message={scan.message} />
              </div>
            )}

            <div className="mt-4 space-y-3">
              <button
                type="button"
                className="btn btn-primary w-full"
                disabled={expired || scan.kind === 'scanning'}
                onClick={cashierScan}
              >
                <ScanLine aria-hidden className="size-4" />
                Simulate Cashier Scan (POS)
              </button>

              <details className="group rounded-lg border border-zinc-200">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-3 text-sm font-medium">
                  No POS at this venue? Check the code by hand
                  <span aria-hidden className="text-zinc-400 transition group-open:rotate-45">+</span>
                </summary>
                <form onSubmit={onManual} className="flex items-end gap-2 border-t border-zinc-100 p-3">
                  <div className="min-w-0 flex-1">
                    <label htmlFor={codeId} className="mb-1 block text-xs font-medium text-zinc-500">
                      Cashier code check
                    </label>
                    <input
                      id={codeId}
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="CIU-XXXX"
                      autoComplete="off"
                      className="field w-full font-mono uppercase"
                    />
                  </div>
                  <button type="submit" className="btn btn-secondary">
                    Verify
                  </button>
                </form>
              </details>
            </div>
          </div>
        )}
      </div>
    </dialog>
  )
}
