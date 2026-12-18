'use client'

import { useState, useEffect, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import { markForceLoggedOut, useAuth } from '@/contexts/AuthContext'
import { getSupabase } from '@/lib/supabase'
import BottomSheet from '@/components/BottomSheet'
import SourceLink from '@/components/SourceLink'
import { isIosSafari, isStandalone, getAndroidPrompt } from '@/components/ServiceWorkerRegister'

interface Profile { displayName: string; avatar: string | null; position: string }

async function loadProfile(uid: string): Promise<Profile> {
  try {
    const { data } = await getSupabase()
      .from('users').select('display_name, avatar, position').eq('id', uid).single()
    if (data) return { displayName: data.display_name ?? '', avatar: data.avatar ?? null, position: data.position ?? '' }
  } catch { /* offline */ }
  return {
    displayName: localStorage.getItem(`hd_name_${uid}`) ?? '',
    avatar:      localStorage.getItem(`hd_avatar_${uid}`) ?? null,
    position:    localStorage.getItem(`hd_pos_${uid}`) ?? '',
  }
}

const noSubscription = () => () => {}

export default function MorePage() {
  const { user } = useAuth()
  const router   = useRouter()
  const [profile,    setProfile]    = useState<Profile>({ displayName: '', avatar: null, position: '' })
  // Whether the app is already installed is only known in the browser, not in the prerendered HTML.
  const showInstall = useSyncExternalStore(noSubscription, () => !isStandalone(), () => false)
  const [showIosModal, setShowIosModal] = useState(false)

  useEffect(() => {
    if (!user) return
    loadProfile(user.uid).then(setProfile)
  }, [user])

  async function handleInstall() {
    if (isIosSafari()) {
      setShowIosModal(true)
      return
    }
    const prompt = getAndroidPrompt()
    if (prompt) await prompt.prompt()
  }

  async function handleLogout() {
    if (!window.confirm('Sign out of HoopDiary?')) return
    markForceLoggedOut()
    await Promise.race([
      getSupabase().auth.signOut({ scope: 'local' }).catch(() => {}),
      new Promise(resolve => setTimeout(resolve, 1200)),
    ])
    window.location.replace('/')
  }

  const displayName = profile.displayName || user?.displayName || 'Player'
  const position    = profile.position
  const avatar      = profile.avatar || user?.photoURL || null
  const initial     = displayName[0]?.toUpperCase() ?? 'P'

  return (
    <div className="max-w-lg mx-auto px-4 pt-6 pb-10 space-y-5" style={{ background: '#121212', minHeight: '100vh' }}>

      {/* ── "More" header ── */}
      <h1 className="text-3xl font-black text-white">More</h1>
      <SourceLink />

      {/* ── Profile card ── */}
      <button
        onClick={() => router.push('/dashboard/profile')}
        className="w-full flex items-center gap-4 px-4 py-4 rounded-2xl transition-opacity hover:opacity-80"
        style={{ background: '#1a1a1a', border: '1px solid #222' }}
      >
        {/* Avatar */}
        <div className="w-16 h-16 rounded-full flex-shrink-0 overflow-hidden"
          style={{ border: '2px solid rgba(255,145,89,0.4)' }}>
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatar} alt="avatar" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center font-black text-2xl"
              style={{ background: 'linear-gradient(135deg,#ff9159,#ff7e38)', color: '#000' }}>
              {initial}
            </div>
          )}
        </div>
        {/* Info */}
        <div className="flex-1 text-left">
          <p className="text-xl font-black text-white tracking-wide">{displayName.toUpperCase()}</p>
          <p className="text-sm mt-0.5" style={{ color: 'var(--hd-muted)' }}>
            {position || 'Set your position'}
          </p>
        </div>
        <span className="text-lg flex-shrink-0" style={{ color: 'var(--hd-muted)' }}>›</span>
      </button>

      {/* ── TOOLS ── */}
      <Section label="TOOLS">
        {showInstall && (
          <Row icon={<InstallIcon />} iconBg="rgba(96,165,250,0.2)" iconColor="#60a5fa"
            title="Install App" sub="Add HoopDiary to your home screen"
            onClick={handleInstall} />
        )}
      </Section>

      {/* ── SUPPORT ── */}
      <Section label="SUPPORT">
        <Row icon={<BookIcon />} iconBg="rgba(76,175,80,0.25)" iconColor="#4caf50"
          title="How to Use" sub="Track shots, stats, and share games"
          onClick={() => router.push('/dashboard/how-to-use')} />
        <Row icon={<BasketballIcon />} iconBg="rgba(96,165,250,0.25)" iconColor="#60a5fa"
          title="Basketball Stats Guide" sub="What every stat abbreviation means"
          onClick={() => router.push('/dashboard/stats-guide')} divider />
        <Row icon={<ChatIcon />} iconBg="rgba(156,39,176,0.25)" iconColor="#ce93d8"
          title="Send Feedback" sub="Bug reports, feature requests, praise"
          onClick={() => router.push('/dashboard/feedback')} divider />
      </Section>

      {/* ── ACCOUNT ── */}
      <Section label="ACCOUNT">
        <Row icon={<SignOutIcon />} iconBg="rgba(244,67,54,0.2)" iconColor="#f44336"
          title="Sign Out" titleColor="#ff7351"
          onClick={handleLogout} />
      </Section>

      {/* ── Version ── */}
      <p className="text-center text-xs pb-4" style={{ color: 'var(--hd-muted)' }}>
        v{process.env.NEXT_PUBLIC_APP_VERSION} Web
      </p>

      {/* ── iOS install instructions modal ── */}
      {showIosModal && (
        <BottomSheet
          ariaLabel="Install HoopDiary"
          onClose={() => setShowIosModal(false)}
          overlayStyle={{ background: 'rgba(0,0,0,0.7)' }}
          contentClassName="p-6 pb-10 space-y-4"
          contentStyle={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.12)' }}
        >
          <p className="font-black text-white text-lg text-center">Install HoopDiary</p>
          <div className="space-y-3 py-2" style={{ fontSize: 14, color: '#aaa' }}>
            <div className="flex items-center gap-3">
              <span className="font-black text-lg" style={{ color: '#ff9159' }}>1</span>
              <span>Tap the <span className="px-2 py-0.5 rounded font-bold" style={{ background: '#2a2a2a', color: '#e0e0e0' }}>Share ↑</span> button at the bottom of Safari</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-black text-lg" style={{ color: '#ff9159' }}>2</span>
              <span>Select <span className="px-2 py-0.5 rounded font-bold" style={{ background: '#2a2a2a', color: '#e0e0e0' }}>Add to Home Screen</span></span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-black text-lg" style={{ color: '#ff9159' }}>3</span>
              <span>Tap <span className="px-2 py-0.5 rounded font-bold" style={{ background: '#2a2a2a', color: '#e0e0e0' }}>Add</span> in the top right corner</span>
            </div>
          </div>
          <button onClick={() => setShowIosModal(false)}
            aria-label="Close install instructions"
            className="w-full py-4 rounded-2xl font-black text-black"
            style={{ background: '#ff9159' }}>
            Got it
          </button>
        </BottomSheet>
      )}

    </div>
  )
}


