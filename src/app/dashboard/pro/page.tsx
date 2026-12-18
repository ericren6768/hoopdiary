'use client'

import { useRouter } from 'next/navigation'
import { CloseIcon } from '@/components/AppIcons'

const TOOLS = [
  'Game logging and full stats',
  'Shot charts and heatmaps',
  'Multiple seasons',
  'Career trends and scouting reports',
  'Share cards and exports',
  'Training plans and session history',
]

export default function FullAccessPage() {
  const router = useRouter()

  return (
    <div className="max-w-lg mx-auto px-4 pb-10" style={{ minHeight: '100vh', background: '#121212' }}>
      <div className="flex items-center justify-between pt-6 mb-8">
        <div style={{ width: 40 }} />
        <p className="font-black tracking-widest" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>HOOPDIARY</p>
        <button onClick={() => router.back()} aria-label="Close full access page" className="hd-tap p-2 rounded-xl" style={{ background: '#1a1a1a', color: '#888' }}>
          <CloseIcon />
        </button>
      </div>

      <section className="text-center mb-6">
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4" style={{ background: 'rgba(255,145,89,0.12)', border: '1px solid rgba(255,145,89,0.25)' }}>
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#ff9159" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 21h8M12 17v4" />
            <path d="M7 4h10l-1 7a5 5 0 0 1-8 0L7 4z" />
            <path d="M5 5H3a2 2 0 0 0 0 4h2" />
            <path d="M19 5h2a2 2 0 0 1 0 4h-2" />
          </svg>
        </div>
        <h1 className="font-black text-white" style={{ fontSize: 28, letterSpacing: -0.5 }}>
          All tools are unlocked
        </h1>
        <p className="mt-3" style={{ fontSize: 14, lineHeight: 1.65, color: 'var(--hd-muted)' }}>
          Every registered HoopDiary player can use the current app with full access. Keep recording your games, training, and progress.
        </p>
      </section>

      <section className="rounded-2xl p-5 mb-5" style={{ background: 'linear-gradient(135deg, rgba(255,145,89,0.1), rgba(255,101,53,0.04))', border: '1px solid rgba(255,145,89,0.24)' }}>
        <p className="font-black tracking-widest mb-4" style={{ fontSize: 12, color: '#ff9159' }}>INCLUDED NOW</p>
        <div className="space-y-3">
          {TOOLS.map(tool => (
            <div key={tool} className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(74,222,128,0.14)' }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#4ade80" strokeWidth="3" strokeLinecap="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </div>
              <span style={{ fontSize: 14, color: '#d5d5d5' }}>{tool}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl px-4 py-4 mb-6" style={{ background: '#181818', border: '1px solid rgba(255,255,255,0.06)' }}>
        <p className="font-black text-white mb-1.5" style={{ fontSize: 14 }}>What comes next</p>
        <p style={{ fontSize: 13, lineHeight: 1.65, color: 'var(--hd-muted)' }}>
          HoopDiary is moving toward deeper training intelligence, player reviews, and coach connections. The current app is open so players can build the growth records those future tools will use.
        </p>
      </section>

      <button
        type="button"
        onClick={() => router.push('/dashboard')}
        className="w-full py-4 rounded-2xl font-black text-black hd-primary-action"
      >
        Back to Dashboard
      </button>
    </div>
  )
}
