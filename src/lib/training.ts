import { getSupabase, getCachedUid } from '@/lib/supabase'
import { DailyPlan } from '@/types/training'

interface LogEntry {
  date: string
  drillsCompleted: number
  drillsTotal: number
  totalMinutes: number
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
  const sb = getSupabase()
  const [plansRes, logsRes] = await Promise.all([
    sb.from('training_plans').select('date, drills').eq('user_id', uid),
    sb.from('training_logs').select('date, drills_completed, drills_total, total_minutes').eq('user_id', uid),
  ])

  let changed = false

  // Plans: cloud → local only
  for (const plan of plansRes.data ?? []) {
    const key = `hd_plan_${plan.date}`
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

  const localRaw  = localStorage.getItem('hd_training_logs')
  const localLogs: LogEntry[] = localRaw ? JSON.parse(localRaw) : []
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
      .slice(0, 365)
    localStorage.setItem('hd_training_logs', JSON.stringify(merged))
    changed = true
  }

  return changed
}
