import { getSessionToken } from '@/lib/supabase'

export async function setupNewUser(uid: string, email: string): Promise<void> {
  const token = await getSessionToken()
  if (!token) return

  const res = await fetch('/api/auth/setup', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ uid, email }),
  })

  if (!res.ok) throw new Error('Failed to initialize user')
}
