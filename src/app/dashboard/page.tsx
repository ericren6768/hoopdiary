'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useAuth, useUserTier } from '@/contexts/AuthContext'
import {
  getGames, getActiveSeason, setActiveSeason,
  getSeasonsList, saveSeasonsList, loadSeasonData,
  getSeasonMeta, saveSeasonMeta, upsertGame, deleteGame, getPendingGameSyncCount,
} from '@/lib/games'
import { GameRecord, getGameMadeShots, getGameSummary } from '@/types/game'
import { getSupabase, getSessionToken } from '@/lib/supabase'
import { formatBasketballExperience } from '@/lib/playerProfile'
import { getDrillById } from '@/data/drills'
import { CheerFrom, CHEER_TYPES } from '@/lib/buddies'
import { FEATURE_FLAGS } from '@/lib/featureFlags'
import SyncStatusPill, { SyncStatus } from '@/components/SyncStatusPill'
import { useToast } from '@/components/ToastProvider'
import { AssistIcon, BasketballIcon, CheckIcon, CloudIcon, CogIcon, DumbbellIcon, FlameIcon, HeartIcon, LinkIcon, LockIcon } from '@/components/AppIcons'

interface UserProfile { displayName: string; avatar: string | null; position: string; basketballStartedOn: string; streak: number }

interface TodayPlan { total: number; completed: number; minutes: number }

function loadTodayPlan(): TodayPlan {
  try {
    const today = new Date().toISOString().slice(0, 10)
    const raw = localStorage.getItem(`hd_plan_${today}`)
    if (!raw) return { total: 0, completed: 0, minutes: 0 }
    const plan = JSON.parse(raw) as { drills: { drillId: string; completed: boolean }[] }
    const drills = plan.drills ?? []
    const minutes = drills.reduce((s, d) => s + (getDrillById(d.drillId)?.durationMinutes ?? 0), 0)
    return { total: drills.length, completed: drills.filter(d => d.completed).length, minutes }
  } catch { return { total: 0, completed: 0, minutes: 0 } }
}

async function fetchProfile(uid: string): Promise<UserProfile> {
  try {
    const { data } = await getSupabase()
      .from('users').select('display_name, avatar, position, basketball_started_on, streak').eq('id', uid).single()
    if (data) {
      if (data.display_name) localStorage.setItem(`hd_name_${uid}`, data.display_name)
      if (data.avatar)       localStorage.setItem(`hd_avatar_${uid}`, data.avatar)
      if (data.position)     localStorage.setItem(`hd_pos_${uid}`, data.position)
      if (data.basketball_started_on) localStorage.setItem(`hd_basketball_started_on_${uid}`, data.basketball_started_on)
      return {
        displayName: data.display_name ?? '',
        avatar: data.avatar ?? null,
        position: data.position ?? '',
        basketballStartedOn: data.basketball_started_on ?? '',
        streak: data.streak ?? 0,
      }
    }
  } catch { /* offline — fall through to localStorage */ }
  return {
    displayName: localStorage.getItem(`hd_name_${uid}`) ?? '',
    avatar:      localStorage.getItem(`hd_avatar_${uid}`) ?? null,
    position:    localStorage.getItem(`hd_pos_${uid}`) ?? '',
    basketballStartedOn: localStorage.getItem(`hd_basketball_started_on_${uid}`) ?? '',
    streak:      0,
  }
}

