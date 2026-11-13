import { ImageResponse } from 'next/og'
import { NextRequest } from 'next/server'
import { readFileSync } from 'fs'
import { join } from 'path'

export const runtime = 'nodejs'

const ACCENT = '#ff9159'
const BG     = '#0d0d0d'

export async function GET(req: NextRequest) {
  const w = parseInt(req.nextUrl.searchParams.get('w') ?? '1290', 10)
  const h = parseInt(req.nextUrl.searchParams.get('h') ?? '2796', 10)

  const fontBlack = readFileSync(
    join(process.cwd(), 'node_modules/@fontsource/inter/files/inter-latin-900-normal.woff')
  )
  const fontBold = readFileSync(
    join(process.cwd(), 'node_modules/@fontsource/inter/files/inter-latin-700-normal.woff')
  )

  // Basketball SVG paths (inline, no emoji dependency)
  const ballR   = Math.round(w * 0.18)  // scales with card width
  const strokeW = Math.round(ballR * 0.05)

  return new ImageResponse(
    (
      <div style={{
        width: w, height: h,
        background: BG,
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        fontFamily: 'Inter',
        gap: Math.round(h * 0.025),
      }}>
        {/* Basketball icon */}
        <svg
          width={ballR * 2} height={ballR * 2}
          viewBox={`0 0 ${ballR * 2} ${ballR * 2}`}
          style={{ display: 'block' }}
        >
          <circle cx={ballR} cy={ballR} r={ballR - strokeW / 2}
            fill="none" stroke={ACCENT} strokeWidth={strokeW} />
          {/* Vertical seam */}
          <path d={`M ${ballR} ${strokeW / 2} Q ${ballR * 1.6} ${ballR} ${ballR} ${ballR * 2 - strokeW / 2}`}
            fill="none" stroke={ACCENT} strokeWidth={strokeW} />
          <path d={`M ${ballR} ${strokeW / 2} Q ${ballR * 0.4} ${ballR} ${ballR} ${ballR * 2 - strokeW / 2}`}
            fill="none" stroke={ACCENT} strokeWidth={strokeW} />
          {/* Horizontal seam */}
          <line x1={strokeW / 2} y1={ballR} x2={ballR * 2 - strokeW / 2} y2={ballR}
            stroke={ACCENT} strokeWidth={strokeW} />
        </svg>

        {/* Brand name */}
        <span style={{
          fontSize: Math.round(w * 0.075),
          fontWeight: 900,
          color: ACCENT,
          letterSpacing: Math.round(w * 0.005),
        }}>
          HOOPDIARY
        </span>

        {/* Tagline */}
        <span style={{
          fontSize: Math.round(w * 0.032),
          fontWeight: 700,
          color: '#2a2a2a',
          letterSpacing: Math.round(w * 0.002),
        }}>
          Track every game.
        </span>
      </div>
    ),
    {
      width: w,
      height: h,
      fonts: [
        { name: 'Inter', data: fontBlack, weight: 900 },
        { name: 'Inter', data: fontBold,  weight: 700 },
      ],
      headers: {
        // Cache at CDN for 7 days — splash images rarely change
        'Cache-Control': 'public, max-age=604800, immutable',
      },
    }
  )
}
