import { useState } from 'react'
import { AdminImpact } from './components/AdminImpact'
import { AssistantDrawer } from './components/AssistantDrawer'
import { SimControlBar, SimTopBar } from './components/SimControlBar'
import { StudentApp } from './components/StudentApp'
import { SimBadge } from './components/ui'
import { useSimStore } from './sim/useSimStore'

const HOW_IT_WORKS = [
  { title: 'Spot an empty room', body: 'Lights, projector or AC left on with nobody inside? Scan the room\'s QR code.' },
  { title: 'Prove it in seconds', body: 'A photo and an AI check on long breaks, one tap on short ones. The room powers down.' },
  { title: 'Eat with the points', body: 'Cut the bill, get a free meal, or save tonight\'s leftover meal. Pay with a QR code.' },
]

function App() {
  const viewMode = useSimStore((s) => s.controls.viewMode)
  const [resetKey, setResetKey] = useState(0)

  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-white px-4 py-2 font-semibold text-ciu-700 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <SimTopBar onReset={() => setResetKey((k) => k + 1)} />

      <div
        key={resetKey}
        className="mx-auto grid max-w-[1440px] items-start gap-4 px-4 pt-4 pb-6 sm:px-6 lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-8 lg:pt-6"
      >
        <aside aria-label="Demo controls" className="lg:sticky lg:top-22 lg:max-h-[calc(100dvh-6.5rem)] lg:overflow-y-auto">
          <SimControlBar />
        </aside>

        <main id="main" className="min-w-0">
          {viewMode === 'STUDENT' ? (
            <>
              <h1 className="sr-only">CIU EcoPulse student app</h1>
              <div className="grid items-center gap-10 xl:grid-cols-[400px_minmax(0,1fr)] xl:pl-4">
                <div className="-mx-4 sm:mx-0">
                  <StudentApp />
                </div>
                <ol className="hidden max-w-md space-y-6 xl:block">
                  {HOW_IT_WORKS.map((step, i) => (
                    <li key={step.title} className="flex gap-4">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-ciu font-display text-sm font-semibold text-neon">
                        {i + 1}
                      </span>
                      <span>
                        <span className="block text-lg font-semibold">{step.title}</span>
                        <span className="mt-1 block text-slate-600">{step.body}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            </>
          ) : (
            <>
              <div className="mb-6">
                <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Campus impact and payouts</h1>
                <p className="mt-1 text-slate-600">What EcoPulse saves CIU each month, and where the points go.</p>
              </div>
              <AdminImpact />
            </>
          )}
        </main>
      </div>

      <footer className="border-t border-ink/10 bg-white pb-20 lg:pb-0">
        <p className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-2 px-4 py-5 text-sm text-slate-600 sm:px-6">
          <SimBadge />
          Tariff 7.00 TRY/kWh, 0.45 kg CO2/kWh, prices and impact figures are modeled for the CIU Inter-University
          Hackathon 2026.
        </p>
      </footer>

      <AssistantDrawer key={`assistant-${resetKey}`} />
    </div>
  )
}

export default App
