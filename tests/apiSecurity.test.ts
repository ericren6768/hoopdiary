import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  createShareToken,
  escapeHtml,
  getTrustedImageHostsFromEnv,
  isAllowedRemoteImageUrl,
  isRateLimited,
  parseLimitedString,
} from '../src/lib/apiSecurity'

describe('api security helpers', () => {
  it('creates share tokens with at least 128 bits of entropy', () => {
    assert.equal(createShareToken(() => Buffer.alloc(16, 0xab)), 'abababababababababababababababab')
  })

  it('rate limits requests inside the same window', () => {
    const buckets = new Map<string, { count: number; resetAt: number }>()

    assert.equal(isRateLimited(buckets, 'u1', 2, 1000, 0), false)
    assert.equal(isRateLimited(buckets, 'u1', 2, 1000, 10), false)
    assert.equal(isRateLimited(buckets, 'u1', 2, 1000, 20), true)
    assert.equal(isRateLimited(buckets, 'u1', 2, 1000, 1001), false)
  })

  it('escapes values before embedding them in email html', () => {
    assert.equal(
      escapeHtml('<img src=x onerror=alert(1)>&"\''),
      '&lt;img src=x onerror=alert(1)&gt;&amp;&quot;&#39;'
    )
  })

  it('rejects missing or oversized text fields', () => {
    assert.equal(parseLimitedString('', 4), null)
    assert.equal(parseLimitedString('  ok  ', 4), 'ok')
    assert.equal(parseLimitedString('12345', 4), null)
  })

  it('allows only https image urls from trusted hosts', () => {
    assert.equal(isAllowedRemoteImageUrl('https://hueaymrcwkgawamcbivr.supabase.co/storage/v1/object/public/x.png', ['hueaymrcwkgawamcbivr.supabase.co']), true)
    assert.equal(isAllowedRemoteImageUrl('http://hueaymrcwkgawamcbivr.supabase.co/storage/v1/object/public/x.png', ['hueaymrcwkgawamcbivr.supabase.co']), false)
    assert.equal(isAllowedRemoteImageUrl('https://169.254.169.254/latest/meta-data', ['hueaymrcwkgawamcbivr.supabase.co']), false)
    assert.equal(isAllowedRemoteImageUrl('https://evil.example/x.png', ['hueaymrcwkgawamcbivr.supabase.co']), false)
  })

  it('extracts trusted image hosts from valid public environment urls', () => {
    assert.deepEqual(getTrustedImageHostsFromEnv({
      NEXT_PUBLIC_SUPABASE_URL: 'https://project.supabase.co',
      NEXT_PUBLIC_BASE_URL: 'not-a-url',
    } as unknown as NodeJS.ProcessEnv), ['project.supabase.co'])
  })
})
