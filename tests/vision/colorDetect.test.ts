import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  detectOrangeBallCandidate,
  isOrangePixel,
  rgbToHsv,
} from '../../src/lib/vision/colorDetect'
import type { ImageDataLike } from '../../src/lib/vision/colorDetect'

test('converts RGB to normalized HSV values', () => {
  const hsv = rgbToHsv(230, 100, 20)

  assert.ok(hsv.h >= 10)
  assert.ok(hsv.h <= 30)
  assert.ok(hsv.s > 0.6)
  assert.ok(hsv.v > 0.5)
})

test('detects orange pixels and rejects non-orange pixels', () => {
  assert.equal(isOrangePixel(230, 100, 20), true)
  assert.equal(isOrangePixel(120, 120, 120), false)
  assert.equal(isOrangePixel(20, 80, 230), false)
})

test('detects an orange ball candidate from image data', () => {
  const width = 4
  const height = 4
  const data = new Uint8ClampedArray(width * height * 4)
  const orangePixels = [
    [1, 1],
    [2, 1],
    [1, 2],
    [2, 2],
  ]

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4
      data[offset] = 120
      data[offset + 1] = 120
      data[offset + 2] = 120
      data[offset + 3] = 255
    }
  }

  for (const [x, y] of orangePixels) {
    const offset = (y * width + x) * 4
    data[offset] = 230
    data[offset + 1] = 100
    data[offset + 2] = 20
  }

  const imageData = { width, height, data } satisfies ImageDataLike
  const candidate = detectOrangeBallCandidate(imageData, 4)

  assert.deepEqual(candidate, {
    x: 0.375,
    y: 0.375,
    radius: Math.sqrt(4 / Math.PI) / 4,
    pixelCount: 4,
  })
})

test('returns null for invalid image dimensions', () => {
  const data = new Uint8ClampedArray(0)

  assert.equal(
    detectOrangeBallCandidate({ width: 0, height: 4, data }, 1),
    null,
  )
  assert.equal(
    detectOrangeBallCandidate({ width: 4, height: 0, data }, 1),
    null,
  )
})

test('returns null for invalid minimum pixel count', () => {
  const width = 1
  const height = 1
  const data = new Uint8ClampedArray(width * height * 4)

  assert.equal(detectOrangeBallCandidate({ width, height, data }, 0), null)
})

test('returns null when image data is shorter than the dimensions require', () => {
  const imageData = {
    width: 2,
    height: 2,
    data: new Uint8ClampedArray(15),
  } satisfies ImageDataLike

  assert.equal(detectOrangeBallCandidate(imageData, 1), null)
})
