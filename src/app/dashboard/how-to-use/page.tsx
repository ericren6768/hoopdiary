'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { FEATURE_FLAGS } from '@/lib/featureFlags'

interface GuideItem {
  icon: React.ReactNode
  title: string
  content: string[]
}

const GUIDE_ITEMS: GuideItem[] = [
  {
    icon: <BallIcon />,
    title: 'How to Track Shots',
    content: [
      'Tap "NEW GAME" on the Home screen. Enter the opponent, check the date and season, then tap Start Game.',
      'You can enter a past date to log games you already played — great for catching up on old records.',
      'During the game, tap the shot chart to place a shot — tap where on the court you took it.',
      'Choose 2PT, 3PT, or FT, then mark it as a Make or Miss.',
      'The court automatically calculates your points and field goal %.',
      'Use the quarter selector (Q1–Q4/OT) to organize shots by period.',
    ],
  },
  {
    icon: <BarIcon />,
    title: 'How to Track Stats',
    content: [
      'Tap the action buttons (AST, TO, STL, BLK, ORB, DRB) during a live game to log each event.',
      'All stats are saved automatically after every tap.',
      'After the game, visit the Game Summary to see your full stat line including FG%, 3PT%, and FT%.',
      'Add a game rating (Energy, Feel, Focus) to track your mental performance over time.',
    ],
  },
  {
    icon: <DumbbellIcon />,
    title: 'How to Use Training',
    content: [
      'Go to the Training tab and tap "ADD DRILL" to add drills to today\'s plan.',
      'Browse the library by category: Shooting, Dribbling, Defense, Conditioning, Footwork.',
      'Check off drills as you complete them. Completing all drills logs the session and builds your streak.',
      'The History tab shows your sessions, total minutes, and a 12-week activity heatmap.',
    ],
  },

  ...(FEATURE_FLAGS.trainingCrew ? [{
    icon: <PeopleIcon />,
    title: 'Training Buddies',
    content: [
      'Share your invite code from Training -> Buddies tab with a friend.',
      'Once connected, you can see each other\'s streaks, session counts, and recent activity.',
      'Cheer on your buddy from their profile.',
      'Build a small training circle and keep each other accountable.',
    ],
  }] : []),
  {
    icon: <FilmIcon />,
    title: 'Game Film & Notes',
    content: [
      'After a game, open the Game Summary and tap the Notes section to add text notes.',
      'Paste a YouTube or video URL in the Video field to attach film to your game.',
      'Use Opponent Notes to log tendencies, plays, or scouting info for next time.',
      'All notes are saved to the cloud and available across devices.',
    ],
  },
  {
    icon: <LightbulbIcon />,
    title: 'Tips',
    content: [
      'Log games right after they end — memory fades fast.',
      'Even rough scores are better than no data. Track what you can.',
      'Use the shot chart heatmap in Game History to spot your hot zones.',
      'A consistent training streak matters more than volume — 20 min daily beats 2 hours once a week.',
      'Review your Opponent Notes before rematches to gain a scouting edge.',
    ],
  },
]

export default function HowToUsePage() {
  const router = useRouter()
  const [open, setOpen] = useState<number | null>(null)

  function toggle(i: number) {
    setOpen(prev => prev === i ? null : i)
  }

  return (
    <div className="max-w-lg mx-auto px-4 pt-6 pb-12 space-y-3" style={{ minHeight: '100vh', background: '#121212' }}>

      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <h1 className="text-2xl font-black text-white">How to Use HoopDiary</h1>
        <button onClick={() => router.back()} aria-label="Close" className="hd-tap p-2 rounded-xl" style={{ background: '#1a1a1a', color: '#888' }}>
          <CloseIcon />
        </button>
      </div>

      {/* Accordion items */}
      {GUIDE_ITEMS.map((item, i) => {
        const isOpen = open === i
        return (
          <div key={item.title} className="rounded-2xl overflow-hidden" style={{ background: '#1a1a1a', border: '1px solid #222' }}>
            {/* Header row */}
            <button
              onClick={() => toggle(i)}
              className="w-full flex items-center gap-4 px-4 py-4 text-left"
            >
              <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(255,145,89,0.18)' }}>
                {item.icon}
              </div>
              <span className="flex-1 text-base font-bold text-white">{item.title}</span>
              <svg
                width="18" height="18" viewBox="0 0 24 24" fill="none"
                stroke="#555" strokeWidth="2" strokeLinecap="round"
                style={{ transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s', flexShrink: 0 }}
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>

            {/* Expanded content */}
            {isOpen && (
              <div className="px-4 pb-5 space-y-2" style={{ borderTop: '1px solid #222' }}>
                <div className="pt-3 space-y-2">
                  {item.content.map((line, j) => (
                    <div key={j} className="flex items-start gap-2.5">
                      <div className="w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0" style={{ background: '#ff9159' }} />
                      <p className="text-sm leading-relaxed" style={{ color: '#999' }}>{line}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

// ─── Icons ────────────────────────────────────────────────────────────────────
function CloseIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
}
function BallIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ff9159" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><path d="M4.93 4.93c1.9 1.9 3.07 4.5 3.07 7.07s-1.17 5.17-3.07 7.07"/><path d="M19.07 4.93c-1.9 1.9-3.07 4.5-3.07 7.07s1.17 5.17 3.07 7.07"/><line x1="2" y1="12" x2="22" y2="12"/></svg>
}
function BarIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ff9159" strokeWidth="1.8" strokeLinecap="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/><line x1="2" y1="20" x2="22" y2="20"/></svg>
}
function DumbbellIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ff9159" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><line x1="6.5" y1="6.5" x2="17.5" y2="17.5"/><line x1="8" y1="5" x2="5" y2="8"/><line x1="19" y1="16" x2="16" y2="19"/><path d="M4 8l4-4 3 3-4 4z"/><path d="M13 17l4-4 3 3-4 4z"/></svg>
}

function PeopleIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ff9159" strokeWidth="1.8" strokeLinecap="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
}
function FilmIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ff9159" strokeWidth="1.8" strokeLinecap="round"><rect x="2" y="2" width="20" height="20" rx="2"/><line x1="7" y1="2" x2="7" y2="22"/><line x1="17" y1="2" x2="17" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="2" y1="7" x2="7" y2="7"/><line x1="2" y1="17" x2="7" y2="17"/><line x1="17" y1="17" x2="22" y2="17"/><line x1="17" y1="7" x2="22" y2="7"/></svg>
}
function LightbulbIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ff9159" strokeWidth="1.8" strokeLinecap="round"><line x1="9" y1="18" x2="15" y2="18"/><line x1="10" y1="22" x2="14" y2="22"/><path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14"/></svg>
}
