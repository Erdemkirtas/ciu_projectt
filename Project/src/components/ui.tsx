import type { ReactNode } from 'react'
import { CircleX } from 'lucide-react'
import { cx } from './format'

export function SimBadge({ className }: { className?: string }) {
  return (
    <span
      title="Modeled for the demo, not a measured value"
      className={cx(
        'inline-flex shrink-0 items-center rounded-md border border-ciu/25 bg-ciu-50 px-1.5 py-0.5 font-mono text-[11px] leading-none font-semibold tracking-wide text-ciu-700',
        className,
      )}
    >
      [SIMULATED]
    </span>
  )
}

export type Tone = 'save' | 'alert' | 'danger' | 'ciu' | 'neutral'

const TONE: Record<Tone, string> = {
  save: 'bg-save-50 text-save-700 ring-save/30',
  alert: 'bg-alert-50 text-alert-700 ring-alert/35',
  danger: 'bg-danger-50 text-danger-700 ring-danger/30',
  ciu: 'bg-ciu-50 text-ciu-700 ring-ciu/25',
  neutral: 'bg-slate-100 text-slate-700 ring-slate-300',
}

export function Pill({
  tone = 'neutral',
  icon,
  children,
  className,
}: {
  tone?: Tone
  icon?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
        TONE[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  )
}

export function Card({ children, className, labelledBy }: { children: ReactNode; className?: string; labelledBy?: string }) {
  return (
    <section
      aria-labelledby={labelledBy}
      className={cx('rounded-2xl border border-ink/10 bg-white p-4 shadow-[0_1px_2px_rgb(46_46_46/0.06)] sm:p-5', className)}
    >
      {children}
    </section>
  )
}

export function CardHeader({
  id,
  icon,
  title,
  subtitle,
  right,
}: {
  id: string
  icon: ReactNode
  title: string
  subtitle?: string
  right?: ReactNode
}) {
  return (
    <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ciu-50 text-ciu">{icon}</span>
        <div className="min-w-0">
          <h2 id={id} className="text-lg leading-tight font-semibold">
            {title}
          </h2>
          {subtitle && <p className="mt-0.5 text-sm text-slate-600">{subtitle}</p>}
        </div>
      </div>
      {right}
    </header>
  )
}

export function ErrorCard({ code, message }: { code: string; message: string }) {
  return (
    <div role="alert" className="rounded-xl border border-danger/40 bg-danger-50 p-3 text-sm text-danger-700">
      <p className="flex items-center gap-2 font-semibold">
        <CircleX aria-hidden className="size-4 shrink-0" />
        <span className="font-mono">{code}</span>
      </p>
      <p className="mt-1">{message}</p>
    </div>
  )
}

export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  dark = false,
}: {
  label: string
  options: Array<{ value: T; label: ReactNode }>
  value: T
  onChange: (value: T) => void
  dark?: boolean
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx('chip', dark ? 'chip-dark' : 'chip-light')}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Meter({
  label,
  value,
  max,
  tone = 'ciu',
  valueText,
}: {
  label: string
  value: number
  max: number
  tone?: 'ciu' | 'save' | 'alert'
  valueText: string
}) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  const bar = tone === 'save' ? 'bg-save' : tone === 'alert' ? 'bg-alert' : 'bg-ciu'
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
        <span className="text-slate-600">{label}</span>
        <span className="font-semibold tabular-nums">{valueText}</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.min(value, max)}
        aria-valuetext={valueText}
        className="h-2.5 overflow-hidden rounded-full bg-slate-200"
      >
        <div className={cx('h-full rounded-full transition-[width] duration-500', bar)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}
