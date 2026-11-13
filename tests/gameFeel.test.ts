import assert from 'node:assert/strict'
import { test } from 'node:test'

import { nextGameFeelRating } from '../src/lib/gameFeel'

test('starts an empty game feel rating at one for the selected key', () => {
  assert.deepEqual(nextGameFeelRating(null, 'energy'), {
    energy: 1,
    feel: 0,
    focus: 0,
  })
})

test('increments the selected key and preserves the other values', () => {
  assert.deepEqual(nextGameFeelRating({ energy: 2, feel: 4, focus: 5 }, 'feel'), {
    energy: 2,
    feel: 5,
    focus: 5,
  })
})

test('wraps a selected value from five back to one', () => {
  assert.deepEqual(nextGameFeelRating({ energy: 5, feel: 2, focus: 3 }, 'energy'), {
    energy: 1,
    feel: 2,
    focus: 3,
  })
})
