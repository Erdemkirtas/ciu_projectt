import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Check, Receipt, RefreshCw, ScanLine, X } from 'lucide-react'
import type { RedemptionVoucher } from '../sim/types'
import { useSimStore } from '../sim/useSimStore'
import { cx, fmtCiu, fmtCountdown, fmtInt, fmtTry } from './format'
import { TYPE_LABEL } from './status'
import { ErrorCard, SimBadge } from './ui'

type ScanState = { kind: 'idle' } | { kind: 'scanning' } | { kind: 'error'; code: string; message: string }

/** The voucher at the till: QR, cashier scan, receipt. An expired QR renews the same order in one tap. */
export function VoucherModal({
  voucher,
  onClose,
  onRenewed,
}: {
  voucher: RedemptionVoucher
  onClose: () => void
  onRenewed?: (next: RedemptionVoucher) => void
}) {
  const createVoucher = useSimStore((s) => s.createVoucher)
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

  function renew() {
    // Settle the stale QR first so its points are no longer held, then issue the same order again.
    if (voucher.status === 'PENDING') confirmCashierVoucher(voucher.code)
    const r = createVoucher({
      venueId: voucher.venueId,
      mealPriceTry: voucher.originalPriceTry,
      redemptionType: voucher.redemptionType,
      requestedPoints: voucher.usedPoints,
    })
    if (r.ok && r.data) {
      setScan({ kind: 'idle' })
      onRenewed?.(r.data)
    } else setScan({ kind: 'error', code: r.errorCode ?? 'RENEW_FAILED', message: r.errorMessage ?? 'Could not renew the voucher.' })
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
                {scan.kind === 'scanning' ? 'Cashier is scanning…' : expired ? 'Expired. Renew it below.' : `Expires in ${fmtCountdown(left)}`}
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
              {expired ? (
                <button type="button" className="btn btn-primary w-full" onClick={renew}>
                  <RefreshCw aria-hidden className="size-4" />
                  Renew QR (same order)
                </button>
              ) : (
                <button type="button" className="btn btn-primary w-full" disabled={scan.kind === 'scanning'} onClick={cashierScan}>
                  <ScanLine aria-hidden className="size-4" />
                  Simulate Cashier Scan (POS)
                </button>
              )}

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
