'use client'

import { useEffect, useMemo, useState, use } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { getGameById, getGames, deleteGame, upsertGame, getSeasonsList, loadSeasonData, getActiveSeason, getSeasonMeta } from '@/lib/games'
import { getShotZone } from '@/types/game'
import { nextGameFeelRating, type GameFeelKey, type GameFeelRating } from '@/lib/gameFeel'
import { getSupabase, getSessionToken } from '@/lib/supabase'
import BottomSheet from '@/components/BottomSheet'
import ShotChart from '@/components/ShotChart'
import ShareGameCard from '@/components/ShareGameCard'
import { GameRecord, Quarter, ShotAction, calcStats, calcScore, getGameSummary } from '@/types/game'

function getYoutubeId(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/)
  return m ? m[1] : null
}

function dateToFields(ts: number) {
  const d = new Date(ts)
  const m  = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const y  = String(d.getFullYear())
  let h    = d.getHours()
  const ap = h >= 12 ? 'PM' : 'AM'
  h = h % 12 || 12
  const min = String(d.getMinutes()).padStart(2, '0')
  return { dateStr: `${m}/${dd}/${y}`, timeH: String(h), timeM: min, ampm: ap as 'AM' | 'PM' }
}
function fieldsToTimestamp(dateStr: string, timeH: string, timeM: string, ampm: 'AM' | 'PM'): number {
  const parts = dateStr.split('/')
  if (parts.length !== 3) return NaN
  const [mo, d, y] = parts.map(Number)
  let h = (parseInt(timeH) % 12) || 0
  if (ampm === 'PM') h += 12
  return new Date(y, mo - 1, d, h, parseInt(timeM) || 0).getTime()
}
function fmtDateKey(d: Date): string {
  return `${String(d.getMonth()+1).padStart(2,'0')}/${String(d.getDate()).padStart(2,'0')}/${d.getFullYear()}`
}
function isToday(dateStr: string)     { return dateStr === fmtDateKey(new Date()) }
function isYesterday(dateStr: string) { const y = new Date(); y.setDate(y.getDate() - 1); return dateStr === fmtDateKey(y) }

