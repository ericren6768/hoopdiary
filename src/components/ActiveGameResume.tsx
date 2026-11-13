'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { getActiveGame } from '@/lib/activeGame'

const RESUME_PATHS = new Set(['/', '/dashboard'])

export default function ActiveGameResume() {
  const { user, loading } = useAuth()
  const pathname = usePathname()
  const router = useRouter()

  useEffect(() => {
    if (loading || !user || !pathname || !RESUME_PATHS.has(pathname)) return
    const activeGame = getActiveGame(user.uid)
    if (!activeGame || activeGame.path === pathname) return
    router.replace(activeGame.path)
  }, [loading, user, pathname, router])

  return null
}
