'use client'

import { useEffect, useState, useRef, use, useCallback } from 'react'
import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'
import BottomSheet from '@/components/BottomSheet'
import ShotChart from '@/components/ShotChart'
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
  const [scoreFlash, setScoreFlash] = useState(false)
  const [shotModal, setShotModal] = useState<ShotModal>({ visible: false, x: 0, y: 0, type: '2PT' })
  const [scoreModal, setScoreModal] = useState(false)
  const [myScore, setMyScore] = useState('')
  const [oppScore, setOppScore] = useState('')
  const [saving, setSaving] = useState(false)
  const [finishError, setFinishError] = useState('')
  const [notice, setNotice] = useState('')
  const [gameDate, setGameDate] = useState(0)
  const [notStarted, setNotStarted] = useState(false)
  const userModified = useRef(false)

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

  // Auto-save on shots change (only after user modifies)
  useEffect(() => {
    if (!loaded || !userModified.current) return
    fetch(`/api/game/${gameId}/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, shots }),
    }).catch(() => {})
  }, [shots]) // eslint-disable-line react-hooks/exhaustive-deps

  function recordAction(type: ActionType, isMake?: boolean, x?: number, y?: number) {
    userModified.current = true
    if (isMake) { setScoreFlash(true); setTimeout(() => setScoreFlash(false), 300) }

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

  function handleCourtTap(x: number, y: number, type: '3PT' | '2PT' | 'FT') {
    setShotModal({ visible: true, x, y, type })
  }

  function undoLast() {
    userModified.current = true
    setShots(prev => prev.slice(0, -1))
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
      const res = await fetch(`/api/game/${gameId}/record`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token, shots,
          myTeamScore: myScore.trim() || undefined,
          opponentScore: oppScore.trim() || undefined,
        }),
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

  const { score, stats } = calcStats(shots)
  const QUARTERS: Quarter[] = [1, 2, 3, 4, 'OT']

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
        <p className="text-sm" style={{ color: '#666' }}>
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
        <p className="text-xs" style={{ color: '#555' }}>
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

      {/* ── Recorder banner ─────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2 px-3 pt-12 pb-2">
        <span className="text-[11px] font-black uppercase tracking-widest px-2.5 py-1 rounded"
          style={{ background: 'rgba(255,145,89,0.12)', color: '#ff9159', border: '1px solid rgba(255,145,89,0.3)', flexShrink: 0 }}>
          Recording for
        </span>
        <span className="text-sm font-black text-white truncate">{ownerName}</span>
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

      {/* ── Info card ───────────────────────────────────────────────────────── */}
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
                className="relative flex-1 py-3 rounded-xl text-sm font-black"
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

      {/* ── Stats bar ───────────────────────────────────────────────────────── */}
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
            <span className="ring-pulse absolute inset-0 pointer-events-none"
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

      {/* ── Shot Chart ──────────────────────────────────────────────────────── */}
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

      {/* ── Footer ──────────────────────────────────────────────────────────── */}
      <div className="fixed bottom-0 inset-x-0" style={{ background: '#121212' }}>
      <div className="flex gap-2 px-3 pt-2 pb-8 max-w-lg mx-auto">
        <button onClick={undoLast} disabled={shots.length === 0}
          className="flex items-center gap-1.5 px-4 py-4 rounded-2xl font-bold flex-shrink-0"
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
        </button>
        <button onClick={finish} disabled={saving}
          className="flex-1 flex items-center justify-center gap-2 py-4 rounded-2xl font-black text-black text-base"
          style={{ background: 'linear-gradient(135deg,#ff9159,#ff6b35)', opacity: saving ? 0.7 : 1 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
          {saving ? 'Saving…' : 'Finish Game'}
        </button>
      </div>
      </div>

      {/* ── Make/Miss bottom sheet ───────────────────────────────────────────── */}
      {shotModal.visible && (
        <BottomSheet
          ariaLabel="Mark shot result"
          onClose={() => setShotModal(p => ({ ...p, visible: false }))}
          overlayStyle={{ background: 'rgba(0,0,0,0.6)' }}
          contentClassName="slide-up px-4 pb-10"
          contentStyle={{ background: '#1a1a1a', border: '1px solid #2a2a2a' }}
        >
            <div className="flex items-center justify-between mb-4 px-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-black"
                style={{ background: 'rgba(255,145,89,0.15)', color: '#ff9159', border: '1px solid rgba(255,145,89,0.4)' }}>
                <BasketballIcon size={15} strokeWidth={2.2} /> {shotModal.type}
              </span>
              <span className="text-xs font-black uppercase tracking-widest" style={{ color: '#555' }}>
                {currentQuarter === 'OT' ? 'OT' : `Q${currentQuarter}`}
              </span>
            </div>
            <div className="flex gap-3 mb-4">
              <button
                onClick={() => { recordAction(shotModal.type, true, shotModal.x, shotModal.y); setShotModal(p => ({ ...p, visible: false })) }}
                className="flex-1 py-7 rounded-2xl font-black text-white text-lg flex flex-col items-center gap-1"
                style={{ background: 'linear-gradient(135deg,#43a047,#2e7d32)', boxShadow: '0 0 20px rgba(76,175,80,0.35)' }}>
                <span style={{ fontSize: 28 }}>✓</span> MADE IT
              </button>
              <button
                onClick={() => { recordAction(shotModal.type, false, shotModal.x, shotModal.y); setShotModal(p => ({ ...p, visible: false })) }}
                className="flex-1 py-7 rounded-2xl font-black text-white text-lg flex flex-col items-center gap-1"
                style={{ background: 'linear-gradient(135deg,#e53935,#b71c1c)', boxShadow: '0 0 20px rgba(229,57,53,0.35)' }}>
                <span style={{ fontSize: 28 }}>✗</span> MISSED
              </button>
            </div>
        </BottomSheet>
      )}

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
              <span className="text-xl font-bold" style={{ color: '#444', marginTop: 24 }}>vs</span>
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
            {finishError && <p className="text-sm font-semibold text-center mt-4" style={{ color: '#ff7351' }}>{finishError}</p>}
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
