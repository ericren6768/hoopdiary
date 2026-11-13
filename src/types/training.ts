export type DrillCategory = 'Shooting' | 'Dribbling' | 'Defense' | 'Conditioning' | 'Footwork'
export type DrillDifficulty = 'Beginner' | 'Intermediate' | 'Advanced'

export interface Drill {
  id: string
  name: string
  category: DrillCategory
  difficulty: DrillDifficulty
  durationMinutes: number
  description: string
  tips?: string
}

export interface PlannedDrill {
  drillId: string
  completed: boolean
  completedAt?: number
  customName?: string
  customDuration?: number
}

export interface DailyPlan {
  date: string
  drills: PlannedDrill[]
}

export interface TrainingTotals {
  totalSessions: number
  totalDrills: number
  totalMinutes: number
  currentStreak: number
  bestStreak: number
}
