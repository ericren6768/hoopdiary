'use client'

import { useEffect, useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { getGames, getSeasonMeta } from '@/lib/games'
import { GameRecord, getGameSummary } from '@/types/game'

interface OpponentSummary {
  name: string
  games: GameRecord[]
  wins: number
  losses: number
  avgPts: number
  winRate: number
  scored: number
  lastPlayed: number
}

type SortKey = 'games' | 'winrate' | 'name' | 'recent'

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'games',   label: 'Most Games' },
  { key: 'winrate', label: 'Win Rate'   },
  { key: 'name',    label: 'Name A→Z'  },
  { key: 'recent',  label: 'Recent'    },
]

export default function OpponentsPage() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const [opponents, setOpponents] = useState<OpponentSummary[]>([])
  const [fetching,  setFetching]  = useState(true)
  const [sortBy,    setSortBy]    = useState<SortKey>('games')

  useEffect(() => { if (!loading && !user) router.replace('/login') }, [user, loading, router])

  useEffect(() => {
    if (!user) return
    getGames(user.uid).then(all => {
      const seasonMeta = getSeasonMeta()
      const played = all.filter(g => !g.scheduled && !seasonMeta[g.season ?? '']?.hideOpponents)
      const map = new Map<string, GameRecord[]>()
      for (const g of played) {
        const key = g.name?.trim() || 'Unknown'
        if (!map.has(key)) map.set(key, [])
        map.get(key)!.push(g)
      }
      const list: OpponentSummary[] = Array.from(map.entries()).map(([name, games]) => {
        const scored   = games.filter(g => g.myTeamScore !== undefined && g.opponentScore !== undefined)
        const wins     = scored.filter(g => Number(g.myTeamScore) > Number(g.opponentScore)).length
        const losses   = scored.filter(g => Number(g.myTeamScore) < Number(g.opponentScore)).length
        const totalPts = games.reduce((s, g) => s + getGameSummary(g).points, 0)
        const avgPts   = games.length > 0 ? Math.round((totalPts / games.length) * 10) / 10 : 0
        const winRate  = scored.length > 0 ? Math.round((wins / scored.length) * 100) : 0
        const lastPlayed = Math.max(...games.map(g => g.date))
        return { name, games, wins, losses, avgPts, winRate, scored: scored.length, lastPlayed }
      })
      setOpponents(list)
      setFetching(false)
    })
  }, [user])

  const sorted = useMemo(() => {
    const list = [...opponents]
    switch (sortBy) {
      case 'games':   return list.sort((a, b) => b.games.length - a.games.length || a.name.localeCompare(b.name))
      case 'winrate': return list.sort((a, b) => {
        if (a.scored === 0 && b.scored === 0) return a.name.localeCompare(b.name)
        if (a.scored === 0) return 1
        if (b.scored === 0) return -1
        return b.winRate - a.winRate || b.games.length - a.games.length
      })
      case 'name':    return list.sort((a, b) => a.name.localeCompare(b.name))
      case 'recent':  return list.sort((a, b) => b.lastPlayed - a.lastPlayed)
    }
  }, [opponents, sortBy])

  const totalWins      = opponents.reduce((s, o) => s + o.wins, 0)
  const totalLosses    = opponents.reduce((s, o) => s + o.losses, 0)
  const totalScored    = opponents.reduce((s, o) => s + o.scored, 0)
  const overallWinRate = totalScored > 0 ? Math.round((totalWins / totalScored) * 100) : null

  if (loading || fetching) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: '#0d0d0d' }}>
      <div className="w-8 h-8 border-4 rounded-full animate-spin" style={{ borderColor: '#ff9159', borderTopColor: 'transparent' }} />
    </div>
  )

  return (
    <div style={{ background: '#0d0d0d', minHeight: '100vh' }}>
      <div className="max-w-lg mx-auto">

        {/* ══ HERO ══════════════════════════════════════════════════════════ */}
        <div className="relative overflow-hidden" style={{ background: 'linear-gradient(150deg, #1c1a18 0%, #141414 55%, #0d0d0d 100%)' }}>
          <div style={{ position: 'absolute', top: -80, right: -60, width: 300, height: 300, background: 'radial-gradient(circle, rgba(244,241,236,0.08) 0%, transparent 65%)', pointerEvents: 'none' }} />
          <div style={{ position: 'absolute', bottom: -30, left: -30, width: 180, height: 180, background: 'radial-gradient(circle, rgba(244,241,236,0.03) 0%, transparent 70%)', pointerEvents: 'none' }} />

          <div className="relative px-5 pt-14 pb-6">
            <button onClick={() => router.back()} aria-label="Back" className="hd-tap absolute left-5 top-14" style={{ color: '#fff' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>

            <p className="font-black tracking-widest text-center mb-4" style={{ fontSize: 12, color: 'var(--hd-muted)' }}>OPPONENTS</p>

            <div className="flex items-baseline justify-center gap-2 mb-5">
              <span className="font-black leading-none" style={{ fontSize: 88, color: '#fff', letterSpacing: -4 }}>{opponents.length}</span>
              <div className="pb-1">
                <p className="font-black tracking-widest" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>TEAMS</p>
                <p className="font-black tracking-widest" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>FACED</p>
              </div>
            </div>

            {overallWinRate !== null && (
              <div className="flex gap-2 justify-center">
                <div className="px-4 py-2 rounded-xl text-center" style={{ background: 'rgba(76,175,80,0.1)', border: '1px solid rgba(76,175,80,0.22)' }}>
                  <p className="font-black leading-none" style={{ fontSize: 22, color: '#4caf50' }}>{totalWins}</p>
                  <p className="font-black tracking-widest" style={{ fontSize: 12, color: '#4caf50' }}>WINS</p>
                </div>
                <div className="px-4 py-2 rounded-xl text-center" style={{ background: 'rgba(248,113,113,0.1)', border: '1px solid rgba(248,113,113,0.22)' }}>
                  <p className="font-black leading-none" style={{ fontSize: 22, color: '#f87171' }}>{totalLosses}</p>
                  <p className="font-black tracking-widest" style={{ fontSize: 12, color: '#f87171' }}>LOSSES</p>
                </div>
                <div className="px-4 py-2 rounded-xl text-center" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <p className="font-black leading-none" style={{ fontSize: 22, color: '#fff' }}>{overallWinRate}%</p>
                  <p className="font-black tracking-widest" style={{ fontSize: 12, color: 'var(--hd-muted)' }}>WIN RATE</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ══ CONTENT ════════════════════════════════════════════════════════ */}
        <div className="px-4 pt-4 pb-8">

          {opponents.length === 0 ? (
            <div className="flex flex-col items-center py-24 gap-3 text-center">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#2a2a2a" strokeWidth="1.5" strokeLinecap="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
              </svg>
              <p className="font-black text-white" style={{ fontSize: 15 }}>No opponents yet</p>
              <p style={{ fontSize: 13, color: 'var(--hd-muted)' }}>Play games and they&apos;ll appear here</p>
            </div>
          ) : (
            <>
              {/* Sort pills */}
              <div className="flex gap-2 mb-3 overflow-x-auto no-scrollbar pb-1">
                {SORT_OPTIONS.map(opt => {
                  const active = sortBy === opt.key
                  return (
                    <button key={opt.key} onClick={() => setSortBy(opt.key)}
                      aria-pressed={active}
                      className="flex-shrink-0 px-4 h-11 rounded-full font-black transition-all"
                      style={{
                        fontSize: 12,
                        background: active ? '#ff9159' : '#141414',
                        color:      active ? '#000'    : 'var(--hd-muted)',
                        border:     `1px solid ${active ? '#ff9159' : '#222'}`,
                      }}>
                      {opt.label}
                    </button>
                  )
                })}
              </div>

              {/* List */}
              <div style={{ borderRadius: 18, background: '#141414', border: '1px solid rgba(255,255,255,0.06)', overflow: 'hidden' }}>
                {sorted.map((opp, i) => {
                  const hasRecord = opp.scored > 0
                  const isWinning = opp.wins > opp.losses
                  const isLosing  = opp.losses > opp.wins
                  const barColor  = isWinning ? '#4caf50' : isLosing ? '#f87171' : 'var(--hd-muted)'

                  return (
                    <button key={opp.name}
                      onClick={() => router.push(`/dashboard/games/opponents/${encodeURIComponent(opp.name)}`)}
                      className="w-full flex items-center text-left transition-opacity hover:opacity-70"
                      style={{ borderTop: i > 0 ? '1px solid rgba(255,255,255,0.04)' : 'none', padding: '14px 14px 14px 0' }}>
                      {/* Left color bar */}
                      <div className="w-1 self-stretch flex-shrink-0 mr-4 rounded-r-full"
                        style={{ background: hasRecord ? barColor : '#2a2a2a', minHeight: 44 }} />

                      <div className="flex-1 min-w-0">
                        <p className="font-black text-white truncate" style={{ fontSize: 15 }}>{opp.name}</p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <p style={{ fontSize: 12, color: 'var(--hd-muted)' }}>{opp.games.length} game{opp.games.length !== 1 ? 's' : ''}</p>
                          {opp.avgPts > 0 && (
                            <>
                              <span style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>·</span>
                              <p style={{ fontSize: 12, color: 'var(--hd-muted)' }}>avg {opp.avgPts} pts</p>
                            </>
                          )}
                        </div>
                        {hasRecord && (
                          <div className="mt-2 flex items-center gap-2">
                            <div style={{ width: 80, height: 3, borderRadius: 2, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
                              <div style={{ width: `${opp.winRate}%`, height: '100%', background: barColor, borderRadius: 2 }} />
                            </div>
                            <span className="font-black" style={{ fontSize: 12, color: barColor }}>{opp.winRate}%</span>
                          </div>
                        )}
                      </div>

                      {hasRecord && (
                        <div className="flex-shrink-0 flex items-center gap-1 mr-3">
                          <span className="font-black px-2 py-0.5 rounded-md" style={{ fontSize: 12, background: 'rgba(76,175,80,0.12)', color: '#4caf50' }}>{opp.wins}W</span>
                          <span className="font-black px-2 py-0.5 rounded-md" style={{ fontSize: 12, background: 'rgba(248,113,113,0.12)', color: '#f87171' }}>{opp.losses}L</span>
                        </div>
                      )}

                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--hd-subtle)" strokeWidth="2.5" strokeLinecap="round" className="flex-shrink-0 mr-1">
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
