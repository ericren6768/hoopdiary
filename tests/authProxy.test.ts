import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  hasSupabaseAuthCookie,
  shouldUseStrictServerAuth,
} from '../src/lib/authProxy'

test('detects Supabase auth cookies including chunked auth token cookies', () => {
  assert.equal(hasSupabaseAuthCookie([
    { name: 'sb-project-auth-token.0' },
    { name: 'other-cookie' },
  ]), true)

  assert.equal(hasSupabaseAuthCookie([
    { name: 'supabase.auth.token' },
  ]), true)
})

test('does not treat unrelated cookies as auth cookies', () => {
  assert.equal(hasSupabaseAuthCookie([
    { name: 'theme' },
    { name: 'hd_active_game' },
  ]), false)
})

test('uses strict server auth only for admin routes', () => {
  assert.equal(shouldUseStrictServerAuth('/admin'), true)
  assert.equal(shouldUseStrictServerAuth('/admin/users'), true)
  assert.equal(shouldUseStrictServerAuth('/dashboard'), false)
  assert.equal(shouldUseStrictServerAuth('/dashboard/games'), false)
})
