'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { getSupabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { getSafeNextPath } from '@/lib/authRedirect'
import PasswordInput from '@/components/PasswordInput'
import { BasketballIcon, MailIcon } from '@/components/AppIcons'

const APP_ORIGIN = process.env.NEXT_PUBLIC_BASE_URL ?? 'https://hoopdiary.com'

export default function LoginPanel() {
  const router = useRouter()
  const { user, loading } = useAuth()
  const [nextPath, setNextPath] = useState(() => getSafeNextPath(null))
  const [mode, setMode]           = useState<'login' | 'signup'>('login')
  const [email, setEmail]         = useState('')
  const [password, setPassword]   = useState('')
  const [error, setError]         = useState('')
  const [resetSent, setResetSent] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    setNextPath(getSafeNextPath(new URLSearchParams(window.location.search).get('next')))
  }, [])

  useEffect(() => {
    if (!loading && user) router.replace(nextPath)
  }, [user, loading, router, nextPath])

  async function handleReset() {
    if (!email.trim()) { setError('Enter your email above first.'); return }
    setError('')
    setSubmitting(true)
    try {
      const { error: err } = await getSupabase().auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${APP_ORIGIN}/reset-password`,
      })
      if (err) throw err
      setResetSent(true)
    } catch (err) {
      setError((err as Error).message ?? 'Something went wrong.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleGoogle() {
    setError('')
    setSubmitting(true)
    try {
      const { error: err } = await getSupabase().auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}${nextPath}` },
      })
      if (err) throw err
    } catch (err) {
      setError((err as Error).message ?? 'Something went wrong.')
      setSubmitting(false)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const sb = getSupabase()
      const { data, error: err } =
        mode === 'login'
          ? await sb.auth.signInWithPassword({ email, password })
          : await sb.auth.signUp({ email, password })
      if (err) throw err
      if (mode === 'signup' && !data.session) {
        setResetSent(true)
        return
      }
      router.replace(nextPath)
    } catch (err) {
      setError(friendlyError((err as Error).message))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 flex justify-center" style={{ background: '#0d0d0d' }}>
      <div className="relative w-full max-w-sm flex flex-col overflow-hidden">

        {/* Background image */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/login-hero.jpg"
          alt=""
          style={{
            position: 'absolute', inset: 0,
            width: '100%', height: '100%',
            objectFit: 'cover',
            objectPosition: 'center 20%',
          }}
        />

        <div style={{
          position: 'absolute', inset: 0,
          background: 'linear-gradient(to bottom, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.05) 25%, rgba(13,13,13,0.7) 62%, rgba(13,13,13,0.95) 80%, #0d0d0d 100%)',
        }} />

        {/* Brand */}
        <div className="relative z-10 px-6 pt-16 pb-0">
          <div className="flex items-center gap-2 mb-1">
            <span style={{ color: '#ff9159' }}><BasketballIcon size={28} strokeWidth={2} /></span>
            <span className="font-black text-white" style={{ fontSize: 26, letterSpacing: -0.5 }}>HoopDiary</span>
          </div>
          <p className="hd-eyebrow" style={{ fontSize: 12 }}>
            TRACK YOUR BASKETBALL GROWTH
          </p>
        </div>

        {/* Form */}
        <div className="relative z-10 mt-auto px-5 pb-12 pt-6">

          <div className="flex rounded-2xl p-1 mb-5"
            style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.08)', backdropFilter: 'blur(4px)' }}>
            {(['login', 'signup'] as const).map(m => (
              <button key={m}
                onClick={() => { setMode(m); setError(''); setResetSent(false) }}
                aria-pressed={mode === m}
                className="flex-1 py-2.5 rounded-xl font-bold text-sm transition-all"
                style={{
                  background: mode === m ? 'var(--hd-accent)' : 'transparent',
                  color:      mode === m ? '#000'    : 'var(--hd-muted)',
                }}>
                {m === 'login' ? 'Log In' : 'Sign Up'}
              </button>
            ))}
          </div>

          {resetSent ? (
            <div className="px-4 py-5 rounded-2xl text-center space-y-2"
              style={{ background: 'rgba(74,222,128,0.1)', border: '1px solid rgba(74,222,128,0.25)' }}>
              <div className="flex justify-center" style={{ color: '#4ade80' }}><MailIcon size={28} strokeWidth={2} /></div>
              <p className="font-black text-white" style={{ fontSize: 14 }}>Reset email sent</p>
              <p style={{ fontSize: 12, color: '#888', lineHeight: 1.5 }}>
                Check <span style={{ color: '#4ade80' }}>{email}</span> and follow the link to reset your password.
              </p>
              <button onClick={() => setResetSent(false)}
                className="font-bold mt-1" style={{ fontSize: 12, color: 'var(--hd-muted)' }}>
                Back to Log In
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              <input
                type="email" value={email} onChange={e => setEmail(e.target.value)}
                required placeholder="Email" autoComplete="email"
                className="w-full px-4 py-4 rounded-2xl font-semibold text-white focus:outline-none text-sm placeholder-white/30"
                style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.1)', backdropFilter: 'blur(4px)' }}
              />
              <div>
                <PasswordInput
                  value={password}
                  onChange={setPassword}
                  required placeholder="Password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  minLength={6}
                />
                {mode === 'login' && (
                  <button type="button" onClick={handleReset} disabled={submitting}
                    className="w-full text-right mt-2 font-bold"
                    style={{ fontSize: 12, color: 'var(--hd-muted)' }}>
                    Forgot password?
                  </button>
                )}
              </div>

              {error && (
                <div className="px-4 py-3 rounded-xl"
                  style={{ background: 'rgba(248,113,113,0.15)', border: '1px solid rgba(248,113,113,0.3)' }}>
                  <p style={{ fontSize: 13, color: '#f87171' }}>{error}</p>
                </div>
              )}

              <button type="submit" disabled={submitting}
                className="w-full py-4 rounded-2xl font-black text-black transition-opacity hd-primary-action"
                style={{ fontSize: 15 }}>
                {submitting ? 'Please wait…' : mode === 'login' ? 'Log In' : 'Create Account'}
              </button>
            </form>
          )}

          <div className="flex items-center gap-3 my-4">
            <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.08)' }} />
            <span className="font-bold tracking-widest" style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>OR</span>
            <div className="flex-1 h-px" style={{ background: 'rgba(255,255,255,0.08)' }} />
          </div>

          <button onClick={handleGoogle} disabled={submitting}
            className="w-full flex items-center justify-center gap-3 py-3.5 rounded-2xl font-black text-sm transition-opacity"
            style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', opacity: submitting ? 0.6 : 1 }}>
            <GoogleIcon />
            Continue with Google
          </button>

          <p className="text-center mt-5 font-black tracking-widest"
            style={{ fontSize: 12, color: 'var(--hd-subtle)' }}>
            BY CONTINUING YOU AGREE TO OUR TERMS &amp; PRIVACY POLICY
          </p>
        </div>
      </div>
    </div>
  )
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.47 2.18 1.18 4.93l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
    </svg>
  )
}

function friendlyError(msg: string): string {
  if (msg.includes('Invalid login credentials') || msg.includes('invalid_credentials'))
    return 'Invalid email or password.'
  if (msg.includes('already registered') || msg.includes('already been registered'))
    return 'An account with this email already exists.'
  if (msg.includes('Password should be at least'))
    return 'Password must be at least 6 characters.'
  if (msg.includes('valid email'))
    return 'Please enter a valid email address.'
  if (msg.includes('rate limit') || msg.includes('too many'))
    return 'Too many attempts. Please try again later.'
  return msg || 'Something went wrong. Please try again.'
}
