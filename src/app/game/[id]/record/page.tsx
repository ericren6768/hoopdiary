'use client'

import { useEffect, useState, useRef, use, useCallback } from 'react'
import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'
import BottomSheet from '@/components/BottomSheet'
import GameRecorder from '@/components/GameRecorder'
import { ShotAction, ActionType, Quarter, calcStats } from '@/types/game'
import { BasketballIcon, LinkIcon } from '@/components/AppIcons'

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

function RecordPageInner({ gameId }: { gameId: string }) {
  const searchParams = useSearchParams()
  const token = searchParams?.get('token') ?? ''

  const [ownerName, setOwnerName] = useState('')
  const [gameName, setGameName] = useState('')
  const [season, setSeason] = useState('')
  const [shots, setShots] = useState<ShotAction[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [finished, setFinished] = useState(false)
  const [currentQuarter, setCurrentQuarter] = useState<Quarter>(1)
  const [scoreModal, setScoreModal] = useState(false)
  const [myScore, setMyScore] = useState('')
  const [oppScore, setOppScore] = useState('')
  const [saving, setSaving] = useState(false)
  const [finishError, setFinishError] = useState('')
  const [notice, setNotice] = useState('')
  const [gameDate, setGameDate] = useState(0)
  const [notStarted, setNotStarted] = useState(false)
  const userModified = useRef(false)
  const removedShotIds = useRef(new Set<string>())
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve())

  // Load game data
  useEffect(() => {
    if (!token) {
      Promise.resolve().then(() => setError('Invalid link — no token provided.'))
      return
    }
    fetch(`/api/game/${gameId}/record?token=${token}`)
      .then(r => r.json())
      .then(data => {
        if (data.error) { setError(data.error); return }
        setOwnerName(data.ownerName)
        setGameName(data.game.name ?? 'Game')
        setSeason(data.game.season ?? '')
        setShots(data.game.shots ?? [])
        setMyScore(data.game.myTeamScore ?? '')
        setOppScore(data.game.opponentScore ?? '')
        setGameDate(data.game.date ?? 0)
        if (data.game.scheduled) { setNotStarted(true); return }
        setLoaded(true)
      })
      .catch(() => setError('Failed to load game. Check your connection.'))
  }, [gameId, token])

  // Saves run one after another so an older one cannot land on top of a newer one.
  function postRecord(data: { shots: ShotAction[]; myTeamScore?: string; opponentScore?: string }): Promise<Response> {
    const body = JSON.stringify({ token, ...data, removedShotIds: [...removedShotIds.current] })
    const request = saveQueue.current.catch(() => {}).then(() => fetch(`/api/game/${gameId}/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal: AbortSignal.timeout(10000),
    }))
    saveQueue.current = request
    return request
  }

  // Auto-save on shots change (only after user modifies)
  useEffect(() => {
    if (!loaded || !userModified.current) return
    postRecord({ shots }).catch(() => {})
  }, [shots]) // eslint-disable-line react-hooks/exhaustive-deps

  function recordAction(type: ActionType, isMake?: boolean, x?: number, y?: number) {
    userModified.current = true

    let fx = x, fy = y
    if (x != null && y != null) {
      const nearby = shots.filter(s => s.x != null && s.y != null && Math.sqrt((s.x - x) ** 2 + (s.y - y) ** 2) < 20)
      if (nearby.length > 0) {
        const ring  = Math.floor((nearby.length - 1) / 3)
        const pos   = (nearby.length - 1) % 3
        const angle = ((pos * 120 + ring * 60) * Math.PI) / 180
        const r     = (ring + 1) * 14
        fx = Math.max(8, Math.min(492, x + Math.cos(angle) * r))
        fy = Math.max(8, Math.min(532, y + Math.sin(angle) * r))
      }
    }

    setShots(prev => [...prev, createAction(type, isMake, fx, fy, currentQuarter)])
  }

  function undoLast() {
    userModified.current = true
    removedShotIds.current.add(shots[shots.length - 1].id)
    setShots(shots.slice(0, -1))
  }

  const finish = useCallback(() => {
    if (shots.length === 0) {
      setNotice('No stats recorded yet.')
      return
    }
    setFinishError('')
    setScoreModal(true)
  }, [shots.length])

  async function saveFinal() {
    setSaving(true)
    setFinishError('')
    try {
      const res = await postRecord({
        shots,
        myTeamScore: myScore.trim() || undefined,
        opponentScore: oppScore.trim() || undefined,
      })
      if (!res.ok) throw new Error('save failed')
      setScoreModal(false)
      setFinished(true)
    } catch {
      setFinishError('Could not save this game. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const { score } = calcStats(shots)

  // ── Not started screen ──────────────────────────────────────────────────────
  if (notStarted) {
    const d = gameDate ? new Date(gameDate) : null
    const dateStr = d ? d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : ''
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center" style={{ background: '#121212' }}>
        <div className="text-5xl mb-4">⏳</div>
        <p className="text-white font-black text-xl mb-2">Game hasn&apos;t started yet</p>
        {dateStr && (
          <p className="text-base font-black mb-2" style={{ color: '#ff9159' }}>{gameName ? `VS ${gameName}` : ''} · {dateStr}</p>
        )}
        <p className="text-sm" style={{ color: 'var(--hd-subtle)' }}>
          The owner hasn&apos;t started recording. Come back when the game begins.
        </p>
      </div>
    )
  }

  // ── Error screen ────────────────────────────────────────────────────────────
  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center" style={{ background: '#121212' }}>
        <div className="mb-4" style={{ color: '#ff9159' }}><LinkIcon size={52} strokeWidth={1.9} /></div>
        <p className="text-white font-black text-xl mb-2">Link unavailable</p>
        <p className="text-sm" style={{ color: '#888' }}>{error}</p>
      </div>
    )
  }

  // ── Success screen ──────────────────────────────────────────────────────────
  if (finished) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center" style={{ background: '#121212' }}>
        <div className="mb-4" style={{ color: '#ff9159' }}><BasketballIcon size={64} strokeWidth={1.8} /></div>
        <p className="text-white font-black text-2xl mb-2">Game Saved!</p>
        <p className="text-sm mb-1" style={{ color: '#888' }}>
          Recorded {shots.length} actions · {score} pts
        </p>
        <p className="text-xs" style={{ color: 'var(--hd-subtle)' }}>
          Saved to {ownerName}&apos;s account
        </p>
      </div>
    )
  }

  // ── Loading ─────────────────────────────────────────────────────────────────
  if (!loaded) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#121212' }}>
        <div className="w-8 h-8 border-4 rounded-full animate-spin" style={{ borderColor: '#ff9159', borderTopColor: 'transparent' }} />
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ background: '#121212' }}>
      <div className="w-full max-w-lg mx-auto flex flex-col flex-1">

      {/* ── Recorder header ─────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 px-3 pb-2" style={{ paddingTop: 'max(12px, env(safe-area-inset-top, 0px))' }}>
        <div className="flex-1 min-w-0">
          <p className="font-black text-lg leading-tight text-white truncate">Recording for {ownerName}</p>
          <p className="text-xs truncate" style={{ color: 'var(--hd-muted)' }}>vs {gameName}{season ? ` · ${season}` : ''}</p>
        </div>
        <button onClick={finish} disabled={saving} className="h-11 px-4 rounded-xl text-sm font-black flex-shrink-0"
          style={{ color: 'var(--hd-accent)', background: 'rgba(255,145,89,0.1)', border: '1px solid rgba(255,145,89,0.35)' }}>
          {saving ? 'Saving…' : 'Finish'}
        </button>
      </div>
      {notice && (
        <button
          type="button"
          onClick={() => setNotice('')}
          className="mx-3 mb-2 px-3 py-2 rounded-xl text-left text-xs font-semibold"
          style={{ color: '#ff9159', background: 'rgba(255,145,89,0.1)', border: '1px solid rgba(255,145,89,0.24)' }}
        >
          {notice}
        </button>
      )}

      <GameRecorder
        shots={shots}
        currentQuarter={currentQuarter}
        onQuarterChange={setCurrentQuarter}
        onRecord={recordAction}
        onUndo={undoLast}
      />

      </div>{/* end max-w-lg */}

      {/* ── Final score modal ────────────────────────────────────────────────── */}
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
            <p className="text-sm text-center mt-1 mb-5" style={{ color: '#888' }}>
              {ownerName} scored {score} pts — add match result?
            </p>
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
              <button onClick={() => setScoreModal(false)} disabled={saving} className="flex-1 py-3 rounded-xl font-bold" style={{ background: '#222', color: '#999', opacity: saving ? 0.6 : 1 }}>Cancel</button>
              <button onClick={saveFinal} disabled={saving} className="flex-1 py-3 rounded-xl font-black text-black" style={{ background: '#ff9159', opacity: saving ? 0.7 : 1 }}>{saving ? 'Saving…' : 'Save Game'}</button>
            </div>
            {finishError && <p className="text-sm font-semibold text-center mt-4" style={{ color: '#f87171' }}>{finishError}</p>}
        </BottomSheet>
      )}
    </div>
  )
}

export default function RecordPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#121212' }}>
        <div className="w-8 h-8 border-4 rounded-full animate-spin" style={{ borderColor: '#ff9159', borderTopColor: 'transparent' }} />
      </div>
    }>
      <RecordPageInner gameId={id} />
    </Suspense>
  )
}
