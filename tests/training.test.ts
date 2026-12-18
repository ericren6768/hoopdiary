import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'

process.env.TZ = 'America/Los_Angeles'

const storage: Record<string, string> = {}
Object.defineProperties(storage, {
  getItem: { value: (k: string) => storage[k] ?? null },
  setItem: { value: (k: string, v: string) => { storage[k] = v } },
  removeItem: { value: (k: string) => { delete storage[k] } },
})
Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true })
Object.defineProperty(globalThis, 'window', { value: { localStorage: storage }, configurable: true })

beforeEach(() => { for (const key of Object.keys(storage)) delete storage[key] })

const LOGS = JSON.stringify([{ date: '2026-12-01', drillsCompleted: 1, drillsTotal: 1, totalMinutes: 10 }])

test('toDateKey uses the local day in the evening', async () => {
  const { toDateKey } = await import('../src/lib/dateKey')
  assert.equal(toDateKey(new Date('2026-12-18T19:00:00-08:00')), '2026-12-18')
})

test('streak survives until the end of today, then resets', async () => {
  const { calcCurrentStreak } = await import('../src/lib/training')
  const dates = new Set(['2026-12-15', '2026-12-16', '2026-12-17'])
  assert.equal(calcCurrentStreak(dates, new Date(2026, 11, 17, 20)), 3)
  assert.equal(calcCurrentStreak(dates, new Date(2026, 11, 18, 20)), 3)
  assert.equal(calcCurrentStreak(dates, new Date(2026, 11, 19, 8)), 0)
})

test('training data is separate for each account', async () => {
  const { loadLogs, saveLogs } = await import('../src/lib/training')
  saveLogs(JSON.parse(LOGS), 'a')
  assert.equal(loadLogs('a').length, 1)
  assert.equal(loadLogs('b').length, 0)
})

test('legacy training data is adopted on a single-account device', async () => {
  const { adoptLegacyTrainingData, loadLogs, loadPlan } = await import('../src/lib/training')
  storage.hd_games_a = '[]'
  storage.hd_training_logs = LOGS
  storage['hd_plan_2026-12-01'] = JSON.stringify({ date: '2026-12-01', drills: [{ drillId: 'x', completed: true }] })
  adoptLegacyTrainingData('a')
  assert.equal(loadLogs('a').length, 1)
  assert.equal(loadPlan('2026-12-01', 'a').drills.length, 1)
  assert.equal(storage.hd_training_logs, undefined)
})

test('legacy training data is not given to an account when its owner is unclear', async () => {
  const { adoptLegacyTrainingData, loadLogs } = await import('../src/lib/training')
  storage.hd_games_a = '[]'
  storage.hd_training_logs = LOGS
  adoptLegacyTrainingData('b')
  assert.equal(loadLogs('b').length, 0)
  assert.equal(storage.hd_training_logs, LOGS)
})
