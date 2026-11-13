import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Start Free | HoopDiary',
  description: 'Create a HoopDiary account and use every current tool to record your basketball growth.',
}

const INCLUDED_TOOLS = [
  'Game logging and full stat tracking',
  'Shot charts, heatmaps, and game summaries',
  'Multiple seasons and season history',
  'Training plans, drill logs, and session history',
  'Career trends, scouting reports, and share cards',
]

export default function PricingPage() {
  return (
    <div className="no-scrollbar hd-page" style={{ overflowY: 'auto' }}>
      <div className="max-w-lg mx-auto px-4 pt-14 pb-16">
        <Link href="/" className="inline-flex items-center gap-1.5 mb-10" style={{ color: 'var(--hd-muted)', fontSize: 13 }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <polyline points="15 18 9 12 15 6"/>
          </svg>
          Back
        </Link>

        <div className="text-center mb-8">
          <p className="hd-eyebrow mb-2" style={{ fontSize: 10 }}>HOOPDIARY</p>
          <h1 className="font-black text-white mb-3" style={{ fontSize: 34, letterSpacing: -1 }}>
            Start tracking for free
          </h1>
          <p className="hd-muted" style={{ fontSize: 15, lineHeight: 1.6 }}>
            HoopDiary is focused on helping dedicated hoopers record their games, training, and growth. Create an account and use every current tool.
          </p>
        </div>

        <div className="rounded-2xl p-5 mb-8" style={{ background: 'linear-gradient(135deg, rgba(255,145,89,0.1), rgba(255,101,53,0.04))', border: '1px solid rgba(255,145,89,0.24)' }}>
          <div className="flex items-end justify-between mb-5">
            <div>
              <p className="font-black text-white" style={{ fontSize: 20 }}>Full Access</p>
              <p className="hd-muted" style={{ fontSize: 13, marginTop: 2 }}>No credit card required</p>
            </div>
            <p className="font-black text-white" style={{ fontSize: 34, letterSpacing: -1 }}>$0</p>
          </div>
          <ul className="space-y-2.5 mb-6">
            {INCLUDED_TOOLS.map(tool => (
              <li key={tool} className="flex items-start gap-2.5">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4ade80" strokeWidth="2.5" strokeLinecap="round" style={{ flexShrink: 0, marginTop: 1 }}>
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
                <span className="hd-muted" style={{ fontSize: 13 }}>{tool}</span>
              </li>
            ))}
          </ul>
          <Link href="/login"
            className="block w-full py-3.5 rounded-xl font-black text-black text-center hd-primary-action"
            style={{ fontSize: 14 }}>
            Create Account
          </Link>
        </div>

        <div className="rounded-2xl px-4 py-4 mb-10" style={{ background: '#141414', border: '1px solid rgba(255,255,255,0.06)' }}>
          <p className="font-black text-white mb-1.5" style={{ fontSize: 14 }}>Why free?</p>
          <p className="hd-muted" style={{ fontSize: 13, lineHeight: 1.65 }}>
            HoopDiary is built around growth records first. The more consistently players record games and training, the more useful the platform becomes for future reviews, coaching connections, and training plans.
          </p>
        </div>

        <div className="flex items-center justify-center gap-4">
          <Link href="/" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>Home</Link>
          <span style={{ color: '#2a2a2a' }}>·</span>
          <Link href="/login" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>Log In</Link>
          <span style={{ color: '#2a2a2a' }}>·</span>
          <a href="/terms" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>Terms</a>
          <span style={{ color: '#2a2a2a' }}>·</span>
          <a href="/privacy" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>Privacy</a>
        </div>
      </div>
    </div>
  )
}
