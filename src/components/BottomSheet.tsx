'use client'

import { useEffect } from 'react'
import type { CSSProperties, ReactNode } from 'react'

let bodyLockCount = 0
let previousBodyOverflow = ''

interface BottomSheetProps {
  ariaLabel: string
  children: ReactNode
  className?: string
  closeOnOverlayClick?: boolean
  contentClassName?: string
  contentStyle?: CSSProperties
  placement?: 'bottom' | 'center'
  onClose: () => void
  overlayStyle?: CSSProperties
  showHandle?: boolean
}

export default function BottomSheet({
  ariaLabel,
  children,
  className = '',
  closeOnOverlayClick = true,
  contentClassName = '',
  contentStyle,
  onClose,
  overlayStyle,
  placement = 'bottom',
  showHandle = true,
}: BottomSheetProps) {
  useEffect(() => {
    if (bodyLockCount === 0) {
      previousBodyOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
    }
    bodyLockCount += 1

    return () => {
      bodyLockCount = Math.max(0, bodyLockCount - 1)
      if (bodyLockCount === 0) {
        document.body.style.overflow = previousBodyOverflow
      }
    }
  }, [])

  return (
    <div
      className={`fixed inset-0 z-50 flex justify-center ${placement === 'center' ? 'items-center' : 'items-end'} ${className}`}
      style={{ background: 'rgba(0,0,0,0.85)', ...overlayStyle }}
      onClick={closeOnOverlayClick ? onClose : undefined}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        className={`w-full max-w-lg rounded-t-3xl ${contentClassName}`}
        style={{
          background: '#141414',
          ...contentStyle,
        }}
        onClick={e => e.stopPropagation()}
      >
        {showHandle && (
          <div className="flex justify-center pt-3 pb-1">
            <div className="w-10 h-1 rounded-full" style={{ background: 'rgba(255,255,255,0.12)' }} />
          </div>
        )}
        {children}
      </div>
    </div>
  )
}
