import { useState } from 'react'
import { AdminImpact } from './components/AdminImpact'
import { AssistantDrawer } from './components/AssistantDrawer'
import { CheckoutPos } from './components/CheckoutPos'
import { HuntSimulator } from './components/HuntSimulator'
import { SimControlBar } from './components/SimControlBar'
import { WalletLedger } from './components/WalletLedger'
import { SimBadge } from './components/ui'
import { useSimStore } from './sim/useSimStore'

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
      <SimControlBar onReset={() => setResetKey((k) => k + 1)} />

      <main id="main" key={resetKey} className="mx-auto max-w-7xl px-4 pt-6 pb-28 sm:px-6">
        {viewMode === 'STUDENT' ? (
          <>
            <div className="mb-6">
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Hunt wasted energy, pay for lunch in points</h1>
              <p className="mt-1 text-slate-600">
                Report empty rooms left running, then spend the CIU points at campus venues. Anonymous, no location
                tracking.
              </p>
            </div>
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
              <div className="min-w-0 space-y-6">
                <HuntSimulator />
                <CheckoutPos />
              </div>
              <div className="lg:sticky lg:top-6">
                <WalletLedger />
              </div>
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

      <footer className="border-t border-ink/10 bg-white">
        <p className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-5 text-sm text-slate-600 sm:px-6">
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
