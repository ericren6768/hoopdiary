import { randomBytes } from 'crypto'

const SHARE_TOKEN_BYTES = 16

export interface RateBucket {
  count: number
  resetAt: number
}

export function createShareToken(random = randomBytes): string {
  return random(SHARE_TOKEN_BYTES).toString('hex')
}

export function isRateLimited(
  buckets: Map<string, RateBucket>,
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): boolean {
  const bucket = buckets.get(key)
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return false
  }
  if (bucket.count >= limit) return true
  bucket.count += 1
  return false
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function parseLimitedString(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > maxLength) return null
  return trimmed
}

function isBlockedHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase()
  if (normalized === 'localhost' || normalized.endsWith('.localhost')) return true
  if (/^\d+\.\d+\.\d+\.\d+$/.test(normalized)) {
    const [a, b] = normalized.split('.').map(Number)
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    )
  }
  return false
}

export function isAllowedRemoteImageUrl(rawUrl: string, allowedHosts: string[]): boolean {
  try {
    const url = new URL(rawUrl)
    if (url.protocol !== 'https:') return false
    if (isBlockedHostname(url.hostname)) return false
    return allowedHosts.some(host => url.hostname === host || url.hostname.endsWith(`.${host}`))
  } catch {
    return false
  }
}

export function getTrustedImageHostsFromEnv(env: NodeJS.ProcessEnv = process.env): string[] {
  return [env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_BASE_URL]
    .map((value) => {
      if (!value) return ''
      try {
        return new URL(value).hostname
      } catch {
        return ''
      }
    })
    .filter(Boolean)
}

export function getClientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || req.headers.get('x-real-ip')?.trim()
    || 'unknown'
}

export function getBearerToken(req: Request): string {
  const authHeader = req.headers.get('authorization') ?? req.headers.get('Authorization') ?? ''
  return authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
}
