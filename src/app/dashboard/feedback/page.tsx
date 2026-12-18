'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { getSessionToken } from '@/lib/supabase'
import { BugIcon, ChatIcon, CheckIcon, CloseIcon, LightbulbIcon, SendIcon } from '@/components/AppIcons'

type FeedbackType = 'Bug' | 'Feature' | 'Feedback'

const TYPE_META: Record<FeedbackType, { icon: React.ReactNode; placeholder: string; label: string }> = {
  Bug:      { icon: <BugIcon />,      placeholder: 'Describe what happened and how to reproduce it...', label: 'What went wrong?' },
  Feature:  { icon: <LightbulbIcon />, placeholder: 'Describe the feature you would like to see...', label: "What would you like?" },
  Feedback: { icon: <ChatIcon />,     placeholder: 'Share your thoughts about HoopDiary...', label: 'Your feedback' },
}

export default function FeedbackPage() {
  const { user }   = useAuth()
  const router     = useRouter()
  const [type, setType]     = useState<FeedbackType>('Bug')
  const [body, setBody]     = useState('')
  const [email, setEmail]   = useState(user?.email ?? '')
  const [sending, setSending] = useState(false)
  const [sent, setSent]     = useState(false)
  const [error, setError]   = useState('')

  async function handleSend() {
    if (!body.trim()) return
    setSending(true)
    setError('')
    try {
      const token = await getSessionToken()
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ type, body: body.trim(), email: email.trim() || null }),
      })
      if (!res.ok) throw new Error('Failed to send feedback')
      setSent(true)
    } catch {
      setError('Could not send feedback. Please try again.')
    } finally {
      setSending(false)
    }
  }

  const meta = TYPE_META[type]

  if (sent) {
    return (
      <div className="max-w-lg mx-auto px-4 pt-6 pb-10 flex flex-col" style={{ minHeight: '100vh', background: '#121212' }}>
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-black text-white">Send Feedback</h1>
          <button onClick={() => router.back()} aria-label="Close feedback" className="hd-tap p-2 rounded-xl" style={{ background: '#1a1a1a', color: 'var(--hd-muted)' }}>
            <CloseIcon />
          </button>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center">
          <div className="w-16 h-16 rounded-full flex items-center justify-center" style={{ background: 'rgba(76,175,80,0.15)' }}>
            <span style={{ color: '#4caf50' }}><CheckIcon size={34} strokeWidth={2.4} /></span>
          </div>
          <p className="text-xl font-black text-white">Feedback Sent!</p>
          <p className="text-sm" style={{ color: 'var(--hd-muted)' }}>Thanks for helping us improve HoopDiary.</p>
          <button onClick={() => router.back()} aria-label="Back" className="mt-4 px-8 py-3 rounded-2xl font-black text-black"
            style={{ background: 'linear-gradient(135deg,#ff9159,#ff7e38)' }}>
            Done
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-lg mx-auto px-4 pt-6 pb-10 space-y-5" style={{ minHeight: '100vh', background: '#121212' }}>

      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-black text-white">Send Feedback</h1>
        <button onClick={() => router.back()} aria-label="Close feedback" className="hd-tap p-2 rounded-xl" style={{ background: '#1a1a1a', color: 'var(--hd-muted)' }}>
          <CloseIcon />
        </button>
      </div>

      {/* Info banner */}
      <div className="flex items-start gap-3 px-4 py-3.5 rounded-2xl" style={{ background: 'rgba(255,145,89,0.08)', border: '1px solid rgba(255,145,89,0.2)' }}>
        <span style={{ color: '#ff9159', flexShrink: 0 }}><ChatIcon size={18} /></span>
        <p className="text-sm leading-relaxed" style={{ color: '#aaa' }}>
          Your feedback helps us make HoopDiary better for everyone.
        </p>
      </div>

      {/* Type selector */}
      <div>
        <p className="text-sm font-semibold mb-3" style={{ color: 'var(--hd-muted)' }}>Type</p>
        <div className="flex gap-2">
          {(['Bug', 'Feature', 'Feedback'] as FeedbackType[]).map(t => {
            const active = type === t
            return (
              <button key={t} onClick={() => setType(t)}
                aria-pressed={active}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl font-semibold text-sm transition-colors"
                style={{
                  background: active ? '#ff9159' : '#1a1a1a',
                  color: active ? '#000' : 'var(--hd-muted)',
                  border: `1px solid ${active ? '#ff9159' : 'rgba(255,255,255,0.12)'}`,
                }}>
                <span style={{ fontSize: 14 }}>{TYPE_META[t].icon}</span>
                {t}
              </button>
            )
          })}
        </div>
      </div>

      {/* Body */}
      <div>
        <p className="text-sm font-semibold mb-3" style={{ color: 'var(--hd-muted)' }}>{meta.label}</p>
        <textarea
          value={body}
          onChange={e => setBody(e.target.value)}
          placeholder={meta.placeholder}
          rows={6}
          className="w-full px-4 py-3.5 rounded-2xl text-sm text-white focus:outline-none resize-none"
          style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.12)', color: '#ccc' }}
        />
      </div>

      {/* Email */}
      <div>
        <p className="text-sm font-semibold mb-3" style={{ color: 'var(--hd-muted)' }}>Email (optional)</p>
        <input
          value={email}
          onChange={e => setEmail(e.target.value)}
          placeholder="So we can follow up with you"
          type="email"
          className="w-full px-4 py-3.5 rounded-2xl text-sm text-white focus:outline-none"
          style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.12)', color: '#ccc' }}
        />
      </div>

      {error && (
        <div className="rounded-2xl px-4 py-3 text-sm font-semibold"
          style={{ background: 'rgba(244,67,54,0.1)', color: '#f44336', border: '1px solid rgba(244,67,54,0.25)' }}>
          {error}
        </div>
      )}

      {/* Submit */}
      <button onClick={handleSend} disabled={!body.trim() || sending}
        className="w-full py-4 rounded-2xl font-black text-white text-lg flex items-center justify-center gap-2 transition-opacity"
        style={{ background: 'linear-gradient(135deg,#ff9159,#ff7e38)', opacity: body.trim() && !sending ? 1 : 0.5 }}>
        <SendIcon size={18} />
        {sending ? 'Sending…' : 'Send Feedback'}
      </button>
    </div>
  )
}
