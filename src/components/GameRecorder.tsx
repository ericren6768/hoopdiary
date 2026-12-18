'use client'

import { useState } from 'react'
import BottomSheet from '@/components/BottomSheet'
import ShotChart from '@/components/ShotChart'
import { BasketballIcon } from '@/components/AppIcons'
import { ActionType, Quarter, ShotAction, calcStats } from '@/types/game'

type CourtShot = { x: number; y: number; type: '3PT' | '2PT' | 'FT' }

interface GameRecorderProps {
  shots: ShotAction[]
  currentQuarter: Quarter
  onQuarterChange: (quarter: Quarter) => void
  onRecord: (type: ActionType, isMake?: boolean, x?: number, y?: number) => void
  onUndo: () => void
}

const QUARTERS: Quarter[] = [1, 2, 3, 4, 'OT']
const quarterLabel = (q: Quarter) => q === 'OT' ? 'OT' : `Q${q}`

const ACTIONS = [
  { type: 'ORB', name: 'offensive rebound', bg: 'rgba(183,28,28,0.85)' },
  { type: 'AST', name: 'assist',            bg: 'rgba(200,70,0,0.85)' },
  { type: 'TO',  name: 'turnover',          bg: 'rgba(170,85,10,0.85)' },
  { type: 'STL', name: 'steal',             bg: 'rgba(13,71,161,0.85)' },
  { type: 'BLK', name: 'block',             bg: 'rgba(21,101,192,0.85)' },
  { type: 'DRB', name: 'defensive rebound', bg: 'rgba(25,110,190,0.85)' },
] as const

