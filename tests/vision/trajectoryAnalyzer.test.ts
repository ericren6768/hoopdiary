import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  ballCrossedHoopPlane,
  ballIsInAttemptZone,
} from '../../src/lib/vision/trajectoryAnalyzer'
import type { HoopROI } from '../../src/types/shotTracker'

const roi: HoopROI = {
  x: 0.4,
  y: 0.4,
  width: 0.2,
  height: 0.15,
  savedAt: 1,
}

test('detects whether the ball is in the attempt zone', () => {
  assert.equal(ballIsInAttemptZone({ x: 0.5, y: 0.32 }, roi), true)
  assert.equal(ballIsInAttemptZone({ x: 0.1, y: 0.32 }, roi), false)
  assert.equal(ballIsInAttemptZone({ x: 0.5, y: 0.8 }, roi), false)
})

test('detects when the ball crosses the hoop plane', () => {
  assert.equal(
    ballCrossedHoopPlane(
      [
        { x: 0.5, y: 0.35 },
        { x: 0.5, y: 0.42 },
        { x: 0.5, y: 0.5 },
      ],
      roi,
    ),
    true,
  )
})

test('does not detect a hoop plane crossing without an above point', () => {
  assert.equal(
    ballCrossedHoopPlane(
      [
        { x: 0.5, y: 0.48 },
        { x: 0.5, y: 0.5 },
        { x: 0.5, y: 0.55 },
      ],
      roi,
    ),
    false,
  )
})

test('does not detect a hoop plane crossing beside the rim', () => {
  assert.equal(
    ballCrossedHoopPlane(
      [
        { x: 0.28, y: 0.35 },
        { x: 0.28, y: 0.42 },
        { x: 0.28, y: 0.5 },
      ],
      roi,
    ),
    false,
  )
})
