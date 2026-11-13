'use client'

import { useCallback, useRef, useState } from 'react'

import {
  addAttempt,
  addMake,
  createInitialShotTrackerState,
  undoLastAction,
} from '@/lib/shotTracker/sessionState'
import type {
  ShotTrackerActionSource,
  ShotTrackerState,
} from '@/types/shotTracker'

const AUTO_ATTEMPT_COOLDOWN_MS = 2000
const AUTO_MAKE_COOLDOWN_MS = 1200

export function useShotTrackerSession() {
  const initialState = createInitialShotTrackerState()
  const [state, setState] = useState<ShotTrackerState>(initialState)
  const [startedAt, setStartedAt] = useState<Date | null>(null)
  const stateRef = useRef(initialState)
  const lastAutoAttemptAtRef = useRef(0)
  const lastAutoMakeAtRef = useRef(0)

  const setSessionState = useCallback(
    (updater: (current: ShotTrackerState) => ShotTrackerState) => {
      const nextState = updater(stateRef.current)
      stateRef.current = nextState
      setState(nextState)
      return nextState
    },
    [],
  )

  const resetCooldowns = useCallback(() => {
    lastAutoAttemptAtRef.current = 0
    lastAutoMakeAtRef.current = 0
  }, [])

  const start = useCallback(() => {
    const nextState = createInitialShotTrackerState()

    stateRef.current = nextState
    setState(nextState)
    setStartedAt(new Date())
    resetCooldowns()
  }, [resetCooldowns])

  const addTrackedAttempt = useCallback(
    (source: ShotTrackerActionSource): boolean => {
      const now = Date.now()

      if (
        source === 'auto' &&
        now - lastAutoAttemptAtRef.current < AUTO_ATTEMPT_COOLDOWN_MS
      ) {
        return false
      }

      if (source === 'auto') {
        lastAutoAttemptAtRef.current = now
      }

      setSessionState((current) => addAttempt(current, source, now))
      return true
    },
    [setSessionState],
  )

  const addTrackedMake = useCallback(
    (source: ShotTrackerActionSource): boolean => {
      const now = Date.now()

      if (
        source === 'auto' &&
        now - lastAutoMakeAtRef.current < AUTO_MAKE_COOLDOWN_MS
      ) {
        return false
      }

      if (source === 'auto') {
        lastAutoMakeAtRef.current = now
      }

      setSessionState((current) => addMake(current, source, now))
      return true
    },
    [setSessionState],
  )

  const undo = useCallback((): boolean => {
    const currentState = stateRef.current
    const nextState = undoLastAction(currentState)
    const changed = nextState !== currentState

    if (changed) {
      stateRef.current = nextState
      setState(nextState)
    }

    return changed
  }, [])

  return {
    state,
    startedAt,
    start,
    addTrackedAttempt,
    addTrackedMake,
    undo,
  }
}