// ─── Section wrapper ──────────────────────────────────────────────────────────
function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-black uppercase tracking-widest mb-2" style={{ color: 'var(--hd-muted)' }}>{label}</p>
      <div className="rounded-2xl overflow-hidden" style={{ background: '#1a1a1a', border: '1px solid #222' }}>
        {children}
      </div>
    </div>
  )
}

// ─── Row ─────────────────────────────────────────────────────────────────────
function Row({ icon, iconBg, title, sub, onClick, divider, titleColor }: {
  icon: React.ReactNode
  iconBg: string
  iconColor: string
  title: string
  sub?: string
  onClick?: () => void
  divider?: boolean
  titleColor?: string
}) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-4 px-4 py-3.5 text-left transition-colors hover:opacity-80"
      style={{ borderTop: divider ? '1px solid #222' : 'none' }}
    >
      {/* Icon badge */}
      <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: iconBg }}>
        {icon}
      </div>
      {/* Text */}
      <div className="flex-1 min-w-0">
        <p className="text-base font-semibold" style={{ color: titleColor ?? '#e0e0e0' }}>{title}</p>
        {sub && <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--hd-muted)' }}>{sub}</p>}
      </div>
      {/* Arrow */}
      <span className="text-lg flex-shrink-0" style={{ color: 'var(--hd-muted)' }}>›</span>
    </button>
  )
}

// ─── Icons ────────────────────────────────────────────────────────────────────
function BookIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#4caf50" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
    </svg>
  )
}
function BasketballIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#60a5fa" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M4.93 4.93c1.9 1.9 3.07 4.5 3.07 7.07s-1.17 5.17-3.07 7.07" />
      <path d="M19.07 4.93c-1.9 1.9-3.07 4.5-3.07 7.07s1.17 5.17 3.07 7.07" />
      <line x1="2" y1="12" x2="22" y2="12" />
    </svg>
  )
}
function ChatIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ce93d8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  )
}
function InstallIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#60a5fa" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2v13M8 11l4 4 4-4" />
      <path d="M3 17v2a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2" />
    </svg>
  )
}
function SignOutIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#f44336" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  )
}
