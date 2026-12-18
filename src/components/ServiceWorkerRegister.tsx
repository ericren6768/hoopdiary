'use client'

import { useEffect, useState } from 'react'
import { BasketballIcon, CloseIcon } from '@/components/AppIcons'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function isIosSafari() {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  return /iphone|ipad|ipod/i.test(ua) && /safari/i.test(ua) && !/chrome|crios|fxios/i.test(ua)
}

export function isStandalone() {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    ('standalone' in navigator && (navigator as { standalone?: boolean }).standalone === true)
  )
}

export const INSTALL_DISMISSED_KEY = 'hd_install_dismissed'

export function getAndroidPrompt(): BeforeInstallPromptEvent | null {
  return (window as { __hdInstallPrompt?: BeforeInstallPromptEvent }).__hdInstallPrompt ?? null
}

export default function ServiceWorkerRegister() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [showBanner, setShowBanner] = useState(false)
  const [showIosBanner, setShowIosBanner] = useState(false)

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      if (process.env.NODE_ENV === 'development') {
        navigator.serviceWorker.getRegistrations()
          .then(registrations => Promise.all(registrations.map(reg => reg.unregister())))
          .then(() => {
            if (navigator.serviceWorker.controller) window.location.reload()
          })
          .catch(() => {})
        return
      }

      navigator.serviceWorker.register('/sw.js').catch(() => {})

      // When a new SW activates (new version deployed), reload to get fresh content.
      // Matches the auto-refresh behaviour users see on Android Chrome.
      let reloading = false
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloading) return
        reloading = true
        window.location.reload()
      })
    }

    if (localStorage.getItem(INSTALL_DISMISSED_KEY) || isStandalone()) return

    if (isIosSafari()) {
      const timer = window.setTimeout(() => setShowIosBanner(true), 0)
      return () => window.clearTimeout(timer)
    }

    const handler = (e: Event) => {
      e.preventDefault()
      const prompt = e as BeforeInstallPromptEvent
      ;(window as { __hdInstallPrompt?: BeforeInstallPromptEvent }).__hdInstallPrompt = prompt
      setInstallPrompt(prompt)
      setShowBanner(true)
    }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  async function handleInstall() {
    if (!installPrompt) return
    await installPrompt.prompt()
    const { outcome } = await installPrompt.userChoice
    if (outcome === 'accepted') setShowBanner(false)
  }

  function dismiss() {
    localStorage.setItem(INSTALL_DISMISSED_KEY, '1')
    setShowBanner(false)
    setShowIosBanner(false)
  }

  if (showIosBanner) {
    return (
      <div className="fixed bottom-20 left-0 right-0 z-50 flex justify-center px-4">
        <div className="w-full max-w-sm rounded-2xl shadow-xl px-4 pt-3 pb-4"
          style={{ background: '#1a1a1a', border: '1px solid rgba(255,145,89,0.3)' }}>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <span style={{ color: '#ff9159' }}><BasketballIcon size={20} /></span>
              <p className="font-black text-white" style={{ fontSize: 13 }}>Install HoopDiary</p>
            </div>
            <button onClick={dismiss} aria-label="Dismiss" style={{ color: 'var(--hd-subtle)', lineHeight: 1, padding: '0 4px' }}><CloseIcon size={18} /></button>
          </div>
          <div className="space-y-1.5" style={{ fontSize: 12, color: '#aaa' }}>
            <div className="flex items-center gap-2">
              <span style={{ color: '#ff9159', fontWeight: 900 }}>1</span>
              <span>Tap the</span>
              <span className="px-1.5 py-0.5 rounded" style={{ background: '#2a2a2a', color: '#e0e0e0' }}>Share ↑</span>
              <span>button</span>
            </div>
            <div className="flex items-center gap-2">
              <span style={{ color: '#ff9159', fontWeight: 900 }}>2</span>
              <span>Select</span>
              <span className="px-1.5 py-0.5 rounded" style={{ background: '#2a2a2a', color: '#e0e0e0' }}>Add to Home Screen</span>
            </div>
            <div className="flex items-center gap-2">
              <span style={{ color: '#ff9159', fontWeight: 900 }}>3</span>
              <span>Tap</span>
              <span className="px-1.5 py-0.5 rounded" style={{ background: '#2a2a2a', color: '#e0e0e0' }}>Add</span>
              <span>in the top right</span>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!showBanner) return null

  return (
    <div className="fixed bottom-20 left-0 right-0 z-50 flex justify-center px-4">
      <div className="w-full max-w-sm flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl"
        style={{ background: '#1a1a1a', border: '1px solid rgba(255,145,89,0.3)' }}>
        <span style={{ color: '#ff9159' }}><BasketballIcon size={24} /></span>
        <div className="flex-1 min-w-0">
          <p className="font-black text-white" style={{ fontSize: 13 }}>Install HoopDiary</p>
          <p style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>Add to home screen as an app</p>
        </div>
        <button onClick={dismiss}
          aria-label="Dismiss"
          style={{ color: 'var(--hd-subtle)', lineHeight: 1, padding: '0 4px' }}><CloseIcon size={18} /></button>
        <button onClick={handleInstall}
          className="font-black px-3 py-1.5 rounded-xl flex-shrink-0"
          style={{ background: '#ff9159', color: '#000', fontSize: 12 }}>
          Install
        </button>
      </div>
    </div>
  )
}
