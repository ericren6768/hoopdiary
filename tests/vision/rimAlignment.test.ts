import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  analyzeRoiVisualReference,
  roiMatchesVisualReference,
} from '../../src/lib/vision/rimAlignment'
import type { ImageDataLike } from '../../src/lib/vision/colorDetect'
import type { HoopROI } from '../../src/types/shotTracker'

const roi: HoopROI = {
  x: 0,
  y: 0,
  width: 1,
  height: 1,
  savedAt: 1,
}

function createImageData(
  width: number,
  height: number,
  valueAt: (x: number, y: number) => [number, number, number],
): ImageDataLike {
  const data = new Uint8ClampedArray(width * height * 4)

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4
      const [r, g, b] = valueAt(x, y)

      data[offset] = r
      data[offset + 1] = g
      data[offset + 2] = b
      data[offset + 3] = 255
    }
  }

  return { width, height, data }
}

test('matches a current rim crop with the saved visual reference', () => {
  const imageData = createImageData(4, 4, (x) =>
    x < 2 ? [230, 230, 230] : [30, 30, 30],
  )
  const reference = analyzeRoiVisualReference(imageData, roi, 1000)

  assert.notEqual(reference, null)
  assert.equal(roiMatchesVisualReference(imageData, roi, reference!), true)
})

test('rejects a current rim crop that no longer resembles calibration', () => {
  const referenceImageData = createImageData(4, 4, (x) =>
    x < 2 ? [230, 230, 230] : [30, 30, 30],
  )
  const currentImageData = createImageData(4, 4, () => [30, 30, 30])
  const reference = analyzeRoiVisualReference(referenceImageData, roi, 1000)

  assert.notEqual(reference, null)
  assert.equal(
    roiMatchesVisualReference(currentImageData, roi, reference!),
    false,
  )
})
