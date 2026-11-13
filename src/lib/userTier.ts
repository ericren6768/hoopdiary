import { getSupabase } from '@/lib/supabase'
import {
  USER_TIERS,
  UserTier,
  canAccessAdmin,
  canUseProFeatures,
  isTierExpired,
} from '@/lib/tierRules'

export type { UserTier }

export interface TierInfo {
  tier: UserTier
  expiresAt: string | null
  isPro: boolean
  isAdmin: boolean
  isExpired: boolean
}

const DEFAULT: TierInfo = { tier: USER_TIERS.FREE, expiresAt: null, isPro: true, isAdmin: false, isExpired: false }

export async function fetchTierInfo(uid: string): Promise<TierInfo> {
  try {
    const { data, error } = await getSupabase()
      .from('user_tiers')
      .select('tier, expires_at')
      .eq('user_id', uid)
      .maybeSingle()
    if (error || !data) return DEFAULT

    const tier       = (data.tier ?? USER_TIERS.FREE) as UserTier
    const expiresAt  = data.expires_at as string | null
    const isAdmin    = canAccessAdmin(tier)
    const isExpired  = isTierExpired(tier, expiresAt)
    const isPro      = canUseProFeatures(tier, expiresAt)

    return { tier, expiresAt, isPro, isAdmin, isExpired }
  } catch {
    return DEFAULT
  }
}

export function tierLabel(info: TierInfo): string {
  if (info.isAdmin)                        return 'ADMIN'
  if (info.tier === USER_TIERS.PRO_GRANT && info.isExpired) return 'EXPIRED'
  return 'FULL ACCESS'
}
