import { getSupabase, getCachedUid } from '@/lib/supabase'
import { DailyPlan } from '@/types/training'
import { toDateKey } from '@/lib/dateKey'

export interface LogEntry {
  date: string
  drillsCompleted: number
  drillsTotal: number
  totalMinutes: number
}

// Training data is stored per account, since a device can be shared.
const planKey = (uid: string, date: string) => `hd_plan_${uid}_${date}`
const logsKey = (uid: string) => `hd_training_logs_${uid}`
const LEGACY_LOGS_KEY = 'hd_training_logs'
const LEGACY_PLAN_KEY = /^hd_plan_(\d{4}-\d{2}-\d{2})$/

// Older versions did not record whose data this was. Adopt it only when no other
// account has used this device; otherwise leave it where it is.
export function adoptLegacyTrainingData(uid: string): void {
  if (!uid) return
  const keys = Object.keys(localStorage)
  const otherAccount = keys.some(k => k.startsWith('hd_games_') && !k.startsWith('hd_games_pending_') && k !== `hd_games_${uid}`)
  if (otherAccount) return
  for (const key of keys) {
    const date = LEGACY_PLAN_KEY.exec(key)?.[1]
    const target = date ? planKey(uid, date) : key === LEGACY_LOGS_KEY ? logsKey(uid) : null
    if (!target) continue
    if (localStorage.getItem(target) === null) localStorage.setItem(target, localStorage.getItem(key)!)
    localStorage.removeItem(key)
  }
}

export function loadPlan(date: string, uid = getCachedUid()): DailyPlan {
  if (typeof window === 'undefined') return { date, drills: [] }
  try { return JSON.parse(localStorage.getItem(planKey(uid, date)) ?? 'null') ?? { date, drills: [] } }
  catch { return { date, drills: [] } }
}

export function savePlan(plan: DailyPlan, uid = getCachedUid()): void {
  localStorage.setItem(planKey(uid, plan.date), JSON.stringify(plan))
}

export function loadLogs(uid = getCachedUid()): LogEntry[] {
  try { return JSON.parse(localStorage.getItem(logsKey(uid)) ?? '[]') } catch { return [] }
}

export function saveLogs(logs: LogEntry[], uid = getCachedUid()): void {
  localStorage.setItem(logsKey(uid), JSON.stringify(logs.slice(0, 365)))
}

// Consecutive training days. Today does not break the streak until it is over.
export function calcCurrentStreak(dates: ReadonlySet<string>, today = new Date()): number {
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12)
  if (!dates.has(toDateKey(day))) day.setDate(day.getDate() - 1)
  let streak = 0
  while (dates.has(toDateKey(day))) {
    streak += 1
    day.setDate(day.getDate() - 1)
  }
  return streak
}

export async function syncPlan(uid: string, plan: DailyPlan): Promise<void> {
  const { error } = await getSupabase()
    .from('training_plans')
    .upsert({ user_id: uid, date: plan.date, drills: plan.drills }, { onConflict: 'user_id,date' })
  if (error) throw error
}

export async function syncLog(uid: string, entry: LogEntry): Promise<void> {
  const { error } = await getSupabase()
    .from('training_logs')
    .upsert({
      user_id:          uid,
      date:             entry.date,
      drills_completed: entry.drillsCompleted,
      drills_total:     entry.drillsTotal,
      total_minutes:    entry.totalMinutes,
    }, { onConflict: 'user_id,date' })
  if (error) throw error
}

export async function hydrateFromCloud(uid: string): Promise<boolean> {
  adoptLegacyTrainingData(uid)
  const sb = getSupabase()
  const [plansRes, logsRes] = await Promise.all([
    sb.from('training_plans').select('date, drills').eq('user_id', uid),
    sb.from('training_logs').select('date, drills_completed, drills_total, total_minutes').eq('user_id', uid),
  ])

  let changed = false

  // Plans: cloud → local only
  for (const plan of plansRes.data ?? []) {
    const key = planKey(uid, plan.date)
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, JSON.stringify({ date: plan.date, drills: plan.drills }))
      changed = true
    }
  }

  // Logs: bidirectional merge
  const cloudLogs: LogEntry[] = ((logsRes.data ?? []) as any[]).map(l => ({
    date:            l.date as string,
    drillsCompleted: l.drills_completed as number,
    drillsTotal:     l.drills_total     as number,
    totalMinutes:    l.total_minutes    as number,
  }))
  const cloudDates = new Set(cloudLogs.map(l => l.date))

  const localLogs = loadLogs(uid)
  const localDates = new Set(localLogs.map(l => l.date))

  // Push local-only logs to Supabase
  const uploads = localLogs.filter(l => !cloudDates.has(l.date))
  if (uploads.length > 0) {
    await Promise.all(uploads.map(e => syncLog(uid, e)))
  }

  // Pull cloud-only logs to localStorage
  const newEntries = cloudLogs.filter(l => !localDates.has(l.date))
  if (newEntries.length > 0) {
    const merged = [...localLogs, ...newEntries]
      .sort((a, b) => b.date.localeCompare(a.date))
    saveLogs(merged, uid)
    changed = true
  }

  return changed
}
