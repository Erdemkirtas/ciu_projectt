import type { ReactNode } from 'react'
import { CircleAlert } from 'lucide-react'
import { cx } from './format'

/** Required on every modeled tariff, factor, price and impact figure. */
export function SimBadge({ className }: { className?: string }) {
  return (
    <span
      title="Modeled for the demo, not a measured value"
      className={cx(
        'inline-flex shrink-0 items-center rounded border border-zinc-300 bg-zinc-50 px-1 py-px font-mono text-[10px] leading-4 font-medium tracking-wide text-zinc-600',
        className,
      )}
    >
      [SIMULATED]
    </span>
  )
}

export type Tone = 'save' | 'alert' | 'danger' | 'ciu' | 'neutral'

const TONE: Record<Tone, string> = {
  save: 'bg-save-50 text-save-700 ring-save/20',
  alert: 'bg-alert-50 text-alert-700 ring-alert/25',
  danger: 'bg-danger-50 text-danger-700 ring-danger/20',
  ciu: 'bg-ciu-50 text-ciu-700 ring-ciu/20',
  neutral: 'bg-zinc-50 text-zinc-700 ring-zinc-200',
}

const DOT: Record<Tone, string> = {
  save: 'bg-save',
  alert: 'bg-alert',
  danger: 'bg-danger',
  ciu: 'bg-ciu',
  neutral: 'bg-zinc-400',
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
        'inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
        TONE[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  )
}

export function Status({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium whitespace-nowrap text-zinc-700">
      <span aria-hidden className={cx('size-1.5 rounded-full', DOT[tone])} />
      {children}
    </span>
  )
}

export function Card({ children, className, labelledBy }: { children: ReactNode; className?: string; labelledBy?: string }) {
  return (
    <section aria-labelledby={labelledBy} className={cx('card', className)}>
      {children}
    </section>
  )
}

export function CardHeader({
  id,
  title,
  subtitle,
  right,
}: {
  id: string
  icon?: ReactNode
  title: string
  subtitle?: string
  right?: ReactNode
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 px-5 py-4">
      <div className="min-w-0">
        <h2 id={id} className="text-[15px] leading-6 font-semibold">
          {title}
        </h2>
        {subtitle && <p className="text-sm text-zinc-500">{subtitle}</p>}
      </div>
      {right}
    </header>
  )
}

export function ErrorCard({ code, message }: { code: string; message: string }) {
  return (
    <div role="alert" className="flex gap-3 rounded-lg border border-danger/25 bg-danger-50 p-3 text-sm text-danger-700">
      <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div>
        <p className="font-mono text-xs font-semibold">{code}</p>
        <p className="mt-0.5">{message}</p>
      </div>
    </div>
  )
}

export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: Array<{ value: T; label: ReactNode; title?: string }>
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="seg">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          title={o.title}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className="seg-item"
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
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
        <span className="text-zinc-600">{label}</span>
        <span className="font-medium tabular-nums">{valueText}</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.min(value, max)}
        aria-valuetext={valueText}
        className="h-1.5 overflow-hidden rounded-full bg-zinc-100"
      >
        <div className={cx('h-full rounded-full transition-[width] duration-500', DOT[tone])} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

export function Stat({ label, value, hint, sim = true }: { label: string; value: ReactNode; hint?: ReactNode; sim?: boolean }) {
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-zinc-500">{label}</p>
        {sim && <SimBadge />}
      </div>
      <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-zinc-500">{hint}</p>}
    </div>
  )
}
