'use client'

import { useRef } from 'react'
import { ShotAction, ShotType, getShotZone } from '@/types/game'
import { buildShotDensityHeatmap } from '@/lib/shotChartHeatmap'

interface ShotChartProps {
  mode: 'interactive' | 'view'
  shots?: ShotAction[]
  onCourtTap?: (x: number, y: number, type: '3PT' | '2PT' | 'FT') => void
  width?: number
  showHeatmap?: boolean
}

const CW = 500
const CH = 540
const HOOP_CX = 250
const HOOP_CY = 54
const ARC_R = 210

const LINE = 'rgba(255,255,255,0.8)'

export default function ShotChart({
  mode, shots = [], onCourtTap, width = 360, showHeatmap = false,
}: ShotChartProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const courtH = 425
  const h = width * (courtH / CW)

  const determineType = (x: number, y: number): '3PT' | '2PT' | 'FT' => {
    if (x >= 220 && x <= 280 && y >= 165 && y <= 215) return ShotType.FREE_THROW as any
    const zone = getShotZone(x, y)
    if (zone === 'corner3_left' || zone === 'corner3_right' || zone === 'above_arc_3') {
      return ShotType.THREE_PT as any
    }
    return ShotType.TWO_PT as any
  }

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (mode !== 'interactive' || !onCourtTap) return
    const rect = svgRef.current!.getBoundingClientRect()
    const lx = e.clientX - rect.left
    const ly = e.clientY - rect.top
    const svgX = (lx / rect.width) * CW
    const svgY = (ly / rect.height) * courtH
    onCourtTap(svgX, svgY, determineType(svgX, svgY))
  }

  const heatmapPoints = (showHeatmap && mode === 'view')
    ? buildShotDensityHeatmap(shots.filter(shot => shot.type === '3PT' || shot.type === '2PT'), CW, courtH)
    : null

  return (
    <svg
      ref={svgRef}
      width={width}
      height={h}
      viewBox={`0 0 ${CW} ${courtH}`}
      style={{ display: 'block', cursor: mode === 'interactive' ? 'crosshair' : 'default', borderRadius: 8, background: mode === 'view' ? 'transparent' : '#1f2529', border: '2px solid #333' }}
      onClick={handleClick}
    >
      <defs>
        <filter id="glow-made" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blur"/>
          <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
        <filter id="glow-miss" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="blur"/>
          <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
        <filter id="heatmap-soften" x="-70%" y="-70%" width="240%" height="240%">
          <feGaussianBlur stdDeviation="11" />
        </filter>
        <radialGradient id="shot-density-gradient" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(239,68,68,1)" />
          <stop offset="30%" stopColor="rgba(249,115,22,0.92)" />
          <stop offset="54%" stopColor="rgba(250,204,21,0.72)" />
          <stop offset="75%" stopColor="rgba(34,197,94,0.34)" />
          <stop offset="100%" stopColor="rgba(59,130,246,0)" />
        </radialGradient>
      </defs>

      {/* Court bg */}
      <rect x="0" y="0" width={CW} height={courtH} fill={mode === 'view' ? 'transparent' : '#1f2529'} />

      {/* Shot density heatmap */}
      {heatmapPoints && (
        <g filter="url(#heatmap-soften)" opacity="0.95">
          {heatmapPoints.map((point, index) => {
            const radius = 26 + point.intensity * 48
            const opacity = 0.16 + point.intensity * 0.62
            return (
              <circle
                key={`${point.x}-${point.y}-${index}`}
                cx={point.x}
                cy={point.y}
                r={radius}
                fill="url(#shot-density-gradient)"
                opacity={opacity}
              />
            )
          })}
        </g>
      )}

      {/* Mid-court line */}
      <line x1="15" y1="420" x2="485" y2="420" stroke={LINE} strokeWidth="2" />
      {/* Paint */}
      <rect x="170" y="0" width="160" height="190" fill="none" stroke={LINE} strokeWidth="3" />
      {/* FT circle */}
      <path d="M 190 190 A 60 60 0 0 1 310 190" fill="none" stroke={LINE} strokeWidth="3" strokeDasharray="8,8" />
      <path d="M 190 190 A 60 60 0 0 0 310 190" fill="none" stroke={LINE} strokeWidth="3" />
      {/* 3PT lines */}
      <line x1="45" y1="0" x2="45" y2="100" stroke={LINE} strokeWidth="3" />
      <line x1="455" y1="0" x2="455" y2="100" stroke={LINE} strokeWidth="3" />
      <path d="M 45 100 A 210 210 0 0 0 455 100" fill="none" stroke={LINE} strokeWidth="3" />
      {/* Backboard & hoop */}
      <line x1="220" y1="40" x2="280" y2="40" stroke={LINE} strokeWidth="4" />
      <line x1="250" y1="40" x2="250" y2="46" stroke={LINE} strokeWidth="3" />
      <circle cx="250" cy="54" r="8" fill="none" stroke={LINE} strokeWidth="3" />
      {/* Restricted area */}
      <path d="M 210 54 A 40 40 0 0 0 290 54" fill="none" stroke={LINE} strokeWidth="2" />
      {/* Half-court arc */}
      <path d="M 205 420 A 60 60 0 0 1 295 420" fill="none" stroke={LINE} strokeWidth="3" />

      {/* FT button (interactive) */}
      {mode === 'interactive' && (
        <g>
          <circle cx="250" cy="190" r="22" fill="rgba(0,0,0,0.35)" />
          <text x="250" y="195" fill="#fff" fontSize="14" fontWeight="bold" textAnchor="middle">FT</text>
        </g>
      )}

      {/* Shot dots */}
      {!showHeatmap && shots.map((shot) => {
        if (shot.x == null || shot.y == null) return null
        if (shot.type !== '3PT' && shot.type !== '2PT') return null
        const cx = Math.max(6, Math.min(CW - 6, shot.x))
        const cy = Math.max(6, Math.min(courtH - 6, shot.y))
        return shot.isMake ? (
          <circle key={shot.id} cx={cx} cy={cy} r="6"
            fill="rgba(76,175,80,0.95)" stroke="rgba(129,199,132,0.6)" strokeWidth="2"
            filter="url(#glow-made)">
            <animate attributeName="r" from="0" to="6" dur="0.3s"
              calcMode="spline" keySplines="0.34 1.56 0.64 1" fill="freeze"/>
            <animate attributeName="opacity" from="0" to="1" dur="0.15s" fill="freeze"/>
          </circle>
        ) : (
          <g key={shot.id} filter="url(#glow-miss)">
            <path
              d={`M ${cx-5} ${cy-5} L ${cx+5} ${cy+5} M ${cx+5} ${cy-5} L ${cx-5} ${cy+5}`}
              stroke="rgba(229,57,53,0.9)" strokeWidth="3" strokeLinecap="round">
              <animate attributeName="opacity" from="0" to="1" dur="0.2s" fill="freeze"/>
              <animate attributeName="stroke-width" from="0" to="3" dur="0.25s"
                calcMode="spline" keySplines="0.34 1.56 0.64 1" fill="freeze"/>
            </path>
          </g>
        )
      })}

      {/* Heatmap legend */}
      {heatmapPoints && heatmapPoints.length > 0 && (
        <g>
          <text x="16" y="414" fill="rgba(255,255,255,0.58)" fontSize="10" fontWeight="bold">LOW VOLUME</text>
          <rect x="88" y="405" width="112" height="9" rx="4.5" fill="url(#shot-density-gradient)" opacity="0.9" />
          <text x="210" y="414" fill="rgba(255,255,255,0.58)" fontSize="10" fontWeight="bold">HIGH VOLUME</text>
        </g>
      )}
    </svg>
  )
}
