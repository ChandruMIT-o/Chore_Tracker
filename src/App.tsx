import { useEffect, useState } from 'react'
import { BalanceView } from './components/balance/BalanceView'
import { CrewView } from './components/crew/CrewView'
import { ApprovalDrawer } from './components/home/ApprovalDrawer'
import { HomeView } from './components/home/HomeView'
import { SettingsView } from './components/settings/SettingsView'
import { AppShell } from './components/shell/AppShell'
import { NotificationBanner } from './components/shell/NotificationBanner'
import type { ShellRoute } from './components/shell/SplitFloatingDock'
import { FLATMATES } from './data/initialChores'
import { useTaskReminders } from './hooks/useTaskReminders'
import { useChoreStore } from './state/useChoreStore'
import type { FlatmateId } from './types/chores'

const ROUTE_INDEX: Record<ShellRoute, number> = {
  home: 0,
  balance: 1,
  crew: 2,
  settings: 3,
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

  // Auto-remind active viewer once per day if they have due tasks
  useTaskReminders(viewerId, store)

  // Badge on bottom Approve button reflects tasks THIS person can approve right now
  const actionableCount = store.pendingApprovals.filter((item) =>
    item.eligibleApprovers.includes(viewerId)
  ).length

  const unreadForViewer = store.notifications.filter(
    (n) => n.to === viewerId && !n.read
  )
  const latestUnread = unreadForViewer[0] ?? null

  return (
    <AppShell
      activeRoute={route}
      direction={direction}
      onChangeRoute={handleRouteChange}
      aura={FLATMATES[viewerId].auraTone}
      approveOpen={approveOpen}
      pendingCount={actionableCount}
      unreadAlertsCount={unreadForViewer.length}
      onToggleApprove={() => setApproveOpen((prev) => !prev)}
      topBanner={
        <NotificationBanner
          notification={latestUnread}
          onDismiss={store.markNotificationRead}
          onOpenCrew={() => handleRouteChange('crew')}
        />
      }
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
        <BalanceView
          viewerId={viewerId}
          store={store}
          onOpenSettings={() => handleRouteChange('settings')}
        />
      )}

      {route === 'crew' && <CrewView viewerId={viewerId} store={store} />}

      {route === 'settings' && (
        <SettingsView viewerId={viewerId} store={store} />
      )}
    </AppShell>
  )
}

export default App
