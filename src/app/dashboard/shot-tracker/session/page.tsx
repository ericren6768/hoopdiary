'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

import { useAuth } from '@/contexts/AuthContext'
import { useCameraStream } from '@/hooks/useCameraStream'
import { useShotTrackerSession } from '@/hooks/useShotTrackerSession'
import { useVoiceFeedback } from '@/hooks/useVoiceFeedback'
import { useWakeLock } from '@/hooks/useWakeLock'
import { getShotPercentage } from '@/lib/shotTracker/sessionState'
import { createShotTrackerSession } from '@/lib/shotTracker/sessions'
import { loadHoopROI } from '@/lib/shotTracker/roiStorage'
import { detectOrangeBallCandidate } from '@/lib/vision/colorDetect'
import { roiMatchesVisualReference } from '@/lib/vision/rimAlignment'
import {
  ballCrossedHoopPlane,
  ballIsInAttemptZone,
  type NormalizedPoint,
} from '@/lib/vision/trajectoryAnalyzer'
import type { HoopROI } from '@/types/shotTracker'

const HOME_ROUTE = '/dashboard/shot-tracker'
const SETUP_ROUTE = '/dashboard/shot-tracker/setup'
const FRAME_INTERVAL_MS = 70
const ANALYSIS_WIDTH = 240
const MAX_TRAJECTORY_POINTS = 12
const SUMMARY_HEADING_ID = 'shot-tracker-summary-heading'
const RIM_ALIGNMENT_MISS_LIMIT = 4
const RIM_ALIGNMENT_HIT_LIMIT = 2
const DEVICE_ORIENTATION_MOVE_LIMIT_DEGREES = 5

type BallHighlight = NormalizedPoint & {
  radius: number
}

function formatRate(rate: number): string {
  return `${Math.round(rate * 100)}%`
}

