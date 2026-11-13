import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  clearHoopROI,
  loadHoopROI,
  saveHoopROI,
} from '../../src/lib/shotTracker/roiStorage'
import type { RoiStorage } from '../../src/lib/shotTracker/roiStorage'
import type { HoopROI } from '../../src/types/shotTracker'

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

class ThrowingStorage implements RoiStorage {
  getItem(): string | null {
    throw new Error('getItem failed')
  }

  setItem(): void {
    throw new Error('setItem failed')
  }

  removeItem(): void {
    throw new Error('removeItem failed')
  }
}

test('saves and loads ROI by user with user-specific key isolation', () => {
  const storage = new MemoryStorage()
  const userOneRoi: HoopROI = {
    x: 0.1,
    y: 0.2,
    width: 0.3,
    height: 0.4,
    savedAt: 1000,
    visualReference: {
      lumaMean: 0.42,
      lumaStdDev: 0.18,
      edgeDensity: 0.24,
      sampledAt: 1000,
    },
  }
  const userTwoRoi: HoopROI = {
    x: 0.4,
    y: 0.3,
    width: 0.2,
    height: 0.1,
    savedAt: 2000,
  }

  saveHoopROI('user-one', userOneRoi, storage)
  saveHoopROI('user-two', userTwoRoi, storage)

  assert.deepEqual(loadHoopROI('user-one', storage), userOneRoi)
  assert.deepEqual(loadHoopROI('user-two', storage), userTwoRoi)
  assert.notDeepEqual(
    loadHoopROI('user-one', storage),
    loadHoopROI('user-two', storage),
  )
})

test('rejects invalid ROI JSON and objects', () => {
  const storage = new MemoryStorage()

  storage.setItem('hd_shot_tracker_roi_bad-json', '{')
  storage.setItem('hd_shot_tracker_roi_bad-object', JSON.stringify({ x: 2 }))
  storage.setItem(
    'hd_shot_tracker_roi_bad-reference',
    JSON.stringify({
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      savedAt: 1000,
      visualReference: { lumaMean: 2 },
    }),
  )

  assert.equal(loadHoopROI('bad-json', storage), null)
  assert.equal(loadHoopROI('bad-object', storage), null)
  assert.equal(loadHoopROI('bad-reference', storage), null)
})

test('clears ROI', () => {
  const storage = new MemoryStorage()
  const roi: HoopROI = {
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    savedAt: 1000,
  }

  saveHoopROI('user-one', roi, storage)
  clearHoopROI('user-one', storage)

  assert.equal(loadHoopROI('user-one', storage), null)
})

test('does not throw when storage operations fail', () => {
  const storage = new ThrowingStorage()
  const roi: HoopROI = {
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    savedAt: 1000,
  }

  assert.equal(loadHoopROI('user-one', storage), null)
  assert.doesNotThrow(() => saveHoopROI('user-one', roi, storage))
  assert.doesNotThrow(() => clearHoopROI('user-one', storage))
})
