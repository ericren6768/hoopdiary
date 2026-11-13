import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { buildUserTierAuditRow } from '../src/lib/adminTierAudit'

describe('admin tier audit', () => {
  it('captures actor, target, previous values, and new values', () => {
    const row = buildUserTierAuditRow({
      adminUid: '00000000-0000-0000-0000-000000000021',
      targetUid: '00000000-0000-0000-0000-000000000009',
      previousTier: 1,
      previousExpiresAt: null,
      newTier: 9,
      newExpiresAt: '2026-12-31T00:00:00.000Z',
    })

    assert.deepEqual(row, {
      admin_user_id: '00000000-0000-0000-0000-000000000021',
      target_user_id: '00000000-0000-0000-0000-000000000009',
      previous_tier: 1,
      previous_expires_at: null,
      new_tier: 9,
      new_expires_at: '2026-12-31T00:00:00.000Z',
    })
  })
})
