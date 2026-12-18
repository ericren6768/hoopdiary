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
import { toDateKey } from '@/lib/dateKey'
import { adoptLegacyTrainingData, calcCurrentStreak, hydrateFromCloud, loadLogs, loadPlan } from '@/lib/training'
import { CheerFrom, CHEER_TYPES } from '@/lib/buddies'
import { ActiveGameState, getActiveGame } from '@/lib/activeGame'
import { FEATURE_FLAGS } from '@/lib/featureFlags'
import SyncStatusPill, { SyncStatus } from '@/components/SyncStatusPill'
import BottomSheet from '@/components/BottomSheet'
import { useToast } from '@/components/ToastProvider'
import { AssistIcon, BasketballIcon, CheckIcon, CloudIcon, CogIcon, DumbbellIcon, FlameIcon, HeartIcon, LinkIcon } from '@/components/AppIcons'

interface UserProfile { displayName: string; avatar: string | null; position: string; basketballStartedOn: string }

interface TodayPlan { total: number; completed: number; minutes: number }

function loadTodayPlan(uid: string): TodayPlan {
  const drills = loadPlan(toDateKey(), uid).drills ?? []
  const minutes = drills.reduce((s, d) => s + (getDrillById(d.drillId)?.durationMinutes ?? 0), 0)
  return { total: drills.length, completed: drills.filter(d => d.completed).length, minutes }
}

