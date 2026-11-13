export interface ShotHeatmapInput {
  x?: number | null
  y?: number | null
}

export interface ShotHeatmapPoint {
  x: number
  y: number
  intensity: number
}

const DEFAULT_COURT_WIDTH = 500
const DEFAULT_COURT_HEIGHT = 425
const DENSITY_RADIUS = 72

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function isFinitePoint(shot: ShotHeatmapInput): shot is { x: number; y: number } {
  return (
    typeof shot.x === 'number' &&
    typeof shot.y === 'number' &&
    Number.isFinite(shot.x) &&
    Number.isFinite(shot.y)
  )
}

export function buildShotDensityHeatmap(
  shots: ShotHeatmapInput[],
  courtWidth = DEFAULT_COURT_WIDTH,
  courtHeight = DEFAULT_COURT_HEIGHT,
): ShotHeatmapPoint[] {
  const points = shots
    .filter(isFinitePoint)
    .map(shot => ({
      x: clamp(shot.x, 0, courtWidth),
      y: clamp(shot.y, 0, courtHeight),
    }))

  if (points.length === 0) return []

  const densities = points.map(point => {
    return points.reduce((sum, other) => {
      const distance = Math.hypot(point.x - other.x, point.y - other.y)
      if (distance > DENSITY_RADIUS) return sum
      return sum + (1 - distance / DENSITY_RADIUS)
    }, 0)
  })

  const maxDensity = Math.max(...densities)

  return points.map((point, index) => ({
    ...point,
    intensity: maxDensity > 0 ? densities[index] / maxDensity : 1,
  }))
}
