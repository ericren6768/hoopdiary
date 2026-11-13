import { ImageResponse } from 'next/og'
import { NextRequest } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { readFileSync } from 'fs'
import { join } from 'path'
import { getTrustedImageHostsFromEnv, isAllowedRemoteImageUrl } from '@/lib/apiSecurity'

export const runtime = 'nodejs'

const ACCENT = '#ff9159'
const CYAN   = '#06b6d4'
const PURPLE = '#a78bfa'
const W = 1080
const S = 2.6  // scale vs 384px card
const allowedImageHosts = getTrustedImageHostsFromEnv()

function BallMark({ size, color = ACCENT }: { size: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M4.93 4.93c1.9 1.9 3.07 4.5 3.07 7.07s-1.17 5.17-3.07 7.07" />
      <path d="M19.07 4.93c-1.9 1.9-3.07 4.5-3.07 7.07s1.17 5.17 3.07 7.07" />
      <line x1="2" y1="12" x2="22" y2="12" />
    </svg>
  )
}

function MissMark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.6" strokeLinecap="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  )
}

function calcStats(shots: Array<{ type: string; isMake?: boolean; x?: number; y?: number }>) {
  let pts = 0, fgM = 0, fgA = 0, fg3M = 0, fg3A = 0, fg2M = 0, fg2A = 0
  let orb = 0, drb = 0, ast = 0, stl = 0, blk = 0, to = 0, ftM = 0, ftA = 0
  for (const sh of shots) {
    if (sh.type === '3PT')      { fgA++; fg3A++; if (sh.isMake) { pts += 3; fgM++; fg3M++ } }
    else if (sh.type === '2PT') { fgA++; fg2A++; if (sh.isMake) { pts += 2; fgM++; fg2M++ } }
    else if (sh.type === 'FT')  { ftA++;          if (sh.isMake) { pts++;    ftM++ } }
    else if (sh.type === 'AST') ast++
    else if (sh.type === 'STL') stl++
    else if (sh.type === 'BLK') blk++
    else if (sh.type === 'ORB') orb++
    else if (sh.type === 'DRB') drb++
    else if (sh.type === 'TO')  to++
  }
  return {
    pts, reb: orb + drb, ast, stl, blk, to,
    fgPct:  fgA  > 0 ? Math.round(fgM  / fgA  * 100) : 0,
    fg3Pct: fg3A > 0 ? Math.round(fg3M / fg3A * 100) : 0,
    fg2Pct: fg2A > 0 ? Math.round(fg2M / fg2A * 100) : 0,
    ftPct:  ftA  > 0 ? Math.round(ftM  / ftA  * 100) : 0,
  }
}

function bar(pct: number, color: string) {
  return (
    <div style={{ height: Math.round(4 * S), background: '#1a1a1a', borderRadius: 4, width: '100%', display: 'flex' }}>
      <div style={{ height: '100%', width: `${Math.min(pct, 100)}%`, background: color, borderRadius: 4, display: 'flex' }} />
    </div>
  )
}

const trunc = (s: string, n: number) => s.length > n ? s.slice(0, n) + '…' : s

