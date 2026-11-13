import type { UserTier } from '@/lib/tierRules'

interface BuildUserTierAuditRowInput {
  adminUid: string
  targetUid: string
  previousTier: UserTier
  previousExpiresAt: string | null
  newTier: UserTier
  newExpiresAt: string | null
}

export interface UserTierAuditRow {
  admin_user_id: string
  target_user_id: string
  previous_tier: UserTier
  previous_expires_at: string | null
  new_tier: UserTier
  new_expires_at: string | null
}

export function buildUserTierAuditRow(input: BuildUserTierAuditRowInput): UserTierAuditRow {
  return {
    admin_user_id: input.adminUid,
    target_user_id: input.targetUid,
    previous_tier: input.previousTier,
    previous_expires_at: input.previousExpiresAt,
    new_tier: input.newTier,
    new_expires_at: input.newExpiresAt,
  }
}
