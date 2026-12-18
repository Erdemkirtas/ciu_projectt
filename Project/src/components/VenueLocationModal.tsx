import { useEffect, useId, useRef, useState } from 'react'
import { Map as MapLibreMap, Marker, NavigationControl, Popup, setWorkerUrl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { Clock, ExternalLink, Footprints, MapPin, WifiOff, X } from 'lucide-react'
import type { Venue } from '../sim/types'
import { fmtCiu, fmtHour, fmtTry, tryToCiu } from './format'
import { SimBadge } from './ui'

// MapTiler keys are browser keys; the fallback lets `npm install && npm run dev` work with zero setup.
const MAPTILER_KEY: string = import.meta.env.VITE_MAPTILER_KEY || 'Mhl28JH3KwT12iX9yrot'
const STYLE_URL = `https://api.maptiler.com/maps/streets-v2/style.json?key=${MAPTILER_KEY}`
const CAMPUS_CENTER = { lng: 33.4184, lat: 35.2202 }
const LOAD_TIMEOUT_MS = 8000

// MapLibre 6 looks for its worker next to its own file, which Vite moves; point it at the bundled worker.
setWorkerUrl(mapWorkerUrl)

type MapState = 'loading' | 'ready' | 'offline'

/** Offline fallback: every venue placed by its coordinates on a plain campus sketch. */
function CampusSketch({ venue, venues }: { venue: Venue; venues: Venue[] }) {
  const W = 320
  const H = 200
  const PAD_X = 40
  const PAD_TOP = 48
  const PAD_BOTTOM = 28
  // Metres east and north; at 35 deg N one degree is about 91 km of longitude and 111 km of latitude.
  const toM = (c: { lng: number; lat: number }) => ({ x: c.lng * 91_000, y: c.lat * 111_000 })
  const pts = venues.flatMap((v) => (v.coordinates ? [toM(v.coordinates)] : []))
  const minX = Math.min(...pts.map((p) => p.x))
  const maxX = Math.max(...pts.map((p) => p.x))
  const minY = Math.min(...pts.map((p) => p.y))
  const maxY = Math.max(...pts.map((p) => p.y))
  const scale = Math.min((W - 2 * PAD_X) / (maxX - minX || 1), (H - PAD_TOP - PAD_BOTTOM) / (maxY - minY || 1))
  const offX = (W - (maxX - minX) * scale) / 2
  const offY = PAD_TOP + (H - PAD_TOP - PAD_BOTTOM - (maxY - minY) * scale) / 2
  const toXY = (c: { lng: number; lat: number }) => {
    const m = toM(c)
    return { x: offX + (m.x - minX) * scale, y: offY + (maxY - m.y) * scale }
  }
  const pin = venue.coordinates ? toXY(venue.coordinates) : null
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" role="img" aria-label={`Campus sketch showing ${venue.name}`}>
      <rect width={W} height={H} fill="#f4efe8" />
      {[1, 2, 3, 4, 5, 6, 7].map((k) => (
        <line key={`v${k}`} x1={k * 40} x2={k * 40} y1={0} y2={H} stroke="#ebe4da" />
      ))}
      {[1, 2, 3, 4].map((k) => (
        <line key={`h${k}`} x1={0} x2={W} y1={k * 40} y2={k * 40} stroke="#ebe4da" />
      ))}
      {venues
        .filter((v) => v.id !== venue.id && v.coordinates)
        .map((v) => {
          const p = toXY(v.coordinates ?? CAMPUS_CENTER)
          return <circle key={v.id} cx={p.x} cy={p.y} r={4} fill="#a1a1aa" stroke="#ffffff" strokeWidth={1.5} />
        })}
      {pin && (
        <g transform={`translate(${pin.x} ${pin.y})`}>
          <circle r={14} fill="#ae1e2f" opacity={0.18} />
          <path d="M0 0 C -7 -9, -8 -13, -8 -16 A 8 8 0 1 1 8 -16 C 8 -13, 7 -9, 0 0 Z" fill="#ae1e2f" />
          <circle cy={-16} r={3} fill="#ffffff" />
          <text y={15} textAnchor="middle" fontSize={11} fontWeight={600} fill="#18181b">
            {venue.name}
          </text>
        </g>
      )}
      <text x={W - 14} y={H - 30} textAnchor="middle" fontSize={11} fontWeight={700} fill="#52525b">
        N
      </text>
      <path d={`M${W - 14} ${H - 26} l -4 9 h 8 z`} transform={`rotate(180 ${W - 14} ${H - 21.5})`} fill="#52525b" />
    </svg>
  )
}

