'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/contexts/AuthContext'
import { loadHoopROI } from '@/lib/shotTracker/roiStorage'
import { listShotTrackerSessions } from '@/lib/shotTracker/sessions'
import { SHOOTING_VISION_SETUP_ROUTE } from '@/lib/visionTraining'
import type { ShotTrackerSessionSummary } from '@/types/shotTracker'

function formatDate(value: string): string {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return 'Recent session'
  }

  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function formatMinutes(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60))

  return `${minutes} min`
}

function formatPercentage(session: ShotTrackerSessionSummary): string {
  if (session.attempts <= 0) {
    return '0%'
  }

  return `${Math.round((session.makes / session.attempts) * 100)}%`
}

export default function ShotTrackerPage() {
  const { user, loading: authLoading } = useAuth()
  const [sessions, setSessions] = useState<ShotTrackerSessionSummary[]>([])
  const [cameraReady, setCameraReady] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    let alive = true

    async function loadDashboard() {
      if (authLoading) {
        return
      }

      if (!user) {
        setSessions([])
        setCameraReady(false)
        setLoading(false)
        return
      }

      setLoading(true)
      setLoadError(false)

      try {
        setCameraReady(Boolean(loadHoopROI(user.uid)))
        const recentSessions = await listShotTrackerSessions(user.uid, 6)

        if (!alive) {
          return
        }

        setSessions(recentSessions)
      } catch {
        if (!alive) {
          return
        }

        setSessions([])
        setLoadError(true)
      } finally {
        if (alive) {
          setLoading(false)
        }
      }
    }

    loadDashboard()

    return () => {
      alive = false
    }
  }, [authLoading, user])

  return (
    <div className="max-w-lg mx-auto min-h-screen px-4 pt-6 pb-28" style={{ background: '#121212' }}>
      <header className="mb-6">
        <p className="text-xs font-black tracking-widest mb-1" style={{ color: '#ff9159' }}>
          VISION TRAINING
        </p>
        <h1 className="text-white font-black leading-none" style={{ fontSize: 30 }}>
          Shooting Vision Training
        </h1>
      </header>

      <section className="space-y-3">
        <Link
          href={SHOOTING_VISION_SETUP_ROUTE}
          className="block rounded-2xl px-5 py-5 active:opacity-80"
          style={{
            background: 'linear-gradient(135deg,#ff9159,#ff6020)',
            boxShadow: '0 4px 20px rgba(255,145,89,0.35)',
          }}
        >
          <span className="text-black text-lg font-black">Start Training</span>
          <span className="block text-black/70 text-sm font-bold mt-1">
            Calibrate the rim before each session
          </span>
        </Link>

        <Link
          href={SHOOTING_VISION_SETUP_ROUTE}
          className="flex items-center justify-between gap-4 rounded-2xl px-4 py-4 active:opacity-80"
          style={{ background: '#181818', border: '1px solid #252525' }}
        >
          <span>
            <span className="block text-white font-black">
              {cameraReady ? 'Recalibrate Camera' : 'Set Up Camera'}
            </span>
            <span className="block text-sm mt-1" style={{ color: 'var(--hd-muted)' }}>
              Fresh setup is required for every session
            </span>
          </span>
          <span
            className="text-xs font-black tracking-widest px-3 py-1 rounded-full"
            style={{
              color: cameraReady ? '#4caf50' : '#ff9159',
              background: cameraReady ? 'rgba(76,175,80,0.12)' : 'rgba(255,145,89,0.1)',
              border: `1px solid ${cameraReady ? 'rgba(76,175,80,0.25)' : 'rgba(255,145,89,0.25)'}`,
            }}
          >
            {cameraReady ? 'SAVED' : 'NEEDED'}
          </span>
        </Link>
      </section>

      <section className="mt-8">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-white text-sm font-black tracking-widest">RECENT SESSIONS</h2>
          <span className="text-xs font-black" style={{ color: 'var(--hd-muted)' }}>
            LAST 6
          </span>
        </div>

        {loading && (
          <div className="rounded-2xl px-4 py-8 text-center" style={{ background: '#181818', border: '1px solid #252525' }}>
            <div className="w-6 h-6 border-2 rounded-full animate-spin mx-auto" style={{ borderColor: '#ff9159', borderTopColor: 'transparent' }} />
            <p className="text-sm mt-3" style={{ color: 'var(--hd-muted)' }}>Loading sessions...</p>
          </div>
        )}

        {!loading && loadError && (
          <div className="rounded-2xl px-4 py-5" style={{ background: '#181818', border: '1px solid rgba(239,68,68,0.35)' }}>
            <p className="text-sm font-bold" style={{ color: '#ef4444' }}>
              Could not load recent sessions.
            </p>
          </div>
        )}

        {!loading && !loadError && sessions.length === 0 && (
          <div className="rounded-2xl px-4 py-8 text-center" style={{ background: '#181818', border: '1px solid #252525' }}>
            <p className="text-white font-black">No shot sessions yet</p>
            <p className="text-sm mt-2" style={{ color: 'var(--hd-muted)' }}>
              Start a session to see your makes, attempts, and shooting percentage here.
            </p>
          </div>
        )}

        {!loading && !loadError && sessions.length > 0 && (
          <div className="space-y-2">
            {sessions.map(session => (
              <div
                key={session.id}
                className="rounded-2xl px-4 py-4"
                style={{ background: '#181818', border: '1px solid #252525' }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-white font-black">{formatDate(session.startedAt)}</p>
                    <p className="text-sm mt-1" style={{ color: 'var(--hd-muted)' }}>
                      {formatMinutes(session.durationSeconds)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-white font-black">
                      {session.makes}/{session.attempts}
                    </p>
                    <p className="text-sm font-black mt-1" style={{ color: '#ff9159' }}>
                      {formatPercentage(session)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
