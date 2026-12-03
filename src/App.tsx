import { useEffect, useState } from 'react'
import { HomeView } from './components/home/HomeView'
import { AppShell } from './components/shell/AppShell'
import type { ShellRoute } from './components/shell/SplitFloatingDock'
import { SurfaceCard } from './components/ui/SurfaceCard'
import { FLATMATES } from './data/initialChores'
import type { FlatmateId } from './types/chores'

const ROUTE_INDEX: Record<ShellRoute, number> = {
  home: 0,
  balance: 1,
  crew: 2,
}

const VIEWER_STORAGE_KEY = 'flatsync_viewer_id'

export function App() {
  const [route, setRoute] = useState<ShellRoute>('home')
  const [direction, setDirection] = useState(1)
  const [orbOpen, setOrbOpen] = useState(false)
  const [viewerId, setViewerId] = useState<FlatmateId>(() => {
    try {
      const saved = localStorage.getItem(VIEWER_STORAGE_KEY) as FlatmateId | null
      if (saved === 'chandru' || saved === 'somil' || saved === 'mandar') {
        return saved
      }
    } catch {
      // ignore
    }
    return 'chandru'
  })

  useEffect(() => {
    try {
      localStorage.setItem(VIEWER_STORAGE_KEY, viewerId)
    } catch {
      // ignore
    }
  }, [viewerId])

  const handleRouteChange = (next: ShellRoute) => {
    setDirection(ROUTE_INDEX[next] >= ROUTE_INDEX[route] ? 1 : -1)
    setRoute(next)
  }

  return (
    <AppShell
      activeRoute={route}
      direction={direction}
      onChangeRoute={handleRouteChange}
      aura={FLATMATES[viewerId].auraTone}
      orbOpen={orbOpen}
      onToggleOrb={() => setOrbOpen((prev) => !prev)}
      drawerContent={
        <div>
          <span className="text-xs font-bold tracking-widest uppercase text-white/50">
            Next Feature Slot
          </span>
          <h3 className="font-display mt-1 text-2xl font-extrabold tracking-tight">
            Quick Batch Sheet
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-white/70">
            Reserved for batch activity submission &amp; Chandru&apos;s approval queue once Home is locked.
          </p>
        </div>
      }
    >
      {route === 'home' && (
        <HomeView viewerId={viewerId} onChangeViewer={setViewerId} />
      )}

      {route === 'balance' && (
        <SurfaceCard className="p-6">
          <span className="text-xs font-bold uppercase tracking-wider text-[#646373]">
            Upcoming Feature
          </span>
          <h2 className="font-display mt-1 text-2xl font-extrabold text-[#111116]">
            Effort Balance
          </h2>
          <p className="mt-1.5 text-sm text-[#646373]">
            Will be built after we test and lock the Home screen.
          </p>
        </SurfaceCard>
      )}

      {route === 'crew' && (
        <SurfaceCard className="p-6">
          <span className="text-xs font-bold uppercase tracking-wider text-[#646373]">
            Upcoming Feature
          </span>
          <h2 className="font-display mt-1 text-2xl font-extrabold text-[#111116]">
            Flat Crew &amp; Holidays
          </h2>
          <p className="mt-1.5 text-sm text-[#646373]">
            Will be built after we test and lock the Home screen.
          </p>
        </SurfaceCard>
      )}
    </AppShell>
  )
}

export default App
