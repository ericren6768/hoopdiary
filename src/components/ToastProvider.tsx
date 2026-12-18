'use client'

import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

type ToastTone = 'info' | 'success' | 'error'

interface Toast {
  id: number
  message: string
  tone: ToastTone
}

interface ToastContextValue {
  showToast: (message: string, tone?: ToastTone) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

const TONE_STYLE: Record<ToastTone, { bg: string; border: string; color: string; dot: string }> = {
  info: {
    bg: 'rgba(12,179,255,0.12)',
    border: 'rgba(12,179,255,0.28)',
    color: '#b8e9ff',
    dot: '#0cb3ff',
  },
  success: {
    bg: 'rgba(76,175,80,0.14)',
    border: 'rgba(76,175,80,0.3)',
    color: '#c8f6cf',
    dot: '#4caf50',
  },
  error: {
    bg: 'rgba(248,113,113,0.14)',
    border: 'rgba(248,113,113,0.3)',
    color: '#ffd0c2',
    dot: '#f87171',
  },
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const showToast = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = Date.now() + Math.random()
    setToasts(prev => [...prev.slice(-2), { id, message, tone }])
    window.setTimeout(() => {
      setToasts(prev => prev.filter(toast => toast.id !== id))
    }, 3200)
  }, [])

  const value = useMemo(() => ({ showToast }), [showToast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed inset-x-0 bottom-6 z-[120] pointer-events-none px-4">
        <div className="mx-auto max-w-lg space-y-2">
          {toasts.map(toast => {
            const tone = TONE_STYLE[toast.tone]
            return (
              <div
                key={toast.id}
                className="pointer-events-auto flex items-center gap-3 rounded-2xl px-4 py-3 shadow-lg"
                style={{
                  background: tone.bg,
                  border: `1px solid ${tone.border}`,
                  color: tone.color,
                  boxShadow: '0 18px 48px rgba(0,0,0,0.35)',
                  backdropFilter: 'blur(10px)',
                }}
              >
                <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: tone.dot, boxShadow: `0 0 12px ${tone.dot}` }} />
                <p className="text-sm font-bold leading-snug">{toast.message}</p>
              </div>
            )
          })}
        </div>
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used within ToastProvider')
  return context
}
