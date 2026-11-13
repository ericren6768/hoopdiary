import type { PlannedDrill } from '@/types/training'

const DRAFT_KEY_PREFIX = 'hd_training_session_draft_'
const RECORDS_KEY_PREFIX = 'hd_training_session_records_'
const DRAFT_MAX_AGE_MS = 12 * 60 * 60 * 1000
const MAX_RECORDS = 180

export interface TrainingSessionDraft {
  id: string
  date: string
  startedAt: number
  updatedAt: number
  currentIndex: number
  drills: PlannedDrill[]
  skippedDrillIds: string[]
}

export interface TrainingSessionRecord {
  id: string
  date: string
  startedAt: number
  endedAt: number
  durationMinutes: number
  drillsCompleted: number
  drillsTotal: number
  skippedCount: number
  drillIds: string[]
  skippedDrillIds: string[]
}

function canUseStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

function draftKey(userId: string): string {
  return `${DRAFT_KEY_PREFIX}${userId}`
}

function recordsKey(userId: string): string {
  return `${RECORDS_KEY_PREFIX}${userId}`
}

function cloneDrill(drill: PlannedDrill): PlannedDrill {
  return { ...drill }
}

function createId(date: string, startedAt: number): string {
  return `${date}_${startedAt}`
}

export function createTrainingSessionDraft(
  date: string,
  drills: PlannedDrill[],
  startedAt = Date.now(),
): TrainingSessionDraft {
  return {
    id: createId(date, startedAt),
    date,
    startedAt,
    updatedAt: startedAt,
    currentIndex: 0,
    drills: drills.map(drill => ({ ...cloneDrill(drill), completed: false, completedAt: undefined })),
    skippedDrillIds: [],
  }
}

export function saveTrainingSessionDraft(userId: string, draft: TrainingSessionDraft): void {
  if (!userId || !canUseStorage()) return
  localStorage.setItem(draftKey(userId), JSON.stringify(draft))
}

export function getTrainingSessionDraft(userId: string, now = Date.now()): TrainingSessionDraft | null {
  if (!userId || !canUseStorage()) return null
  try {
    const raw = localStorage.getItem(draftKey(userId))
    if (!raw) return null
    const draft = JSON.parse(raw) as TrainingSessionDraft
    if (!draft.id || !draft.date || !Array.isArray(draft.drills) || !Number.isFinite(draft.updatedAt)) {
      clearTrainingSessionDraft(userId)
      return null
    }
    if (now - draft.updatedAt > DRAFT_MAX_AGE_MS) {
      clearTrainingSessionDraft(userId)
      return null
    }
    return draft
  } catch {
    clearTrainingSessionDraft(userId)
    return null
  }
}

export function clearTrainingSessionDraft(userId: string): void {
  if (!userId || !canUseStorage()) return
  localStorage.removeItem(draftKey(userId))
}

export function markTrainingDrillDone(
  draft: TrainingSessionDraft,
  drillId: string,
  completedAt = Date.now(),
): TrainingSessionDraft {
  const drills = draft.drills.map(drill =>
    drill.drillId === drillId ? { ...drill, completed: true, completedAt } : cloneDrill(drill)
  )
  const index = draft.drills.findIndex(drill => drill.drillId === drillId)
  return {
    ...draft,
    drills,
    currentIndex: Math.max(draft.currentIndex, index >= 0 ? index + 1 : draft.currentIndex),
    updatedAt: completedAt,
  }
}

export function skipTrainingDrill(
  draft: TrainingSessionDraft,
  drillId: string,
  skippedAt = Date.now(),
): TrainingSessionDraft {
  const skippedDrillIds = draft.skippedDrillIds.includes(drillId)
    ? draft.skippedDrillIds
    : [...draft.skippedDrillIds, drillId]
  const index = draft.drills.findIndex(drill => drill.drillId === drillId)
  return {
    ...draft,
    drills: draft.drills.map(cloneDrill),
    skippedDrillIds,
    currentIndex: Math.max(draft.currentIndex, index >= 0 ? index + 1 : draft.currentIndex),
    updatedAt: skippedAt,
  }
}

export function finishTrainingSession(
  draft: TrainingSessionDraft,
  endedAt = Date.now(),
): TrainingSessionRecord {
  const drillsCompleted = draft.drills.filter(drill => drill.completed).length
  const durationMinutes = Math.max(1, Math.round((endedAt - draft.startedAt) / 60000))
  return {
    id: draft.id,
    date: draft.date,
    startedAt: draft.startedAt,
    endedAt,
    durationMinutes,
    drillsCompleted,
    drillsTotal: draft.drills.length,
    skippedCount: draft.skippedDrillIds.length,
    drillIds: draft.drills.map(drill => drill.drillId),
    skippedDrillIds: [...draft.skippedDrillIds],
  }
}

export function listTrainingSessionRecords(userId: string): TrainingSessionRecord[] {
  if (!userId || !canUseStorage()) return []
  try {
    const raw = localStorage.getItem(recordsKey(userId))
    return raw ? JSON.parse(raw) as TrainingSessionRecord[] : []
  } catch {
    return []
  }
}

export function saveTrainingSessionRecord(userId: string, record: TrainingSessionRecord): void {
  if (!userId || !canUseStorage()) return
  const existing = listTrainingSessionRecords(userId).filter(item => item.id !== record.id)
  const next = [record, ...existing]
    .sort((a, b) => b.endedAt - a.endedAt)
    .slice(0, MAX_RECORDS)
  localStorage.setItem(recordsKey(userId), JSON.stringify(next))
}
