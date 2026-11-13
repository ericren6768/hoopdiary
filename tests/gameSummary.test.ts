import test from 'node:test'
import assert from 'node:assert/strict'

import {
  calculateGameSummary,
  getGameMadeShots,
  getGameSummary,
  type GameRecord,
  type ShotAction,
} from '../src/types/game'

const shots: ShotAction[] = [
  { id: 'a', type: '3PT', isMake: true, timestamp: 1 },
  { id: 'b', type: '3PT', isMake: false, timestamp: 2 },
  { id: 'c', type: '2PT', isMake: true, timestamp: 3 },
  { id: 'd', type: 'FT', isMake: true, timestamp: 4 },
  { id: 'e', type: 'AST', timestamp: 5 },
  { id: 'f', type: 'ORB', timestamp: 6 },
  { id: 'g', type: 'DRB', timestamp: 7 },
  { id: 'h', type: 'TO', timestamp: 8 },
  { id: 'i', type: 'STL', timestamp: 9 },
  { id: 'j', type: 'BLK', timestamp: 10 },
]

test('calculateGameSummary produces canonical box score totals', () => {
  assert.deepEqual(calculateGameSummary(shots), {
    points: 6,
    fgMade: 2,
    fgAttempt: 3,
    threeMade: 1,
    threeAttempt: 2,
    twoMade: 1,
    twoAttempt: 1,
    ftMade: 1,
    ftAttempt: 1,
    assists: 1,
    turnovers: 1,
    steals: 1,
    blocks: 1,
    offRebounds: 1,
    defRebounds: 1,
    rebounds: 2,
    actionCount: 10,
  })
})

test('getGameSummary prefers stored summary and falls back to shots for legacy rows', () => {
  const legacy: GameRecord = { id: 'g1', name: 'Legacy', date: 1, shots }
  assert.equal(getGameSummary(legacy).points, 6)

  const stored: GameRecord = {
    id: 'g2',
    name: 'Stored',
    date: 2,
    shots: [],
    summary: { ...calculateGameSummary([]), points: 12 },
  }
  assert.equal(getGameSummary(stored).points, 12)
})

test('getGameMadeShots counts made two pointers, threes, and free throws', () => {
  const game: GameRecord = { id: 'g3', name: 'Makes', date: 3, shots }
  assert.equal(getGameMadeShots(game), 3)
})
