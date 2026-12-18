'use client'

import { useRouter } from 'next/navigation'
import { CloseIcon } from '@/components/AppIcons'

export default function PausedToolPage() {
  const router = useRouter()

  return (
    <div className="max-w-lg mx-auto px-4 pb-10" style={{ minHeight: '100vh', background: '#121212' }}>
      <div className="flex items-center justify-between pt-6 mb-8">
        <div style={{ width: 40 }} />
        <p className="font-black tracking-widest" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>HOOPDIARY</p>
        <button onClick={() => router.back()} aria-label="Close" className="hd-tap p-2 rounded-xl" style={{ background: '#1a1a1a', color: '#888' }}>
          <CloseIcon />
        </button>
      </div>

      <section className="text-center pt-16">
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4" style={{ background: 'rgba(255,145,89,0.12)', border: '1px solid rgba(255,145,89,0.25)' }}>
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#ff9159" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5z" />
            <path d="M5 17l.75 2.25L8 20l-2.25.75L5 23l-.75-2.25L2 20l2.25-.75z" />
          </svg>
        </div>
        <h1 className="font-black text-white" style={{ fontSize: 28, letterSpacing: -0.5 }}>
          Coming Later
        </h1>
        <p className="mt-3 mx-auto" style={{ maxWidth: 320, fontSize: 14, lineHeight: 1.65, color: 'var(--hd-muted)' }}>
          This tool is paused while we rebuild it into a better training experience.
        </p>
      </section>
    </div>
  )
}
