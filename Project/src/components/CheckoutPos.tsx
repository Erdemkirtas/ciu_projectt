import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { BadgeCheck, CircleCheck, Footprints, Leaf, Lock, QrCode, Receipt, ScanLine, Utensils, X } from 'lucide-react'
import { SIM_CONFIG } from '../sim/config'
import { calculateRedemption, isVenueOpen, isVenueReachable } from '../sim/engine'
import type { RedemptionType, RedemptionVoucher, Venue } from '../sim/types'
import { useSimStore } from '../sim/useSimStore'
import { cx, fmtCiu, fmtCountdown, fmtHour, fmtInt, fmtNum, fmtTry } from './format'
import { Card, CardHeader, ErrorCard, Pill, SimBadge } from './ui'

type Problem = { code: string; message: string }

const TABS: Array<{ value: RedemptionType; label: string }> = [
  { value: 'DISCOUNT', label: 'Instant Discount' },
  { value: 'FULL_MEAL', label: 'Full Meal' },
  { value: 'GREEN_RESCUE', label: 'Green Rescue Meal — Track 01' },
]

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
  const tabsId = useId()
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

  const quote = calculateRedemption({
    venue,
    mealPriceTry: price,
    redemptionType: tab,
    requestedPoints: points,
    availablePoints: available,
    fullMealsUsed,
    hour,
  })
  const overBudget = quote.ok && quote.data ? quote.data.finalPriceTry > budgetTry : false
  const voucher = vouchers.find((v) => v.id === voucherId) ?? null

  function pickVenue(id: string) {
    setVenueId(id)
    setProblem(null)
  }

  const create = () => {
    const r = createVoucher({ venueId: venue.id, mealPriceTry: price, redemptionType: tab, requestedPoints: points })
    if (r.ok && r.data) {
      setProblem(null)
      setVoucherId(r.data.id)
    } else setProblem({ code: r.errorCode ?? 'VOUCHER_FAILED', message: r.errorMessage ?? 'Could not create the voucher.' })
  }

  const blocked = !open ? 'closed' : !reachable ? 'locked' : null

  return (
    <Card labelledBy="checkout-title">
      <CardHeader
        id="checkout-title"
        icon={<Utensils aria-hidden className="size-5" />}
        title="Spend Points on Campus Food"
        subtitle={`${venues.length} CIU venues · paid at the till with a QR code`}
        right={
          <Pill tone="neutral">
            Budget {budgetTry === 0 ? '0 TRY · points only' : fmtTry(budgetTry)}
          </Pill>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {venues.map((v) => {
          const vOpen = isVenueOpen(v, hour)
          const vReach = isVenueReachable(v, breakMinutes)
          return (
            <button
              key={v.id}
              type="button"
              aria-pressed={v.id === venue.id}
              onClick={() => pickVenue(v.id)}
              className={cx(
                'lift flex flex-col gap-2 rounded-xl border bg-white p-3 text-left',
                v.id === venue.id ? 'border-ciu ring-2 ring-ciu/30' : 'border-ink/10',
              )}
            >
              <span className="flex w-full items-start justify-between gap-2">
                <span>
                  <span className="block font-medium">{v.name}</span>
                  <span className="block text-xs text-slate-600">
                    {v.area} · {hours(v)}
                  </span>
                </span>
                <Pill tone={vOpen ? 'save' : 'neutral'}>{vOpen ? 'OPEN' : 'CLOSED'}</Pill>
              </span>
              <span className="flex flex-wrap gap-1.5">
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
              <span className="flex items-center gap-2 text-sm text-slate-600">
                Avg meal {fmtTry(v.avgPriceTry)} <SimBadge />
              </span>
            </button>
          )
        })}
      </div>

      <div className="mt-5">
        <div role="tablist" aria-label="Payment type" className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              id={`${tabsId}-${t.value}`}
              aria-selected={tab === t.value}
              aria-controls={`${tabsId}-panel`}
              tabIndex={tab === t.value ? 0 : -1}
              onClick={() => {
                setTab(t.value)
                setProblem(null)
              }}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
                const i = TABS.findIndex((x) => x.value === tab)
                const next = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length]
                if (!next) return
                setTab(next.value)
                document.getElementById(`${tabsId}-${next.value}`)?.focus()
              }}
              className={cx(
                'min-h-11 flex-1 rounded-lg px-3 text-sm font-medium transition sm:min-h-10',
                tab === t.value ? 'bg-white text-ciu-700 shadow-sm' : 'text-slate-700 hover:bg-white/60',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${tab}`} className="mt-4 space-y-4">
          {tab === 'DISCOUNT' && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor={sliderId} className="text-sm font-medium">
                  Points to spend: <span className="tabular-nums">{fmtCiu(points)}</span>
                </label>
                <span className="text-xs text-slate-600">
                  {SIM_CONFIG.discountRateCiuPerTry} CIU = 1 TRY · max {fmtCiu(SIM_CONFIG.discountMaxCiu)} (
                  {fmtTry(SIM_CONFIG.discountMaxCiu / SIM_CONFIG.discountRateCiuPerTry)}) & {SIM_CONFIG.discountMaxPercent}% cap
                </span>
              </div>
              <input
                id={sliderId}
                type="range"
                min={SIM_CONFIG.discountMinCiu}
                max={sliderMax}
                step={SIM_CONFIG.discountStepCiu}
                value={points}
                onChange={(e) => setRequested(Number(e.target.value))}
                aria-valuetext={fmtCiu(points)}
                className="mt-2 h-11 w-full accent-ciu"
              />
            </div>
          )}

          {tab === 'FULL_MEAL' && (
            <p className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
              <Pill tone="save">20% Loyalty Bonus!</Pill>
              Full meals cost {SIM_CONFIG.fullMealRateCiuPerTry} CIU per TRY instead of {SIM_CONFIG.discountRateCiuPerTry}.{' '}
              {fullMealsUsed} / {SIM_CONFIG.fullMealMonthlyLimit} used this month.
            </p>
          )}

          {tab === 'GREEN_RESCUE' && (
            <p className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
              <Pill tone="save" icon={<Leaf aria-hidden className="size-3.5" />}>
                +{SIM_CONFIG.foodRescueKgPerMeal} kg food rescued
              </Pill>
              End-of-service surplus at 50% points.{' '}
              {(venue.rescueWindows ?? []).length > 0
                ? `Rescue window ${(venue.rescueWindows ?? []).map(([a, b]) => `${fmtHour(a)}–${fmtHour(b)}`).join(', ')}.`
                : 'This venue has no rescue window.'}
            </p>
          )}

          {quote.ok && quote.data ? (
            <div className="rounded-xl border border-ink/10 bg-cream p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-slate-600">{venue.name}</p>
                <SimBadge />
              </div>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {fmtTry(price)} <span aria-hidden className="text-slate-500">→</span>
                <span className="sr-only">becomes</span> <span className="text-save-700">{fmtTry(quote.data.finalPriceTry)}</span>{' '}
                <span className="text-base font-medium text-slate-600">(−{fmtTry(quote.data.discountTry)})</span>
              </p>
              <p className="mt-1 text-sm text-slate-700">
                Uses {fmtCiu(quote.data.usedPoints)} of {fmtCiu(available)} available
                {quote.data.rescuedFoodKg > 0 && ` · rescues ${fmtNum(quote.data.rescuedFoodKg)} kg of food`}
              </p>
              {overBudget && (
                <p className="mt-2 text-sm font-medium text-alert-700">
                  {budgetTry === 0
                    ? 'Points-only budget: pick Full Meal or Green Rescue to pay 0 TRY.'
                    : `You'd pay ${fmtTry(quote.data.finalPriceTry)}, over your ${fmtTry(budgetTry)} budget.`}
                </p>
              )}
            </div>
          ) : (
            <ErrorCard code={quote.errorCode ?? 'NOT_AVAILABLE'} message={quote.errorMessage ?? 'This option is not available.'} />
          )}

          {blocked === 'closed' && (
            <p className="text-sm font-medium text-slate-700">
              {venue.name} is closed at {fmtHour(hour)}. Opens {fmtHour(venue.openHour)}.
            </p>
          )}
          {blocked === 'locked' && (
            <p className="text-sm font-medium text-alert-700">
              {venue.name} is a {venue.walkMinutes}-minute walk: too far for a {breakMinutes}-minute break. Try Faculty
              Canteens.
            </p>
          )}

          {problem && <ErrorCard code={problem.code} message={problem.message} />}

          <button type="button" className="btn btn-primary w-full sm:w-auto" disabled={!quote.ok || blocked !== null} onClick={create}>
            <QrCode aria-hidden className="size-4" />
            Create QR Voucher
          </button>
        </div>
      </div>

      {voucher && <VoucherModal voucher={voucher} onClose={() => setVoucherId(null)} />}
    </Card>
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
