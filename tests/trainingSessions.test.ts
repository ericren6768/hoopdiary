import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'

import {
  clearTrainingSessionDraft,
  createTrainingSessionDraft,
  finishTrainingSession,
  getTrainingSessionDraft,
  listTrainingSessionRecords,
  markTrainingDrillDone,
  saveTrainingSessionDraft,
  saveTrainingSessionRecord,
  skipTrainingDrill,
} from '../src/lib/trainingSessions'
import type { PlannedDrill } from '../src/types/training'

class MemoryStorage {
  private values = new Map<string, string>()

  get length() { return this.values.size }
  clear() { this.values.clear() }
  getItem(key: string) { return this.values.get(key) ?? null }
  key(index: number) { return Array.from(this.values.keys())[index] ?? null }
  removeItem(key: string) { this.values.delete(key) }
  setItem(key: string, value: string) { this.values.set(key, value) }
}

const drills: PlannedDrill[] = [
  { drillId: 'shoot_001', completed: false },
  { drillId: 'custom_1', customName: 'Weak hand finishes', customDuration: 8, completed: false },
]

describe('training sessions', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { localStorage: new MemoryStorage() },
    })
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: window.localStorage,
    })
  })

  it('creates and restores a user-scoped active training draft', () => {
    const draft = createTrainingSessionDraft('2026-06-30', drills, 1000)
    saveTrainingSessionDraft('u1', draft)

    assert.equal(getTrainingSessionDraft('u1', 1000)?.id, draft.id)
    assert.equal(getTrainingSessionDraft('u2'), null)
  })

  it('marks drills done and skipped without mutating the original draft', () => {
    const draft = createTrainingSessionDraft('2026-06-30', drills, 1000)
    const afterDone = markTrainingDrillDone(draft, 'shoot_001', 2000)
    const afterSkip = skipTrainingDrill(afterDone, 'custom_1', 3000)

    assert.equal(draft.drills[0].completed, false)
    assert.equal(afterDone.drills[0].completed, true)
    assert.equal(afterDone.drills[0].completedAt, 2000)
    assert.deepEqual(afterSkip.skippedDrillIds, ['custom_1'])
    assert.equal(afterSkip.currentIndex, 2)
  })

  it('finishes a session summary and stores newest records first', () => {
    const draft = skipTrainingDrill(
      markTrainingDrillDone(createTrainingSessionDraft('2026-06-30', drills, 1000), 'shoot_001', 2000),
      'custom_1',
      3000,
    )

    const summary = finishTrainingSession(draft, 10 * 60 * 1000)
    saveTrainingSessionRecord('u1', summary)

    assert.equal(summary.drillsCompleted, 1)
    assert.equal(summary.drillsTotal, 2)
    assert.equal(summary.skippedCount, 1)
    assert.equal(summary.durationMinutes, 10)
    assert.equal(listTrainingSessionRecords('u1')[0].id, summary.id)
  })

  it('clears and expires stale drafts', () => {
    const draft = createTrainingSessionDraft('2026-06-30', drills, 1000)
    saveTrainingSessionDraft('u1', draft)

    assert.equal(getTrainingSessionDraft('u1', 1000 + 13 * 60 * 60 * 1000), null)

    saveTrainingSessionDraft('u1', draft)
    clearTrainingSessionDraft('u1')

    assert.equal(getTrainingSessionDraft('u1', 1000), null)
  })
})
