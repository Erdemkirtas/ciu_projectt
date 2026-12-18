import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { BadgeCheck, CircleCheck, Footprints, Leaf, Lock, Percent, QrCode, Receipt, ScanLine, Utensils, X } from 'lucide-react'
import { SIM_CONFIG } from '../sim/config'
import { calculateRedemption, isVenueOpen, isVenueReachable } from '../sim/engine'
import type { RedemptionType, RedemptionVoucher, Venue } from '../sim/types'
import { useSimStore } from '../sim/useSimStore'
import { cx, fmtCiu, fmtCountdown, fmtHour, fmtInt, fmtTry } from './format'
import { ErrorCard, Pill, SimBadge } from './ui'

type Problem = { code: string; message: string }


function hours(v: Venue): string {
  return `${fmtHour(v.openHour)}–${fmtHour(v.closeHour)}`
}

export function CheckoutPos() {
  const venues = useSimStore((s) => s.venues)
  const vouchers = useSimStore((s) => s.vouchers)
  const controls = useSimStore((s) => s.controls)
  const balance = useSimStore((s) => s.getUserBalance(s.controls.activeUserId))
  const fullMealsUsed = useSimStore((s) => s.getMonthlyFullMealsUsed(s.controls.activeUserId))
  const createVoucher = useSimStore((s) => s.createVoucher)

  const { simulatedHour: hour, breakMinutes, budgetTry, activeUserId } = controls
  const [venueId, setVenueId] = useState(venues[0]?.id ?? '')
  const [tab, setTab] = useState<RedemptionType>('DISCOUNT')
  const [requested, setRequested] = useState(500)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [voucherId, setVoucherId] = useState<string | null>(null)
  const sliderId = useId()

  const venue = venues.find((v) => v.id === venueId) ?? venues[0]
  if (!venue) return null

  const price = venue.avgPriceTry
  const open = isVenueOpen(venue, hour)
  const reachable = isVenueReachable(venue, breakMinutes)
  const reserved = vouchers
    .filter((v) => v.userId === activeUserId && v.status === 'PENDING')
    .reduce((s, v) => s + v.usedPoints, 0)
  const available = balance - reserved

  const capByPercent =
    Math.floor(((price * SIM_CONFIG.discountMaxPercent) / 100) * SIM_CONFIG.discountRateCiuPerTry / SIM_CONFIG.discountStepCiu) *
    SIM_CONFIG.discountStepCiu
  const sliderMax = Math.max(SIM_CONFIG.discountMinCiu, Math.min(SIM_CONFIG.discountMaxCiu, capByPercent))
  const points = Math.min(Math.max(requested, SIM_CONFIG.discountMinCiu), sliderMax)

  const quoteFor = (type: RedemptionType) =>
    calculateRedemption({
      venue,
      mealPriceTry: price,
      redemptionType: type,
      requestedPoints: points,
      availablePoints: available,
      fullMealsUsed,
      hour,
    })
  const quote = quoteFor(tab)
  const overBudget = quote.ok && quote.data ? quote.data.finalPriceTry > budgetTry : false
  const voucher = vouchers.find((v) => v.id === voucherId) ?? null
  const blocked = !open ? `${venue.name} is closed now. It opens at ${fmtHour(venue.openHour)}.` : !reachable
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
      body: `Pay the whole meal in points. ${SIM_CONFIG.fullMealRateCiuPerTry} CIU = 1 TRY, ${SIM_CONFIG.fullMealMonthlyLimit} per month.`,
      icon: Utensils,
      badge: '20% Loyalty Bonus!',
    },
    {
      value: 'GREEN_RESCUE',
      title: 'Green Rescue Meal — Track 01',
      body: rescueWindow
        ? `A fresh leftover meal at closing time for half the points. Saves it from the bin. ${rescueWindow}.`
        : 'A leftover meal at closing time for half the points. Not offered here.',
      icon: Leaf,
    },
  ]

  return (
    <div className="space-y-5 p-4">
      <div>
        <h2 className="text-xl font-semibold">Eat with your points</h2>
        <p className="text-sm text-slate-600">Pick a place, choose how to pay, show the QR code at the till.</p>
      </div>

      <section aria-labelledby="where-title">
        <h3 id="where-title" className="mb-2 text-sm font-semibold text-slate-700">
          1. Where
        </h3>
        <ul className="space-y-2">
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
                    'lift w-full rounded-2xl border bg-white p-3 text-left',
                    selected ? 'border-ciu ring-2 ring-ciu/25' : 'border-ink/10',
                  )}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span>
                      <span className="block font-semibold">{v.name}</span>
                      <span className="block text-xs text-slate-600">
                        {v.area} · {hours(v)} · avg {fmtTry(v.avgPriceTry)}
                      </span>
                    </span>
                    <Pill tone={vOpen ? 'save' : 'neutral'}>{vOpen ? 'OPEN' : 'CLOSED'}</Pill>
                  </span>
                  <span className="mt-2 flex flex-wrap gap-1.5">
                    {vReach ? (
                      <Pill tone="ciu" icon={<Footprints aria-hidden className="size-3.5" />}>
                        WALKABLE · {v.walkMinutes} min
                      </Pill>
                    ) : (
                      <Pill tone="alert" icon={<Lock aria-hidden className="size-3.5" />}>
                        LOCKED ({breakMinutes}-min break)
                      </Pill>
                    )}
                    {v.isoCertified && (
                      <Pill tone="save" icon={<BadgeCheck aria-hidden className="size-3.5" />}>
                        ISO 22000 & ISO 9001
                      </Pill>
                    )}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      <section aria-labelledby="pay-title">
        <h3 id="pay-title" className="mb-2 text-sm font-semibold text-slate-700">
          2. How to pay
        </h3>
        <div role="radiogroup" aria-labelledby="pay-title" className="space-y-2">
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
                className={cx(
                  'w-full rounded-2xl border p-3 text-left transition',
                  selected ? 'border-ciu bg-ciu-50 ring-2 ring-ciu/25' : 'border-ink/10 bg-white hover:border-ciu/40',
                )}
              >
                <span className="flex items-start gap-3">
                  <span className={cx('grid size-9 shrink-0 place-items-center rounded-xl', selected ? 'bg-ciu text-white' : 'bg-ciu-50 text-ciu')}>
                    <Icon aria-hidden className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className={cx('text-sm font-semibold', selected && 'text-ciu-700')}>{o.title}</span>
                      {o.badge && <Pill tone="save">{o.badge}</Pill>}
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-600">{o.body}</span>
                    <span className="mt-1.5 block text-sm font-semibold tabular-nums">
                      {q.ok && q.data ? (
                        <>
                          {fmtTry(q.data.finalPriceTry)} + {fmtCiu(q.data.usedPoints)}
                        </>
                      ) : (
                        <span className="font-medium text-slate-600">{q.errorMessage}</span>
                      )}
                    </span>
                  </span>
                </span>
              </button>
            )
          })}
        </div>

        {tab === 'DISCOUNT' && (
          <div className="mt-3 rounded-2xl border border-ink/10 bg-white p-3">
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
              className="h-11 w-full accent-ciu"
            />
            <p className="text-xs text-slate-600">
              Max {fmtCiu(SIM_CONFIG.discountMaxCiu)} ({fmtTry(SIM_CONFIG.discountMaxCiu / SIM_CONFIG.discountRateCiuPerTry)}) & {SIM_CONFIG.discountMaxPercent}% cap
            </p>
          </div>
        )}
      </section>

      <section aria-label="Total" className="rounded-2xl bg-ink p-4 text-white">
        {quote.ok && quote.data ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-white/80">{venue.name} · you pay</p>
              <SimBadge />
            </div>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              <span className="text-white/60 line-through decoration-1">{fmtTry(price)}</span>{' '}
              <span className="text-neon">{fmtTry(quote.data.finalPriceTry)}</span>
            </p>
            <p className="mt-0.5 text-sm text-white/85">
              + {fmtCiu(quote.data.usedPoints)} from your {fmtCiu(available)}
            </p>
            {overBudget && (
              <p className="mt-2 text-sm font-medium text-[#ffd18a]">
                {budgetTry === 0
                  ? 'Points-only budget: choose Full Meal or Rescue Meal to pay 0 TRY.'
                  : `That is over your ${fmtTry(budgetTry)} cash budget.`}
              </p>
            )}
          </>
        ) : (
          <p className="text-sm">
            <span className="font-mono font-semibold text-[#ff9b9b]">{quote.errorCode}</span> {quote.errorMessage}
          </p>
        )}
        {blocked && <p className="mt-2 text-sm font-medium text-[#ffd18a]">{blocked}</p>}
        <button
          type="button"
          className="btn mt-3 w-full bg-neon text-ink hover:bg-[#5dff9d]"
          disabled={!quote.ok || blocked !== null}
          onClick={create}
        >
          <QrCode aria-hidden className="size-4" />
          Create QR Voucher
        </button>
      </section>

      {problem && <ErrorCard code={problem.code} message={problem.message} />}
      {voucher && <VoucherModal voucher={voucher} onClose={() => setVoucherId(null)} />}
    </div>
  )
}