async function withDashboardTimeout<T>(label: string, promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`dashboard:${label} timed out`)), 12000)
  })
  try {
    return await Promise.race([promise, timeout])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

function isDashboardTimeout(err: unknown): boolean {
  return err instanceof Error && err.message.startsWith('dashboard:')
}

function calcGamePoints(g: GameRecord) {
  return getGameSummary(g).points
}

function gameResult(g: GameRecord): 'W' | 'L' | 'D' | null {
  if (!g.myTeamScore || !g.opponentScore) return null
  const my = Number(g.myTeamScore), opp = Number(g.opponentScore)
  return my > opp ? 'W' : my < opp ? 'L' : 'D'
}

function formatRelTime(ts: number): string {
  const diff = Date.now() - ts
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

function getSyncStatus(count: number): SyncStatus {
  return count > 0 ? (navigator.onLine === false ? 'offline' : 'pending') : 'synced'
}

function CheerTypeIcon({ type }: { type?: string }) {
  const iconProps = { size: 22, strokeWidth: 2 }
  if (type === 'fire') return <FlameIcon {...iconProps} />
  if (type === 'support') return <HeartIcon {...iconProps} />
  if (type === 'ball') return <BasketballIcon {...iconProps} />
  return <AssistIcon {...iconProps} />
}

export default function HomePage() {
  const { user, loading } = useAuth()
  const { tierInfo }      = useUserTier()
  const router = useRouter()
  const { showToast } = useToast()

  const [games, setGames] = useState<GameRecord[]>([])
  const [fetching, setFetching] = useState(true)
  const [pendingSyncCount, setPendingSyncCount] = useState(0)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synced')
  const [season, setSeason] = useState('')
  const [allSeasons, setAllSeasons] = useState<string[]>([])
  const [profile, setProfile] = useState<UserProfile>({ displayName: '', avatar: null, position: '', basketballStartedOn: '', streak: 0 })
  const [todayPlan, setTodayPlan] = useState<TodayPlan>({ total: 0, completed: 0, minutes: 0 })
  const [cheers, setCheers] = useState<CheerFrom[]>([])
  const hasLoadedRef = useRef(false)
  const previousPendingSyncCount = useRef(0)

  const [inviteHintDismissed, setInviteHintDismissed] = useState(() =>
    typeof window !== 'undefined' && localStorage.getItem('hd_invite_hint_dismissed') === '1'
  )

  // New game modal state (2 steps)
  const [newGameModal, setNewGameModal] = useState(false)
  const [newGameStep, setNewGameStep] = useState<'season' | 'opponent'>('season')
  const [pendingSeason, setPendingSeason] = useState('')
  const [opponentInput, setOpponentInput] = useState('')
  const [gameDate, setGameDate] = useState('')
  const [creatingGame, setCreatingGame] = useState(false)
  const [pastNames, setPastNames] = useState<string[]>([])

  // Edit upcoming game modal
  const [editSched, setEditSched] = useState<GameRecord | null>(null)
  const [editSchedName, setEditSchedName] = useState('')
  const [editSchedDate, setEditSchedDate] = useState('')

  // Share state
  const [shareLoading, setShareLoading] = useState<string | null>(null)
  const [shareCopied, setShareCopied] = useState(false)

  // Season manage modal
  const [manageOpen, setManageOpen] = useState(false)
  const [newSeasonInput, setNewSeasonInput] = useState('')

  useEffect(() => {
    if (!loading && !user) {
      queueMicrotask(() => setFetching(false))
      router.replace('/login')
    }
  }, [user, loading, router])

  const loadData = useCallback(async () => {
    if (!user) {
      if (!loading) setFetching(false)
      return
    }
    const isInitialLoad = !hasLoadedRef.current
    if (isInitialLoad) setFetching(true)
    try {
      await withDashboardTimeout('season', loadSeasonData(user.uid)).catch(err => {
        if (!isDashboardTimeout(err)) throw err
        // Season data is cached locally, so the dashboard can continue rendering while the remote request settles.
      })
      const all = await withDashboardTimeout('games', getGames(user.uid))
      setGames(all)
      const syncCount = getPendingGameSyncCount(user.uid)
      if (previousPendingSyncCount.current > 0 && syncCount === 0) showToast('Offline game changes synced.', 'success')
      previousPendingSyncCount.current = syncCount
      setPendingSyncCount(syncCount)
      setSyncStatus(getSyncStatus(syncCount))
      const act = getActiveSeason()
      setSeason(act)
      const sl = getSeasonsList()
      setAllSeasons(sl.length ? sl : act ? [act] : [])
      setProfile(await withDashboardTimeout('profile', fetchProfile(user.uid)))
      setTodayPlan(loadTodayPlan())
    } catch (err) {
      console.warn('[dashboard] using available cached data after load issue:', err)
    } finally {
      hasLoadedRef.current = true
      if (isInitialLoad) setFetching(false)
    }
  }, [user, loading, showToast])

  useEffect(() => {
    const refreshSyncStatus = () => setSyncStatus(getSyncStatus(pendingSyncCount))
    window.addEventListener('online', refreshSyncStatus)
    window.addEventListener('offline', refreshSyncStatus)
    return () => {
      window.removeEventListener('online', refreshSyncStatus)
      window.removeEventListener('offline', refreshSyncStatus)
    }
  }, [pendingSyncCount])

  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) void loadData()
    })
    return () => { cancelled = true }
  }, [loadData])

  // Cheers — real-time listener
  useEffect(() => {
    if (!user || !FEATURE_FLAGS.trainingCrew) return
    const supabase = getSupabase()
    const today = new Date().toISOString().slice(0, 10)

    async function fetchCheers() {
      const { data } = await supabase
        .from('cheers').select('from_uid, type, created_at')
        .eq('to_uid', user!.uid).eq('date', today)
      if (!data) return
      const result = await Promise.all(data.map(async (d: { from_uid: string; type: string; created_at: string }) => {
        let displayName = 'Player', avatar: string | undefined
        try {
          const { data: p } = await supabase.from('users').select('display_name, avatar').eq('id', d.from_uid).single() as { data: { display_name: string | null; avatar: string | null } | null }
          if (p) { displayName = p.display_name ?? 'Player'; avatar = p.avatar ?? undefined }
        } catch { /* ignore */ }
        return { fromUid: d.from_uid, displayName, avatar, createdAt: d.created_at ? new Date(d.created_at).getTime() : 0, type: d.type ?? 'grind' } as CheerFrom
      }))
      setCheers(result.sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1)))
    }

    fetchCheers()
    const channel = supabase.channel('cheers-home')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'cheers', filter: `to_uid=eq.${user.uid}` }, fetchCheers)
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [user])

  // Separate scheduled (upcoming) from played games
  const scheduledGames = games.filter(g => g.scheduled).sort((a, b) => a.date - b.date)
  const playedGames    = games.filter(g => !g.scheduled)

  // Derived stats — played games only
  const totalPts   = playedGames.reduce((s, g) => s + calcGamePoints(g), 0)
  const totalMakes = playedGames.reduce((s, g) => s + getGameMadeShots(g), 0)
  const totalGames = playedGames.length
  const scored     = playedGames.filter(g => g.myTeamScore && g.opponentScore)
  const wins       = scored.filter(g => Number(g.myTeamScore) > Number(g.opponentScore)).length
  const winRate    = scored.length > 0 ? Math.round((wins / scored.length) * 100) : null
  const avgPts     = totalGames > 0 ? Math.round(totalPts / totalGames) : 0
  const lastGame   = playedGames[0] ?? null
  const basketballExperience = formatBasketballExperience(profile.basketballStartedOn)


  function openNewGame() {
    const names = [...new Set(games.map(g => g.name).filter(n => n && n !== 'New Game'))]
    setPastNames(names)
    setOpponentInput('')
    setGameDate(new Date().toISOString().slice(0, 10))
    setPendingSeason(season || (allSeasons.length >= 1 ? allSeasons[0] : ''))
    setNewGameStep('season')
    setNewGameModal(true)
  }

  function closeNewGame() {
    setNewGameModal(false)
    setOpponentInput('')
  }

  async function createGame() {
    if (!opponentInput.trim() || !user) return
    setCreatingGame(true)
    const id   = Date.now().toString()
    const name = opponentInput.trim()
    const date = gameDate ? new Date(gameDate + 'T12:00:00').getTime() : Date.now()
    const game: GameRecord = { id, name, date, season: pendingSeason, shots: [], scheduled: true }
    switchSeason(pendingSeason)
    await upsertGame(game)
    const syncCount = getPendingGameSyncCount(user.uid)
    previousPendingSyncCount.current = syncCount
    setPendingSyncCount(syncCount)
    setSyncStatus(getSyncStatus(syncCount))
    closeNewGame()
    setCreatingGame(false)
    await loadData()
  }

  async function handleStartScheduled(game: GameRecord) {
    await upsertGame({ ...game, scheduled: false })
    const syncCount = getPendingGameSyncCount(user?.uid)
    previousPendingSyncCount.current = syncCount
    setPendingSyncCount(syncCount)
    setSyncStatus(getSyncStatus(syncCount))
    router.push(`/dashboard/game/${game.id}?name=${encodeURIComponent(game.name)}&season=${encodeURIComponent(game.season ?? '')}`)
  }

  async function handleShareGame(gameId: string) {
    if (!user || shareLoading) return
    setShareLoading(gameId)
    try {
      const token = await getSessionToken()
      const res   = await fetch(`/api/game/${gameId}/share`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      if (data.url) {
        if (navigator.share) {
          await navigator.share({ title: 'Record my game', text: 'Help me record this game in HoopDiary', url: data.url })
        } else {
          await navigator.clipboard.writeText(data.url)
          setShareCopied(true)
          setTimeout(() => setShareCopied(false), 2000)
        }
      }
    } catch { }
    setShareLoading(null)
  }

  function openEditSched(game: GameRecord) {
    setEditSched(game)
    setEditSchedName(game.name)
    setEditSchedDate(new Date(game.date).toISOString().slice(0, 10))
  }

  async function saveEditSched() {
    if (!editSched || !user) return
    const date = editSchedDate ? new Date(editSchedDate + 'T12:00:00').getTime() : editSched.date
    await upsertGame({ ...editSched, name: editSchedName.trim() || editSched.name, date })
    const syncCount = getPendingGameSyncCount(user.uid)
    previousPendingSyncCount.current = syncCount
    setPendingSyncCount(syncCount)
    setSyncStatus(getSyncStatus(syncCount))
    setEditSched(null)
    await loadData()
  }

  async function deleteSchedGame(game: GameRecord) {
    if (!user) return
    if (!window.confirm(`Delete scheduled game vs ${game.name}?`)) return
    await deleteGame(user.uid, game.id)
    const syncCount = getPendingGameSyncCount(user.uid)
    previousPendingSyncCount.current = syncCount
    setPendingSyncCount(syncCount)
    setSyncStatus(getSyncStatus(syncCount))
    setEditSched(null)
    await loadData()
  }

  function switchSeason(s: string) {
    setActiveSeason(s)
    setSeason(s)
    setManageOpen(false)
  }

  async function persistQuickSeason(name: string) {
    const meta = getSeasonMeta()
    if (!meta[name]) {
      await saveSeasonMeta({ ...meta, [name]: { name, icon: 'trophy' } })
    }
  }

  function createSeason() {
    const name = newSeasonInput.trim()
    if (!name) return
    const updated = [...new Set([...allSeasons, name])]
    saveSeasonsList(updated)
    persistQuickSeason(name).catch(() => {})
    setAllSeasons(updated)
    switchSeason(name)
    setPendingSeason(name)
    setNewSeasonInput('')
  }

  function createSeasonAndContinue() {
    const name = newSeasonInput.trim()
    if (!name) return
    const updated = [...new Set([...allSeasons, name])]
    saveSeasonsList(updated)
    persistQuickSeason(name).catch(() => {})
    setAllSeasons(updated)
    switchSeason(name)
    setPendingSeason(name)
    setNewSeasonInput('')
    setNewGameStep('opponent')
  }

  const result = lastGame ? gameResult(lastGame) : null
  const resultColor = result === 'W' ? '#4caf50' : result === 'L' ? '#ff7351' : '#ff9159'

  if (loading || fetching) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#121212' }}>
        <div className="w-8 h-8 border-4 rounded-full animate-spin" style={{ borderColor: '#ff9159', borderTopColor: 'transparent' }} />
      </div>
    )
  }

  return (
    <div style={{ background: '#0d0d0d', minHeight: '100vh' }}>
      <div className="max-w-lg mx-auto">

        {/* ══ HERO ══════════════════════════════════════════════════════════ */}
        <div className="relative overflow-hidden" style={{ background: 'linear-gradient(150deg, #221508 0%, #141414 55%, #0d0d0d 100%)' }}>
          {/* Glow blobs */}
          <div style={{ position: 'absolute', top: -100, left: -80, width: 340, height: 340, background: 'radial-gradient(circle, rgba(255,115,35,0.22) 0%, transparent 65%)', pointerEvents: 'none' }} />
          <div style={{ position: 'absolute', bottom: -40, right: -40, width: 200, height: 200, background: 'radial-gradient(circle, rgba(255,90,20,0.08) 0%, transparent 70%)', pointerEvents: 'none' }} />

          {/* Player row */}
          <div className="relative flex items-center gap-5 px-5 pt-14 pb-6">
            {/* Avatar — large */}
            <div className="flex-shrink-0" style={{ width: 96, height: 96, borderRadius: '50%', overflow: 'hidden', border: '2.5px solid rgba(255,145,89,0.6)', boxShadow: '0 0 0 6px rgba(255,100,30,0.08), 0 0 40px rgba(255,110,30,0.5), 0 0 80px rgba(255,110,30,0.18)' }}>
              {(profile.avatar || user?.photoURL) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profile.avatar || user!.photoURL!} alt="avatar" referrerPolicy="no-referrer" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg,#ff9159,#ff6b35)', color: '#000', fontWeight: 900, fontSize: 36 }}>
                  {(profile.displayName || user?.displayName || user?.email || 'P')[0].toUpperCase()}
                </div>
              )}
            </div>

            {/* Info */}
            <div className="flex-1 min-w-0">
              <p className="font-black text-white leading-none tracking-tight" style={{ fontSize: 28, letterSpacing: '-0.5px' }}>
                {(profile.displayName || user?.displayName || 'PLAYER').toUpperCase()}
              </p>
              {profile.position && (
                <p className="font-black tracking-widest mt-1.5" style={{ fontSize: 11, color: '#ff9159' }}>
                  {profile.position.toUpperCase()}
                </p>
              )}
              {basketballExperience && (
                <p className="font-black tracking-widest mt-1.5" style={{ fontSize: 11, color: 'var(--hd-subtle)' }}>
                  {basketballExperience}
                </p>
              )}
              <div className="flex items-center gap-2 mt-2.5 flex-wrap">
                {tierInfo.isAdmin && (
                  <Link href="/admin" className="font-black px-2.5 py-0.5 rounded-full inline-flex items-center gap-1" style={{ fontSize: 11, background: 'rgba(255,145,89,0.08)', color: '#ff9159', border: '1px solid rgba(255,145,89,0.2)' }}>
                    <CogIcon size={12} strokeWidth={2.2} /> Admin
                  </Link>
                )}
              </div>
            </div>
          </div>

          {/* Stats strip */}
          <div className="relative" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
            <div className="grid grid-cols-3">
              {[
                { v: totalPts,   l: 'TOTAL PTS', accent: true  },
                { v: totalMakes, l: 'MAKES',     accent: false },
                { v: totalGames, l: 'GAMES',     accent: false },
              ].map((s, i) => (
                <div key={s.l} className="text-center py-4" style={{ borderLeft: i > 0 ? '1px solid rgba(255,255,255,0.05)' : 'none' }}>
                  <p className="font-black leading-none" style={{ fontSize: 25, color: s.accent ? '#ff9159' : '#f4f4f4' }}>{s.v}</p>
                  <p className="font-bold tracking-widest mt-1.5" style={{ fontSize: 11, color: 'var(--hd-subtle)' }}>{s.l}</p>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2" style={{ borderTop: '1px solid rgba(255,255,255,0.05)', background: 'rgba(13,13,13,0.28)' }}>
              {[
                { v: winRate !== null ? `${winRate}%` : '-', l: 'WIN RATE' },
                { v: avgPts, l: 'AVG PTS' },
              ].map((s, i) => (
                <div key={s.l} className="text-center py-3" style={{ borderLeft: i > 0 ? '1px solid rgba(255,255,255,0.05)' : 'none' }}>
                  <p className="font-black leading-none" style={{ fontSize: 18, color: '#d8d8d8' }}>{s.v}</p>
                  <p className="font-bold tracking-widest mt-1.5" style={{ fontSize: 10, color: 'var(--hd-subtle)' }}>{s.l}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ══ CONTENT ════════════════════════════════════════════════════════ */}
        <div className="px-4 pt-4 pb-8 space-y-3">

          {/* NEW GAME */}
          <button onClick={openNewGame}
            className="w-full font-black text-black flex items-center justify-center gap-2.5 transition-opacity hover:opacity-90 hd-primary-action"
            style={{ padding: '18px 0', borderRadius: 18, fontSize: 18 }}>
            <BasketballIcon size={22} strokeWidth={2.1} /> NEW GAME
          </button>
          {pendingSyncCount > 0 && (
            <div className="flex items-center gap-3 px-3 py-2.5 rounded-2xl" style={{ background: '#141414', border: '1px solid rgba(255,255,255,0.06)' }}>
              <SyncStatusPill status={syncStatus} label={`${pendingSyncCount} pending`} />
              <p className="flex-1 text-xs font-semibold leading-snug" style={{ color: '#7dd3fc' }}>
                Game changes are saved on this device and will sync when online.
              </p>
            </div>
          )}

          {/* INVITE HINT */}
          {scheduledGames.length > 0 && !inviteHintDismissed && (
            <div className="flex items-center gap-3 px-3 py-2.5 rounded-2xl" style={{ background: 'rgba(12,179,255,0.07)', border: '1px solid rgba(12,179,255,0.18)' }}>
              <span style={{ color: '#7dd3fc', flexShrink: 0 }}><LinkIcon size={18} /></span>
              <p className="flex-1 text-xs font-semibold leading-snug" style={{ color: '#7dd3fc' }}>
                Tap <span className="font-black">Invite</span> to send a link so a friend can record stats for you during the game.
              </p>
              <button onClick={() => { setInviteHintDismissed(true); localStorage.setItem('hd_invite_hint_dismissed', '1') }}
                aria-label="Dismiss invite tip"
                className="flex-shrink-0 w-6 h-6 flex items-center justify-center rounded-full"
                style={{ background: 'rgba(255,255,255,0.06)', color: 'var(--hd-subtle)' }}>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
          )}

          {/* UPCOMING */}
          {scheduledGames.length > 0 && (
            <div style={{ borderRadius: 18, background: '#141414', border: '1px solid rgba(255,255,255,0.06)', overflow: 'hidden' }}>
              {/* Panel header */}
              <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                <p className="font-black tracking-widest" style={{ fontSize: 11, color: '#ff9159' }}>UPCOMING</p>
                <span className="font-black px-2 py-0.5 rounded-full" style={{ fontSize: 11, background: 'rgba(255,145,89,0.12)', color: '#ff9159' }}>{scheduledGames.length}</span>
              </div>
              {/* Game rows */}
              {scheduledGames.map((g, idx) => {
                const gd   = new Date(g.date)
                const now  = new Date(); now.setHours(0,0,0,0)
                const diff = Math.round((new Date(gd.toDateString()).getTime() - now.getTime()) / 86400000)
                const dayLabel = diff === 0 ? 'TODAY' : diff === 1 ? 'TOMORROW' : gd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase()
                const isToday  = diff === 0
                return (
                  <div key={g.id} className="relative" style={{ borderTop: idx > 0 ? '1px solid rgba(255,255,255,0.04)' : 'none', background: isToday ? 'linear-gradient(90deg,rgba(255,145,89,0.06) 0%,transparent 60%)' : 'transparent' }}>
                    <div className="flex items-center gap-3 px-4 py-3">
                      <div className="flex-1 min-w-0">
                        <p className="font-bold tracking-widest" style={{ fontSize: 11, color: isToday ? 'var(--hd-accent)' : 'var(--hd-subtle)' }}>{dayLabel}</p>
                        <p className="font-black text-white truncate mt-0.5" style={{ fontSize: 15 }}>
                          <span style={{ fontSize: 11, color: 'var(--hd-muted)', fontWeight: 600, marginRight: 3 }}>vs</span>
                          {g.name.toUpperCase()}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <button onClick={() => openEditSched(g)} aria-label={`Edit scheduled game vs ${g.name}`} style={{ padding: '6px', borderRadius: 8, background: 'rgba(255,255,255,0.05)', color: 'var(--hd-muted)' }}>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                        </button>
                        <button onClick={() => handleShareGame(g.id)} disabled={shareLoading === g.id}
                          className="inline-flex items-center gap-1.5"
                          style={{ padding: '6px 12px', borderRadius: 8, background: 'rgba(12,179,255,0.08)', color: '#0cb3ff', border: '1px solid rgba(12,179,255,0.2)', fontWeight: 900, fontSize: 12, opacity: shareLoading === g.id ? 0.5 : 1 }}>
                          {shareLoading === g.id ? '…' : shareCopied ? <><CheckIcon size={13} strokeWidth={2.4} /> Copied</> : <><LinkIcon size={13} strokeWidth={2.2} /> Invite</>}
                        </button>
                        <button onClick={() => diff <= 0 && handleStartScheduled(g)} disabled={diff > 0}
                          aria-label={diff > 0 ? `Game starts in ${diff} day${diff !== 1 ? 's' : ''}` : `Start game vs ${g.name}`}
                          className="inline-flex items-center gap-1.5"
                          style={{ padding: '6px 14px', borderRadius: 8, fontWeight: 900, fontSize: 12, background: diff <= 0 ? 'linear-gradient(135deg,#ff9159,#ff6535)' : 'rgba(255,255,255,0.05)', color: diff <= 0 ? '#000' : 'var(--hd-subtle)', cursor: diff > 0 ? 'not-allowed' : 'pointer' }}>
                          {diff > 0 ? <><LockIcon size={13} strokeWidth={2.2} /> {diff}d</> : '▶ Start'}
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* TODAY'S TRAINING + STREAK */}
          <div className="flex gap-3">
            {/* Training card */}
            <Link href="/dashboard/training" className="flex-1 flex flex-col justify-between transition-opacity hover:opacity-80" style={{ borderRadius: 16, background: '#141414', border: '1px solid rgba(255,255,255,0.05)', padding: '14px' }}>
              <div className="flex items-center justify-between mb-2">
                <span style={{ color: '#ff9159' }}><DumbbellIcon size={20} /></span>
                {todayPlan.total > 0 && todayPlan.completed < todayPlan.total && (
                  <span className="font-black" style={{ fontSize: 11, color: '#ff9159' }}>{Math.round((todayPlan.completed / todayPlan.total) * 100)}%</span>
                )}
              </div>
              <div>
                <p className="font-black tracking-widest" style={{ fontSize: 10, color: '#ff9159' }}>TRAINING</p>
                {todayPlan.total === 0 ? (
                  <p className="mt-0.5" style={{ fontSize: 12, color: 'var(--hd-muted)' }}>No plan today</p>
                ) : todayPlan.completed === todayPlan.total ? (
                  <p className="font-black mt-0.5" style={{ fontSize: 12, color: '#4caf50' }}>Done ✓ {todayPlan.total} drills</p>
                ) : (
                  <p className="mt-0.5" style={{ fontSize: 12, color: '#888' }}>{todayPlan.completed}/{todayPlan.total} · {todayPlan.minutes} min</p>
                )}
              </div>
            </Link>

            {/* Streak card */}
            <Link href="/dashboard/training" className="flex-1 flex flex-col justify-between transition-opacity hover:opacity-80" style={{ borderRadius: 16, background: '#141414', border: '1px solid rgba(255,255,255,0.05)', padding: '14px' }}>
              <div className="flex items-center justify-between mb-2">
                <span style={{ color: '#ff9159' }}><FlameIcon size={20} /></span>
              </div>
              <div>
                <p className="font-black tracking-widest" style={{ fontSize: 10, color: '#ff9159' }}>STREAK</p>
                <p className="font-black leading-none mt-0.5" style={{ fontSize: 28, color: profile.streak > 0 ? '#ff9159' : 'var(--hd-subtle)' }}>
                  {profile.streak}<span className="font-bold" style={{ fontSize: 12, color: 'var(--hd-muted)', marginLeft: 3 }}>days</span>
                </p>
              </div>
            </Link>
          </div>

          {/* CHEERS */}
          {FEATURE_FLAGS.trainingCrew && cheers.length > 0 && (
            <div style={{ borderRadius: 16, background: '#141414', border: '1px solid rgba(255,255,255,0.05)', padding: '14px 16px' }}>
              <p className="font-black tracking-widest mb-3" style={{ fontSize: 11, color: '#ff9159' }}>CHEERS TODAY</p>
              <div className="space-y-2.5">
                {cheers.map(c => {
                  const ct = CHEER_TYPES.find(t => t.type === c.type)
                  return (
                    <div key={`${c.fromUid}_${c.type}`} className="flex items-center gap-3">
                      <div style={{ width: 36, height: 36, borderRadius: '50%', overflow: 'hidden', flexShrink: 0, background: '#222', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {c.avatar ? <img src={c.avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--hd-subtle)" strokeWidth="1.8" strokeLinecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-black text-white truncate" style={{ fontSize: 13 }}>{c.displayName.toUpperCase()}</p>
                        <p style={{ fontSize: 11, color: 'var(--hd-muted)' }}>{ct?.label ?? 'Cheer'}</p>
                      </div>
                      <span style={{ color: '#ff9159' }}><CheerTypeIcon type={ct?.type} /></span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* LAST GAME */}
          <p className="font-bold tracking-widest pt-1" style={{ fontSize: 11, color: 'var(--hd-subtle)' }}>LAST GAME</p>
          <Link href={lastGame ? `/dashboard/game/${lastGame.id}/summary` : '/dashboard/games/history'}
            className="block transition-opacity hover:opacity-80" style={{ borderRadius: 18, overflow: 'hidden', background: '#141414', border: `1px solid rgba(255,255,255,0.05)` }}>
            {lastGame ? (
              <>
                <div className="relative overflow-hidden" style={{ background: `linear-gradient(135deg, ${resultColor}14 0%, #141414 60%)`, padding: '18px 18px 14px' }}>
                  <div style={{ position: 'absolute', top: -30, right: -20, width: 130, height: 130, background: `radial-gradient(circle, ${resultColor}20 0%, transparent 70%)`, pointerEvents: 'none' }} />
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-bold tracking-widest" style={{ fontSize: 11, color: 'var(--hd-subtle)' }}>
                        {new Date(lastGame.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase()}
                      </p>
                      <p className="font-black text-white mt-1" style={{ fontSize: 20 }}>
                        {lastGame.name ? <><span style={{ fontSize: 11, color: 'var(--hd-muted)', fontWeight: 600, marginRight: 3 }}>vs</span>{lastGame.name.toUpperCase()}</> : 'GAME'}
                      </p>
                      <div className="flex gap-2 mt-2 flex-wrap">
                        <span className="font-black px-2.5 py-1 rounded-full" style={{ fontSize: 12, background: 'rgba(255,126,56,0.12)', color: '#ff7e38' }}>
                          {calcGamePoints(lastGame)} PTS
                        </span>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      {result && (
                        <p className="font-black italic" style={{ fontSize: 28, color: resultColor, lineHeight: 1 }}>
                          {result === 'W' ? 'WIN' : result === 'L' ? 'LOSS' : 'DRAW'}
                        </p>
                      )}
                      {lastGame.myTeamScore && lastGame.opponentScore && (
                        <p className="font-bold mt-1" style={{ fontSize: 14, color: 'var(--hd-muted)' }}>
                          {lastGame.myTeamScore} – {lastGame.opponentScore}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 px-4 py-2.5" style={{ borderTop: '1px solid rgba(255,255,255,0.04)' }}>
                  <span style={{ color: '#4caf50' }}><CloudIcon size={13} strokeWidth={2.2} /></span>
                  <span style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>
                    {totalGames} game{totalGames !== 1 ? 's' : ''} synced
                  </span>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-4" style={{ padding: '18px' }}>
                <div style={{ width: 48, height: 48, borderRadius: 14, background: 'rgba(255,145,89,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ff9159', flexShrink: 0 }}><BasketballIcon size={24} strokeWidth={2} /></div>
                <div>
                  <p className="font-bold text-white" style={{ fontSize: 14 }}>No games yet</p>
                  <p style={{ fontSize: 12, color: 'var(--hd-muted)', marginTop: 2 }}>Tap NEW GAME to get started</p>
                </div>
              </div>
            )}
          </Link>

        </div>
      </div>

      {/* ── New Game Bottom Sheet ── */}
      {newGameModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" style={{ background: 'rgba(0,0,0,0.85)' }} onClick={closeNewGame}>
          <div className="w-full max-w-lg rounded-t-3xl flex flex-col" role="dialog" aria-modal="true" aria-label={newGameStep === 'season' ? 'Select season' : 'Game details'} style={{ background: 'var(--hd-surface-raised)', border: '1px solid var(--hd-line-strong)', maxHeight: '85vh' }} onClick={e => e.stopPropagation()}>
            {/* Handle */}
            <div className="w-10 h-1 rounded-full mx-auto mt-3 mb-1 flex-shrink-0" style={{ background: '#333' }} />

            {newGameStep === 'season' ? (
              <div className="flex flex-col flex-1 overflow-hidden px-6 pb-8 pt-3 gap-4">
                <p className="flex-shrink-0 text-white font-black text-lg text-center">
                  {allSeasons.length === 0 ? 'Create a Season' : 'Select Season'}
                </p>
                {allSeasons.length === 0 ? (
                  <>
                    <p className="flex-shrink-0 text-sm text-center" style={{ color: 'var(--hd-muted)' }}>Name your season to get started</p>
                    <input value={newSeasonInput} onChange={e => setNewSeasonInput(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && createSeasonAndContinue()}
                      placeholder="e.g. Spring 2026, Miller 8th…"
                      autoFocus
                      className="flex-shrink-0 w-full px-4 py-3.5 rounded-xl text-white font-bold text-lg focus:outline-none"
                      style={{ background: '#111', border: '1px solid #333' }} />
                    <button onClick={createSeasonAndContinue} disabled={!newSeasonInput.trim()}
                      className="flex-shrink-0 w-full py-4 rounded-2xl font-black text-black hd-primary-action">
                      Create & Continue →
                    </button>
                  </>
                ) : (
                  <>
                    <div className="no-scrollbar flex-1 overflow-y-auto space-y-2">
                      {allSeasons.map(s => (
                        <button key={s} onClick={() => setPendingSeason(s)}
                          className="w-full flex items-center justify-between px-4 py-3 rounded-xl text-left"
                          style={{ background: pendingSeason === s ? 'rgba(255,145,89,0.15)' : '#222', border: `1px solid ${pendingSeason === s ? 'rgba(255,145,89,0.4)' : '#333'}` }}>
                          <span className="font-bold" style={{ color: pendingSeason === s ? '#ff9159' : '#ccc' }}>{s}</span>
                          {pendingSeason === s && <span className="text-xs font-black" style={{ color: '#ff9159' }}>ACTIVE</span>}
                        </button>
                      ))}
                    </div>
                    <div className="flex-shrink-0 space-y-3">
                      <div className="flex gap-2">
                        <input value={newSeasonInput} onChange={e => setNewSeasonInput(e.target.value)}
                          onKeyDown={e => e.key === 'Enter' && createSeason()}
                          placeholder="New season name…"
                          className="flex-1 px-4 py-2.5 rounded-xl text-sm text-white focus:outline-none"
                          style={{ background: '#111', border: '1px solid #333', fontSize: 16 }} />
                        <button onClick={createSeason} className="px-4 py-2.5 rounded-xl font-black text-sm text-black" style={{ background: '#ff9159' }}>Add</button>
                      </div>
                      <button onClick={() => { if (pendingSeason) setNewGameStep('opponent') }}
                        disabled={!pendingSeason}
                        className="w-full py-4 rounded-2xl font-black text-black hd-primary-action">
                        Continue →
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="px-6 pb-8 pt-3 space-y-4">
                <div className="flex items-center gap-3">
                  <button onClick={() => setNewGameStep('season')} aria-label="Back to season selection" style={{ color: 'var(--hd-muted)' }}>←</button>
                  <p className="text-white font-black text-lg flex-1 text-center">Game Details</p>
                </div>
                <div className="px-3 py-1.5 rounded-lg text-center" style={{ background: 'rgba(255,145,89,0.1)', border: '1px solid rgba(255,145,89,0.2)' }}>
                  <span className="inline-flex items-center justify-center gap-1.5 text-xs font-black" style={{ color: '#ff9159' }}><BasketballIcon size={13} strokeWidth={2.2} /> {pendingSeason}</span>
                </div>
                <input
                  value={opponentInput}
                  onChange={e => setOpponentInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && createGame()}
                  placeholder="Opponent name (e.g. Bulldogs)"
                  maxLength={30}
                  autoFocus
                  className="w-full px-4 py-3.5 rounded-xl text-white font-bold text-lg focus:outline-none"
                  style={{ background: '#111', border: '1px solid #333' }} />
                {/* Autocomplete from past names — filtered while typing */}
                {(() => {
                  const q = opponentInput.trim().toLowerCase()
                  const suggestions = q
                    ? pastNames.filter(n => n.toLowerCase().includes(q) && n.toLowerCase() !== q)
                    : pastNames
                  return suggestions.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {suggestions.slice(0, 8).map(n => (
                        <button key={n} onClick={() => setOpponentInput(n)}
                          className="px-3 py-1.5 rounded-full text-xs font-semibold"
                          style={{ background: '#222', color: '#888', border: '1px solid #333' }}>
                          {n}
                        </button>
                      ))}
                    </div>
                  ) : null
                })()}
                {/* Date picker */}
                <div>
                  <p className="text-[11px] font-bold tracking-widest mb-1.5" style={{ color: 'var(--hd-subtle)' }}>GAME DATE</p>
                  <input
                    type="date"
                    value={gameDate}
                    onChange={e => setGameDate(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl text-white font-bold focus:outline-none"
                    style={{ background: '#111', border: '1px solid #333', colorScheme: 'dark' }} />
                </div>
                <button onClick={createGame} disabled={!opponentInput.trim() || creatingGame}
                  className="w-full py-4 rounded-2xl font-black text-black text-lg hd-primary-action inline-flex items-center justify-center gap-2">
                  {creatingGame ? 'Creating…' : <><BasketballIcon size={20} strokeWidth={2.1} /> Create Game</>}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Edit Scheduled Game modal ── */}
      {editSched && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" style={{ background: 'rgba(0,0,0,0.85)' }} onClick={() => setEditSched(null)}>
          <div className="w-full max-w-lg rounded-t-3xl p-6 pb-10 space-y-4" role="dialog" aria-modal="true" aria-label="Edit scheduled game" style={{ background: 'var(--hd-surface-raised)', border: '1px solid var(--hd-line-strong)' }} onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 rounded-full mx-auto" style={{ background: '#333' }} />
            <p className="text-white font-black text-lg text-center">Edit Game</p>
            <div>
              <p className="text-[11px] font-bold tracking-widest mb-1.5" style={{ color: 'var(--hd-subtle)' }}>OPPONENT</p>
              <input
                value={editSchedName}
                onChange={e => setEditSchedName(e.target.value)}
                className="w-full px-4 py-3 rounded-xl text-white font-bold focus:outline-none"
                style={{ background: '#111', border: '1px solid #333' }} />
            </div>
            <div>
              <p className="text-[11px] font-bold tracking-widest mb-1.5" style={{ color: 'var(--hd-subtle)' }}>GAME DATE</p>
              <input
                type="date"
                value={editSchedDate}
                onChange={e => setEditSchedDate(e.target.value)}
                className="w-full px-4 py-3 rounded-xl text-white font-bold focus:outline-none"
                style={{ background: '#111', border: '1px solid #333', colorScheme: 'dark' }} />
            </div>
            <button onClick={saveEditSched}
              className="w-full py-4 rounded-2xl font-black text-black hd-primary-action">
              Save
            </button>
            <button onClick={() => deleteSchedGame(editSched)}
              className="w-full py-3 rounded-2xl font-black text-sm"
              style={{ color: '#ff5252', background: 'rgba(255,82,82,0.08)', border: '1px solid rgba(255,82,82,0.2)' }}>
              Delete Game
            </button>
          </div>
        </div>
      )}

      {/* ── Season manage modal (tap season badge) ── */}
      {manageOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" style={{ background: 'rgba(0,0,0,0.85)' }} onClick={() => setManageOpen(false)}>
          <div className="w-full max-w-lg rounded-t-3xl p-6 pb-10 space-y-4" role="dialog" aria-modal="true" aria-label="Manage seasons" style={{ background: 'var(--hd-surface-raised)', border: '1px solid var(--hd-line-strong)' }} onClick={e => e.stopPropagation()}>
            <p className="text-white font-black text-lg text-center">Seasons</p>
            <div className="no-scrollbar space-y-2 max-h-60 overflow-y-auto">
              {allSeasons.map(s => {
                const isActive = s === season
                return (
                  <div key={s} className="w-full flex items-center gap-3 px-4 py-3 rounded-xl"
                    style={{ background: isActive ? 'rgba(255,145,89,0.1)' : '#222', border: `1px solid ${isActive ? 'rgba(255,145,89,0.35)' : '#333'}` }}>
                    {/* Radio button */}
                    <button onClick={() => { setActiveSeason(s); setSeason(s) }}
                      aria-label={`Set ${s} as active season`}
                      aria-pressed={isActive}
                      className="flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center transition-all"
                      style={{ border: `2px solid ${isActive ? '#ff9159' : '#444'}`, background: isActive ? '#ff9159' : 'transparent' }}>
                      {isActive && <div className="w-2 h-2 rounded-full" style={{ background: '#000' }} />}
                    </button>
                    {/* Season name */}
                    <span className="flex-1 font-bold text-sm" style={{ color: isActive ? '#ff9159' : '#ccc' }}>{s}</span>
                    {/* Active badge */}
                    {isActive && (
                      <span className="font-black tracking-widest" style={{ fontSize: 11, color: '#ff9159' }}>ACTIVE</span>
                    )}
                  </div>
                )
              })}
            </div>
            <div className="flex gap-2">
              <input value={newSeasonInput} onChange={e => setNewSeasonInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && createSeason()}
                placeholder="New season name…"
                className="flex-1 px-4 py-3 rounded-xl text-sm text-white focus:outline-none"
                style={{ background: '#111', border: '1px solid #333' }} />
              <button onClick={createSeason} className="px-5 py-3 rounded-xl font-black text-black hd-primary-action">Add</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
