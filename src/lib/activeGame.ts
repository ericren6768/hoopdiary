import type { GameRecord } from '@/types/game'

const ACTIVE_GAME_PREFIX = 'hd_active_game_'
const GAME_DRAFT_PREFIX = 'hd_game_draft_'
const ACTIVE_GAME_MAX_AGE_MS = 12 * 60 * 60 * 1000

export interface ActiveGameState {
  id: string
  name: string
  season: string
  path: string
  updatedAt: number
}

export interface GameDraftState {
  game: GameRecord
  updatedAt: number
}

function keyForUser(userId: string): string {
  return `${ACTIVE_GAME_PREFIX}${userId}`
}

function draftKeyForGame(userId: string, gameId: string): string {
  return `${GAME_DRAFT_PREFIX}${userId}_${gameId}`
}

function canUseStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

function buildGamePath(id: string, name: string, season: string): string {
  const params = new URLSearchParams()
  if (name) params.set('name', name)
  if (season) params.set('season', season)
  const query = params.toString()
  return `/dashboard/game/${encodeURIComponent(id)}${query ? `?${query}` : ''}`
}

export function saveActiveGame(userId: string, input: { id: string; name: string; season: string }): ActiveGameState | null {
  if (!userId || !input.id || !canUseStorage()) return null
  const state: ActiveGameState = {
    id: input.id,
    name: input.name,
    season: input.season,
    path: buildGamePath(input.id, input.name, input.season),
    updatedAt: Date.now(),
  }
  localStorage.setItem(keyForUser(userId), JSON.stringify(state))
  return state
}

export function getActiveGame(userId: string, now = Date.now()): ActiveGameState | null {
  if (!userId || !canUseStorage()) return null
  try {
    const raw = localStorage.getItem(keyForUser(userId))
    if (!raw) return null
    const state = JSON.parse(raw) as ActiveGameState
    if (!state.id || !state.path || !Number.isFinite(state.updatedAt)) {
      clearActiveGame(userId)
      return null
    }
    if (now - state.updatedAt > ACTIVE_GAME_MAX_AGE_MS) {
      clearActiveGame(userId)
      return null
    }
    return state
  } catch {
    clearActiveGame(userId)
    return null
  }
}

export function clearActiveGame(userId: string): void {
  if (!userId || !canUseStorage()) return
  localStorage.removeItem(keyForUser(userId))
}

export function saveGameDraft(userId: string, game: GameRecord): GameDraftState | null {
  if (!userId || !game.id || !canUseStorage()) return null
  const draft: GameDraftState = { game, updatedAt: Date.now() }
  localStorage.setItem(draftKeyForGame(userId, game.id), JSON.stringify(draft))
  return draft
}

export function getGameDraft(userId: string, gameId: string, now = Date.now()): GameRecord | null {
  if (!userId || !gameId || !canUseStorage()) return null
  try {
    const raw = localStorage.getItem(draftKeyForGame(userId, gameId))
    if (!raw) return null
    const draft = JSON.parse(raw) as GameDraftState
    if (!draft.game?.id || draft.game.id !== gameId || !Number.isFinite(draft.updatedAt)) {
      clearGameDraft(userId, gameId)
      return null
    }
    if (now - draft.updatedAt > ACTIVE_GAME_MAX_AGE_MS) {
      clearGameDraft(userId, gameId)
      return null
    }
    return draft.game
  } catch {
    clearGameDraft(userId, gameId)
    return null
  }
}

export function clearGameDraft(userId: string, gameId: string): void {
  if (!userId || !gameId || !canUseStorage()) return
  localStorage.removeItem(draftKeyForGame(userId, gameId))
}
