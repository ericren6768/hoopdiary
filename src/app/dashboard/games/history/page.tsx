'use client'

import { useEffect, useState, useMemo, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { getGames, loadSeasonData, getSeasonsList, getActiveSeason, upsertGame, getSeasonMeta, SeasonMeta } from '@/lib/games'
import ShotChart from '@/components/ShotChart'
import { GameRecord, getGameSummary } from '@/types/game'
import { getSupabase, getSessionToken } from '@/lib/supabase'
import { BasketballIcon } from '@/components/AppIcons'

function fmtDateShort(ts: number) {
  const d = new Date(ts)
  return `${d.toLocaleString('en-US', { month: 'short' })} ${d.getDate()}`
}
function pctWhole(m: number, a: number) { return a > 0 ? Math.round(m / a * 100) : 0 }
function pctDec(m: number, a: number)   { return a > 0 ? (m / a * 100).toFixed(1) : '0.0' }

// ── Scoring Trends chart ──────────────────────────────────────────────────────
function ScoringTrendsChart({ games }: { games: GameRecord[] }) {
  const sorted = [...games].sort((a, b) => a.date - b.date).slice(-10)
  const data = sorted.map(g => {
    const summary = getGameSummary(g)
    return {
      label: (() => { const d = new Date(g.date); return `${d.getMonth()+1}/${d.getDate()}` })(),
      three: summary.threeMade, two: summary.twoMade, ft: summary.ftMade,
    }
  })
  if (data.length < 2) return null

  const W = 320, H = 130, PL = 28, PR = 8, PT = 12, PB = 20
  const cW = W - PL - PR, cH = H - PT - PB
  const maxY = Math.max(...data.flatMap(d => [d.three, d.two, d.ft]), 1)
  const gridVals = Array.from({ length: Math.min(maxY + 1, 7) }, (_, i) =>
    Math.round(maxY * i / Math.min(maxY, 6))
  ).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b)

  const tx = (i: number) => PL + i * (cW / (data.length - 1))
  const ty = (v: number) => PT + cH * (1 - v / maxY)

  function linePath(key: 'three' | 'two' | 'ft') {
    return data.map((d, i) => `${i === 0 ? 'M' : 'L'}${tx(i).toFixed(1)},${ty(d[key]).toFixed(1)}`).join(' ')
  }
  function areaPath(key: 'three' | 'two' | 'ft') {
    const bottom = (PT + cH).toFixed(1)
    return `${linePath(key)} L${tx(data.length-1).toFixed(1)},${bottom} L${tx(0).toFixed(1)},${bottom}Z`
  }
  const SERIES = [
    { key: 'three' as const, color: '#ff9159', fill: 'rgba(255,145,89,0.15)', label: '3PT' },
    { key: 'two'   as const, color: '#60a5fa', fill: 'rgba(96,165,250,0.15)', label: '2PT' },
    { key: 'ft'    as const, color: '#4ade80', fill: 'rgba(74,222,128,0.15)', label: 'FT'  },
  ]

  return (
    <svg viewBox={`0 0 ${W} ${H + 4}`} width="100%" style={{ display: 'block', overflow: 'visible' }}>
      {gridVals.map(v => (
        <g key={v}>
          <line x1={PL} x2={W - PR} y1={ty(v)} y2={ty(v)} stroke="#2a2a2a" strokeWidth="1" strokeDasharray="3,3" />
          <text x={PL - 4} y={ty(v)} fill="var(--hd-muted)" fontSize="8" textAnchor="end" dominantBaseline="middle">{v}</text>
        </g>
      ))}
      {SERIES.map(s => <path key={`a-${s.key}`} d={areaPath(s.key)} fill={s.fill} />)}
      {SERIES.map(s => <path key={`l-${s.key}`} d={linePath(s.key)} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />)}
      {data.map((d, i) => SERIES.map(s => (
        <circle key={`${s.key}-${i}`} cx={tx(i)} cy={ty(d[s.key])} r="3.5" fill={s.color} />
      )))}
      {data.map((d, i) => (
        <text key={i} x={tx(i)} y={H + 2} fill="var(--hd-muted)" fontSize="7.5" textAnchor="middle">{d.label}</text>
      ))}
    </svg>
  )
}

