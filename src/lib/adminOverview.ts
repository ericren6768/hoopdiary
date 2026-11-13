export type AdminOverviewMetricKey =
  | 'users'
  | 'games'
  | 'trainingLogs'
  | 'shotTrackerSessions'
  | 'feedback'

export interface AdminOverviewMetric {
  key: AdminOverviewMetricKey
  label: string
  table: string
  dateColumn: string
  dateType: 'timestamp' | 'date'
}

export interface AdminOverviewCount {
  total: number
  recent: number
}

export type AdminOverviewCounts = Record<AdminOverviewMetricKey, AdminOverviewCount>

export interface AdminOverviewCard extends AdminOverviewCount {
  key: AdminOverviewMetricKey
  label: string
}

export const ADMIN_OVERVIEW_METRICS: AdminOverviewMetric[] = [
  {
    key: 'users',
    label: 'Registered Users',
    table: 'users',
    dateColumn: 'created_at',
    dateType: 'timestamp',
  },
  {
    key: 'games',
    label: 'Game Records',
    table: 'games',
    dateColumn: 'created_at',
    dateType: 'timestamp',
  },
  {
    key: 'trainingLogs',
    label: 'Training Logs',
    table: 'training_logs',
    dateColumn: 'date',
    dateType: 'date',
  },
  {
    key: 'shotTrackerSessions',
    label: 'Shot Tracker Sessions',
    table: 'shot_tracker_sessions',
    dateColumn: 'started_at',
    dateType: 'timestamp',
  },
  {
    key: 'feedback',
    label: 'Feedback Messages',
    table: 'feedback',
    dateColumn: 'created_at',
    dateType: 'timestamp',
  },
]

export function getAdminOverviewSince(
  now: Date,
  days: number,
  dateType: AdminOverviewMetric['dateType']
): string {
  const since = new Date(now)
  since.setUTCDate(since.getUTCDate() - days)

  if (dateType === 'date') {
    return since.toISOString().slice(0, 10)
  }

  return since.toISOString()
}

export function buildAdminOverviewCards(counts: AdminOverviewCounts): AdminOverviewCard[] {
  return ADMIN_OVERVIEW_METRICS.map(metric => ({
    key: metric.key,
    label: metric.label,
    total: counts[metric.key].total,
    recent: counts[metric.key].recent,
  }))
}
