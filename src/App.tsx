import { useEffect, useState } from 'react'
import { ApprovalDrawer } from './components/home/ApprovalDrawer'
import { HomeView } from './components/home/HomeView'
import { AppShell } from './components/shell/AppShell'
import type { ShellRoute } from './components/shell/SplitFloatingDock'
import { SurfaceCard } from './components/ui/SurfaceCard'
import { FLATMATES } from './data/initialChores'
import { useChoreStore } from './state/useChoreStore'
import type { FlatmateId } from './types/chores'

const ROUTE_INDEX: Record<ShellRoute, number> = {
  home: 0,
  balance: 1,
  crew: 2,
}

const VIEWER_STORAGE_KEY = 'flatsync_viewer_id'

export function App() {
  const store = useChoreStore()
  const [route, setRoute] = useState<ShellRoute>('home')
  const [direction, setDirection] = useState(1)
  const [approveOpen, setApproveOpen] = useState(false)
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

  // Badge on bottom Approve button reflects tasks THIS person can approve right now
  const actionableCount = store.pendingApprovals.filter((item) =>
    item.eligibleApprovers.includes(viewerId)
  ).length

  return (
    <AppShell
      activeRoute={route}
      direction={direction}
      onChangeRoute={handleRouteChange}
      aura={FLATMATES[viewerId].auraTone}
      approveOpen={approveOpen}
      pendingCount={actionableCount}
      onToggleApprove={() => setApproveOpen((prev) => !prev)}
      drawerContent={
        <ApprovalDrawer
          viewerId={viewerId}
          items={store.pendingApprovals}
          onClose={() => setApproveOpen(false)}
        />
      }
    >
      {route === 'home' && (
        <HomeView
          viewerId={viewerId}
          onChangeViewer={setViewerId}
          store={store}
        />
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
