import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { ChevronDown, RotateCcw, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import { SIM_CONFIG } from '../sim/config'
import type { CampusState } from '../sim/types'
import { useSimStore } from '../sim/useSimStore'
import { CiuLogo } from './CiuLogo'
import { cx, fmtHour, fmtInt } from './format'
import { Segmented } from './ui'

const CAMPUS_STATES: Array<{ value: CampusState; name: string }> = [
  { value: 'NORMAL', name: 'Normal' },
  { value: 'PEAK_ALERT', name: 'Peak Alert' },
  { value: 'EXAM_WEEK', name: 'Exam Week' },
  { value: 'HOLIDAY', name: 'Holiday' },
]

const CLOCK_PRESETS: Array<{ value: number; label: string }> = [
  { value: 13.58, label: '13:35 Lunch & Rescue' },
  { value: 17.75, label: '17:45 Faculty Closed' },
  { value: 0.5, label: '00:30 Late Night → Gusto' },
]

const BUDGETS: Array<{ value: number; label: string }> = [
  { value: 150, label: '150 TRY' },
  { value: 300, label: '300 TRY' },
  { value: 0, label: '0 TRY Points Only' },
]

function Group({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cx('min-w-0', className)}>
      <p className="mb-1.5 text-xs font-medium tracking-wide text-white/75 uppercase">{label}</p>
      {children}
    </div>
  )
}

export function SimControlBar({ onReset }: { onReset: () => void }) {
  const controls = useSimStore((s) => s.controls)
  const users = useSimStore((s) => s.users)
  const ledger = useSimStore((s) => s.ledger)
  const setControls = useSimStore((s) => s.setControls)
  const resetSimulation = useSimStore((s) => s.resetSimulation)
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const sliderId = useId()

  const quick = controls.breakMinutes < SIM_CONFIG.quickModeThresholdMinutes
  const balanceOf = (id: 'user_1' | 'user_2') =>
    ledger.filter((e) => e.userId === id).reduce((sum, e) => sum + e.deltaPoints, 0)

  const userSwitch = (
    <Segmented
      dark
      label="Demo user"
      value={controls.activeUserId}
      onChange={(activeUserId) => setControls({ activeUserId })}
      options={users.map((u) => ({ value: u.id, label: `${u.id} (${fmtInt(balanceOf(u.id))} CIU)` }))}
    />
  )
  const resetButton = (
    <button
      type="button"
      className="chip chip-dark"
      onClick={() => {
        resetSimulation()
        onReset()
      }}
    >
      <RotateCcw aria-hidden className="size-4" />
      Reset Demo
    </button>
  )

  return (
    <header className="on-dark relative z-30 bg-ink text-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2">
          <div className="flex items-center gap-3">
            <CiuLogo className="h-9 w-auto text-white" />
            <div className="leading-tight">
              <p className="font-display text-[15px] font-semibold tracking-tight">
                CIU <span className="text-neon">EcoPulse</span>
              </p>
              <p className="text-xs text-white/75">Campus energy simulator</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="hidden lg:block">{userSwitch}</div>
            <Segmented
              dark
              label="View"
              value={controls.viewMode}
              onChange={(viewMode) => setControls({ viewMode })}
              options={[
                { value: 'STUDENT', label: 'Student' },
                { value: 'ADMIN', label: 'Admin' },
              ]}
            />
            <div className="hidden lg:block">{resetButton}</div>
            <button
              type="button"
              className="chip chip-dark lg:hidden"
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => setOpen((v) => !v)}
            >
              <SlidersHorizontal aria-hidden className="size-4" />
              Controls
              <ChevronDown aria-hidden className={cx('size-4 transition', open && 'rotate-180')} />
            </button>
          </div>
        </div>

        <div
          id={panelId}
          className={cx(
            'flex-wrap items-start gap-x-8 gap-y-4 border-t border-white/10 pt-3 pb-4',
            open ? 'flex' : 'hidden lg:flex',
          )}
        >
          <Group label="Demo user" className="lg:hidden">
            {userSwitch}
          </Group>

          <Group label={`Break time · ${controls.breakMinutes} min`}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <Segmented
                dark
                label="Break mode"
                value={quick ? 'B' : 'A'}
                onChange={(mode) => setControls({ breakMinutes: mode === 'A' ? 15 : 3 })}
                options={[
                  { value: 'A', label: '15 min — Mode A: Detailed (1.0x)' },
                  { value: 'B', label: `3 min — Mode B: Quick Hunt (${SIM_CONFIG.quickModeMultiplier}x)` },
                ]}
              />
              <label htmlFor={sliderId} className="sr-only">
                Break length in minutes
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
                className="h-11 w-32 accent-neon sm:h-9"
              />
            </div>
          </Group>

          <Group label="Budget">
            <Segmented
              dark
              label="Budget"
              value={controls.budgetTry}
              onChange={(budgetTry) => setControls({ budgetTry })}
              options={BUDGETS}
            />
          </Group>

          <Group label="Campus mode & state">
            <div className="flex flex-wrap gap-x-3 gap-y-2">
              <Segmented
                dark
                label="Campus mode"
                value={controls.zoneMode}
                onChange={(zoneMode) => setControls({ zoneMode })}
                options={[
                  { value: 'FACULTY', label: 'Faculty' },
                  { value: 'DORM', label: 'Dorm' },
                ]}
              />
              <Segmented
                dark
                label="Campus state"
                value={controls.campusState}
                onChange={(campusState) => setControls({ campusState })}
                options={CAMPUS_STATES.map((s) => ({
                  value: s.value,
                  label: `${s.name} (${SIM_CONFIG.campusStates[s.value].toFixed(1)}x)`,
                }))}
              />
            </div>
          </Group>

          <Group label={`Simulated clock · ${fmtHour(controls.simulatedHour)}`}>
            <Segmented
              dark
              label="Simulated clock"
              value={controls.simulatedHour}
              onChange={(simulatedHour) => setControls({ simulatedHour })}
              options={CLOCK_PRESETS}
            />
          </Group>

          <Group label="Demo" className="lg:hidden">
            {resetButton}
          </Group>
        </div>
      </div>

      {quick && (
        <div role="status" className="border-t border-alert/40 bg-alert-50 text-alert-700">
          <p className="mx-auto flex max-w-7xl items-start gap-2 px-4 py-2.5 text-sm font-medium sm:px-6">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            Break dropped under 5 min: photo step skipped (0.75x points) and far venues like Lake View are locked;
            routed to nearest Faculty Canteens.
          </p>
        </div>
      )}
    </header>
  )
}
