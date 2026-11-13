import { loadHoopROI, type RoiStorage } from '@/lib/shotTracker/roiStorage'

export const SHOOTING_VISION_SESSION_ROUTE = '/dashboard/shot-tracker/session'
export const SHOOTING_VISION_SETUP_ROUTE = '/dashboard/shot-tracker/setup'

export interface VisionTrainingModule {
  id: string
  title: string
  description: string
  readyRoute: string
  setupRoute: string
}

export const SHOOTING_VISION_TRAINING_MODULE: VisionTrainingModule = {
  id: 'shooting-vision-training',
  title: 'Shooting Vision Training',
  description: 'Camera-based shooting reps',
  readyRoute: SHOOTING_VISION_SETUP_ROUTE,
  setupRoute: SHOOTING_VISION_SETUP_ROUTE,
}

export function isShootingVisionTrainingReady(userId: string, storage?: RoiStorage): boolean {
  return Boolean(loadHoopROI(userId, storage))
}

export function getShootingVisionTrainingHref(userId: string, storage?: RoiStorage): string {
  void userId
  void storage

  return SHOOTING_VISION_SETUP_ROUTE
}
