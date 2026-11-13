'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/contexts/AuthContext'
import { BasketballIcon, CheckIcon, FlameIcon, TargetIcon, TrophyIcon } from '@/components/AppIcons'
import SourceLink from '@/components/SourceLink'

const FAQS = [
  {
    q: 'What is HoopDiary?',
    a: 'HoopDiary is a basketball growth journal for players who want their games, training, shots, and seasons recorded in one place.',
  },
  {
    q: 'Is HoopDiary free to use?',
    a: 'Yes. Create an account and use every current tool to start recording your basketball growth.',
  },
  {
    q: 'Who is it for?',
    a: 'Players, parents, and serious hoopers who want to see progress over time instead of losing every game and training session to memory.',
  },
  {
    q: 'What can I record?',
    a: 'Games, box score stats, shot charts, training sessions, seasons, opponents, and visual shot tracker sessions.',
  },
  {
    q: 'Why record everything?',
    a: 'Because growth is easier to understand when you can see your habits, games, shooting, and training history build up week after week.',
  },
]

const GROWTH_PATHS = [
  {
    title: 'Record Games',
    desc: 'Save every matchup, score, stat line, shot chart, and note so your season has a real history.',
    icon: TrophyIcon,
    color: '#ff9159',
    bg: 'rgba(255,145,89,0.12)',
  },
  {
    title: 'Track Training',
    desc: 'Log drills and sessions between games, then see consistency become part of your player story.',
    icon: FlameIcon,
    color: '#fbbf24',
    bg: 'rgba(251,191,36,0.12)',
  },
  {
    title: 'Build Your Story',
    desc: 'Turn scattered moments into a profile of how you play, how often you work, and where you improve.',
    icon: TargetIcon,
    color: '#60a5fa',
    bg: 'rgba(96,165,250,0.12)',
  },
]

const RECORDS = [
  'Games and season history',
  'Shot charts and makes or misses',
  'Training logs and streaks',
  'Opponent notes and scouting',
  'Shareable game summaries',
]