// ── Main content ──────────────────────────────────────────────────────────────
function HistoryContent() {
  const { user, loading } = useAuth()
  const router       = useRouter()
  const searchParams = useSearchParams()

  const [games,      setGames]    = useState<GameRecord[]>([])
  const [seasons,    setSeasons]  = useState<string[]>([])
  const [season,     setSeason]   = useState('')
  const [allMeta,    setAllMeta]  = useState<Record<string, SeasonMeta>>({})
  const [fetching,   setFetching] = useState(true)
  const [dropOpen,   setDropOpen] = useState(false)
  const [heatmap,    setHeatmap]  = useState(false)
  const [showCard,     setShowCard]     = useState(false)
  const [shareBlob,    setShareBlob]    = useState<Blob | null>(null)
  const [shareLoading, setShareLoading] = useState(false)
  const [shareErr,     setShareErr]     = useState<string | null>(null)
  const [myAvatar,     setMyAvatar]     = useState<string | null>(null)
  const [myName,       setMyName]       = useState('')

  const seasonParam = searchParams?.get('season') ?? null

  useEffect(() => { if (!loading && !user) router.replace('/login') }, [user, loading, router])

  useEffect(() => {
    if (!user) return
    Promise.resolve().then(() => {
      setMyName(user.displayName ?? 'Player')
      setMyAvatar(user.photoURL ?? null)
    })
    getSupabase().from('users').select('display_name, avatar').eq('id', user.uid).single().then(({ data }: { data: { display_name: string | null; avatar: string | null } | null }) => {
      if (data) {
        if (data.display_name) setMyName(data.display_name)
        if (data.avatar)       setMyAvatar(data.avatar)
      }
    }).catch(() => {})
  }, [user])

  useEffect(() => {
    if (!user) return
    Promise.all([loadSeasonData(user.uid), getGames(user.uid, { includeShots: true })]).then(([, all]) => {
      setGames(all)
      const explicit  = getSeasonsList()
      const fromGames = [...new Set(all.map(g => g.season ?? '').filter(Boolean))]
      const merged    = [...new Set([...explicit, ...fromGames])]
      const meta      = getSeasonMeta()
      const sorted    = [...merged].sort((a, b) => {
        const da = meta[a]?.startDate
        const db = meta[b]?.startDate
        if (da && db) return db.localeCompare(da)
        if (da) return -1
        if (db) return 1
        return 0
      })
      setSeasons(sorted)
      setAllMeta(meta)
      const param = seasonParam ?? getActiveSeason()
      setSeason(sorted.includes(param) ? param : sorted[0] ?? '')
      setFetching(false)
    }).catch(() => setFetching(false))
  }, [user, seasonParam])

  const currentMeta: SeasonMeta | null = season ? (allMeta[season] ?? null) : null

  const displayed = useMemo(() => {
    const played = games.filter(g => !g.scheduled)
    return season ? played.filter(g => (g.season ?? '') === season) : played
  }, [games, season])

  const upcomingInSeason = useMemo(() => {
    const sched = games.filter(g => g.scheduled)
    return (season ? sched.filter(g => (g.season ?? '') === season) : sched).sort((a, b) => a.date - b.date)
  }, [games, season])

  const agg = useMemo(() => {
    if (displayed.length === 0) return null
    const totals = displayed.reduce((acc, g) => {
      const summary = getGameSummary(g)
      acc.totalPts += summary.points
      acc.fgM += summary.fgMade
      acc.fgA += summary.fgAttempt
      acc.threeM += summary.threeMade
      acc.threeA += summary.threeAttempt
      acc.twoM += summary.twoMade
      acc.twoA += summary.twoAttempt
      acc.ftM += summary.ftMade
      acc.ftA += summary.ftAttempt
      acc.ast += summary.assists
      acc.to += summary.turnovers
      acc.stl += summary.steals
      acc.blk += summary.blocks
      acc.orb += summary.offRebounds
      acc.drb += summary.defRebounds
      return acc
    }, {
      totalPts: 0,
      fgM: 0,
      fgA: 0,
      threeM: 0,
      threeA: 0,
      twoM: 0,
      twoA: 0,
      ftM: 0,
      ftA: 0,
      ast: 0,
      to: 0,
      stl: 0,
      blk: 0,
      orb: 0,
      drb: 0,
    })
    const stats = {
      '3PT': { make: totals.threeM, attempt: totals.threeA },
      '2PT': { make: totals.twoM, attempt: totals.twoA },
      'FT': { make: totals.ftM, attempt: totals.ftA },
      AST: totals.ast,
      TO: totals.to,
      STL: totals.stl,
      BLK: totals.blk,
      ORB: totals.orb,
      DRB: totals.drb,
    }
    const totalPts = totals.totalPts
    const fgM = totals.fgM
    const fgA = totals.fgA
    const scored   = displayed.filter(g => g.myTeamScore && g.opponentScore)
    const wins     = scored.filter(g => Number(g.myTeamScore) > Number(g.opponentScore)).length
    const losses   = scored.filter(g => Number(g.myTeamScore) < Number(g.opponentScore)).length
    const astto = stats.TO > 0 ? (stats.AST / stats.TO).toFixed(1) : stats.AST > 0 ? '∞' : '0.0'
    return { stats, totalPts, fgM, fgA, astto, wins, losses, scored: scored.length }
  }, [displayed])

  const allShots = displayed.flatMap(g => g.shots)

  async function prefetchShareCard() {
    if (!agg || !user) return
    const { stats } = agg
    setShareLoading(true)
    setShareErr(null)
    setShareBlob(null)
    try {
      const token = await getSessionToken()
      const params = new URLSearchParams({
        season:       season || '',
        pts:          String(agg.totalPts),
        games:        String(displayed.length),
        fgPct:        pctDec(agg.fgM, agg.fgA),
        fg3Pct:       pctDec(stats['3PT'].make, stats['3PT'].attempt),
        fg2Pct:       pctDec(stats['2PT'].make, stats['2PT'].attempt),
        ftPct:        pctDec(stats['FT'].make, stats['FT'].attempt),
        ast:          String(stats.AST),
        to:           String(stats.TO),
        stl:          String(stats.STL),
        blk:          String(stats.BLK),
        reb:          String(stats.ORB + stats.DRB),
        wins:         String(agg.wins),
        losses:       String(agg.losses),
        scored:       String(agg.scored),
        teamName:     currentMeta?.teamName || '',
        jerseyNumber: currentMeta?.jerseyNumber || '',
        logoUrl:      currentMeta?.logoUrl || '',
        t:            String(Date.now()),
      })
      const res = await fetch(`/api/season-card/og?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) { const txt = await res.text().catch(() => res.status.toString()); throw new Error(`${res.status}: ${txt.slice(0, 120)}`) }
      setShareBlob(await res.blob())
    } catch (err) {
      if (err instanceof Error && err.name !== 'AbortError') {
        setShareErr(err.message || 'Could not generate card.')
      }
    } finally {
      setShareLoading(false)
    }
  }

  function handleShareCard() {
    if (!shareBlob) return
    const file = new File([shareBlob], 'season-card.png', { type: 'image/png' })
    if (navigator.canShare?.({ files: [file] })) {
      navigator.share({ files: [file], title: 'My Season Card' })
        .catch(err => { if (err.name !== 'AbortError') setShareErr(err.message || 'Could not share.') })
    } else {
      const url = URL.createObjectURL(shareBlob)
      const a = document.createElement('a')
      a.href = url; a.download = 'season-card.png'; a.click()
      URL.revokeObjectURL(url)
    }
  }

  if (loading || fetching) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: '#0d0d0d' }}>
      <div className="w-8 h-8 border-4 rounded-full animate-spin" style={{ borderColor: '#ff9159', borderTopColor: 'transparent' }} />
    </div>
  )

  return (
    <div className="max-w-lg mx-auto pb-12" style={{ background: '#0d0d0d', minHeight: '100vh' }}>

      {/* Header */}
      <div className="relative flex items-center justify-center px-4 pt-14 pb-4">
        <button onClick={() => router.back()} aria-label="Back" className="hd-tap absolute left-4" style={{ color: '#fff' }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
        <h1 className="text-xl font-black text-white">Game History</h1>
      </div>

      {/* Season selector */}
      <div className="px-4 mb-4 relative">
        <button onClick={() => setDropOpen(v => !v)}
          aria-expanded={dropOpen}
          aria-label="Select season"
          className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl"
          style={{ background: '#141414', border: '1px solid rgba(255,255,255,0.07)' }}>
          {/* Logo or icon */}
          <div style={{ width: 40, height: 40, borderRadius: 11, overflow: 'hidden', flexShrink: 0, background: 'rgba(255,145,89,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {currentMeta?.logoUrl
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={currentMeta.logoUrl} alt="logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ff9159" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M8 21h8M12 17v4"/><path d="M7 4h10l-1 7a5 5 0 0 1-8 0L7 4z"/><path d="M5 5H3a2 2 0 0 0 0 4h2"/><path d="M19 5h2a2 2 0 0 1 0 4h-2"/></svg>
            }
          </div>
          <div className="flex-1 min-w-0 text-left">
            <p className="font-black text-white truncate" style={{ fontSize: 15 }}>
              {season}
            </p>
            {currentMeta?.teamName && (
              <p className="truncate mt-0.5" style={{ fontSize: 12, color: 'var(--hd-muted)' }}>
                {currentMeta.jerseyNumber ? `#${currentMeta.jerseyNumber} · ` : ''}{currentMeta.teamName}
              </p>
            )}
          </div>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--hd-muted)" strokeWidth="2" strokeLinecap="round"
            style={{ transform: dropOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }}>
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>

        {dropOpen && (
          <div className="absolute left-4 right-4 top-full mt-1 rounded-2xl overflow-hidden z-20"
            style={{ background: '#141414', border: '1px solid rgba(255,255,255,0.08)', boxShadow: '0 8px 32px rgba(0,0,0,0.7)' }}>
            {seasons.map((s, i) => {
              const m = s ? (allMeta[s] ?? null) : null
              const active = (season || '') === s
              return (
                <button key={s} onClick={() => { setSeason(s); setDropOpen(false) }}
                  aria-pressed={season === s}
                  className="w-full flex items-center gap-3 px-4 py-3 text-left"
                  style={{ borderTop: i > 0 ? '1px solid rgba(255,255,255,0.05)' : 'none', background: active ? 'rgba(255,145,89,0.06)' : 'transparent' }}>
                  <div style={{ width: 32, height: 32, borderRadius: 9, overflow: 'hidden', flexShrink: 0, background: 'rgba(255,145,89,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {m?.logoUrl
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={m.logoUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={active ? '#ff9159' : 'var(--hd-muted)'} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M8 21h8M12 17v4"/><path d="M7 4h10l-1 7a5 5 0 0 1-8 0L7 4z"/><path d="M5 5H3a2 2 0 0 0 0 4h2"/><path d="M19 5h2a2 2 0 0 1 0 4h-2"/></svg>
                    }
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-black truncate" style={{ fontSize: 13, color: active ? '#ff9159' : '#ccc' }}>{s}</p>
                    {m?.teamName && <p className="truncate" style={{ fontSize: 12, color: 'var(--hd-muted)' }}>{m.jerseyNumber ? `#${m.jerseyNumber} · ` : ''}{m.teamName}</p>}
                  </div>
                  {active && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ff9159" strokeWidth="2.5" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>}
                </button>
              )
            })}
          </div>
        )}
      </div>

      <div className="px-4 space-y-3">

        {/* Stats card */}
        {agg && (
          <div style={{ borderRadius: 18, background: '#141414', border: '1px solid rgba(255,255,255,0.06)', overflow: 'hidden' }}>

            {/* Scoring + games + record */}
            <div className="flex items-center px-5 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
              <div className="flex-1">
                <p className="font-black tracking-widest" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>TOTAL POINTS</p>
                <p className="font-black leading-none mt-1" style={{ fontSize: 52, color: '#fff', letterSpacing: -2 }}>{agg.totalPts}</p>
                <p className="mt-2 text-xs font-bold" style={{ color: 'var(--hd-muted)' }}>
                  <span className="font-black text-white">{Math.round(agg.totalPts / displayed.length)}</span> points per game
                </p>
              </div>
              <div className="text-right">
                <p className="font-black" style={{ fontSize: 28, color: '#fff' }}>{displayed.length}</p>
                <p className="font-black tracking-widest" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>GAMES</p>
                {agg.scored > 0 && (
                  <div className="flex items-center gap-1.5 mt-1.5 justify-end">
                    <span className="font-black px-2 py-0.5 rounded-md" style={{ fontSize: 12, background: 'rgba(76,175,80,0.12)', color: '#4caf50' }}>{agg.wins}W</span>
                    <span className="font-black px-2 py-0.5 rounded-md" style={{ fontSize: 12, background: 'rgba(248,113,113,0.12)', color: '#f87171' }}>{agg.losses}L</span>
                  </div>
                )}
              </div>
            </div>

            {/* FG% | AST/TO row */}
            <div className="flex" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
              {[
                { v: `${pctDec(agg.fgM, agg.fgA)}%`, l: 'FG%' },
                { v: agg.astto, l: 'AST/TO' },
              ].map((s, i) => (
                <div key={s.l} className="flex-1 py-3 text-center"
                  style={{ borderLeft: i > 0 ? '1px solid rgba(255,255,255,0.05)' : 'none' }}>
                  <p className="font-black text-white" style={{ fontSize: 18 }}>{s.v}</p>
                  <p className="font-black tracking-widest mt-0.5" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>{s.l}</p>
                </div>
              ))}
            </div>

            {/* Shooting: 3PT% | 2PT% | FT% */}
            <div className="flex" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
              {[
                { l: '3PT%', v: pctWhole(agg.stats['3PT'].make, agg.stats['3PT'].attempt), sub: `${agg.stats['3PT'].make}/${agg.stats['3PT'].attempt}` },
                { l: '2PT%', v: pctWhole(agg.stats['2PT'].make, agg.stats['2PT'].attempt), sub: `${agg.stats['2PT'].make}/${agg.stats['2PT'].attempt}` },
                { l: 'FT%',  v: pctWhole(agg.stats['FT'].make,  agg.stats['FT'].attempt),  sub: `${agg.stats['FT'].make}/${agg.stats['FT'].attempt}`,  c: '#4ade80' },
              ].map((s, i) => (
                <div key={s.l} className="flex-1 py-3 text-center"
                  style={{ borderLeft: i > 0 ? '1px solid rgba(255,255,255,0.05)' : 'none' }}>
                  <p className="font-black leading-none text-white" style={{ fontSize: 20 }}>{s.v}<span style={{ fontSize: 12 }}>%</span></p>
                  <p className="font-black tracking-widest mt-0.5" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>{s.l}</p>
                  <p style={{ fontSize: 12, color: 'var(--hd-muted)', marginTop: 1 }}>{s.sub}</p>
                </div>
              ))}
            </div>

            {/* Floor: AST | TO | STL | BLK | REB */}
            <div className="flex py-3">
              {[
                { l: 'AST', v: agg.stats.AST },
                { l: 'TO',  v: agg.stats.TO  },
                { l: 'STL', v: agg.stats.STL },
                { l: 'BLK', v: agg.stats.BLK },
                { l: 'REB', v: agg.stats.ORB + agg.stats.DRB },
              ].map((s, i) => (
                <div key={s.l} className="flex-1 text-center"
                  style={{ borderLeft: i > 0 ? '1px solid rgba(255,255,255,0.05)' : 'none' }}>
                  <p className="font-black text-white" style={{ fontSize: 18 }}>{s.v}</p>
                  <p className="font-black tracking-widest mt-0.5" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>{s.l}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Share Season Card button */}
        {displayed.length > 0 && (
          <button onClick={() => { setShowCard(true); prefetchShareCard() }}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl font-black"
            style={{ background: '#141414', border: '1px solid rgba(255,255,255,0.07)', color: 'var(--hd-muted)', fontSize: 14 }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>
            </svg>
            Share Season Card
          </button>
        )}

        {/* Career Shot Chart */}
        {allShots.length > 0 && (
          <div style={{ borderRadius: 18, background: '#141414', border: '1px solid rgba(255,255,255,0.06)', overflow: 'hidden' }}>
            <div className="flex items-center justify-between px-4 pt-4 pb-3">
              <p className="font-black text-white" style={{ fontSize: 14 }}>Shot Chart</p>
              <button onClick={() => setHeatmap(v => !v)} aria-label="Toggle shot chart heatmap" aria-pressed={heatmap} className="hd-tap" style={{ width: 64, height: 28, borderRadius: 14, border: '1.5px solid rgba(255,145,89,0.4)', background: '#111', position: 'relative', flexShrink: 0 }}>
                <span style={{ position: 'absolute', width: 28, height: 20, borderRadius: 10, background: '#ff9159', top: '50%', transform: 'translateY(-50%)', left: heatmap ? 33 : 3, transition: 'left 0.2s ease', zIndex: 1 }} />
                <span style={{ position: 'absolute', left: 0, top: 0, width: 32, height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: heatmap ? 'var(--hd-muted)' : '#000' }} />
                </span>
                <span style={{ position: 'absolute', right: 0, top: 0, width: 32, height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2 }}>
                  <svg width="11" height="11" viewBox="0 0 24 24" fill={heatmap ? '#000' : 'var(--hd-muted)'} stroke="none"><path d="M12 2C12 2 5 10.5 5 15a7 7 0 0 0 14 0C19 10.5 12 2 12 2z"/></svg>
                </span>
              </button>
            </div>
            <div className="flex justify-center pb-4">
              <ShotChart mode="view" shots={allShots} width={320} showHeatmap={heatmap} />
            </div>
          </div>
        )}

        {/* Scoring Trends */}
        {displayed.length >= 2 && (
          <div style={{ borderRadius: 18, background: '#141414', border: '1px solid rgba(255,255,255,0.06)', padding: '16px' }}>
            <div className="flex items-center justify-between mb-3">
              <p className="font-black text-white" style={{ fontSize: 14 }}>Scoring Trends</p>
              <span className="font-black px-2.5 py-1 rounded-full" style={{ fontSize: 12, background: 'var(--hd-surface-soft)', color: 'var(--hd-muted)' }}>Last 10</span>
            </div>
            <div className="flex items-center gap-4 mb-3">
              {[{ c: '#ff9159', l: '3PT' }, { c: '#60a5fa', l: '2PT' }, { c: '#4ade80', l: 'FT' }].map(s => (
                <div key={s.l} className="flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-full" style={{ background: s.c }} />
                  <span style={{ fontSize: 12, color: 'var(--hd-muted)', fontWeight: 700 }}>{s.l}</span>
                </div>
              ))}
            </div>
            <ScoringTrendsChart games={displayed} />
          </div>
        )}

        {season && <div>
          <div className="flex items-center justify-between py-2">
            <p className="font-black tracking-widest" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>GAMES</p>
            <p style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>{displayed.length} total</p>
          </div>

          {/* Upcoming */}
          {upcomingInSeason.length > 0 && (
            <div style={{ borderRadius: 18, background: '#141414', border: '1px solid rgba(255,255,255,0.06)', overflow: 'hidden', marginBottom: 8 }}>
              <div className="px-4 py-2.5" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                <p className="font-black tracking-widest" style={{ fontSize: 12, color: 'var(--hd-muted)' }}>UPCOMING</p>
              </div>
              {upcomingInSeason.map((g, idx) => {
                const gd   = new Date(g.date)
                const now  = new Date(); now.setHours(0,0,0,0)
                const diff = Math.round((new Date(gd.toDateString()).getTime() - now.getTime()) / 86400000)
                const dayLabel = diff === 0 ? 'TODAY' : diff === 1 ? 'TOMORROW' : gd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase()
                return (
                  <div key={g.id} className="flex items-center gap-3 px-4 py-3"
                    style={{ borderTop: idx > 0 ? '1px solid rgba(255,255,255,0.04)' : 'none', background: diff === 0 ? 'linear-gradient(90deg,rgba(255,145,89,0.05),transparent)' : 'transparent' }}>
                    <div className="flex-1 min-w-0">
                      <p className="font-black tracking-widest" style={{ fontSize: 12, color: diff === 0 ? '#fff' : 'var(--hd-subtle)' }}>{dayLabel}</p>
                      <p className="font-black text-white truncate mt-0.5" style={{ fontSize: 14 }}>
                        <span style={{ fontSize: 12, color: 'var(--hd-muted)', fontWeight: 600, marginRight: 3 }}>vs</span>
                        {g.name.toUpperCase()}
                      </p>
                    </div>
                    <button
                      aria-label={`Start game against ${g.name}`}
                      onClick={async () => { if (diff > 0 && !window.confirm(`Start the game vs ${g.name} now? Its date will change to today.`)) return; await upsertGame({ ...g, date: diff > 0 ? Date.now() : g.date, scheduled: false }); router.push(`/dashboard/game/${g.id}?name=${encodeURIComponent(g.name)}&season=${encodeURIComponent(g.season ?? '')}`) }}
                      className="hd-tap inline-flex items-center gap-1.5"
                      style={{ padding: '6px 14px', borderRadius: 8, fontWeight: 900, fontSize: 12, background: diff <= 0 ? 'linear-gradient(135deg,#ff9159,#ff6535)' : 'rgba(255,255,255,0.04)', color: diff <= 0 ? '#000' : 'var(--hd-muted)', flexShrink: 0 }}>
                      ▶ Start
                    </button>
                  </div>
                )
              })}
            </div>
          )}

          {/* Played games */}
          {displayed.length === 0 ? (
            <div className="flex flex-col items-center py-16 gap-2">
              <span style={{ color: '#ff9159' }}><BasketballIcon size={34} strokeWidth={2} /></span>
              <p style={{ fontSize: 14, color: 'var(--hd-muted)' }}>No games in this season.</p>
            </div>
          ) : (
            <div style={{ borderRadius: 18, background: '#141414', border: '1px solid rgba(255,255,255,0.06)', overflow: 'hidden' }}>
              {displayed.map((g, i) => {
                const summary = getGameSummary(g)
                const pts = summary.points
                const fgM = summary.fgMade
                const fgA = summary.fgAttempt
                const fgPct    = fgA > 0 ? `${pctWhole(fgM, fgA)}% FG` : null
                const hasScore = g.myTeamScore !== undefined && g.opponentScore !== undefined
                const won  = hasScore && Number(g.myTeamScore) > Number(g.opponentScore)
                const lost = hasScore && Number(g.myTeamScore) < Number(g.opponentScore)
                const resultColor = won ? '#4caf50' : lost ? '#f87171' : 'var(--hd-muted)'

                return (
                  <button key={g.id} onClick={() => router.push(`/dashboard/game/${g.id}/summary`)}
                    className="w-full flex items-center text-left transition-opacity hover:opacity-70 relative"
                    style={{ borderTop: i > 0 ? '1px solid rgba(255,255,255,0.04)' : 'none', padding: '13px 14px 13px 0' }}>
                    <div className="w-1 self-stretch flex-shrink-0 mr-3 rounded-r-full" style={{ background: resultColor, minHeight: 36 }} />
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-white truncate" style={{ fontSize: 14 }}>
                        <span style={{ fontSize: 12, color: 'var(--hd-muted)', fontWeight: 600, marginRight: 3 }}>vs</span>
                        {g.name || 'Game'}
                      </p>
                      <p style={{ fontSize: 12, color: 'var(--hd-muted)', marginTop: 2 }}>{fmtDateShort(g.date)}</p>
                    </div>
                    {pts > 0 && (
                      <div className="flex-shrink-0 mx-3 text-right">
                        <span className="font-black" style={{ color: '#fff', fontSize: 20 }}>{pts}</span>
                        <span style={{ fontSize: 12, color: 'var(--hd-muted)', marginLeft: 2 }}>pts</span>
                      </div>
                    )}
                    {hasScore && (
                      <div className="text-center mr-2 flex-shrink-0">
                        <span className="font-black" style={{ fontSize: 12, color: resultColor }}>
                          {won ? 'W' : lost ? 'L' : 'D'} {g.myTeamScore}–{g.opponentScore}
                        </span>
                        {fgPct && <p style={{ fontSize: 12, color: 'var(--hd-muted)', marginTop: 1 }}>{fgPct}</p>}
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
        </div>}
      </div>

      {/* Season Card modal */}
      {showCard && agg && (
        <div className="fixed inset-0 z-50 flex flex-col" style={{ background: 'rgba(0,0,0,0.94)', maxWidth: 512, margin: '0 auto' }}>
          <div className="flex items-center justify-between px-5 pt-14 pb-4 flex-shrink-0">
            <p className="text-lg font-black text-white">Season Card</p>
            <button onClick={() => setShowCard(false)} aria-label="Close season card" className="hd-tap w-9 h-9 flex items-center justify-center rounded-full" style={{ background: 'rgba(255,255,255,0.07)' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>

          <div className="no-scrollbar flex-1 overflow-y-auto px-4 pb-4">
            <div className="rounded-3xl overflow-hidden" style={{ background: '#0d0d0d', boxShadow: '0 0 60px rgba(255,145,89,0.12), 0 0 0 1px rgba(255,255,255,0.06)' }}>

              {/* Hero — gradient + circular avatar */}
              <div style={{
                position: 'relative',
                background: 'radial-gradient(ellipse at 50% 0%, rgba(255,145,89,0.28) 0%, rgba(255,145,89,0.06) 45%, transparent 72%), #0d0d0d',
              }}>
                {/* Top center accent bar */}
                <div style={{ position: 'absolute', top: 0, left: '25%', right: '25%', height: 3, background: 'linear-gradient(90deg, transparent, #ff9159, transparent)' }} />

                {/* Season badge */}
                <div className="absolute top-4 left-4 flex items-center gap-2">
                  {currentMeta?.logoUrl && (
                    <div style={{ width: 28, height: 28, borderRadius: 7, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.15)' }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={currentMeta.logoUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </div>
                  )}
                  <span className="font-black px-3 py-1 rounded-full" style={{ fontSize: 11, background: 'rgba(0,0,0,0.5)', color: '#ff9159', border: '1px solid rgba(255,145,89,0.3)', letterSpacing: '0.12em' }}>
                    {(season || 'ALL SEASONS').toUpperCase()}
                  </span>
                </div>

                {/* Avatar + name */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '44px 20px 24px' }}>
                  {/* 96px circular avatar */}
                  <div style={{
                    width: 96, height: 96, borderRadius: 48,
                    border: '2.5px solid #ff9159', overflow: 'hidden',
                    background: '#1a1a1a', flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    boxShadow: '0 0 48px rgba(255,145,89,0.4), 0 0 16px rgba(255,145,89,0.2)',
                  }}>
                    {myAvatar
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={myAvatar} alt="" referrerPolicy="no-referrer" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      : <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--hd-subtle)" strokeWidth="1.5" strokeLinecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                    }
                  </div>

                  <p className="font-black text-white mt-4 leading-none" style={{ fontSize: 26, letterSpacing: -0.5 }}>{(myName || 'PLAYER').toUpperCase()}</p>
                  {currentMeta?.teamName && (
                    <p className="mt-2" style={{ fontSize: 12, color: 'rgba(255,145,89,0.75)', fontWeight: 700 }}>
                      {currentMeta.jerseyNumber ? `#${currentMeta.jerseyNumber} · ` : ''}{currentMeta.teamName}
                    </p>
                  )}
                </div>

                {/* Bottom accent line */}
                <div style={{ height: 2, background: 'linear-gradient(to right, transparent, #ff9159, transparent)' }} />
              </div>

              {/* Stats body */}
              <div style={{ padding: '16px 16px 0' }}>

                {/* PTS hero + GAMES */}
                <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
                  <div style={{ flex: 3, background: 'rgba(255,145,89,0.08)', border: '1px solid rgba(255,145,89,0.2)', borderRadius: 20, padding: '16px 20px', position: 'relative', overflow: 'hidden' }}>
                    <p style={{ fontSize: 9, fontWeight: 900, color: 'rgba(255,145,89,0.5)', letterSpacing: 2, textTransform: 'uppercase' }}>Total Points</p>
                    <p style={{ fontSize: 56, fontWeight: 900, color: '#ff9159', lineHeight: 1, letterSpacing: -3, marginTop: 4 }}>{agg.totalPts}</p>
                  </div>
                  <div style={{ flex: 2, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 20, padding: '16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <p style={{ fontSize: 9, fontWeight: 900, color: 'var(--hd-muted)', letterSpacing: 2, textTransform: 'uppercase' }}>Games</p>
                    <p style={{ fontSize: 44, fontWeight: 900, color: '#fff', lineHeight: 1, letterSpacing: -2 }}>{displayed.length}</p>
                    {agg.scored > 0 && (
                      <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--hd-muted)' }}>{agg.wins}W · {agg.losses}L</p>
                    )}
                  </div>
                </div>

                {/* Shooting — bars */}
                <div style={{ background: '#111', border: '1px solid #1d1d1d', borderRadius: 20, padding: '14px 16px', marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
                    <div style={{ width: 3, height: 12, background: '#06b6d4', borderRadius: 2 }} />
                    <p style={{ fontSize: 9, fontWeight: 900, color: 'var(--hd-subtle)', letterSpacing: 2, textTransform: 'uppercase' }}>Shooting</p>
                  </div>
                  {[
                    { l: 'Field Goal',  v: pctDec(agg.fgM, agg.fgA),                                          pct: pctWhole(agg.fgM, agg.fgA),                                          color: '#06b6d4' },
                    { l: '3-Point',     v: pctDec(agg.stats['3PT'].make, agg.stats['3PT'].attempt),            pct: pctWhole(agg.stats['3PT'].make, agg.stats['3PT'].attempt),            color: '#ff9159' },
                    { l: '2-Point',     v: pctDec(agg.stats['2PT'].make, agg.stats['2PT'].attempt),            pct: pctWhole(agg.stats['2PT'].make, agg.stats['2PT'].attempt),            color: '#ff9159' },
                    { l: 'Free Throw',  v: pctDec(agg.stats['FT'].make,  agg.stats['FT'].attempt),             pct: pctWhole(agg.stats['FT'].make,  agg.stats['FT'].attempt),             color: 'var(--hd-muted)'    },
                  ].map(({ l, v, pct, color }) => (
                    <div key={l} style={{ marginBottom: 9 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                        <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--hd-muted)' }}>{l}</span>
                        <span style={{ fontSize: 11, fontWeight: 900, color: '#fff' }}>{v}%</span>
                      </div>
                      <div style={{ height: 4, background: '#1a1a1a', borderRadius: 4 }}>
                        <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 4 }} />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Floor — color-coded tiles */}
                <div style={{ background: '#111', border: '1px solid #1d1d1d', borderRadius: 20, padding: '14px 16px', marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
                    <div style={{ width: 3, height: 12, background: '#ff9159', borderRadius: 2 }} />
                    <p style={{ fontSize: 9, fontWeight: 900, color: 'var(--hd-subtle)', letterSpacing: 2, textTransform: 'uppercase' }}>Floor</p>
                  </div>
                  <div style={{ display: 'flex', gap: 7 }}>
                    {[
                      { l: 'BLK', v: agg.stats.BLK,                    color: '#06b6d4' },
                      { l: 'REB', v: agg.stats.ORB + agg.stats.DRB,    color: '#ff9159' },
                      { l: 'STL', v: agg.stats.STL,                    color: '#a78bfa' },
                      { l: 'AST', v: agg.stats.AST,                    color: '#fff'    },
                      { l: 'TO',  v: agg.stats.TO,                     color: 'var(--hd-subtle)' },
                    ].map(({ l, v, color }) => (
                      <div key={l} style={{
                        flex: 1, background: '#161616', borderRadius: 12, padding: '10px 0',
                        textAlign: 'center', borderTop: `2px solid ${color}55`,
                      }}>
                        <p style={{ fontSize: 22, fontWeight: 900, color, lineHeight: 1 }}>{v}</p>
                        <p style={{ fontSize: 9, fontWeight: 900, color: 'var(--hd-subtle)', letterSpacing: 1.5, textTransform: 'uppercase', marginTop: 4 }}>{l}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Footer */}
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '12px 4px 16px', borderTop: '1px solid #161616',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <BasketballIcon size={17} color="#ff9159" strokeWidth={2.1} />
                    <span style={{ fontSize: 13, fontWeight: 900, color: '#ff9159' }}>HOOPDIARY</span>
                  </div>
                  <span style={{ fontSize: 10, fontWeight: 700, color: '#2e2e2e' }}>
                    {(season || 'ALL SEASONS').toUpperCase()}
                  </span>
                </div>

              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 px-4 py-4 flex-shrink-0" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
            {shareErr && (
              <p className="text-center text-sm font-bold" style={{ color: '#ff5252' }}>{shareErr}</p>
            )}
            <div className="flex gap-3">
              <button onClick={() => { setShowCard(false); setShareErr(null); setShareBlob(null) }} className="flex-1 py-4 rounded-2xl font-black" style={{ background: '#141414', color: 'var(--hd-muted)', fontSize: 14 }}>Cancel</button>
              <button onClick={handleShareCard} className="flex-[2] py-4 rounded-2xl font-black flex items-center justify-center gap-2"
                style={{ background: 'linear-gradient(135deg,#ff9159,#ff6535)', color: '#000', fontSize: 15, boxShadow: '0 4px 20px rgba(255,100,40,0.35)', opacity: (shareLoading || !shareBlob) ? 0.7 : 1 }}>
                {shareLoading
                  ? <div className="w-5 h-5 border-2 rounded-full animate-spin" style={{ borderColor: '#000', borderTopColor: 'transparent' }} />
                  : <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
                }
                {shareLoading ? 'Generating…' : 'Share'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function HistoryPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#0d0d0d' }}>
        <div className="w-8 h-8 border-4 rounded-full animate-spin" style={{ borderColor: '#ff9159', borderTopColor: 'transparent' }} />
      </div>
    }>
      <HistoryContent />
    </Suspense>
  )
}
