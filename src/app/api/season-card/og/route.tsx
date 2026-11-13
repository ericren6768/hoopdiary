import { ImageResponse } from 'next/og'
import { NextRequest } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { readFileSync } from 'fs'
import { join } from 'path'
import { getTrustedImageHostsFromEnv, isAllowedRemoteImageUrl } from '@/lib/apiSecurity'

export const runtime = 'nodejs'

const ACCENT = '#ff9159'
const CYAN   = '#06b6d4'
const W = 1080
const H = 2100
const S = 2.6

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

function bar(pct: number, color: string) {
  return (
    <div style={{ height: Math.round(4 * S), background: '#1a1a1a', borderRadius: 4, width: '100%', display: 'flex' }}>
      <div style={{ height: '100%', width: `${Math.min(pct, 100)}%`, background: color, borderRadius: 4, display: 'flex' }} />
    </div>
  )
}

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization')
  const token = authHeader?.replace('Bearer ', '')
  if (!token) return new Response('Unauthorized', { status: 401 })

  const { data: { user } } = await supabaseAdmin.auth.getUser(token)
  if (!user) return new Response('Invalid token', { status: 401 })
  const uid = user.id

  const q = req.nextUrl.searchParams
  const season       = q.get('season')       || ''
  const pts          = q.get('pts')          || '0'
  const games        = q.get('games')        || '0'
  const fgPct        = q.get('fgPct')        || '0.0'
  const fg3Pct       = q.get('fg3Pct')       || '0.0'
  const fg2Pct       = q.get('fg2Pct')       || '0.0'
  const ftPct        = q.get('ftPct')        || '0.0'
  const ast          = q.get('ast')          || '0'
  const to           = q.get('to')           || '0'
  const stl          = q.get('stl')          || '0'
  const blk          = q.get('blk')          || '0'
  const reb          = q.get('reb')          || '0'
  const wins         = q.get('wins')         || '0'
  const losses       = q.get('losses')       || '0'
  const scored       = q.get('scored')       || '0'
  const teamName     = q.get('teamName')     || ''
  const jerseyNumber = q.get('jerseyNumber') || ''
  const logoUrl      = q.get('logoUrl')      || ''

  const { data: profileData } = await supabaseAdmin.from('users').select('display_name, avatar').eq('id', uid).single()
  const playerName = ((profileData?.display_name as string) || 'PLAYER').toUpperCase()

  let avatarSrc: string | null = null
  const avatarUrl = (profileData?.avatar as string) || null
  if (avatarUrl && isAllowedRemoteImageUrl(avatarUrl, allowedImageHosts)) {
    try {
      const res  = await fetch(avatarUrl)
      const buf  = await res.arrayBuffer()
      const mime = res.headers.get('content-type') || 'image/jpeg'
      avatarSrc  = `data:${mime};base64,${Buffer.from(buf).toString('base64')}`
    } catch { /* no avatar */ }
  }

  let logoSrc: string | null = null
  if (logoUrl && isAllowedRemoteImageUrl(logoUrl, allowedImageHosts)) {
    try {
      const res  = await fetch(logoUrl)
      const buf  = await res.arrayBuffer()
      const mime = res.headers.get('content-type') || 'image/jpeg'
      logoSrc    = `data:${mime};base64,${Buffer.from(buf).toString('base64')}`
    } catch { /* no logo */ }
  }

  const fontDir   = join(process.cwd(), 'node_modules/@fontsource/inter/files')
  const fontBold  = readFileSync(join(fontDir, 'inter-latin-700-normal.woff'))
  const fontBlack = readFileSync(join(fontDir, 'inter-latin-900-normal.woff'))

  const hasRecord = Number(scored) > 0
  const fgWhole   = Math.round(Number(fgPct))
  const fg3Whole  = Math.round(Number(fg3Pct))
  const fg2Whole  = Math.round(Number(fg2Pct))
  const ftWhole   = Math.round(Number(ftPct))

  const img = new ImageResponse(
    (
      <div style={{
        width: W, height: H,
        background: '#0d0d0d',
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        fontFamily: 'Inter',
        padding: `0 ${Math.round(40 * S)}px`,
      }}>
        <div style={{
          width: '100%', display: 'flex', flexDirection: 'column',
          background: '#0d0d0d',
          borderRadius: Math.round(24 * S),
          overflow: 'hidden',
          border: '1px solid rgba(255,255,255,0.06)',
        }}>

          {/* Hero — single gradient (no multi-background), accent bar as first flex child */}
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            background: 'radial-gradient(ellipse at 50% 0%, rgba(255,145,89,0.28) 0%, rgba(13,13,13,1) 68%)',
            paddingBottom: Math.round(24 * S),
          }}>
            <div style={{ height: Math.round(3 * S), background: 'linear-gradient(90deg, #ff9159, #ff6b35 45%, rgba(17,17,17,0))', alignSelf: 'stretch' }} />

            {/* Season badge */}
            <div style={{ display: 'flex', alignItems: 'center', gap: Math.round(8 * S), marginTop: Math.round(28 * S), alignSelf: 'flex-start', marginLeft: Math.round(20 * S) }}>
              {logoSrc && (
                <div style={{ width: Math.round(28 * S), height: Math.round(28 * S), borderRadius: Math.round(7 * S), overflow: 'hidden', display: 'flex', border: '1px solid rgba(255,255,255,0.15)' }}>
                  <img src={logoSrc} width={Math.round(28 * S)} height={Math.round(28 * S)} style={{ objectFit: 'cover', borderRadius: Math.round(7 * S) }} />
                </div>
              )}
              <div style={{
                display: 'flex', alignItems: 'center',
                background: 'rgba(0,0,0,0.5)', border: '1px solid rgba(255,145,89,0.3)',
                borderRadius: 100, padding: `${Math.round(4 * S)}px ${Math.round(12 * S)}px`,
              }}>
                <span style={{ fontSize: Math.round(11 * S), fontWeight: 900, color: ACCENT, letterSpacing: 2 }}>
                  {(season || 'ALL SEASONS').toUpperCase()}
                </span>
              </div>
            </div>

            {/* Avatar */}
            <div style={{
              width: Math.round(96 * S), height: Math.round(96 * S),
              borderRadius: Math.round(48 * S),
              border: `${Math.round(2.5 * S)}px solid ${ACCENT}`,
              overflow: 'hidden', background: '#1a1a1a',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              marginTop: Math.round(16 * S),
            }}>
              {avatarSrc
                ? <img src={avatarSrc} width={Math.round(96 * S)} height={Math.round(96 * S)} style={{ objectFit: 'cover', borderRadius: 9999 }} />
                : <BallMark size={Math.round(38 * S)} />
              }
            </div>

            <span style={{ fontSize: Math.round(26 * S), fontWeight: 900, color: '#fff', marginTop: Math.round(16 * S), letterSpacing: -0.5, lineHeight: 1 }}>
              {playerName}
            </span>
            {teamName && (
              <span style={{ fontSize: Math.round(12 * S), color: 'rgba(255,145,89,0.75)', fontWeight: 700, marginTop: Math.round(8 * S) }}>
                {jerseyNumber ? `#${jerseyNumber} · ` : ''}{teamName}
              </span>
            )}

            <div style={{ height: Math.round(2 * S), background: 'linear-gradient(90deg, #ff9159, #ff6b35 45%, rgba(17,17,17,0))', marginTop: Math.round(24 * S), alignSelf: 'stretch' }} />
          </div>

          {/* Stats body */}
          <div style={{ padding: `${Math.round(16 * S)}px ${Math.round(16 * S)}px 0`, display: 'flex', flexDirection: 'column', gap: Math.round(10 * S) }}>

            {/* PTS + GAMES */}
            <div style={{ display: 'flex', gap: Math.round(10 * S) }}>
              <div style={{ flex: 3, background: 'rgba(255,145,89,0.08)', border: '1px solid rgba(255,145,89,0.2)', borderRadius: Math.round(20 * S), padding: `${Math.round(16 * S)}px ${Math.round(20 * S)}px`, display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: Math.round(9 * S), fontWeight: 900, color: 'rgba(255,145,89,0.5)', letterSpacing: 2 }}>TOTAL POINTS</span>
                <span style={{ fontSize: Math.round(56 * S), fontWeight: 900, color: ACCENT, lineHeight: 1, letterSpacing: -3, marginTop: Math.round(4 * S) }}>{pts}</span>
              </div>
              <div style={{ flex: 2, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: Math.round(20 * S), padding: `${Math.round(16 * S)}px`, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <span style={{ fontSize: Math.round(9 * S), fontWeight: 900, color: '#444', letterSpacing: 2 }}>GAMES</span>
                <span style={{ fontSize: Math.round(44 * S), fontWeight: 900, color: '#fff', lineHeight: 1, letterSpacing: -2 }}>{games}</span>
                {hasRecord && (
                  <span style={{ fontSize: Math.round(11 * S), fontWeight: 700, color: '#555' }}>{wins}W · {losses}L</span>
                )}
              </div>
            </div>

            {/* Shooting */}
            <div style={{ background: '#111', border: '1px solid #1d1d1d', borderRadius: Math.round(20 * S), padding: `${Math.round(14 * S)}px ${Math.round(16 * S)}px`, display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: Math.round(6 * S), marginBottom: Math.round(12 * S) }}>
                <div style={{ width: Math.round(3 * S), height: Math.round(12 * S), background: CYAN, borderRadius: 2 }} />
                <span style={{ fontSize: Math.round(9 * S), fontWeight: 900, color: '#3a3a3a', letterSpacing: 2 }}>SHOOTING</span>
              </div>
              {[
                { l: 'Field Goal',  v: fgPct,   pct: fgWhole,  color: CYAN   },
                { l: '3-Point',     v: fg3Pct,  pct: fg3Whole, color: ACCENT },
                { l: '2-Point',     v: fg2Pct,  pct: fg2Whole, color: ACCENT },
                { l: 'Free Throw',  v: ftPct,   pct: ftWhole,  color: '#666' },
              ].map(({ l, v, pct, color }) => (
                <div key={l} style={{ marginBottom: Math.round(9 * S), display: 'flex', flexDirection: 'column' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: Math.round(4 * S) }}>
                    <span style={{ fontSize: Math.round(11 * S), fontWeight: 600, color: '#555' }}>{l}</span>
                    <span style={{ fontSize: Math.round(11 * S), fontWeight: 900, color: '#fff' }}>{v}%</span>
                  </div>
                  {bar(pct, color)}
                </div>
              ))}
            </div>

            {/* Floor */}
            <div style={{ background: '#111', border: '1px solid #1d1d1d', borderRadius: Math.round(20 * S), padding: `${Math.round(14 * S)}px ${Math.round(16 * S)}px`, display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: Math.round(6 * S), marginBottom: Math.round(12 * S) }}>
                <div style={{ width: Math.round(3 * S), height: Math.round(12 * S), background: ACCENT, borderRadius: 2 }} />
                <span style={{ fontSize: Math.round(9 * S), fontWeight: 900, color: '#3a3a3a', letterSpacing: 2 }}>FLOOR</span>
              </div>
              <div style={{ display: 'flex', gap: Math.round(7 * S) }}>
                {[
                  { l: 'BLK', v: blk, color: CYAN       },
                  { l: 'REB', v: reb, color: ACCENT      },
                  { l: 'STL', v: stl, color: '#a78bfa'   },
                  { l: 'AST', v: ast, color: '#ffffff'    },
                  { l: 'TO',  v: to,  color: '#3a3a3a'   },
                ].map(({ l, v, color }) => (
                  <div key={l} style={{
                    flex: 1, background: '#161616', borderRadius: Math.round(12 * S),
                    padding: `${Math.round(10 * S)}px 0`,
                    display: 'flex', flexDirection: 'column', alignItems: 'center',
                    borderTop: `${Math.round(2 * S)}px solid ${color}55`,
                  }}>
                    <span style={{ fontSize: Math.round(22 * S), fontWeight: 900, color, lineHeight: 1 }}>{v}</span>
                    <span style={{ fontSize: Math.round(9 * S), fontWeight: 900, color: '#3a3a3a', letterSpacing: 1.5, marginTop: Math.round(4 * S) }}>{l}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Footer */}
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: `${Math.round(12 * S)}px ${Math.round(4 * S)}px ${Math.round(16 * S)}px`,
              borderTop: '1px solid #161616',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: Math.round(6 * S) }}>
                <BallMark size={Math.round(16 * S)} />
                <span style={{ fontSize: Math.round(13 * S), fontWeight: 900, color: ACCENT }}>HOOPDIARY</span>
                <span style={{
                  fontSize: Math.round(9 * S), fontWeight: 900, color: CYAN,
                  border: `${Math.round(1.5 * S)}px solid ${CYAN}`,
                  padding: `${Math.round(2 * S)}px ${Math.round(7 * S)}px`,
                  borderRadius: Math.round(20 * S),
                  letterSpacing: 1,
                }}>PLAYER</span>
              </div>
              <span style={{ fontSize: Math.round(10 * S), fontWeight: 700, color: '#2e2e2e' }}>
                {(season || 'ALL SEASONS').toUpperCase()}
              </span>
            </div>
          </div>
        </div>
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
  let buf: ArrayBuffer
  try {
    buf = await img.arrayBuffer()
  } catch (err) {
    console.error('[season-card/og] render error:', err)
    return new Response(`Render failed: ${String(err)}`, { status: 500 })
  }
  return new Response(buf, {
    status: 200,
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' },
  })
}
