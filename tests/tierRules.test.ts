import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  USER_TIERS,
  canAccessAdmin,
  canManageBilling,
  canUseProFeatures,
} from '../src/lib/tierRules'

describe('tier rules', () => {
  it('opens all product features to every signed-in tier', () => {
    assert.equal(canUseProFeatures(USER_TIERS.FREE), true)
    assert.equal(canUseProFeatures(USER_TIERS.PRO_PAID), true)
    assert.equal(canUseProFeatures(USER_TIERS.PRO_GRANT), true)
    assert.equal(canUseProFeatures(USER_TIERS.ADMIN), true)
    assert.equal(canUseProFeatures(USER_TIERS.PRO_GRANT, '2020-01-01T00:00:00.000Z'), true)
  })

  it('keeps admin and billing permissions separate from product access', () => {
    assert.equal(canAccessAdmin(USER_TIERS.FREE), false)
    assert.equal(canAccessAdmin(USER_TIERS.ADMIN), true)
    assert.equal(canManageBilling(USER_TIERS.FREE), false)
    assert.equal(canManageBilling(USER_TIERS.PRO_PAID), true)
  })
})
