import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { getSafeNextPath, loginPathForNext } from '../src/lib/authRedirect'

describe('auth redirect helpers', () => {
  it('keeps safe app-local next paths', () => {
    assert.equal(getSafeNextPath('/admin'), '/admin')
    assert.equal(getSafeNextPath('/dashboard/games?season=2026'), '/dashboard/games?season=2026')
  })

  it('rejects external or auth-loop next paths', () => {
    assert.equal(getSafeNextPath('https://evil.example/admin'), '/dashboard')
    assert.equal(getSafeNextPath('//evil.example/admin'), '/dashboard')
    assert.equal(getSafeNextPath('/login?next=/admin'), '/dashboard')
    assert.equal(getSafeNextPath('/reset-password'), '/dashboard')
  })

  it('builds a login url with a sanitized next path', () => {
    assert.equal(loginPathForNext('/admin'), '/login?next=%2Fadmin')
    assert.equal(loginPathForNext('https://evil.example/admin'), '/login?next=%2Fdashboard')
  })
})
