import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { getPasswordRecoveryParams } from '../src/lib/passwordRecovery'

describe('password recovery URL parsing', () => {
  it('reads PKCE code from reset URL query params', () => {
    assert.deepEqual(
      getPasswordRecoveryParams('https://hoopdiary.com/reset-password?code=abc123'),
      { code: 'abc123', tokenHash: null, type: null, accessToken: null, refreshToken: null }
    )
  })

  it('reads token hash recovery params from reset URL query params', () => {
    assert.deepEqual(
      getPasswordRecoveryParams('https://hoopdiary.com/reset-password?token_hash=hash123&type=recovery'),
      { code: null, tokenHash: 'hash123', type: 'recovery', accessToken: null, refreshToken: null }
    )
  })

  it('reads implicit tokens from reset URL hash params', () => {
    assert.deepEqual(
      getPasswordRecoveryParams('https://hoopdiary.com/reset-password#access_token=access123&refresh_token=refresh456&type=recovery'),
      { code: null, tokenHash: null, type: 'recovery', accessToken: 'access123', refreshToken: 'refresh456' }
    )
  })

  it('returns empty values when the URL has no recovery credentials', () => {
    assert.deepEqual(
      getPasswordRecoveryParams('https://hoopdiary.com/reset-password'),
      { code: null, tokenHash: null, type: null, accessToken: null, refreshToken: null }
    )
  })
})
