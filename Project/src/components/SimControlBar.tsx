import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { ChevronDown, RotateCcw, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import { SIM_CONFIG } from '../sim/config'
import type { CampusState } from '../sim/types'
import { useSimStore } from '../sim/useSimStore'
import { cx, fmtHour } from './format'
import { UserSwitcher } from './Navigation'
import { Segmented } from './ui'

const CAMPUS_STATES: Array<{ value: CampusState; name: string }> = [
  { value: 'NORMAL', name: 'Normal day' },
  { value: 'PEAK_ALERT', name: 'Peak alert' },
  { value: 'EXAM_WEEK', name: 'Exam week' },
  { value: 'HOLIDAY', name: 'Holiday' },
]

const CLOCK = [
  { value: 13.58, label: '13:35 · Lunch' },
  { value: 17.75, label: '17:45 · After classes' },
  { value: 0.5, label: '00:30 · Late night' },
]

const BUDGETS = [
  { value: 300, label: '300 TRY' },
  { value: 150, label: '150 TRY' },
  { value: 0, label: '0 TRY · points only' },
]

function Control({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-zinc-500">{label}</span>
      {children}
    </div>
  )
}

/** The demo director's bar: change the situation and watch the app react. */
export function SimControlBar({ onReset }: { onReset: () => void }) {
  const controls = useSimStore((s) => s.controls)
  const setControls = useSimStore((s) => s.setControls)
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const quick = controls.breakMinutes < SIM_CONFIG.quickModeThresholdMinutes
  const clock = CLOCK.some((c) => c.value === controls.simulatedHour)
    ? CLOCK
    : [{ value: controls.simulatedHour, label: fmtHour(controls.simulatedHour) }, ...CLOCK]

  const fields = (
    <>
      <Control label="Break before next class">
        <Segmented
          label="Break before next class"
          value={controls.breakMinutes}
          onChange={(breakMinutes) => setControls({ breakMinutes })}
          options={[
            { value: 15, label: '15 min · Detailed' },
            { value: 3, label: `3 min · Quick ${SIM_CONFIG.quickModeMultiplier}x` },
          ]}
        />
      </Control>
      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium text-zinc-500">Time of day</span>
        <select
          className="field"
          value={controls.simulatedHour}
          onChange={(e) => setControls({ simulatedHour: Number(e.target.value) })}
        >
          {clock.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium text-zinc-500">Cash on hand</span>
        <select className="field" value={controls.budgetTry} onChange={(e) => setControls({ budgetTry: Number(e.target.value) })}>
          {BUDGETS.map((b) => (
            <option key={b.value} value={b.value}>
              {b.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium text-zinc-500">Campus situation</span>
        <select
          className="field"
          value={controls.campusState}
          onChange={(e) => {
            const next = CAMPUS_STATES.find((s) => s.value === e.target.value)
            if (next) setControls({ campusState: next.value })
          }}
        >
          {CAMPUS_STATES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.name} · {SIM_CONFIG.campusStates[s.value].toFixed(1)}x points
            </option>
          ))}
        </select>
      </label>
    </>
  )

  return (
    <section aria-label="Demo scenario" className="border-b border-zinc-200 bg-white lg:sticky lg:top-0 lg:z-20">
      <div className="hidden flex-wrap items-end justify-between gap-x-8 gap-y-3 px-8 py-3 lg:flex">
        <div className="pb-1">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <SlidersHorizontal aria-hidden className="size-4 text-zinc-500" />
            Demo scenario
          </p>
          <p className="text-xs text-zinc-500">Change the situation and watch the app react.</p>
        </div>
        <div className="flex flex-wrap items-end gap-4">{fields}</div>
      </div>

      <div className="lg:hidden">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
          className="flex min-h-12 w-full items-center justify-between gap-3 px-4 text-left"
        >
          <span className="flex items-center gap-2 text-sm">
            <SlidersHorizontal aria-hidden className="size-4 text-zinc-500" />
            <span className="font-semibold">Demo scenario</span>
            <span className="text-zinc-500">
              {fmtHour(controls.simulatedHour)} · {controls.breakMinutes}-min break
            </span>
          </span>
          <ChevronDown aria-hidden className={cx('size-4 text-zinc-500 transition', open && 'rotate-180')} />
        </button>
        <div id={panelId} hidden={!open} className="space-y-4 border-t border-zinc-100 px-4 pt-3 pb-4">
          <div className="grid gap-4 sm:grid-cols-2">{fields}</div>
          <div className="grid gap-2 sm:grid-cols-2">
            <UserSwitcher />
            <button type="button" className="btn btn-secondary self-start" onClick={onReset}>
              <RotateCcw aria-hidden className="size-4" />
              Reset demo
            </button>
          </div>
        </div>
      </div>

      {quick && (
        <p role="status" className="flex items-start gap-2 border-t border-alert/20 bg-alert-50 px-4 py-2 text-sm text-alert-700 lg:px-8">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          Break under {SIM_CONFIG.quickModeThresholdMinutes} min: Quick Hunt mode. No photo step, {SIM_CONFIG.quickModeMultiplier}x points,
          and only Faculty Canteens is close enough to eat.
        </p>
      )}
    </section>
  )
}
