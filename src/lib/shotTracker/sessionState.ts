import type {
  ShotTrackerAction,
  ShotTrackerActionSource,
  ShotTrackerActionType,
  ShotTrackerState,
} from '../../types/shotTracker'

export function createInitialShotTrackerState(): ShotTrackerState {
  return {
    attempts: 0,
    makes: 0,
    actions: [],
  }
}

export function getShotPercentage(
  state: Pick<ShotTrackerState, 'attempts' | 'makes'>,
): number {
  if (state.attempts <= 0) {
    return 0
  }

  return state.makes / state.attempts
}

export function addAttempt(
  state: ShotTrackerState,
  source: ShotTrackerActionSource,
  timestamp = Date.now(),
): ShotTrackerState {
  return appendAction(state, 'attempt', source, timestamp, 1, 0)
}

export function addMake(
  state: ShotTrackerState,
  source: ShotTrackerActionSource,
  timestamp = Date.now(),
): ShotTrackerState {
  const deltaAttempts = state.makes + 1 > state.attempts ? 1 : 0

  return appendAction(state, 'make', source, timestamp, deltaAttempts, 1)
}

export function undoLastAction(state: ShotTrackerState): ShotTrackerState {
  const lastAction = state.actions.at(-1)

  if (!lastAction) {
    return state
  }

  return {
    attempts: Math.max(0, state.attempts - lastAction.deltaAttempts),
    makes: Math.max(0, state.makes - lastAction.deltaMakes),
    actions: state.actions.slice(0, -1),
  }
}

function appendAction(
  state: ShotTrackerState,
  type: ShotTrackerActionType,
  source: ShotTrackerActionSource,
  timestamp: number,
  deltaAttempts: number,
  deltaMakes: number,
): ShotTrackerState {
  const nextIndex = state.actions.length + 1
  const action: ShotTrackerAction = {
    id: `${timestamp}_${type}_${nextIndex}`,
    type,
    source,
    timestamp,
    deltaAttempts,
    deltaMakes,
  }

  return {
    attempts: state.attempts + deltaAttempts,
    makes: state.makes + deltaMakes,
    actions: [...state.actions, action],
  }
}
