import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import {
  ChevronDown,
  GraduationCap,
  LayoutDashboard,
  Moon,
  RotateCcw,
  Smartphone,
  SlidersHorizontal,
  Sun,
  Sunset,
  TriangleAlert,
} from 'lucide-react'
import { SIM_CONFIG } from '../sim/config'
import type { CampusState } from '../sim/types'
import { useSimStore } from '../sim/useSimStore'
import { CiuLogo } from './CiuLogo'
import { cx, fmtHour, fmtInt } from './format'
import { Segmented } from './ui'

const CAMPUS_STATES: Array<{ value: CampusState; name: string; hint: string }> = [
  { value: 'NORMAL', name: 'Normal', hint: 'A regular day.' },
  { value: 'PEAK_ALERT', name: 'Peak Alert', hint: 'The grid is stressed, so every report pays more.' },
  { value: 'EXAM_WEEK', name: 'Exam Week', hint: 'Rooms are busy; normal points.' },
  { value: 'HOLIDAY', name: 'Holiday', hint: 'Empty campus, so waste is easy to spot and pays more.' },
]

const CLOCK_PRESETS = [
  { value: 13.58, label: '13:35 Lunch & Rescue', hint: 'Canteens open, leftover meals on offer', icon: Sun },
  { value: 17.75, label: '17:45 Faculty Closed', hint: 'Faculty rooms can no longer be reported', icon: Sunset },
  { value: 0.5, label: '00:30 Late Night → Gusto', hint: 'Only the late-night venue is open', icon: Moon },
]

const BUDGETS: Array<{ value: number; label: string }> = [
  { value: 150, label: '150 TRY' },
  { value: 300, label: '300 TRY' },
  { value: 0, label: '0 TRY Points Only' },
]

function Field({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <div className="border-t border-ink/10 pt-4 first:border-t-0 first:pt-0">
      <p className="text-sm font-semibold">{title}</p>
      <p className="mb-2.5 text-xs text-slate-600">{hint}</p>
      {children}
    </div>
  )
}

/** Slim brand bar: who is the demo user, which view, reset. */
export function SimTopBar({ onReset }: { onReset: () => void }) {
  const controls = useSimStore((s) => s.controls)
  const users = useSimStore((s) => s.users)
  const ledger = useSimStore((s) => s.ledger)
  const setControls = useSimStore((s) => s.setControls)
  const resetSimulation = useSimStore((s) => s.resetSimulation)
  const balanceOf = (id: 'user_1' | 'user_2') =>
    ledger.filter((e) => e.userId === id).reduce((sum, e) => sum + e.deltaPoints, 0)

  return (
    <header className="on-dark sticky top-0 z-30 bg-ink text-white">
      <div className="mx-auto flex min-h-16 max-w-[1440px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 sm:px-6">
        <div className="flex items-center gap-3">
          <CiuLogo className="h-9 w-auto text-white" />
          <div className="leading-tight">
            <p className="font-display text-[15px] font-semibold">
              CIU <span className="text-neon">EcoPulse</span>
            </p>
            <p className="text-xs text-white/75">Campus energy hunt · live demo</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            dark
            label="View"
            value={controls.viewMode}
            onChange={(viewMode) => setControls({ viewMode })}
            options={[
              {
                value: 'STUDENT',
                label: (
                  <>
                    <Smartphone aria-hidden className="size-4" /> Student
                  </>
                ),
              },
              {
                value: 'ADMIN',
                label: (
                  <>
                    <LayoutDashboard aria-hidden className="size-4" /> Admin
                  </>
                ),
              },
            ]}
          />
          <div className="hidden md:block">
            <Segmented
              dark
              label="Demo user"
              value={controls.activeUserId}
              onChange={(activeUserId) => setControls({ activeUserId })}
              options={users.map((u) => ({ value: u.id, label: `${u.id} (${fmtInt(balanceOf(u.id))} CIU)` }))}
            />
          </div>
          <button
            type="button"
            className="chip chip-dark"
            onClick={() => {
              resetSimulation()
              onReset()
            }}
          >
            <RotateCcw aria-hidden className="size-4" />
            <span className="hidden sm:inline">Reset Demo</span>
            <span className="sr-only sm:hidden">Reset Demo</span>
          </button>
        </div>
      </div>
    </header>
  )
}

