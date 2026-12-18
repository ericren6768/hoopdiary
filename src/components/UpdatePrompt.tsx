'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { CloseIcon } from '@/components/AppIcons'

const CHECK_INTERVAL_MS = 30 * 60 * 1000

// Live recording screens: never invite a reload in the middle of a game.
const RECORDING_SCREEN = /^\/dashboard\/(game\/[^/]+$|shot-tracker)|^\/game\/[^/]+\/record$/

export default function UpdatePrompt() {
  const path = usePathname() ?? ''
  const [liveVersion, setLiveVersion] = useState(process.env.NEXT_PUBLIC_APP_VERSION)
  const [dismissedVersion, setDismissedVersion] = useState('')

  useEffect(() => {
    async function check() {
      if (document.visibilityState !== 'visible') return
      try {
        const res = await fetch('/api/version', { cache: 'no-store' })
        if (!res.ok) return
        const { version } = await res.json()
        if (version) setLiveVersion(version)
      } catch {
        // Offline: the next check will try again.
      }
    }

    check()
    // An installed app can stay open for days, so also check when it comes back.
    document.addEventListener('visibilitychange', check)
    const timer = window.setInterval(check, CHECK_INTERVAL_MS)
    return () => {
      document.removeEventListener('visibilitychange', check)
      window.clearInterval(timer)
    }
  }, [])

  if (liveVersion === process.env.NEXT_PUBLIC_APP_VERSION) return null
  if (liveVersion === dismissedVersion || RECORDING_SCREEN.test(path)) return null

  return (
    <div role="status" className="fixed bottom-20 inset-x-0 z-40 flex justify-center px-4 pointer-events-none">
      <div className="pointer-events-auto w-full max-w-sm flex items-center gap-3 pl-4 pr-3 py-3 rounded-2xl shadow-xl"
        style={{ background: 'var(--hd-surface-raised)', border: '1px solid rgba(255,145,89,0.3)' }}>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-black text-white">Update available</p>
          <p className="text-xs" style={{ color: 'var(--hd-muted)' }}>Refresh to get the latest version</p>
        </div>
        <button onClick={() => window.location.reload()}
          className="hd-tap text-sm font-black px-4 py-2 rounded-xl flex-shrink-0"
          style={{ background: 'var(--hd-accent)', color: '#000' }}>
          Refresh
        </button>
        <button onClick={() => setDismissedVersion(liveVersion ?? '')} aria-label="Later"
          className="hd-tap p-1 flex-shrink-0" style={{ color: 'var(--hd-subtle)' }}>
          <CloseIcon size={18} />
        </button>
      </div>
    </div>
  )
}
