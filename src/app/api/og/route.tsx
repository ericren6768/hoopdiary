import { ImageResponse } from 'next/og'
import { readFileSync } from 'fs'
import { join } from 'path'

export const runtime = 'nodejs'

const W = 1200, H = 630
const ACCENT = '#ff9159'
const BG     = '#0d0d0d'

export async function GET() {
  const fontBlack = readFileSync(
    join(process.cwd(), 'node_modules/@fontsource/inter/files/inter-latin-900-normal.woff')
  )
  const fontBold = readFileSync(
    join(process.cwd(), 'node_modules/@fontsource/inter/files/inter-latin-700-normal.woff')
  )
  const iconData = readFileSync(join(process.cwd(), 'public/icon-192.png'))
  const iconSrc  = `data:image/png;base64,${iconData.toString('base64')}`

  return new ImageResponse(
    (
      <div style={{ width: W, height: H, background: BG, display: 'flex', fontFamily: 'Inter' }}>

        {/* Left: content */}
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '60px 72px', flex: 1 }}>

          {/* Brand */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 32 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={iconSrc} width={48} height={48} style={{ borderRadius: 12 }} alt="" />
            <span style={{ fontSize: 32, fontWeight: 900, color: ACCENT, letterSpacing: '-0.5px' }}>HoopDiary</span>
          </div>

          {/* Headline */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0, marginBottom: 40 }}>
            <span style={{ fontSize: 72, fontWeight: 900, color: '#ffffff', letterSpacing: '-3px', lineHeight: '1.05' }}>
              Track Every Rep.
            </span>
            <span style={{ fontSize: 72, fontWeight: 900, color: ACCENT, letterSpacing: '-3px', lineHeight: '1.05' }}>
              Own Your Game.
            </span>
          </div>

          {/* Feature pills */}
          <div style={{ display: 'flex', gap: 10 }}>
            {['Shot Tracking', 'Season Stats', 'Training Log'].map(f => (
              <div key={f} style={{
                padding: '9px 20px',
                borderRadius: 24,
                background: '#1a1a1a',
                border: '1.5px solid #2a2a2a',
                fontSize: 17,
                fontWeight: 700,
                color: '#666',
              }}>
                {f}
              </div>
            ))}
          </div>
        </div>

        {/* Right: basketball icon */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 320, paddingRight: 60 }}>
          <svg width="230" height="230" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="44" fill="none" stroke={ACCENT} strokeWidth="2" opacity="0.12"/>
            <circle cx="50" cy="50" r="32" fill="none" stroke={ACCENT} strokeWidth="1.5" opacity="0.08"/>
            <circle cx="50" cy="50" r="44" fill="none" stroke={ACCENT} strokeWidth="5"/>
            <path d="M 50 6 Q 80 50 50 94" fill="none" stroke={ACCENT} strokeWidth="5"/>
            <path d="M 50 6 Q 20 50 50 94" fill="none" stroke={ACCENT} strokeWidth="5"/>
            <line x1="6" y1="50" x2="94" y2="50" stroke={ACCENT} strokeWidth="5"/>
          </svg>
        </div>

      </div>
    ),
    {
      width: W,
      height: H,
      fonts: [
        { name: 'Inter', data: fontBlack, weight: 900 },
        { name: 'Inter', data: fontBold,  weight: 700 },
      ],
      headers: {
        'Cache-Control': 'public, max-age=86400',
      },
    }
  )
}
