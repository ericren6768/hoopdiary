import { getSessionToken, getSupabase } from '@/lib/supabase'

export interface BuddyProfile {
  uid: string
  displayName: string
  avatar?: string
  streak: number
  lastTrainedDate?: string
  sessionsThisWeek: number
}

export interface BuddyRequest {
  id: string
  requestorUid: string
  displayName: string
  avatar?: string
  sentAt: number
}

export interface BuddyDebug {
  profileExists: boolean
  profileFields: string[]
  usersDocFields: string[]
  rawBuddyField: string
  rawBuddyCount: number
  resolvedIds: string[]
}

export async function getOrCreateInviteCode(uid: string): Promise<string> {
  const sb = getSupabase()
  const { data } = await sb.from('users').select('invite_code, email').eq('id', uid).single()
  if (data?.invite_code) return data.invite_code as string

  const token = await getSessionToken()
  if (!token) throw new Error('Missing session token')

  const res = await fetch('/api/auth/setup', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email: data?.email ?? '' }),
  })
  if (!res.ok) throw new Error('Failed to initialize invite code')

  const body = await res.json() as { inviteCode?: string }
  if (!body.inviteCode) throw new Error('Missing invite code')
  return body.inviteCode
}

export async function getMyBuddyIds(uid: string): Promise<string[]> {
  try {
    const sb = getSupabase()
    const { data } = await sb
      .from('friendships')
      .select('initiated_by, received_by')
      .or(`initiated_by.eq.${uid},received_by.eq.${uid}`)
      .eq('status', 'accepted')
    return ((data ?? []) as any[]).map(f =>
      f.initiated_by === uid ? f.received_by as string : f.initiated_by as string
    )
  } catch { return [] }
}

export async function getMyBuddyIdsWithDebug(uid: string): Promise<{ ids: string[]; debug: BuddyDebug }> {
  const sb = getSupabase()
  const { data: profile } = await sb.from('users').select('*').eq('id', uid).single()

  let ids: string[] = []
  let rawField = 'none'
  let rawCount = 0

  try {
    const { data } = await sb
      .from('friendships')
      .select('initiated_by, received_by, status')
      .or(`initiated_by.eq.${uid},received_by.eq.${uid}`)

    const all: any[] = data ?? []
    const accepted = all.filter(f => f.status === 'accepted')
    rawCount = all.length
    rawField = `friendships: ${all.length} total, ${accepted.length} accepted`
    ids = accepted.map(f => f.initiated_by === uid ? f.received_by as string : f.initiated_by as string)
  } catch (e) {
    rawField = `error: ${e instanceof Error ? e.message : String(e)}`
  }

  return {
    ids,
    debug: {
      profileExists:  !!profile,
      profileFields:  profile ? Object.keys(profile) : [],
      usersDocFields: [],
      rawBuddyField:  rawField,
      rawBuddyCount:  rawCount,
      resolvedIds:    ids,
    },
  }
}

export async function findUserByInviteCode(
  code: string,
): Promise<{ uid: string; displayName: string; avatar?: string } | null> {
  const { data } = await getSupabase()
    .from('users')
    .select('id, display_name, avatar')
    .eq('invite_code', code.toUpperCase().trim())
    .single()
  if (!data) return null
  return { uid: data.id as string, displayName: (data.display_name as string) ?? 'Player', avatar: data.avatar as string | undefined }
}

export async function sendBuddyRequest(
  fromUid: string,
  fromName: string,
  _fromAvatar: string | undefined,
  toUid: string,
): Promise<void> {
  const docId = `${fromUid}_${toUid}`
  await getSupabase().from('friendships').upsert({
    id:           docId,
    initiated_by: fromUid,
    received_by:  toUid,
    status:       'pending',
    requested_at: Date.now(),
  }, { onConflict: 'id' })
}

export async function loadBuddyRequests(uid: string): Promise<BuddyRequest[]> {
  try {
    const sb = getSupabase()
    const { data } = await sb
      .from('friendships')
      .select('id, initiated_by, requested_at')
      .eq('received_by', uid)
      .eq('status', 'pending')

    const requests = await Promise.all(((data ?? []) as any[]).map(async f => {
      const requestorUid = f.initiated_by as string
      const { data: p } = await sb.from('users').select('display_name, avatar').eq('id', requestorUid).single()
      return {
        id:           f.id as string,
        requestorUid,
        displayName:  (p?.display_name as string) ?? 'Player',
        avatar:       p?.avatar as string | undefined,
        sentAt:       (f.requested_at as number) ?? 0,
      } as BuddyRequest
    }))
    return requests
  } catch { return [] }
}

