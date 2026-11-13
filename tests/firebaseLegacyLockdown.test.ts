import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

describe('legacy Firebase lockdown', () => {
  it('keeps Firestore and Storage rules closed after Supabase migration', () => {
    const firestoreRules = readFileSync('firestore.rules', 'utf8')
    const storageRules = readFileSync('storage.rules', 'utf8')

    assert.doesNotMatch(firestoreRules, /allow\s+read\s*:\s*if\s+request\.auth\s*!=\s*null/)
    assert.doesNotMatch(storageRules, /allow\s+read\s*:\s*if\s+request\.auth\s*!=\s*null/)
    assert.match(firestoreRules, /allow read, write: if false/)
    assert.match(storageRules, /allow read, write: if false/)
  })
})
