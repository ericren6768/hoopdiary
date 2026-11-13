'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { useCameraStream } from '@/hooks/useCameraStream'
import { saveHoopROI } from '@/lib/shotTracker/roiStorage'
import { analyzeRoiVisualReference } from '@/lib/vision/rimAlignment'
import type { HoopROI } from '@/types/shotTracker'

type SetupStep = 'guide' | 'camera' | 'roi'

const DASHBOARD_ROUTE = '/dashboard/shot-tracker'
const SESSION_ROUTE = '/dashboard/shot-tracker/session'
const ANALYSIS_WIDTH = 240

const DEFAULT_ROI: HoopROI = {
  x: 0.32,
  y: 0.34,
  width: 0.36,
  height: 0.22,
  savedAt: 0,
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

export default function ShotTrackerSetupPage() {
  const router = useRouter()
  const { user } = useAuth()
  const camera = useCameraStream()
  const frameRef = useRef<HTMLDivElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const dragOffsetRef = useRef({ x: 0, y: 0 })
  const activePointerIdRef = useRef<number | null>(null)
  const [step, setStep] = useState<SetupStep>('guide')
  const [roi, setRoi] = useState<HoopROI>(DEFAULT_ROI)
  const [calibrationError, setCalibrationError] = useState<string | null>(null)
  const cameraReady = camera.status === 'ready'
  const canSaveRoi = cameraReady && Boolean(user)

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
    if (step !== 'roi') {
      activePointerIdRef.current = null
      dragOffsetRef.current = { x: 0, y: 0 }
    }

    return () => {
      activePointerIdRef.current = null
      dragOffsetRef.current = { x: 0, y: 0 }
    }
  }, [step])

  function openCamera() {
    setStep('camera')
    void camera.start()
  }

  function closeSetup() {
    camera.stop()
    router.push(DASHBOARD_ROUTE)
  }

  function enterRoiMode() {
    if (!canSaveRoi) {
      return
    }

    setCalibrationError(null)
    setStep('roi')
  }

  function confirmRimArea() {
    if (!canSaveRoi || !user) {
      return
    }

    const video = videoRef.current
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d', { willReadFrequently: true })

    if (
      !video ||
      !canvas ||
      !context ||
      video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
      video.videoWidth <= 0 ||
      video.videoHeight <= 0
    ) {
      setCalibrationError('Camera frame is not ready yet. Try again in a moment.')
      return
    }

    const scale = ANALYSIS_WIDTH / video.videoWidth
    const width = ANALYSIS_WIDTH
    const height = Math.max(1, Math.round(video.videoHeight * scale))

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }

    context.drawImage(video, 0, 0, width, height)

    const visualReference = analyzeRoiVisualReference(
      context.getImageData(0, 0, width, height),
      roi,
    )

    if (!visualReference) {
      setCalibrationError('Could not read the rim area. Make the green box larger or improve lighting.')
      return
    }

    saveHoopROI(user.uid, {
      ...roi,
      savedAt: Date.now(),
      visualReference,
    })
    camera.stop()
    router.push(SESSION_ROUTE)
  }

  function startDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (step !== 'roi' || activePointerIdRef.current !== null) {
      return
    }

    const frame = frameRef.current

    if (!frame) {
      return
    }

    const frameRect = frame.getBoundingClientRect()
    const pointerX = (event.clientX - frameRect.left) / frameRect.width
    const pointerY = (event.clientY - frameRect.top) / frameRect.height

    dragOffsetRef.current = {
      x: pointerX - roi.x,
      y: pointerY - roi.y,
    }
    activePointerIdRef.current = event.pointerId

    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  function moveRoi(deltaX: number, deltaY: number) {
    setRoi((currentRoi) => ({
      ...currentRoi,
      x: clamp(currentRoi.x + deltaX, 0, 1 - currentRoi.width),
      y: clamp(currentRoi.y + deltaY, 0, 1 - currentRoi.height),
    }))
  }

  function moveDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (step !== 'roi' || activePointerIdRef.current !== event.pointerId) {
      return
    }

    const frame = frameRef.current

    if (!frame) {
      return
    }

    const frameRect = frame.getBoundingClientRect()
    const pointerX = (event.clientX - frameRect.left) / frameRect.width
    const pointerY = (event.clientY - frameRect.top) / frameRect.height
    const nextX = clamp(pointerX - dragOffsetRef.current.x, 0, 1 - roi.width)
    const nextY = clamp(pointerY - dragOffsetRef.current.y, 0, 1 - roi.height)

    setRoi((currentRoi) => ({
      ...currentRoi,
      x: nextX,
      y: nextY,
    }))
  }

  function stopDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (activePointerIdRef.current !== event.pointerId) {
      return
    }

    activePointerIdRef.current = null

    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture?.(event.pointerId)
    }
  }

  function handleRoiKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (step !== 'roi') {
      return
    }

    const stepSize = event.shiftKey ? 0.04 : 0.01

    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      moveRoi(-stepSize, 0)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      moveRoi(stepSize, 0)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      moveRoi(0, -stepSize)
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      moveRoi(0, stepSize)
    }
  }

  const statusMessage =
    camera.status === 'denied'
      ? 'Camera access was denied. Allow camera access in your browser settings, then try again.'
      : camera.status === 'unavailable'
        ? 'Camera is unavailable on this device or browser.'
        : null

  return (
    <div className="max-w-lg mx-auto min-h-screen px-4 pt-6 pb-28" style={{ background: '#121212' }}>
      <header className="flex items-start justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-black tracking-widest mb-1" style={{ color: '#ff9159' }}>
            SHOT TRACKER SETUP
          </p>
          <h1 className="text-white font-black leading-none" style={{ fontSize: 30 }}>
            Set your rim area
          </h1>
        </div>
        <button
          type="button"
          onClick={closeSetup}
          className="shrink-0 rounded-full px-4 py-2 text-sm font-black active:opacity-80"
          style={{ color: 'var(--hd-muted)', background: '#181818', border: '1px solid #252525' }}
        >
          Close
        </button>
      </header>

      {step === 'guide' && (
        <section className="space-y-4">
          <div className="rounded-2xl p-5" style={{ background: '#181818', border: '1px solid #252525' }}>
            <h2 className="text-white text-lg font-black mb-3">Camera placement</h2>
            <ul className="space-y-3 text-sm font-bold" style={{ color: 'var(--hd-muted)' }}>
              <li>Place your phone 3-5m from the hoop with the rim clearly visible.</li>
              <li>Use a stable stand. If the phone moves after calibration, recalibrate before tracking.</li>
              <li>Keep the rim near the center of the frame and avoid heavy backlight.</li>
              <li>Frame only the rim during calibration. A wide box can make nearby balls count as makes.</li>
            </ul>
          </div>

          <div className="rounded-2xl p-4" style={{ background: '#101010', border: '1px solid rgba(76,175,80,0.3)' }}>
            <p className="text-xs font-black tracking-widest mb-2" style={{ color: '#4caf50' }}>
              BEFORE YOU START
            </p>
            <p className="text-sm font-bold leading-6" style={{ color: '#d1d5db' }}>
              Calibrate after the phone is locked in place. The saved rim area is tied to this camera angle.
            </p>
          </div>

          <button
            type="button"
            onClick={openCamera}
            className="w-full rounded-2xl px-5 py-5 text-left active:opacity-80"
            style={{
              background: 'linear-gradient(135deg,#ff9159,#ff6020)',
              boxShadow: '0 4px 20px rgba(255,145,89,0.35)',
            }}
          >
            <span className="block text-black text-lg font-black">Open Camera</span>
            <span className="block text-black/70 text-sm font-bold mt-1">
              Check your angle before selecting the rim.
            </span>
          </button>
        </section>
      )}

      {(step === 'camera' || step === 'roi') && (
        <section className="space-y-4">
          <div className="rounded-2xl px-4 py-4" style={{ background: '#181818', border: '1px solid #252525' }}>
            <p className="text-xs font-black tracking-widest mb-2" style={{ color: step === 'roi' ? '#4caf50' : '#ff9159' }}>
              {step === 'roi' ? 'CALIBRATING RIM' : 'CHECK CAMERA ANGLE'}
            </p>
            <p className="text-sm font-bold leading-6" style={{ color: 'var(--hd-muted)' }}>
              {step === 'roi'
                ? 'Drag the green box so it hugs the outside edge of the rim. Do not include extra backboard or empty space.'
                : 'Make sure the phone is steady and the rim will stay in the same spot for the whole session.'}
            </p>
          </div>

          <div
            ref={frameRef}
            className="relative aspect-[3/4] overflow-hidden rounded-2xl"
            style={{ background: '#050505', border: '1px solid #252525' }}
          >
            <video
              ref={videoRef}
              className="h-full w-full object-cover"
              playsInline
              muted
              autoPlay
            />
            <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
            <div
              role="button"
              tabIndex={step === 'roi' ? 0 : -1}
              aria-label="Rim area. Drag or use arrow keys to move."
              onPointerDown={startDrag}
              onPointerMove={moveDrag}
              onPointerUp={stopDrag}
              onPointerCancel={stopDrag}
              onKeyDown={handleRoiKeyDown}
              className={step === 'roi' ? 'absolute touch-none cursor-move' : 'absolute pointer-events-none'}
              style={{
                left: `${roi.x * 100}%`,
                top: `${roi.y * 100}%`,
                width: `${roi.width * 100}%`,
                height: `${roi.height * 100}%`,
                border: '3px solid #4caf50',
                boxShadow: '0 0 0 999px rgba(0,0,0,0.28), 0 0 18px rgba(76,175,80,0.55)',
                background: 'rgba(76,175,80,0.08)',
              }}
            />
          </div>

          {camera.status === 'starting' && (
            <p className="text-sm font-bold" style={{ color: 'var(--hd-muted)' }}>
              Starting camera...
            </p>
          )}

          {statusMessage && (
            <div className="rounded-2xl px-4 py-4" style={{ background: '#181818', border: '1px solid rgba(239,68,68,0.35)' }}>
              <p className="text-sm font-bold" style={{ color: '#ef4444' }}>
                {statusMessage}
              </p>
            </div>
          )}

          {!user && (
            <div className="rounded-2xl px-4 py-4" style={{ background: '#181818', border: '1px solid rgba(255,145,89,0.25)' }}>
              <p className="text-sm font-bold" style={{ color: '#ff9159' }}>
                Sign in before saving your rim area.
              </p>
            </div>
          )}

          {step === 'camera' && (
            <div className="space-y-3">
              <p className="text-sm font-bold leading-6" style={{ color: '#d1d5db' }}>
                If the phone angle looks good, continue. If you move the phone after this, come back and calibrate again.
              </p>
              <button
                type="button"
                onClick={enterRoiMode}
                aria-disabled={!canSaveRoi}
                className="w-full rounded-2xl px-5 py-4 text-left font-black active:opacity-80"
                style={{ color: '#111', background: canSaveRoi ? '#4caf50' : '#2d2d2d', opacity: canSaveRoi ? 1 : 0.45 }}
              >
                Select Rim Area
              </button>
            </div>
          )}

          {step === 'roi' && (
            <div className="space-y-3">
              <p className="text-sm font-bold" style={{ color: 'var(--hd-muted)' }}>
                The green box is the make zone. A ball must pass down through this saved area to count as a make.
              </p>
              <p className="text-sm font-bold leading-6" style={{ color: '#d1d5db' }}>
                After confirming, keep the phone in the same place. Use Recalibrate in the session if the camera gets bumped.
              </p>
              {calibrationError && (
                <p className="rounded-2xl px-4 py-3 text-sm font-bold" style={{ color: '#f87171', background: 'rgba(248,113,113,0.1)', border: '1px solid rgba(248,113,113,0.28)' }}>
                  {calibrationError}
                </p>
              )}
              <button
                type="button"
                onClick={confirmRimArea}
                aria-disabled={!canSaveRoi}
                className="w-full rounded-2xl px-5 py-4 text-left font-black active:opacity-80"
                style={{
                  color: '#111',
                  background: canSaveRoi ? '#4caf50' : '#2d2d2d',
                  opacity: canSaveRoi ? 1 : 0.45,
                }}
              >
                Confirm Rim Area
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
