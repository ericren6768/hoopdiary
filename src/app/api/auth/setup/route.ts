import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function generateInviteCode(): string {
  return 'HD-' + Array.from({ length: 6 }, () =>
    CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]
  ).join('')
}

async function createUnusedInviteCode(): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const code = generateInviteCode()
    const { data } = await supabaseAdmin
      .from('user_invite_codes')
      .select('code')
      .eq('code', code)
      .maybeSingle()
    if (!data) return code
  }
  throw new Error('Unable to allocate invite code')
}

export async function POST(req: NextRequest) {
  try {
    const token = req.headers.get('Authorization')?.replace('Bearer ', '').trim() ?? ''
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { data: { user } } = await supabaseAdmin.auth.getUser(token)
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const email = user.email ?? null

    const { data: existing } = await supabaseAdmin
      .from('users')
      .select('invite_code')
      .eq('id', user.id)
      .maybeSingle()

    const inviteCode = existing?.invite_code ?? await createUnusedInviteCode()
    const now = new Date().toISOString()

    const [{ error: userError }, { error: codeError }, { error: tierError }] = await Promise.all([
      supabaseAdmin
        .from('users')
        .upsert({ id: user.id, email, invite_code: inviteCode }, { onConflict: 'id' }),
      supabaseAdmin
        .from('user_invite_codes')
        .upsert({ code: inviteCode, user_id: user.id, email }, { onConflict: 'code' }),
      supabaseAdmin
        .from('user_tiers')
        .upsert({ user_id: user.id, tier: 1, updated_at: now }, { onConflict: 'user_id', ignoreDuplicates: true }),
    ])

    if (userError) throw userError
    if (codeError) throw codeError
    if (tierError) throw tierError

    return NextResponse.json({ inviteCode })
  } catch (e) {
    console.error('[/api/auth/setup] error:', e)
    return NextResponse.json({ error: 'Failed to initialize user' }, { status: 500 })
  }
}
