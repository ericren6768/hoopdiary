export interface HSV {
  h: number
  s: number
  v: number
}

export interface Point {
  x: number
  y: number
}

export interface BallCandidate extends Point {
  radius: number
  pixelCount: number
}

export type ImageDataLike = Pick<ImageData, 'width' | 'height' | 'data'>

export function rgbToHsv(r: number, g: number, b: number): HSV {
  const red = r / 255
  const green = g / 255
  const blue = b / 255
  const max = Math.max(red, green, blue)
  const min = Math.min(red, green, blue)
  const delta = max - min
  let h = 0

  if (delta !== 0) {
    if (max === red) {
      h = 60 * (((green - blue) / delta) % 6)
    } else if (max === green) {
      h = 60 * ((blue - red) / delta + 2)
    } else {
      h = 60 * ((red - green) / delta + 4)
    }
  }

  if (h < 0) {
    h += 360
  }

  return {
    h,
    s: max === 0 ? 0 : delta / max,
    v: max,
  }
}

export function isOrangePixel(r: number, g: number, b: number): boolean {
  const { h, s, v } = rgbToHsv(r, g, b)

  return h >= 10 && h <= 30 && s >= 0.45 && v >= 0.3
}

export function detectOrangeBallCandidate(
  imageData: ImageDataLike,
  minPixels = 12,
  maxPixelsRatio = 0.25,
): BallCandidate | null {
  const { width, height, data } = imageData

  if (
    width <= 0 ||
    height <= 0 ||
    minPixels < 1 ||
    maxPixelsRatio <= 0 ||
    data.length < width * height * 4
  ) {
    return null
  }

  let pixelCount = 0
  let xTotal = 0
  let yTotal = 0

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4

      if (isOrangePixel(data[offset], data[offset + 1], data[offset + 2])) {
        pixelCount += 1
        xTotal += x
        yTotal += y
      }
    }
  }

  if (
    pixelCount < minPixels ||
    pixelCount > width * height * maxPixelsRatio
  ) {
    return null
  }

  return {
    x: xTotal / pixelCount / width,
    y: yTotal / pixelCount / height,
    radius: Math.sqrt(pixelCount / Math.PI) / Math.max(width, height),
    pixelCount,
  }
}
