import { useState } from 'react'
import { AdminImpact } from './components/AdminImpact'
import { AssistantDrawer } from './components/AssistantDrawer'
import { CheckoutPos } from './components/CheckoutPos'
import { HuntSimulator } from './components/HuntSimulator'
import { MobileHeader, MobileTabBar, Sidebar } from './components/Navigation'
import { PAGES } from './components/pages'
import type { Page } from './components/pages'
import { SimControlBar } from './components/SimControlBar'
import { LedgerToasts } from './components/Toasts'
import { RoomScanner } from './components/RoomScanner'
import { SimBadge } from './components/ui'
import { WalletLedger } from './components/WalletLedger'
import { useSimStore } from './sim/useSimStore'

function App() {
  const [page, setPage] = useState<Page>('hunt')
  const [resetKey, setResetKey] = useState(0)
  const [scanOpen, setScanOpen] = useState(false)
  const [huntFocus, setHuntFocus] = useState<{ zoneId: string | null; n: number }>({ zoneId: null, n: 0 })
  const setControls = useSimStore((s) => s.setControls)
  const resetSimulation = useSimStore((s) => s.resetSimulation)

  const navigate = (next: Page) => {
    setPage(next)
    setControls({ viewMode: next === 'impact' ? 'ADMIN' : 'STUDENT' })
    window.scrollTo({ top: 0 })
  }

  const reset = () => {
    resetSimulation()
    setControls({ viewMode: page === 'impact' ? 'ADMIN' : 'STUDENT' })
    setResetKey((k) => k + 1)
  }

  const openPhotoReport = (zoneId: string) => {
    const zone = useSimStore.getState().zones.find((z) => z.id === zoneId)
    if (zone) setControls({ zoneMode: zone.zoneType === 'DORM' ? 'DORM' : 'FACULTY' })
    setHuntFocus((f) => ({ zoneId, n: f.n + 1 }))
    navigate('hunt')
  }

  const meta = PAGES[page]

  return (
    <div className="min-h-dvh lg:pl-64">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-ciu-700 shadow focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <Sidebar page={page} onNavigate={navigate} onReset={reset} onScan={() => setScanOpen(true)} />
      <MobileHeader />
      <SimControlBar onReset={reset} />

      <main id="main" key={resetKey} className="mx-auto max-w-6xl px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:pt-8 lg:pb-12">
        {page !== 'hunt' && page !== 'impact' && (
          <header className="mb-6">
            <h1 className="text-2xl font-semibold tracking-tight">{meta.title}</h1>
            <p className="mt-1 text-sm text-zinc-500">{meta.description}</p>
          </header>
        )}

        {page === 'hunt' && (
          <HuntSimulator key={`hunt-${huntFocus.n}`} initialZoneId={huntFocus.zoneId} onScan={() => setScanOpen(true)} />
        )}
        {page === 'eat' && <CheckoutPos />}
        {page === 'wallet' && <WalletLedger onSpend={() => navigate('eat')} />}
        {page === 'impact' && <AdminImpact />}

        <footer className="mt-12 flex flex-wrap items-center gap-2 border-t border-zinc-200 pt-5 text-xs text-zinc-500">
          <SimBadge />
          Tariff 7.00 TRY/kWh, 0.45 kg CO2/kWh, prices and impact figures are modeled for the CIU Inter-University
          Hackathon 2026.
        </footer>
      </main>

      <MobileTabBar page={page} onNavigate={navigate} onScan={() => setScanOpen(true)} />
      {scanOpen && <RoomScanner key={`scan-${resetKey}`} onClose={() => setScanOpen(false)} onPhotoReport={openPhotoReport} />}
      <LedgerToasts />
      <AssistantDrawer key={`assistant-${resetKey}`} />
    </div>
  )
}

export default App
