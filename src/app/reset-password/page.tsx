'use client'

import { useEffect, useState } from 'react'
import type { EmailOtpType } from '@supabase/supabase-js'
import { useRouter } from 'next/navigation'
import { getSupabase } from '@/lib/supabase'
import { getPasswordRecoveryParams } from '@/lib/passwordRecovery'
import PasswordInput from '@/components/PasswordInput'
import { BasketballIcon } from '@/components/AppIcons'

const ACCENT = '#ff9159'

export default function ResetPasswordPage() {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [checkingLink, setCheckingLink] = useState(true)
  const [recoveryReady, setRecoveryReady] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function initRecoverySession() {
      setError('')
      try {
        const sb = getSupabase()
        const { code, tokenHash, type, accessToken, refreshToken } = getPasswordRecoveryParams(window.location.href)

        if (tokenHash && type === 'recovery') {
          const { error: err } = await sb.auth.verifyOtp({
            token_hash: tokenHash,
            type: type as EmailOtpType,
          })
          if (err) throw err
        } else if (code) {
          const { error: err } = await sb.auth.exchangeCodeForSession(code)
          if (err) throw err
        } else if (accessToken && refreshToken) {
          const { error: err } = await sb.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          })
          if (err) throw err
        } else {
          const { data: { session } } = await sb.auth.getSession()
          if (!session) throw new Error('Auth session missing')
        }

        if (!cancelled) {
          setRecoveryReady(true)
          window.history.replaceState(null, '', '/reset-password')
        }
      } catch (err) {
        if (!cancelled) setError(friendlyError((err as Error).message))
      } finally {
        if (!cancelled) setCheckingLink(false)
      }
    }

    initRecoverySession()
    return () => { cancelled = true }
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    if (!recoveryReady) {
      setError('This reset link is invalid or expired. Please request a new reset email.')
      return
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }

    setSaving(true)
    try {
      const { error: err } = await getSupabase().auth.updateUser({ password })
      if (err) throw err
      setSaved(true)
      setTimeout(() => router.replace('/dashboard'), 900)
    } catch (err) {
      setError(friendlyError((err as Error).message))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 flex justify-center" style={{ background: '#0d0d0d' }}>
      <div className="w-full max-w-sm flex flex-col px-5 pt-16 pb-12">
        <div className="mb-10">
          <div className="flex items-center gap-2 mb-1">
            <span style={{ color: ACCENT }}><BasketballIcon size={28} strokeWidth={2} /></span>
            <span className="font-black text-white" style={{ fontSize: 26 }}>HoopDiary</span>
          </div>
          <p className="font-black tracking-widest" style={{ fontSize: 12, color: ACCENT }}>
            RESET YOUR PASSWORD
          </p>
        </div>

        <div className="mt-auto">
          {saved ? (
            <div className="px-4 py-5 rounded-2xl text-center space-y-2"
              style={{ background: 'rgba(74,222,128,0.1)', border: '1px solid rgba(74,222,128,0.25)' }}>
              <p style={{ fontSize: 22 }}>✓</p>
              <p className="font-black text-white" style={{ fontSize: 14 }}>Password updated</p>
              <p style={{ fontSize: 12, color: '#888', lineHeight: 1.5 }}>
                Taking you back to HoopDiary.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <h1 className="text-2xl font-black text-white mb-2">Set New Password</h1>
                <p style={{ fontSize: 13, color: 'var(--hd-subtle)', lineHeight: 1.5 }}>
                  Enter a new password for your HoopDiary account.
                </p>
              </div>

              <PasswordInput
                value={password}
                onChange={setPassword}
                required
                minLength={6}
                placeholder="New password"
                autoComplete="new-password"
              />

              <PasswordInput
                value={confirm}
                onChange={setConfirm}
                required
                minLength={6}
                placeholder="Confirm password"
                autoComplete="new-password"
              />

              {error && (
                <div className="px-4 py-3 rounded-xl"
                  style={{ background: 'rgba(248,113,113,0.15)', border: '1px solid rgba(248,113,113,0.3)' }}>
                  <p style={{ fontSize: 13, color: '#f87171' }}>{error}</p>
                </div>
              )}

              <button type="submit" disabled={saving || checkingLink || !recoveryReady}
                className="w-full py-4 rounded-2xl font-black text-black transition-opacity"
                style={{ background: ACCENT, fontSize: 15, opacity: saving || checkingLink || !recoveryReady ? 0.6 : 1 }}>
                {checkingLink ? 'Checking link...' : saving ? 'Saving...' : 'Save Password'}
              </button>

              <button type="button" onClick={() => router.replace('/login')}
                className="w-full py-3 font-black"
                style={{ fontSize: 12, color: 'rgba(255,255,255,0.35)' }}>
                Back to Log In
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}

function friendlyError(msg: string): string {
  if (msg.includes('code verifier') || msg.includes('PKCE')) {
    return 'This reset email uses an old link format. Please request a new reset email and open the latest link.'
  }
  if (msg.includes('Auth session missing') || msg.includes('session'))
    return 'This reset link is invalid or expired. Please request a new reset email.'
  if (msg.includes('Password should be at least'))
    return 'Password must be at least 6 characters.'
  return msg || 'Something went wrong. Please request a new reset email.'
}
