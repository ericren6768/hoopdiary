'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

type WakeLockSentinelLike = {
  released: boolean
  release: () => Promise<void>
  addEventListener?: (
    type: 'release',
    listener: () => void,
    options?: AddEventListenerOptions,
  ) => void
  removeEventListener?: (type: 'release', listener: () => void) => void
}

type WakeLockNavigator = Navigator & {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>
  }
}

type WakeLockSentinelEntry = {
  sentinel: WakeLockSentinelLike
  releaseListener: () => void
}

export function useWakeLock() {
  const [active, setActive] = useState(false)
  const mountedRef = useRef(false)
  const requestIdRef = useRef(0)
  const sentinelRef = useRef<WakeLockSentinelEntry | null>(null)

  const createReleaseListener = useCallback(
    (sentinel: WakeLockSentinelLike) => () => {
      if (sentinelRef.current?.sentinel !== sentinel) {
        return
      }

      sentinelRef.current = null

      if (mountedRef.current) {
        setActive(false)
      }
    },
    [],
  )

  const release = useCallback(async (): Promise<void> => {
    requestIdRef.current += 1

    const entry = sentinelRef.current
    sentinelRef.current = null

    if (!entry) {
      if (mountedRef.current) {
        setActive(false)
      }
      return
    }

    entry.sentinel.removeEventListener?.('release', entry.releaseListener)

    try {
      if (!entry.sentinel.released) {
        await entry.sentinel.release()
      }
    } catch {
      // Releasing can reject when the browser has already revoked the lock.
    } finally {
      const currentEntry = sentinelRef.current
      if (mountedRef.current && !currentEntry) {
        setActive(false)
      }
    }
  }, [])

  const request = useCallback(async (): Promise<boolean> => {
    const requestId = (requestIdRef.current += 1)
    const wakeLock =
      typeof navigator === 'undefined'
        ? undefined
        : (navigator as WakeLockNavigator).wakeLock

    if (!wakeLock) {
      setActive(false)
      return false
    }

    if (sentinelRef.current && !sentinelRef.current.sentinel.released) {
      setActive(true)
      return true
    }

    try {
      const sentinel = await wakeLock.request('screen')

      if (!mountedRef.current || requestId !== requestIdRef.current) {
        try {
          if (!sentinel.released) {
            await sentinel.release()
          }
        } catch {
          // Ignore cleanup failures for stale wake locks.
        }
        return false
      }

      const releaseListener = createReleaseListener(sentinel)
      sentinel.addEventListener?.('release', releaseListener)
      sentinelRef.current = { sentinel, releaseListener }
      setActive(true)
      return true
    } catch {
      if (!mountedRef.current || requestId !== requestIdRef.current) {
        return false
      }

      sentinelRef.current = null
      setActive(false)
      return false
    }
  }, [createReleaseListener])

  useEffect(() => {
    mountedRef.current = true

    return () => {
      mountedRef.current = false
      void release()
    }
  }, [release])

  return {
    active,
    request,
    release,
  }
}
