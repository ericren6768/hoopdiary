'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const NAV = [
  { href: '/dashboard',          label: 'Home',     icon: HomeIcon     },
  { href: '/dashboard/games',    label: 'Games',    icon: GamesIcon    },
  { href: '/dashboard/training', label: 'Training', icon: TrainingIcon },
  { href: '/dashboard/more',     label: 'More',     icon: MoreIcon     },
]

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname() ?? ''
  const isGameScreen = /^\/dashboard\/game\/[^/]+(\/summary)?$/.test(path)

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--hd-court)' }}>
      <div className={`no-scrollbar flex-1 overflow-auto ${isGameScreen ? '' : 'pb-20'}`}>{children}</div>

      {!isGameScreen && (
        <nav className="fixed bottom-0 inset-x-0 flex justify-center border-t" style={{ background: 'rgba(26,26,26,0.96)', borderColor: 'var(--hd-line-strong)', backdropFilter: 'blur(12px)' }} aria-label="Primary">
          <div className="w-full max-w-lg flex">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active =
              href === '/dashboard'
                ? path === href
                : path === href || path.startsWith(href + '/')
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className="flex-1 flex flex-col items-center justify-center py-3 gap-0.5 text-sm font-semibold transition-colors"
                style={{ color: active ? 'var(--hd-accent)' : 'var(--hd-subtle)' }}
              >
                <Icon active={active} />
                {label}
              </Link>
            )
          })}
          </div>
        </nav>
      )}
    </div>
  )
}

function HomeIcon({ active }: { active: boolean }) {
  // Basketball icon
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8} strokeLinecap="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M4.93 4.93c1.9 1.9 3.07 4.5 3.07 7.07s-1.17 5.17-3.07 7.07" />
      <path d="M19.07 4.93c-1.9 1.9-3.07 4.5-3.07 7.07s1.17 5.17 3.07 7.07" />
      <line x1="2" y1="12" x2="22" y2="12" />
    </svg>
  )
}

function TrainingIcon({ active }: { active: boolean }) {
  // Barbell/dumbbell icon
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round">
      <line x1="6.5" y1="6.5" x2="17.5" y2="17.5" />
      <line x1="8" y1="5" x2="5" y2="8" />
      <line x1="19" y1="16" x2="16" y2="19" />
      <path d="M4 8l4-4 3 3-4 4z" fill={active ? 'currentColor' : 'none'} />
      <path d="M16 13l4-4 3 3-4 4z" fill={active ? 'currentColor' : 'none'} />
    </svg>
  )
}

function GamesIcon({ active }: { active: boolean }) {
  // Trophy icon
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill={active ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={active ? 0 : 1.8} strokeLinecap="round" strokeLinejoin="round">
      {active ? (
        <path d="M8 21h8M12 17v4M7 4H4a1 1 0 0 0-1 1v3a4 4 0 0 0 4 4h1M17 4h3a1 1 0 0 1 1 1v3a4 4 0 0 1-4 4h-1M7 4h10v8a5 5 0 0 1-10 0V4z" stroke="currentColor" strokeWidth="2" fill="none" />
      ) : (
        <path d="M8 21h8M12 17v4M7 4H4a1 1 0 0 0-1 1v3a4 4 0 0 0 4 4h1M17 4h3a1 1 0 0 1 1 1v3a4 4 0 0 1-4 4h-1M7 4h10v8a5 5 0 0 1-10 0V4z" />
      )}
    </svg>
  )
}

function MoreIcon({ active }: { active: boolean }) {
  // 3 horizontal dots in a circle
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.8} strokeLinecap="round">
      <circle cx="12" cy="12" r="10" />
      <circle cx="8" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="16" cy="12" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}
