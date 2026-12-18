import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { ArrowLeft, Building2, Camera, CircleCheck, Cpu, Hand, ImageUp, Lock, ScanLine, ShieldCheck, UserCheck, Zap } from 'lucide-react'
import { SIM_CONFIG } from '../sim/config'
import { evaluateReport } from '../sim/engine'
import { simulateVisionVerify } from '../sim/mockAi'
import type { EnergyEvent, ReportMode, VisionResult, Zone } from '../sim/types'
import { useSimStore } from '../sim/useSimStore'
import { cx, fmtCountdown, fmtInt, fmtNum, fmtTry } from './format'
import { ErrorCard, Pill, SimBadge } from './ui'
import type { Tone } from './ui'

type Problem = { code: string; message: string }
type Scan =
  | { state: 'idle' }
  | { state: 'scanning'; previewUrl: string | null }
  | { state: 'done'; previewUrl: string | null; result: VisionResult }

const SHUTDOWN_SECONDS = 60

const STATUS: Record<Zone['status'], { tone: Tone; label: string }> = {
  RED: { tone: 'danger', label: 'High waste' },
  YELLOW: { tone: 'alert', label: 'Some waste' },
  GREEN: { tone: 'save', label: 'Normal' },
}

function WasteMeter({ zone }: { zone: Zone }) {
  const max = Math.max(zone.currentKw, zone.baselineKw, 1)
  const excess = Math.max(0, zone.currentKw - zone.baselineKw)
  return (
    <div>
      <div className="flex h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden>
        <div className="h-full bg-slate-400" style={{ width: `${(Math.min(zone.currentKw, zone.baselineKw) / max) * 100}%` }} />
        <div
          className={cx('h-full', zone.status === 'RED' ? 'bg-danger' : zone.status === 'YELLOW' ? 'bg-alert' : 'bg-save')}
          style={{ width: `${(excess / max) * 100}%` }}
        />
      </div>
      <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
        {excess > 0.5 ? (
          <>
            <strong className="font-semibold text-ink">{fmtNum(excess, 1)} kW wasted</strong> · using {fmtNum(zone.currentKw, 1)},
            normal {fmtNum(zone.baselineKw, 1)}
          </>
        ) : (
          <>Using {fmtNum(zone.currentKw, 1)} kW, about normal</>
        )}
      </p>
    </div>
  )
}