export function VenueLocationModal({ venue, venues, onClose }: { venue: Venue; venues: Venue[]; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const mapEl = useRef<HTMLDivElement>(null)
  const [mapState, setMapState] = useState<MapState>('loading')
  const titleId = useId()

  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])

  useEffect(() => {
    const el = mapEl.current
    const c = venue.coordinates
    if (!el || !c || !navigator.onLine) {
      setMapState('offline')
      return
    }
    setMapState('loading')
    let settled = false
    let map: MapLibreMap | null = null
    const fail = () => {
      if (settled) return
      settled = true
      setMapState('offline')
    }
    const timer = window.setTimeout(fail, LOAD_TIMEOUT_MS)
    try {
      map = new MapLibreMap({ container: el, style: STYLE_URL, center: [c.lng, c.lat], zoom: 16.3, attributionControl: { compact: true } })
      map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
      for (const v of venues) {
        if (v.id === venue.id || !v.coordinates) continue
        const dot = document.createElement('span')
        dot.className = 'block size-2.5 rounded-full border-2 border-white bg-zinc-400 shadow'
        dot.title = v.name
        new Marker({ element: dot }).setLngLat([v.coordinates.lng, v.coordinates.lat]).addTo(map)
      }
      new Marker({ color: '#ae1e2f' })
        .setLngLat([c.lng, c.lat])
        .setPopup(new Popup({ offset: 28, closeButton: false }).setText(venue.name))
        .addTo(map)
        .togglePopup()
      map.once('load', () => {
        if (settled) return
        settled = true
        window.clearTimeout(timer)
        map?.resize()
        setMapState('ready')
      })
      map.on('error', fail)
    } catch {
      fail()
    }
    return () => {
      window.clearTimeout(timer)
      map?.remove()
    }
  }, [venue, venues])

  const close = () => ref.current?.close()
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venue.mapsQuery ?? `${venue.name}, Cyprus International University`)}`

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[min(100%-1.5rem,34rem)] overflow-hidden rounded-2xl bg-white p-0 text-ink shadow-2xl backdrop:bg-[#2a0710]/60 backdrop:backdrop-blur-sm"
    >
      <div className="max-h-[92dvh] overflow-y-auto">
        <div className="brand-surface flex items-start justify-between gap-3 px-5 pt-5 pb-4">
          <div>
            <p className="text-xs font-medium tracking-wide text-white/80 uppercase">Campus map</p>
            <h2 id={titleId} className="text-lg font-semibold">
              {venue.name}
            </h2>
            <p className="text-sm text-white/85">{venue.campusArea ?? venue.area}</p>
          </div>
          <button
            type="button"
            className="btn size-9 min-h-9 bg-white/10 px-0 text-white ring-1 ring-white/20 hover:bg-white/20"
            aria-label="Close map"
            onClick={close}
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>

        <div className="relative h-64 bg-[#f4efe8] sm:h-72">
          {/* MapLibre sets position: relative on its container, so the sized box is a wrapper. */}
          <div className={mapState === 'offline' ? 'hidden' : 'absolute inset-0'}>
            <div ref={mapEl} role="region" aria-label={`Interactive campus map centred on ${venue.name}`} className="h-full w-full" />
          </div>
          {mapState === 'loading' && (
            <p className="absolute inset-x-0 bottom-3 mx-auto w-fit rounded-full bg-white/90 px-3 py-1 text-xs text-zinc-600 shadow">Loading map…</p>
          )}
          {mapState === 'offline' && (
            <div className="absolute inset-0">
              <CampusSketch venue={venue} venues={venues} />
              <p className="absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-xs text-zinc-600 shadow">
                <WifiOff aria-hidden className="size-3.5" /> Offline sketch: the live map needs a connection
              </p>
            </div>
          )}
        </div>

        <div className="space-y-4 p-5">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="flex items-center gap-1.5 text-xs text-zinc-500">
                <Footprints aria-hidden className="size-3.5" /> Walk
              </dt>
              <dd className="font-medium">{venue.walkMinutes} min from the Faculty Blocks</dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-xs text-zinc-500">
                <Clock aria-hidden className="size-3.5" /> Hours
              </dt>
              <dd className="font-medium tabular-nums">
                {fmtHour(venue.openHour)}–{fmtHour(venue.closeHour)}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="flex items-center gap-1.5 text-xs text-zinc-500">
                <MapPin aria-hidden className="size-3.5" /> Average meal
              </dt>
              <dd className="font-medium tabular-nums">
                {fmtTry(venue.avgPriceTry)} · {fmtCiu(tryToCiu(venue.avgPriceTry))}
              </dd>
            </div>
          </dl>

          {venue.walkingDirections && (
            <section aria-labelledby={`${titleId}-how`} className="rounded-xl bg-canvas p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 id={`${titleId}-how`} className="text-sm font-semibold">
                  How to get there
                </h3>
                <SimBadge />
              </div>
              <p className="mt-1 text-sm text-zinc-600">{venue.walkingDirections}</p>
              <p className="mt-2 text-xs text-zinc-500">Pins and routes are approximate.</p>
            </section>
          )}

          <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary w-full">
            <ExternalLink aria-hidden className="size-4" />
            Open in Google Maps
          </a>
        </div>
      </div>
    </dialog>
  )
}
