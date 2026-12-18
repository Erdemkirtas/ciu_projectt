import { useEffect, useId, useRef, useState } from 'react'
import type { ChangeEvent, ReactNode } from 'react'
import {
  ArrowRight,
  BedDouble,
  Camera,
  Check,
  ChevronRight,
  CircleCheck,
  Clock,
  Gift,
  GraduationCap,
  ImageUp,
  Lock,
  Power,
  QrCode,
  ScanLine,
  Search,
  ShieldCheck,
  X,
  Zap,
} from 'lucide-react'
import { SIM_CONFIG } from '../sim/config'
import { evaluateReport } from '../sim/engine'
import { simulateVisionVerify } from '../sim/mockAi'
import type { DormMonthlyReading, EnergyEvent, ReportMode, VisionResult, Zone } from '../sim/types'
import { useSimStore } from '../sim/useSimStore'
import { cx, fmtCountdown, fmtHour, fmtInt, fmtNum, fmtTry } from './format'
import { CiuLogo } from './CiuLogo'
import { CountUp } from './CountUp'
import { DORM_RESULT, ZONE_STATUS, mealGoal, reportPoints } from './status'
import { ErrorCard, SimBadge, Status } from './ui'

type Problem = { code: string; message: string }
type Area = 'FACULTY' | 'DORM'
type Scan =
  | { state: 'idle' }
  | { state: 'scanning'; previewUrl: string | null; label: string }
  | { state: 'done'; previewUrl: string | null; label: string; result: VisionResult }

const SHUTDOWN_SECONDS = 60
const POLICY = SIM_CONFIG.dormMonthlyPolicy

type Fact = { title: string; body: string; highlight?: string }
const FACT_ICONS = [Search, Clock, Gift]
const FACT_TINTS = ['bg-[#fff1ea] text-[#c2410c]', 'bg-ciu-50 text-ciu', 'bg-[#f6e9ec] text-maroon']

const AREAS: Record<Area, { label: string; short: string; icon: typeof GraduationCap; facts: Fact[] }> = {
  FACULTY: {
    label: 'Faculty buildings',
    short: 'Classrooms, labs, study halls',
    icon: GraduationCap,
    facts: [
      { title: 'What to report', body: 'Classrooms, labs and study halls left powered with nobody inside.' },
      {
        title: 'When',
        body: `Faculty hours only, ${fmtHour(SIM_CONFIG.facultyOpenHour)}–${fmtHour(SIM_CONFIG.facultyCloseHour)}. At night the building system takes over.`,
      },
      { title: 'Reward', highlight: 'PER_REPORT', body: 'per switched-off room, paid right away.' },
    ],
  },
  DORM: {
    label: 'Dormitories',
    short: 'Shared dorm spaces',
    icon: BedDouble,
    facts: [
      { title: 'What to report', body: 'Shared spaces only: lounges, study rooms and laundry rooms.' },
      { title: 'Private rooms', body: "Locked. Nobody can photograph or report a student's own room." },
      {
        title: 'Monthly reward',
        highlight: `${fmtInt(POLICY.dormRewardPool)} CIU`,
        body: `shared by dorms under ${POLICY.perPersonLimitKwh} kWh per student each month.`,
      },
    ],
  },
}

function WasteMeter({ zone }: { zone: Zone }) {
  const max = Math.max(zone.currentKw, zone.baselineKw, 1)
  const excess = Math.max(0, zone.currentKw - zone.baselineKw)
  return (
    <div>
      <div className="flex h-1.5 overflow-hidden rounded-full bg-zinc-100" aria-hidden>
        <div className="h-full bg-zinc-300" style={{ width: `${(Math.min(zone.currentKw, zone.baselineKw) / max) * 100}%` }} />
        <div className={cx('h-full', ZONE_STATUS[zone.status].bar)} style={{ width: `${(excess / max) * 100}%` }} />
      </div>
      <p className="mt-1.5 text-xs text-zinc-500 tabular-nums">
        {excess > 0.5 ? (
          <>
            <span className="font-medium text-ink">{fmtNum(excess, 1)} kW over normal</span> · using {fmtNum(zone.currentKw, 1)} of{' '}
            {fmtNum(zone.baselineKw, 1)} kW
          </>
        ) : (
          <>Using {fmtNum(zone.currentKw, 1)} kW, about normal</>
        )}
      </p>
    </div>
  )
}