/** The demo director's panel: every control says what it changes. */
export function SimControlBar() {
  const controls = useSimStore((s) => s.controls)
  const users = useSimStore((s) => s.users)
  const ledger = useSimStore((s) => s.ledger)
  const setControls = useSimStore((s) => s.setControls)
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const sliderId = useId()

  const quick = controls.breakMinutes < SIM_CONFIG.quickModeThresholdMinutes
  const balanceOf = (id: 'user_1' | 'user_2') =>
    ledger.filter((e) => e.userId === id).reduce((sum, e) => sum + e.deltaPoints, 0)
  const state = CAMPUS_STATES.find((s) => s.value === controls.campusState)

  return (
    <section aria-labelledby={`${panelId}-title`} className="rounded-2xl border border-ink/10 bg-white">
      <button
        type="button"
        className="flex min-h-14 w-full items-center justify-between gap-3 px-4 text-left lg:cursor-default"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-xl bg-ink text-neon">
            <SlidersHorizontal aria-hidden className="size-4" />
          </span>
          <span>
            <span id={`${panelId}-title`} className="block text-sm font-semibold">
              Demo scenario
            </span>
            <span className="block text-xs text-slate-600">
              {fmtHour(controls.simulatedHour)} · {controls.breakMinutes}-min break · {state?.name}
            </span>
          </span>
        </span>
        <ChevronDown aria-hidden className={cx('size-5 transition lg:hidden', open && 'rotate-180')} />
      </button>

      <div id={panelId} className={cx('space-y-4 px-4 pb-5', open ? 'block' : 'hidden lg:block')}>
        <div className="md:hidden">
          <Field title="Demo student" hint="Switch between a new student and a regular with lots of points.">
            <Segmented
              label="Demo user"
              value={controls.activeUserId}
              onChange={(activeUserId) => setControls({ activeUserId })}
              options={users.map((u) => ({ value: u.id, label: `${u.id} (${fmtInt(balanceOf(u.id))} CIU)` }))}
            />
          </Field>
        </div>

        <Field title="Time until next class" hint="Short breaks switch the app to a one-tap quick mode.">
          <div role="group" aria-label="Break mode" className="grid gap-2">
            {[
              {
                value: 15,
                active: !quick,
                title: '15 min — Mode A: Detailed (1.0x)',
                body: 'Photo + AI check, full points, every venue in walking range.',
              },
              {
                value: 3,
                active: quick,
                title: `3 min — Mode B: Quick Hunt (${SIM_CONFIG.quickModeMultiplier}x)`,
                body: 'One tap, no photo, fewer points, nearest canteen only.',
              },
            ].map((o) => (
              <button
                key={o.value}
                type="button"
                aria-pressed={o.active}
                onClick={() => setControls({ breakMinutes: o.value })}
                className={cx(
                  'lift rounded-xl border p-3 text-left transition',
                  o.active ? 'border-ciu bg-ciu-50 ring-2 ring-ciu/25' : 'border-ink/10 bg-white hover:border-ciu/40',
                )}
              >
                <span className={cx('block text-sm font-semibold', o.active ? 'text-ciu-700' : 'text-ink')}>{o.title}</span>
                <span className="mt-0.5 block text-xs text-slate-600">{o.body}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-3">
            <label htmlFor={sliderId} className="shrink-0 text-xs font-medium text-slate-700">
              Fine-tune: <span className="tabular-nums">{controls.breakMinutes} min</span>
            </label>
            <input
              id={sliderId}
              type="range"
              min={2}
              max={20}
              step={1}
              value={controls.breakMinutes}
              onChange={(e) => setControls({ breakMinutes: Number(e.target.value) })}
              aria-valuetext={`${controls.breakMinutes} minutes`}
              className="h-11 w-full accent-ciu"
            />
          </div>
          {quick && (
            <p role="status" className="mt-2 flex gap-2 rounded-xl border border-alert/40 bg-alert-50 p-3 text-xs font-medium text-alert-700">
              <TriangleAlert aria-hidden className="size-4 shrink-0" />
              Break dropped under 5 min: photo step skipped (0.75x points) and far venues like Lake View are locked;
              routed to nearest Faculty Canteens.
            </p>
          )}
        </Field>

        <Field title="Time of day" hint="Opening hours and leftover-meal deals follow the clock.">
          <div role="group" aria-label="Simulated clock" className="grid gap-2">
            {CLOCK_PRESETS.map((p) => {
              const active = controls.simulatedHour === p.value
              const Icon = p.icon
              return (
                <button
                  key={p.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setControls({ simulatedHour: p.value })}
                  className={cx(
                    'flex min-h-11 items-center gap-3 rounded-xl border px-3 py-2 text-left transition',
                    active ? 'border-ciu bg-ciu-50' : 'border-ink/10 hover:border-ciu/40',
                  )}
                >
                  <Icon aria-hidden className={cx('size-5 shrink-0', active ? 'text-ciu' : 'text-slate-500')} />
                  <span>
                    <span className={cx('block text-sm font-semibold', active && 'text-ciu-700')}>{p.label}</span>
                    <span className="block text-xs text-slate-600">{p.hint}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </Field>

        <Field title="Cash in your pocket" hint="What you can pay on top of points at the till.">
          <Segmented
            label="Budget"
            value={controls.budgetTry}
            onChange={(budgetTry) => setControls({ budgetTry })}
            options={BUDGETS}
          />
        </Field>

        <Field title="Where you are" hint="The hunt lists faculty rooms or dorm rooms.">
          <Segmented
            label="Campus mode"
            value={controls.zoneMode}
            onChange={(zoneMode) => setControls({ zoneMode })}
            options={[
              {
                value: 'FACULTY',
                label: (
                  <>
                    <GraduationCap aria-hidden className="size-4" /> Faculty
                  </>
                ),
              },
              { value: 'DORM', label: 'Dorm' },
            ]}
          />
        </Field>

        <Field title="Campus situation" hint={state?.hint ?? ''}>
          <Segmented
            label="Campus state"
            value={controls.campusState}
            onChange={(campusState) => setControls({ campusState })}
            options={CAMPUS_STATES.map((s) => ({
              value: s.value,
              label: `${s.name} (${SIM_CONFIG.campusStates[s.value].toFixed(1)}x)`,
            }))}
          />
        </Field>
      </div>
    </section>
  )
}