function IdentityBlock({
  avatarSrc, playerName, season, teamName, opponent,
  hasScore, isWin, isLoss, myScore, oppScore,
}: {
  avatarSrc: string | null; playerName: string; season: string
  teamName: string; opponent: string
  hasScore: boolean; isWin: boolean; isLoss: boolean
  myScore: string | number; oppScore: string | number
}) {
  return (
    <div style={{
      padding: `${Math.round(20 * S)}px`,
      display: 'flex', alignItems: 'center', gap: Math.round(16 * S),
      background: 'radial-gradient(ellipse at 5% 50%, rgba(255,145,89,0.14) 0%, rgba(17,17,17,0) 60%)',
    }}>
      <div style={{
        width: Math.round(80 * S), height: Math.round(80 * S),
        borderRadius: Math.round(40 * S), flexShrink: 0,
        border: `${Math.round(2.5 * S)}px solid ${ACCENT}`,
        overflow: 'hidden', background: '#1a1a1a',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {avatarSrc
          ? <img src={avatarSrc} width={Math.round(80 * S)} height={Math.round(80 * S)} style={{ objectFit: 'cover', borderRadius: 9999 }} />
          : <BallMark size={Math.round(30 * S)} />
        }
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 0, minWidth: 0 }}>
        <span style={{ fontSize: Math.round(20 * S), fontWeight: 900, color: '#fff', lineHeight: 1.1 }}>{playerName}</span>
        {season && (
          <span style={{ fontSize: Math.round(11 * S), fontWeight: 700, color: CYAN, marginTop: Math.round(5 * S) }}>
            {trunc(season, 20)}
          </span>
        )}
        <div style={{ fontSize: Math.round(10 * S), fontWeight: 700, color: '#444', marginTop: Math.round(3 * S), display: 'flex' }}>
          <span>{trunc(teamName, 13)}</span>
          <span style={{ color: ACCENT, margin: `0 ${Math.round(6 * S)}px` }}>vs</span>
          <span>{trunc(opponent || 'OPPONENT', 13)}</span>
        </div>
        {hasScore && (
          <div style={{ marginTop: Math.round(10 * S), display: 'flex', alignItems: 'center', gap: Math.round(8 * S) }}>
            <span style={{
              fontSize: Math.round(10 * S), fontWeight: 900,
              background: isWin ? '#14532d' : isLoss ? '#7f1d1d' : '#27272a',
              color: isWin ? '#4ade80' : isLoss ? '#f87171' : '#aaa',
              padding: `${Math.round(3 * S)}px ${Math.round(10 * S)}px`,
              borderRadius: Math.round(20 * S),
              border: `1px solid ${isWin ? '#16a34a' : isLoss ? '#dc2626' : '#3f3f46'}`,
            }}>
              {isWin ? 'WIN' : isLoss ? 'LOSS' : 'DRAW'}
            </span>
            <span style={{ fontSize: Math.round(14 * S), fontWeight: 900, color: '#fff' }}>
              {myScore}<span style={{ color: ACCENT }}> – </span>{oppScore}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

const LINE = 'rgba(255,255,255,0.8)'

function CourtSVG({ shots }: { shots: Array<{ type: string; isMake?: boolean; x?: number; y?: number }> }) {
  const CW = 500, CH = 425
  const W2 = 900, H2 = Math.round(900 * CH / CW)
  const fieldShots = shots.filter(s => s.x != null && s.y != null && (s.type === '3PT' || s.type === '2PT'))

  return (
    <svg width={W2} height={H2} viewBox={`0 0 ${CW} ${CH}`} style={{ display: 'block', borderRadius: 16, background: '#1a1a1a' }}>
      <rect x="170" y="0" width="160" height="190" fill="none" stroke={LINE} strokeWidth="3" />
      <path d="M 190 190 A 60 60 0 0 1 310 190" fill="none" stroke={LINE} strokeWidth="3" strokeDasharray="8,8" />
      <path d="M 190 190 A 60 60 0 0 0 310 190" fill="none" stroke={LINE} strokeWidth="3" />
      <line x1="45" y1="0" x2="45" y2="100" stroke={LINE} strokeWidth="3" />
      <line x1="455" y1="0" x2="455" y2="100" stroke={LINE} strokeWidth="3" />
      <path d="M 45 100 A 210 210 0 0 0 455 100" fill="none" stroke={LINE} strokeWidth="3" />
      <line x1="220" y1="40" x2="280" y2="40" stroke={LINE} strokeWidth="4" />
      <line x1="250" y1="40" x2="250" y2="46" stroke={LINE} strokeWidth="3" />
      <circle cx="250" cy="54" r="8" fill="none" stroke={LINE} strokeWidth="3" />
      <path d="M 210 54 A 40 40 0 0 0 290 54" fill="none" stroke={LINE} strokeWidth="2" />
      <line x1="15" y1="420" x2="485" y2="420" stroke={LINE} strokeWidth="2" />
      <path d="M 205 420 A 60 60 0 0 1 295 420" fill="none" stroke={LINE} strokeWidth="3" />
      {fieldShots.map((shot, i) => {
        const cx = Math.max(6, Math.min(CW - 6, shot.x!))
        const cy = Math.max(6, Math.min(CH - 6, shot.y!))
        if (shot.isMake) {
          return <circle key={i} cx={cx} cy={cy} r="7" fill="rgba(76,175,80,0.95)" stroke="rgba(129,199,132,0.6)" strokeWidth="2" />
        }
        return (
          <g key={i}>
            <line x1={cx - 6} y1={cy - 6} x2={cx + 6} y2={cy + 6} stroke="rgba(229,57,53,0.9)" strokeWidth="3" strokeLinecap="round" />
            <line x1={cx + 6} y1={cy - 6} x2={cx - 6} y2={cy + 6} stroke="rgba(229,57,53,0.9)" strokeWidth="3" strokeLinecap="round" />
          </g>
        )
      })}
    </svg>
  )
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: gameId } = await params
  const token = req.nextUrl.searchParams.get('token')
  const tab   = req.nextUrl.searchParams.get('tab') || 'performance'
  if (!token) return new Response('Missing token', { status: 400 })

  const { data: tokenData } = await supabaseAdmin
    .from('share_tokens').select('owner_uid, expires_at, game_id').eq('token', token).single()
  if (!tokenData) return new Response('Invalid token', { status: 404 })
  if (new Date(tokenData.expires_at) < new Date()) return new Response('Token expired', { status: 410 })

  const ownerUid = tokenData.owner_uid

  const [{ data: gameData }, { data: profileData }] = await Promise.all([
    supabaseAdmin.from('games').select('*, shots(*)').eq('id', gameId).eq('user_id', ownerUid).single(),
    supabaseAdmin.from('users').select('display_name, avatar').eq('id', ownerUid).single(),
  ])
  if (!gameData) return new Response('Game not found', { status: 404 })

  const shots = (gameData.shots as Array<{ type: string; is_make: boolean; x: number | null; y: number | null }> ?? [])
    .map(s => ({ type: s.type, isMake: s.is_make, x: s.x ?? undefined, y: s.y ?? undefined }))

  const stats      = calcStats(shots)
  const playerName = ((profileData?.display_name as string) || 'PLAYER').toUpperCase()
  const opponent   = ((gameData.name as string) || '').toUpperCase()
  const rawSeason  = (gameData.season as string) || ''
  const season     = rawSeason.toUpperCase()
  const dateStr    = new Date(gameData.date as number)
    .toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    .toUpperCase()

  let teamName = 'YOUR TEAM'
  if (rawSeason) {
    const { data: seasonData } = await supabaseAdmin
      .from('seasons').select('team_name').eq('user_id', ownerUid).eq('name', rawSeason).single()
    if (seasonData?.team_name) teamName = seasonData.team_name.toUpperCase()
  }

  const hasScore = !!(gameData.my_team_score && gameData.opponent_score)
  const isWin    = hasScore && Number(gameData.my_team_score) > Number(gameData.opponent_score)
  const isLoss   = hasScore && Number(gameData.my_team_score) < Number(gameData.opponent_score)

  let avatarSrc: string | null = null
  const avatarUrl = (profileData?.avatar as string) || ''
  if (avatarUrl && isAllowedRemoteImageUrl(avatarUrl, allowedImageHosts)) {
    try {
      const res  = await fetch(avatarUrl)
      const buf  = await res.arrayBuffer()
      const mime = res.headers.get('content-type') || 'image/jpeg'
      avatarSrc  = `data:${mime};base64,${Buffer.from(buf).toString('base64')}`
    } catch { /* no avatar */ }
  }

  const fontDir   = join(process.cwd(), 'node_modules/@fontsource/inter/files')
  const fontBold  = readFileSync(join(fontDir, 'inter-latin-700-normal.woff'))
  const fontBlack = readFileSync(join(fontDir, 'inter-latin-900-normal.woff'))

  const idProps = {
    avatarSrc, playerName, season, teamName, opponent,
    hasScore, isWin, isLoss,
    myScore: gameData.my_team_score, oppScore: gameData.opponent_score,
  }

  const cardRadius = Math.round(24 * S)

  // Image height per tab (card content + ~120px breathing room)
  const H = tab === 'mvp' ? 1420 : tab === 'shotmap' ? 1580 : 1440

  // ── Performance ────────────────────────────────────────────────────────────
  const performanceCard = (
    <div style={{
      width: '100%', background: '#111', border: '1px solid #1d1d1d',
      borderRadius: cardRadius, overflow: 'hidden', display: 'flex', flexDirection: 'column',
    }}>
      <div style={{ height: Math.round(3 * S), background: 'linear-gradient(90deg, #ff9159, #ff6b35 45%, rgba(17,17,17,0))' }} />
      <IdentityBlock {...idProps} />
      <div style={{ height: 1, background: '#1e1e1e', margin: `0 ${Math.round(20 * S)}px` }} />

      <div style={{ display: 'flex', padding: `${Math.round(16 * S)}px ${Math.round(20 * S)}px ${Math.round(14 * S)}px` }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: Math.round(9 * S), fontWeight: 900, color: '#444', letterSpacing: 2 }}>POINTS</span>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: Math.round(4 * S), marginTop: Math.round(2 * S) }}>
            <span style={{ fontSize: Math.round(56 * S), fontWeight: 900, color: ACCENT, lineHeight: 1, letterSpacing: -3 }}>{stats.pts}</span>
            <span style={{ fontSize: Math.round(13 * S), fontWeight: 700, color: '#3a3a3a' }}>PTS</span>
          </div>
        </div>
        <div style={{ width: 1, background: '#1e1e1e', margin: `${Math.round(4 * S)}px ${Math.round(16 * S)}px`, alignSelf: 'stretch' }} />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: Math.round(9 * S), fontWeight: 900, color: '#444', letterSpacing: 2 }}>EFFICIENCY</span>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: Math.round(4 * S), marginTop: Math.round(2 * S) }}>
            <span style={{ fontSize: Math.round(56 * S), fontWeight: 900, color: CYAN, lineHeight: 1, letterSpacing: -3 }}>{stats.fgPct}</span>
            <span style={{ fontSize: Math.round(13 * S), fontWeight: 700, color: '#3a3a3a' }}>FG%</span>
          </div>
        </div>
      </div>

      <div style={{ padding: `0 ${Math.round(20 * S)}px ${Math.round(16 * S)}px`, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: Math.round(9 * S), fontWeight: 900, color: '#333', letterSpacing: 2, marginBottom: Math.round(12 * S) }}>SHOOTING</span>
        {[
          { label: '3-Point',    pct: stats.fg3Pct, color: ACCENT },
          { label: '2-Point',    pct: stats.fg2Pct, color: CYAN   },
          { label: 'Free Throw', pct: stats.ftPct,  color: '#555' },
        ].map(({ label, pct, color }) => (
          <div key={label} style={{ marginBottom: Math.round(10 * S), display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: Math.round(4 * S) }}>
              <span style={{ fontSize: Math.round(11 * S), fontWeight: 600, color: '#555' }}>{label}</span>
              <span style={{ fontSize: Math.round(11 * S), fontWeight: 900, color: '#fff' }}>{pct}%</span>
            </div>
            {bar(pct, color)}
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: Math.round(8 * S), padding: `0 ${Math.round(20 * S)}px ${Math.round(18 * S)}px` }}>
        {[
          { label: 'BLK', value: stats.blk, color: CYAN   },
          { label: 'REB', value: stats.reb, color: ACCENT },
          { label: 'STL', value: stats.stl, color: PURPLE },
        ].map(({ label, value, color }) => (
          <div key={label} style={{
            flex: 1, background: '#161616', borderRadius: Math.round(14 * S),
            padding: `${Math.round(12 * S)}px 0`,
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            borderTop: `${Math.round(2 * S)}px solid ${color}55`,
          }}>
            <span style={{ fontSize: Math.round(26 * S), fontWeight: 900, color, lineHeight: 1 }}>{value}</span>
            <span style={{ fontSize: Math.round(9 * S), fontWeight: 900, color: '#3a3a3a', letterSpacing: 2, marginTop: Math.round(5 * S) }}>{label}</span>
          </div>
        ))}
      </div>

      <div style={{ padding: `${Math.round(12 * S)}px ${Math.round(20 * S)}px`, borderTop: '1px solid #161616', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: Math.round(4 * S), fontSize: Math.round(11 * S), fontWeight: 900, color: ACCENT }}>
          <BallMark size={Math.round(12 * S)} /> HOOPDIARY
        </span>
        <span style={{ fontSize: Math.round(10 * S), fontWeight: 700, color: '#2e2e2e' }}>{dateStr}</span>
      </div>
    </div>
  )

  // ── Shot Map ───────────────────────────────────────────────────────────────
  const shotMapCard = (
    <div style={{
      width: '100%', background: '#111', border: '1px solid #1d1d1d',
      borderRadius: cardRadius, overflow: 'hidden', display: 'flex', flexDirection: 'column',
    }}>
      <div style={{ height: Math.round(3 * S), background: 'linear-gradient(90deg, #06b6d4, #0891b2 45%, rgba(17,17,17,0))' }} />
      <IdentityBlock {...idProps} />
      <div style={{ height: 1, background: '#1e1e1e', margin: `0 ${Math.round(20 * S)}px` }} />

      <div style={{ padding: `${Math.round(16 * S)}px ${Math.round(20 * S)}px ${Math.round(20 * S)}px`, display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: Math.round(14 * S) }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: Math.round(8 * S) }}>
            <div style={{ width: Math.round(3 * S), height: Math.round(14 * S), background: CYAN, borderRadius: 2 }} />
            <span style={{ fontSize: Math.round(11 * S), fontWeight: 900, color: '#fff', letterSpacing: 2 }}>SHOT MAP</span>
          </div>
          <div style={{ display: 'flex', gap: Math.round(12 * S) }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: Math.round(5 * S) }}>
              <div style={{ width: Math.round(8 * S), height: Math.round(8 * S), borderRadius: Math.round(4 * S), background: '#4caf50' }} />
              <span style={{ fontSize: Math.round(11 * S), color: '#555' }}>Made</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: Math.round(5 * S) }}>
              <MissMark size={Math.round(11 * S)} />
              <span style={{ fontSize: Math.round(11 * S), color: '#555' }}>Miss</span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', borderRadius: Math.round(16 * S), overflow: 'hidden', background: '#1a1a1a' }}>
          <CourtSVG shots={shots} />
        </div>

        <div style={{ display: 'flex', marginTop: Math.round(12 * S), background: '#161616', borderRadius: Math.round(14 * S), overflow: 'hidden' }}>
          {[
            { label: 'FG%',  value: `${stats.fgPct}%`,  color: CYAN   },
            { label: '3PT%', value: `${stats.fg3Pct}%`, color: ACCENT },
            { label: 'BLK',  value: String(stats.blk),  color: CYAN   },
            { label: 'REB',  value: String(stats.reb),  color: ACCENT },
            { label: 'STL',  value: String(stats.stl),  color: PURPLE },
          ].map(({ label, value, color }, i) => (
            <div key={label} style={{
              flex: 1, padding: `${Math.round(10 * S)}px 0`,
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              borderLeft: i > 0 ? '1px solid #1e1e1e' : 'none',
            }}>
              <span style={{ fontSize: Math.round(16 * S), fontWeight: 900, color, lineHeight: 1 }}>{value}</span>
              <span style={{ fontSize: Math.round(8 * S), fontWeight: 700, color: '#3a3a3a', letterSpacing: 1, marginTop: Math.round(4 * S) }}>{label}</span>
            </div>
          ))}
        </div>
      </div>

      <div style={{ padding: `${Math.round(12 * S)}px ${Math.round(20 * S)}px`, borderTop: '1px solid #161616', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: Math.round(4 * S), fontSize: Math.round(11 * S), fontWeight: 900, color: ACCENT }}>
          <BallMark size={Math.round(12 * S)} /> HOOPDIARY
        </span>
        <span style={{ fontSize: Math.round(10 * S), fontWeight: 700, color: '#2e2e2e' }}>{dateStr}</span>
      </div>
    </div>
  )

  // ── MVP ────────────────────────────────────────────────────────────────────
  // NOTE: Satori does not support multi-layer backgrounds ("gradient, color")
  // and has limited position:absolute support — use single gradient + flex layout only.
  const mvpCard = (
    <div style={{
      width: '100%', background: '#111', border: '1px solid #1d1d1d',
      borderRadius: cardRadius, overflow: 'hidden', display: 'flex', flexDirection: 'column',
    }}>
      {/* Hero header — single gradient (no multi-background), accent bar as first flex child */}
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        background: 'radial-gradient(ellipse at 50% 0%, rgba(255,145,89,0.28) 0%, rgba(13,13,13,1) 70%)',
        paddingBottom: Math.round(28 * S),
      }}>
        <div style={{ height: Math.round(3 * S), background: 'linear-gradient(90deg, #ff9159, #ff6b35 45%, rgba(17,17,17,0))', alignSelf: 'stretch' }} />

        {/* Avatar with glow */}
        <div style={{
          width: Math.round(96 * S), height: Math.round(96 * S),
          borderRadius: Math.round(48 * S), flexShrink: 0,
          border: `${Math.round(2.5 * S)}px solid ${ACCENT}`,
          overflow: 'hidden', background: '#1a1a1a',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          marginTop: Math.round(28 * S),
        }}>
          {avatarSrc
            ? <img src={avatarSrc} width={Math.round(96 * S)} height={Math.round(96 * S)} style={{ objectFit: 'cover', borderRadius: 9999 }} />
            : <BallMark size={Math.round(36 * S)} />
          }
        </div>

        <span style={{ fontSize: Math.round(28 * S), fontWeight: 900, color: '#fff', marginTop: Math.round(18 * S), letterSpacing: -0.5, lineHeight: 1.1 }}>{playerName}</span>
        {season && (
          <span style={{ fontSize: Math.round(11 * S), fontWeight: 700, color: CYAN, marginTop: Math.round(6 * S), letterSpacing: 1 }}>{trunc(season, 18)}</span>
        )}
        <div style={{ fontSize: Math.round(10 * S), fontWeight: 700, color: '#444', marginTop: Math.round(4 * S), display: 'flex' }}>
          <span>{trunc(teamName, 13)}</span>
          <span style={{ color: ACCENT, margin: `0 ${Math.round(6 * S)}px` }}>vs</span>
          <span>{trunc(opponent || 'OPPONENT', 13)}</span>
        </div>
        {hasScore && (
          <div style={{ marginTop: Math.round(14 * S), display: 'flex', alignItems: 'center', gap: Math.round(10 * S) }}>
            <span style={{
              fontSize: Math.round(11 * S), fontWeight: 900,
              background: isWin ? '#14532d' : isLoss ? '#7f1d1d' : '#27272a',
              color: isWin ? '#4ade80' : isLoss ? '#f87171' : '#aaa',
              padding: `${Math.round(4 * S)}px ${Math.round(14 * S)}px`,
              borderRadius: Math.round(20 * S),
              border: `1px solid ${isWin ? '#16a34a' : isLoss ? '#dc2626' : '#3f3f46'}`,
            }}>
              {isWin ? 'WIN' : isLoss ? 'LOSS' : 'DRAW'}
            </span>
            <span style={{ fontSize: Math.round(16 * S), fontWeight: 900, color: '#fff' }}>
              {gameData.my_team_score}<span style={{ color: ACCENT }}> – </span>{gameData.opponent_score}
            </span>
          </div>
        )}
      </div>

      {/* PTS hero */}
      <div style={{ padding: `${Math.round(20 * S)}px ${Math.round(20 * S)}px ${Math.round(4 * S)}px`, borderTop: '1px solid #1a1a1a', display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: Math.round(9 * S), fontWeight: 900, color: '#3a3a3a', letterSpacing: 2, marginBottom: Math.round(2 * S) }}>TOTAL POINTS</span>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: Math.round(14 * S) }}>
          <span style={{ fontSize: Math.round(84 * S), fontWeight: 900, color: ACCENT, lineHeight: 1, letterSpacing: -5 }}>{stats.pts}</span>
          <div style={{ paddingBottom: Math.round(10 * S), display: 'flex', flexDirection: 'column', gap: Math.round(7 * S) }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: Math.round(5 * S) }}>
              <span style={{ fontSize: Math.round(11 * S), fontWeight: 700, color: '#3a3a3a' }}>FG</span>
              <span style={{ fontSize: Math.round(16 * S), fontWeight: 900, color: CYAN }}>{stats.fgPct}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* 4-col stat grid — flex, NOT grid (Satori doesn't support CSS grid) */}
      <div style={{
        display: 'flex', padding: `${Math.round(16 * S)}px ${Math.round(20 * S)}px`,
        borderTop: '1px solid #161616',
      }}>
        {[
          { label: 'BLK',  value: stats.blk,    color: CYAN   },
          { label: 'REB',  value: stats.reb,     color: ACCENT },
          { label: 'STL',  value: stats.stl,     color: PURPLE },
          { label: '3PT%', value: stats.fg3Pct,  color: '#888888' },
        ].map(({ label, value, color }, i) => (
          <div key={label} style={{
            flex: 1, textAlign: 'center',
            borderLeft: i > 0 ? '1px solid #1e1e1e' : 'none',
            display: 'flex', flexDirection: 'column', alignItems: 'center',
          }}>
            <span style={{ fontSize: Math.round(30 * S), fontWeight: 900, color, lineHeight: 1 }}>{value}</span>
            <span style={{ fontSize: Math.round(9 * S), fontWeight: 900, color: '#3a3a3a', letterSpacing: 1.5, marginTop: Math.round(5 * S) }}>{label}</span>
            <div style={{ height: Math.round(2 * S), width: '40%', background: `${color}44`, borderRadius: 2, marginTop: Math.round(6 * S) }} />
          </div>
        ))}
      </div>

      <div style={{ padding: `${Math.round(12 * S)}px ${Math.round(20 * S)}px`, borderTop: '1px solid #161616', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: Math.round(6 * S) }}>
          <BallMark size={Math.round(14 * S)} />
          <span style={{ fontSize: Math.round(11 * S), fontWeight: 900, color: ACCENT }}>HOOPDIARY</span>
        </div>
        <span style={{ fontSize: Math.round(10 * S), fontWeight: 700, color: '#2e2e2e' }}>{dateStr}</span>
      </div>
    </div>
  )

  const card = tab === 'shotmap' ? shotMapCard : tab === 'mvp' ? mvpCard : performanceCard

  const img = new ImageResponse(
    (
      <div style={{
        width: W, height: H, background: '#0d0d0d',
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        fontFamily: 'Inter', padding: `0 ${Math.round(40 * S)}px`,
      }}>
        {card}
      </div>
    ),
    {
      width: W, height: H,
      fonts: [
        { name: 'Inter', data: fontBold,  weight: 700 },
        { name: 'Inter', data: fontBlack, weight: 900 },
      ],
    }
  )
  const buf = await img.arrayBuffer()
  return new Response(buf, {
    status: 200,
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' },
  })
}
