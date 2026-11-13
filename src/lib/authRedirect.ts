const DEFAULT_AUTH_DESTINATION = '/dashboard'
const AUTH_PATHS = ['/login', '/reset-password']

export function getSafeNextPath(nextPath: string | null | undefined): string {
  if (!nextPath) return DEFAULT_AUTH_DESTINATION
  if (!nextPath.startsWith('/') || nextPath.startsWith('//')) return DEFAULT_AUTH_DESTINATION
  if (AUTH_PATHS.some(path => nextPath === path || nextPath.startsWith(`${path}?`))) {
    return DEFAULT_AUTH_DESTINATION
  }
  return nextPath
}

export function loginPathForNext(nextPath: string | null | undefined): string {
  return `/login?next=${encodeURIComponent(getSafeNextPath(nextPath))}`
}
