'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { User, Session, AuthChangeEvent } from '@supabase/supabase-js'
import { getSupabase, setCachedUid } from '@/lib/supabase'
import { fetchTierInfo, TierInfo } from '@/lib/userTier'
import { setupNewUser } from '@/lib/setupNewUser'
import { withTimeout } from '@/lib/asyncTimeout'

const DEFAULT_TIER: TierInfo = { tier: 1, expiresAt: null, isPro: true, isAdmin: false, isExpired: false }
const FORCE_LOGOUT_KEY = 'hd_force_logged_out'

// AppUser wraps Supabase User and exposes uid for backward compatibility
export interface AppUser {
  uid:         string
  email:       string | null
  displayName: string | null
  photoURL:    string | null
  raw:         User
}

function toAppUser(u: User): AppUser {
  return {
    uid:         u.id,
    email:       u.email ?? null,
    displayName: (u.user_metadata?.display_name as string) ?? null,
    photoURL:    (u.user_metadata?.avatar       as string) ?? null,
    raw:         u,
  }
}

function clearLocalAuthStorage() {
  if (typeof window === 'undefined') return
  for (const key of Object.keys(localStorage)) {
    if ((key.startsWith('sb-') && key.includes('-auth-token')) || key.startsWith('supabase.auth.')) {
      localStorage.removeItem(key)
    }
  }
  localStorage.removeItem('oauth_provider_token')
  localStorage.removeItem('oauth_provider_refresh_token')
}

export function markForceLoggedOut() {
  if (typeof window === 'undefined') return
  sessionStorage.setItem(FORCE_LOGOUT_KEY, '1')
  clearLocalAuthStorage()
  setCachedUid('')
}

function consumeForceLoggedOut(): boolean {
  if (typeof window === 'undefined') return false
  const forced = sessionStorage.getItem(FORCE_LOGOUT_KEY) === '1'
  if (forced) {
    sessionStorage.removeItem(FORCE_LOGOUT_KEY)
    clearLocalAuthStorage()
    setCachedUid('')
  }
  return forced
}

interface AuthContextValue {
  user:        AppUser | null
  loading:     boolean
  tierInfo:    TierInfo
  tierLoading: boolean
}

const AuthContext = createContext<AuthContextValue>({
  user: null, loading: true, tierInfo: DEFAULT_TIER, tierLoading: true,
})

function needsTierInfo(): boolean {
  if (typeof window === 'undefined') return false
  const pathname = window.location.pathname
  return pathname === '/admin' || pathname.startsWith('/admin/') || pathname === '/dashboard/admin'
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user,        setUser]        = useState<AppUser | null>(null)
  const [loading,     setLoading]     = useState(true)
  const [tierInfo,    setTierInfo]    = useState<TierInfo>(DEFAULT_TIER)
  const [tierLoading, setTierLoading] = useState(true)

  const loadTier = useCallback(async (uid: string) => {
    setTierLoading(true)
    try {
      const info = await withTimeout(fetchTierInfo(uid), 'auth:tier', 8000)
      setTierInfo(info)
    } catch (err) {
      console.info('[auth] continuing with default tier:', err)
      setTierInfo(DEFAULT_TIER)
    } finally {
      setTierLoading(false)
    }
  }, [])

  const initializeUser = useCallback((appUser: AppUser) => {
    void withTimeout(setupNewUser(appUser.uid, appUser.email ?? ''), 'auth:setup', 8000)
      .catch(err => console.info('[auth] setup deferred after timeout or failure:', err))
    if (needsTierInfo()) {
      void loadTier(appUser.uid)
    } else {
      setTierInfo(DEFAULT_TIER)
      setTierLoading(false)
    }
  }, [loadTier])

  useEffect(() => {
    const sb = getSupabase()
    const forceLoggedOut = consumeForceLoggedOut()

    if (forceLoggedOut) {
      Promise.resolve().then(() => {
        setUser(null)
        setCachedUid('')
        setTierInfo(DEFAULT_TIER)
        setLoading(false)
        setTierLoading(false)
      })
      sb.auth.signOut({ scope: 'local' }).catch(() => {})
    } else {
      // Initial session check
      withTimeout<{ data: { session: Session | null } }>(sb.auth.getSession(), 'auth:init', 8000).then(({ data }) => {
        const session = data.session
        if (session?.user) {
          const appUser = toAppUser(session.user)
          setUser(appUser)
          setCachedUid(appUser.uid)
          setLoading(false)
          initializeUser(appUser)
        } else {
          setLoading(false)
          setTierLoading(false)
        }
      }).catch(err => {
        console.info('[auth] continuing without an initialized session:', err)
        setLoading(false)
        setTierLoading(false)
      })
    }

    // Auth state changes
    const { data: { subscription } } = sb.auth.onAuthStateChange(async (event: AuthChangeEvent, session: Session | null) => {
      if (session?.user) {
        const appUser = toAppUser(session.user)
        setUser(appUser)
        setCachedUid(appUser.uid)
        setLoading(false)

        if (event === 'SIGNED_IN') {
          void withTimeout(setupNewUser(appUser.uid, appUser.email ?? ''), 'auth:setup', 8000)
            .catch(err => console.info('[auth] setup deferred after timeout or failure:', err))
        }
        if (needsTierInfo()) {
          void loadTier(appUser.uid)
        } else {
          setTierInfo(DEFAULT_TIER)
          setTierLoading(false)
        }
      } else {
        setUser(null)
        setCachedUid('')
        setTierInfo(DEFAULT_TIER)
        setLoading(false)
        setTierLoading(false)
      }
    })

    return () => subscription.unsubscribe()
  }, [initializeUser, loadTier])

  return (
    <AuthContext.Provider value={{ user, loading, tierInfo, tierLoading }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() { return useContext(AuthContext) }

export function useUserTier() {
  const { tierInfo, tierLoading } = useContext(AuthContext)
  return { tierInfo, tierLoading }
}
