import { useEffect, useMemo, useState } from 'react'
import { ProfileClaimScreen } from './components/auth/ProfileClaimScreen'
import { BalanceView } from './components/balance/BalanceView'
import { CrewView } from './components/crew/CrewView'
import { ApprovalDrawer } from './components/home/ApprovalDrawer'
import { HomeView } from './components/home/HomeView'
import { SettingsView } from './components/settings/SettingsView'
import { AppShell } from './components/shell/AppShell'
import { NotificationBanner } from './components/shell/NotificationBanner'
import type { ShellRoute } from './components/shell/SplitFloatingDock'
import { ALL_THREE, FLATMATES } from './data/initialChores'
import { useTaskReminders } from './hooks/useTaskReminders'
import { useChoreStore } from './state/useChoreStore'
import type { FlatmateId } from './types/chores'

const ROUTE_INDEX: Record<ShellRoute, number> = {
  home: 0,
  balance: 1,
  crew: 2,
  settings: 3,
}

const VIEWER_STORAGE_KEY = 'flatsync_claimed_profile_v1'

function loadSavedProfile(): FlatmateId | null {
  try {
    const saved = localStorage.getItem(VIEWER_STORAGE_KEY) as FlatmateId | null
    if (saved === 'chandru' || saved === 'somil' || saved === 'mandar') {
      return saved
    }
  } catch {
    // ignore
  }
  return null
}

function AuthenticatedApp({
  viewerId,
  store,
}: {
  viewerId: FlatmateId
  store: ReturnType<typeof useChoreStore>
}) {
  const [route, setRoute] = useState<ShellRoute>('home')
  const [direction, setDirection] = useState(1)
  const [approveOpen, setApproveOpen] = useState(false)
  const [viewingOtherDay, setViewingOtherDay] = useState(false)

  // Auto-remind active viewer once per day if they have due tasks
  useTaskReminders(viewerId, store)

  const handleRouteChange = (next: ShellRoute) => {
    setDirection(ROUTE_INDEX[next] >= ROUTE_INDEX[route] ? 1 : -1)
    if (next !== 'home') setViewingOtherDay(false)
    setRoute(next)
  }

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
      altDayBg={route === 'home' && viewingOtherDay}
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
          store={store}
          onOtherDayChange={setViewingOtherDay}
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

export function App() {
  const store = useChoreStore()
  const [localProfile, setLocalProfile] = useState<FlatmateId | null>(loadSavedProfile)

  // Resolve the active flatmate profile from this device's Firebase UID claim (or local mirror)
  const activeViewerId = useMemo<FlatmateId | null>(() => {
    if (store.authUid) {
      const owned = ALL_THREE.find(
        (id) => store.claimedProfiles[id]?.uid === store.authUid
      )
      if (owned) return owned

      // If Firestore is synced and our localProfile was claimed by another device or released
      if (store.syncStatus === 'synced' && localProfile) {
        const claim = store.claimedProfiles[localProfile]
        if (!claim || claim.uid !== store.authUid) {
          return null
        }
      }
    }
    return localProfile
  }, [store.authUid, store.claimedProfiles, store.syncStatus, localProfile])

  useEffect(() => {
    try {
      if (activeViewerId) {
        localStorage.setItem(VIEWER_STORAGE_KEY, activeViewerId)
      }
    } catch {
      // ignore
    }
  }, [activeViewerId])

  const handleClaim = async (id: FlatmateId) => {
    const res = await store.claimProfile(id)
    if (res.ok) {
      setLocalProfile(id)
      try {
        localStorage.setItem(VIEWER_STORAGE_KEY, id)
      } catch {
        // ignore
      }
    }
    return res
  }

  if (!store.authReady && !activeViewerId) {
    return (
      <div className="min-h-dvh w-full bg-[#E8E6F2] sm:py-6 flex items-center justify-center">
        <div className="rounded-full bg-[#14141B] px-5 py-2.5 text-xs font-extrabold text-white shadow-lg">
          Connecting to FlatSync…
        </div>
      </div>
    )
  }

  if (!activeViewerId) {
    return (
      <ProfileClaimScreen
        claimedProfiles={store.claimedProfiles}
        authUid={store.authUid}
        onClaim={handleClaim}
      />
    )
  }

  return <AuthenticatedApp viewerId={activeViewerId} store={store} />
}

export default App
