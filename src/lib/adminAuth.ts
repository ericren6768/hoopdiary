import { NextRequest } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { canAccessAdmin } from '@/lib/tierRules'

export async function verifyAdminRequest(req: NextRequest): Promise<string | null> {
  try {
    const token = req.headers.get('Authorization')?.replace('Bearer ', '').trim() ?? ''
    if (!token) return null

    const { data: { user } } = await supabaseAdmin.auth.getUser(token)
    if (!user) return null

    const { data } = await supabaseAdmin
      .from('user_tiers')
      .select('tier')
      .eq('user_id', user.id)
      .single()

    return canAccessAdmin(data?.tier) ? user.id : null
  } catch {
    return null
  }
}
