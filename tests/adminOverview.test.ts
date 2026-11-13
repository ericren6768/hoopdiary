import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  ADMIN_OVERVIEW_METRICS,
  buildAdminOverviewCards,
  getAdminOverviewSince,
} from '../src/lib/adminOverview'

describe('admin overview', () => {
  it('tracks the core product activity tables', () => {
    assert.deepEqual(
      ADMIN_OVERVIEW_METRICS.map(metric => ({
        key: metric.key,
        table: metric.table,
        dateColumn: metric.dateColumn,
      })),
      [
        { key: 'users', table: 'users', dateColumn: 'created_at' },
        { key: 'games', table: 'games', dateColumn: 'created_at' },
        { key: 'trainingLogs', table: 'training_logs', dateColumn: 'date' },
        { key: 'shotTrackerSessions', table: 'shot_tracker_sessions', dateColumn: 'started_at' },
        { key: 'feedback', table: 'feedback', dateColumn: 'created_at' },
      ]
    )
  })

  it('builds display cards with totals and recent activity', () => {
    const cards = buildAdminOverviewCards({
      users: { total: 10, recent: 3 },
      games: { total: 24, recent: 8 },
      trainingLogs: { total: 31, recent: 4 },
      shotTrackerSessions: { total: 7, recent: 2 },
      feedback: { total: 1, recent: 0 },
    })

    assert.deepEqual(cards.map(card => [card.label, card.total, card.recent]), [
      ['Registered Users', 10, 3],
      ['Game Records', 24, 8],
      ['Training Logs', 31, 4],
      ['Shot Tracker Sessions', 7, 2],
      ['Feedback Messages', 1, 0],
    ])
  })

  it('uses ISO timestamps and date strings for the right table columns', () => {
    const now = new Date('2026-06-28T12:00:00.000Z')

    assert.equal(getAdminOverviewSince(now, 7, 'timestamp'), '2026-06-21T12:00:00.000Z')
    assert.equal(getAdminOverviewSince(now, 7, 'date'), '2026-06-21')
  })
})
