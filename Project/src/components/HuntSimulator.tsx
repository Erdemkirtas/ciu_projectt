import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import {
  Building2,
  CircleCheck,
  Cpu,
  Hand,
  ImageUp,
  Lock,
  ScanLine,
  ShieldCheck,
  Timer,
  UserCheck,
  Zap,
} from 'lucide-react'
import { SIM_CONFIG } from '../sim/config'
import { simulateVisionVerify } from '../sim/mockAi'
import type { EnergyEvent, ReportMode, VisionResult, Zone } from '../sim/types'
import { useSimStore } from '../sim/useSimStore'
import { cx, fmtCountdown, fmtInt, fmtNum, fmtTry } from './format'
import { Card, CardHeader, ErrorCard, Pill, SimBadge } from './ui'
import type { Tone } from './ui'

type Problem = { code: string; message: string }
type Scan =
  | { state: 'idle' }
  | { state: 'scanning'; previewUrl: string | null }
  | { state: 'done'; previewUrl: string | null; result: VisionResult }

const SHUTDOWN_SECONDS = 60

const STATUS: Record<Zone['status'], { tone: Tone; label: string }> = {
  RED: { tone: 'danger', label: 'Red load' },
  YELLOW: { tone: 'alert', label: 'Yellow load' },
  GREEN: { tone: 'save', label: 'Green load' },
}

