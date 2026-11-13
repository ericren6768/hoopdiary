export interface CookieNameOnly {
  name: string
}

export function hasSupabaseAuthCookie(cookies: CookieNameOnly[]): boolean {
  return cookies.some(cookie => {
    const name = cookie.name
    return (
      (name.startsWith('sb-') && name.includes('-auth-token')) ||
      name.startsWith('supabase.auth.')
    )
  })
}

export function shouldUseStrictServerAuth(pathname: string): boolean {
  return pathname === '/admin' || pathname.startsWith('/admin/')
}
