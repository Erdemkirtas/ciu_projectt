import { useEffect, useId, useRef, useState } from 'react'
import { Clock, QrCode, X } from 'lucide-react'
import { SIM_CONFIG } from '../sim/config'
import { calculateRedemption, isVenueOpen, isVenueReachable } from '../sim/engine'
import type { RedemptionType, Venue } from '../sim/types'
import { useSimStore } from '../sim/useSimStore'
import { fmtCiu, fmtHour, fmtTry } from './format'
import { TYPE_LABEL } from './status'
import { ErrorCard, SimBadge } from './ui'
import { VoucherModal } from './VoucherModal'

type Option = { venue: Venue; type: RedemptionType; quote: ReturnType<typeof calculateRedemption>; points: number }

const TYPES: RedemptionType[] = ['FULL_MEAL', 'GREEN_RESCUE', 'DISCOUNT']

/** One tap from anywhere: show the live voucher, or build the cheapest one possible right now. */
export function QrSheet({ onClose }: { onClose: () => void }) {
  const venues = useSimStore((s) => s.venues)
  const vouchers = useSimStore((s) => s.vouchers)
  const controls = useSimStore((s) => s.controls)
  const balance = useSimStore((s) => s.getUserBalance(s.controls.activeUserId))
  const fullMealsUsed = useSimStore((s) => s.getMonthlyFullMealsUsed(s.controls.activeUserId))
  const createVoucher = useSimStore((s) => s.createVoucher)
  const { simulatedHour: hour, breakMinutes, activeUserId } = controls

  const pending = vouchers.filter((v) => v.userId === activeUserId && v.status === 'PENDING')
  const [voucherId, setVoucherId] = useState<string | null>(() => pending.at(-1)?.id ?? null)
  const [problem, setProblem] = useState<{ code: string; message: string } | null>(null)
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  const voucher = vouchers.find((v) => v.id === voucherId) ?? null

  useEffect(() => {
    if (voucher) return
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [voucher])

  if (voucher) {
    return <VoucherModal key={voucher.id} voucher={voucher} onClose={onClose} onRenewed={(v) => setVoucherId(v.id)} />
  }

  const available = balance - pending.reduce((s, v) => s + v.usedPoints, 0)
  const step = SIM_CONFIG.discountStepCiu
  const reachable = venues.filter((v) => isVenueOpen(v, hour) && isVenueReachable(v, breakMinutes))
  const options: Option[] = []
  const reasons: string[] = []
  for (const venue of reachable) {
    const price = venue.avgPriceTry
    const cap = Math.floor((((price * SIM_CONFIG.discountMaxPercent) / 100) * SIM_CONFIG.discountRateCiuPerTry) / step) * step
    const points = Math.max(SIM_CONFIG.discountMinCiu, Math.min(SIM_CONFIG.discountMaxCiu, cap, Math.floor(available / step) * step))
    const quotes = TYPES.map((type) => ({
      venue,
      type,
      points,
      quote: calculateRedemption({
        venue,
        mealPriceTry: price,
        redemptionType: type,
        requestedPoints: points,
        availablePoints: available,
        fullMealsUsed,
        hour,
      }),
    }))
    const ok = quotes.filter((q) => q.quote.ok && q.quote.data)
    ok.sort((a, b) => (a.quote.data?.finalPriceTry ?? 0) - (b.quote.data?.finalPriceTry ?? 0))
    if (ok[0]) options.push(ok[0])
    else if (quotes[2]?.quote.errorMessage) reasons.push(`${venue.name}: ${quotes[2].quote.errorMessage}`)
  }

  function create(o: Option) {
    const r = createVoucher({ venueId: o.venue.id, mealPriceTry: o.venue.avgPriceTry, redemptionType: o.type, requestedPoints: o.points })
    if (r.ok && r.data) {
      setProblem(null)
      setVoucherId(r.data.id)
    } else setProblem({ code: r.errorCode ?? 'VOUCHER_FAILED', message: r.errorMessage ?? 'Could not create the voucher.' })
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[min(100%-2rem,28rem)] overflow-hidden rounded-2xl bg-white p-0 text-ink shadow-2xl backdrop:bg-[#2a0710]/60 backdrop:backdrop-blur-sm"
    >
      <div className="max-h-[92dvh] overflow-y-auto">
        <div className="brand-surface flex items-start justify-between gap-3 px-5 pt-5 pb-4">
          <div>
            <p className="text-xs font-medium tracking-wide text-white/80 uppercase">
              {fmtHour(hour)} · {breakMinutes}-min break
            </p>
            <h2 id={titleId} className="text-lg font-semibold">
              Pay with QR
            </h2>
            <p className="text-sm text-white/85">The cheapest way to eat right now, one tap to a voucher.</p>
          </div>
          <button
            type="button"
            className="btn size-9 min-h-9 bg-white/10 px-0 text-white ring-1 ring-white/20 hover:bg-white/20"
            aria-label="Close"
            onClick={() => ref.current?.close()}
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>

        <div className="space-y-3 p-5">
          {options.length > 0 ? (
            <>
              <ul className="space-y-2">
                {options.map((o) => (
                  <li key={o.venue.id} className="flex items-center gap-3 rounded-xl border border-zinc-200 p-3">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{o.venue.name}</span>
                      <span className="block text-xs text-zinc-500">
                        {TYPE_LABEL[o.type]} · {o.venue.walkMinutes} min walk
                      </span>
                      {o.quote.data && (
                        <span className="mt-1 block text-sm tabular-nums">
                          Pay <span className="font-semibold text-ciu">{fmtTry(o.quote.data.finalPriceTry)}</span> +{' '}
                          {fmtCiu(o.quote.data.usedPoints)}
                        </span>
                      )}
                    </span>
                    <button type="button" className="btn btn-primary shrink-0" onClick={() => create(o)}>
                      <QrCode aria-hidden className="size-4" />
                      Create QR
                    </button>
                  </li>
                ))}
              </ul>
              <p className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                Balance {fmtCiu(balance)} · prices are averages <SimBadge />
              </p>
            </>
          ) : (
            <div className="flex gap-3 rounded-xl border border-alert/25 bg-alert-50 p-4 text-sm text-alert-700">
              <Clock aria-hidden className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-semibold">No voucher possible right now</p>
                {reachable.length === 0 ? (
                  <p className="mt-0.5">
                    Nothing is open and within reach at {fmtHour(hour)} with a {breakMinutes}-min break. Change the time or
                    break in the demo scenario.
                  </p>
                ) : (
                  <ul className="mt-0.5 space-y-0.5">
                    {reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                )}
                <p className="mt-1">Report a wasted room to earn {SIM_CONFIG.basePoints.facultyEmptyRoom} CIU.</p>
              </div>
            </div>
          )}
          {problem && <ErrorCard code={problem.code} message={problem.message} />}
        </div>
      </div>
    </dialog>
  )
}
