import type { ImageDataLike } from '@/lib/vision/colorDetect'
import type { HoopROI, HoopVisualReference } from '@/types/shotTracker'

const MIN_ROI_PIXELS = 16
const LUMA_MEAN_TOLERANCE = 0.24
const LUMA_STD_DEV_TOLERANCE = 0.18
const EDGE_DENSITY_TOLERANCE = 0.2
const MAX_ALIGNMENT_SCORE = 1

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

function getRoiBounds(imageData: ImageDataLike, roi: HoopROI) {
  const left = clamp(Math.floor(roi.x * imageData.width), 0, imageData.width - 1)
  const top = clamp(Math.floor(roi.y * imageData.height), 0, imageData.height - 1)
  const right = clamp(
    Math.ceil((roi.x + roi.width) * imageData.width),
    left + 1,
    imageData.width,
  )
  const bottom = clamp(
    Math.ceil((roi.y + roi.height) * imageData.height),
    top + 1,
    imageData.height,
  )

  return { left, top, right, bottom }
}

function getLuma(imageData: ImageDataLike, x: number, y: number): number {
  const offset = (y * imageData.width + x) * 4
  const r = imageData.data[offset]
  const g = imageData.data[offset + 1]
  const b = imageData.data[offset + 2]

  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

export function analyzeRoiVisualReference(
  imageData: ImageDataLike,
  roi: HoopROI,
  sampledAt = Date.now(),
): HoopVisualReference | null {
  if (
    imageData.width <= 0 ||
    imageData.height <= 0 ||
    imageData.data.length < imageData.width * imageData.height * 4
  ) {
    return null
  }

  const { left, top, right, bottom } = getRoiBounds(imageData, roi)
  const pixelCount = (right - left) * (bottom - top)

  if (pixelCount < MIN_ROI_PIXELS) {
    return null
  }

  let lumaTotal = 0
  let lumaSquaredTotal = 0
  let edgeCount = 0
  let edgeComparisons = 0

  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const luma = getLuma(imageData, x, y)

      lumaTotal += luma
      lumaSquaredTotal += luma * luma

      if (x + 1 < right) {
        edgeComparisons += 1
        if (Math.abs(luma - getLuma(imageData, x + 1, y)) > 0.18) {
          edgeCount += 1
        }
      }

      if (y + 1 < bottom) {
        edgeComparisons += 1
        if (Math.abs(luma - getLuma(imageData, x, y + 1)) > 0.18) {
          edgeCount += 1
        }
      }
    }
  }

  const lumaMean = lumaTotal / pixelCount
  const variance = Math.max(0, lumaSquaredTotal / pixelCount - lumaMean * lumaMean)

  return {
    lumaMean,
    lumaStdDev: Math.sqrt(variance),
    edgeDensity: edgeComparisons > 0 ? edgeCount / edgeComparisons : 0,
    sampledAt,
  }
}

export function roiMatchesVisualReference(
  imageData: ImageDataLike,
  roi: HoopROI,
  reference: HoopVisualReference,
): boolean {
  const current = analyzeRoiVisualReference(imageData, roi)

  if (!current) {
    return false
  }

  const score =
    Math.abs(current.lumaMean - reference.lumaMean) / LUMA_MEAN_TOLERANCE +
    Math.abs(current.lumaStdDev - reference.lumaStdDev) / LUMA_STD_DEV_TOLERANCE +
    Math.abs(current.edgeDensity - reference.edgeDensity) / EDGE_DENSITY_TOLERANCE

  return score <= MAX_ALIGNMENT_SCORE
}