export default function GameSummaryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { user } = useAuth()
  const router = useRouter()

  const [game, setGame]               = useState<GameRecord | null>(null)
  const [seasonGames, setSeasonGames] = useState<GameRecord[]>([])
  const [loading, setLoading]         = useState(true)
  const [showHeatmap, setShowHeatmap] = useState(false)
  const [shotMapOpen, setShotMapOpen] = useState(true)
  const [filterQ, setFilterQ]         = useState<Quarter | null>(null)

  const [editOpen, setEditOpen]         = useState(false)
  const [editName, setEditName]         = useState('')
  const [editDate, setEditDate]         = useState('')
  const [editTimeH, setEditTimeH]       = useState('')
  const [editTimeM, setEditTimeM]       = useState('')
  const [editAmPm, setEditAmPm]         = useState<'AM' | 'PM'>('PM')
  const [editMyScore, setEditMyScore]   = useState('')
  const [editOppScore, setEditOppScore] = useState('')
  const [editMinutes, setEditMinutes]   = useState('')
  const [editNote, setEditNote]         = useState('')
  const [editOppNotes, setEditOppNotes] = useState('')
  const [editVideo, setEditVideo]       = useState('')
  const [editRating, setEditRating]     = useState<GameFeelRating | null>(null)
  const [editSaving, setEditSaving]     = useState(false)
  const [editError, setEditError]       = useState('')
  const [showOpponentSuggestions, setShowOpponentSuggestions] = useState(false)
  const [gameFeelStatus, setGameFeelStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  const [summaryOpen, setSummaryOpen]     = useState(false)
  const [summarySaving, setSummarySaving] = useState(false)
  const [summaryError, setSummaryError]   = useState('')

  const [moveOpen, setMoveOpen]       = useState(false)
  const [seasonsList, setSeasonsList] = useState<string[]>([])
  const [moveSaving, setMoveSaving]   = useState(false)
  const [movingSeason, setMovingSeason] = useState<string | null>(null)
  const [moveError, setMoveError]     = useState('')

  const [shareOpen, setShareOpen]         = useState(false)
  const [profileAvatar, setProfileAvatar] = useState<string | null>(null)
  const [profileName, setProfileName]     = useState<string | null>(null)
  const [teamName, setTeamName]           = useState<string | null>(null)

  const [actionsOpen, setActionsOpen]       = useState(false)
  const [actionsQ, setActionsQ]             = useState<Quarter | null>(null)
  const [editShots, setEditShots]           = useState<ShotAction[]>([])
  const [actionsSaving, setActionsSaving]   = useState(false)
  const [actionsError, setActionsError]     = useState('')
  const [deleteOpen, setDeleteOpen]         = useState(false)
  const [deleteCountdown, setDeleteCountdown] = useState(2)

  const [videoPlaying, setVideoPlaying] = useState(false)

  useEffect(() => {
    if (!user) return
    const cachedAvatar = localStorage.getItem(`hd_avatar_${user.uid}`)
    const cachedName   = localStorage.getItem(`hd_name_${user.uid}`)
    Promise.resolve().then(() => {
      if (cachedAvatar) setProfileAvatar(cachedAvatar)
      if (cachedName)   setProfileName(cachedName)
    })
    getSupabase().from('users').select('display_name, avatar').eq('id', user.uid).single().then(({ data }: { data: { display_name: string | null; avatar: string | null } | null }) => {
      if (data) {
        if (data.avatar)       setProfileAvatar(data.avatar)
        if (data.display_name) setProfileName(data.display_name)
      }
    }).catch(() => {})
  }, [user])

  useEffect(() => {
    if (!user) return
    Promise.all([getGameById(user.uid, id), getGames(user.uid)]).then(([g, all]) => {
      setGame(g)
      if (g) {
        const { dateStr, timeH, timeM, ampm } = dateToFields(g.date)
        setEditName(g.name ?? '')
        setEditDate(dateStr)
        setEditTimeH(timeH)
        setEditTimeM(timeM)
        setEditAmPm(ampm)
        setEditMyScore(g.myTeamScore ?? '')
        setEditOppScore(g.opponentScore ?? '')
        setEditMinutes(g.minutes ? String(g.minutes) : '')
        setEditNote(g.note ?? '')
        setEditOppNotes(g.opponentNotes ?? '')
        setEditVideo(g.videoUrl ?? '')
        setEditRating(g.gameRating ?? null)
        setSeasonGames(all.filter(x => x.id !== g.id && !x.scheduled && (g.season ? x.season === g.season : !x.season)))
        if (g.season) {
          const meta = getSeasonMeta()
          setTeamName(meta[g.season]?.teamName ?? null)
        }
      }
      setLoading(false)
    })
  }, [user, id])

  useEffect(() => {
    if (!deleteOpen) return
    const t = setInterval(() => setDeleteCountdown(c => Math.max(0, c - 1)), 1000)
    return () => clearInterval(t)
  }, [deleteOpen])

  async function confirmDelete() {
    if (!user || deleteCountdown > 0) return
    await deleteGame(user.uid, id)
    router.replace('/dashboard/games/history')
  }

  async function saveEdits() {
    if (!game || !user) return
    setEditSaving(true)
    setEditError('')
    try {
      const newTs = fieldsToTimestamp(editDate, editTimeH, editTimeM, editAmPm)
      const updated: GameRecord = {
        ...game,
        name:          editName.trim() || game.name,
        date:          isNaN(newTs) ? game.date : newTs,
        myTeamScore:   editMyScore.trim() || undefined,
        opponentScore: editOppScore.trim() || undefined,
        minutes:       editMinutes.trim() ? parseInt(editMinutes) : undefined,
        note:          editNote.trim() || undefined,
        opponentNotes: editOppNotes.trim() || undefined,
        videoUrl:      editVideo.trim() || undefined,
        gameRating:    editRating ?? undefined,
      }
      await upsertGame(updated)
      setGame(updated)
      setEditOpen(false)
    } catch {
      setEditError('Could not save game changes. Please try again.')
    } finally {
      setEditSaving(false)
    }
  }

  async function saveSummary() {
    if (!game || !user) return
    setSummarySaving(true)
    setSummaryError('')
    try {
      const updated: GameRecord = {
        ...game,
        note:          editNote.trim() || undefined,
        opponentNotes: editOppNotes.trim() || undefined,
        videoUrl:      editVideo.trim() || undefined,
        gameRating:    editRating ?? undefined,
      }
      await upsertGame(updated)
      setGame(updated)
      setSummaryOpen(false)
    } catch {
      setSummaryError('Could not save summary. Please try again.')
    } finally {
      setSummarySaving(false)
    }
  }

  async function saveGameFeel(key: GameFeelKey) {
    if (!game || !user || gameFeelStatus === 'saving') return

    const previousRating = editRating
    const nextRating = nextGameFeelRating(editRating, key)
    const updated: GameRecord = { ...game, gameRating: nextRating }

    setGameFeelStatus('saving')
    setEditRating(nextRating)

    try {
      await upsertGame(updated)
      setGame(updated)
      setGameFeelStatus('saved')
      window.setTimeout(() => setGameFeelStatus('idle'), 1200)
    } catch {
      setEditRating(previousRating)
      setGameFeelStatus('error')
    }
  }

  useEffect(() => {
    if (!moveOpen || !user) return
    const localSeasons = getSeasonsList()
    const mergedLocal = [...new Set([...localSeasons, game?.season].filter(Boolean) as string[])]
    Promise.resolve().then(() => setSeasonsList(mergedLocal))
    loadSeasonData(user.uid)
      .then(() => {
        const remoteSeasons = getSeasonsList()
        setSeasonsList([...new Set([...remoteSeasons, game?.season].filter(Boolean) as string[])])
      })
      .catch(() => {})
  }, [moveOpen, user, game?.season])

  async function moveToSeason(season: string) {
    if (!game || !user || moveSaving || season === game.season) return
    setMoveSaving(true)
    setMovingSeason(season)
    setMoveError('')
    try {
      const updated: GameRecord = { ...game, season }
      await upsertGame(updated)
      setGame(updated)
      const meta = getSeasonMeta()
      setTeamName(meta[season]?.teamName ?? null)
      setMoveOpen(false)
    } catch {
      setMoveError('Could not move this game. Please try again.')
    } finally {
      setMoveSaving(false)
      setMovingSeason(null)
    }
  }

  function openActions() {
    if (!game) return
    setEditShots([...game.shots])
    const first = ([1, 2, 3, 4, 'OT'] as Quarter[]).find(q => game.shots.some(s => s.quarter === q)) ?? null
    setActionsQ(first)
    setActionsError('')
    setEditOpen(false)
    setActionsOpen(true)
  }

  function toggleMake(shotId: string) {
    setEditShots(prev => prev.map(s => s.id === shotId ? { ...s, isMake: !s.isMake } : s))
  }
  function deleteShot(shotId: string) {
    setEditShots(prev => prev.filter(s => s.id !== shotId))
  }
  async function saveActions() {
    if (!game || !user) return
    setActionsSaving(true)
    setActionsError('')
    try {
      const updated: GameRecord = { ...game, shots: editShots }
      const keptIds = new Set(editShots.map(s => s.id))
      await upsertGame(updated, game.shots.filter(s => !keptIds.has(s.id)).map(s => s.id))
      setGame(updated)
      setActionsOpen(false)
    } catch {
      setActionsError('Could not save actions. Please try again.')
    } finally {
      setActionsSaving(false)
    }
  }

  const opponentSuggestions = useMemo(() => {
    const query = editName.trim().toLowerCase()
    const seen = new Set<string>()

    return [...seasonGames]
      .sort((a, b) => b.date - a.date)
      .map(item => item.name?.trim())
      .filter((name): name is string => Boolean(name))
      .filter(name => {
        const key = name.toLowerCase()
        if (seen.has(key)) return false
        seen.add(key)
        if (query && key === query) return false
        return !query || key.includes(query)
      })
      .slice(0, 6)
  }, [editName, seasonGames])

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: '#0d0d0d' }}>
      <div className="w-8 h-8 border-4 rounded-full animate-spin" style={{ borderColor: '#ff9159', borderTopColor: 'transparent' }} />
    </div>
  )
  if (!game) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: '#0d0d0d' }}>
      <p className="text-white">Game not found.</p>
    </div>
  )

  // ── Derived stats ─────────────────────────────────────────────────────────
  const filteredShots = filterQ ? game.shots.filter(s => s.quarter === filterQ) : game.shots
  const allStats      = calcStats(game.shots).stats
  const fullScore     = calcScore(game.shots)
  const fgM           = allStats['3PT'].make + allStats['2PT'].make
  const fgA           = allStats['3PT'].attempt + allStats['2PT'].attempt
  const fgPct         = fgA > 0 ? Math.round((fgM / fgA) * 100) : 0
  const threePct      = allStats['3PT'].attempt > 0 ? Math.round((allStats['3PT'].make / allStats['3PT'].attempt) * 100) : 0
  const ftPct         = allStats.FT.attempt > 0 ? Math.round((allStats.FT.make / allStats.FT.attempt) * 100) : 0
  const totalReb      = allStats.ORB + allStats.DRB
  const astTo         = allStats.TO > 0 ? (allStats.AST / allStats.TO).toFixed(1) : allStats.AST > 0 ? '∞' : '—'

  const dateStr = new Date(game.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
  const isWin   = !!(game.myTeamScore && game.opponentScore && Number(game.myTeamScore) > Number(game.opponentScore))
  const isLoss  = !!(game.myTeamScore && game.opponentScore && Number(game.myTeamScore) < Number(game.opponentScore))
  const resultColor = isWin ? '#4ade80' : isLoss ? '#f87171' : '#fff'
  const heroBg  = isWin
    ? 'linear-gradient(150deg, #051a09 0%, #141414 55%, #0d0d0d 100%)'
    : isLoss
    ? 'linear-gradient(150deg, #1a0505 0%, #141414 55%, #0d0d0d 100%)'
    : 'linear-gradient(150deg, #1a0e05 0%, #141414 55%, #0d0d0d 100%)'
  const heroGlow = isWin
    ? 'rgba(74,222,128,0.18)'
    : isLoss
    ? 'rgba(248,113,113,0.18)'
    : 'rgba(255,115,35,0.22)'

  const QUARTERS: Quarter[] = [1, 2, 3, 4, 'OT']
  const activeQuarters = QUARTERS.filter(q => game.shots.some(s => s.quarter === q))
  const paintShots = game.shots.filter(s => s.type === '2PT' && s.x != null && s.y != null && ['restricted', 'paint'].includes(getShotZone(s.x!, s.y!)))
  const midShots   = game.shots.filter(s => s.type === '2PT' && s.x != null && s.y != null && ['left_mid', 'right_mid', 'top_mid'].includes(getShotZone(s.x!, s.y!)))
  const zPaintM    = paintShots.filter(s => s.isMake).length
  const zMidM      = midShots.filter(s => s.isMake).length

  const avgStats = seasonGames.length > 0 ? (() => {
    let tPts = 0, tFgM = 0, tFgA = 0, t3PM = 0, t3PA = 0, tFTM = 0, tFTA = 0, tAST = 0, tTO = 0, tSTL = 0, tBLK = 0, tREB = 0
    for (const g of seasonGames) {
      const s = getGameSummary(g)
      tPts += s.points
      tFgM += s.fgMade; tFgA += s.fgAttempt
      t3PM += s.threeMade; t3PA += s.threeAttempt
      tFTM += s.ftMade; tFTA += s.ftAttempt
      tAST += s.assists; tTO += s.turnovers; tSTL += s.steals; tBLK += s.blocks; tREB += s.rebounds
    }
    const n = seasonGames.length
    return {
      pts: Math.round((tPts / n) * 10) / 10,
      fgPct: tFgA > 0 ? Math.round((tFgM / tFgA) * 100) : 0,
      threePct: t3PA > 0 ? Math.round((t3PM / t3PA) * 100) : 0,
      ftPct: tFTA > 0 ? Math.round((tFTM / tFTA) * 100) : 0,
      ast: Math.round((tAST / n) * 10) / 10, to: Math.round((tTO / n) * 10) / 10,
      stl: Math.round((tSTL / n) * 10) / 10, blk: Math.round((tBLK / n) * 10) / 10,
      reb: Math.round((tREB / n) * 10) / 10,
    }
  })() : null

  const editResultLabel = (() => {
    const my = parseInt(editMyScore), opp = parseInt(editOppScore)
    if (isNaN(my) || isNaN(opp)) return '?'
    if (my > opp) return 'W'; if (my < opp) return 'L'; return '—'
  })()
  const ratingDefs = [
    { key: 'energy' as const, label: 'Energy', value: editRating?.energy ?? 0, color: '#ef4444', iconBg: 'rgba(239,68,68,0.18)', border: 'rgba(239,68,68,0.34)', icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="#ef4444"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg> },
    { key: 'feel'   as const, label: 'Feel',   value: editRating?.feel   ?? 0, color: '#f97316', iconBg: 'rgba(249,115,22,0.18)', border: 'rgba(249,115,22,0.34)', icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f97316" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 11V6a2 2 0 0 0-4 0v1M14 7V4a2 2 0 0 0-4 0v3M10 7V5a2 2 0 0 0-4 0v7a7 7 0 0 0 14 0v-1a2 2 0 0 0-4 0"/></svg> },
    { key: 'focus'  as const, label: 'Focus',  value: editRating?.focus  ?? 0, color: '#60a5fa', iconBg: 'rgba(96,165,250,0.18)', border: 'rgba(96,165,250,0.34)', icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#60a5fa" strokeWidth="2" strokeLinecap="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3" fill="#60a5fa" stroke="none"/></svg> },
  ]
  const gameFeelStatusText = gameFeelStatus === 'saving'
    ? 'Saving...'
    : gameFeelStatus === 'saved'
      ? 'Saved'
      : gameFeelStatus === 'error'
        ? 'Could not save'
        : 'tap to save'
  function setDateToday()     { setEditDate(fmtDateKey(new Date())) }
  function setDateYesterday() { const y = new Date(); y.setDate(y.getDate()-1); setEditDate(fmtDateKey(y)) }

  return (
    <div className="max-w-lg mx-auto pb-10" style={{ background: '#0d0d0d', minHeight: '100vh' }}>

      {/* ══ HERO ══════════════════════════════════════════════════════════════ */}
      <div className="relative overflow-hidden" style={{ background: heroBg }}>
        <div style={{ position: 'absolute', top: -80, right: -60, width: 320, height: 320, background: `radial-gradient(circle, ${heroGlow} 0%, transparent 65%)`, pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', bottom: -40, left: -40, width: 200, height: 200, background: `radial-gradient(circle, ${heroGlow.replace('0.18', '0.07').replace('0.22', '0.08')} 0%, transparent 70%)`, pointerEvents: 'none' }} />

        <div className="relative px-5 pt-14 pb-6">
          {/* Nav row */}
          <div className="flex items-center justify-between mb-5">
            <button className="hd-tap" onClick={() => router.back()} aria-label="Back" style={{ color: '#fff' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
            <p className="font-black tracking-widest" style={{ fontSize: 12, color: resultColor }}>
              {isWin ? 'VICTORY' : isLoss ? 'DEFEAT' : 'GAME SUMMARY'}
            </p>
            <button onClick={() => setShareOpen(true)} aria-label="Share game" className="hd-tap" style={{ color: '#ff9159' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>
              </svg>
            </button>
          </div>

          {/* Score */}
          {game.myTeamScore && game.opponentScore ? (
            <div className="flex items-center justify-center gap-5 mb-3">
              <div className="flex flex-col items-center">
                <span className="font-black leading-none" style={{ fontSize: 80, color: resultColor, letterSpacing: -3 }}>{game.myTeamScore}</span>
                <span className="font-black tracking-wider mt-1" style={{ fontSize: 12, color: resultColor }}>
                  {(teamName ?? 'YOUR TEAM').toUpperCase()}
                </span>
              </div>
              <span className="font-black" style={{ fontSize: 28, color: 'var(--hd-subtle)' }}>–</span>
              <div className="flex flex-col items-center">
                <span className="font-black leading-none" style={{ fontSize: 80, color: 'var(--hd-muted)', letterSpacing: -3 }}>{game.opponentScore}</span>
                <span className="font-black tracking-wider mt-1" style={{ fontSize: 12, color: 'var(--hd-muted)' }}>
                  {(game.name ?? 'OPPONENT').toUpperCase()}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-baseline justify-center gap-2 mb-3">
              <span className="font-black leading-none" style={{ fontSize: 88, color: '#fff', letterSpacing: -4 }}>{fullScore}</span>
              <div className="pb-1">
                <p className="font-black tracking-widest" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>PTS</p>
              </div>
            </div>
          )}

          {/* Season · Date */}
          <p className="text-center mb-4" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>
            {game.season && <><span className="font-black">{game.season}</span><span> · </span></>}
            {dateStr}
          </p>

          {/* Mini stats: PTS | MIN | FG% */}
          <div className="flex rounded-2xl overflow-hidden" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}>
            <div className="flex-1 py-3 text-center">
              <p className="font-black" style={{ fontSize: 22, color: '#fff' }}>{fullScore}</p>
              <p className="font-black tracking-widest mt-0.5" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>PTS</p>
            </div>
            <div style={{ width: 1, background: 'rgba(255,255,255,0.05)' }} />
            <div className="flex-1 py-3 text-center">
              <p className="font-black" style={{ fontSize: 22, color: '#fff' }}>{fgA > 0 ? `${fgPct}%` : '—'}</p>
              <p className="font-black tracking-widest mt-0.5" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>FG%</p>
            </div>
          </div>

          {/* Quarter filter pills */}
          {activeQuarters.length > 0 && (
            <div className="flex gap-2 mt-3">
              {QUARTERS.map(q => {
                const has = game.shots.some(s => s.quarter === q)
                const sel = filterQ === q
                const pts = calcScore(game.shots.filter(s => s.quarter === q))
                return (
                  <button key={String(q)} onClick={() => setFilterQ(sel ? null : q)}
                    aria-pressed={sel}
                    className="flex-1 flex flex-col items-center py-2.5 rounded-xl transition-all"
                    style={{ background: has ? (sel ? resultColor : 'rgba(255,255,255,0.06)') : 'rgba(255,255,255,0.02)', border: `1px solid ${has ? (sel ? resultColor : 'rgba(255,255,255,0.1)') : 'rgba(255,255,255,0.03)'}` }}>
                    <span className="font-black" style={{ fontSize: 12, color: has ? (sel ? '#000' : 'var(--hd-muted)') : 'var(--hd-subtle)' }}>
                      {q === 'OT' ? 'OT' : `Q${q}`}
                    </span>
                    <span className="font-black" style={{ fontSize: 18, color: has ? (sel ? '#000' : resultColor) : 'var(--hd-subtle)' }}>
                      {has ? pts : '–'}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* ══ CONTENT ═══════════════════════════════════════════════════════════ */}
      <div className="px-4 pt-4 space-y-3">

        {/* Game Feel */}
        <div className="rounded-2xl px-4 py-4" style={{ background: '#141414', border: '1px solid rgba(255,255,255,0.06)' }}>
          <div className="flex items-center justify-between gap-3 mb-3">
            <div>
              <p className="font-black text-white" style={{ fontSize: 14 }}>Game Feel</p>
              <p className="mt-0.5" style={{ fontSize: 12, color: 'var(--hd-muted)' }}>
                Quick post-game check-in
              </p>
            </div>
            <span
              className="text-xs font-black"
              style={{ color: gameFeelStatus === 'error' ? '#f87171' : gameFeelStatus === 'saved' ? '#4ade80' : 'var(--hd-muted)' }}
            >
              {gameFeelStatusText}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {ratingDefs.map(r => (
              <button
                key={r.key}
                type="button"
                onClick={() => saveGameFeel(r.key)}
                disabled={gameFeelStatus === 'saving'}
                aria-label={`Set ${r.label} rating`}
                aria-pressed={r.value > 0}
                className="flex flex-col items-center py-3 px-2 rounded-2xl active:opacity-80 disabled:opacity-60"
                style={{ border: `1.5px solid ${r.border}`, background: '#101010' }}
              >
                <div className="w-9 h-9 rounded-xl flex items-center justify-center mb-2" style={{ background: r.iconBg }}>{r.icon}</div>
                <p className="font-black leading-none" style={{ color: r.color, fontSize: 24 }}>{r.value > 0 ? r.value : '—'}</p>
                <p className="text-xs font-semibold mt-1.5" style={{ color: 'var(--hd-muted)' }}>{r.label}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Game Film */}
        {game.videoUrl && (() => {
          const vid = getYoutubeId(game.videoUrl)
          if (!vid) return null
          return (
            <div style={{ borderRadius: 18, overflow: 'hidden', background: '#141414', border: '1px solid rgba(255,255,255,0.06)' }}>
              {videoPlaying ? (
                <iframe
                  src={`https://www.youtube.com/embed/${vid}?autoplay=1`}
                  allow="autoplay; fullscreen"
                  allowFullScreen
                  style={{ width: '100%', aspectRatio: '16/9', border: 'none', display: 'block' }}
                />
              ) : (
                <button onClick={() => setVideoPlaying(true)} aria-label="Play game film" style={{ position: 'relative', width: '100%', aspectRatio: '16/9', display: 'block' }}>
                  <Image
                    src={`https://img.youtube.com/vi/${vid}/hqdefault.jpg`}
                    alt="Game film"
                    fill
                    sizes="(max-width: 512px) 100vw, 512px"
                    style={{ objectFit: 'cover' }}
                  />
                  <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.35)' }}>
                    <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'rgba(255,145,89,0.92)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <svg width="26" height="26" viewBox="0 0 24 24" fill="#000"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                    </div>
                  </div>
                  <div style={{ position: 'absolute', top: 12, left: 12, display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(0,0,0,0.65)', borderRadius: 8, padding: '4px 10px' }}>
                    <svg width="14" height="10" viewBox="0 0 20 15" fill="none"><rect width="20" height="15" rx="3" fill="#ef4444"/><polygon points="8,3.5 8,11.5 15,7.5" fill="white"/></svg>
                    <span style={{ fontSize: 12, fontWeight: 900, color: '#fff', letterSpacing: 1 }}>GAME FILM</span>
                  </div>
                </button>
              )}
            </div>
          )
        })()}

        {/* Shot Map */}
        <div style={{ borderRadius: 18, background: '#141414', border: '1px solid rgba(255,255,255,0.06)', overflow: 'hidden' }}>
          <div className="flex items-center justify-between px-4 py-3.5">
            <p className="font-black text-white" style={{ fontSize: 14 }}>Shot Map</p>
            <div className="flex items-center gap-5">
              <button onClick={() => setShowHeatmap(v => !v)} aria-label="Toggle shot map heatmap" aria-pressed={showHeatmap} className="hd-tap" style={{ width: 64, height: 28, borderRadius: 14, border: `1.5px solid rgba(255,145,89,0.4)`, background: '#111', position: 'relative', flexShrink: 0 }}>
                <span style={{ position: 'absolute', width: 28, height: 20, borderRadius: 10, background: '#ff9159', top: '50%', transform: 'translateY(-50%)', left: showHeatmap ? 33 : 3, transition: 'left 0.2s ease', zIndex: 1 }} />
                <span style={{ position: 'absolute', left: 0, top: 0, width: 32, height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: showHeatmap ? 'var(--hd-muted)' : '#000' }} />
                </span>
                <span style={{ position: 'absolute', right: 0, top: 0, width: 32, height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2 }}>
                  <svg width="11" height="11" viewBox="0 0 24 24" fill={showHeatmap ? '#000' : 'var(--hd-muted)'} stroke="none"><path d="M12 2C12 2 5 10.5 5 15a7 7 0 0 0 14 0C19 10.5 12 2 12 2z"/></svg>
                </span>
              </button>
              <button onClick={() => setShotMapOpen(v => !v)} aria-label={shotMapOpen ? 'Collapse shot map' : 'Expand shot map'} aria-expanded={shotMapOpen} className="hd-tap" style={{ color: 'var(--hd-muted)' }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <polyline points={shotMapOpen ? '18 15 12 9 6 15' : '6 9 12 15 18 9'} />
                </svg>
              </button>
            </div>
          </div>
          {shotMapOpen && (
            <div className="flex justify-center pb-4 px-4">
              <ShotChart mode="view" shots={filteredShots} width={320} showHeatmap={showHeatmap} />
            </div>
          )}
        </div>

        {/* Shooting + Playmaking */}
        <div style={{ borderRadius: 18, background: '#141414', border: '1px solid rgba(255,255,255,0.06)', overflow: 'hidden' }}>

          {/* Shooting */}
          <div className="px-4 pt-4 pb-4">
            <div className="flex items-center gap-2 mb-4">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--hd-muted)" strokeWidth="2.2" strokeLinecap="round">
                <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
              </svg>
              <p className="font-black text-white" style={{ fontSize: 13 }}>Shooting</p>
            </div>

            {/* 3 rings */}
            <div className="flex justify-around mb-4">
              {[
                { label: 'FG',  makes: fgM,                 attempts: fgA,                    p: fgPct,    color: 'var(--hd-text)' },
                { label: '3PT', makes: allStats['3PT'].make, attempts: allStats['3PT'].attempt, p: threePct, color: 'var(--hd-text)' },
                { label: 'FT',  makes: allStats.FT.make,     attempts: allStats.FT.attempt,     p: ftPct,    color: 'var(--hd-text)' },
              ].map(({ label, makes, attempts, p, color }) => {
                const r = 28, circ = 2 * Math.PI * r, dash = attempts > 0 ? (p / 100) * circ : 0
                return (
                  <div key={label} className="flex flex-col items-center gap-1.5">
                    <svg width="76" height="76" viewBox="0 0 76 76">
                      <circle cx="38" cy="38" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="8" />
                      {attempts > 0 && (
                        <circle cx="38" cy="38" r={r} fill="none" stroke={color} strokeWidth="8"
                          strokeDasharray={`${dash} ${circ - dash}`} strokeLinecap="round" transform="rotate(-90 38 38)" />
                      )}
                      <text x="38" y="39" textAnchor="middle" dominantBaseline="middle" fill="#fff" fontSize="13" fontWeight="bold">
                        {attempts > 0 ? `${p}%` : '—'}
                      </text>
                    </svg>
                    <p style={{ fontSize: 12, color: 'var(--hd-muted)' }}>{makes}/{attempts} {label}</p>
                  </div>
                )
              })}
            </div>

            {/* Zone breakdown */}
            <div className="flex rounded-xl overflow-hidden" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)' }}>
              {[
                { label: 'Paint',      makes: zPaintM,             attempts: paintShots.length,       color: 'var(--hd-text)' },
                { label: 'Mid',        makes: zMidM,               attempts: midShots.length,          color: 'var(--hd-text)' },
                { label: '3PT',    makes: allStats['3PT'].make, attempts: allStats['3PT'].attempt,  color: 'var(--hd-text)' },
                { label: 'FT', makes: allStats.FT.make,     attempts: allStats.FT.attempt,      color: 'var(--hd-text)' },
              ].map(({ label, makes, attempts, color }, idx) => {
                const p = attempts > 0 ? Math.round((makes / attempts) * 100) : null
                return (
                  <div key={label} className="flex-1 flex flex-col items-center py-3"
                    style={{ borderLeft: idx > 0 ? '1px solid rgba(255,255,255,0.05)' : 'none' }}>
                    <p className="font-black" style={{ fontSize: 15, color: p !== null ? color : 'var(--hd-subtle)' }}>
                      {p !== null ? `${p}%` : '—'}
                    </p>
                    <p style={{ fontSize: 12, color: 'var(--hd-subtle)', marginTop: 2 }}>{makes}/{attempts}</p>
                    <p className="font-black tracking-widest" style={{ fontSize: 12, color: 'var(--hd-muted)', marginTop: 1 }}>{label.toUpperCase()}</p>
                  </div>
                )
              })}
            </div>
          </div>

          <div style={{ height: 1, background: 'rgba(255,255,255,0.05)' }} />

          {/* Playmaking */}
          <div className="px-4 pt-4 pb-4">
            <div className="flex items-center gap-2 mb-4">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--hd-muted)" strokeWidth="2" strokeLinecap="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
              </svg>
              <p className="font-black text-white" style={{ fontSize: 13 }}>Playmaking & Defense</p>
            </div>
            <div className="flex">
              {[
                { label: 'AST',    value: allStats.AST, color: 'var(--hd-text)' },
                { label: 'TO',     value: allStats.TO,  color: 'var(--hd-text)' },
                { label: 'AST/TO', value: astTo,        color: 'var(--hd-text)' },
                { label: 'STL',    value: allStats.STL, color: 'var(--hd-text)' },
                { label: 'BLK',    value: allStats.BLK, color: 'var(--hd-text)' },
                { label: 'REB',    value: totalReb,     color: 'var(--hd-text)' },
              ].map(({ label, value, color }, i) => (
                <div key={label} className="flex-1 flex flex-col items-center"
                  style={{ borderLeft: i > 0 ? '1px solid rgba(255,255,255,0.05)' : 'none' }}>
                  <p className="font-black" style={{ fontSize: 20, color }}>{value}</p>
                  <p className="font-black mt-0.5" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>{label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* vs Season Average */}
        {avgStats && (
          <div style={{ borderRadius: 18, background: '#141414', border: '1px solid rgba(255,255,255,0.06)', overflow: 'hidden' }}>
            <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
              <div className="flex items-center gap-2">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--hd-muted)" strokeWidth="2.2" strokeLinecap="round">
                  <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>
                </svg>
                <p className="font-black" style={{ fontSize: 13, color: '#fff' }}>vs Season Average</p>
              </div>
              <span style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>{seasonGames.length} games</span>
            </div>
            <div className="px-4">
              <div className="flex items-center py-2" style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                <div className="flex-1" />
                <p className="w-16 text-center font-black text-white" style={{ fontSize: 12 }}>TODAY</p>
                <p className="w-14 text-center font-black" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>AVG</p>
                <div className="w-20" />
              </div>
              {[
                { label: 'Points', today: fullScore, todayStr: String(fullScore), avg: avgStats.pts,      avgStr: avgStats.pts.toFixed(1),      unit: '' },
                { label: 'FG%',    today: fgPct,     todayStr: `${fgPct}%`,       avg: avgStats.fgPct,    avgStr: `${avgStats.fgPct}%`,         unit: '%' },
                { label: '3PT%',   today: threePct,  todayStr: `${threePct}%`,    avg: avgStats.threePct, avgStr: `${avgStats.threePct}%`,      unit: '%' },
                { label: 'FT%',    today: ftPct,     todayStr: `${ftPct}%`,       avg: avgStats.ftPct,    avgStr: `${avgStats.ftPct}%`,         unit: '%' },
              ].map(({ label, today, todayStr, avg, avgStr, unit }) => {
                const diff    = Number(today) - Number(avg)
                const rounded = Math.round(diff * 10) / 10
                const better  = diff > 0
                const worse   = diff < 0
                const pillBg  = better ? 'rgba(74,222,128,0.12)' : worse ? 'rgba(248,113,113,0.12)' : 'transparent'
                const pillTxt = better ? '#4ade80' : worse ? '#f87171' : 'var(--hd-muted)'
                const arrow   = better ? '↑' : worse ? '↓' : ''
                const diffStr = rounded !== 0 ? `${arrow} ${rounded > 0 ? '+' : ''}${rounded}${unit}` : ''
                return (
                  <div key={label} className="flex items-center py-3" style={{ borderTop: '1px solid rgba(255,255,255,0.04)' }}>
                    <p className="flex-1 font-black text-white" style={{ fontSize: 13 }}>{label}</p>
                    <p className="w-16 text-center font-black text-white" style={{ fontSize: 13 }}>{todayStr}</p>
                    <p className="w-14 text-center" style={{ fontSize: 13, color: 'var(--hd-muted)' }}>{avgStr}</p>
                    <div className="w-20 flex justify-end">
                      {diffStr && (
                        <span className="font-black px-2.5 py-1 rounded-lg" style={{ fontSize: 12, background: pillBg, color: pillTxt }}>{diffStr}</span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Action row */}
        <div className="flex gap-3 pt-1 pb-2">
          {/* Edit — free */}
          <button onClick={() => { setEditError(''); setEditOpen(true) }}
            className="flex-1 flex flex-col items-center gap-2 py-4 rounded-2xl transition-opacity hover:opacity-80"
            style={{ background: 'rgba(244,241,236,0.04)', border: '1px solid var(--hd-line)', color: 'var(--hd-text)' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            <span className="font-black" style={{ fontSize: 12 }}>Edit</span>
          </button>
          <button onClick={() => { setSummaryError(''); setSummaryOpen(true) }}
            className="flex-1 flex flex-col items-center gap-2 py-4 rounded-2xl transition-opacity hover:opacity-80"
            style={{ background: 'rgba(244,241,236,0.04)', border: '1px solid var(--hd-line)', color: 'var(--hd-text)' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="9" y="2" width="6" height="4" rx="1"/>
              <path d="M9 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2h-2"/>
              <line x1="9" y1="12" x2="15" y2="12"/><line x1="9" y1="16" x2="13" y2="16"/>
            </svg>
            <span className="font-black" style={{ fontSize: 12 }}>Summary</span>
          </button>
          {/* Resume — free */}
          <button onClick={() => router.replace(`/dashboard/game/${id}`)}
            className="flex-1 flex flex-col items-center gap-2 py-4 rounded-2xl transition-opacity hover:opacity-80"
            style={{ background: 'rgba(244,241,236,0.04)', border: '1px solid var(--hd-line)', color: 'var(--hd-text)' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>
            <span className="font-black" style={{ fontSize: 12 }}>Resume</span>
          </button>
          <button onClick={() => { setMoveError(''); setMoveOpen(true) }}
            className="flex-1 flex flex-col items-center gap-2 py-4 rounded-2xl transition-opacity hover:opacity-80"
            style={{ background: 'rgba(244,241,236,0.04)', border: '1px solid var(--hd-line)', color: 'var(--hd-text)' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
            <span className="font-black" style={{ fontSize: 12 }}>Move</span>
          </button>
        </div>

      </div>

      {/* ══ POST-GAME SUMMARY MODAL ══════════════════════════════════════════ */}
      {summaryOpen && (() => {
        const filled = [editNote.trim(), editOppNotes.trim(), editVideo.trim()].filter(Boolean).length
        return (
          <BottomSheet
            ariaLabel="Post-game summary"
            onClose={() => setSummaryOpen(false)}
            overlayStyle={{ background: 'rgba(0,0,0,0.75)' }}
            contentClassName="no-scrollbar"
            contentStyle={{ background: '#141414', maxHeight: '92vh', overflowY: 'auto' }}
          >
              <div className="px-5 pb-10 space-y-5">
                <div className="flex items-start justify-between py-2">
                  <div>
                    <h2 className="text-2xl font-black text-white">Post-Game Summary</h2>
                    <p className="text-sm mt-0.5" style={{ color: 'var(--hd-muted)' }}>{filled} / 3 filled</p>
                  </div>
                  <button onClick={() => setSummaryOpen(false)} aria-label="Close post-game summary" className="hd-tap w-8 h-8 flex items-center justify-center rounded-full mt-1" style={{ background: '#222', color: 'var(--hd-muted)' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                  </button>
                </div>
                {/* MY REFLECTION */}
                <div>
                  <p className="text-xs font-black uppercase tracking-widest mb-2" style={{ color: 'var(--hd-muted)' }}>MY REFLECTION</p>
                  <div className="rounded-2xl p-4" style={{ background: '#1a1a1a' }}>
                    <div className="flex items-center gap-2 mb-3">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ff9159" strokeWidth="2" strokeLinecap="round"><rect x="5" y="2" width="14" height="20" rx="2"/><line x1="9" y1="7" x2="15" y2="7"/></svg>
                      <span className="text-sm font-bold" style={{ color: '#ff9159' }}>About Me</span>
                    </div>
                    <textarea value={editNote} onChange={e => setEditNote(e.target.value)} maxLength={300} rows={3} placeholder={"How did you play? What felt off?\ne.g. Good first half, lost focus in Q3"} className="w-full text-sm font-semibold focus:outline-none resize-none" style={{ background: 'transparent', color: '#ccc' }} />
                    <p className="text-right text-xs mt-1" style={{ color: 'var(--hd-muted)' }}>{editNote.length}/300</p>
                  </div>
                </div>
                {/* OPPONENT SCOUTING */}
                <div>
                  <p className="text-xs font-black uppercase tracking-widest mb-2" style={{ color: 'var(--hd-muted)' }}>OPPONENT SCOUTING</p>
                  <div className="rounded-2xl p-4" style={{ background: '#1a1a1a' }}>
                    <div className="flex items-center gap-2 mb-3 flex-wrap">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="rgba(96,165,250,0.2)" stroke="#60a5fa" strokeWidth="2" strokeLinecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                      <span className="text-sm font-bold" style={{ color: '#ff9159' }}>vs {game.name ?? 'Opponent'}</span>
                      <span className="text-xs" style={{ color: 'var(--hd-muted)' }}>· syncs to opponent profile</span>
                    </div>
                    <textarea value={editOppNotes} onChange={e => setEditOppNotes(e.target.value)} maxLength={400} rows={3} placeholder={"Their tendencies, key players, weak spots...\ne.g. #5 drives right, zone in 4th"} className="w-full text-sm font-semibold focus:outline-none resize-none" style={{ background: 'transparent', color: '#ccc' }} />
                    <p className="text-right text-xs mt-1" style={{ color: 'var(--hd-muted)' }}>{editOppNotes.length}/400</p>
                  </div>
                </div>
                {/* GAME FILM */}
                <div>
                  <p className="text-xs font-black uppercase tracking-widest mb-2" style={{ color: 'var(--hd-muted)' }}>GAME FILM</p>
                  <div className="rounded-2xl px-4 py-3.5" style={{ background: '#1a1a1a' }}>
                    <div className="flex items-center gap-3">
                      <svg width="20" height="15" viewBox="0 0 20 15" fill="none"><rect width="20" height="15" rx="3" fill="#ef4444"/><polygon points="8,3.5 8,11.5 15,7.5" fill="white"/></svg>
                      <input value={editVideo} onChange={e => setEditVideo(e.target.value)} placeholder="YouTube URL" className="flex-1 text-sm font-semibold focus:outline-none" style={{ background: 'transparent', color: '#ccc' }} />
                    </div>
                  </div>
                </div>
                <button onClick={saveSummary} disabled={summarySaving} className="w-full py-4 rounded-2xl font-black text-lg text-black" style={{ background: 'linear-gradient(135deg,#ff9159,#ff6535)', opacity: summarySaving ? 0.6 : 1 }}>
                  {summarySaving ? 'Saving…' : 'Save Summary'}
                </button>
                {summaryError && <p className="text-sm font-semibold text-center" style={{ color: '#f87171' }}>{summaryError}</p>}
              </div>
          </BottomSheet>
        )
      })()}

      {/* ══ EDIT GAME MODAL ══════════════════════════════════════════════════ */}
      {editOpen && (
        <BottomSheet
          ariaLabel="Edit game"
          onClose={() => setEditOpen(false)}
          overlayStyle={{ background: 'rgba(0,0,0,0.75)' }}
          contentClassName="no-scrollbar"
          contentStyle={{ background: '#141414', maxHeight: '92vh', overflowY: 'auto' }}
        >
            <div className="px-5 pb-10 space-y-5">
              <div className="flex items-center justify-between py-2">
                <h2 className="text-2xl font-black text-white">Edit Game</h2>
                <button onClick={() => setEditOpen(false)} aria-label="Close edit game" className="hd-tap w-8 h-8 flex items-center justify-center rounded-full" style={{ background: '#222', color: 'var(--hd-muted)' }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </button>
              </div>
              {game && game.season !== getActiveSeason() && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl" style={{ background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.3)' }}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                  <span className="text-xs font-semibold" style={{ color: '#fbbf24' }}>You are editing a past season&apos;s record</span>
                </div>
              )}
              {/* Opponent */}
              <div>
                <p className="text-xs font-black uppercase tracking-widest mb-2" style={{ color: 'var(--hd-muted)' }}>GAME INFO</p>
                <div className="rounded-2xl p-4" style={{ background: '#1a1a1a' }}>
                  <div className="flex items-center gap-2 mb-3">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="rgba(96,165,250,0.2)" stroke="#60a5fa" strokeWidth="2" strokeLinecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                    <span className="text-sm font-semibold" style={{ color: '#60a5fa' }}>Opponent Team</span>
                  </div>
                  <div className="relative">
                    <input
                      value={editName}
                      onChange={e => { setEditName(e.target.value); setShowOpponentSuggestions(true) }}
                      onFocus={() => setShowOpponentSuggestions(true)}
                      onBlur={() => setShowOpponentSuggestions(false)}
                      placeholder="Team name…"
                      className="w-full px-4 py-3 rounded-xl text-white text-base font-semibold focus:outline-none"
                      style={{ background: '#252525' }}
                    />
                    {showOpponentSuggestions && opponentSuggestions.length > 0 && (
                      <div
                        className="absolute left-0 right-0 top-full mt-2 overflow-hidden rounded-xl z-20"
                        style={{ background: '#252525', border: '1px solid rgba(96,165,250,0.24)', boxShadow: '0 12px 30px rgba(0,0,0,0.35)' }}
                      >
                        {opponentSuggestions.map(name => (
                          <button
                            key={name}
                            type="button"
                            onMouseDown={event => {
                              event.preventDefault()
                              setEditName(name)
                              setShowOpponentSuggestions(false)
                            }}
                            className="w-full text-left px-4 py-3 text-sm font-semibold active:opacity-80"
                            style={{ color: '#f5f5f5', borderTop: '1px solid rgba(255,255,255,0.05)' }}
                          >
                            {name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              {/* Date */}
              <div>
                <p className="text-xs font-black uppercase tracking-widest mb-2" style={{ color: 'var(--hd-muted)' }}>DATE</p>
                <div className="rounded-2xl p-4 space-y-3" style={{ background: '#1a1a1a' }}>
                  <div className="flex gap-2">
                    {[{ label: 'Today', fn: setDateToday, active: isToday(editDate) }, { label: 'Yesterday', fn: setDateYesterday, active: isYesterday(editDate) }].map(({ label, fn, active }) => (
                      <button key={label} onClick={fn} aria-pressed={active} className="px-4 py-1.5 rounded-full text-sm font-bold" style={{ border: `1.5px solid ${active ? '#ff9159' : 'rgba(255,255,255,0.12)'}`, color: active ? '#ff9159' : 'var(--hd-muted)', background: 'transparent' }}>{label}</button>
                    ))}
                  </div>
                  <input value={editDate} onChange={e => setEditDate(e.target.value)} placeholder="MM/DD/YYYY" className="w-full px-4 py-3 rounded-xl text-white text-base font-semibold focus:outline-none text-center" style={{ background: '#252525' }} />
                </div>
              </div>
              {/* Result */}
              <div>
                <p className="text-xs font-black uppercase tracking-widest mb-2" style={{ color: 'var(--hd-muted)' }}>RESULT</p>
                <div className="rounded-2xl p-4" style={{ background: '#1a1a1a' }}>
                  <div className="flex items-center gap-3">
                    <div className="flex-1">
                      <p className="text-xs font-semibold mb-2 text-center" style={{ color: '#4caf50' }}>My Team</p>
                      <input value={editMyScore} onChange={e => setEditMyScore(e.target.value.replace(/\D/g, ''))} type="text" inputMode="numeric" pattern="[0-9]*" placeholder="—" className="no-number-spinner w-full py-3 rounded-xl text-2xl font-black focus:outline-none text-center" style={{ background: '#252525', color: '#4caf50' }} />
                    </div>
                    <div className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: editResultLabel === 'W' ? 'rgba(76,175,80,0.25)' : editResultLabel === 'L' ? 'rgba(244,67,54,0.25)' : '#252525' }}>
                      <span className="text-sm font-black" style={{ color: editResultLabel === 'W' ? '#4caf50' : editResultLabel === 'L' ? '#f44336' : 'var(--hd-subtle)' }}>{editResultLabel}</span>
                    </div>
                    <div className="flex-1">
                      <p className="text-xs font-semibold mb-2 text-center" style={{ color: '#f87171' }}>Opponent</p>
                      <input value={editOppScore} onChange={e => setEditOppScore(e.target.value.replace(/\D/g, ''))} type="text" inputMode="numeric" pattern="[0-9]*" placeholder="—" className="no-number-spinner w-full py-3 rounded-xl text-2xl font-black focus:outline-none text-center" style={{ background: '#252525', color: '#f87171' }} />
                    </div>
                  </div>
                </div>
              </div>
              <button onClick={openActions} className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl font-black" style={{ background: 'rgba(255,145,89,0.08)', border: '1px solid rgba(255,145,89,0.2)', color: '#ff9159', fontSize: 14 }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ff9159" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><path d="M4.93 4.93c1.9 1.9 3.07 4.5 3.07 7.07s-1.17 5.17-3.07 7.07"/><path d="M19.07 4.93c-1.9 1.9-3.07 4.5-3.07 7.07s1.17 5.17 3.07 7.07"/><line x1="2" y1="12" x2="22" y2="12"/></svg>
                Edit Actions
              </button>
              <div className="flex gap-3">
                <button onClick={() => setEditOpen(false)} className="flex-1 py-4 rounded-2xl font-black" style={{ background: '#1a1a1a', color: 'var(--hd-muted)' }}>Cancel</button>
                <button onClick={saveEdits} disabled={editSaving} className="flex-1 py-4 rounded-2xl font-black text-black" style={{ background: '#ff9159', opacity: editSaving ? 0.6 : 1 }}>{editSaving ? 'Saving…' : 'Save'}</button>
              </div>
              {editError && <p className="text-sm font-semibold text-center" style={{ color: '#f87171' }}>{editError}</p>}
              <button onClick={() => { setEditOpen(false); setDeleteCountdown(2); setDeleteOpen(true) }} className="w-full flex items-center justify-center gap-2 py-2">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#f87171" strokeWidth="2" strokeLinecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
                <span className="text-sm font-semibold" style={{ color: '#f87171' }}>Delete Game</span>
              </button>
            </div>
        </BottomSheet>
      )}

      {/* Share Game Card */}
      {shareOpen && (
        <ShareGameCard game={game} photoURL={profileAvatar ?? user?.photoURL} playerName={profileName ?? user?.displayName} teamName={teamName} seasonGames={seasonGames} onClose={() => setShareOpen(false)} />
      )}

      {/* ══ EDIT ACTIONS MODAL ═══════════════════════════════════════════════ */}
      {actionsOpen && (() => {
        const SHOT_QUARTERS = ([1, 2, 3, 4, 'OT'] as Quarter[]).filter(q => editShots.some(s => s.quarter === q))
        const filtered = actionsQ !== null ? editShots.filter(s => s.quarter === actionsQ) : editShots
        const isScoringType = (t: string) => t === '2PT' || t === '3PT' || t === 'FT'
        const typeBadge: Record<string, { bg: string; text: string }> = {
          '2PT': { bg: '#16a34a', text: '#fff' }, '3PT': { bg: '#ea580c', text: '#fff' }, 'FT': { bg: '#7c3aed', text: '#fff' },
          'AST': { bg: '#2563eb', text: '#fff' }, 'TO':  { bg: '#dc2626', text: '#fff' }, 'STL': { bg: '#0891b2', text: '#fff' },
          'BLK': { bg: '#4338ca', text: '#fff' }, 'ORB': { bg: 'var(--hd-muted)', text: '#fff' }, 'DRB': { bg: 'var(--hd-muted)', text: '#fff' },
        }
        return (
          <BottomSheet
            ariaLabel="Edit actions"
            onClose={() => setActionsOpen(false)}
            closeOnOverlayClick={false}
            overlayStyle={{ background: 'rgba(0,0,0,0.88)' }}
            contentClassName="flex flex-col"
            contentStyle={{ background: '#0d0d0d', maxHeight: '90vh' }}
          >
              <div className="px-5 pt-2 pb-4 flex-shrink-0">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-2xl font-black text-white">Edit Actions</h2>
                  <button onClick={() => setActionsOpen(false)} aria-label="Close edit actions" style={{ color: '#fff' }}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                  </button>
                </div>
                <div className="flex gap-2 flex-wrap">
                  {SHOT_QUARTERS.map(q => {
                    const count = editShots.filter(s => s.quarter === q).length
                    const active = actionsQ === q
                    return (
                      <button key={String(q)} onClick={() => setActionsQ(q)} aria-pressed={active} className="px-4 py-2 rounded-full text-sm font-black" style={{ background: active ? '#ff9159' : 'transparent', color: active ? '#000' : 'var(--hd-muted)', border: `2px solid ${active ? '#ff9159' : 'rgba(255,255,255,0.12)'}` }}>
                        {q === 'OT' ? 'OT' : `Q${q}`} ({count})
                      </button>
                    )
                  })}
                </div>
              </div>
              <div style={{ height: 1, background: '#1a1a1a', flexShrink: 0 }} />
              <div className="no-scrollbar flex-1 overflow-y-auto px-5 py-3">
                {filtered.length === 0 ? (
                  <p className="text-center py-10 text-sm" style={{ color: 'var(--hd-muted)' }}>No actions in this quarter.</p>
                ) : filtered.map((shot, i) => {
                  const badge = typeBadge[shot.type] ?? { bg: 'var(--hd-subtle)', text: '#fff' }
                  const scoring = isScoringType(shot.type)
                  return (
                    <div key={shot.id} className="flex items-center gap-3 py-3.5" style={{ borderBottom: i < filtered.length - 1 ? '1px solid #111' : 'none' }}>
                      <span className="text-xs font-bold w-7 flex-shrink-0" style={{ color: 'var(--hd-muted)' }}>#{i+1}</span>
                      <span className="px-2.5 py-1 rounded-lg text-xs font-black flex-shrink-0" style={{ background: badge.bg, color: badge.text }}>{shot.type}</span>
                      {scoring && <span className="text-sm font-semibold flex-shrink-0" style={{ color: shot.isMake ? '#4caf50' : '#f87171' }}>{shot.isMake ? '✓ Made' : '✗ Miss'}</span>}
                      <div className="flex-1" />
                      {scoring && (
                        <button onClick={() => toggleMake(shot.id)} aria-label={shot.isMake ? 'Mark shot as missed' : 'Mark shot as made'} className="hd-tap w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: shot.isMake ? 'rgba(76,175,80,0.2)' : 'rgba(248,113,113,0.15)', border: `2px solid ${shot.isMake ? '#4caf50' : '#f87171'}` }}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={shot.isMake ? '#4caf50' : '#f87171'} strokeWidth="3" strokeLinecap="round">
                            {shot.isMake ? <polyline points="20 6 9 17 4 12"/> : <><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></>}
                          </svg>
                        </button>
                      )}
                      <button onClick={() => deleteShot(shot.id)} aria-label="Delete action" className="hd-tap w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(244,67,54,0.1)' }}>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#f44336" strokeWidth="2" strokeLinecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
                      </button>
                    </div>
                  )
                })}
              </div>
              <div className="px-5 pb-8 flex-shrink-0">
                <div className="flex items-center gap-2 mb-4 pt-3" style={{ borderTop: '1px solid #1a1a1a' }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--hd-muted)" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                  <p className="text-xs" style={{ color: 'var(--hd-muted)' }}>To add shots, use Resume Game and select the quarter</p>
                </div>
                {actionsError && <p className="text-sm font-semibold text-center mb-3" style={{ color: '#f87171' }}>{actionsError}</p>}
                <button onClick={saveActions} disabled={actionsSaving} className="w-full py-4 rounded-2xl font-black text-base text-black" style={{ background: '#ff9159', opacity: actionsSaving ? 0.6 : 1 }}>{actionsSaving ? 'Saving…' : 'Done'}</button>
              </div>
          </BottomSheet>
        )
      })()}

      {/* ══ MOVE TO SEASON MODAL ═════════════════════════════════════════════ */}
      {moveOpen && (
        <BottomSheet
          ariaLabel="Move to season"
          onClose={() => setMoveOpen(false)}
          placement="center"
          showHandle={false}
          className="px-4"
          overlayStyle={{ background: 'rgba(0,0,0,0.82)' }}
          contentClassName="max-w-sm rounded-3xl overflow-hidden"
          contentStyle={{ background: '#141414', border: '1px solid rgba(255,255,255,0.08)' }}
        >
            <div className="px-5 pt-5 pb-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-2xl font-black text-white">Move to Season</h2>
                <button onClick={() => setMoveOpen(false)} aria-label="Close move to season" style={{ color: '#fff' }}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </button>
              </div>
              {game.season && (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full mb-4" style={{ border: '1.5px solid rgba(255,145,89,0.3)' }}>
                  <span className="text-xs font-semibold" style={{ color: 'var(--hd-muted)' }}>Current:</span>
                  <span className="text-xs font-black" style={{ color: '#ff9159' }}>{game.season}</span>
                </div>
              )}
              <div className="space-y-2">
                {moveError && <p className="text-sm font-semibold px-1 pb-1" style={{ color: '#f87171' }}>{moveError}</p>}
                {seasonsList.length === 0 ? (
                  <p className="text-sm text-center py-4" style={{ color: 'var(--hd-muted)' }}>No seasons found.</p>
                ) : seasonsList.map(s => {
                  const isCurrent = s === game.season
                  const isMoving = movingSeason === s
                  return (
                    <button
                      key={s}
                      type="button"
                      disabled={isCurrent || moveSaving}
                      onClick={() => moveToSeason(s)}
                      className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl text-left disabled:cursor-default"
                      style={{
                        background: '#1a1a1a',
                        opacity: moveSaving && !isMoving ? 0.5 : 1,
                        cursor: isCurrent ? 'default' : moveSaving ? 'wait' : 'pointer',
                      }}
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--hd-muted)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M8 21h8M12 17v4"/><path d="M7 4h10l-1 7a5 5 0 0 1-8 0L7 4z"/><path d="M5 5H3a2 2 0 0 0 0 4h2"/><path d="M19 5h2a2 2 0 0 1 0 4h-2"/></svg>
                      <p className="flex-1 font-black text-white" style={{ fontSize: 14 }}>{s}</p>
                      {isMoving ? (
                        <span className="w-5 h-5 rounded-full border-2 animate-spin" style={{ borderColor: '#ff9159', borderTopColor: 'transparent' }} />
                      ) : isCurrent ? (
                        <span className="text-xs font-black px-2.5 py-1 rounded-full" style={{ background: 'rgba(255,145,89,0.15)', color: '#ff9159' }}>Here</span>
                      ) : null}
                    </button>
                  )
                })}
              </div>
              <div className="mt-4 pt-4" style={{ borderTop: '1px solid #1a1a1a' }}>
                <button onClick={() => { setMoveOpen(false); router.push('/dashboard/games/seasons') }} className="w-full flex items-center justify-center gap-2 py-1" style={{ color: 'var(--hd-muted)' }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
                  <span className="text-sm font-semibold">New Season</span>
                </button>
              </div>
            </div>
        </BottomSheet>
      )}

      {/* ══ DELETE CONFIRM ═══════════════════════════════════════════════════ */}
      {deleteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-6" style={{ background: 'rgba(0,0,0,0.9)' }}>
          <div className="rounded-2xl p-6 w-full max-w-sm text-center" style={{ background: '#141414', border: '1px solid rgba(255,255,255,0.08)' }}>
            <p className="text-white font-black text-xl mb-2">Delete Game?</p>
            <p className="text-sm mb-6" style={{ color: 'var(--hd-muted)' }}>This cannot be undone.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteOpen(false)} className="flex-1 py-3 rounded-xl font-black" style={{ background: '#1a1a1a', color: 'var(--hd-muted)' }}>Cancel</button>
              <button onClick={confirmDelete} disabled={deleteCountdown > 0} className="flex-1 py-3 rounded-xl font-black text-white" style={{ background: '#f44336', opacity: deleteCountdown > 0 ? 0.5 : 1 }}>
                {deleteCountdown > 0 ? `Delete (${deleteCountdown})` : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
