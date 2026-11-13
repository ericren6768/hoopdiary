'use client'

import { useState, useEffect } from 'react'
import ShotChart from '@/components/ShotChart'
import { GameRecord, getGameSummary, getShotZone } from '@/types/game'
import { BasketballIcon, CloseIcon } from '@/components/AppIcons'

type Tab = 'performance' | 'shotmap' | 'mvp'

interface Props {
  game: GameRecord
  photoURL?: string | null
  playerName?: string | null
  teamName?: string | null
  seasonGames: GameRecord[]
  onClose: () => void
}

export default function ShareGameCard({ game, photoURL, playerName, teamName, seasonGames, onClose }: Props) {
  const [tab,       setTab]      = useState<Tab>('performance')
  const [sharing,   setSharing]  = useState(false)
  const [shareErr,  setShareErr] = useState<string | null>(null)
  const [shareBlob, setShareBlob] = useState<Blob | null>(null)

  const summary   = getGameSummary(game)
  const fullScore = summary.points
  const fgM       = summary.fgMade
  const fgA       = summary.fgAttempt
  const fgPct     = fgA > 0 ? Math.round((fgM / fgA) * 100) : 0
  const twoPct    = summary.twoAttempt > 0 ? Math.round((summary.twoMade / summary.twoAttempt) * 100) : 0
  const threePct  = summary.threeAttempt > 0 ? Math.round((summary.threeMade / summary.threeAttempt) * 100) : 0
  const ftPct     = summary.ftAttempt > 0 ? Math.round((summary.ftMade / summary.ftAttempt) * 100) : 0
  const totalReb  = summary.rebounds

  const isWin  = game.myTeamScore && game.opponentScore && Number(game.myTeamScore) > Number(game.opponentScore)
  const isLoss = game.myTeamScore && game.opponentScore && Number(game.myTeamScore) < Number(game.opponentScore)

  const dateStr = new Date(game.date)
    .toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    .toUpperCase()

  const seasonScores = seasonGames.map(g => getGameSummary(g).points)
  const isSeasonHigh = seasonScores.length === 0 || fullScore >= Math.max(...seasonScores, 0)

  const zoneMap: Record<string, { makes: number; attempts: number }> = {}
  for (const s of game.shots) {
    if ((s.type !== '2PT' && s.type !== '3PT') || s.x == null) continue
    const z = (s.x != null && s.y != null) ? getShotZone(s.x, s.y) : 'other'
    if (!zoneMap[z]) zoneMap[z] = { makes: 0, attempts: 0 }
    zoneMap[z].attempts++
    if (s.isMake) zoneMap[z].makes++
  }
  let bestZonePct = 0
  for (const z of Object.values(zoneMap)) {
    if (z.attempts > 0) bestZonePct = Math.max(bestZonePct, Math.round((z.makes / z.attempts) * 100))
  }

  const name     = playerName?.toUpperCase() ?? 'PLAYER'
  const season   = game.season?.toUpperCase() ?? ''
  const hasScore = !!game.myTeamScore && !!game.opponentScore

  const trunc = (s: string, n: number) => s.length > n ? s.slice(0, n) + '…' : s

  useEffect(() => {
    let cancelled = false
    async function prefetch() {
      setSharing(true)
      setShareErr(null)
      setShareBlob(null)
      try {
        const { getSessionToken } = await import('@/lib/supabase')
        const idToken = await getSessionToken()
        if (!idToken) throw new Error('Not signed in')
        const tokenRes = await fetch(`/api/game/${game.id}/share`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${idToken}` },
        })
        if (!tokenRes.ok) throw new Error('Failed to create share link')
        const { token } = await tokenRes.json()
        const imgRes = await fetch(`/api/game/${game.id}/og?token=${token}&tab=${tab}&t=${Date.now()}`)
        if (!imgRes.ok) throw new Error('Failed to generate card')
        const blob = await imgRes.blob()
        if (!cancelled) setShareBlob(blob)
      } catch (err) {
        if (!cancelled && err instanceof Error && err.name !== 'AbortError') {
          setShareErr('Could not generate card.')
        }
      } finally {
        if (!cancelled) setSharing(false)
      }
    }
    prefetch()
    return () => { cancelled = true }
  }, [game.id, tab])

  function handleShare() {
    if (!shareBlob) return
    const file = new File([shareBlob], 'hoopdiary-game.png', { type: 'image/png' })
    if (navigator.canShare?.({ files: [file] })) {
      navigator.share({ files: [file], title: `${name} – HoopDiary` })
        .catch(err => { if (err.name !== 'AbortError') setShareErr('Could not share. Try again.') })
      return
    }
    const url = URL.createObjectURL(shareBlob)
    const a   = document.createElement('a')
    a.href = url; a.download = 'hoopdiary-game.png'; a.click()
    URL.revokeObjectURL(url)
  }

  const TABS: { key: Tab; label: string; color: string }[] = [
    { key: 'performance', label: 'Performance', color: '#ff9159' },
    { key: 'shotmap',     label: 'Shot Map',    color: '#06b6d4' },
    { key: 'mvp',         label: 'MVP',         color: '#ff9159' },
  ]

  // Shared identity block used in Performance + Shot Map tabs
  const identityBlock = (
    <div style={{
      padding: '20px 20px 18px',
      display: 'flex', alignItems: 'center', gap: 16,
      background: 'radial-gradient(ellipse at 5% 50%, rgba(255,145,89,0.14) 0%, transparent 60%)',
    }}>
      <PlayerAvatar photoURL={photoURL} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontSize: 20, fontWeight: 900, color: '#fff', lineHeight: 1.1, letterSpacing: -0.5 }}>{name}</p>
        {season && (
          <p style={{ fontSize: 11, fontWeight: 700, color: '#06b6d4', marginTop: 5 }}>
            {trunc(season, 18)}
          </p>
        )}
        <p style={{ fontSize: 10, fontWeight: 700, color: '#444', marginTop: 3, letterSpacing: 0.5 }}>
          {trunc((teamName ?? 'YOUR TEAM').toUpperCase(), 13)}
          <span style={{ color: '#ff9159', margin: '0 6px' }}>vs</span>
          {trunc((game.name ?? 'OPPONENT').toUpperCase(), 13)}
        </p>
        {hasScore && (
          <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{
              fontSize: 10, fontWeight: 900, letterSpacing: 0.5,
              background: isWin ? '#14532d' : isLoss ? '#7f1d1d' : '#27272a',
              color: isWin ? '#4ade80' : isLoss ? '#f87171' : '#aaa',
              padding: '3px 10px', borderRadius: 20,
              border: `1px solid ${isWin ? '#16a34a' : isLoss ? '#dc2626' : '#3f3f46'}`,
            }}>
              {isWin ? 'WIN' : isLoss ? 'LOSS' : 'DRAW'}
            </span>
            <span style={{ fontSize: 14, fontWeight: 900, color: '#fff' }}>
              {game.myTeamScore} <span style={{ color: '#ff9159' }}>–</span> {game.opponentScore}
            </span>
          </div>
        )}
      </div>
    </div>
  )

  return (
    <div className="fixed inset-0 z-50 flex flex-col" style={{ background: '#000' }}>

      {/* ── Header ── */}
      <div className="flex justify-center flex-shrink-0">
        <div className="flex items-center justify-between px-5 pt-14 pb-3 w-full max-w-sm">
          <h1 className="text-xl font-black text-white">Share Game Card</h1>
          <button onClick={onClose} style={{ color: '#fff' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
      </div>

      {/* ── Tabs ── */}
      <div className="flex justify-center flex-shrink-0" style={{ borderBottom: '1px solid #1a1a1a' }}>
        <div className="flex w-full max-w-sm">
          {TABS.map(({ key, label, color }) => {
            const active = tab === key
            return (
              <button key={key} onClick={() => setTab(key)}
                className="flex-1 flex items-center justify-center gap-1.5 py-3 relative text-sm font-bold"
                style={{ color: active ? color : '#555' }}>
                {key === 'performance' && <TrophyTabIcon active={active} color={color} />}
                {key === 'shotmap'     && <DotTabIcon    active={active} color={color} />}
                {key === 'mvp'         && <StarTabIcon   active={active} color={color} />}
                {label}
                {active && <span className="absolute bottom-0 left-0 right-0 h-0.5" style={{ background: color }} />}
              </button>
            )
          })}
        </div>
      </div>

      {/* ── Card content ── */}
      <div className="no-scrollbar flex-1 overflow-y-auto py-4 flex justify-center">
      <div className="w-full max-w-sm px-4">

        {/* ══ PERFORMANCE ══════════════════════════════════════════════════ */}
        {tab === 'performance' && (
          <div style={{ background: '#111', border: '1px solid #1d1d1d', borderRadius: 24, overflow: 'hidden' }}>

            {/* Orange accent bar */}
            <div style={{ height: 3, background: 'linear-gradient(90deg, #ff9159, #ff6b35 45%, transparent)' }} />

            {identityBlock}

            <div style={{ height: 1, background: '#1e1e1e', margin: '0 20px' }} />

            {/* Hero stats: PTS + FG% */}
            <div style={{ display: 'flex', padding: '16px 20px 14px' }}>
              <div style={{ flex: 1 }}>
                <p style={{ fontSize: 9, fontWeight: 900, color: '#444', letterSpacing: 2, textTransform: 'uppercase' }}>Points</p>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginTop: 2 }}>
                  <span style={{ fontSize: 56, fontWeight: 900, color: '#ff9159', lineHeight: 1, letterSpacing: -3 }}>{fullScore}</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#3a3a3a' }}>PTS</span>
                </div>
              </div>
              <div style={{ width: 1, background: '#1e1e1e', margin: '4px 16px', alignSelf: 'stretch' }} />
              <div style={{ flex: 1 }}>
                <p style={{ fontSize: 9, fontWeight: 900, color: '#444', letterSpacing: 2, textTransform: 'uppercase' }}>Efficiency</p>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginTop: 2 }}>
                  <span style={{ fontSize: 56, fontWeight: 900, color: '#06b6d4', lineHeight: 1, letterSpacing: -3 }}>{fgPct}</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#3a3a3a' }}>FG%</span>
                </div>
              </div>
            </div>

            {/* Shooting accuracy */}
            <div style={{ padding: '0 20px 16px' }}>
              <p style={{ fontSize: 9, fontWeight: 900, color: '#333', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 12 }}>Shooting</p>
              {[
                { label: '3-Point', pct: threePct, color: '#ff9159' },
                { label: '2-Point', pct: twoPct,   color: '#06b6d4' },
                { label: 'Free Throw', pct: ftPct, color: '#555' },
              ].map(({ label, pct, color }) => (
                <div key={label} style={{ marginBottom: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span style={{ fontSize: 11, fontWeight: 600, color: '#555' }}>{label}</span>
                    <span style={{ fontSize: 11, fontWeight: 900, color: '#fff' }}>{pct}%</span>
                  </div>
                  <div style={{ height: 4, background: '#1a1a1a', borderRadius: 4 }}>
                    <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 4 }} />
                  </div>
                </div>
              ))}
            </div>

            {/* Defensive stats */}
            <div style={{ display: 'flex', gap: 8, padding: '0 20px 18px' }}>
              {[
                { label: 'BLK', value: summary.blocks, color: '#06b6d4' },
                { label: 'REB', value: totalReb,     color: '#ff9159' },
                { label: 'STL', value: summary.steals, color: '#a78bfa' },
              ].map(({ label, value, color }) => (
                <div key={label} style={{
                  flex: 1, background: '#161616', borderRadius: 14, padding: '12px 0',
                  textAlign: 'center', borderTop: `2px solid ${color}55`,
                }}>
                  <p style={{ fontSize: 26, fontWeight: 900, color, lineHeight: 1 }}>{value}</p>
                  <p style={{ fontSize: 9, fontWeight: 900, color: '#3a3a3a', letterSpacing: 2, textTransform: 'uppercase', marginTop: 5 }}>{label}</p>
                </div>
              ))}
            </div>

            {/* Footer */}
            <div style={{
              padding: '12px 20px', borderTop: '1px solid #161616',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 900, color: '#ff9159' }}>
                <BasketballIcon size={12} strokeWidth={2.1} /> HOOPDIARY
              </span>
              <span style={{ fontSize: 10, fontWeight: 700, color: '#2e2e2e' }}>{dateStr}</span>
            </div>
          </div>
        )}

        {/* ══ SHOT MAP ═════════════════════════════════════════════════════ */}
        {tab === 'shotmap' && (
          <div style={{ background: '#111', border: '1px solid #1d1d1d', borderRadius: 24, overflow: 'hidden' }}>

            {/* Cyan accent bar */}
            <div style={{ height: 3, background: 'linear-gradient(90deg, #06b6d4, #0891b2 45%, transparent)' }} />

            {identityBlock}

            <div style={{ height: 1, background: '#1e1e1e', margin: '0 20px' }} />

            <div style={{ padding: '16px 20px 20px' }}>
              {/* Section header + legend */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ width: 3, height: 14, background: '#06b6d4', borderRadius: 2 }} />
                  <p style={{ fontSize: 11, fontWeight: 900, color: '#fff', letterSpacing: 2, textTransform: 'uppercase' }}>Shot Map</p>
                </div>
                <div style={{ display: 'flex', gap: 12 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#555' }}>
                    <span style={{ width: 8, height: 8, borderRadius: 4, background: '#4caf50', display: 'inline-block' }} /> Made
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#555' }}>
                    <span style={{ color: '#ef4444' }}><CloseIcon size={11} strokeWidth={2.8} /></span> Miss
                  </span>
                </div>
              </div>

              {/* Court */}
              <div style={{ display: 'flex', justifyContent: 'center', borderRadius: 16, overflow: 'hidden', background: '#1a1a1a' }}>
                <ShotChart mode="view" shots={game.shots} width={300} showHeatmap={false} />
              </div>

              {/* Stats row — single strip replaces strip + boxes */}
              <div style={{ display: 'flex', marginTop: 12, background: '#161616', borderRadius: 14, overflow: 'hidden' }}>
                {[
                  { label: 'FG%',   value: `${fgPct}%`,       color: '#06b6d4' },
                  { label: '3PT%',  value: `${threePct}%`,    color: '#ff9159' },
                  { label: 'BLK',   value: String(summary.blocks), color: '#06b6d4' },
                  { label: 'REB',   value: String(totalReb),   color: '#ff9159' },
                  { label: 'STL',   value: String(summary.steals), color: '#a78bfa' },
                ].map(({ label, value, color }, i) => (
                  <div key={label} style={{
                    flex: 1, padding: '10px 0', textAlign: 'center',
                    borderLeft: i > 0 ? '1px solid #1e1e1e' : 'none',
                  }}>
                    <p style={{ fontSize: 16, fontWeight: 900, color, lineHeight: 1 }}>{value}</p>
                    <p style={{ fontSize: 8, fontWeight: 700, color: '#3a3a3a', letterSpacing: 1, textTransform: 'uppercase', marginTop: 4 }}>{label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ══ MVP ══════════════════════════════════════════════════════════ */}
        {tab === 'mvp' && (
          <div style={{ background: '#111', border: '1px solid #1d1d1d', borderRadius: 24, overflow: 'hidden' }}>

            {/* Premium centered header */}
            <div style={{
              padding: '36px 20px 28px',
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              background: 'radial-gradient(ellipse at 50% 0%, rgba(255,145,89,0.28) 0%, rgba(255,145,89,0.06) 50%, transparent 75%), #0d0d0d',
              position: 'relative',
            }}>
              {/* Top center accent bar */}
              <div style={{ position: 'absolute', top: 0, left: '25%', right: '25%', height: 3, background: 'linear-gradient(90deg, transparent, #ff9159, transparent)' }} />

              <PlayerAvatar photoURL={photoURL} glow />

              <p style={{ fontSize: 28, fontWeight: 900, color: '#fff', marginTop: 18, letterSpacing: -0.5, textAlign: 'center', lineHeight: 1.1 }}>{name}</p>

              {season && (
                <p style={{ fontSize: 11, fontWeight: 700, color: '#06b6d4', marginTop: 6, letterSpacing: 1 }}>{trunc(season, 18)}</p>
              )}
              <p style={{ fontSize: 10, fontWeight: 700, color: '#444', marginTop: 4, letterSpacing: 0.5 }}>
                {trunc((teamName ?? 'YOUR TEAM').toUpperCase(), 13)}
                <span style={{ color: '#ff9159', margin: '0 6px' }}>vs</span>
                {trunc((game.name ?? 'OPPONENT').toUpperCase(), 13)}
              </p>

              {hasScore && (
                <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{
                    fontSize: 11, fontWeight: 900, letterSpacing: 0.5,
                    background: isWin ? '#14532d' : isLoss ? '#7f1d1d' : '#27272a',
                    color: isWin ? '#4ade80' : isLoss ? '#f87171' : '#aaa',
                    padding: '4px 14px', borderRadius: 20,
                    border: `1px solid ${isWin ? '#16a34a' : isLoss ? '#dc2626' : '#3f3f46'}`,
                  }}>
                    {isWin ? 'WIN' : isLoss ? 'LOSS' : 'DRAW'}
                  </span>
                  <span style={{ fontSize: 16, fontWeight: 900, color: '#fff' }}>
                    {game.myTeamScore} <span style={{ color: '#ff9159' }}>–</span> {game.opponentScore}
                  </span>
                </div>
              )}
            </div>

            {/* PTS hero */}
            <div style={{ padding: '20px 20px 4px', borderTop: '1px solid #1a1a1a' }}>
              <p style={{ fontSize: 9, fontWeight: 900, color: '#3a3a3a', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 2 }}>Total Points</p>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14 }}>
                <span style={{ fontSize: 84, fontWeight: 900, color: '#ff9159', lineHeight: 1, letterSpacing: -5 }}>{fullScore}</span>
                <div style={{ paddingBottom: 10, display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {isSeasonHigh && (
                    <span style={{
                      fontSize: 9, fontWeight: 900, letterSpacing: 1,
                      border: '1.5px solid #06b6d4', color: '#06b6d4',
                      padding: '3px 10px', borderRadius: 20,
                    }}>SEASON HIGH</span>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#3a3a3a' }}>FG</span>
                    <span style={{ fontSize: 16, fontWeight: 900, color: '#06b6d4' }}>{fgPct}%</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 4-col stat grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 0, padding: '16px 20px', borderTop: '1px solid #161616' }}>
              {[
                { label: 'BLK', value: summary.blocks, color: '#06b6d4' },
                { label: 'REB', value: totalReb,     color: '#ff9159' },
                { label: 'STL', value: summary.steals, color: '#a78bfa' },
                { label: '3PT%', value: threePct,    color: '#888'    },
              ].map(({ label, value, color }, i) => (
                <div key={label} style={{
                  textAlign: 'center',
                  borderLeft: i > 0 ? '1px solid #1e1e1e' : 'none',
                }}>
                  <p style={{ fontSize: 30, fontWeight: 900, color, lineHeight: 1 }}>{value}</p>
                  <p style={{ fontSize: 9, fontWeight: 900, color: '#3a3a3a', letterSpacing: 1.5, textTransform: 'uppercase', marginTop: 5 }}>{label}</p>
                  <div style={{ height: 2, width: '40%', background: `${color}44`, borderRadius: 2, margin: '6px auto 0' }} />
                </div>
              ))}
            </div>

            {/* Footer */}
            <div style={{
              padding: '12px 20px', borderTop: '1px solid #161616',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <BasketballIcon size={14} color="#ff9159" strokeWidth={2.1} />
                <span style={{ fontSize: 11, fontWeight: 900, color: '#ff9159' }}>HOOPDIARY</span>
              </div>
              <span style={{ fontSize: 10, fontWeight: 700, color: '#2e2e2e' }}>{dateStr}</span>
            </div>
          </div>
        )}

      </div>
      </div>

      {/* ── Bottom buttons ── */}
      <div className="flex justify-center flex-shrink-0"
        style={{ background: '#000', borderTop: '1px solid #111' }}>
      <div className="flex flex-col gap-2 px-4 pb-10 pt-3 w-full max-w-sm">
        {shareErr && (
          <p className="text-center text-sm font-bold" style={{ color: '#ff5252' }}>{shareErr}</p>
        )}
        <div className="flex gap-3">
          <button onClick={onClose}
            className="flex-1 py-4 rounded-2xl font-black text-base" style={{ background: '#1a1a1a', color: '#fff' }}>
            Cancel
          </button>
          <button onClick={handleShare} disabled={sharing || !shareBlob}
            className="py-4 rounded-2xl font-black text-base text-black flex items-center justify-center gap-2"
            style={{ background: 'linear-gradient(135deg,#ff9159,#ff6b35)', flex: 2, opacity: (sharing || !shareBlob) ? 0.7 : 1 }}>
            {sharing ? (
              <div className="w-5 h-5 border-2 rounded-full animate-spin" style={{ borderColor: '#000', borderTopColor: 'transparent' }} />
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>
                <polyline points="16 6 12 2 8 6"/>
                <line x1="12" y1="2" x2="12" y2="15"/>
              </svg>
            )}
            {sharing ? 'Generating…' : 'Share Card'}
          </button>
        </div>
      </div>
      </div>
    </div>
  )
}

function PlayerAvatar({ photoURL, size = 96, glow = false }: { photoURL?: string | null; size?: number; glow?: boolean }) {
  return (
    <div style={{
      width: size, height: size, borderRadius: size / 2, flexShrink: 0,
      border: '2.5px solid #ff9159', overflow: 'hidden',
      background: '#1a1a1a', display: 'flex', alignItems: 'center', justifyContent: 'center',
      boxShadow: glow
        ? '0 0 56px rgba(255,145,89,0.45), 0 0 20px rgba(255,145,89,0.2)'
        : '0 0 18px rgba(255,145,89,0.18)',
    }}>
      {photoURL
        ? <img src={photoURL} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="" />
        : <BasketballIcon size={size * 0.38} color="#ff9159" strokeWidth={2} />
      }
    </div>
  )
}

function TrophyTabIcon({ active, color }: { active: boolean; color: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={active ? color : '#555'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 21h8M12 17v4"/>
      <path d="M7 4H4a1 1 0 0 0-1 1v3a4 4 0 0 0 4 4h1"/>
      <path d="M17 4h3a1 1 0 0 1 1 1v3a4 4 0 0 1-4 4h-1"/>
      <path d="M7 4h10v8a5 5 0 0 1-10 0V4z"/>
    </svg>
  )
}

function DotTabIcon({ active, color }: { active: boolean; color: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" strokeLinecap="round">
      <circle cx="12" cy="12" r="10" stroke={active ? color : '#555'} strokeWidth="2"/>
      <circle cx="12" cy="12" r="3" fill={active ? color : '#555'}/>
    </svg>
  )
}

function StarTabIcon({ active, color }: { active: boolean; color: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24"
      fill={active ? color : 'none'} stroke={active ? color : '#555'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
    </svg>
  )
}
