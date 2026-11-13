import { getSupabase } from '@/lib/supabase'

export type InjurySeverity = 'Light' | 'Moderate' | 'Severe'

export interface Injury {
  id: string
  bodyPart: string
  severity: InjurySeverity
  restDays: number
  date: string
  notes: string
  resolved: boolean
  resolvedDate?: string
}

type InjuryRow = {
  id: string
  user_id: string
  body_part: string
  severity: string | null
  rest_days: number | null
  note: string | null
  date: string | null
  resolved: boolean | null
  resolved_date: string | null
}

const LEGACY_CACHE_KEY = 'hd_injuries'

function cacheKey(userId: string) {
  return `hd_injuries_${userId}`
}

function isSeverity(value: unknown): value is InjurySeverity {
  return value === 'Light' || value === 'Moderate' || value === 'Severe'
}

function normalizeInjury(value: unknown): Injury | null {
  if (!value || typeof value !== 'object') return null
  const injury = value as Record<string, unknown>
  const id = typeof injury.id === 'string' ? injury.id : ''
  const bodyPart = typeof injury.bodyPart === 'string' ? injury.bodyPart : ''
  if (!id || !bodyPart) return null

  return {
    id,
    bodyPart,
    severity: isSeverity(injury.severity) ? injury.severity : 'Light',
    restDays: typeof injury.restDays === 'number' ? injury.restDays : 0,
    date: typeof injury.date === 'string' ? injury.date : '',
    notes: typeof injury.notes === 'string' ? injury.notes : '',
    resolved: Boolean(injury.resolved),
    resolvedDate: typeof injury.resolvedDate === 'string' ? injury.resolvedDate : undefined,
  }
}

function rowToInjury(row: InjuryRow): Injury {
  return {
    id: row.id,
    bodyPart: row.body_part,
    severity: isSeverity(row.severity) ? row.severity : 'Light',
    restDays: row.rest_days ?? 0,
    date: row.date ?? '',
    notes: row.note ?? '',
    resolved: row.resolved ?? false,
    resolvedDate: row.resolved_date ?? undefined,
  }
}

function injuryToRow(userId: string, injury: Injury) {
  return {
    id: injury.id,
    user_id: userId,
    body_part: injury.bodyPart,
    severity: injury.severity,
    rest_days: injury.restDays,
    note: injury.notes || null,
    date: injury.date || null,
    resolved: injury.resolved,
    resolved_date: injury.resolvedDate ?? null,
  }
}

export function loadCachedInjuries(userId?: string): Injury[] {
  if (typeof window === 'undefined') return []
  const keys = userId ? [cacheKey(userId), LEGACY_CACHE_KEY] : [LEGACY_CACHE_KEY]
  for (const key of keys) {
    try {
      const raw = localStorage.getItem(key)
      if (!raw) continue
      const parsed = JSON.parse(raw)
      if (!Array.isArray(parsed)) continue
      return parsed.map(normalizeInjury).filter((injury): injury is Injury => injury != null)
    } catch {
      continue
    }
  }
  return []
}

export function cacheInjuries(userId: string, injuries: Injury[]) {
  if (typeof window === 'undefined') return
  localStorage.setItem(cacheKey(userId), JSON.stringify(injuries))
}

export async function getInjuries(userId: string): Promise<Injury[]> {
  const { data, error } = await getSupabase()
    .from('injuries')
    .select('*')
    .eq('user_id', userId)
    .order('resolved', { ascending: true })
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw error
  const injuries = ((data ?? []) as InjuryRow[]).map(rowToInjury)
  cacheInjuries(userId, injuries)
  return injuries
}

export async function upsertInjury(userId: string, injury: Injury): Promise<void> {
  const { error } = await getSupabase()
    .from('injuries')
    .upsert(injuryToRow(userId, injury), { onConflict: 'id' })
  if (error) throw error
}

export async function deleteInjury(userId: string, injuryId: string): Promise<void> {
  const { error } = await getSupabase()
    .from('injuries')
    .delete()
    .eq('user_id', userId)
    .eq('id', injuryId)
  if (error) throw error
}

export async function migrateLegacyInjuries(userId: string): Promise<Injury[]> {
  if (typeof window === 'undefined') return []
  const legacy = loadCachedInjuries()
  if (legacy.length === 0) return []

  const rows = legacy.map(injury => injuryToRow(userId, injury))
  const { error } = await getSupabase()
    .from('injuries')
    .upsert(rows, { onConflict: 'id' })
  if (error) throw error

  cacheInjuries(userId, legacy)
  localStorage.removeItem(LEGACY_CACHE_KEY)
  return legacy
}

export async function syncCachedInjuries(userId: string): Promise<void> {
  const cached = loadCachedInjuries(userId)
  if (cached.length === 0) return

  const rows = cached.map(injury => injuryToRow(userId, injury))
  const { error } = await getSupabase()
    .from('injuries')
    .upsert(rows, { onConflict: 'id' })
  if (error) throw error
}
