import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { getBearerToken } from '@/lib/apiSecurity'

export interface VerifiedUser {
  id: string
  email?: string | null
}

export async function verifyBearerUser(req: Request): Promise<VerifiedUser | null> {
  const token = getBearerToken(req)
  if (!token) return null

  const { data: { user } } = await supabaseAdmin.auth.getUser(token)
  if (!user) return null
  return { id: user.id, email: user.email }
}

export async function verifyProUser(req: Request): Promise<VerifiedUser | null> {
  return verifyBearerUser(req)
}