function VoucherModal({ voucher, onClose }: { voucher: RedemptionVoucher; onClose: () => void }) {
  const confirmCashierVoucher = useSimStore((s) => s.confirmCashierVoucher)
  const settlement = useSimStore((s) => s.merchantSettlementTry[voucher.venueId] ?? 0)
  const ref = useRef<HTMLDialogElement>(null)
  const [now, setNow] = useState(() => Date.now())
  const [code, setCode] = useState('')
  const [scan, setScan] = useState<{ ok: true; at: number } | { ok: false; code: string; message: string } | null>(null)
  const titleId = useId()
  const codeId = useId()

  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [])

  const left = Math.max(0, (voucher.expiresAt - now) / 1000)

  function verify(value: string) {
    const r = confirmCashierVoucher(value)
    if (r.ok) setScan({ ok: true, at: Date.now() })
    else setScan({ ok: false, code: r.errorCode ?? 'SCAN_FAILED', message: r.errorMessage ?? 'The voucher was rejected.' })
  }

  function onManual(e: FormEvent) {
    e.preventDefault()
    verify(code)
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[min(100%-2rem,28rem)] rounded-2xl bg-white p-0 text-ink shadow-2xl backdrop:bg-ink/60"
    >
      <div className="max-h-[90dvh] overflow-y-auto p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="text-lg font-semibold">
              Voucher for {voucher.venueName}
            </h2>
            <p className="text-sm text-slate-600">Show this at the till. The cashier scans it.</p>
          </div>
          <button type="button" className="btn btn-secondary size-11 px-0" aria-label="Close voucher" onClick={() => ref.current?.close()}>
            <X aria-hidden className="size-5" />
          </button>
        </div>

        <div className="mt-4 flex flex-col items-center gap-3 rounded-xl border border-ink/10 bg-cream p-4">
          <QRCodeSVG
            value={`ciu-ecopulse:voucher:${voucher.code}`}
            size={184}
            level="M"
            fgColor="#2e2e2e"
            bgColor="#ffffff"
            marginSize={2}
            title={`QR code for voucher ${voucher.code}`}
            className="rounded-lg"
          />
          <p className="font-mono text-2xl font-semibold tracking-widest">{voucher.code}</p>
          <p className={cx('text-sm tabular-nums', voucher.status === 'USED' ? 'text-save-700' : left > 0 ? 'text-slate-700' : 'text-danger-700')}>
            {voucher.status === 'USED' ? 'Redeemed' : left > 0 ? `Expires in ${fmtCountdown(left)}` : 'Expired'}
          </p>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-slate-600">Meal price</dt>
            <dd className="font-semibold tabular-nums">{fmtTry(voucher.originalPriceTry)}</dd>
          </div>
          <div>
            <dt className="text-slate-600">You pay</dt>
            <dd className="font-semibold text-save-700 tabular-nums">{fmtTry(voucher.finalPriceTry)}</dd>
          </div>
          <div>
            <dt className="text-slate-600">Points</dt>
            <dd className="font-semibold tabular-nums">{fmtCiu(voucher.usedPoints)}</dd>
          </div>
          <div>
            <dt className="text-slate-600">Status</dt>
            <dd className="font-semibold">{voucher.status}</dd>
          </div>
        </dl>
        <p className="mt-2">
          <SimBadge />
        </p>

        <div className="mt-4 space-y-3">
          <button type="button" className="btn btn-primary w-full" onClick={() => verify(voucher.code)}>
            <ScanLine aria-hidden className="size-4" />
            Simulate Cashier Scan (POS)
          </button>

          <form onSubmit={onManual} className="flex gap-2">
            <div className="min-w-0 flex-1">
              <label htmlFor={codeId} className="mb-1 block text-xs font-medium text-slate-600">
                Cashier code check (venues without POS)
              </label>
              <input
                id={codeId}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="CIU-XXXX"
                autoComplete="off"
                className="min-h-11 w-full rounded-xl border border-ink/20 px-3 font-mono text-sm uppercase"
              />
            </div>
            <button type="submit" className="btn btn-secondary self-end">
              Verify
            </button>
          </form>

          {scan?.ok === true && (
            <div role="status" className="rounded-xl border border-save/35 bg-save-50 p-4 text-sm text-save-700">
              <p className="flex items-center gap-2 font-semibold">
                <Receipt aria-hidden className="size-4" />
                Paid · {voucher.code} is now USED
              </p>
              <p className="mt-1">
                −{fmtCiu(voucher.usedPoints)} from the wallet. {voucher.venueName} is owed {fmtTry(settlement)} in total.
              </p>
              <p className="mt-1 flex items-center gap-1">
                <CircleCheck aria-hidden className="size-4" /> {fmtInt(voucher.usedPoints)} CIU settled at {new Date(scan.at).toLocaleTimeString('en-GB')}
              </p>
            </div>
          )}
          {scan?.ok === false && <ErrorCard code={scan.code} message={scan.message} />}
        </div>
      </div>
    </dialog>
  )
}