function Step({ n, done, title, children }: { n: number; done: boolean; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden
        className={cx(
          'grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold',
          done ? 'bg-save text-white' : 'border border-zinc-300 text-zinc-600',
        )}
      >
        {done ? <Check className="size-3.5" /> : n}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-6 font-medium">{title}</p>
        <div className="mt-2">{children}</div>
      </div>
    </li>
  )
}

export function HuntSimulator({ initialZoneId = null, onScan }: { initialZoneId?: string | null; onScan?: () => void }) {
  const zones = useSimStore((s) => s.zones)
  const events = useSimStore((s) => s.events)
  const dormReadings = useSimStore((s) => s.dormReadings)
  const venues = useSimStore((s) => s.venues)
  const balance = useSimStore((s) => s.getUserBalance(s.controls.activeUserId))
  const controls = useSimStore((s) => s.controls)
  const activeShutdownId = useSimStore((s) => s.activeSoftShutdownEventId)
  const weeklyEarned = useSimStore((s) => s.getWeeklyEarned(s.controls.activeUserId))
  const setControls = useSimStore((s) => s.setControls)
  const submitReport = useSimStore((s) => s.submitReport)
  const confirmStaffFallback = useSimStore((s) => s.confirmStaffFallback)
  const overrideSoftShutdown = useSimStore((s) => s.overrideSoftShutdown)

  const [selectedId, setSelectedId] = useState<string | null>(initialZoneId)
  const [scan, setScan] = useState<Scan>({ state: 'idle' })
  const [cosigned, setCosigned] = useState(false)
  const [cleanExit, setCleanExit] = useState(false)
  const [lastEvent, setLastEvent] = useState<EnergyEvent | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const scanToken = useRef(0)
  const topRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  const tabsId = useId()

  const area: Area = controls.zoneMode
  const inArea = (z: Zone) => (area === 'DORM' ? z.zoneType === 'DORM' : z.zoneType !== 'DORM')
  const visible = zones.filter(inArea).sort((a, b) => b.currentKw - b.baselineKw - (a.currentKw - a.baselineKw))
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

  useEffect(() => {
    if (lastEvent) topRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [lastEvent])

  useEffect(() => {
    if (initialZoneId) requestAnimationFrame(() => panelRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
  }, [initialZoneId])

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
    if (id) {
      setLastEvent(null)
      if (window.matchMedia('(max-width: 1023px)').matches) {
        requestAnimationFrame(() => panelRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
      }
    }
  }

  function switchArea(next: Area) {
    if (next === area) return
    setControls({ zoneMode: next })
    openZone(null)
  }

  async function runScan(source: string, label: string, preview: string | null) {
    if (!zone) return
    const token = ++scanToken.current
    setProblem(null)
    setScan({ state: 'scanning', previewUrl: preview, label })
    const result = await simulateVisionVerify(source, zone.name)
    if (token !== scanToken.current) return
    setScan({ state: 'done', previewUrl: preview, label, result })
  }

  function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) void runScan(file.name, file.name, URL.createObjectURL(file))
  }

  function report(mode: ReportMode, visionResult?: VisionResult) {
    if (!zone) return
    const r = submitReport({ zoneId: zone.id, mode, cosigned: mode !== 'QUICK' && cosigned, visionResult })
    setNow(Date.now())
    if (r.ok && r.data) {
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
          userId: controls.activeUserId,
          mode,
          cosigned: !quick && cosigned,
          campusState: controls.campusState,
          simulatedHour: controls.simulatedHour,
          breakMinutes: controls.breakMinutes,
          weeklyEarned,
          now,
          visionResult: scan.state === 'done' ? scan.result : undefined,
        })
      : null
  const earn = preview?.ok && preview.data ? preview.data.pointsAwarded : null
  const scanned = scan.state === 'done'
  const wasteOf = (z: Zone) => (z.isPrivateDormRoom ? 0 : Math.max(0, z.currentKw - z.baselineKw))
  const statsOf = (a: Area) => {
    const zs = zones.filter((z) => (a === 'DORM' ? z.zoneType === 'DORM' : z.zoneType !== 'DORM'))
    const wasting = zs.filter((z) => wasteOf(z) > 0.5)
    return { count: zs.length, wasting: wasting.length, kw: wasting.reduce((sum, z) => sum + wasteOf(z), 0) }
  }
  const campus = { FACULTY: statsOf('FACULTY'), DORM: statsOf('DORM') }
  const allKw = campus.FACULTY.kw + campus.DORM.kw
  const allWasting = campus.FACULTY.wasting + campus.DORM.wasting
  const perReport = reportPoints(
    zones.find((z) => (area === 'DORM' ? z.zoneType === 'DORM' && !z.isPrivateDormRoom : z.zoneType !== 'DORM')),
    controls,
  )
  const goal = mealGoal(balance, venues)
  const worst = visible.find((z) => !locked0(z) && wasteOf(z) > 0.5) ?? null
  function locked0(z: Zone) {
    return Boolean(z.isPrivateDormRoom) || facultyClosed(z)
  }

  return (
    <div ref={topRef} className="scroll-mt-32 space-y-6">
      <section aria-labelledby="hunt-title" className="brand-surface relative isolate overflow-hidden rounded-2xl p-6 sm:p-8">
        <CiuLogo aria-hidden className="pointer-events-none absolute -right-8 -bottom-16 -z-10 h-72 w-auto text-white/[0.07] sm:right-6" title="" />
        <p className="flex items-center gap-2 text-xs font-medium tracking-wide text-white/85 uppercase">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-ember opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-ember" />
          </span>
          Live on campus · {fmtHour(hour)}
        </p>
        <h1 id="hunt-title" className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          Energy hunt
        </h1>
        <p className="mt-2 max-w-xl text-white/85">
          Spot a room burning power with nobody inside, switch it off and scan the QR on the door. CIU saves energy, you
          earn points for meals.
        </p>

        <dl className="mt-6 grid max-w-2xl grid-cols-3 gap-3">
          <div className="rounded-xl bg-black/20 px-3 py-2.5 ring-1 ring-white/10">
            <dt className="text-xs text-white/80">Rooms wasting now</dt>
            <dd className="text-2xl font-semibold text-neon tabular-nums">
              <CountUp value={allWasting} />
            </dd>
          </div>
          <div className="rounded-xl bg-black/20 px-3 py-2.5 ring-1 ring-white/10">
            <dt className="text-xs text-white/80">Over normal</dt>
            <dd className="text-2xl font-semibold text-neon tabular-nums">
              <CountUp value={allKw} digits={1} /> <span className="text-sm font-medium text-white/85">kW</span>
            </dd>
          </div>
          <div className="rounded-xl bg-black/20 px-3 py-2.5 ring-1 ring-white/10">
            <dt className="text-xs text-white/80">Per report</dt>
            <dd className="text-2xl font-semibold text-neon tabular-nums">
              +<CountUp value={perReport} /> <span className="text-sm font-medium text-white/85">CIU</span>
            </dd>
          </div>
        </dl>

        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
          {worst && (
            <button type="button" className="btn btn-neon min-h-11 px-4" onClick={() => openZone(worst.id)}>
              Report the worst room: {worst.name}
              <ArrowRight aria-hidden className="size-4" />
            </button>
          )}
          {onScan && (
            <button
              type="button"
              className="btn min-h-11 bg-white/10 px-4 text-white ring-1 ring-white/25 hover:bg-white/20"
              onClick={onScan}
            >
              <QrCode aria-hidden className="size-4" />
              Scan room QR
            </button>
          )}
          {goal.venue && (
            <div className="min-w-56 flex-1 sm:max-w-xs">
              <p className="flex justify-between gap-2 text-xs text-white/85">
                <span>{goal.left > 0 ? `Full meal at ${goal.venue.name}` : 'A full meal is ready to claim'}</span>
                <span className="tabular-nums">
                  {fmtInt(Math.min(balance, goal.cost))} / {fmtInt(goal.cost)}
                </span>
              </p>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/15" aria-hidden>
                <div className="h-full rounded-full bg-gradient-to-r from-ember to-neon" style={{ width: `${goal.pct}%` }} />
              </div>
            </div>
          )}
          <SimBadge />
        </div>
      </section>

      <div>
        <div role="tablist" aria-label="Campus area" className="grid gap-3 sm:grid-cols-2">
          {(Object.keys(AREAS) as Area[]).map((a) => {
            const Icon = AREAS[a].icon
            const active = a === area
            const st = campus[a]
            return (
              <button
                key={a}
                type="button"
                role="tab"
                id={`${tabsId}-${a}`}
                aria-selected={active}
                aria-controls={`${tabsId}-panel`}
                onClick={() => switchArea(a)}
                className={cx(
                  'card flex items-center gap-4 p-4 text-left transition hover:-translate-y-0.5',
                  active ? 'border-ciu ring-2 ring-ciu/15' : 'hover:border-zinc-300',
                )}
              >
                <span
                  className={cx(
                    'grid size-11 shrink-0 place-items-center rounded-xl',
                    active ? 'bg-ciu text-white' : 'bg-zinc-100 text-zinc-500',
                  )}
                >
                  <Icon aria-hidden className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{AREAS[a].label}</span>
                  <span className="block text-sm text-zinc-500">
                    {AREAS[a].short} · {st.count} {a === 'DORM' ? 'spaces' : 'rooms'}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className={cx('block text-lg font-semibold tabular-nums', st.kw > 0.5 ? 'text-ciu' : 'text-save-700')}>
                    {fmtNum(st.kw, 1)} kW
                  </span>
                  <span className="block text-xs text-zinc-500">wasted now</span>
                </span>
              </button>
            )
          })}
        </div>

        <dl className="mt-3 grid gap-3 sm:grid-cols-3">
          {AREAS[area].facts.map((f, i) => {
            const Icon = FACT_ICONS[i] ?? Search
            return (
              <div key={f.title} className="card flex gap-3 p-4">
                <span aria-hidden className={cx('grid size-9 shrink-0 place-items-center rounded-lg', FACT_TINTS[i])}>
                  <Icon className="size-4" />
                </span>
                <div className="min-w-0">
                  <dt className="text-xs font-medium tracking-wide text-zinc-500 uppercase">{f.title}</dt>
                  <dd className="mt-0.5 text-sm">
                    {f.highlight && (
                      <span className="font-semibold text-ciu">{f.highlight === 'PER_REPORT' ? `${perReport} CIU` : f.highlight} </span>
                    )}
                    {f.body}
                  </dd>
                </div>
              </div>
            )
          })}
        </dl>
      </div>

      {(shutdownEvent && shutdownLeft > 0) || lastEvent || pendingStaff.length > 0 ? (
        <div className="space-y-3">
          {shutdownEvent && shutdownLeft > 0 && (
            <div role="status" className="card flex flex-wrap items-center gap-4 border-alert/30 p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-alert-50 text-alert-700">
                <Power aria-hidden className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">
                  Powering down {shutdownEvent.zoneName} in <span className="font-mono tabular-nums">{fmtCountdown(shutdownLeft)}</span>
                </p>
                <p className="text-sm text-zinc-500">Lights dim first, so anyone inside has time to stop it.</p>
              </div>
              <button type="button" className="btn btn-secondary" onClick={() => handle(overrideSoftShutdown(shutdownEvent.id))}>
                Someone is inside: cancel shutdown
              </button>
            </div>
          )}
          {lastEvent && <EventResult event={lastEvent} />}
          {pendingStaff.map((e) => (
            <div key={e.id} className="card flex flex-wrap items-center gap-4 p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-alert-50 text-alert-700">
                <Clock aria-hidden className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">Waiting for floor staff · {e.zoneName}</p>
                <p className="text-sm text-zinc-500">
                  Older building without a smart system, so a staff member checks the room. You keep full points: +
                  {fmtInt(e.pointsAwarded)} CIU.
                </p>
              </div>
              <button type="button" className="btn btn-secondary" onClick={() => handle(confirmStaffFallback(e.id))}>
                Simulate Floor Staff Confirm (Full 1.0x Points)
              </button>
            </div>
          ))}
        </div>
      ) : null}

      <div
        id={`${tabsId}-panel`}
        role="tabpanel"
        aria-labelledby={`${tabsId}-${area}`}
        className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]"
      >
        <div className="min-w-0 space-y-6">
          <section aria-labelledby={`${tabsId}-rooms`} className="card overflow-hidden">
            <header className="flex items-center justify-between gap-3 border-b border-zinc-100 px-5 py-3.5">
              <h2 id={`${tabsId}-rooms`} className="text-sm font-semibold">
                {area === 'DORM' ? 'Dorm spaces' : 'Rooms'}
              </h2>
              <span className="flex items-center gap-2 text-xs text-zinc-500">
                <span className="hidden sm:inline">Live load, most waste first</span> <SimBadge />
              </span>
            </header>
            <ul className="divide-y divide-zinc-100">
              {visible.map((z) => {
                const closed = facultyClosed(z)
                const selected = z.id === zone?.id
                const meta = [
                  `QR ${z.code}`,
                  z.isPrivateDormRoom ? 'Private room' : z.hasSmartBms ? 'Smart BMS' : 'Older building, staff check',
                  closed ? 'Faculty closed' : null,
                  z.lastReportedAt !== null ? 'Reported recently' : null,
                ].filter(Boolean)
                return (
                  <li key={z.id}>
                    <button
                      type="button"
                      aria-pressed={selected}
                      onClick={() => openZone(selected ? null : z.id)}
                      className={cx(
                        'flex w-full items-center gap-3 px-4 py-3.5 text-left transition sm:gap-4 sm:px-5',
                        selected ? 'bg-ciu-50/70' : 'hover:bg-zinc-50',
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{z.name}</span>
                        <span className="block truncate text-xs text-zinc-500">{meta.join(' · ')}</span>
                      </span>
                      <span className="hidden w-36 shrink-0 sm:block">
                        <span className="flex h-1.5 overflow-hidden rounded-full bg-zinc-100" aria-hidden>
                          <span
                            className={cx('h-full', ZONE_STATUS[z.status].bar)}
                            style={{ width: `${Math.min(100, (Math.max(0, z.currentKw - z.baselineKw) / 15) * 100)}%` }}
                          />
                        </span>
                        <span className="mt-1 block text-xs text-zinc-500 tabular-nums">
                          {fmtNum(Math.max(0, z.currentKw - z.baselineKw), 1)} kW over
                        </span>
                      </span>
                      <span className="shrink-0 text-right sm:w-28">
                        {z.isPrivateDormRoom ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600">
                            <Lock aria-hidden className="size-3.5" /> Locked
                          </span>
                        ) : (
                          <Status tone={ZONE_STATUS[z.status].tone}>{ZONE_STATUS[z.status].label}</Status>
                        )}
                      </span>
                      <ChevronRight aria-hidden className="size-4 shrink-0 text-zinc-400" />
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>

          {area === 'DORM' && <DormStandings readings={dormReadings} />}
        </div>

        <section
          ref={panelRef}
          aria-label={zone ? `Report ${zone.name}` : 'Room details'}
          className="card scroll-mt-20 lg:sticky lg:top-28 lg:max-h-[calc(100dvh-11rem)] lg:overflow-y-auto"
        >
          {!zone ? (
            <div className="px-6 py-12 text-center">
              <span className="mx-auto grid size-11 place-items-center rounded-full bg-zinc-100 text-zinc-500">
                <ScanLine aria-hidden className="size-5" />
              </span>
              <p className="mt-3 text-sm font-semibold">Pick a room to report</p>
              <p className="mx-auto mt-1 max-w-64 text-sm text-zinc-500">
                Select a room from the list to see its live usage and send a report.
              </p>
              {worst && (
                <button type="button" className="btn btn-secondary mt-4" onClick={() => openZone(worst.id)}>
                  Start with {worst.name}
                </button>
              )}
            </div>
          ) : (
            <>
              <header className="border-b border-zinc-100 px-5 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-xs text-zinc-500">QR {zone.code}</p>
                    <h2 className="text-base font-semibold">{zone.name}</h2>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary size-9 min-h-9 px-0"
                    aria-label="Close room"
                    onClick={() => openZone(null)}
                  >
                    <X aria-hidden className="size-4" />
                  </button>
                </div>
                <div className="mt-3">
                  <WasteMeter zone={zone} />
                </div>
              </header>

              <div className="space-y-4 p-5">
                {locked === 'privacy' && (
                  <div className="flex gap-3 rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-700">
                    <ShieldCheck aria-hidden className="size-5 shrink-0 text-ciu" />
                    <p>
                      <span className="font-semibold text-ink">Privacy Lock.</span> This is a student's private dorm room. It
                      cannot be photographed or reported by anyone.
                    </p>
                  </div>
                )}

                {locked === 'closed' && (
                  <div className="flex gap-3 rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-700">
                    <Lock aria-hidden className="size-5 shrink-0 text-zinc-500" />
                    <p>
                      <span className="font-semibold text-ink">Faculty Closed (08:30–17:30).</span> The building's own system
                      handles the night. Reports open again at 08:30.
                    </p>
                  </div>
                )}

                {!locked && quick && (
                  <div className="flex gap-3 rounded-lg border border-alert/25 bg-alert-50 p-4 text-sm text-alert-700">
                    <Zap aria-hidden className="size-5 shrink-0" />
                    <p>
                      <span className="font-semibold">Short break: no photo needed.</span> The room's sensors confirm it.
                      Points are {SIM_CONFIG.quickModeMultiplier}x.
                    </p>
                  </div>
                )}

                {!locked && !quick && (
                  <ol className="space-y-5">
                    <Step n={1} done={scanned} title="Photo of the empty room">
                      <div className="relative grid h-36 place-items-center overflow-hidden rounded-lg border border-dashed border-zinc-300 bg-zinc-50">
                        {previewUrl ? (
                          <img src={previewUrl} alt={`Your photo of ${zone.name}`} className="absolute inset-0 size-full object-cover" />
                        ) : (
                          <span className="flex flex-col items-center gap-1.5 text-sm text-zinc-500">
                            <Camera aria-hidden className="size-6 text-zinc-400" />
                            {scan.state === 'idle' ? 'No photo yet' : scan.label}
                          </span>
                        )}
                        {scan.state === 'scanning' && (
                          <>
                            <div aria-hidden className="scan-line absolute inset-x-0 h-0.5 bg-ember shadow-[0_0_12px_2px_rgb(241_90_36/0.55)]" />
                            <p role="status" className="absolute bottom-2 left-2 rounded-md bg-white px-2 py-1 text-xs font-medium shadow">
                              AI is checking the photo…
                            </p>
                          </>
                        )}
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          className="btn btn-primary col-span-2"
                          disabled={scan.state === 'scanning'}
                          onClick={() => void runScan('sample-empty-classroom.jpg', 'Sample: empty classroom', null)}
                        >
                          <ScanLine aria-hidden className="size-4" />
                          Load Sample Empty Classroom Photo
                        </button>
                        <label className="btn btn-secondary cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ciu">
                          <ImageUp aria-hidden className="size-4" />
                          Upload photo
                          <input type="file" accept="image/*" className="sr-only" onChange={onFile} disabled={scan.state === 'scanning'} />
                        </label>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          disabled={scan.state === 'scanning'}
                          onClick={() => void runScan('sample-occupied-room.jpg', 'Sample: occupied room', null)}
                        >
                          Occupied room
                        </button>
                      </div>
                    </Step>

                    <Step n={2} done={scanned && scan.result.isWasted} title="AI check">
                      {scan.state === 'done' ? (
                        <div className={cx('text-sm', scan.result.isWasted ? 'text-zinc-700' : 'text-danger-700')}>
                          <p className={cx('font-medium', scan.result.isWasted ? 'text-save-700' : 'text-danger-700')}>
                            {scan.result.isWasted ? 'Room is empty, energy is being wasted.' : 'People are using this room.'}
                          </p>
                          <p className="mt-0.5 text-zinc-500">
                            {Math.round(scan.result.confidence * 100)}% sure · {scan.result.detectedDevices.join(', ')} ·{' '}
                            {fmtNum(scan.result.estimatedKwh)} kWh <SimBadge className="ml-1 align-middle" />
                          </p>
                        </div>
                      ) : (
                        <p className="text-sm text-zinc-500">Runs as soon as a photo is in.</p>
                      )}
                    </Step>

                    <Step n={3} done={false} title="Bonuses">
                      <div className="space-y-2">
                        <label className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg border border-zinc-200 px-3 text-sm">
                          <input type="checkbox" className="size-4 accent-ciu" checked={cosigned} onChange={(e) => setCosigned(e.target.checked)} />
                          Peer Co-Sign <span className="ml-auto text-zinc-500 tabular-nums">+{SIM_CONFIG.peerCosignPoints} CIU</span>
                        </label>
                        <label className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg border border-zinc-200 px-3 text-sm">
                          <input type="checkbox" className="size-4 accent-ciu" checked={cleanExit} onChange={(e) => setCleanExit(e.target.checked)} />
                          Clean Exit (0–15 min post-class)
                          <span className="ml-auto text-zinc-500 tabular-nums">+{SIM_CONFIG.cleanExitPoints} CIU</span>
                        </label>
                      </div>
                    </Step>
                  </ol>
                )}

                {!problem && preview && !preview.ok && preview.errorCode !== 'AI_REJECTED' && (
                  <div className="flex gap-3 rounded-lg border border-alert/25 bg-alert-50 p-3 text-sm text-alert-700">
                    <Clock aria-hidden className="mt-0.5 size-4 shrink-0" />
                    <p>
                      <span className="font-semibold">Not possible right now.</span> {preview.errorMessage}
                    </p>
                  </div>
                )}
                {problem && <ErrorCard code={problem.code} message={problem.message} />}
              </div>

              {!locked && (
                <footer className="sticky bottom-0 flex items-center justify-between gap-3 rounded-b-xl border-t border-zinc-100 bg-zinc-50 px-5 py-4">
                  <div>
                    <p className="text-xs text-zinc-500">You will earn</p>
                    <p className="text-lg font-semibold tabular-nums">{earn !== null ? `+${fmtInt(earn)} CIU` : '–'}</p>
                  </div>
                  {quick ? (
                    <button type="button" className="btn btn-primary" onClick={() => report('QUICK')}>
                      <Zap aria-hidden className="size-4" />
                      3-Second Quick Report ({SIM_CONFIG.quickModeMultiplier}x)
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={scan.state !== 'done'}
                      onClick={() => scan.state === 'done' && report(mode, scan.result)}
                    >
                      {scan.state === 'done' && !scan.result.isWasted ? 'Send anyway' : 'Send report'}
                    </button>
                  )}
                </footer>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  )
}

function DormStandings({ readings }: { readings: DormMonthlyReading[] }) {
  return (
    <section aria-labelledby="dorm-standings" className="card overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b border-zinc-100 px-5 py-3.5">
        <h2 id="dorm-standings" className="text-sm font-semibold">
          Dorm standings this month
        </h2>
        <SimBadge />
      </header>
      <ul className="divide-y divide-zinc-100">
        {readings.map((r) => {
          const res = DORM_RESULT[r.eligibility]
          const limitPerPerson = POLICY.perPersonLimitKwh
          const max = limitPerPerson * 1.5
          return (
            <li key={r.id} className="px-5 py-3.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium">{r.dormName}</span>
                <Status tone={res.tone}>{res.label}</Status>
              </div>
              <div className="relative mt-2 h-1.5 rounded-full bg-zinc-100" aria-hidden>
                <div className={cx('h-full rounded-full', res.bar)} style={{ width: `${Math.min(100, (r.perPersonKwh / max) * 100)}%` }} />
                <div className="absolute -top-1 h-3.5 w-px bg-ink" style={{ left: `${(limitPerPerson / max) * 100}%` }} />
              </div>
              <p className="mt-1.5 text-xs text-zinc-500 tabular-nums">
                {fmtNum(r.perPersonKwh, 1)} kWh per student · limit {fmtInt(limitPerPerson)} · {fmtInt(r.studentCount)} students
              </p>
            </li>
          )
        })}
      </ul>
      <p className="border-t border-zinc-100 px-5 py-3 text-xs text-zinc-500">
        Dorm management approves the meter readings at month end. Under {POLICY.minActiveKwhFloor} kWh per student counts as
        empty rooms, so it earns nothing.
      </p>
    </section>
  )
}

function EventResult({ event }: { event: EnergyEvent }) {
  if (event.status === 'PENDING_STAFF') return null
  if (event.status === 'OVERRIDDEN') {
    return (
      <div role="status" className="card p-4 text-sm">
        <p className="font-semibold">Shutdown cancelled in {event.zoneName}</p>
        <p className="mt-0.5 text-zinc-500">
          Someone was inside, so the {fmtInt(event.pointsAwarded)} CIU went back. Only the points are undone.
        </p>
      </div>
    )
  }
  return (
    <div role="status" className="card flex flex-wrap items-center gap-4 border-save/30 p-4">
      <span className="relative grid size-10 shrink-0 place-items-center">
        <span aria-hidden className="ring-burst absolute inset-0 rounded-full bg-save/30" />
        <span className="pop relative grid size-10 place-items-center rounded-full bg-save text-white">
          <CircleCheck aria-hidden className="size-5" />
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Report approved · {event.zoneName}</p>
        <p className="flex flex-wrap items-center gap-2 text-sm text-zinc-500">
          Saves {fmtNum(event.estimatedKwh)} kWh, {fmtNum(event.savedCo2Kg)} kg CO2 and {fmtTry(event.universitySavedTry)} for CIU
          <SimBadge />
        </p>
      </div>
      <p className="pop text-3xl font-semibold tracking-tight text-save-700 tabular-nums">
        +<CountUp value={event.pointsAwarded} /> <span className="text-base font-medium">CIU</span>
      </p>
    </div>
  )
}
