import { NextRequest, NextResponse } from 'next/server'
import { Resend } from 'resend'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { escapeHtml, getBearerToken, getClientIp, isRateLimited, parseLimitedString } from '@/lib/apiSecurity'

const rateBuckets = new Map<string, { count: number; resetAt: number }>()
const FEEDBACK_TYPES = new Set(['Bug', 'Feature', 'Feedback'])

export async function POST(req: NextRequest) {
  const ip = getClientIp(req)
  if (isRateLimited(rateBuckets, ip, 5, 60 * 60 * 1000)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }

  const { type, body, email } = await req.json()
  const feedbackType = FEEDBACK_TYPES.has(type) ? type : 'Feedback'
  const feedbackBody = parseLimitedString(body, 4000)
  const fromEmail = typeof email === 'string' && email.trim().length <= 320 ? email.trim() : ''

  if (!feedbackBody) {
    return NextResponse.json({ error: 'Missing body' }, { status: 400 })
  }

  const token = getBearerToken(req)
  const { data: { user } } = token
    ? await supabaseAdmin.auth.getUser(token)
    : { data: { user: null } }

  const from = fromEmail || 'anonymous'
  const subject = `[${feedbackType}] from ${from}`
  const meta = [`Type: ${feedbackType}`, `From: ${from}`, user ? `UID: ${user.id}` : ''].filter(Boolean).join('\n')
  const text = `${meta}\n\n---\n\n${feedbackBody}`
  const html = `
    <p><strong>Type:</strong> ${escapeHtml(feedbackType)}</p>
    <p><strong>From:</strong> ${escapeHtml(from)}</p>
    ${user ? `<p><strong>UID:</strong> ${user.id}</p>` : ''}
    <hr/>
    <p style="white-space:pre-wrap">${escapeHtml(feedbackBody)}</p>
  `

  const { error: feedbackError } = await supabaseAdmin.from('feedback').insert({
    type: feedbackType,
    body: feedbackBody,
    email: fromEmail || null,
    user_id: user?.id ?? null,
  })

  if (feedbackError) {
    console.error('Supabase feedback error:', feedbackError)
    return NextResponse.json({ error: 'Failed to save feedback' }, { status: 500 })
  }

  const emailConfigured = Boolean(process.env.RESEND_API_KEY && process.env.FEEDBACK_EMAIL_FROM && process.env.FEEDBACK_EMAIL_TO)
  if (emailConfigured) {
    const resend = new Resend(process.env.RESEND_API_KEY)
    const { error } = await resend.emails.send({
      from: process.env.FEEDBACK_EMAIL_FROM!,
      to: process.env.FEEDBACK_EMAIL_TO!,
      replyTo: fromEmail || undefined,
      subject,
      html,
      text,
    })

    if (error) {
      console.warn('Resend feedback notification error:', error)
      return NextResponse.json({ ok: true, emailSent: false })
    }
  }

  return NextResponse.json({ ok: true, emailSent: emailConfigured })
}