async function fetchProfile(uid: string): Promise<UserProfile> {
  try {
    const { data } = await getSupabase()
      .from('users').select('display_name, avatar, position, basketball_started_on').eq('id', uid).single()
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
      }
    }
  } catch { /* offline — fall through to localStorage */ }
  return {
    displayName: localStorage.getItem(`hd_name_${uid}`) ?? '',
    avatar:      localStorage.getItem(`hd_avatar_${uid}`) ?? null,
    position:    localStorage.getItem(`hd_pos_${uid}`) ?? '',
    basketballStartedOn: localStorage.getItem(`hd_basketball_started_on_${uid}`) ?? '',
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

function daysUntil(ts: number): number {
  const today = new Date(); today.setHours(0, 0, 0, 0)
  return Math.round((new Date(new Date(ts).toDateString()).getTime() - today.getTime()) / 86400000)
}

function gameDayLabel(ts: number): string {
  const days = daysUntil(ts)
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  return new Date(ts).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

const NEW_SEASON = '__new__'

function gameHref(game: GameRecord): string {
  return `/dashboard/game/${game.id}?name=${encodeURIComponent(game.name)}&season=${encodeURIComponent(game.season ?? '')}`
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
  const [profile, setProfile] = useState<UserProfile>({ displayName: '', avatar: null, position: '', basketballStartedOn: '' })
  const [streak, setStreak] = useState(0)
  const [todayPlan, setTodayPlan] = useState<TodayPlan>({ total: 0, completed: 0, minutes: 0 })
  const [cheers, setCheers] = useState<CheerFrom[]>([])
  const hasLoadedRef = useRef(false)
  const previousPendingSyncCount = useRef(0)

  // New game modal state
  const [newGameModal, setNewGameModal] = useState(false)
  const [activeGame, setActiveGame] = useState<ActiveGameState | null>(null)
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
      const active = getActiveGame(user.uid)
      setActiveGame(active && all.some(g => g.id === active.id) ? active : null)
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
      const showTraining = () => {
        setTodayPlan(loadTodayPlan(user.uid))
        setStreak(calcCurrentStreak(new Set(loadLogs(user.uid).map(l => l.date))))
      }
      adoptLegacyTrainingData(user.uid)
      showTraining()
      hydrateFromCloud(user.uid).then(showTraining).catch(() => {})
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
  const dueGames       = scheduledGames.filter(g => daysUntil(g.date) <= 0)
  const futureGames    = scheduledGames.filter(g => daysUntil(g.date) > 0)
  const playedGames    = games.filter(g => !g.scheduled)

  // Derived stats — played games only
  const totalPts   = playedGames.reduce((s, g) => s + calcGamePoints(g), 0)
  const totalMakes = playedGames.reduce((s, g) => s + getGameMadeShots(g), 0)
  const totalGames = playedGames.length
  const scored     = playedGames.filter(g => g.myTeamScore && g.opponentScore)
  const wins       = scored.filter(g => Number(g.myTeamScore) > Number(g.opponentScore)).length
  const winRate    = scored.length > 0 ? Math.round((wins / scored.length) * 100) : null
  const avgPts     = totalGames > 0 ? Math.round(totalPts / totalGames) : 0
  const lastGame   = playedGames.find(g => g.id !== activeGame?.id) ?? null
  const basketballExperience = formatBasketballExperience(profile.basketballStartedOn)


  function openNewGame() {
    const names = [...new Set(games.map(g => g.name).filter(n => n && n !== 'New Game'))]
    setPastNames(names)
    setOpponentInput('')
    setGameDate(toDateKey())
    setPendingSeason(season || (allSeasons[0] ?? NEW_SEASON))
    setNewSeasonInput('')
    setNewGameModal(true)
  }

  function closeNewGame() {
    setNewGameModal(false)
    setOpponentInput('')
  }

  async function createGame(start: boolean) {
    if (!opponentInput.trim() || !user) return
    if (pendingSeason === NEW_SEASON && !newSeasonInput.trim()) return
    setCreatingGame(true)
    const id   = Date.now().toString()
    const name = opponentInput.trim()
    const date = gameDate ? new Date(gameDate + 'T12:00:00').getTime() : Date.now()
    const gameSeason = pendingSeason === NEW_SEASON ? newSeasonInput.trim() : pendingSeason
    if (pendingSeason === NEW_SEASON) await createSeason()
    else switchSeason(gameSeason)
    const game: GameRecord = { id, name, date, season: gameSeason, shots: [], scheduled: !start }
    const saved = upsertGame(game)
    if (start) {
      // Already stored on this device; the cloud copy can finish on its own.
      router.push(gameHref(game))
      return
    }
    await saved
    const syncCount = getPendingGameSyncCount(user.uid)
    previousPendingSyncCount.current = syncCount
    setPendingSyncCount(syncCount)
    setSyncStatus(getSyncStatus(syncCount))
    closeNewGame()
    setCreatingGame(false)
    await loadData()
  }

  async function handleStartScheduled(game: GameRecord, early: boolean) {
    if (early && !window.confirm(`Start the game vs ${game.name} now? Its date will change to today.`)) return
    await upsertGame({ ...game, date: early ? Date.now() : game.date, scheduled: false })
    const syncCount = getPendingGameSyncCount(user?.uid)
    previousPendingSyncCount.current = syncCount
    setPendingSyncCount(syncCount)
    setSyncStatus(getSyncStatus(syncCount))
    router.push(gameHref(game))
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
    setEditSchedDate(toDateKey(new Date(game.date)))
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

  async function createSeason() {
    const name = newSeasonInput.trim()
    if (!name) return
    const updated = [...new Set([...allSeasons, name])]
    saveSeasonsList(updated)
    setAllSeasons(updated)
    switchSeason(name)
    setPendingSeason(name)
    setNewSeasonInput('')
    await persistQuickSeason(name).catch(() => {})
  }

  const isFutureGame = gameDate > toDateKey()
  const canCreateGame = !creatingGame && !!opponentInput.trim() && (pendingSeason !== NEW_SEASON || !!newSeasonInput.trim())
  const opponentQuery = opponentInput.trim().toLowerCase()
  const opponentSuggestions = pastNames.filter(n => n.toLowerCase().includes(opponentQuery) && n.toLowerCase() !== opponentQuery)

  const result = lastGame ? gameResult(lastGame) : null
  const resultColor = result === 'W' ? '#4caf50' : result === 'L' ? '#f87171' : 'var(--hd-muted)'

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

        {/* ══ PLAYER ════════════════════════════════════════════════════════ */}
        <div className="flex items-center gap-3 px-4 pt-14 pb-4">
          <div className="flex-shrink-0" style={{ width: 52, height: 52, borderRadius: '50%', overflow: 'hidden', border: '2px solid var(--hd-line-strong)' }}>
            {(profile.avatar || user?.photoURL) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={profile.avatar || user!.photoURL!} alt="" referrerPolicy="no-referrer" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <div className="w-full h-full flex items-center justify-center font-black text-xl" style={{ background: 'var(--hd-surface-soft)', color: 'var(--hd-text)' }}>
                {(profile.displayName || user?.displayName || user?.email || 'P')[0].toUpperCase()}
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="font-black text-white text-xl leading-tight truncate">{profile.displayName || user?.displayName || 'Player'}</h1>
            {(profile.position || basketballExperience) && (
              <p className="text-sm truncate" style={{ color: 'var(--hd-muted)' }}>
                {[profile.position, basketballExperience?.toLowerCase()].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
          {tierInfo.isAdmin && (
            <Link href="/admin" className="h-11 px-3 rounded-xl inline-flex items-center gap-1 text-sm font-bold flex-shrink-0 hd-quiet-action">
              <CogIcon size={14} strokeWidth={2.2} /> Admin
            </Link>
          )}
        </div>

        {/* ══ CONTENT ════════════════════════════════════════════════════════ */}
        <div className="px-4 pb-8 space-y-3">

          {/* GAME IN PROGRESS */}
          {activeGame && (
            <Link href={activeGame.path} className="flex items-center gap-3 text-black hd-primary-action" style={{ padding: '14px 18px', borderRadius: 18 }}>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold">Game in progress</span>
                <span className="block font-black text-xl leading-tight truncate">vs {activeGame.name}</span>
              </span>
              <span className="font-black text-base flex-shrink-0">Resume ›</span>
            </Link>
          )}

          {/* TODAY'S GAMES */}
          {dueGames.map(g => (
            <div key={g.id} className="hd-card" style={{ borderRadius: 18, padding: 16 }}>
              <button onClick={() => openEditSched(g)} aria-label={`Game details: vs ${g.name}`} className="w-full flex items-center gap-3 text-left">
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold" style={{ color: 'var(--hd-muted)' }}>{gameDayLabel(g.date)}</span>
                  <span className="block font-black text-white text-xl leading-tight break-words">vs {g.name}</span>
                </span>
                <span className="text-sm font-bold flex-shrink-0" style={{ color: 'var(--hd-muted)' }}>Details ›</span>
              </button>
              <button onClick={() => handleStartScheduled(g, false)} aria-label={`Start game vs ${g.name}`}
                className={`w-full h-12 mt-3 rounded-2xl font-black text-base ${activeGame ? 'hd-secondary-action' : 'text-black hd-primary-action'}`}>
                Start Game
              </button>
            </div>
          ))}

          {/* NEW GAME */}
          <button onClick={openNewGame}
            className={`w-full font-black flex items-center justify-center gap-2.5 transition-opacity hover:opacity-90 ${activeGame || dueGames.length > 0 ? 'hd-secondary-action' : 'text-black hd-primary-action'}`}
            style={activeGame || dueGames.length > 0 ? { padding: '13px 0', borderRadius: 18, fontSize: 15 } : { padding: '18px 0', borderRadius: 18, fontSize: 18 }}>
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

          {/* TODAY'S TRAINING + STREAK */}
          <div className="flex gap-3">
            {/* Training card */}
            <Link href="/dashboard/training" className="flex-1 flex flex-col justify-between transition-opacity hover:opacity-80" style={{ borderRadius: 16, background: '#141414', border: '1px solid rgba(255,255,255,0.05)', padding: '14px' }}>
              <div className="flex items-center justify-between mb-2">
                <span style={{ color: 'var(--hd-muted)' }}><DumbbellIcon size={20} /></span>
                {todayPlan.total > 0 && todayPlan.completed < todayPlan.total && (
                  <span className="text-sm font-bold" style={{ color: 'var(--hd-muted)' }}>{Math.round((todayPlan.completed / todayPlan.total) * 100)}%</span>
                )}
              </div>
              <div>
                <p className="text-sm font-bold" style={{ color: 'var(--hd-muted)' }}>Training</p>
                {todayPlan.total === 0 ? (
                  <p className="font-black text-white text-base mt-0.5">No plan today</p>
                ) : todayPlan.completed === todayPlan.total ? (
                  <p className="font-black text-base mt-0.5" style={{ color: '#4caf50' }}>Done ✓ {todayPlan.total} drills</p>
                ) : (
                  <p className="font-black text-white text-base mt-0.5">{todayPlan.completed}/{todayPlan.total} · {todayPlan.minutes} min</p>
                )}
              </div>
            </Link>

            {/* Streak card */}
            <Link href="/dashboard/training" className="flex-1 flex flex-col justify-between transition-opacity hover:opacity-80" style={{ borderRadius: 16, background: '#141414', border: '1px solid rgba(255,255,255,0.05)', padding: '14px' }}>
              <div className="flex items-center justify-between mb-2">
                <span style={{ color: 'var(--hd-muted)' }}><FlameIcon size={20} /></span>
              </div>
              <div>
                <p className="text-sm font-bold" style={{ color: 'var(--hd-muted)' }}>Streak</p>
                <p className="font-black leading-none mt-0.5" style={{ fontSize: 28, color: streak > 0 ? '#fff' : 'var(--hd-subtle)' }}>
                  {streak}<span className="font-bold" style={{ fontSize: 12, color: 'var(--hd-muted)', marginLeft: 3 }}>days</span>
                </p>
              </div>
            </Link>
          </div>

          {/* CHEERS */}
          {FEATURE_FLAGS.trainingCrew && cheers.length > 0 && (
            <div style={{ borderRadius: 16, background: '#141414', border: '1px solid rgba(255,255,255,0.05)', padding: '14px 16px' }}>
              <p className="font-black tracking-widest mb-3" style={{ fontSize: 12, color: '#ff9159' }}>CHEERS TODAY</p>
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
                        <p style={{ fontSize: 12, color: 'var(--hd-muted)' }}>{ct?.label ?? 'Cheer'}</p>
                      </div>
                      <span style={{ color: '#ff9159' }}><CheerTypeIcon type={ct?.type} /></span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* UPCOMING */}
          {futureGames.length > 0 && (
            <div className="hd-card" style={{ borderRadius: 18, overflow: 'hidden' }}>
              <p className="px-4 pt-3 pb-1 text-sm font-bold" style={{ color: 'var(--hd-muted)' }}>Upcoming</p>
              {futureGames.map((g, idx) => (
                <button key={g.id} onClick={() => openEditSched(g)} aria-label={`Game details: vs ${g.name}`}
                  className="w-full flex items-center gap-3 px-4 py-3 text-left"
                  style={{ borderTop: idx > 0 ? '1px solid var(--hd-line)' : 'none' }}>
                  <span className="flex-1 min-w-0">
                    <span className="block font-black text-white text-base truncate">vs {g.name}</span>
                    <span className="block text-sm" style={{ color: 'var(--hd-muted)' }}>{gameDayLabel(g.date)}</span>
                  </span>
                  <span aria-hidden="true" style={{ color: 'var(--hd-subtle)', fontSize: 20 }}>›</span>
                </button>
              ))}
            </div>
          )}

          {/* LAST GAME */}
          <p className="pt-1 text-sm font-bold" style={{ color: 'var(--hd-muted)' }}>Last game</p>
          <Link href={lastGame ? `/dashboard/game/${lastGame.id}/summary` : '/dashboard/games/history'}
            className="block transition-opacity hover:opacity-80" style={{ borderRadius: 18, overflow: 'hidden', background: '#141414', border: `1px solid rgba(255,255,255,0.05)` }}>
            {lastGame ? (
              <>
                <div className="relative overflow-hidden" style={{ background: `linear-gradient(135deg, ${resultColor}14 0%, #141414 60%)`, padding: '18px 18px 14px' }}>
                  <div style={{ position: 'absolute', top: -30, right: -20, width: 130, height: 130, background: `radial-gradient(circle, ${resultColor}20 0%, transparent 70%)`, pointerEvents: 'none' }} />
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-bold tracking-widest" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>
                        {new Date(lastGame.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase()}
                      </p>
                      <p className="font-black text-white mt-1" style={{ fontSize: 20 }}>
                        {lastGame.name ? <><span style={{ fontSize: 12, color: 'var(--hd-muted)', fontWeight: 600, marginRight: 3 }}>vs</span>{lastGame.name.toUpperCase()}</> : 'GAME'}
                      </p>
                      <div className="flex gap-2 mt-2 flex-wrap">
                        <span className="font-black px-2.5 py-1 rounded-full" style={{ fontSize: 12, background: 'var(--hd-surface-soft)', color: 'var(--hd-text)' }}>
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

          {/* CAREER TOTALS */}
          {totalGames > 0 && (
            <div className="hd-card" style={{ borderRadius: 18, padding: '12px 4px 14px' }}>
              <p className="px-3 pb-3 text-sm font-bold" style={{ color: 'var(--hd-muted)' }}>All time</p>
              <div className="grid grid-cols-5">
                {[
                  { v: totalGames, l: 'Games' },
                  { v: winRate !== null ? `${winRate}%` : '–', l: 'Win rate' },
                  { v: totalPts, l: 'Points' },
                  { v: avgPts, l: 'Per game' },
                  { v: totalMakes, l: 'Makes' },
                ].map(s => (
                  <div key={s.l} className="text-center">
                    <p className="font-black text-white text-xl leading-none">{s.v}</p>
                    <p className="text-xs mt-1.5" style={{ color: 'var(--hd-subtle)' }}>{s.l}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>

      {/* ── New Game Bottom Sheet ── */}
      {newGameModal && (
        <BottomSheet ariaLabel="New game" onClose={closeNewGame} contentClassName="max-h-[90dvh] overflow-y-auto"
          contentStyle={{ background: 'var(--hd-surface-raised)', border: '1px solid var(--hd-line-strong)' }}>
          <form className="px-6 pt-2 space-y-4" style={{ paddingBottom: 'max(24px, env(safe-area-inset-bottom, 0px))' }}
            onSubmit={e => { e.preventDefault(); void createGame(!isFutureGame) }}>
            <p className="text-white font-black text-lg">New game</p>
            <div>
              <label htmlFor="new-game-opponent" className="block text-sm font-bold mb-1.5" style={{ color: 'var(--hd-muted)' }}>Opponent</label>
              <input id="new-game-opponent" value={opponentInput} onChange={e => setOpponentInput(e.target.value)}
                placeholder="e.g. Bulldogs" maxLength={30} autoFocus autoComplete="off"
                className="w-full h-12 px-4 rounded-xl text-white font-bold text-lg"
                style={{ background: '#111', border: '1px solid #333' }} />
              {opponentSuggestions.length > 0 && (
                <div className="no-scrollbar flex gap-2 mt-2 overflow-x-auto">
                  {opponentSuggestions.slice(0, 8).map(n => (
                    <button key={n} type="button" onClick={() => setOpponentInput(n)}
                      className="h-11 px-4 rounded-xl text-sm font-semibold whitespace-nowrap flex-shrink-0"
                      style={{ background: '#222', color: 'var(--hd-text)' }}>
                      {n}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <label htmlFor="new-game-date" className="block text-sm font-bold mb-1.5" style={{ color: 'var(--hd-muted)' }}>Date</label>
                <input id="new-game-date" type="date" value={gameDate} onChange={e => setGameDate(e.target.value)}
                  className="w-full h-12 px-3 rounded-xl text-white font-bold"
                  style={{ background: '#111', border: '1px solid #333', colorScheme: 'dark' }} />
              </div>
              <div className="min-w-0">
                <label htmlFor="new-game-season" className="block text-sm font-bold mb-1.5" style={{ color: 'var(--hd-muted)' }}>Season</label>
                <select id="new-game-season" value={pendingSeason} onChange={e => setPendingSeason(e.target.value)}
                  className="w-full h-12 px-3 rounded-xl text-white font-bold truncate"
                  style={{ background: '#111', border: '1px solid #333', colorScheme: 'dark' }}>
                  {allSeasons.map(s => <option key={s} value={s}>{s}</option>)}
                  <option value={NEW_SEASON}>New season…</option>
                </select>
              </div>
            </div>
            {pendingSeason === NEW_SEASON && (
              <input value={newSeasonInput} onChange={e => setNewSeasonInput(e.target.value)} aria-label="New season name"
                placeholder="Season name, e.g. Spring 2027"
                className="w-full h-12 px-4 rounded-xl text-white font-bold"
                style={{ background: '#111', border: '1px solid #333' }} />
            )}
            <button type="submit" disabled={!canCreateGame}
              className="w-full py-4 rounded-2xl font-black text-black text-lg hd-primary-action">
              {creatingGame ? 'Creating…' : isFutureGame ? 'Add to Upcoming' : 'Start Game'}
            </button>
            {gameDate === toDateKey() && (
              <button type="button" onClick={() => void createGame(false)} disabled={!canCreateGame}
                className="w-full h-11 text-sm font-bold" style={{ color: canCreateGame ? 'var(--hd-text)' : 'var(--hd-subtle)' }}>
                Save for later today
              </button>
            )}
          </form>
        </BottomSheet>
      )}

      {/* ── Edit Scheduled Game modal ── */}
      {editSched && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" style={{ background: 'rgba(0,0,0,0.85)' }} onClick={() => setEditSched(null)}>
          <div className="w-full max-w-lg rounded-t-3xl p-6 pb-10 space-y-4 max-h-[90dvh] overflow-y-auto" role="dialog" aria-modal="true" aria-label="Game details" style={{ background: 'var(--hd-surface-raised)', border: '1px solid var(--hd-line-strong)' }} onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 rounded-full mx-auto" style={{ background: '#333' }} />
            <p className="text-white font-black text-lg text-center">Game details</p>
            <div>
              <button onClick={() => handleShareGame(editSched.id)} disabled={shareLoading === editSched.id}
                className="w-full h-12 rounded-2xl font-bold inline-flex items-center justify-center gap-2 hd-secondary-action">
                {shareCopied ? <><CheckIcon size={16} strokeWidth={2.4} /> Link copied</> : <><LinkIcon size={16} strokeWidth={2.2} /> {shareLoading === editSched.id ? 'Creating link…' : 'Invite a friend to record'}</>}
              </button>
              <p className="text-sm mt-2" style={{ color: 'var(--hd-muted)' }}>They can record your stats from the link during the game.</p>
            </div>
            <div>
              <label htmlFor="edit-game-opponent" className="block text-sm font-bold mb-1.5" style={{ color: 'var(--hd-muted)' }}>Opponent</label>
              <input id="edit-game-opponent"
                value={editSchedName}
                onChange={e => setEditSchedName(e.target.value)}
                className="w-full px-4 py-3 rounded-xl text-white font-bold focus:outline-none"
                style={{ background: '#111', border: '1px solid #333' }} />
            </div>
            <div>
              <label htmlFor="edit-game-date" className="block text-sm font-bold mb-1.5" style={{ color: 'var(--hd-muted)' }}>Date</label>
              <input id="edit-game-date"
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
            {daysUntil(editSched.date) > 0 && (
              <button onClick={() => handleStartScheduled({ ...editSched, name: editSchedName.trim() || editSched.name }, true)}
                className="w-full h-12 rounded-2xl font-bold hd-secondary-action">
                Start this game now
              </button>
            )}
            <button onClick={() => deleteSchedGame(editSched)}
              className="w-full h-12 rounded-2xl font-black text-sm"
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
                      className="hd-tap flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center transition-all"
                      style={{ border: `2px solid ${isActive ? '#ff9159' : '#444'}`, background: isActive ? '#ff9159' : 'transparent' }}>
                      {isActive && <div className="w-2 h-2 rounded-full" style={{ background: '#000' }} />}
                    </button>
                    {/* Season name */}
                    <span className="flex-1 font-bold text-sm" style={{ color: isActive ? '#ff9159' : '#ccc' }}>{s}</span>
                    {/* Active badge */}
                    {isActive && (
                      <span className="font-black tracking-widest" style={{ fontSize: 12, color: '#ff9159' }}>ACTIVE</span>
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
