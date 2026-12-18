'use client'

import { useEffect, useState, useRef, use, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { getSessionToken } from '@/lib/supabase'
import { withTimeout } from '@/lib/asyncTimeout'
import { clearActiveGame, clearGameDraft, getGameDraft, saveActiveGame, saveGameDraft } from '@/lib/activeGame'
import { getGameById, upsertGame, deleteGame, getActiveSeason, hasCloudShots, hasPendingGameSync } from '@/lib/games'
import BottomSheet from '@/components/BottomSheet'
import SyncStatusPill, { SyncStatus } from '@/components/SyncStatusPill'
import GameRecorder from '@/components/GameRecorder'
import { useToast } from '@/components/ToastProvider'
import { ShotAction, ActionType, Quarter, calcStats, mergeShots } from '@/types/game'
import { LinkIcon } from '@/components/AppIcons'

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

  const [scoreModal, setScoreModal] = useState(false)
  const [myScore, setMyScore] = useState('')
  const [oppScore, setOppScore] = useState('')
  const [shareUrl, setShareUrl] = useState('')
  const [shareSheet, setShareSheet] = useState(false)
  const [shareCopied, setShareCopied] = useState(false)
  const [shareLoading, setShareLoading] = useState(false)
  const [shareError, setShareError] = useState('')
  const [finalError, setFinalError] = useState('')
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synced')
  const userModified = useRef(false)
  const hadPendingSync = useRef(false)
  const shotsRef = useRef<ShotAction[]>([])
  const removedShotIds = useRef(new Set<string>())
  const [finishing, setFinishing] = useState(false)

  const updateSyncStatus = useCallback((uid: string) => {
    const pending = hasPendingGameSync(id, uid)
    setSyncStatus(pending ? (navigator.onLine === false ? 'offline' : 'pending') : 'synced')
    return pending
  }, [id])

  useEffect(() => { shotsRef.current = shots }, [shots])

  // Pull in stats a friend recorded through the invite link.
  const refreshFromCloud = useCallback(async (): Promise<ShotAction[]> => {
    if (user) {
      const latest = await withTimeout(getGameById(user.uid, id), 'game:refresh', 6000).catch(() => null)
      if (latest) {
        const local = shotsRef.current
        const merged = mergeShots(latest.shots, local, removedShotIds.current)
        if (merged.length > local.length) {
          shotsRef.current = merged
          setShots(merged)
          const added = merged.length - local.length
          showToast(`Added ${added} stat${added === 1 ? '' : 's'} recorded on another device.`, 'info')
        }
        setMyScore(current => current || (latest.myTeamScore ?? ''))
        setOppScore(current => current || (latest.opponentScore ?? ''))
      }
    }
    return shotsRef.current
  }, [user, id, showToast])

  useEffect(() => {
    if (!loaded || !isPlaying) return
    const onVisible = () => { if (document.visibilityState === 'visible') void refreshFromCloud() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [loaded, isPlaying, refreshFromCloud])

  // Load existing game or init from URL params
  useEffect(() => {
    if (!user) return
    const urlName   = searchParams?.get('name')
    const urlSeason = searchParams?.get('season')
    getGameById(user.uid, id).then((g) => {
      const draft = getGameDraft(user.uid, id)
      if (g || draft) {
        // The cloud copy wins; the draft only fills in what it does not have.
        const game = g && draft
          ? {
              ...draft,
              shots: mergeShots(g.shots, draft.shots),
              myTeamScore: draft.myTeamScore ?? g.myTeamScore,
              opponentScore: draft.opponentScore ?? g.opponentScore,
            }
          : draft ?? g!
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
    if (!user || !loaded || !isPlaying || !userModified.current) return
    saveActiveGame(user.uid, { id, name: gameName, season })
    setSyncStatus(navigator.onLine === false ? 'offline' : 'syncing')
    upsertGame({
      id, name: gameName, date: gameDate || parseInt(id), season, shots,
      myTeamScore: myScore.trim() || undefined,
      opponentScore: oppScore.trim() || undefined,
    }, [...removedShotIds.current]).then(() => {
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

  function undoLast() {
    userModified.current = true
    removedShotIds.current.add(shots[shots.length - 1].id)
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

  async function finishGame() {
    if (!user || finishing) return
    setFinishing(true)
    const latestShots = await refreshFromCloud()
    const cloudShots = latestShots.length === 0 ? await hasCloudShots(user.uid, id) : true
    setFinishing(false)

    if (latestShots.length > 0) {
      setScoreModal(true)
      return
    }
    if (cloudShots === false) {
      if (!window.confirm('No stats recorded. Delete this game?')) return
      clearActiveGame(user.uid)
      clearGameDraft(user.uid, id)
      await deleteGame(user.uid, id)
      router.replace('/dashboard')
      return
    }
    // Could not confirm the cloud copy is empty, so never offer to delete it.
    showToast('Could not check for stats recorded by others. Try again when online.', 'info')
  }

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
      }, [...removedShotIds.current])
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

  const { score } = calcStats(shots)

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
      <div className="flex items-center gap-2 pl-1 pr-3 pb-2" style={{ paddingTop: 'max(12px, env(safe-area-inset-top, 0px))' }}>
        <button onClick={() => router.replace('/dashboard')} aria-label="Back to Home. The game stays open."
          className="w-11 h-11 flex items-center justify-center flex-shrink-0" style={{ color: '#fff' }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
        <div className="flex-1 min-w-0">
          <input
            className="block w-full h-11 -my-2.5 bg-transparent font-black text-lg leading-tight text-white focus:outline-none truncate"
            value={gameName}
            onChange={e => setGameName(e.target.value)}
            placeholder="Opponent…"
            aria-label="Opponent"
          />
          <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--hd-muted)' }}>
            <span className="truncate">{season || 'No Season'}</span>
            <SyncStatusPill status={syncStatus} compact />
          </div>
        </div>
        <button onClick={openShareSheet} disabled={shareLoading} aria-label="Invite a friend to record"
          className="w-11 h-11 flex items-center justify-center rounded-xl flex-shrink-0"
          style={{ background: 'rgba(12,179,255,0.08)', color: '#0cb3ff', border: '1px solid rgba(12,179,255,0.2)', opacity: shareLoading ? 0.5 : 1 }}>
          {shareLoading
            ? <div className="w-4 h-4 border-2 rounded-full animate-spin" style={{ borderColor: '#0cb3ff', borderTopColor: 'transparent' }} />
            : <LinkIcon size={18} strokeWidth={2.2} />
          }
        </button>
        <button onClick={finishGame} disabled={finishing} className="h-11 px-4 rounded-xl text-sm font-black flex-shrink-0"
          style={{ color: 'var(--hd-accent)', background: 'rgba(255,145,89,0.1)', border: '1px solid rgba(255,145,89,0.35)' }}>
          {finishing ? 'Checking…' : 'Finish'}
        </button>
      </div>
      {shareError && (
        <p className="mx-3 mb-2 px-3 py-2 rounded-xl text-xs font-semibold" style={{ color: '#f87171', background: 'rgba(248,113,113,0.1)', border: '1px solid rgba(248,113,113,0.22)' }}>
          {shareError}
        </p>
      )}
      <GameRecorder
        shots={shots}
        currentQuarter={currentQuarter}
        onQuarterChange={setCurrentQuarter}
        onRecord={recordAction}
        onUndo={undoLast}
      />

      </div>{/* end max-w-lg */}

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
            <p className="text-xs mb-5" style={{ color: 'var(--hd-subtle)' }}>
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
              <span className="text-xl font-bold" style={{ color: 'var(--hd-subtle)', marginTop: 24 }}>vs</span>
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
            {finalError && <p className="text-sm font-semibold text-center mt-4" style={{ color: '#f87171' }}>{finalError}</p>}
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