export default function LandingPage() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const [openFaq, setOpenFaq]     = useState<number | null>(null)
  useEffect(() => {
    if (!loading && user) router.replace('/dashboard')
  }, [user, loading, router])

  return (
    <div className="no-scrollbar hd-page" style={{ overflowY: 'auto' }}>
      <div className="max-w-5xl mx-auto" style={{ minHeight: '100vh' }}>

      {/* ── Hero ────────────────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden" style={{ minHeight: '92svh', display: 'flex', flexDirection: 'column' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/login-hero.jpg"
          alt=""
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 20%' }}
        />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, rgba(8,7,6,0.15) 0%, rgba(13,13,13,0.5) 45%, #0d0d0d 100%)' }} />

        <div className="relative z-10 w-full px-6 sm:px-8 pt-16 flex flex-col" style={{ flex: 1 }}>
          <div className="flex items-center gap-2 mb-1">
            <BasketballIcon size={30} color="#ff9159" strokeWidth={2.1} />
            <span className="font-black" style={{ fontSize: 28, color: 'var(--hd-text)' }}>HoopDiary</span>
          </div>
          <p className="hd-eyebrow" style={{ fontSize: 9 }}>BASKETBALL GROWTH JOURNAL</p>

          <div className="mt-auto mb-8" style={{ maxWidth: 620 }}>
            <h1 className="font-black mb-4" style={{ fontSize: 'clamp(40px, 8vw, 72px)', lineHeight: 1.02, color: 'var(--hd-text)' }}>
              Record your basketball growth.
            </h1>
            <p className="hd-muted" style={{ fontSize: 17, lineHeight: 1.65, maxWidth: 520 }}>
              Keep your games, training, shots, seasons, and progress together. Every serious hooper deserves a place where their work does not disappear.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 mb-10" style={{ maxWidth: 520 }}>
            <Link href="/login"
              className="flex-1 py-4 rounded-2xl font-black text-black text-center block hd-primary-action"
              style={{ fontSize: 16 }}>
              Start Recording Free
            </Link>
            <Link href="/login"
              className="flex-1 py-4 rounded-2xl font-bold text-center block hd-secondary-action"
              style={{ fontSize: 15 }}>
              Log In
            </Link>
          </div>

          <div className="grid grid-cols-3 gap-2 mb-10" style={{ maxWidth: 520 }}>
            {[
              ['Games', 'Stats'],
              ['Training', 'Habits'],
              ['Shots', 'Progress'],
            ].map(([top, bottom]) => (
              <div key={top} className="rounded-2xl px-3 py-3" style={{ background: 'rgba(244,241,236,0.06)', border: '1px solid rgba(244,241,236,0.08)' }}>
                <p className="font-black" style={{ fontSize: 14, color: 'var(--hd-text)' }}>{top}</p>
                <p className="font-bold mt-0.5" style={{ fontSize: 10, color: 'var(--hd-subtle)' }}>{bottom}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Growth paths ───────────────────────────────────────────────────── */}
      <div className="px-4 sm:px-8 py-12">
        <p className="hd-eyebrow text-center mb-3" style={{ fontSize: 10 }}>WHY IT EXISTS</p>
        <h2 className="font-black text-center mx-auto mb-4" style={{ fontSize: 30, lineHeight: 1.12, color: 'var(--hd-text)', maxWidth: 620 }}>
          Your basketball life should be visible.
        </h2>
        <p className="hd-muted text-center mx-auto mb-8" style={{ fontSize: 15, lineHeight: 1.65, maxWidth: 620 }}>
          HoopDiary is built around one habit: after you play or train, record it. Over time, those records become your player journey.
        </p>

        <div className="grid md:grid-cols-3 gap-3">
          {GROWTH_PATHS.map(item => {
            const Icon = item.icon
            return (
              <div key={item.title} className="rounded-2xl p-5 hd-card">
                <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ background: item.bg }}>
                  <Icon size={25} color={item.color} strokeWidth={2} />
                </div>
                <p className="font-black mt-4 mb-2" style={{ fontSize: 17, color: 'var(--hd-text)' }}>{item.title}</p>
                <p className="hd-muted" style={{ fontSize: 13, lineHeight: 1.6 }}>{item.desc}</p>
              </div>
            )
          })}
        </div>

        <div className="mt-4 rounded-2xl p-5 sm:p-6" style={{ background: 'linear-gradient(135deg, rgba(255,145,89,0.11) 0%, rgba(96,165,250,0.07) 100%)', border: '1px solid rgba(244,241,236,0.1)' }}>
          <div className="grid sm:grid-cols-[1.1fr_0.9fr] gap-5 items-center">
            <div>
              <p className="hd-eyebrow mb-2" style={{ fontSize: 10 }}>BUILT FOR THE LONG RUN</p>
              <p className="font-black" style={{ fontSize: 24, lineHeight: 1.15, color: 'var(--hd-text)' }}>Not just today&apos;s stats. Your full basketball timeline.</p>
              <p className="hd-muted mt-3" style={{ fontSize: 14, lineHeight: 1.65 }}>
                The value grows as you keep showing up. A player, parent, or future coach can look back and understand the work behind the improvement.
              </p>
            </div>
            <div className="space-y-2">
              {RECORDS.map(item => (
                <div key={item} className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(255,145,89,0.14)', color: '#ff9159' }}>
                    <CheckIcon size={14} strokeWidth={2.6} />
                  </span>
                  <span className="font-bold" style={{ fontSize: 13, color: 'var(--hd-text)' }}>{item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* FAQ */}
        <div className="mt-10">
          <h2 className="font-black mb-5" style={{ fontSize: 24, color: 'var(--hd-text)' }}>
            Frequently Asked Questions
          </h2>
          <div className="space-y-2">
            {FAQS.map((faq, i) => (
              <div key={i} className="rounded-2xl overflow-hidden hd-card">
                <button
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                  aria-expanded={openFaq === i}
                  className="w-full flex items-center justify-between px-4 py-4 text-left"
                >
                  <span className="font-black text-white pr-4" style={{ fontSize: 14 }}>{faq.q}</span>
                  <svg
                    width="16" height="16" viewBox="0 0 24 24" fill="none"
                    stroke="var(--hd-subtle)" strokeWidth="2.5" strokeLinecap="round"
                    style={{ flexShrink: 0, transform: openFaq === i ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}
                  >
                    <polyline points="6 9 12 15 18 9"/>
                  </svg>
                </button>
                {openFaq === i && (
                  <p className="px-4 pb-4" style={{ fontSize: 13, color: '#888', lineHeight: 1.65 }}>{faq.a}</p>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Final CTA */}
        <div className="mt-12 text-center">
          <p className="font-black mb-1" style={{ fontSize: 26, color: 'var(--hd-text)' }}>Start your basketball record today.</p>
          <p className="hd-muted mx-auto" style={{ fontSize: 14, marginBottom: 24, maxWidth: 420 }}>Create an account, record your first game or training session, and let the story build from there.</p>
          <Link href="/login"
            className="inline-block px-10 py-4 rounded-2xl font-black text-black hd-primary-action"
            style={{ fontSize: 15 }}>
            Start Recording Free
          </Link>
        </div>

        <p className="text-center mt-12 hd-faint" style={{ fontSize: 11 }}>
          © {new Date().getFullYear()} HoopDiary
        </p>
        <SourceLink />
      </div>

      </div>
    </div>
  )
}
