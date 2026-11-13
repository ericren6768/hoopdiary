import { createServerClient } from '@supabase/ssr'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { hasSupabaseAuthCookie, shouldUseStrictServerAuth } from '@/lib/authProxy'
import { loginPathForNext } from '@/lib/authRedirect'

const PUBLIC_PATHS = [
  '/login', '/game', '/api/game', '/api/og',
  '/reset-password', '/api/season-card', '/pricing', '/sitemap.xml', '/robots.txt',
]

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (pathname === '/' || PUBLIC_PATHS.some(p => pathname.startsWith(p))) {
    return NextResponse.next()
  }

  const response = NextResponse.next({ request })

  if (!shouldUseStrictServerAuth(pathname)) {
    return hasSupabaseAuthCookie(request.cookies.getAll())
      ? response
      : NextResponse.redirect(new URL(loginPathForNext(pathname), request.url))
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll:  ()                => request.cookies.getAll(),
        setAll: (cookiesToSet)    => {
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.redirect(new URL(loginPathForNext(pathname), request.url))
  }

  return response
}

export const config = {
  matcher: ['/dashboard/:path*', '/admin/:path*'],
}
