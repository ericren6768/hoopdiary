import test from 'node:test'
import assert from 'node:assert/strict'

import { formatBasketballExperience } from '../src/lib/playerProfile'

test('formatBasketballExperience shows full years after anniversary', () => {
  assert.equal(formatBasketballExperience('2023-06-26', new Date('2026-06-26T12:00:00Z')), '3Y PLAYING')
  assert.equal(formatBasketballExperience('2025-03-10', new Date('2026-06-26T12:00:00Z')), '1Y 3M PLAYING')
  assert.equal(formatBasketballExperience('2025-06-27', new Date('2026-06-26T12:00:00Z')), '11M PLAYING')
})

test('formatBasketballExperience handles months, new players, empty and future dates', () => {
  const today = new Date('2026-06-26T12:00:00Z')
  assert.equal(formatBasketballExperience('2025-10-01', today), '8M PLAYING')
  assert.equal(formatBasketballExperience('2026-06-10', today), 'NEW PLAYER')
  assert.equal(formatBasketballExperience('', today), null)
  assert.equal(formatBasketballExperience('2026-07-01', today), null)
})
