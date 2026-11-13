'use client'

import { useEffect, useState, useRef, use, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { getSessionToken } from '@/lib/supabase'
import { clearActiveGame, clearGameDraft, getGameDraft, saveActiveGame, saveGameDraft } from '@/lib/activeGame'
import { getGameById, upsertGame, deleteGame, getActiveSeason, hasPendingGameSync } from '@/lib/games'
import BottomSheet from '@/components/BottomSheet'
import SyncStatusPill, { SyncStatus } from '@/components/SyncStatusPill'
import ShotChart from '@/components/ShotChart'
import { useToast } from '@/components/ToastProvider'
import { ShotAction, ActionType, Quarter, calcStats } from '@/types/game'
import { BasketballIcon, LinkIcon } from '@/components/AppIcons'

type ShotModal = { visible: boolean; x: number; y: number; type: '3PT' | '2PT' | 'FT' }

function createAction(type: ActionType, isMake: boolean | undefined, x: number | undefined, y: number | undefined, quarter: Quarter): ShotAction {
  return {
    id: Math.random().toString(36).slice(2, 9),
    type,
    isMake,
    timestamp: Date.now(),
    x,
    y,
    quarter,
  }
}

function GamePageInner({ id }: { id: string }) {
  const { user } = useAuth()
  const { showToast } = useToast()
  const router = useRouter()
  const searchParams = useSearchParams()

  const [gameName, setGameName] = useState('New Game')
  const [season, setSeason] = useState('')
  const [gameDate, setGameDate] = useState(0)
  const [shots, setShots] = useState<ShotAction[]>([])
  const [loaded, setLoaded] = useState(false)
  const [isPlaying, setIsPlaying] = useState(true)
  const [currentQuarter, setCurrentQuarter] = useState<Quarter>(1)

  const [shotModal, setShotModal] = useState<ShotModal>({ visible: false, x: 0, y: 0, type: '2PT' })
  const [scoreModal, setScoreModal] = useState(false)
  const [myScore, setMyScore] = useState('')
  const [oppScore, setOppScore] = useState('')
  const [scoreFlash, setScoreFlash] = useState(false)
  const [shareUrl, setShareUrl] = useState('')
  const [shareSheet, setShareSheet] = useState(false)
  const [shareCopied, setShareCopied] = useState(false)
  const [shareLoading, setShareLoading] = useState(false)
  const [shareError, setShareError] = useState('')
  const [finalError, setFinalError] = useState('')
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synced')
  const userModified = useRef(false)
  const hadPendingSync = useRef(false)

  const updateSyncStatus = useCallback((uid: string) => {
    const pending = hasPendingGameSync(id, uid)
    setSyncStatus(pending ? (navigator.onLine === false ? 'offline' : 'pending') : 'synced')
    return pending
  }, [id])

  // Load existing game or init from URL params
  useEffect(() => {
    if (!user) return
    const urlName   = searchParams?.get('name')
    const urlSeason = searchParams?.get('season')
    getGameById(user.uid, id).then((g) => {
      const draft = getGameDraft(user.uid, id)
      if (g || draft) {
        const game = draft ?? g!
        setGameName(game.name)
        setSeason(game.season ?? getActiveSeason())
        setGameDate(game.date)
        setShots(game.shots)
        setMyScore(game.myTeamScore ?? '')
        setOppScore(game.opponentScore ?? '')
        saveActiveGame(user.uid, { id, name: game.name, season: game.season ?? getActiveSeason() })
      } else {
        const name   = urlName ?? 'New Game'
        const season = urlSeason ?? getActiveSeason()
        const date   = parseInt(id)
        setGameName(name)
        setSeason(season)
        setGameDate(date)
        // Create the doc immediately so the share API can find it
        upsertGame({ id, name, date, season, shots: [] })
        saveActiveGame(user.uid, { id, name, season })
        saveGameDraft(user.uid, { id, name, date, season, shots: [] })
      }
      hadPendingSync.current = updateSyncStatus(user.uid)
      setLoaded(true)
    })
  }, [user, id, searchParams, updateSyncStatus])

  useEffect(() => {
    if (!user) return
    const refresh = () => updateSyncStatus(user.uid)
    window.addEventListener('online', refresh)
    window.addEventListener('offline', refresh)
    return () => {
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', refresh)
    }
  }, [user, updateSyncStatus])

  useEffect(() => {
    if (!user || !loaded || !isPlaying) return
    saveActiveGame(user.uid, { id, name: gameName, season })
    saveGameDraft(user.uid, {
      id, name: gameName, date: gameDate || parseInt(id), season, shots,
      myTeamScore: myScore.trim() || undefined,
      opponentScore: oppScore.trim() || undefined,
    })
  }, [user, loaded, isPlaying, id, gameName, gameDate, season, myScore, oppScore, shots])

  // Auto-save — only when user actually records/undos, not on initial load
  useEffect(() => {
    if (!user || !loaded || !isPlaying || shots.length === 0 || !userModified.current) return
    saveActiveGame(user.uid, { id, name: gameName, season })
    setSyncStatus(navigator.onLine === false ? 'offline' : 'syncing')
    upsertGame({
      id, name: gameName, date: gameDate || parseInt(id), season, shots,
      myTeamScore: myScore.trim() || undefined,
      opponentScore: oppScore.trim() || undefined,
    }).then(() => {
      const wasPending = hadPendingSync.current
      const pending = updateSyncStatus(user.uid)
      if (pending && !wasPending) showToast('Saved offline. It will sync when online.', 'info')
      if (!pending && wasPending) showToast('Game synced.', 'success')
      hadPendingSync.current = pending
    })
  }, [shots]) // eslint-disable-line react-hooks/exhaustive-deps

  function recordAction(type: ActionType, isMake?: boolean, x?: number, y?: number) {
    if (!isPlaying) return
    userModified.current = true
    if (isMake) { setScoreFlash(true); setTimeout(() => setScoreFlash(false), 300) }

    // Jitter: spiral shots that land within 20px of an existing shot
    let fx = x, fy = y
    if (x != null && y != null) {
      const nearby = shots.filter(s => {
        if (s.x == null || s.y == null) return false
        return Math.sqrt((s.x - x) ** 2 + (s.y - y) ** 2) < 20
      })
      if (nearby.length > 0) {
        const ring = Math.floor((nearby.length - 1) / 3)
        const pos  = (nearby.length - 1) % 3
        const angle = ((pos * 120 + ring * 60) * Math.PI) / 180
        const r = (ring + 1) * 14
        fx = Math.max(8, Math.min(492, x + Math.cos(angle) * r))
        fy = Math.max(8, Math.min(532, y + Math.sin(angle) * r))
      }
    }

    const nextShots = [...shots, createAction(type, isMake, fx, fy, currentQuarter)]
    setShots(nextShots)
    if (user) {
      saveGameDraft(user.uid, {
        id, name: gameName, date: gameDate || parseInt(id), season, shots: nextShots,
        myTeamScore: myScore.trim() || undefined,
        opponentScore: oppScore.trim() || undefined,
      })
    }
  }

  function handleCourtTap(x: number, y: number, type: '3PT' | '2PT' | 'FT') {
    if (!isPlaying) return
    setShotModal({ visible: true, x, y, type })
  }

  function undoLast() {
    userModified.current = true
    const nextShots = shots.slice(0, -1)
    setShots(nextShots)
    if (user) {
      saveGameDraft(user.uid, {
        id, name: gameName, date: gameDate || parseInt(id), season, shots: nextShots,
        myTeamScore: myScore.trim() || undefined,
        opponentScore: oppScore.trim() || undefined,
      })
    }
  }

  const finishGame = useCallback(() => {
    if (shots.length === 0) {
      if (window.confirm('No stats recorded. Delete this game?')) {
        if (user) {
          clearActiveGame(user.uid)
          clearGameDraft(user.uid, id)
          deleteGame(user.uid, id).then(() => router.replace('/dashboard'))
        }
      }
      return
    }
    setScoreModal(true)
  }, [shots.length, user, id, router])

  async function openShareSheet() {
    if (shareUrl) { setShareSheet(true); return }
    setShareLoading(true)
    setShareError('')
    try {
      const idToken = await getSessionToken()
      const res = await fetch(`/api/game/${id}/share`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
      })
      const data = await res.json()
      if (data.url) {
        setShareUrl(data.url)
        setShareSheet(true)
      } else {
        setShareError(data.error ?? 'Failed to generate share link.')
      }
    } catch {
      setShareError('Failed to generate share link. Check your connection.')
    } finally {
      setShareLoading(false)
    }
  }

  async function copyShareUrl() {
    await navigator.clipboard.writeText(shareUrl)
    setShareCopied(true)
    setTimeout(() => setShareCopied(false), 2000)
  }

  async function saveFinal() {
    if (!user) return
    setFinalError('')
    try {
      setIsPlaying(false)
      await upsertGame({
        id, name: gameName, date: gameDate || parseInt(id), season, shots,
        myTeamScore: myScore.trim() || undefined,
        opponentScore: oppScore.trim() || undefined,
      })
      const pending = updateSyncStatus(user.uid)
      hadPendingSync.current = pending
      showToast(pending ? 'Game saved on this device. Sync will retry when online.' : 'Game synced.', pending ? 'info' : 'success')
      setScoreModal(false)
      clearActiveGame(user.uid)
      clearGameDraft(user.uid, id)
      router.replace(`/dashboard/game/${id}/summary`)
    } catch {
      setIsPlaying(true)
      setFinalError('Could not save this game. Please try again.')
    }
  }

  const { score, stats } = calcStats(shots)
  const QUARTERS: Quarter[] = [1, 2, 3, 4, 'OT']

  if (!loaded) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#121212' }}>
        <div className="w-8 h-8 border-4 border-t-transparent rounded-full animate-spin" style={{ borderColor: '#ff9159', borderTopColor: 'transparent' }} />
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ background: '#121212' }}>
      <div className="w-full max-w-lg mx-auto flex flex-col flex-1">

      {/* ── Page header ────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 px-3 pt-14 pb-2">
        <button onClick={() => router.back()} style={{ color: '#fff', flexShrink: 0 }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
        <span className="text-base font-black flex-shrink-0" style={{ color: '#555' }}>vs</span>
        <input
          className="flex-1 min-w-0 bg-transparent font-black text-xl text-white focus:outline-none truncate"
          value={gameName}
          onChange={e => setGameName(e.target.value)}
          placeholder="Opponent…"
        />
        <SyncStatusPill status={syncStatus} />
        <button onClick={openShareSheet} disabled={shareLoading}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-black"
          style={{ background: 'rgba(12,179,255,0.08)', color: '#0cb3ff', border: '1px solid rgba(12,179,255,0.2)', fontSize: 12, opacity: shareLoading ? 0.5 : 1 }}>
          {shareLoading
            ? <div className="w-4 h-4 border-2 rounded-full animate-spin" style={{ borderColor: '#0cb3ff', borderTopColor: 'transparent' }} />
            : <><LinkIcon size={14} strokeWidth={2.2} /> Invite</>
          }
        </button>
      </div>
      {shareError && (
        <p className="mx-3 mb-2 px-3 py-2 rounded-xl text-xs font-semibold" style={{ color: '#ff7351', background: 'rgba(255,115,81,0.1)', border: '1px solid rgba(255,115,81,0.22)' }}>
          {shareError}
        </p>
      )}
      {/* ── Info card ──────────────────────────────────────────────────────── */}
      <div className="mx-3 mb-2 px-3 pt-3 pb-3 rounded-2xl" style={{ background: '#1a1a1a', border: '1px solid #222' }}>
        <span className="inline-block text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded mb-3"
          style={{ background: 'rgba(255,145,89,0.1)', color: '#ff9159', border: '1px solid rgba(255,145,89,0.35)' }}>
          {season || 'No Season'}
        </span>
        <div className="flex gap-2">
          {QUARTERS.map(q => {
            const hasData = shots.some(s => s.quarter === q)
            const isActive = currentQuarter === q
            return (
              <button key={String(q)} onClick={() => setCurrentQuarter(q)}
                className="relative flex-1 py-3 rounded-xl text-sm font-black transition-all"
                style={{
                  background: isActive ? '#ff9159' : '#111',
                  color: isActive ? '#000' : hasData ? '#ff9159' : '#555',
                  boxShadow: isActive ? '0 0 14px rgba(255,145,89,0.7), 0 0 4px rgba(255,145,89,0.4)' : 'none',
                }}>
                {q === 'OT' ? 'OT' : `Q${q}`}
                {hasData && !isActive && (
                  <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full"
                    style={{ background: '#ff9159' }} />
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* ── Stats bar ──────────────────────────────────────────────────────── */}
      <div className="mx-3 mb-2 flex items-stretch rounded-2xl overflow-hidden"
        style={{ background: '#1a1a1a', border: '1px solid #222' }}>
        {(['3PT', '2PT', 'FT'] as const).map((t, i) => {
          const pct = stats[t].attempt > 0 ? stats[t].make / stats[t].attempt : -1
          const pctCol = pct < 0 ? '#444' : pct >= 0.6 ? '#4caf50' : pct >= 0.4 ? '#ff9159' : '#f44336'
          return (
            <div key={t} className="flex-1 text-center py-3"
              style={{ borderLeft: i > 0 ? '1px solid #2a2a2a' : 'none' }}>
              <p className="text-[11px] font-semibold mb-0.5" style={{ color: '#666' }}>{t}</p>
              <p className="text-base font-black text-white">{stats[t].make}/{stats[t].attempt}</p>
              <p className="text-[11px] font-black mt-0.5" style={{ color: pctCol }}>
                {pct >= 0 ? Math.round(pct * 100) + '%' : '—'}
              </p>
            </div>
          )
        })}
        <div className="flex-1 relative flex items-center justify-center py-2"
          style={{ borderLeft: '1px solid #2a2a2a', background: 'rgba(70,30,0,0.9)' }}>
          {scoreFlash && (
            <span className="ring-pulse absolute inset-0 rounded-none pointer-events-none"
              style={{ background: 'radial-gradient(circle, rgba(255,145,89,0.55) 0%, transparent 70%)' }} />
          )}
          <div className="text-center relative">
            <p className="text-[11px] font-semibold mb-0.5" style={{ color: '#7a4010' }}>PTS</p>
            <p key={score}
              className={scoreFlash ? 'score-pop text-2xl font-black leading-none' : 'text-2xl font-black leading-none'}
              style={{ color: scoreFlash ? '#ffd600' : '#ff9159' }}>
              {score}
            </p>
          </div>
        </div>
      </div>

      {/* ── Shot Chart ─────────────────────────────────────────────────────── */}
      <div className="px-3 pb-28">
        <ShotChart
          mode="interactive"
          shots={shots}
          onCourtTap={handleCourtTap}
          width={typeof window !== 'undefined' ? Math.min(488, window.innerWidth - 24) : 380}
        />
        {/* ── Action chips ─────────────────────────────────────────────────── */}
        <div className="flex gap-1.5 mt-2">
          {([
            { label: 'ORB', type: 'ORB' as ActionType, val: stats.ORB, bg: 'rgba(183,28,28,0.85)' },
            { label: 'AST', type: 'AST' as ActionType, val: stats.AST, bg: 'rgba(230,81,0,0.85)' },
            { label: 'TO',  type: 'TO'  as ActionType, val: stats.TO,  bg: 'rgba(245,127,23,0.85)' },
            { label: 'STL', type: 'STL' as ActionType, val: stats.STL, bg: 'rgba(13,71,161,0.85)' },
            { label: 'BLK', type: 'BLK' as ActionType, val: stats.BLK, bg: 'rgba(21,101,192,0.85)' },
            { label: 'DRB', type: 'DRB' as ActionType, val: stats.DRB, bg: 'rgba(30,136,229,0.85)' },
          ] as const).map(b => (
            <button key={b.label} onClick={() => recordAction(b.type)}
              className="flex-1 flex flex-col items-center py-3 rounded-2xl active:scale-95 transition-transform"
              style={{ background: b.bg }}>
              <span className="text-[11px] font-black" style={{ color: 'rgba(255,255,255,0.65)' }}>{b.label}</span>
              <span className="text-xl font-black text-white leading-tight">{b.val}</span>
            </button>
          ))}
        </div>
      </div>

      </div>{/* end max-w-lg */}

      {/* ── Footer ─────────────────────────────────────────────────────────── */}
      <div className="fixed bottom-0 inset-x-0" style={{ background: '#121212' }}>
      <div className="flex gap-2 px-3 pt-2 pb-8 max-w-lg mx-auto">
        <button onClick={undoLast} disabled={shots.length === 0}
          className="flex items-center gap-1.5 px-4 py-4 rounded-2xl font-bold transition-opacity flex-shrink-0"
          style={{
            background: '#1a1a1a',
            border: '1.5px solid #2a2a2a',
            color: shots.length === 0 ? '#444' : '#ccc',
            opacity: shots.length === 0 ? 0.35 : 1,
          }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 14 4 9 9 4"/>
            <path d="M20 20v-7a4 4 0 0 0-4-4H4"/>
          </svg>
          {shots.length > 0
            ? `Undo ${shots[shots.length - 1].type}${shots[shots.length - 1].isMake === true ? ' ✓' : shots[shots.length - 1].isMake === false ? ' ✗' : ''}`
            : 'Undo'}
          {shots.length > 0 && <span className="ml-1" style={{ color: '#555' }}>×</span>}
        </button>
        <button onClick={finishGame}
          className="flex-1 flex items-center justify-center gap-2 py-4 rounded-2xl font-black text-black text-base"
          style={{ background: 'linear-gradient(135deg,#ff9159,#ff6b35)' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
          Finish Game
        </button>
      </div>
      </div>

      {/* ── Make/Miss bottom sheet ─────────────────────────────────────────── */}
      {shotModal.visible && (
        <BottomSheet
          ariaLabel="Mark shot result"
          onClose={() => setShotModal(p => ({ ...p, visible: false }))}
          overlayStyle={{ background: 'rgba(0,0,0,0.6)' }}
          contentClassName="slide-up px-4 pb-10"
          contentStyle={{ background: '#1a1a1a', border: '1px solid #2a2a2a' }}
        >
            <div className="flex items-center justify-center gap-2 mb-1">
              <span className="text-xs font-black uppercase tracking-widest" style={{ color: '#555' }}>
                {currentQuarter === 'OT' ? 'OT' : `Q${currentQuarter}`}
              </span>
              <span className="px-3 py-1 rounded-full text-sm font-black"
                style={{ background: 'rgba(255,145,89,0.15)', color: '#ff9159', border: '1px solid rgba(255,145,89,0.3)' }}>
                <span className="inline-flex items-center gap-1.5"><BasketballIcon size={15} strokeWidth={2.2} /> {shotModal.type}</span>
              </span>
            </div>
            <p className="text-white font-black text-2xl text-center mb-5">Made or Missed?</p>
            <div className="flex gap-3 mb-4">
              <button
                onClick={() => { recordAction(shotModal.type, true, shotModal.x, shotModal.y); setShotModal(p => ({ ...p, visible: false })) }}
                className="flex-1 py-7 rounded-2xl font-black text-white text-xl flex flex-col items-center gap-2"
                style={{ background: 'linear-gradient(135deg,#43a047,#2e7d32)', boxShadow: '0 0 20px rgba(76,175,80,0.35)' }}>
                <span style={{ fontSize: 28 }}>✓</span>
                MADE IT
              </button>
              <button
                onClick={() => { recordAction(shotModal.type, false, shotModal.x, shotModal.y); setShotModal(p => ({ ...p, visible: false })) }}
                className="flex-1 py-7 rounded-2xl font-black text-white text-xl flex flex-col items-center gap-2"
                style={{ background: 'linear-gradient(135deg,#e53935,#b71c1c)', boxShadow: '0 0 20px rgba(229,57,53,0.35)' }}>
                <span style={{ fontSize: 28 }}>✗</span>
                MISSED
              </button>
            </div>
            <button onClick={() => setShotModal(p => ({ ...p, visible: false }))}
              className="w-full py-3 text-sm font-bold rounded-xl" style={{ color: '#555', background: '#111' }}>
              Cancel
            </button>
        </BottomSheet>
      )}

      {/* ── Share sheet ────────────────────────────────────────────────────── */}
      {shareSheet && (
        <BottomSheet
          ariaLabel="Invite a recorder"
          onClose={() => setShareSheet(false)}
          overlayStyle={{ background: 'rgba(0,0,0,0.7)' }}
          contentClassName="p-6 pb-10"
          contentStyle={{ background: '#1a1a1a', border: '1px solid #2a2a2a' }}
        >
            <p className="text-white font-black text-lg mb-1">Invite a Recorder</p>
            <p className="text-xs mb-5" style={{ color: '#666' }}>
              Send this link to a friend to record stats for you. It expires in 6 hours.
            </p>
            <div className="flex items-center gap-2 p-3 rounded-xl mb-4" style={{ background: '#111', border: '1px solid #2a2a2a' }}>
              <p className="flex-1 text-xs truncate" style={{ color: '#aaa' }}>{shareUrl}</p>
            </div>
            <button onClick={copyShareUrl}
              className="w-full py-4 rounded-2xl font-black text-black text-base"
              style={{ background: shareCopied ? '#4caf50' : 'linear-gradient(135deg,#ff9159,#ff6b35)' }}>
              {shareCopied ? '✓ Copied!' : 'Copy Link'}
            </button>
        </BottomSheet>
      )}

      {/* ── Final score modal ──────────────────────────────────────────────── */}
      {scoreModal && (
        <BottomSheet
          ariaLabel="Finish game"
          onClose={() => setScoreModal(false)}
          placement="center"
          showHandle={false}
          className="px-6"
          overlayStyle={{ background: 'rgba(0,0,0,0.85)' }}
          contentClassName="rounded-2xl p-6 max-w-sm"
          contentStyle={{ background: '#1a1a1a', border: '1px solid #333' }}
        >
            <p className="text-white font-black text-xl text-center">Game Over</p>
            <p className="text-sm text-center mt-1 mb-5" style={{ color: '#888' }}>You scored {score} pts — add match result?</p>
            <div className="flex items-center justify-center gap-4 mb-6">
              <div className="text-center">
                <p className="text-sm font-bold mb-2" style={{ color: '#999' }}>My Team</p>
                <input type="text" inputMode="numeric" pattern="[0-9]*" value={myScore} onChange={e => setMyScore(e.target.value.replace(/\D/g, ''))} placeholder="0" maxLength={3}
                  className="no-number-spinner w-20 h-16 rounded-xl text-white text-3xl font-black text-center focus:outline-none"
                  style={{ background: '#111', border: '1px solid #333' }} />
              </div>
              <span className="text-xl font-bold" style={{ color: '#444', marginTop: 24 }}>vs</span>
              <div className="text-center">
                <p className="text-sm font-bold mb-2" style={{ color: '#999' }}>Opponent</p>
                <input type="text" inputMode="numeric" pattern="[0-9]*" value={oppScore} onChange={e => setOppScore(e.target.value.replace(/\D/g, ''))} placeholder="0" maxLength={3}
                  className="no-number-spinner w-20 h-16 rounded-xl text-white text-3xl font-black text-center focus:outline-none"
                  style={{ background: '#111', border: '1px solid #333' }} />
              </div>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setScoreModal(false)} className="flex-1 py-3 rounded-xl font-bold" style={{ background: '#222', color: '#999' }}>Cancel</button>
              <button onClick={saveFinal} className="flex-1 py-3 rounded-xl font-black text-black" style={{ background: '#ff9159' }}>Save Game</button>
            </div>
            {finalError && <p className="text-sm font-semibold text-center mt-4" style={{ color: '#ff7351' }}>{finalError}</p>}
        </BottomSheet>
      )}
    </div>
  )
}

export default function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#121212' }}>
        <div className="w-8 h-8 border-4 rounded-full animate-spin" style={{ borderColor: '#ff9159', borderTopColor: 'transparent' }} />
      </div>
    }>
      <GamePageInner id={id} />
    </Suspense>
  )
}
