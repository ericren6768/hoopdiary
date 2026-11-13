'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export type CameraStatus =
  | 'idle'
  | 'starting'
  | 'ready'
  | 'denied'
  | 'unavailable'

export function useCameraStream() {
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [status, setStatus] = useState<CameraStatus>('idle')
  const mountedRef = useRef(false)
  const requestIdRef = useRef(0)
  const streamRef = useRef<MediaStream | null>(null)

  const stop = useCallback(() => {
    requestIdRef.current += 1
    streamRef.current?.getTracks().forEach((track) => {
      track.stop()
    })
    streamRef.current = null
    setStream(null)
    setStatus('idle')
  }, [])

  const start = useCallback(async (): Promise<MediaStream | null> => {
    const requestId = (requestIdRef.current += 1)

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setStatus('unavailable')
      return null
    }

    setStatus('starting')

    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
        },
        audio: false,
      })

      if (!mountedRef.current || requestId !== requestIdRef.current) {
        nextStream.getTracks().forEach((track) => {
          track.stop()
        })
        return null
      }

      streamRef.current?.getTracks().forEach((track) => {
        track.stop()
      })
      streamRef.current = nextStream
      setStream(nextStream)
      setStatus('ready')

      return nextStream
    } catch (error) {
      if (!mountedRef.current || requestId !== requestIdRef.current) {
        return null
      }

      const errorName = error instanceof DOMException ? error.name : ''

      setStatus(
        errorName === 'NotAllowedError' || errorName === 'PermissionDeniedError'
          ? 'denied'
          : 'unavailable',
      )
      return null
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true

    return () => {
      mountedRef.current = false
      requestIdRef.current += 1
      streamRef.current?.getTracks().forEach((track) => {
        track.stop()
      })
      streamRef.current = null
    }
  }, [])

  return {
    stream,
    status,
    start,
    stop,
  }
}
