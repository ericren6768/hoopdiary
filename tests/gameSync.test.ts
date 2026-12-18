import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import type { GameRecord, ShotAction } from '../src/types/game'

process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://cloud.test'
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test'

const store = new Map<string, string>()
const localStorageStub = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, v) },
  removeItem: (k: string) => { store.delete(k) },
}
Object.defineProperty(globalThis, 'localStorage', { value: localStorageStub, configurable: true })
Object.defineProperty(globalThis, 'window', { value: { localStorage: localStorageStub }, configurable: true })

type Row = Record<string, unknown>
let cloud: { games: Row[]; shots: Row[] }
let failing = false

// Minimal PostgREST stand-in with uneven latency, so overlapping requests reorder.
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  await new Promise(resolve => setTimeout(resolve, Math.random() * 8))
  if (failing) throw new TypeError('network down')
  const url = new URL(String(input))
  const table = url.pathname.split('/').pop() as 'games' | 'shots'
  const matches = (row: Row) => [...url.searchParams].every(([key, value]) => {
    if (value.startsWith('eq.')) return String(row[key]) === value.slice(3)
    if (value.startsWith('in.(')) return value.slice(4, -1).split(',').map(v => v.replace(/"/g, '')).includes(String(row[key]))
    return true
  })
  const body = init?.body ? JSON.parse(String(init.body)) : null
  if (init?.method === 'POST') {
    for (const row of [body].flat() as Row[]) {
      const existing = cloud[table].find(r => r.id === row.id)
      if (existing) Object.assign(existing, row)
      else cloud[table].push({ ...row })
    }
    return new Response(null, { status: 201 })
  }
  if (init?.method === 'PATCH') {
    cloud[table].filter(matches).forEach(row => Object.assign(row, body))
    return new Response(null, { status: 204 })
  }
  if (init?.method === 'DELETE') {
    cloud[table] = cloud[table].filter(row => !matches(row))
    return new Response(null, { status: 204 })
  }
  return Response.json(cloud[table].filter(matches))
}) as typeof fetch

const shot = (id: string, timestamp = 1): ShotAction => ({ id, type: 'AST', timestamp })
const game = (shots: ShotAction[]): GameRecord => ({ id: 'g1', name: 'Wolves', date: 1, season: 'Winter', shots })
const cloudShotIds = () => cloud.shots.map(s => s.id).sort()

async function load() {
  const games = await import('../src/lib/games')
  const { setCachedUid } = await import('../src/lib/supabase')
  setCachedUid('u1')
  return games
}

beforeEach(() => {
  store.clear()
  failing = false
  cloud = { games: [], shots: [] }
})

test('rapid overlapping saves keep every shot', async () => {
  const { upsertGame, getPendingGameSyncCount } = await load()
  for (let round = 0; round < 10; round++) {
    cloud = { games: [], shots: [] }
    const shots = ['a', 'b', 'c', 'd'].map(id => shot(id))
    await Promise.all(shots.map((_, i) => upsertGame(game(shots.slice(0, i + 1)))))
    assert.deepEqual(cloudShotIds(), ['a', 'b', 'c', 'd'])
    assert.equal(cloud.games[0].assists, 4)
    assert.equal(getPendingGameSyncCount('u1'), 0)
  }
})

test('saving keeps shots recorded by someone else and counts them', async () => {
  const { upsertGame } = await load()
  cloud.shots.push({ id: 'friend', game_id: 'g1', user_id: 'u1', type: 'AST', ts: 1 })
  await upsertGame(game([shot('mine')]))
  assert.deepEqual(cloudShotIds(), ['friend', 'mine'])
  assert.equal(cloud.games[0].assists, 2)
})

test('editing a game whose shots were not loaded does not erase them', async () => {
  const { upsertGame } = await load()
  await upsertGame(game([shot('a'), shot('b')]))
  await upsertGame({ ...game([]), season: 'Renamed' })
  assert.deepEqual(cloudShotIds(), ['a', 'b'])
  assert.equal(cloud.games[0].season, 'Renamed')
  assert.equal(cloud.games[0].assists, 2)
})

test('an undo made offline still reaches the cloud after later saves', async () => {
  const { upsertGame, syncPendingGames, getPendingGameSyncCount } = await load()
  await upsertGame(game([shot('a'), shot('b')]))
  failing = true
  await upsertGame(game([shot('a')]), ['b'])
  await upsertGame(game([shot('a'), shot('c')]))
  assert.equal(getPendingGameSyncCount('u1'), 1)
  failing = false
  await syncPendingGames('u1')
  assert.deepEqual(cloudShotIds(), ['a', 'c'])
})

test('hasCloudShots reports unknown when the cloud cannot be reached', async () => {
  const { hasCloudShots } = await load()
  assert.equal(await hasCloudShots('u1', 'g1'), false)
  failing = true
  assert.equal(await hasCloudShots('u1', 'g1'), null)
})

test('mergeShots combines both sides and honours local removals', async () => {
  const { mergeShots } = await import('../src/types/game')
  const merged = mergeShots([shot('friend', 2), shot('undone', 3)], [shot('mine', 1), shot('friend', 2)], new Set(['undone']))
  assert.deepEqual(merged.map(s => s.id), ['mine', 'friend'])
})
