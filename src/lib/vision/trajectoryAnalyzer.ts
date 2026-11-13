import type { HoopROI } from '@/types/shotTracker'

export interface NormalizedPoint {
  x: number
  y: number
}

export function ballIsInAttemptZone(
  point: NormalizedPoint | null,
  roi: HoopROI,
): boolean {
  if (point === null) {
    return false
  }

  const padding = roi.width * 0.75
  const left = Math.max(0, roi.x - padding)
  const right = Math.min(1, roi.x + roi.width + padding)
  const top = Math.max(0, roi.y - roi.height * 1.8)
  const bottom = roi.y + roi.height * 0.35

  return (
    point.x >= left &&
    point.x <= right &&
    point.y >= top &&
    point.y <= bottom
  )
}

export function ballCrossedHoopPlane(
  trajectory: NormalizedPoint[],
  roi: HoopROI,
): boolean {
  if (trajectory.length < 3) {
    return false
  }

  const recent = trajectory.slice(-5)
  const hoopCenterY = roi.y + roi.height / 2
  const left = roi.x
  const right = roi.x + roi.width

  for (let index = 1; index < recent.length; index += 1) {
    const previous = recent[index - 1]
    const current = recent[index]
    const crossedDown =
      previous.y < hoopCenterY && current.y >= hoopCenterY

    if (!crossedDown) {
      continue
    }

    const verticalDelta = current.y - previous.y

    if (verticalDelta <= 0) {
      continue
    }

    const progress = (hoopCenterY - previous.y) / verticalDelta
    const crossingX = previous.x + (current.x - previous.x) * progress

    if (crossingX >= left && crossingX <= right) {
      return true
    }
  }

  return false
}
