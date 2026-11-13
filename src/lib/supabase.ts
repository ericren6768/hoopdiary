import { createBrowserClient } from '@supabase/ssr'

let _client: ReturnType<typeof createBrowserClient> | null = null

const SUPABASE_FETCH_TIMEOUT_MS = 10000

function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit) {
  const timeoutSignal =
    typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
      ? AbortSignal.timeout(SUPABASE_FETCH_TIMEOUT_MS)
      : undefined

  return fetch(input, {
    ...init,
    signal: init?.signal ?? timeoutSignal,
  })
}

export function getSupabase() {
  if (!_client) {
    _client = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        global: {
          fetch: fetchWithTimeout,
        },
        auth: {
          lockAcquireTimeout: 5000,
        },
      },
    )
  }
  return _client
}

// Module-level UID cache — updated by onAuthStateChange in AuthContext
// Allows sync uid() calls in localStorage helpers (games.ts, training.ts, etc.)
let _uid = ''
export function getCachedUid() { return _uid }
export function setCachedUid(uid: string) { _uid = uid }

export async function getSessionToken(): Promise<string> {
  const { data: { session } } = await getSupabase().auth.getSession()
  return session?.access_token ?? ''
}
