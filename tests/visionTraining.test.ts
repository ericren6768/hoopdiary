import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  getShootingVisionTrainingHref,
  SHOOTING_VISION_SETUP_ROUTE,
} from '../src/lib/visionTraining'
import type { RoiStorage } from '../src/lib/shotTracker/roiStorage'
import type { HoopROI } from '../src/types/shotTracker'

class MemoryStorage implements RoiStorage {
  private readonly values = new Map<string, string>()

  getItem(key: string): string | null {
    return this.values.get(key) ?? null
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value)
  }

  removeItem(key: string): void {
    this.values.delete(key)
  }
}

test('routes users with previous camera setup to setup for a fresh calibration', () => {
  const storage = new MemoryStorage()
  const roi: HoopROI = {
    x: 0.1,
    y: 0.2,
    width: 0.3,
    height: 0.4,
    savedAt: 1000,
  }

  storage.setItem('hd_shot_tracker_roi_user-one', JSON.stringify(roi))

  assert.equal(
    getShootingVisionTrainingHref('user-one', storage),
    SHOOTING_VISION_SETUP_ROUTE,
  )
})

test('routes users without camera setup to setup', () => {
  assert.equal(
    getShootingVisionTrainingHref('user-one', new MemoryStorage()),
    SHOOTING_VISION_SETUP_ROUTE,
  )
})

test('defaults malformed camera setup to setup', () => {
  const storage = new MemoryStorage()
  storage.setItem('hd_shot_tracker_roi_user-one', JSON.stringify({ x: 2 }))

  assert.equal(
    getShootingVisionTrainingHref('user-one', storage),
    SHOOTING_VISION_SETUP_ROUTE,
  )
})

test('defaults missing users to setup', () => {
  assert.equal(
    getShootingVisionTrainingHref('', new MemoryStorage()),
    SHOOTING_VISION_SETUP_ROUTE,
  )
})
