export interface HoopVisualReference {
  lumaMean: number
  lumaStdDev: number
  edgeDensity: number
  sampledAt: number
}

export interface HoopROI {
  x: number
  y: number
  width: number
  height: number
  savedAt: number
  visualReference?: HoopVisualReference
}

export type ShotTrackerSource = 'vision'

export interface ShotTrackerSessionSummary {
  id: string
  userId: string
  startedAt: string
  endedAt: string
  durationSeconds: number
  attempts: number
  makes: number
  shotPct: number
  source: ShotTrackerSource
  createdAt?: string
}

export type ShotTrackerActionType = 'attempt' | 'make'
export type ShotTrackerActionSource = 'auto' | 'manual'

export interface ShotTrackerAction {
  id: string
  type: ShotTrackerActionType
  source: ShotTrackerActionSource
  timestamp: number
  deltaAttempts: number
  deltaMakes: number
}

export interface ShotTrackerState {
  attempts: number
  makes: number
  actions: ShotTrackerAction[]
}