export async function acceptBuddyRequest(_myUid: string, friendshipDocId: string): Promise<void> {
  await getSupabase().from('friendships').update({
    status: 'accepted', connected_at: Date.now(),
  }).eq('id', friendshipDocId)
}

export async function rejectBuddyRequest(_myUid: string, friendshipDocId: string): Promise<void> {
  await getSupabase().from('friendships').delete().eq('id', friendshipDocId)
}

export async function removeBuddy(myUid: string, theirUid: string): Promise<void> {
  const sb = getSupabase()
  await Promise.allSettled([
    sb.from('friendships').delete().eq('id', `${myUid}_${theirUid}`),
    sb.from('friendships').delete().eq('id', `${theirUid}_${myUid}`),
  ])
}

export async function loadBuddyProfiles(buddyIds: string[]): Promise<BuddyProfile[]> {
  if (buddyIds.length === 0) return []
  const { data } = await getSupabase()
    .from('users')
    .select('id, display_name, avatar, streak, last_trained_date, sessions_this_week')
    .in('id', buddyIds)
  return ((data ?? []) as any[]).map(d => ({
    uid:              d.id              as string,
    displayName:      (d.display_name  as string) ?? 'Player',
    avatar:           d.avatar         as string | undefined,
    streak:           (d.streak        as number) ?? 0,
    lastTrainedDate:  d.last_trained_date as string | undefined,
    sessionsThisWeek: (d.sessions_this_week as number) ?? 0,
  }))
}

export async function syncTrainingStats(
  uid: string,
  streak: number,
  lastTrainedDate: string,
  sessionsThisWeek: number,
): Promise<void> {
  await getSupabase().from('users').update({
    streak, last_trained_date: lastTrainedDate, sessions_this_week: sessionsThisWeek,
  }).eq('id', uid)
}

export const CHEER_TYPES = [
  { type: 'grind',   label: 'Grind'     },
  { type: 'fire',    label: 'On Fire'   },
  { type: 'support', label: 'Support'   },
  { type: 'ball',    label: "Let's Ball" },
] as const

export type CheerType = typeof CHEER_TYPES[number]['type']

export interface CheerFrom {
  fromUid: string
  displayName: string
  avatar?: string
  createdAt: number
  type: CheerType
}

export async function sendBump(fromUid: string, toUid: string, type: CheerType, _fromName?: string): Promise<void> {
  const date      = new Date().toISOString().slice(0, 10)
  const expiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString()
  await getSupabase().from('cheers').upsert({
    id:         `${toUid}_${date}_${fromUid}_${type}`,
    to_uid:     toUid,
    from_uid:   fromUid,
    date,
    type,
    created_at: Date.now(),
    expires_at: expiresAt,
  }, { onConflict: 'id' })

}

export async function getSentCheersToday(fromUid: string, buddyUids: string[]): Promise<Set<string>> {
  if (buddyUids.length === 0) return new Set()
  const date = new Date().toISOString().slice(0, 10)
  try {
    const { data } = await getSupabase()
      .from('cheers')
      .select('to_uid, type')
      .eq('from_uid', fromUid)
      .eq('date', date)
      .in('to_uid', buddyUids)
    return new Set(((data ?? []) as any[]).map(c => `${c.to_uid}_${c.type}`))
  } catch { return new Set() }
}

export async function getReceivedCheers(uid: string): Promise<CheerFrom[]> {
  const date = new Date().toISOString().slice(0, 10)
  try {
    const sb = getSupabase()
    const { data } = await sb
      .from('cheers')
      .select('from_uid, created_at, type')
      .eq('to_uid', uid)
      .eq('date', date)

    const cheers = await Promise.all(((data ?? []) as any[]).map(async c => {
      const fromUid = c.from_uid as string
      const { data: p } = await sb.from('users').select('display_name, avatar').eq('id', fromUid).single()
      return {
        fromUid,
        displayName: (p?.display_name as string) ?? 'Player',
        avatar:      p?.avatar as string | undefined,
        createdAt:   (c.created_at  as number) ?? 0,
        type:        (c.type        as CheerType) ?? 'grind',
      }
    }))
    return cheers.sort((a, b) => b.createdAt - a.createdAt)
  } catch { return [] }
}