export function HuntSimulator() {
  const zones = useSimStore((s) => s.zones)
  const events = useSimStore((s) => s.events)
  const controls = useSimStore((s) => s.controls)
  const activeShutdownId = useSimStore((s) => s.activeSoftShutdownEventId)
  const submitReport = useSimStore((s) => s.submitReport)
  const confirmStaffFallback = useSimStore((s) => s.confirmStaffFallback)
  const overrideSoftShutdown = useSimStore((s) => s.overrideSoftShutdown)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [scan, setScan] = useState<Scan>({ state: 'idle' })
  const [cosigned, setCosigned] = useState(false)
  const [cleanExit, setCleanExit] = useState(false)
  const [lastEvent, setLastEvent] = useState<EnergyEvent | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const scanToken = useRef(0)

  const visible = zones.filter((z) => (controls.zoneMode === 'DORM' ? z.zoneType === 'DORM' : z.zoneType !== 'DORM'))
  const zone = visible.find((z) => z.id === selectedId) ?? null
  const quick = controls.breakMinutes < SIM_CONFIG.quickModeThresholdMinutes
  const hour = controls.simulatedHour
  const facultyClosed = (z: Zone) =>
    z.zoneType === 'FACULTY' && (hour < SIM_CONFIG.facultyOpenHour || hour >= SIM_CONFIG.facultyCloseHour)

  const shutdownEvent = events.find((e) => e.id === activeShutdownId && e.status === 'APPROVED') ?? null
  const shutdownLeft = shutdownEvent
    ? Math.min(SHUTDOWN_SECONDS, Math.max(0, SHUTDOWN_SECONDS - Math.floor((now - shutdownEvent.createdAt) / 1000)))
    : 0
  const pendingStaff = events.filter((e) => e.status === 'PENDING_STAFF' && e.userId === controls.activeUserId)

  useEffect(() => {
    if (!shutdownEvent) return
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [shutdownEvent])

  const previewUrl = scan.state === 'idle' ? null : scan.previewUrl
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  function selectZone(id: string) {
    scanToken.current++
    setSelectedId(id)
    setScan({ state: 'idle' })
    setProblem(null)
    setCosigned(false)
    setCleanExit(false)
  }

  async function runScan(source: string, preview: string | null) {
    if (!zone) return
    const token = ++scanToken.current
    setProblem(null)
    setLastEvent(null)
    setScan({ state: 'scanning', previewUrl: preview })
    const result = await simulateVisionVerify(source, zone.name)
    if (token !== scanToken.current) return
    setScan({ state: 'done', previewUrl: preview, result })
  }

  function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) void runScan(file.name, URL.createObjectURL(file))
  }

  function report(mode: ReportMode, visionResult?: VisionResult) {
    if (!zone) return
    const r = submitReport({ zoneId: zone.id, mode, cosigned: mode !== 'QUICK' && cosigned, visionResult })
    setNow(Date.now())
    if (r.ok && r.data) {
      setLastEvent(r.data)
      setProblem(null)
      setScan({ state: 'idle' })
      setCosigned(false)
      setCleanExit(false)
    } else {
      setLastEvent(null)
      setProblem({ code: r.errorCode ?? 'REPORT_FAILED', message: r.errorMessage ?? 'The report was not accepted.' })
    }
  }

  function confirmStaff(eventId: string) {
    const r = confirmStaffFallback(eventId)
    if (r.ok && r.data) {
      setLastEvent(r.data)
      setProblem(null)
    } else setProblem({ code: r.errorCode ?? 'CONFIRM_FAILED', message: r.errorMessage ?? 'Staff confirmation failed.' })
  }

  function cancelShutdown(eventId: string) {
    const r = overrideSoftShutdown(eventId)
    if (r.ok && r.data) {
      setLastEvent(r.data)
      setProblem(null)
    } else setProblem({ code: r.errorCode ?? 'OVERRIDE_FAILED', message: r.errorMessage ?? 'Could not cancel the shutdown.' })
  }

  const locked = zone ? (zone.isPrivateDormRoom ? 'privacy' : facultyClosed(zone) ? 'closed' : null) : null

  return (
    <Card labelledBy="hunt-title">
      <CardHeader
        id="hunt-title"
        icon={<Zap aria-hidden className="size-5" />}
        title="Ghost Energy Hunter"
        subtitle="Scan a room's QR code, prove it's empty, earn CIU points."
        right={
          <Pill tone={quick ? 'alert' : 'ciu'} icon={<Timer aria-hidden className="size-3.5" />}>
            {quick ? `Mode B · Quick Hunt ${SIM_CONFIG.quickModeMultiplier}x` : 'Mode A · Detailed 1.0x'}
          </Pill>
        }
      />

      <h3 className="mb-2 text-sm font-semibold text-slate-700">
        1. Pick a {controls.zoneMode === 'DORM' ? 'dorm' : 'faculty'} QR point
      </h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {visible.map((z) => {
          const closed = facultyClosed(z)
          const status = STATUS[z.status]
          return (
            <button
              key={z.id}
              type="button"
              aria-pressed={z.id === zone?.id}
              onClick={() => selectZone(z.id)}
              className={cx(
                'lift flex min-h-11 flex-col gap-2 rounded-xl border bg-white p-3 text-left',
                z.id === zone?.id ? 'border-ciu ring-2 ring-ciu/30' : 'border-ink/10',
              )}
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span className="font-mono text-xs text-slate-600">{z.code}</span>
                <Pill tone={status.tone}>
                  <span aria-hidden className={cx('size-1.5 rounded-full bg-current', z.status === 'RED' && 'pulse-dot')} />
                  {status.label}
                </Pill>
              </span>
              <span className="font-medium">{z.name}</span>
              <span className="text-sm text-slate-600 tabular-nums">
                {fmtNum(z.currentKw, 1)} kW now · {fmtNum(z.baselineKw, 1)} kW baseline
              </span>
              <span className="flex flex-wrap gap-1.5">
                {z.hasSmartBms ? (
                  <Pill tone="ciu" icon={<Cpu aria-hidden className="size-3.5" />}>
                    Smart BMS
                  </Pill>
                ) : (
                  <Pill tone="alert" icon={<Building2 aria-hidden className="size-3.5" />}>
                    Older Building (Staff Fallback)
                  </Pill>
                )}
                {closed && (
                  <Pill tone="neutral" icon={<Lock aria-hidden className="size-3.5" />}>
                    Faculty Closed (08:30–17:30)
                  </Pill>
                )}
                {z.isPrivateDormRoom && (
                  <Pill tone="danger" icon={<Lock aria-hidden className="size-3.5" />}>
                    Privacy Lock
                  </Pill>
                )}
              </span>
            </button>
          )
        })}
      </div>

      <div className="mt-5 space-y-4">
        {!zone && <p className="text-sm text-slate-600">Select a QR point above to start a report.</p>}

        {zone && locked === 'privacy' && (
          <div className="flex items-start gap-3 rounded-xl border border-danger/30 bg-danger-50 p-3 text-sm text-danger-700">
            <ShieldCheck aria-hidden className="mt-0.5 size-5 shrink-0" />
            <p>
              <strong className="font-semibold">Privacy Lock.</strong> {zone.name} is a private dorm room. Peer reporting
              is blocked, so nobody can photograph or flag it.
            </p>
          </div>
        )}

        {zone && locked === 'closed' && (
          <div className="flex items-start gap-3 rounded-xl border border-ink/15 bg-slate-50 p-3 text-sm text-slate-700">
            <Lock aria-hidden className="mt-0.5 size-5 shrink-0" />
            <p>
              <strong className="font-semibold">Faculty Closed (08:30–17:30).</strong> Building systems handle{' '}
              {zone.name} after hours. Reports open again at 08:30.
            </p>
          </div>
        )}

        {zone && !locked && quick && (
          <div className="rounded-xl border border-alert/35 bg-alert-50 p-4">
            <h3 className="text-sm font-semibold text-alert-700">2. Quick report for {zone.name}</h3>
            <p className="mt-1 text-sm text-alert-700">
              Your break is under {SIM_CONFIG.quickModeThresholdMinutes} minutes, so the photo step is skipped.
            </p>
            <button type="button" className="btn btn-primary mt-3 w-full sm:w-auto" onClick={() => report('QUICK')}>
              <Zap aria-hidden className="size-4" />
              3-Second Quick Report ({SIM_CONFIG.quickModeMultiplier}x)
            </button>
          </div>
        )}

        {zone && !locked && !quick && (
          <div className="space-y-4">
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-700">2. Photo proof for {zone.name}</h3>
              <div className="relative h-52 overflow-hidden rounded-xl sm:h-60 border border-ink/10 bg-ink">
                {previewUrl ? (
                  <img src={previewUrl} alt={`Uploaded photo of ${zone.name}`} className="size-full object-cover" />
                ) : (
                  <div className="grid size-full place-items-center bg-[linear-gradient(transparent_23px,rgb(255_255_255/0.06)_24px),linear-gradient(90deg,transparent_23px,rgb(255_255_255/0.06)_24px)] bg-[size:24px_24px] text-white/80">
                    <div className="flex flex-col items-center gap-2 text-sm">
                      <ScanLine aria-hidden className="size-8 text-neon" />
                      {scan.state === 'idle' ? 'No photo yet' : 'Sample: empty classroom'}
                    </div>
                  </div>
                )}
                {scan.state === 'scanning' && (
                  <>
                    <div aria-hidden className="scan-line absolute inset-x-0 h-[3px] bg-neon shadow-[0_0_18px_4px_rgb(23_255_116/0.6)]" />
                    <p role="status" className="absolute bottom-3 left-3 rounded-md bg-ink/80 px-2 py-1 text-xs font-medium text-white">
                      Vision AI scanning…
                    </p>
                  </>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={scan.state === 'scanning'}
                  onClick={() => void runScan('sample-empty-classroom.jpg', null)}
                >
                  <ScanLine aria-hidden className="size-4" />
                  Load Sample Empty Classroom Photo
                </button>
                <label className="btn btn-secondary cursor-pointer focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ciu">
                  <ImageUp aria-hidden className="size-4" />
                  Upload photo
                  <input type="file" accept="image/*" className="sr-only" onChange={onFile} disabled={scan.state === 'scanning'} />
                </label>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={scan.state === 'scanning'}
                  onClick={() => void runScan('sample-occupied-room.jpg', null)}
                >
                  Try an occupied room
                </button>
              </div>
            </div>

            {scan.state === 'done' && (
              <div
                className={cx(
                  'rounded-xl border p-4',
                  scan.result.isWasted ? 'border-save/35 bg-save-50' : 'border-danger/30 bg-danger-50',
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className={cx('text-sm font-semibold', scan.result.isWasted ? 'text-save-700' : 'text-danger-700')}>
                    Vision AI: {scan.result.isWasted ? 'empty room, energy wasted' : 'room in use'}
                  </h3>
                  <SimBadge />
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-slate-600">Confidence</dt>
                    <dd className="font-semibold tabular-nums">{Math.round(scan.result.confidence * 100)}%</dd>
                  </div>
                  <div>
                    <dt className="text-slate-600">Estimated waste</dt>
                    <dd className="font-semibold tabular-nums">{fmtNum(scan.result.estimatedKwh)} kWh</dd>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <dt className="text-slate-600">Detected</dt>
                    <dd className="font-semibold">{scan.result.detectedDevices.join(', ')}</dd>
                  </div>
                </dl>
                <p className="mt-2 text-sm text-slate-700">{scan.result.reason}</p>
              </div>
            )}

            <fieldset className="space-y-2">
              <legend className="mb-1 text-sm font-semibold text-slate-700">3. Bonuses</legend>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-ink/10 bg-white px-3 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-ciu"
                  checked={cosigned}
                  onChange={(e) => setCosigned(e.target.checked)}
                />
                <UserCheck aria-hidden className="size-4 text-ciu" />
                Peer Co-Sign (+{SIM_CONFIG.peerCosignPoints} CIU)
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-ink/10 bg-white px-3 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-ciu"
                  checked={cleanExit}
                  onChange={(e) => setCleanExit(e.target.checked)}
                />
                <CircleCheck aria-hidden className="size-4 text-ciu" />
                Clean Exit (0–15 min post-class, +{SIM_CONFIG.cleanExitPoints} CIU)
              </label>
            </fieldset>

            <button
              type="button"
              className="btn btn-primary w-full sm:w-auto"
              disabled={scan.state !== 'done'}
              onClick={() => scan.state === 'done' && report(cleanExit ? 'CLEAN_EXIT' : 'DETAILED', scan.result)}
            >
              Submit Report
            </button>
          </div>
        )}

        {problem && <ErrorCard code={problem.code} message={problem.message} />}

        {shutdownEvent && shutdownLeft > 0 && (
          <div role="status" className="rounded-xl border border-ciu/30 bg-ciu-50 p-4">
            <p className="text-sm font-semibold text-ciu-700">
              Soft shutdown of {shutdownEvent.zoneName} in{' '}
              <span className="font-mono tabular-nums">{fmtCountdown(shutdownLeft)}</span>
            </p>
            <p className="mt-1 text-sm text-ciu-700">Lights and AC dim first, so anyone inside has time to react.</p>
            <button type="button" className="btn btn-secondary mt-3" onClick={() => cancelShutdown(shutdownEvent.id)}>
              <Hand aria-hidden className="size-4" />
              Someone studying inside? Cancel shutdown
            </button>
          </div>
        )}

        {lastEvent && <EventResult event={lastEvent} />}

        {pendingStaff.length > 0 && (
          <div className="rounded-xl border border-alert/35 bg-alert-50 p-4">
            <h3 className="text-sm font-semibold text-alert-700">Waiting for floor staff</h3>
            <p className="mt-1 text-sm text-alert-700">
              Older buildings have no smart BMS, so a staff member checks the room. You lose no points.
            </p>
            <ul className="mt-3 space-y-2">
              {pendingStaff.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-3 text-sm">
                  <span>
                    <span className="font-medium">{e.zoneName}</span>{' '}
                    <span className="text-slate-600">· +{fmtInt(e.pointsAwarded)} CIU on confirm</span>
                  </span>
                  <button type="button" className="btn btn-secondary" onClick={() => confirmStaff(e.id)}>
                    Simulate Floor Staff Confirm (Full 1.0x Points)
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  )
}

function EventResult({ event }: { event: EnergyEvent }) {
  if (event.status === 'OVERRIDDEN') {
    return (
      <div role="status" className="rounded-xl border border-ink/15 bg-slate-50 p-4 text-sm text-slate-700">
        <p className="font-semibold">Shutdown cancelled for {event.zoneName}.</p>
        <p className="mt-1">Someone was inside, so the {fmtInt(event.pointsAwarded)} CIU were reversed in the ledger.</p>
      </div>
    )
  }
  if (event.status === 'PENDING_STAFF') {
    return (
      <div role="status" className="rounded-xl border border-alert/35 bg-white p-4 text-sm text-alert-700">
        <p className="font-semibold">Report sent for {event.zoneName}.</p>
        <p className="mt-1">Floor staff will confirm it. Points arrive in full once they do.</p>
      </div>
    )
  }
  return (
    <div role="status" className="rounded-xl border border-save/35 bg-save-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-semibold text-save-700">
          <CircleCheck aria-hidden className="size-5" />
          Approved · +{fmtInt(event.pointsAwarded)} CIU
        </p>
        <SimBadge />
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-slate-600">Energy saved</dt>
          <dd className="font-semibold tabular-nums">{fmtNum(event.estimatedKwh)} kWh</dd>
        </div>
        <div>
          <dt className="text-slate-600">CO2 avoided</dt>
          <dd className="font-semibold tabular-nums">{fmtNum(event.savedCo2Kg)} kg</dd>
        </div>
        <div>
          <dt className="text-slate-600">CIU saves</dt>
          <dd className="font-semibold tabular-nums">{fmtTry(event.universitySavedTry)}</dd>
        </div>
        <div>
          <dt className="text-slate-600">Multiplier</dt>
          <dd className="font-semibold tabular-nums">{event.multiplier}x</dd>
        </div>
      </dl>
      <p className="mt-2 text-xs text-slate-600">
        At {SIM_CONFIG.tariffTryPerKwh.toFixed(2)} TRY/kWh and {SIM_CONFIG.co2KgPerKwh} kg CO2/kWh <SimBadge className="ml-1" />
      </p>
    </div>
  )
}
