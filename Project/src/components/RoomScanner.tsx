import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Camera, CircleCheck, Clock, Lock, Power, ScanLine, ShieldCheck, X } from 'lucide-react'
import { SIM_CONFIG } from '../sim/config'
import { evaluateReport } from '../sim/engine'
import type { EnergyEvent, Zone } from '../sim/types'
import { useSimStore } from '../sim/useSimStore'
import { CountUp } from './CountUp'
import { cx, fmtNum, fmtTry } from './format'
import { ZONE_STATUS } from './status'
import { ErrorCard, SimBadge, Status } from './ui'

type Step =
  | { kind: 'aim' }
  | { kind: 'scanning'; zone: Zone }
  | { kind: 'found'; zoneId: string; at: number }
  | { kind: 'done'; event: EnergyEvent }

const roomPayload = (z: Zone) => `ciu-ecopulse:room:${z.code}`

/** Scan the QR on a room's door, say you switched it off, get the points. */
export function RoomScanner({ onClose, onPhotoReport }: { onClose: () => void; onPhotoReport: (zoneId: string) => void }) {
  const zones = useSimStore((s) => s.zones)
  const controls = useSimStore((s) => s.controls)
  const weeklyEarned = useSimStore((s) => s.getWeeklyEarned(s.controls.activeUserId))
  const submitReport = useSimStore((s) => s.submitReport)
  const ref = useRef<HTMLDialogElement>(null)
  const timer = useRef<number | null>(null)
  const [step, setStep] = useState<Step>({ kind: 'aim' })
  const [code, setCode] = useState('')
  const [problem, setProblem] = useState<{ code: string; message: string } | null>(null)
  const titleId = useId()
  const codeId = useId()

  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    return () => {
      if (timer.current) window.clearTimeout(timer.current)
    }
  }, [])

  const quick = controls.breakMinutes < SIM_CONFIG.quickModeThresholdMinutes

  function scan(zone: Zone) {
    setProblem(null)
    setStep({ kind: 'scanning', zone })
    timer.current = window.setTimeout(() => setStep({ kind: 'found', zoneId: zone.id, at: Date.now() }), 1100)
  }

  function onManual(e: FormEvent) {
    e.preventDefault()
    const wanted = code.trim().toUpperCase().replace(/^CIU-ECOPULSE:ROOM:/, '')
    const zone = zones.find((z) => z.code.toUpperCase() === wanted)
    if (zone) scan(zone)
    else setProblem({ code: 'ROOM_NOT_FOUND', message: `No room has the code ${wanted || 'you typed'}. Check the sticker on the door.` })
  }

  const found = step.kind === 'found' ? (zones.find((z) => z.id === step.zoneId) ?? null) : null
  const preview =
    found && step.kind === 'found'
      ? evaluateReport({
          zone: found,
          userId: controls.activeUserId,
          mode: quick ? 'QUICK' : 'DETAILED',
          cosigned: false,
          campusState: controls.campusState,
          simulatedHour: controls.simulatedHour,
          breakMinutes: controls.breakMinutes,
          weeklyEarned,
          now: step.at,
        })
      : null

  function switchedOff() {
    if (!found) return
    const r = submitReport({ zoneId: found.id, mode: quick ? 'QUICK' : 'DETAILED', cosigned: false })
    if (r.ok && r.data) {
      setProblem(null)
      setStep({ kind: 'done', event: r.data })
    } else setProblem({ code: r.errorCode ?? 'REPORT_FAILED', message: r.errorMessage ?? 'The report was not accepted.' })
  }

  const close = () => ref.current?.close()
  const scanningZone = step.kind === 'scanning' ? step.zone : null

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[min(100%-1.5rem,30rem)] overflow-hidden rounded-2xl bg-white p-0 text-ink shadow-2xl backdrop:bg-[#2a0710]/60 backdrop:backdrop-blur-sm"
    >
      <div className="max-h-[92dvh] overflow-y-auto">
        <div className="brand-surface flex items-start justify-between gap-3 px-5 pt-5 pb-4">
          <div>
            <p className="text-xs font-medium tracking-wide text-white/80 uppercase">Room QR</p>
            <h2 id={titleId} className="text-lg font-semibold">
              {step.kind === 'done' ? 'Thanks for switching it off' : 'Scan the QR on the door'}
            </h2>
            <p className="text-sm text-white/85">Switch off what is left on, scan the room, earn points.</p>
          </div>
          <button
            type="button"
            className="btn size-9 min-h-9 bg-white/10 px-0 text-white ring-1 ring-white/20 hover:bg-white/20"
            aria-label="Close scanner"
            onClick={close}
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>

        {(step.kind === 'aim' || step.kind === 'scanning') && (
          <div className="space-y-4 p-5">
            <div className="relative mx-auto grid aspect-square w-full max-w-64 place-items-center overflow-hidden rounded-2xl bg-[#1c0a10]">
              {scanningZone ? (
                <div className="rounded-lg bg-white p-2">
                  <QRCodeSVG value={roomPayload(scanningZone)} size={140} level="M" fgColor="#1c0a10" marginSize={0} />
                </div>
              ) : (
                <span className="flex flex-col items-center gap-2 px-6 text-center text-sm text-white/80">
                  <Camera aria-hidden className="size-7 text-white/60" />
                  Point the camera at the sticker next to the door
                </span>
              )}
              {[
                'top-3 left-3 border-t-[3px] border-l-[3px] rounded-tl-lg',
                'top-3 right-3 border-t-[3px] border-r-[3px] rounded-tr-lg',
                'bottom-3 left-3 border-b-[3px] border-l-[3px] rounded-bl-lg',
                'bottom-3 right-3 border-b-[3px] border-r-[3px] rounded-br-lg',
              ].map((c) => (
                <span key={c} aria-hidden className={cx('absolute size-8 border-ember', c)} />
              ))}
              <div aria-hidden className="scan-line absolute inset-x-6 h-0.5 bg-ember shadow-[0_0_14px_3px_rgb(241_90_36/0.7)]" />
              {scanningZone && (
                <p role="status" className="absolute bottom-4 rounded-md bg-white px-2 py-1 text-xs font-medium shadow">
                  Reading {scanningZone.code}…
                </p>
              )}
            </div>

            <div>
              <p className="mb-2 text-xs font-medium tracking-wide text-zinc-500 uppercase">Demo: tap a door sticker to scan it</p>
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {zones.map((z) => (
                  <li key={z.id}>
                    <button
                      type="button"
                      disabled={step.kind === 'scanning'}
                      onClick={() => scan(z)}
                      aria-label={`Scan the door QR of ${z.name}`}
                      className="flex w-full flex-col items-center gap-1 rounded-lg border border-zinc-200 p-2 transition hover:-translate-y-0.5 hover:border-ciu/40 disabled:opacity-50"
                    >
                      <QRCodeSVG value={roomPayload(z)} size={48} level="L" fgColor="#1c0a10" marginSize={0} aria-hidden />
                      <span className="font-mono text-[11px] text-zinc-600">{z.code}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <form onSubmit={onManual} className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <label htmlFor={codeId} className="mb-1 block text-xs font-medium text-zinc-500">
                  Camera not working? Type the code on the sticker
                </label>
                <input
                  id={codeId}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="ENG-A104"
                  autoComplete="off"
                  className="field w-full font-mono uppercase"
                />
              </div>
              <button type="submit" className="btn btn-secondary" disabled={step.kind === 'scanning'}>
                Find room
              </button>
            </form>
            {problem && <ErrorCard code={problem.code} message={problem.message} />}
          </div>
        )}

        {found && (
          <div className="space-y-4 p-5">
            <div className="rounded-xl border border-zinc-200 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-xs text-zinc-500">QR {found.code}</p>
                  <p className="font-semibold">{found.name}</p>
                </div>
                {found.isPrivateDormRoom ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600">
                    <Lock aria-hidden className="size-3.5" /> Locked
                  </span>
                ) : (
                  <Status tone={ZONE_STATUS[found.status].tone}>{ZONE_STATUS[found.status].label}</Status>
                )}
              </div>
              <p className="mt-2 text-sm text-zinc-500 tabular-nums">
                {fmtNum(Math.max(0, found.currentKw - found.baselineKw), 1)} kW over normal ·{' '}
                {found.hasSmartBms ? 'Smart BMS confirms it' : 'Older building, floor staff confirm it'} <SimBadge className="ml-1 align-middle" />
              </p>
            </div>

            {found.isPrivateDormRoom ? (
              <div className="flex gap-3 rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-700">
                <ShieldCheck aria-hidden className="size-5 shrink-0 text-ciu" />
                <p>
                  <span className="font-semibold text-ink">Privacy Lock.</span> This is a student's private room. Its QR cannot be
                  used to report it.
                </p>
              </div>
            ) : preview && !preview.ok ? (
              <div className="flex gap-3 rounded-lg border border-alert/25 bg-alert-50 p-4 text-sm text-alert-700">
                <Clock aria-hidden className="mt-0.5 size-4 shrink-0" />
                <p>
                  <span className="font-semibold">Not possible right now.</span> {preview.errorMessage}
                </p>
              </div>
            ) : (
              <div className="grid gap-2">
                <button type="button" className="btn btn-primary min-h-12 justify-between px-4" onClick={switchedOff}>
                  <span className="flex items-center gap-2">
                    <Power aria-hidden className="size-4" />I switched it off
                  </span>
                  <span className="tabular-nums">+{preview?.data?.pointsAwarded ?? 0} CIU</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary min-h-12 justify-between px-4"
                  onClick={() => {
                    onPhotoReport(found.id)
                    close()
                  }}
                >
                  <span className="flex items-center gap-2">
                    <Camera aria-hidden className="size-4" />
                    Prove it with a photo
                  </span>
                  <span className="text-xs text-zinc-500">AI check</span>
                </button>
                <p className="text-xs text-zinc-500">
                  {quick
                    ? `Short break: quick report at ${SIM_CONFIG.quickModeMultiplier}x points.`
                    : found.hasSmartBms
                      ? 'The building system confirms it and the points land right away.'
                      : 'Older building: floor staff confirm it, then the points land.'}
                </p>
              </div>
            )}

            {problem && <ErrorCard code={problem.code} message={problem.message} />}
            <button type="button" className="btn btn-secondary w-full" onClick={() => setStep({ kind: 'aim' })}>
              <ScanLine aria-hidden className="size-4" />
              Scan a different room
            </button>
          </div>
        )}

        {step.kind === 'done' && (
          <div className="space-y-4 p-5 text-center">
            <span className="relative mx-auto grid size-16 place-items-center">
              <span aria-hidden className="ring-burst absolute inset-0 rounded-full bg-save/30" />
              <span className="pop relative grid size-16 place-items-center rounded-full bg-save text-white">
                <CircleCheck aria-hidden className="size-8" />
              </span>
            </span>
            <div>
              <p className="pop text-4xl font-semibold tracking-tight text-save-700">
                +<CountUp value={step.event.pointsAwarded} /> <span className="text-lg font-medium">CIU</span>
              </p>
              <p className="mt-1 font-medium">{step.event.zoneName}</p>
              <p className="mt-1 text-sm text-zinc-500">
                {step.event.status === 'PENDING_STAFF'
                  ? 'Older building: floor staff confirm it, then the points land.'
                  : 'Confirmed by the building system. The room is powering down.'}
              </p>
            </div>
            <p className="flex flex-wrap items-center justify-center gap-2 text-sm text-zinc-500">
              Saves {fmtNum(step.event.estimatedKwh)} kWh and {fmtTry(step.event.universitySavedTry)} for CIU <SimBadge />
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-secondary" onClick={() => setStep({ kind: 'aim' })}>
                Scan another room
              </button>
              <button type="button" className="btn btn-primary" onClick={close}>
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  )
}
