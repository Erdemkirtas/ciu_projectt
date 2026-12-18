import { useEffect, useRef, useState } from 'react'
import { fmtInt, fmtNum } from './format'

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Counts from the previous value to the new one; jumps straight there under reduced motion. */
export function CountUp({ value, digits = 0, duration = 900 }: { value: number; digits?: number; duration?: number }) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  const first = useRef(true)

  useEffect(() => {
    const start = first.current ? 0 : from.current
    first.current = false
    if (reduced() || start === value) {
      setShown(value)
      from.current = value
      return
    }
    let raf = 0
    const t0 = performance.now()
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / duration)
      const eased = 1 - Math.pow(1 - k, 3)
      setShown(start + (value - start) * eased)
      if (k < 1) raf = requestAnimationFrame(tick)
      else from.current = value
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      from.current = value
    }
  }, [value, duration])

  return <span className="tabular-nums">{digits > 0 ? fmtNum(shown, digits) : fmtInt(shown)}</span>
}
