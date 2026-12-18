'use client'

import { useEffect, useState, use } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { getGames } from '@/lib/games'
import { GameRecord, getGameSummary } from '@/types/game'
import { BasketballIcon } from '@/components/AppIcons'

function fmtDate(ts: number) {
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })
}
function pctDec(m: number, a: number) { return a > 0 ? (m / a * 100).toFixed(1) : '0.0' }

export default function OpponentDetailPage({ params }: { params: Promise<{ name: string }> }) {
  const { name } = use(params)
  const opponentName = decodeURIComponent(name)
  const { user, loading } = useAuth()
  const router = useRouter()

  const [games,     setGames]     = useState<GameRecord[]>([])
  const [fetching,  setFetching]  = useState(true)

  useEffect(() => { if (!loading && !user) router.replace('/login') }, [user, loading, router])

  useEffect(() => {
    if (!user) return
    getGames(user.uid).then(all => {
      const opp = all
        .filter(g => (g.name?.trim() || 'Unknown') === opponentName && !g.scheduled)
        .sort((a, b) => b.date - a.date)
      setGames(opp)
      setFetching(false)
    })
  }, [user, opponentName])

  // ── Derived stats ────────────────────────────────────────────────────────────
  const scored   = games.filter(g => g.myTeamScore !== undefined && g.opponentScore !== undefined)
  const wins     = scored.filter(g => Number(g.myTeamScore) > Number(g.opponentScore)).length
  const losses   = scored.filter(g => Number(g.myTeamScore) < Number(g.opponentScore)).length
  const winRate  = scored.length > 0 ? Math.round((wins / scored.length) * 100) : 0
  const totalPts = games.reduce((s, g) => s + getGameSummary(g).points, 0)
  const avgPts   = games.length > 0 ? Math.round((totalPts / games.length) * 10) / 10 : 0
  const recordColor = wins > losses ? '#4caf50' : losses > wins ? '#f87171' : '#888'

  const shooting = games.reduce((acc, g) => {
    const summary = getGameSummary(g)
    acc.fgM += summary.fgMade
    acc.fgA += summary.fgAttempt
    acc.threeM += summary.threeMade
    acc.threeA += summary.threeAttempt
    acc.twoM += summary.twoMade
    acc.twoA += summary.twoAttempt
    acc.ftM += summary.ftMade
    acc.ftA += summary.ftAttempt
    return acc
  }, { fgM: 0, fgA: 0, threeM: 0, threeA: 0, twoM: 0, twoA: 0, ftM: 0, ftA: 0 })
  const fgM = shooting.fgM
  const fgA = shooting.fgA

  // Collect opponent notes from all post-game summaries
  const opponentNoteEntries = games
    .filter(g => g.opponentNotes?.trim())
    .map(g => ({ date: g.date, note: g.opponentNotes!.trim() }))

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
          <div style={{ position: 'absolute', top: -80, right: -60, width: 300, height: 300, background: 'radial-gradient(circle, rgba(244,241,236,0.07) 0%, transparent 65%)', pointerEvents: 'none' }} />
          <div style={{ position: 'absolute', bottom: -20, left: -40, width: 200, height: 200, background: 'radial-gradient(circle, rgba(244,241,236,0.03) 0%, transparent 70%)', pointerEvents: 'none' }} />

          <div className="relative px-5 pt-14 pb-6">
            <button onClick={() => router.back()} aria-label="Back" className="hd-tap absolute left-5 top-14" style={{ color: '#fff' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>

            <p className="font-black tracking-widest text-center mb-2" style={{ fontSize: 12, color: 'var(--hd-muted)' }}>VS</p>
            <h1 className="font-black text-white text-center mb-5" style={{ fontSize: 26, letterSpacing: -0.5 }}>{opponentName}</h1>

            {scored.length > 0 ? (
              <div className="flex items-baseline justify-center gap-2 mb-4">
                <span className="font-black leading-none" style={{ fontSize: 80, color: recordColor, letterSpacing: -3 }}>{winRate}</span>
                <div className="pb-1">
                  <span className="font-black" style={{ fontSize: 26, color: recordColor }}>%</span>
                  <p className="font-black tracking-widest" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>WIN RATE</p>
                </div>
              </div>
            ) : (
              <div className="flex items-baseline justify-center gap-2 mb-4">
                <span className="font-black leading-none" style={{ fontSize: 80, color: '#fff', letterSpacing: -3 }}>{games.length}</span>
                <div className="pb-1">
                  <p className="font-black tracking-widest" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>GAMES</p>
                </div>
              </div>
            )}

            {scored.length > 0 && (
              <div className="flex gap-2 justify-center">
                <div className="px-4 py-2 rounded-xl text-center" style={{ background: 'rgba(76,175,80,0.1)', border: '1px solid rgba(76,175,80,0.22)' }}>
                  <p className="font-black leading-none" style={{ fontSize: 22, color: '#4caf50' }}>{wins}</p>
                  <p className="font-black tracking-widest" style={{ fontSize: 12, color: '#4caf50' }}>WINS</p>
                </div>
                <div className="px-4 py-2 rounded-xl text-center" style={{ background: 'rgba(248,113,113,0.1)', border: '1px solid rgba(248,113,113,0.22)' }}>
                  <p className="font-black leading-none" style={{ fontSize: 22, color: '#f87171' }}>{losses}</p>
                  <p className="font-black tracking-widest" style={{ fontSize: 12, color: '#f87171' }}>LOSSES</p>
                </div>
                <div className="px-4 py-2 rounded-xl text-center" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <p className="font-black leading-none" style={{ fontSize: 22, color: '#fff' }}>{avgPts}</p>
                  <p className="font-black tracking-widest" style={{ fontSize: 12, color: 'var(--hd-muted)' }}>AVG PTS</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ══ CONTENT ════════════════════════════════════════════════════════ */}
        <div className="px-4 pt-4 pb-10 space-y-3">

          {/* Shooting stats */}
          {fgA > 0 && (
            <div style={{ borderRadius: 18, background: '#141414', border: '1px solid rgba(255,255,255,0.06)', overflow: 'hidden' }}>
              <div className="px-4 py-2.5" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                <p className="font-black tracking-widest" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>SHOOTING VS THIS OPPONENT</p>
              </div>
              <div className="flex">
                {[
                  { l: 'FG%',  v: pctDec(fgM, fgA),                                c: '#ff9159' },
                  { l: '3PT%', v: pctDec(shooting.threeM, shooting.threeA) },
                  { l: '2PT%', v: pctDec(shooting.twoM, shooting.twoA) },
                  { l: 'FT%',  v: pctDec(shooting.ftM,  shooting.ftA),  c: '#a78bfa' },
                ].map((s, i) => (
                  <div key={s.l} className="flex-1 py-3 text-center"
                    style={{ borderLeft: i > 0 ? '1px solid rgba(255,255,255,0.05)' : 'none' }}>
                    <p className="font-black text-white" style={{ fontSize: 18 }}>{s.v}</p>
                    <p className="font-black tracking-widest mt-0.5" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>{s.l}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Post-game notes about this opponent */}
          {opponentNoteEntries.length > 0 && (
            <div style={{ borderRadius: 18, background: '#141414', border: '1px solid rgba(255,255,255,0.06)', overflow: 'hidden' }}>
              <div className="px-4 py-2.5" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                <p className="font-black tracking-widest" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>POST-GAME NOTES ON OPPONENT</p>
              </div>
              <div className="divide-y" style={{ '--tw-divide-opacity': 1 } as React.CSSProperties}>
                {opponentNoteEntries.map((e, i) => (
                  <div key={i} className="px-4 py-3" style={{ borderTop: i > 0 ? '1px solid rgba(255,255,255,0.04)' : 'none' }}>
                    <p className="font-black tracking-widest mb-1" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>{fmtDate(e.date)}</p>
                    <p style={{ fontSize: 13, color: '#888', lineHeight: 1.5 }}>{e.note}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Game History */}
          <div>
            <div className="flex items-center justify-between py-2">
              <p className="font-black tracking-widest" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>GAME HISTORY</p>
              <p style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>{games.length} total</p>
            </div>
            {games.length === 0 ? (
              <div className="flex flex-col items-center py-16 gap-2">
                <span style={{ color: '#ff9159' }}><BasketballIcon size={34} strokeWidth={2} /></span>
                <p style={{ fontSize: 14, color: 'var(--hd-subtle)' }}>No games recorded yet.</p>
              </div>
            ) : (
              <div style={{ borderRadius: 18, background: '#141414', border: '1px solid rgba(255,255,255,0.06)', overflow: 'hidden' }}>
                {games.map((g, i) => {
                  const pts = getGameSummary(g).points
                  const hasScore = g.myTeamScore !== undefined && g.opponentScore !== undefined
                  const won  = hasScore && Number(g.myTeamScore) > Number(g.opponentScore)
                  const lost = hasScore && Number(g.myTeamScore) < Number(g.opponentScore)
                  const rColor = won ? '#4caf50' : lost ? '#f87171' : '#555'

                  return (
                    <button key={g.id} onClick={() => router.push(`/dashboard/game/${g.id}/summary`)}
                      className="w-full flex items-center text-left transition-opacity hover:opacity-70"
                      style={{ borderTop: i > 0 ? '1px solid rgba(255,255,255,0.04)' : 'none', padding: '13px 14px 13px 0' }}>
                      <div className="w-1 self-stretch flex-shrink-0 mr-3 rounded-r-full" style={{ background: rColor, minHeight: 36 }} />
                      <div className="flex-1 min-w-0">
                        <p className="font-black text-white" style={{ fontSize: 14 }}>
                          {hasScore
                            ? <>{won ? 'W' : lost ? 'L' : 'D'} <span style={{ color: '#888' }}>{g.myTeamScore}–{g.opponentScore}</span></>
                            : fmtDate(g.date)
                          }
                        </p>
                        <p style={{ fontSize: 12, color: 'var(--hd-subtle)', marginTop: 2 }}>
                          {hasScore ? fmtDate(g.date) : '—'}{g.season ? ` · ${g.season}` : ''}
                        </p>
                      </div>
                      {pts > 0 && (
                        <div className="flex-shrink-0 mr-2 text-right">
                          <span className="font-black" style={{ color: '#fff', fontSize: 20 }}>{pts}</span>
                          <span style={{ fontSize: 12, color: 'var(--hd-subtle)', marginLeft: 2 }}>pts</span>
                        </div>
                      )}
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--hd-subtle)" strokeWidth="2.5" strokeLinecap="round" className="flex-shrink-0 mr-1">
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
