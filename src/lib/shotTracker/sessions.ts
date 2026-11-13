import { getCachedUid, getSupabase } from '@/lib/supabase'
import type { ShotTrackerSessionSummary } from '@/types/shotTracker'

interface ShotTrackerSessionRow {
  id: string
  user_id: string
  started_at: string
  ended_at: string
  duration_seconds: number
  attempts: number
  makes: number
  shot_pct: number
  source: 'vision'
  created_at: string
}

export interface CreateShotTrackerSessionInput {
  startedAt: Date
  endedAt: Date
  attempts: number
  makes: number
}

export type UpdateShotTrackerSessionInput = Partial<CreateShotTrackerSessionInput>

export async function createShotTrackerSession(
  input: CreateShotTrackerSessionInput,
  userId = getCachedUid(),
): Promise<ShotTrackerSessionSummary> {
  if (!userId) {
    throw new Error('Missing user')
  }

  const startedMs = input.startedAt.getTime()
  const endedMs = input.endedAt.getTime()

  if (!Number.isFinite(startedMs) || !Number.isFinite(endedMs)) {
    throw new Error('Invalid session dates')
  }
  if (endedMs < startedMs) {
    throw new Error('Invalid session dates')
  }

  const attempts = clampNonNegativeInteger(input.attempts)
  const makes = Math.min(clampNonNegativeInteger(input.makes), attempts)
  const durationSeconds = Math.max(
    0,
    Math.round((endedMs - startedMs) / 1000),
  )
  const shotPct = attempts > 0 ? makes / attempts : 0

  const { data, error } = await getSupabase()
    .from('shot_tracker_sessions')
    .insert({
      user_id: userId,
      started_at: input.startedAt.toISOString(),
      ended_at: input.endedAt.toISOString(),
      duration_seconds: durationSeconds,
      attempts,
      makes,
      shot_pct: shotPct,
      source: 'vision',
    })
    .select('*')
    .single()

  if (error) {
    throw error
  }

  return mapShotTrackerSessionRow(data as ShotTrackerSessionRow)
}

export async function listShotTrackerSessions(
  userId = getCachedUid(),
  limit = 10,
): Promise<ShotTrackerSessionSummary[]> {
  if (!userId) {
    return []
  }

  const rowLimit = Math.min(100, Math.max(0, clampNonNegativeInteger(limit)))

  const { data, error } = await getSupabase()
    .from('shot_tracker_sessions')
    .select('*')
    .eq('user_id', userId)
    .order('started_at', { ascending: false })
    .limit(rowLimit)

  if (error) {
    throw error
  }

  return ((data ?? []) as ShotTrackerSessionRow[]).map(mapShotTrackerSessionRow)
}

export async function updateShotTrackerSession(
  sessionId: string,
  input: UpdateShotTrackerSessionInput,
  userId = getCachedUid(),
): Promise<ShotTrackerSessionSummary> {
  if (!userId) {
    throw new Error('Missing user')
  }

  if (!sessionId) {
    throw new Error('Missing session')
  }

  const current = await getShotTrackerSessionRow(sessionId, userId)
  const updateData = buildUpdateData(input, current)

  const { data, error } = await getSupabase()
    .from('shot_tracker_sessions')
    .update(updateData)
    .eq('id', sessionId)
    .eq('user_id', userId)
    .select('*')
    .single()

  if (error) {
    throw error
  }

  return mapShotTrackerSessionRow(data as ShotTrackerSessionRow)
}

export async function deleteShotTrackerSession(
  sessionId: string,
  userId = getCachedUid(),
): Promise<void> {
  if (!userId) {
    throw new Error('Missing user')
  }

  if (!sessionId) {
    throw new Error('Missing session')
  }

  const { error } = await getSupabase()
    .from('shot_tracker_sessions')
    .delete()
    .eq('id', sessionId)
    .eq('user_id', userId)

  if (error) {
    throw error
  }
}

async function getShotTrackerSessionRow(
  sessionId: string,
  userId: string,
): Promise<ShotTrackerSessionRow> {
  const { data, error } = await getSupabase()
    .from('shot_tracker_sessions')
    .select('*')
    .eq('id', sessionId)
    .eq('user_id', userId)
    .single()

  if (error) {
    throw error
  }

  return data as ShotTrackerSessionRow
}

function clampNonNegativeInteger(value: number): number {
  if (!Number.isFinite(value)) {
    return 0
  }

  return Math.max(0, Math.floor(value))
}

function buildUpdateData(
  input: UpdateShotTrackerSessionInput,
  current: ShotTrackerSessionRow,
) {
  const startedAt = input.startedAt ?? new Date(current.started_at)
  const endedAt = input.endedAt ?? new Date(current.ended_at)
  const attempts =
    input.attempts != null
      ? clampNonNegativeInteger(input.attempts)
      : current.attempts
  const makes =
    input.makes != null
      ? clampNonNegativeInteger(input.makes)
      : current.makes
  const canonicalMakes = Math.min(makes, attempts)

  return {
    started_at: dateToIso(startedAt),
    ended_at: dateToIso(endedAt),
    duration_seconds: durationBetween(startedAt, endedAt),
    attempts,
    makes: canonicalMakes,
    shot_pct: attempts > 0 ? canonicalMakes / attempts : 0,
  }
}

function dateToIso(date: Date): string {
  if (!Number.isFinite(date.getTime())) {
    throw new Error('Invalid session dates')
  }

  return date.toISOString()
}

function durationBetween(startedAt: Date, endedAt: Date): number {
  const startedMs = startedAt.getTime()
  const endedMs = endedAt.getTime()

  if (!Number.isFinite(startedMs) || !Number.isFinite(endedMs)) {
    throw new Error('Invalid session dates')
  }
  if (endedMs < startedMs) {
    throw new Error('Invalid session dates')
  }

  return Math.round((endedMs - startedMs) / 1000)
}

function mapShotTrackerSessionRow(
  row: ShotTrackerSessionRow,
): ShotTrackerSessionSummary {
  return {
    id: row.id,
    userId: row.user_id,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    durationSeconds: row.duration_seconds,
    attempts: row.attempts,
    makes: row.makes,
    shotPct: row.shot_pct,
    source: row.source,
    createdAt: row.created_at,
  }
}
