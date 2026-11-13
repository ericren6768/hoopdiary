export const USER_TIERS = {
  FREE: 1,
  PRO_PAID: 2,
  PRO_GRANT: 9,
  ADMIN: 21,
} as const

export type UserTier = typeof USER_TIERS[keyof typeof USER_TIERS]

export function isKnownTier(tier: unknown): tier is UserTier {
  return Object.values(USER_TIERS).includes(tier as UserTier)
}

export function isAdminTier(tier: number | null | undefined): boolean {
  return tier === USER_TIERS.ADMIN
}

export function isPaidProTier(tier: number | null | undefined): boolean {
  return tier === USER_TIERS.PRO_PAID
}

export function isGiftedProTier(tier: number | null | undefined): boolean {
  return tier === USER_TIERS.PRO_GRANT
}

export function isTierExpired(tier: number | null | undefined, expiresAt: string | null | undefined): boolean {
  return isGiftedProTier(tier) && !!expiresAt && new Date(expiresAt) <= new Date()
}

export function isActiveGiftedProTier(tier: number | null | undefined, expiresAt: string | null | undefined): boolean {
  return isGiftedProTier(tier) && !isTierExpired(tier, expiresAt)
}

export function canUseProFeatures(tier: number | null | undefined, expiresAt?: string | null): boolean {
  void tier
  void expiresAt
  return true
}

export function canAccessAdmin(tier: number | null | undefined): boolean {
  return isAdminTier(tier)
}

export function canManageBilling(tier: number | null | undefined): boolean {
  return isPaidProTier(tier)
}
