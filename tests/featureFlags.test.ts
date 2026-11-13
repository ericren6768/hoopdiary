import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { FEATURE_FLAGS } from '../src/lib/featureFlags'

describe('feature flags', () => {
  it('keeps AI analysis hidden while the feature is paused', () => {
    assert.equal(FEATURE_FLAGS.aiAnalysis, false)
  })

  it('keeps Training Crew hidden for the Training 2.0 reset', () => {
    assert.equal(FEATURE_FLAGS.trainingCrew, false)
  })
})