// Live recording controls, shared by the game owner and an invited recorder.
export default function GameRecorder({ shots, currentQuarter, onQuarterChange, onRecord, onUndo }: GameRecorderProps) {
  const [courtShot, setCourtShot] = useState<CourtShot | null>(null)
  const [scoreFlash, setScoreFlash] = useState(false)
  const { score, stats } = calcStats(shots)
  const lastShot = shots[shots.length - 1]

  function markShot(isMake: boolean) {
    if (!courtShot) return
    if (isMake) { setScoreFlash(true); setTimeout(() => setScoreFlash(false), 300) }
    onRecord(courtShot.type, isMake, courtShot.x, courtShot.y)
    setCourtShot(null)
  }

  return (
    <>
      {/* ── Quarters ── */}
      <div className="mx-3 mb-2 flex gap-1.5">
        {QUARTERS.map(q => {
          const hasData = shots.some(s => s.quarter === q)
          const isActive = currentQuarter === q
          return (
            <button key={String(q)} onClick={() => onQuarterChange(q)} aria-pressed={isActive}
              className="relative flex-1 h-11 rounded-xl text-sm font-black"
              style={{
                background: isActive ? 'var(--hd-accent)' : 'var(--hd-surface-raised)',
                color: isActive ? '#000' : hasData ? 'var(--hd-accent)' : 'var(--hd-muted)',
              }}>
              {quarterLabel(q)}
              {hasData && !isActive && (
                <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full" style={{ background: 'var(--hd-accent)' }} />
              )}
            </button>
          )
        })}
      </div>

      {/* ── Score line ── */}
      <div className="mx-3 mb-2 h-12 flex items-stretch rounded-xl overflow-hidden" style={{ background: 'var(--hd-surface-raised)' }}>
        <div className="relative flex items-center justify-center gap-1.5 px-4" style={{ minWidth: 92, background: 'rgba(255,145,89,0.14)' }}>
          {scoreFlash && (
            <span className="ring-pulse absolute inset-0 pointer-events-none"
              style={{ background: 'radial-gradient(circle, rgba(255,145,89,0.55) 0%, transparent 70%)' }} />
          )}
          <span key={score} className={`relative text-2xl font-black leading-none ${scoreFlash ? 'score-pop' : ''}`} style={{ color: 'var(--hd-accent)' }}>{score}</span>
          <span className="relative text-xs font-bold" style={{ color: 'var(--hd-text)' }}>PTS</span>
        </div>
        {(['3PT', '2PT', 'FT'] as const).map(t => (
          <div key={t} className="flex-1 flex flex-col items-center justify-center">
            <span className="text-base font-black text-white leading-tight">{stats[t].make}/{stats[t].attempt}</span>
            <span className="text-xs leading-tight" style={{ color: 'var(--hd-muted)' }}>{t}</span>
          </div>
        ))}
      </div>

      {/* ── Court ── */}
      <div className="px-3" style={{ paddingBottom: 'calc(140px + env(safe-area-inset-bottom, 0px))' }}>
        <ShotChart
          mode="interactive"
          shots={shots}
          onCourtTap={(x, y, type) => setCourtShot({ x, y, type })}
          width={typeof window !== 'undefined' ? Math.min(488, window.innerWidth - 24) : 380}
        />
      </div>

      {/* ── Always reachable: stats and undo ── */}
      <div className="fixed bottom-0 inset-x-0" style={{ background: '#121212' }}>
        <div className="max-w-lg mx-auto px-3 pt-2" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom, 0px))' }}>
          <div className="flex gap-1.5">
            {ACTIONS.map(a => (
              <button key={a.type} onClick={() => onRecord(a.type)} aria-label={`Add ${a.name}, ${stats[a.type]} recorded`}
                className="flex-1 h-14 flex flex-col items-center justify-center rounded-xl active:scale-95 transition-transform"
                style={{ background: a.bg }}>
                <span className="text-xs font-bold text-white leading-tight">{a.type}</span>
                <span className="text-xl font-black text-white leading-tight">{stats[a.type]}</span>
              </button>
            ))}
          </div>
          <button onClick={onUndo} disabled={!lastShot}
            className="mt-2 w-full h-11 flex items-center justify-center gap-2 rounded-xl text-sm font-bold"
            style={{ background: 'var(--hd-surface-raised)', color: lastShot ? 'var(--hd-text)' : 'var(--hd-subtle)' }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="9 14 4 9 9 4"/>
              <path d="M20 20v-7a4 4 0 0 0-4-4H4"/>
            </svg>
            {lastShot ? `Undo ${lastShot.type}${lastShot.isMake === true ? ' made' : lastShot.isMake === false ? ' missed' : ''}` : 'Undo'}
          </button>
        </div>
      </div>

      {/* ── Made / missed ── */}
      {courtShot && (
        <BottomSheet
          ariaLabel="Mark shot result"
          onClose={() => setCourtShot(null)}
          overlayStyle={{ background: 'rgba(0,0,0,0.6)' }}
          contentClassName="slide-up px-4 pb-10"
          contentStyle={{ background: '#1a1a1a', border: '1px solid #2a2a2a' }}
        >
          <div className="flex items-center justify-center gap-2 mb-4">
            <span className="text-sm font-black" style={{ color: 'var(--hd-muted)' }}>{quarterLabel(currentQuarter)}</span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-black"
              style={{ background: 'rgba(255,145,89,0.15)', color: 'var(--hd-accent)', border: '1px solid rgba(255,145,89,0.3)' }}>
              <BasketballIcon size={15} strokeWidth={2.2} /> {courtShot.type}
            </span>
          </div>
          <div className="flex gap-3 mb-3">
            <button onClick={() => markShot(true)}
              className="flex-1 py-7 rounded-2xl font-black text-white text-xl flex flex-col items-center gap-2"
              style={{ background: 'linear-gradient(135deg,#388e3c,#2e7d32)' }}>
              <span style={{ fontSize: 28 }} aria-hidden="true">✓</span>
              MADE IT
            </button>
            <button onClick={() => markShot(false)}
              className="flex-1 py-7 rounded-2xl font-black text-white text-xl flex flex-col items-center gap-2"
              style={{ background: 'linear-gradient(135deg,#d32f2f,#b71c1c)' }}>
              <span style={{ fontSize: 28 }} aria-hidden="true">✗</span>
              MISSED
            </button>
          </div>
          <button onClick={() => setCourtShot(null)} className="w-full h-11 text-sm font-bold rounded-xl" style={{ color: 'var(--hd-muted)', background: '#111' }}>
            Cancel
          </button>
        </BottomSheet>
      )}
    </>
  )
}
