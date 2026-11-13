import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  addAttempt,
  addMake,
  createInitialShotTrackerState,
  getShotPercentage,
  undoLastAction,
} from '../../src/lib/shotTracker/sessionState'

test('does not add a missing attempt when a manual make is already covered by an attempt', () => {
  const initialState = createInitialShotTrackerState()
  const attemptedState = addAttempt(initialState, 'manual', 1000)
  const madeState = addMake(attemptedState, 'manual', 2000)

  assert.equal(madeState.attempts, 1)
  assert.equal(madeState.makes, 1)
  assert.equal(getShotPercentage(madeState), 1)
  assert.deepEqual(madeState.actions.map((action) => action.deltaAttempts), [1, 0])
})

test('make adds an attempt when needed from initial state', () => {
  const state = addMake(createInitialShotTrackerState(), 'manual', 1000)

  assert.equal(state.attempts, 1)
  assert.equal(state.makes, 1)
  assert.equal(state.actions[0]?.deltaAttempts, 1)
  assert.equal(state.actions[0]?.deltaMakes, 1)
})

test('returns 0 percentage when attempts are negative', () => {
  assert.equal(getShotPercentage({ attempts: -1, makes: 1 }), 0)
})

test('undo reverses latest action', () => {
  const initialState = createInitialShotTrackerState()
  const attemptedState = addAttempt(initialState, 'manual', 1000)
  const madeState = addMake(attemptedState, 'manual', 2000)
  const undoneState = undoLastAction(madeState)

  assert.equal(undoneState.attempts, 1)
  assert.equal(undoneState.makes, 0)
  assert.deepEqual(undoneState.actions, attemptedState.actions)
})
