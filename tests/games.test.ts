import test from 'node:test'
import assert from 'node:assert/strict'

import { fetchShotRowsForGames, gameRecordToRow, rowToGameSummary } from '../src/lib/games'
import type { getSupabase } from '../src/lib/supabase'
import type { GameRecord } from '../src/types/game'

class ShotQuery {
  private pages: Record<string, unknown>[][]
  public ranges: Array<[number, number]>

  constructor(pages: Record<string, unknown>[][], ranges: Array<[number, number]>) {
    this.pages = pages
    this.ranges = ranges
  }

  select() { return this }
  eq() { return this }
  in() { return this }
  order() { return this }

  async range(from: number, to: number) {
    this.ranges.push([from, to])
    return { data: this.pages.shift() ?? [], error: null }
  }
}

test('fetchShotRowsForGames reads every shot page for game history', async () => {
  const firstPage = Array.from({ length: 3 }, (_, i) => ({ id: `shot-${i}`, game_id: 'game-1' }))
  const secondPage = [{ id: 'shot-3', game_id: 'game-1' }]
  const pages = [firstPage, secondPage]
  const ranges: Array<[number, number]> = []
  const client = {
    from(table: string) {
      assert.equal(table, 'shots')
      return new ShotQuery(pages, ranges)
    },
  } as unknown as ReturnType<typeof getSupabase>

  const rows = await fetchShotRowsForGames(client, 'user-1', ['game-1'], 3)

  assert.equal(rows.length, 4)
  assert.deepEqual(rows.map(row => row.id), ['shot-0', 'shot-1', 'shot-2', 'shot-3'])
  assert.deepEqual(ranges, [[0, 2], [3, 5]])
})

test('gameRecordToRow writes summary columns with the game row', () => {
  const game: GameRecord = {
    id: 'game-1',
    name: 'Bulldogs',
    date: 1000,
    season: 'Summer',
    shots: [
      { id: 'a', type: '3PT', isMake: true, timestamp: 1 },
      { id: 'b', type: '2PT', isMake: true, timestamp: 2 },
      { id: 'c', type: 'FT', isMake: false, timestamp: 3 },
      { id: 'd', type: 'AST', timestamp: 4 },
    ],
  }

  const row = gameRecordToRow('user-1', game)

  assert.equal(row.points, 5)
  assert.equal(row.fg_made, 2)
  assert.equal(row.fg_attempt, 2)
  assert.equal(row.three_made, 1)
  assert.equal(row.three_attempt, 1)
  assert.equal(row.two_made, 1)
  assert.equal(row.two_attempt, 1)
  assert.equal(row.ft_made, 0)
  assert.equal(row.ft_attempt, 1)
  assert.equal(row.assists, 1)
  assert.equal(row.action_count, 4)
  assert.equal(typeof row.stats_updated_at, 'string')
})

test('rowToGameSummary reads stored Supabase summary columns', () => {
  const summary = rowToGameSummary({
    points: 9,
    fg_made: 3,
    fg_attempt: 5,
    three_made: 1,
    three_attempt: 2,
    two_made: 2,
    two_attempt: 3,
    ft_made: 2,
    ft_attempt: 4,
    assists: 5,
    turnovers: 1,
    steals: 2,
    blocks: 1,
    off_rebounds: 3,
    def_rebounds: 4,
    rebounds: 7,
    action_count: 20,
  })

  assert.deepEqual(summary, {
    points: 9,
    fgMade: 3,
    fgAttempt: 5,
    threeMade: 1,
    threeAttempt: 2,
    twoMade: 2,
    twoAttempt: 3,
    ftMade: 2,
    ftAttempt: 4,
    assists: 5,
    turnovers: 1,
    steals: 2,
    blocks: 1,
    offRebounds: 3,
    defRebounds: 4,
    rebounds: 7,
    actionCount: 20,
  })
})
