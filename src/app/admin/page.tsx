import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import AdminPanel from '@/components/AdminPanel'
import { loginPathForNext } from '@/lib/authRedirect'
import { canAccessAdmin } from '@/lib/tierRules'

export default async function AdminPage() {
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: () => {},
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(loginPathForNext('/admin'))

  const { data: tier } = await supabase
    .from('user_tiers')
    .select('tier')
    .eq('user_id', user.id)
    .single()

  if (!canAccessAdmin(tier?.tier)) return <AdminAccessDenied />

  return <AdminPanel />
}

function AdminAccessDenied() {
  return (
    <div className="min-h-screen flex items-center justify-center px-5" style={{ background: '#0d0d0d' }}>
      <div className="w-full max-w-sm rounded-2xl p-5 text-center"
        style={{ background: '#141414', border: '1px solid rgba(255,255,255,0.08)' }}>
        <p className="font-black text-white" style={{ fontSize: 20 }}>No admin access</p>
        <p className="mt-2" style={{ color: '#888', fontSize: 13, lineHeight: 1.5 }}>
          This area is only available to T21 admin accounts.
        </p>
        <Link href="/dashboard"
          className="mt-5 inline-flex px-4 py-3 rounded-xl font-black"
          style={{ background: '#ff9159', color: '#000', fontSize: 13 }}>
          Back to Dashboard
        </Link>
      </div>
    </div>
  )
}
