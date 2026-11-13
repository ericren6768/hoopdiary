import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { createShareToken } from '@/lib/apiSecurity'
import { verifyProUser } from '@/lib/serverAuth'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: gameId } = await params

    const user = await verifyProUser(req)
    if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 403 })
    const uid = user.id

    // Check game exists for this user
    const { data: game } = await supabaseAdmin
      .from('games')
      .select('id, date, share_token, share_token_expires_at')
      .eq('id', gameId)
      .eq('user_id', uid)
      .single()
    if (!game) return NextResponse.json({ error: 'Game not found' }, { status: 404 })

    const SIX_HOURS = 6 * 60 * 60 * 1000

    // Reuse existing token if still valid
    if (game.share_token && (game.share_token_expires_at as number) > Date.now()) {
      const url = buildUrl(req, gameId, game.share_token as string)
      return NextResponse.json({ token: game.share_token, expiresAt: game.share_token_expires_at, url })
    }

    const token       = createShareToken()
    const dayAfterGame = ((game.date as number) ?? 0) + 24 * 60 * 60 * 1000
    const expiresAtMs  = Math.max(Date.now() + SIX_HOURS, dayAfterGame)

    await Promise.all([
      supabaseAdmin.from('share_tokens').upsert({
        token,
        game_id:   gameId,
        owner_uid: uid,
        expires_at: new Date(expiresAtMs).toISOString(),
      }, { onConflict: 'token' }),
      supabaseAdmin.from('games').update({
        share_token:            token,
        share_token_expires_at: expiresAtMs,
      }).eq('id', gameId),
    ])

    const url = buildUrl(req, gameId, token)
    return NextResponse.json({ token, expiresAt: expiresAtMs, url })
  } catch (e) {
    console.error('[/api/game/share] error:', e)
    return NextResponse.json({ error: String(e) }, { status: 500 })
  }
}

function buildUrl(req: NextRequest, gameId: string, token: string) {
  const origin = req.headers.get('origin') ?? req.nextUrl.origin
  return `${origin}/game/${gameId}/record?token=${token}`
}
