import type { HoopROI, HoopVisualReference } from '@/types/shotTracker'

export type RoiStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function getStorage(storage?: RoiStorage): RoiStorage | null {
  if (storage) {
    return storage
  }

  if (typeof window === 'undefined') {
    return null
  }

  try {
    return window.localStorage
  } catch {
    return null
  }
}

function getStorageKey(userId: string): string | null {
  if (!userId) {
    return null
  }

  return `hd_shot_tracker_roi_${userId}`
}

function isNumberInRange(value: unknown, min: number, max: number): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
  )
}

function isPositiveNumberAtMostOne(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 1
}

function isValidVisualReference(value: unknown): value is HoopVisualReference {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false
  }

  const reference = value as Record<string, unknown>

  return (
    isNumberInRange(reference.lumaMean, 0, 1) &&
    isNumberInRange(reference.lumaStdDev, 0, 1) &&
    isNumberInRange(reference.edgeDensity, 0, 1) &&
    typeof reference.sampledAt === 'number' &&
    Number.isFinite(reference.sampledAt)
  )
}

function isValidHoopROI(value: unknown): value is HoopROI {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false
  }

  const roi = value as Record<string, unknown>

  if (
    !isNumberInRange(roi.x, 0, 1) ||
    !isNumberInRange(roi.y, 0, 1) ||
    !isPositiveNumberAtMostOne(roi.width) ||
    !isPositiveNumberAtMostOne(roi.height) ||
    typeof roi.savedAt !== 'number' ||
    !Number.isFinite(roi.savedAt)
  ) {
    return false
  }

  if (
    roi.visualReference !== undefined &&
    !isValidVisualReference(roi.visualReference)
  ) {
    return false
  }

  return roi.x + roi.width <= 1 && roi.y + roi.height <= 1
}

export function loadHoopROI(userId: string, storage?: RoiStorage): HoopROI | null {
  const key = getStorageKey(userId)
  const targetStorage = getStorage(storage)

  if (!key || !targetStorage) {
    return null
  }

  try {
    const rawValue = targetStorage.getItem(key)

    if (!rawValue) {
      return null
    }

    const parsedValue: unknown = JSON.parse(rawValue)

    return isValidHoopROI(parsedValue) ? parsedValue : null
  } catch {
    return null
  }
}

export function saveHoopROI(
  userId: string,
  roi: HoopROI,
  storage?: RoiStorage,
): void {
  const key = getStorageKey(userId)
  const targetStorage = getStorage(storage)

  if (!key || !targetStorage || !isValidHoopROI(roi)) {
    return
  }

  try {
    targetStorage.setItem(key, JSON.stringify(roi))
  } catch {
    return
  }
}

export function clearHoopROI(userId: string, storage?: RoiStorage): void {
  const key = getStorageKey(userId)
  const targetStorage = getStorage(storage)

  if (!key || !targetStorage) {
    return
  }

  try {
    targetStorage.removeItem(key)
  } catch {
    return
  }
}
