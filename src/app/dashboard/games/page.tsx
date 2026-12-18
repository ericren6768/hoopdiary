'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/contexts/AuthContext'
import { getGames, getActiveSeason, loadSeasonData, getSeasonMeta, getSeasonsList, SeasonMeta } from '@/lib/games'
import { GameRecord, getGameSummary } from '@/types/game'
import { AssistIcon, FlameIcon, TargetIcon } from '@/components/AppIcons'

function calcGamesStats(games: GameRecord[]) {
  const scored = games.filter(g => g.myTeamScore !== undefined && g.opponentScore !== undefined)
  const wins   = scored.filter(g => Number(g.myTeamScore) > Number(g.opponentScore)).length
  const losses = scored.filter(g => Number(g.myTeamScore) < Number(g.opponentScore)).length
  const ties   = scored.length - wins - losses
  const winRate = scored.length > 0 ? Math.round((wins / scored.length) * 100) : null
  return { total: games.length, wins, losses, ties, winRate, scored: scored.length }
}

function calcPersonalBests(games: GameRecord[]) {
  if (games.length === 0) return null
  let bestPts = 0, bestPtsDate = 0, bestFg = 0, bestFgDate = 0, bestAst = 0, bestAstDate = 0
  for (const g of games) {
    const summary = getGameSummary(g)
    const pts = summary.points
    const fgM = summary.fgMade
    const fgA = summary.fgAttempt
    const ast = summary.assists
    if (pts > bestPts) { bestPts = pts; bestPtsDate = g.date }
    if (fgA >= 5) {
      const p = Math.round((fgM / fgA) * 100)
      if (p > bestFg) { bestFg = p; bestFgDate = g.date }
    }
    if (ast > bestAst) { bestAst = ast; bestAstDate = g.date }
  }
  if (bestPts === 0 && bestAst === 0) return null
  return { pts: bestPts, ptsDate: bestPtsDate, fgPct: bestFg, fgPctDate: bestFgDate, ast: bestAst, astDate: bestAstDate }
}

function fmtDate(ts: number) {
  return new Date(ts).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' })
}

