import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { USER_TIERS, isKnownTier } from '@/lib/tierRules'
import { buildUserTierAuditRow } from '@/lib/adminTierAudit'
import { verifyAdminRequest } from '@/lib/adminAuth'

// GET /api/admin/user-tier?list=t9  → all T9 users
// GET /api/admin/user-tier?q=<invite code>  → single user lookup
export async function GET(req: NextRequest) {
  if (!await verifyAdminRequest(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  const list = req.nextUrl.searchParams.get('list')
  if (list === 't9') {
    try {
      const { data: tiers } = await supabaseAdmin
        .from('user_tiers')
        .select('user_id, tier, expires_at')
        .eq('tier', USER_TIERS.PRO_GRANT)

      const users = await Promise.all((tiers ?? []).map(async t => {
        const [{ data: { user } }, { data: profile }] = await Promise.all([
          supabaseAdmin.auth.admin.getUserById(t.user_id),
          supabaseAdmin.from('users').select('invite_code, display_name, avatar').eq('id', t.user_id).single(),
        ])
        return {
          uid:         t.user_id,
          email:       user?.email        ?? '',
          inviteCode:  profile?.invite_code  ?? '',
          tier:        t.tier,
          expiresAt:   t.expires_at       ?? null,
          displayName: profile?.display_name ?? null,
          avatar:      profile?.avatar       ?? null,
        }
      }))

      users.sort((a, b) => {
        if (!a.expiresAt && !b.expiresAt) return 0
        if (!a.expiresAt) return 1
        if (!b.expiresAt) return -1
        return new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime()
      })
      return NextResponse.json(users)
    } catch {
      return NextResponse.json({ error: 'Failed to list T9 users' }, { status: 500 })
    }
  }

  const q = req.nextUrl.searchParams.get('q')?.trim()
  if (!q) return NextResponse.json({ error: 'Missing query' }, { status: 400 })

  try {
    const { data: codeRow } = await supabaseAdmin
      .from('user_invite_codes')
      .select('code, user_id, email')
      .eq('code', q.toUpperCase())
      .single()
    if (!codeRow) return NextResponse.json({ error: 'User not found' }, { status: 404 })

    const [{ data: tier }, { data: profile }] = await Promise.all([
      supabaseAdmin.from('user_tiers').select('tier, expires_at').eq('user_id', codeRow.user_id).single(),
      supabaseAdmin.from('users').select('display_name, avatar').eq('id', codeRow.user_id).single(),
    ])

    return NextResponse.json({
      uid:         codeRow.user_id,
      email:       codeRow.email,
      inviteCode:  codeRow.code,
      tier:        tier?.tier       ?? 1,
      expiresAt:   tier?.expires_at ?? null,
      displayName: profile?.display_name ?? null,
      avatar:      profile?.avatar       ?? null,
    })
  } catch {
    return NextResponse.json({ error: 'Search failed' }, { status: 500 })
  }
}

// POST /api/admin/user-tier  { uid, tier, expiresAt? }
export async function POST(req: NextRequest) {
  const adminUid = await verifyAdminRequest(req)
  if (!adminUid) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  try {
    const { uid, tier, expiresAt } = await req.json()
    if (!uid || tier == null) return NextResponse.json({ error: 'Missing uid or tier' }, { status: 400 })
    if (!isKnownTier(tier)) return NextResponse.json({ error: 'Invalid tier' }, { status: 400 })

    const { data: previous } = await supabaseAdmin
      .from('user_tiers')
      .select('tier, expires_at')
      .eq('user_id', uid)
      .maybeSingle()

    const previousTier = isKnownTier(previous?.tier) ? previous.tier : USER_TIERS.FREE
    const previousExpiresAt = previous?.expires_at ?? null
    const newExpiresAt = expiresAt ?? null

    const { error } = await supabaseAdmin.from('user_tiers').upsert(
      { user_id: uid, tier, expires_at: newExpiresAt, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' }
    )
    if (error) throw error

    const { error: auditError } = await supabaseAdmin.from('admin_user_tier_audit').insert(
      buildUserTierAuditRow({
        adminUid,
        targetUid: uid,
        previousTier,
        previousExpiresAt,
        newTier: tier,
        newExpiresAt,
      })
    )
    if (auditError) throw auditError

    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Update failed' }, { status: 500 })
  }
}