export default function ShotTrackerSessionPage() {
  const router = useRouter()
  const { user, loading: authLoading } = useAuth()
  const camera = useCameraStream()
  const tracker = useShotTrackerSession()
  const voice = useVoiceFeedback(true)
  const wakeLock = useWakeLock()
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const mountedRef = useRef(false)
  const startedRef = useRef(false)
  const savingRef = useRef(false)
  const trajectoryRef = useRef<NormalizedPoint[]>([])
  const alignmentMissesRef = useRef(0)
  const alignmentHitsRef = useRef(0)
  const cameraMovedRef = useRef(false)
  const orientationBaselineRef = useRef<{ beta: number; gamma: number } | null>(
    null,
  )
  const addTrackedAttemptRef = useRef(tracker.addTrackedAttempt)
  const addTrackedMakeRef = useRef(tracker.addTrackedMake)
  const speakRef = useRef(voice.speak)
  const [ballHighlight, setBallHighlight] = useState<BallHighlight | null>(
    null,
  )
  const [endedAt, setEndedAt] = useState<Date | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [rimAligned, setRimAligned] = useState(true)
  const [cameraMoved, setCameraMoved] = useState(false)

  useEffect(() => {
    mountedRef.current = true

    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    addTrackedAttemptRef.current = tracker.addTrackedAttempt
    addTrackedMakeRef.current = tracker.addTrackedMake
    speakRef.current = voice.speak
  }, [tracker.addTrackedAttempt, tracker.addTrackedMake, voice.speak])

  const roi = useMemo<HoopROI | null>(() => {
    if (authLoading || !user) {
      return null
    }

    return loadHoopROI(user.uid)
  }, [authLoading, user])

  useEffect(() => {
    if (authLoading) {
      return
    }

    if (!user) {
      router.replace(HOME_ROUTE)
      return
    }

    if (!roi || !roi.visualReference) {
      router.replace(SETUP_ROUTE)
    }
  }, [authLoading, roi, router, user])

  useEffect(() => {
    cameraMovedRef.current = cameraMoved
  }, [cameraMoved])

  useEffect(() => {
    if (!roi?.visualReference || endedAt || typeof window === 'undefined') {
      return
    }

    function handleOrientation(event: DeviceOrientationEvent) {
      const beta = event.beta
      const gamma = event.gamma

      if (typeof beta !== 'number' || typeof gamma !== 'number') {
        return
      }

      if (!orientationBaselineRef.current) {
        orientationBaselineRef.current = { beta, gamma }
        return
      }

      const betaDelta = beta - orientationBaselineRef.current.beta
      const gammaDelta = gamma - orientationBaselineRef.current.gamma
      const movedBy = Math.sqrt(betaDelta * betaDelta + gammaDelta * gammaDelta)

      if (movedBy >= DEVICE_ORIENTATION_MOVE_LIMIT_DEGREES) {
        cameraMovedRef.current = true
        setCameraMoved(true)
      }
    }

    window.addEventListener('deviceorientation', handleOrientation)

    return () => {
      window.removeEventListener('deviceorientation', handleOrientation)
      orientationBaselineRef.current = null
    }
  }, [endedAt, roi])

  useEffect(() => {
    if (!roi?.visualReference || startedRef.current) {
      return
    }

    startedRef.current = true
    tracker.start()
    speakRef.current('Tracking started', true)
    void camera.start()
    void wakeLock.request()
  }, [camera, roi, tracker, wakeLock])

  useEffect(() => {
    const video = videoRef.current
    const stream = camera.stream

    if (video) {
      video.srcObject = stream
    }

    return () => {
      if (video?.srcObject === stream) {
        video.srcObject = null
      }
    }
  }, [camera.stream])

  useEffect(() => {
    if (!roi?.visualReference || !camera.stream || endedAt) {
      return
    }

    const activeRoi = roi
    let frameId = 0
    let lastProcessedAt = 0
    let cancelled = false

    function analyzeFrame(timestamp: number) {
      if (cancelled || !mountedRef.current) {
        return
      }

      if (timestamp - lastProcessedAt >= FRAME_INTERVAL_MS) {
        lastProcessedAt = timestamp

        const video = videoRef.current
        const canvas = canvasRef.current
        const context = canvas?.getContext('2d', { willReadFrequently: true })

        if (
          video &&
          canvas &&
          context &&
          video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
          video.videoWidth > 0 &&
          video.videoHeight > 0
        ) {
          const scale = ANALYSIS_WIDTH / video.videoWidth
          const width = ANALYSIS_WIDTH
          const height = Math.max(1, Math.round(video.videoHeight * scale))

          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width
            canvas.height = height
          }

          context.drawImage(video, 0, 0, width, height)

          const imageData = context.getImageData(0, 0, width, height)
          const alignedThisFrame = activeRoi.visualReference
            ? roiMatchesVisualReference(imageData, activeRoi, activeRoi.visualReference)
            : false

          if (alignedThisFrame) {
            alignmentMissesRef.current = 0
            alignmentHitsRef.current += 1

            if (alignmentHitsRef.current >= RIM_ALIGNMENT_HIT_LIMIT) {
              setRimAligned(true)
            }
          } else {
            alignmentHitsRef.current = 0
            alignmentMissesRef.current += 1

            if (alignmentMissesRef.current >= RIM_ALIGNMENT_MISS_LIMIT) {
              trajectoryRef.current = []
              setBallHighlight(null)
              setRimAligned(false)
            }
          }

          const candidate = detectOrangeBallCandidate(
            imageData,
          )

          if (candidate && alignedThisFrame && !cameraMovedRef.current) {
            const point = { x: candidate.x, y: candidate.y }
            const nextTrajectory = [...trajectoryRef.current, point].slice(
              -MAX_TRAJECTORY_POINTS,
            )

            trajectoryRef.current = nextTrajectory
            setBallHighlight({
              x: candidate.x,
              y: candidate.y,
              radius: candidate.radius,
            })

            if (
              ballIsInAttemptZone(point, activeRoi) &&
              addTrackedAttemptRef.current('auto')
            ) {
              speakRef.current('Shot tracked')
            }

            if (
              ballCrossedHoopPlane(nextTrajectory, activeRoi) &&
              addTrackedMakeRef.current('auto')
            ) {
              speakRef.current('Made shot')

              if (typeof navigator !== 'undefined' && navigator.vibrate) {
                navigator.vibrate(80)
              }
            }
          } else {
            setBallHighlight(null)
          }
        }
      }

      frameId = window.requestAnimationFrame(analyzeFrame)
    }

    frameId = window.requestAnimationFrame(analyzeFrame)

    return () => {
      cancelled = true
      window.cancelAnimationFrame(frameId)
    }
  }, [camera.stream, endedAt, roi])

  const rate = useMemo(() => getShotPercentage(tracker.state), [tracker.state])
  const showSummary = endedAt !== null

  const stopLiveResources = useCallback(async () => {
    camera.stop()
    await wakeLock.release()
  }, [camera, wakeLock])

  const goHome = useCallback(async () => {
    await stopLiveResources()
    router.push(HOME_ROUTE)
  }, [router, stopLiveResources])

  const recalibrate = useCallback(async () => {
    await stopLiveResources()
    router.push(SETUP_ROUTE)
  }, [router, stopLiveResources])

  const endSession = useCallback(async () => {
    await stopLiveResources()

    if (!mountedRef.current) {
      return
    }

    trajectoryRef.current = []
    setBallHighlight(null)
    setEndedAt(new Date())
  }, [stopLiveResources])

  const addManualAttempt = useCallback(() => {
    if (tracker.addTrackedAttempt('manual')) {
      voice.speak('Attempt added', true)
    }
  }, [tracker, voice])

  const addManualMake = useCallback(() => {
    if (tracker.addTrackedMake('manual')) {
      voice.speak('Make added', true)
    }
  }, [tracker, voice])

  const undoLastAction = useCallback(() => {
    if (tracker.undo()) {
      voice.speak('Last action undone', true)
    }
  }, [tracker, voice])

  const saveSession = useCallback(async () => {
    if (!tracker.startedAt || !endedAt || savingRef.current) {
      return
    }

    savingRef.current = true
    setSaving(true)
    setSaveError(null)

    let allowRetry = false

    try {
      await createShotTrackerSession({
        startedAt: tracker.startedAt,
        endedAt,
        attempts: tracker.state.attempts,
        makes: tracker.state.makes,
      })

      if (mountedRef.current) {
        router.push(HOME_ROUTE)
      }
    } catch {
      allowRetry = true

      if (mountedRef.current) {
        setSaveError('Could not save session. Try again.')
      }
    } finally {
      if (allowRetry && mountedRef.current) {
        savingRef.current = false
        setSaving(false)
      }
    }
  }, [endedAt, router, tracker.startedAt, tracker.state])

  const discardSession = useCallback(() => {
    router.push(HOME_ROUTE)
  }, [router])

  return (
    <main
      className="fixed inset-0 overflow-hidden text-white"
      style={{ background: '#090909' }}
    >
      <div className="relative h-full w-full max-w-lg mx-auto overflow-hidden">
        <video
          ref={videoRef}
          className="absolute inset-0 h-full w-full object-cover"
          playsInline
          muted
          autoPlay
        />
        <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(0,0,0,0.72), rgba(0,0,0,0.08) 28%, rgba(0,0,0,0.12) 55%, rgba(0,0,0,0.82))',
          }}
        />

        {roi && (
          <div
            className="absolute pointer-events-none"
            style={{
              left: `${roi.x * 100}%`,
              top: `${roi.y * 100}%`,
              width: `${roi.width * 100}%`,
              height: `${roi.height * 100}%`,
              border: '2px solid rgba(76,175,80,0.9)',
              boxShadow: '0 0 16px rgba(76,175,80,0.35)',
              background: 'rgba(76,175,80,0.06)',
            }}
          />
        )}

        {ballHighlight && (
          <div
            className="absolute pointer-events-none rounded-full"
            style={{
              left: `${ballHighlight.x * 100}%`,
              top: `${ballHighlight.y * 100}%`,
              width: `${Math.max(18, ballHighlight.radius * 260)}px`,
              height: `${Math.max(18, ballHighlight.radius * 260)}px`,
              transform: 'translate(-50%, -50%)',
              border: '3px solid #ff9159',
              boxShadow: '0 0 18px rgba(255,145,89,0.8)',
              background: 'rgba(255,145,89,0.16)',
            }}
          />
        )}

        <header
          className="absolute left-0 right-0 top-0 px-4 pt-4"
          style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={goHome}
              className="rounded-full px-4 py-2 text-sm font-black active:opacity-80"
              style={{ background: 'rgba(12,12,12,0.78)', color: '#f5f5f5' }}
            >
              Back
            </button>
            <button
              type="button"
              onClick={recalibrate}
              className="rounded-full px-4 py-2 text-sm font-black active:opacity-80"
              style={{ background: 'rgba(12,12,12,0.78)', color: '#ff9159' }}
            >
              Recalibrate
            </button>
            <button
              type="button"
              onClick={endSession}
              className="rounded-full px-4 py-2 text-sm font-black active:opacity-80"
              style={{ background: '#ff6020', color: '#111' }}
            >
              End
            </button>
          </div>
        </header>

        <section className="absolute left-0 right-0 top-20 px-4">
          <div
            className="grid grid-cols-3 overflow-hidden rounded-2xl"
            style={{
              background: 'rgba(12,12,12,0.78)',
              border: '1px solid rgba(255,255,255,0.08)',
              backdropFilter: 'blur(12px)',
            }}
          >
            <Stat label="Attempts" value={tracker.state.attempts} />
            <Stat label="Makes" value={tracker.state.makes} />
            <Stat label="Rate" value={formatRate(rate)} />
          </div>
          {(!rimAligned || cameraMoved) && (
            <div
              className="mt-3 rounded-2xl px-4 py-3 text-sm font-black"
              style={{
                background: 'rgba(248,113,113,0.16)',
                border: '1px solid rgba(248,113,113,0.35)',
                color: '#fecaca',
              }}
            >
              {!rimAligned
                ? 'Rim not detected. Recalibrate before auto tracking.'
                : 'Camera moved. Recalibrate before auto tracking.'}
            </div>
          )}
        </section>

        <section
          className="absolute left-0 right-0 bottom-0 px-4 pb-4"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          {camera.status === 'starting' && (
            <p
              className="mb-3 rounded-2xl px-4 py-3 text-sm font-bold"
              style={{ background: 'rgba(12,12,12,0.78)', color: '#d1d5db' }}
            >
              Starting camera...
            </p>
          )}

          {(camera.status === 'denied' || camera.status === 'unavailable') && (
            <p
              className="mb-3 rounded-2xl px-4 py-3 text-sm font-bold"
              style={{
                background: 'rgba(12,12,12,0.82)',
                color: '#f87171',
                border: '1px solid rgba(248,113,113,0.3)',
              }}
            >
              Camera unavailable.
            </p>
          )}

          <div className="grid grid-cols-3 gap-2">
            <ActionButton label="+Attempt" onClick={addManualAttempt} />
            <ActionButton label="+Make" onClick={addManualMake} />
            <ActionButton label="Undo" onClick={undoLastAction} />
          </div>

          <button
            type="button"
            aria-pressed={voice.enabled}
            onClick={() => voice.setEnabled((enabled) => !enabled)}
            className="mt-3 w-full rounded-2xl px-4 py-3 text-sm font-black active:opacity-80"
            style={{
              background: 'rgba(12,12,12,0.78)',
              border: '1px solid rgba(255,255,255,0.08)',
              color: voice.enabled ? '#4caf50' : '#d1d5db',
            }}
          >
            Voice {voice.enabled ? 'On' : 'Off'}
          </button>
        </section>

        {showSummary && (
          <div className="absolute inset-0 flex items-end justify-center bg-black/70 px-4 pb-4">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby={SUMMARY_HEADING_ID}
              className="w-full rounded-2xl p-5"
              style={{
                background: '#181818',
                border: '1px solid rgba(255,255,255,0.08)',
                paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))',
              }}
            >
              <p
                className="text-xs font-black tracking-widest"
                style={{ color: '#ff9159' }}
              >
                SHOOTING VISION TRAINING
              </p>
              <h1 id={SUMMARY_HEADING_ID} className="mt-1 text-2xl font-black">
                Session Complete
              </h1>

              <div className="mt-5 grid grid-cols-3 overflow-hidden rounded-2xl bg-black/30">
                <Stat label="Attempts" value={tracker.state.attempts} />
                <Stat label="Makes" value={tracker.state.makes} />
                <Stat label="Rate" value={formatRate(rate)} />
              </div>

              {saveError && (
                <p className="mt-4 text-sm font-bold" style={{ color: '#f87171' }}>
                  {saveError}
                </p>
              )}

              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={discardSession}
                  disabled={saving}
                  className="rounded-2xl px-4 py-4 font-black active:opacity-80 disabled:opacity-50"
                  style={{ background: '#252525', color: '#f5f5f5' }}
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={saveSession}
                  disabled={saving}
                  className="rounded-2xl px-4 py-4 font-black active:opacity-80 disabled:opacity-50"
                  style={{ background: '#ff9159', color: '#111' }}
                >
                  {saving ? 'Saving...' : 'Save Session'}
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  )
}

function Stat({
  label,
  value,
}: {
  label: string
  value: number | string
}) {
  return (
    <div className="px-3 py-4 text-center">
      <p className="text-2xl font-black leading-none">{value}</p>
      <p className="mt-1 text-[10px] font-black uppercase tracking-widest text-white/55">
        {label}
      </p>
    </div>
  )
}

function ActionButton({
  label,
  onClick,
}: {
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-14 rounded-2xl px-2 text-sm font-black active:opacity-80"
      style={{
        background: 'rgba(245,245,245,0.92)',
        color: '#111',
      }}
    >
      {label}
    </button>
  )
}
