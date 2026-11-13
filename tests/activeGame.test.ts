import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'

import {
  clearActiveGame,
  clearGameDraft,
  getActiveGame,
  getGameDraft,
  saveActiveGame,
  saveGameDraft,
} from '../src/lib/activeGame'
import { ShotType, type GameRecord } from '../src/types/game'

class MemoryStorage {
  private values = new Map<string, string>()

  get length() { return this.values.size }
  clear() { this.values.clear() }
  getItem(key: string) { return this.values.get(key) ?? null }
  key(index: number) { return Array.from(this.values.keys())[index] ?? null }
  removeItem(key: string) { this.values.delete(key) }
  setItem(key: string, value: string) { this.values.set(key, value) }
}

describe('active game state', () => {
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

  it('saves a resumable game path per user', () => {
    saveActiveGame('u1', { id: '1700000000000', name: 'Rivals', season: 'Summer' })

    const active = getActiveGame('u1')

    assert.equal(active?.id, '1700000000000')
    assert.equal(active?.path, '/dashboard/game/1700000000000?name=Rivals&season=Summer')
    assert.equal(getActiveGame('u2'), null)
  })

  it('clears active game state', () => {
    saveActiveGame('u1', { id: 'game-1', name: 'Rivals', season: '' })
    clearActiveGame('u1')

    assert.equal(getActiveGame('u1'), null)
  })

  it('expires stale active games', () => {
    const saved = saveActiveGame('u1', { id: 'game-1', name: 'Rivals', season: '' })
    assert.ok(saved)

    const thirteenHours = 13 * 60 * 60 * 1000

    assert.equal(getActiveGame('u1', saved.updatedAt + thirteenHours), null)
  })

  it('saves a recoverable draft per game', () => {
    const game: GameRecord = {
      id: 'game-1',
      name: 'Rivals',
      date: 1700000000000,
      season: 'Summer',
      shots: [
        { id: 'shot-1', type: ShotType.THREE_PT, isMake: true, timestamp: 1700000000100, quarter: 1 },
      ],
    }

    saveGameDraft('u1', game)

    assert.deepEqual(getGameDraft('u1', 'game-1'), game)
    assert.equal(getGameDraft('u1', 'game-2'), null)
    assert.equal(getGameDraft('u2', 'game-1'), null)
  })

  it('clears game drafts', () => {
    const game: GameRecord = { id: 'game-1', name: 'Rivals', date: 1700000000000, shots: [] }

    saveGameDraft('u1', game)
    clearGameDraft('u1', 'game-1')

    assert.equal(getGameDraft('u1', 'game-1'), null)
  })

  it('expires stale game drafts', () => {
    const game: GameRecord = { id: 'game-1', name: 'Rivals', date: 1700000000000, shots: [] }
    const saved = saveGameDraft('u1', game)
    assert.ok(saved)

    const thirteenHours = 13 * 60 * 60 * 1000

    assert.equal(getGameDraft('u1', 'game-1', saved.updatedAt + thirteenHours), null)
  })
})
