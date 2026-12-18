'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import {
  getGames, getActiveSeason,
  getSeasonsList, saveSeasonsList,
  loadSeasonData, getSeasonMeta, SeasonMeta,
} from '@/lib/games'
import { GameRecord, getGameSummary } from '@/types/game'

const ACCENT = '#ff9159'

function fmtDateRange(start?: string, end?: string): string | null {
  const fmt = (s: string) => new Date(s + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
  if (start && end) return `${fmt(start)} – ${fmt(end)}`
  if (start) return `From ${fmt(start)}`
  if (end) return `Until ${fmt(end)}`
  return null
}

export default function SeasonsPage() {
  const { user, loading } = useAuth()
  const router = useRouter()

  const [seasons,  setSeasons]  = useState<string[]>([])
  const [active,   setActive]   = useState('')
  const [games,    setGames]    = useState<GameRecord[]>([])
  const [meta,     setMeta]     = useState<Record<string, SeasonMeta>>({})
  const [fetching, setFetching] = useState(true)

  useEffect(() => { if (!loading && !user) router.replace('/login') }, [user, loading, router])

  useEffect(() => {
    if (!user) return
    Promise.all([loadSeasonData(user.uid), getGames(user.uid)]).then(([, all]) => {
      setGames(all)
      const fromGames = [...new Set(all.map(g => g.season ?? '').filter(Boolean))]
      const explicit  = getSeasonsList()
      const merged    = [...new Set([...explicit, ...fromGames])]
      if (merged.length > explicit.length) saveSeasonsList(merged)
      const act = getActiveSeason()
      setActive(act)
      setSeasons(merged.length ? merged : act ? [act] : [])
      setMeta(getSeasonMeta())
      setFetching(false)
    })
  }, [user])

  function gameCount(s: string) { return games.filter(g => (g.season ?? '') === s && !g.scheduled).length }
  function seasonStats(s: string) {
    const played = games.filter(g => (g.season ?? '') === s && !g.scheduled)
    const scored = played.filter(g => g.myTeamScore && g.opponentScore)
    const w = scored.filter(g => Number(g.myTeamScore) > Number(g.opponentScore)).length
    const l = scored.filter(g => Number(g.myTeamScore) < Number(g.opponentScore)).length
    const pts = played.reduce((sum, g) => sum + getGameSummary(g).points, 0)
    return { w, l, pts, hasScored: scored.length > 0 }
  }
  function getMeta(s: string): SeasonMeta { return meta[s] ?? { name: s, icon: 'trophy' } }

  const sortedSeasons = [...seasons].sort((a, b) => {
    const da = getMeta(a).startDate
    const db = getMeta(b).startDate
    if (da && db) return db.localeCompare(da)
    if (da) return -1
    if (db) return 1
    return 0
  })

  if (loading || fetching) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: '#0d0d0d' }}>
      <div className="w-8 h-8 border-4 rounded-full animate-spin" style={{ borderColor: ACCENT, borderTopColor: 'transparent' }} />
    </div>
  )

  return (
    <div className="max-w-lg mx-auto" style={{ minHeight: '100vh', background: '#0d0d0d' }}>

      {/* Header */}
      <div className="relative flex items-center justify-center px-4 pt-14 pb-4">
        <button onClick={() => router.back()} aria-label="Back" className="hd-tap absolute left-4" style={{ color: '#fff' }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="15 18 9 12 15 6" /></svg>
        </button>
        <h1 className="text-xl font-black text-white">Seasons</h1>
        <button onClick={() => router.push('/dashboard/games/seasons/edit')} aria-label="New season" className="hd-tap absolute right-4" style={{ color: '#fff' }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
        </button>
      </div>
      <div style={{ height: 1, background: '#1a1a1a' }} />

      {/* Season list */}
      <div className="px-4 pt-4 pb-8 space-y-2.5">
        {seasons.length === 0 && (
          <div className="flex flex-col items-center py-20 gap-3">
            <TrophyIcon color="#333" size={48} />
            <p className="text-sm" style={{ color: 'var(--hd-subtle)' }}>No seasons yet. Tap + to create one.</p>
          </div>
        )}
        {sortedSeasons.map(s => {
          const isActive  = s === active
          const m         = getMeta(s)
          const count     = gameCount(s)
          const dateRange = fmtDateRange(m.startDate, m.endDate)
          const { w, l, pts, hasScored } = seasonStats(s)
          return (
            <div key={s} className="flex items-center gap-2 pr-2 rounded-2xl"
              style={{ background: isActive ? 'rgba(255,145,89,0.06)' : '#141414', border: `1.5px solid ${isActive ? 'rgba(255,145,89,0.3)' : '#1e1e1e'}` }}>
              <button className="flex items-center gap-3 flex-1 min-w-0 px-4 py-3.5 text-left"
                onClick={() => router.push(`/dashboard/games/history?season=${encodeURIComponent(s)}`)}>
                <div style={{ width: 44, height: 44, borderRadius: 12, overflow: 'hidden', flexShrink: 0, background: 'rgba(255,145,89,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {m.logoUrl
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={m.logoUrl} alt="logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    : <SeasonIconSVG icon={m.icon ?? 'trophy'} color={ACCENT} size={20} />
                  }
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-black text-white" style={{ fontSize: 15 }}>{s}</p>
                    {isActive && <span className="text-xs font-black px-2 py-0.5 rounded-md tracking-wider" style={{ background: 'rgba(255,145,89,0.15)', color: ACCENT }}>ACTIVE</span>}
                  </div>
                  {(m.teamName || m.jerseyNumber) && (
                    <p className="truncate mt-0.5" style={{ fontSize: 12, color: '#888' }}>
                      {m.jerseyNumber ? `#${m.jerseyNumber}` : ''}{m.jerseyNumber && m.teamName ? ' · ' : ''}{m.teamName}
                    </p>
                  )}
                  <div className="mt-1 space-y-1">
                    {(dateRange || hasScored) && (
                      <p className="flex items-center gap-2 flex-wrap" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>
                        {dateRange && <span>{dateRange}</span>}
                        {dateRange && hasScored && <span style={{ color: 'var(--hd-subtle)' }}>·</span>}
                        {hasScored && (
                          <span className="inline-flex items-center gap-1.5">
                            <span className="font-black" style={{ color: '#4caf50' }}>{w}W</span>
                            <span className="font-black" style={{ color: '#f87171' }}>{l}L</span>
                          </span>
                        )}
                      </p>
                    )}
                    <p className="flex items-center gap-2 flex-wrap" style={{ fontSize: 12, color: '#888' }}>
                      <span>{count} game{count !== 1 ? 's' : ''}</span>
                      <span style={{ color: 'var(--hd-subtle)' }}>·</span>
                      <span>{pts} pts</span>
                    </p>
                  </div>
                </div>
              </button>
              <div className="flex items-center gap-0.5 flex-shrink-0">
                <button
                  onClick={() => router.push(`/dashboard/games/seasons/edit?key=${encodeURIComponent(s)}`)}
                  aria-label={`Edit ${s}`}
                  className="w-11 h-11 flex items-center justify-center" style={{ color: 'var(--hd-muted)' }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Season icon renderer ───────────────────────────────────────────────────────
function SeasonIconSVG({ icon, color, size = 20 }: { icon: string; color: string; size?: number }) {
  const v = { width: size, height: size, viewBox: '0 0 24 24' }
  const p = { fill: 'none' as const, stroke: color, strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  switch (icon) {
    case 'basketball':     return <svg {...v}><circle cx="12" cy="12" r="10" {...p}/><path d="M4.93 4.93c1.9 1.9 3.07 4.5 3.07 7.07s-1.17 5.17-3.07 7.07" {...p}/><path d="M19.07 4.93c-1.9 1.9-3.07 4.5-3.07 7.07s1.17 5.17 3.07 7.07" {...p}/><line x1="2" y1="12" x2="22" y2="12" {...p}/></svg>
    case 'trophy':         return <TrophyIcon color={color} size={size} />
    case 'award':          return <svg {...v}><circle cx="12" cy="8" r="6" {...p}/><path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11" {...p}/></svg>
    case 'star':           return <svg {...v}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" fill={color} stroke="none"/></svg>
    case 'basketball-x':  return <svg {...v}><circle cx="12" cy="12" r="10" {...p}/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07" {...p}/><line x1="2" y1="12" x2="22" y2="12" {...p}/></svg>
    case 'medal':          return <svg {...v}><circle cx="12" cy="15" r="5" {...p}/><path d="M8.21 13.89L7 23l5-3 5 3-1.21-9.11" {...p}/><path d="M15 7l-3-5-3 5" {...p}/></svg>
    case 'flag':           return <svg {...v}><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" {...p}/><line x1="4" y1="22" x2="4" y2="15" {...p}/></svg>
    case 'diamond':        return <svg {...v}><path d="M6 3h12l4 6-10 13L2 9z" {...p}/><path d="M2 9h20" {...p}/></svg>
    case 'shield-check':   return <svg {...v}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" {...p}/><polyline points="9 12 11 14 15 10" {...p}/></svg>
    case 'flame':          return <svg {...v}><path d="M8.5 14.5A2.5 2.5 0 0011 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 01-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 002.5 2.5z" {...p}/></svg>
    case 'zap':            return <svg {...v}><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" fill={color} stroke="none"/></svg>
    case 'hoop':           return <svg {...v}><ellipse cx="12" cy="10" rx="7" ry="2.5" {...p}/><path d="M5 10Q7 18 12 19Q17 18 19 10" {...p}/></svg>
    case 'whistle':        return <svg {...v}><circle cx="9" cy="14" r="4" {...p}/><path d="M13 14h7M18 11l2-4" {...p}/></svg>
    case 'jersey':         return <svg {...v}><path d="M4 4l3-2h10l3 2-2 4H15v13H9V8H6L4 4z" {...p}/><path d="M9 2c0 2 6 2 6 0" {...p}/></svg>
    default:               return <TrophyIcon color={color} size={size} />
  }
}

function TrophyIcon({ color, size = 22 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 21h8M12 17v4" />
      <path d="M7 4h10l-1 7a5 5 0 0 1-8 0L7 4z" />
      <path d="M5 5H3a2 2 0 0 0 0 4h2" />
      <path d="M19 5h2a2 2 0 0 1 0 4h-2" />
    </svg>
  )
}