export function HuntSimulator() {
  const zones = useSimStore((s) => s.zones)
  const events = useSimStore((s) => s.events)
  const controls = useSimStore((s) => s.controls)
  const activeShutdownId = useSimStore((s) => s.activeSoftShutdownEventId)
  const weeklyEarned = useSimStore((s) => s.getWeeklyEarned(s.controls.activeUserId))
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
  const topRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (lastEvent && !selectedId) topRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [lastEvent, selectedId])

  const visible = zones
    .filter((z) => (controls.zoneMode === 'DORM' ? z.zoneType === 'DORM' : z.zoneType !== 'DORM'))
    .sort((a, b) => b.currentKw - b.baselineKw - (a.currentKw - a.baselineKw))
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

  function openZone(id: string | null) {
    scanToken.current++
    setSelectedId(id)
    setScan({ state: 'idle' })
    setProblem(null)
    setCosigned(false)
    setCleanExit(false)
    if (id) setLastEvent(null)
  }

  async function runScan(source: string, preview: string | null) {
    if (!zone) return
    const token = ++scanToken.current
    setProblem(null)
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
      openZone(null)
      setLastEvent(r.data)
    } else {
      setProblem({ code: r.errorCode ?? 'REPORT_FAILED', message: r.errorMessage ?? 'The report was not accepted.' })
    }
  }

  function handle(r: { ok: boolean; data?: EnergyEvent; errorCode?: string; errorMessage?: string }) {
    if (r.ok && r.data) {
      setLastEvent(r.data)
      setProblem(null)
    } else setProblem({ code: r.errorCode ?? 'ACTION_FAILED', message: r.errorMessage ?? 'That did not work.' })
  }

  const locked = zone ? (zone.isPrivateDormRoom ? 'privacy' : facultyClosed(zone) ? 'closed' : null) : null
  const mode: ReportMode = quick ? 'QUICK' : cleanExit ? 'CLEAN_EXIT' : 'DETAILED'
  const preview =
    zone && !locked && (quick || scan.state === 'done')
      ? evaluateReport({
          zone,
          mode,
          cosigned: !quick && cosigned,
          controls,
          weeklyEarned,
          now,
          visionResult: scan.state === 'done' ? scan.result : undefined,
        })
      : null

  const banners = (
    <>
      {shutdownEvent && shutdownLeft > 0 && (
        <div role="status" className="rounded-2xl bg-ink p-4 text-white">
          <p className="text-sm font-semibold">
            Powering down {shutdownEvent.zoneName} in{' '}
            <span className="font-mono text-neon tabular-nums">{fmtCountdown(shutdownLeft)}</span>
          </p>
          <p className="mt-1 text-xs text-white/80">Lights dim first, so anyone inside has time to stop it.</p>
          <button
            type="button"
            className="btn mt-3 w-full bg-white text-ink hover:bg-ciu-50"
            onClick={() => handle(overrideSoftShutdown(shutdownEvent.id))}
          >
            <Hand aria-hidden className="size-4" />
            Someone studying inside? Cancel shutdown
          </button>
        </div>
      )}
      {lastEvent && <EventResult event={lastEvent} />}
      {pendingStaff.map((e) => (
        <div key={e.id} className="rounded-2xl border border-alert/35 bg-alert-50 p-4">
          <p className="text-sm font-semibold text-alert-700">Waiting for floor staff · {e.zoneName}</p>
          <p className="mt-1 text-xs text-alert-700">
            This older building has no smart system, so a staff member checks the room. You still get +
            {fmtInt(e.pointsAwarded)} CIU.
          </p>
          <button type="button" className="btn btn-secondary mt-3 w-full" onClick={() => handle(confirmStaffFallback(e.id))}>
            Simulate Floor Staff Confirm (Full 1.0x Points)
          </button>
        </div>
      ))}
    </>
  )

  if (!zone) {
    return (
      <div ref={topRef} className="scroll-mt-4 space-y-4 p-4">
        <div>
          <h2 className="text-xl font-semibold">Find wasted energy</h2>
          <p className="text-sm text-slate-600">
            Spot an empty room with lights or AC on, report it, earn points.{' '}
            {quick ? `Quick mode: one tap, ${SIM_CONFIG.quickModeMultiplier}x points.` : 'Detailed mode: photo + AI, full points.'}
          </p>
        </div>
        {banners}
        {problem && <ErrorCard code={problem.code} message={problem.message} />}
        <ul className="space-y-3">
          {visible.map((z) => {
            const closed = facultyClosed(z)
            const status = STATUS[z.status]
            return (
              <li key={z.id}>
                <button
                  type="button"
                  onClick={() => openZone(z.id)}
                  className="lift w-full rounded-2xl border border-ink/10 bg-white p-4 text-left"
                >
                  <span className="flex items-start justify-between gap-2">
                    <span>
                      <span className="block font-semibold">{z.name}</span>
                      <span className="block font-mono text-xs text-slate-600">QR {z.code}</span>
                    </span>
                    <Pill tone={status.tone}>{status.label}</Pill>
                  </span>
                  <span className="mt-3 block">
                    <WasteMeter zone={z} />
                  </span>
                  <span className="mt-3 flex flex-wrap gap-1.5">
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
              </li>
            )
          })}
        </ul>
      </div>
    )
  }

  return (
    <div className="space-y-4 p-4">
      <button type="button" className="btn btn-secondary -ml-1 min-h-10 px-3" onClick={() => openZone(null)}>
        <ArrowLeft aria-hidden className="size-4" /> All rooms
      </button>

      <div className="rounded-2xl border border-ink/10 bg-white p-4">
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-lg leading-snug font-semibold">{zone.name}</h2>
          <Pill tone={STATUS[zone.status].tone}>{STATUS[zone.status].label}</Pill>
        </div>
        <div className="mt-3">
          <WasteMeter zone={zone} />
        </div>
      </div>

      {locked === 'privacy' && (
        <div className="flex gap-3 rounded-2xl border border-danger/30 bg-danger-50 p-4 text-sm text-danger-700">
          <ShieldCheck aria-hidden className="size-5 shrink-0" />
          <p>
            <strong className="font-semibold">Privacy Lock.</strong> This is someone's private dorm room. Nobody can
            photograph or report it.
          </p>
        </div>
      )}

      {locked === 'closed' && (
        <div className="flex gap-3 rounded-2xl border border-ink/15 bg-slate-50 p-4 text-sm text-slate-700">
          <Lock aria-hidden className="size-5 shrink-0" />
          <p>
            <strong className="font-semibold">Faculty Closed (08:30–17:30).</strong> The building's own system takes
            over at night. Come back at 08:30.
          </p>
        </div>
      )}

      {!locked && quick && (
        <div className="rounded-2xl border border-alert/35 bg-alert-50 p-4">
          <p className="text-sm font-semibold text-alert-700">Short break: no photo needed</p>
          <p className="mt-1 text-xs text-alert-700">Tap once and go. Points are {SIM_CONFIG.quickModeMultiplier}x.</p>
          <button type="button" className="btn btn-primary mt-3 w-full" onClick={() => report('QUICK')}>
            <Zap aria-hidden className="size-4" />
            3-Second Quick Report ({SIM_CONFIG.quickModeMultiplier}x)
            {preview?.ok && preview.data ? ` · +${fmtInt(preview.data.pointsAwarded)} CIU` : ''}
          </button>
        </div>
      )}

      {!locked && !quick && (
        <ol className="space-y-4">
          <li className="rounded-2xl border border-ink/10 bg-white p-4">
            <p className="text-sm font-semibold">
              <span className="mr-2 inline-grid size-6 place-items-center rounded-full bg-ciu text-xs text-white">1</span>
              Take a photo of the empty room
            </p>
            <div className="relative mt-3 h-44 overflow-hidden rounded-xl bg-ink">
              {previewUrl ? (
                <img src={previewUrl} alt={`Your photo of ${zone.name}`} className="size-full object-cover" />
              ) : (
                <div className="grid size-full place-items-center text-sm text-white/80">
                  <span className="flex flex-col items-center gap-2">
                    <Camera aria-hidden className="size-7 text-neon" />
                    {scan.state === 'idle' ? 'No photo yet' : 'Sample: empty classroom'}
                  </span>
                </div>
              )}
              {scan.state === 'scanning' && (
                <>
                  <div aria-hidden className="scan-line absolute inset-x-0 h-[3px] bg-neon shadow-[0_0_18px_4px_rgb(23_255_116/0.6)]" />
                  <p role="status" className="absolute bottom-2 left-2 rounded-md bg-ink/85 px-2 py-1 text-xs font-medium text-white">
                    AI is checking the photo…
                  </p>
                </>
              )}
            </div>
            <div className="mt-3 grid gap-2">
              <button
                type="button"
                className="btn btn-primary"
                disabled={scan.state === 'scanning'}
                onClick={() => void runScan('sample-empty-classroom.jpg', null)}
              >
                <ScanLine aria-hidden className="size-4" />
                Load Sample Empty Classroom Photo
              </button>
              <div className="grid grid-cols-2 gap-2">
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
                  Occupied room
                </button>
              </div>
            </div>
          </li>

          {scan.state === 'done' && (
            <li
              className={cx(
                'rounded-2xl border p-4',
                scan.result.isWasted ? 'border-save/35 bg-save-50' : 'border-danger/30 bg-danger-50',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className={cx('text-sm font-semibold', scan.result.isWasted ? 'text-save-700' : 'text-danger-700')}>
                  <span className="mr-2 inline-grid size-6 place-items-center rounded-full bg-ciu text-xs text-white">2</span>
                  {scan.result.isWasted ? 'AI: room is empty, energy is wasted' : 'AI: people are using this room'}
                </p>
              </div>
              <p className="mt-2 text-sm text-slate-700">
                {Math.round(scan.result.confidence * 100)}% sure · found {scan.result.detectedDevices.join(', ')} ·{' '}
                {fmtNum(scan.result.estimatedKwh)} kWh wasted <SimBadge className="ml-1" />
              </p>
            </li>
          )}

          {scan.state === 'done' && scan.result.isWasted && (
            <li className="rounded-2xl border border-ink/10 bg-white p-4">
              <p className="text-sm font-semibold">
                <span className="mr-2 inline-grid size-6 place-items-center rounded-full bg-ciu text-xs text-white">3</span>
                Add bonuses and send
              </p>
              <div className="mt-3 space-y-2">
                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-ink/10 px-3 text-sm">
                  <input type="checkbox" className="size-4 accent-ciu" checked={cosigned} onChange={(e) => setCosigned(e.target.checked)} />
                  <UserCheck aria-hidden className="size-4 text-ciu" />
                  Peer Co-Sign (+{SIM_CONFIG.peerCosignPoints} CIU)
                </label>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-ink/10 px-3 text-sm">
                  <input type="checkbox" className="size-4 accent-ciu" checked={cleanExit} onChange={(e) => setCleanExit(e.target.checked)} />
                  <CircleCheck aria-hidden className="size-4 text-ciu" />
                  Clean Exit (0–15 min post-class, +{SIM_CONFIG.cleanExitPoints} CIU)
                </label>
              </div>
              <button type="button" className="btn btn-primary mt-3 w-full" onClick={() => report(mode, scan.result)}>
                Send report{preview?.ok && preview.data ? ` · +${fmtInt(preview.data.pointsAwarded)} CIU` : ''}
              </button>
            </li>
          )}
        </ol>
      )}

      {problem && <ErrorCard code={problem.code} message={problem.message} />}
      {scan.state === 'done' && !scan.result.isWasted && (
        <button type="button" className="btn btn-primary w-full" onClick={() => report(mode, scan.result)}>
          Send anyway
        </button>
      )}
    </div>
  )
}

function EventResult({ event }: { event: EnergyEvent }) {
  if (event.status === 'OVERRIDDEN') {
    return (
      <div role="status" className="rounded-2xl border border-ink/15 bg-white p-4 text-sm text-slate-700">
        <p className="font-semibold text-ink">Shutdown cancelled in {event.zoneName}</p>
        <p className="mt-1">Someone was inside, so the {fmtInt(event.pointsAwarded)} CIU went back. Nothing lost but the points.</p>
      </div>
    )
  }
  if (event.status === 'PENDING_STAFF') return null
  return (
    <div role="status" className="rounded-2xl bg-ciu p-4 text-white">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <CircleCheck aria-hidden className="size-5 text-neon" />
        Report approved · {event.zoneName}
      </p>
      <p className="mt-2 font-display text-3xl font-semibold text-neon tabular-nums">+{fmtInt(event.pointsAwarded)} CIU</p>
      <p className="mt-2 text-xs text-white/85">
        Saves {fmtNum(event.estimatedKwh)} kWh · {fmtNum(event.savedCo2Kg)} kg CO2 · {fmtTry(event.universitySavedTry)} for CIU
      </p>
      <SimBadge className="mt-2" />
    </div>
  )
}