export default function GamesHubPage() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const [games, setGames]              = useState<GameRecord[]>([])
  const [seasonLabel, setSeason]       = useState('')
  const [seasonMeta, setSeasonMeta]    = useState<SeasonMeta | null>(null)
  const [seasonCount, setSeasonCount]  = useState(0)
  const [fetching, setFetching]        = useState(true)

  useEffect(() => { if (!loading && !user) router.replace('/login') }, [user, loading, router])

  useEffect(() => {
    if (!user) return
    loadSeasonData(user.uid).then(() => {
      const active = getActiveSeason()
      setSeason(active)
      const meta = getSeasonMeta()
      setSeasonMeta(active ? (meta[active] ?? null) : null)
      setSeasonCount(getSeasonsList().length)
    })
    getGames(user.uid).then(all => { setGames(all.filter(g => !g.scheduled)); setFetching(false) })
  }, [user])

  const seasonGames     = seasonLabel ? games.filter(g => (g.season ?? '') === seasonLabel) : games
  const stats           = calcGamesStats(seasonGames)
  const seasonTitle     = seasonLabel || 'All Time'
  const seasonHistoryHref = seasonLabel
    ? `/dashboard/games/history?season=${encodeURIComponent(seasonLabel)}`
    : '/dashboard/games/history'
  const teamLine        = [
    seasonMeta?.teamName?.trim(),
    seasonMeta?.jerseyNumber ? `#${seasonMeta.jerseyNumber}` : '',
  ].filter(Boolean).join(' · ')
  const bests           = calcPersonalBests(games)
  const allMeta = getSeasonMeta()
  const uniqueOpponents = new Set(
    games.filter(g => !allMeta[g.season ?? '']?.hideOpponents).map(g => g.name).filter(Boolean)
  ).size

  if (loading || fetching) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#0d0d0d' }}>
        <div className="w-8 h-8 border-4 rounded-full animate-spin" style={{ borderColor: '#ff9159', borderTopColor: 'transparent' }} />
      </div>
    )
  }

  return (
    <div style={{ background: '#0d0d0d', minHeight: '100vh' }}>
      <div className="max-w-lg mx-auto">

        {/* ══ HERO ══════════════════════════════════════════════════════════ */}
        <div className="relative overflow-hidden" style={{ background: 'linear-gradient(150deg, #1a0e05 0%, #141414 55%, #0d0d0d 100%)' }}>
          {/* Glow blobs */}
          <div style={{ position: 'absolute', top: -80, right: -60, width: 300, height: 300, background: 'radial-gradient(circle, rgba(255,115,35,0.22) 0%, transparent 65%)', pointerEvents: 'none' }} />
          <div style={{ position: 'absolute', bottom: -30, left: -30, width: 180, height: 180, background: 'radial-gradient(circle, rgba(255,90,20,0.08) 0%, transparent 70%)', pointerEvents: 'none' }} />

          <div className="relative px-5 pt-14 pb-6">

            {/* Season identity row */}
            <div className="flex items-center gap-3 mb-5">
              {seasonMeta?.logoUrl && (
                <div style={{ width: 60, height: 60, borderRadius: 15, overflow: 'hidden', flexShrink: 0, border: '1.5px solid rgba(255,145,89,0.3)', boxShadow: '0 0 20px rgba(255,120,40,0.2)' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={seasonMeta.logoUrl} alt="logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
              )}
              <div className="min-w-0">
                <p className="font-black tracking-widest" style={{ fontSize: 12, color: 'var(--hd-muted)' }}>
                  SEASON RECORD
                </p>
                <h1 className="font-black text-white truncate mt-1" style={{ fontSize: 24, lineHeight: 1.08 }}>
                  {seasonTitle}
                </h1>
                {teamLine && (
                  <p className="font-black truncate mt-1" style={{ fontSize: 14, color: 'var(--hd-muted)' }}>
                    {teamLine}
                  </p>
                )}
              </div>
            </div>

            {/* Big win-rate or game count */}
            {stats.winRate !== null ? (
              <div className="flex items-center justify-between mb-5">
                <div className="flex items-baseline gap-2">
                  <span className="font-black leading-none" style={{ fontSize: 88, color: '#fff', letterSpacing: -4 }}>{stats.winRate}</span>
                  <div className="pb-1">
                    <span className="font-black" style={{ fontSize: 30, color: '#fff' }}>%</span>
                    <p className="font-black tracking-widest" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>WIN RATE</p>
                  </div>
                </div>
                {stats.scored > 0 && (
                  <div className="flex gap-2">
                    <div className="px-4 py-2 rounded-xl text-center" style={{ background: 'rgba(76,175,80,0.1)', border: '1px solid rgba(76,175,80,0.22)' }}>
                      <p className="font-black leading-none" style={{ fontSize: 22, color: '#4caf50' }}>{stats.wins}</p>
                      <p className="font-black tracking-widest" style={{ fontSize: 12, color: '#4caf50' }}>WINS</p>
                    </div>
                    <div className="px-4 py-2 rounded-xl text-center" style={{ background: 'rgba(248,113,113,0.1)', border: '1px solid rgba(248,113,113,0.22)' }}>
                      <p className="font-black leading-none" style={{ fontSize: 22, color: '#f87171' }}>{stats.losses}</p>
                      <p className="font-black tracking-widest" style={{ fontSize: 12, color: '#f87171' }}>LOSSES</p>
                    </div>
                    {stats.ties > 0 && (
                      <div className="px-4 py-2 rounded-xl" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                        <p className="font-black leading-none" style={{ fontSize: 22, color: 'var(--hd-muted)' }}>{stats.ties}</p>
                        <p className="font-black tracking-widest" style={{ fontSize: 12, color: 'var(--hd-muted)' }}>DRAWS</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between mb-5">
                <div>
                  <p className="font-black text-white leading-none" style={{ fontSize: 34 }}>No games yet</p>
                  <p className="font-black tracking-widest mt-2" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>
                    RECORD STARTS AFTER YOUR FIRST FINAL SCORE
                  </p>
                </div>
                <div className="flex gap-2">
                  <div className="px-4 py-2 rounded-xl text-center" style={{ background: 'rgba(76,175,80,0.1)', border: '1px solid rgba(76,175,80,0.22)' }}>
                    <p className="font-black leading-none" style={{ fontSize: 22, color: '#4caf50' }}>0</p>
                    <p className="font-black tracking-widest" style={{ fontSize: 12, color: '#4caf50' }}>WINS</p>
                  </div>
                  <div className="px-4 py-2 rounded-xl text-center" style={{ background: 'rgba(248,113,113,0.1)', border: '1px solid rgba(248,113,113,0.22)' }}>
                    <p className="font-black leading-none" style={{ fontSize: 22, color: '#f87171' }}>0</p>
                    <p className="font-black tracking-widest" style={{ fontSize: 12, color: '#f87171' }}>LOSSES</p>
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-1">
              <p className="truncate" style={{ fontSize: 12, color: 'var(--hd-muted)' }}>
                {stats.total > 0 ? `${stats.total} game${stats.total !== 1 ? 's' : ''} recorded` : 'No games recorded yet'}
              </p>
              <Link
                href={seasonHistoryHref}
                className="hd-tap flex items-center gap-1.5 font-black active:opacity-80"
                style={{ color: '#ff9159', fontSize: 14 }}
              >
                View games
                <span style={{ fontSize: 16, lineHeight: 1 }}>›</span>
              </Link>
            </div>
          </div>

        </div>

        {/* ══ CONTENT ════════════════════════════════════════════════════════ */}
        <div className="px-4 pt-4 pb-8 space-y-3">

          {/* ALL-TIME BESTS */}
          {bests && (
            <div style={{ borderRadius: 18, background: '#141414', border: '1px solid rgba(255,255,255,0.06)', overflow: 'hidden' }}>
              <div className="px-4 py-3" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                <p className="font-black tracking-widest" style={{ fontSize: 12, color: 'var(--hd-muted)' }}>ALL-TIME BESTS</p>
              </div>
              <div className="flex">
                {bests.pts > 0 && (
                  <div className="flex-1 flex flex-col items-center py-4" style={{ borderRight: '1px solid rgba(255,255,255,0.05)' }}>
                    <span style={{ color: 'var(--hd-muted)' }}><FlameIcon size={20} /></span>
                    <p className="font-black mt-1.5 leading-none" style={{ fontSize: 24, color: '#fff' }}>{bests.pts}</p>
                    <p className="font-black tracking-widest mt-1" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>BEST PTS</p>
                    <p style={{ fontSize: 12, color: 'var(--hd-muted)', marginTop: 2 }}>{fmtDate(bests.ptsDate)}</p>
                  </div>
                )}
                {bests.fgPct > 0 && (
                  <div className="flex-1 flex flex-col items-center py-4" style={{ borderRight: bests.ast > 0 ? '1px solid rgba(255,255,255,0.05)' : 'none' }}>
                    <span style={{ color: 'var(--hd-muted)' }}><TargetIcon size={20} /></span>
                    <p className="font-black mt-1.5 leading-none" style={{ fontSize: 24, color: '#fff' }}>{bests.fgPct}%</p>
                    <p className="font-black tracking-widest mt-1" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>BEST FG%</p>
                    <p style={{ fontSize: 12, color: 'var(--hd-muted)', marginTop: 2 }}>{fmtDate(bests.fgPctDate)}</p>
                  </div>
                )}
                {bests.ast > 0 && (
                  <div className="flex-1 flex flex-col items-center py-4">
                    <span style={{ color: 'var(--hd-muted)' }}><AssistIcon size={20} /></span>
                    <p className="font-black mt-1.5 leading-none" style={{ fontSize: 24, color: '#fff' }}>{bests.ast}</p>
                    <p className="font-black tracking-widest mt-1" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>BEST AST</p>
                    <p style={{ fontSize: 12, color: 'var(--hd-muted)', marginTop: 2 }}>{fmtDate(bests.astDate)}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* EXPLORE */}
          <p className="font-black tracking-widest pt-1" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>EXPLORE</p>
          <div style={{ borderRadius: 18, background: '#141414', border: '1px solid rgba(255,255,255,0.06)', overflow: 'hidden' }}>
            {([
              { href: '/dashboard/games/seasons',    icon: <TrophyIcon />,   iconBg: 'rgba(255,214,0,0.10)',   title: 'Seasons',      sub: seasonCount > 0 ? `${seasonCount} season${seasonCount !== 1 ? 's' : ''}` : 'Manage seasons' },
              { href: '/dashboard/games/opponents',  icon: <ShieldIcon />,   iconBg: 'rgba(96,165,250,0.12)',  title: 'Opponents',    sub: uniqueOpponents ? `${uniqueOpponents} tracked` : 'None yet' },
              { href: '/dashboard/games/injuries',   icon: <MedicalIcon />,  iconBg: 'rgba(248,113,113,0.12)', title: 'Injury Log',   sub: 'Track & recover' },
            ] as const).map((item, idx) => (
              <Link key={item.href} href={item.href}
                className="flex items-center gap-4 px-4 py-3.5 transition-opacity hover:opacity-70"
                style={{ borderTop: idx > 0 ? '1px solid rgba(255,255,255,0.04)' : 'none' }}>
                <div style={{ width: 42, height: 42, borderRadius: 12, background: item.iconBg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  {item.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-black text-white" style={{ fontSize: 14 }}>{item.title}</p>
                  <p style={{ fontSize: 13, color: 'var(--hd-muted)', marginTop: 1 }}>{item.sub}</p>
                </div>
                <span style={{ color: 'var(--hd-subtle)', fontSize: 20 }}>›</span>
              </Link>
            ))}
          </div>

        </div>
      </div>
    </div>
  )
}

function ShieldIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#60a5fa" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  )
}

function TrophyIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ffd600" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 21h8M12 17v4" />
      <path d="M7 4H4a1 1 0 0 0-1 1v3a4 4 0 0 0 4 4h1" />
      <path d="M17 4h3a1 1 0 0 1 1 1v3a4 4 0 0 1-4 4h-1" />
      <path d="M7 4h10v8a5 5 0 0 1-10 0V4z" />
    </svg>
  )
}

function MedicalIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#f87171" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2L12 22M2 12L22 12" />
      <circle cx="12" cy="12" r="10" />
    </svg>
  )
}
