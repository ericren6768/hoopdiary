import { getSupabase, getCachedUid } from '@/lib/supabase'
import {
  calculateGameSummary,
  emptyGameSummary,
  GameRecord,
  GameStatSummary,
  ShotAction,
  ActionType,
  Quarter,
} from '@/types/game'

export interface SeasonMeta {
  name: string
  icon: string
  color?: string
  teamName?: string
  jerseyNumber?: string
  startDate?: string
  endDate?: string
  logoUrl?: string
  hideOpponents?: boolean
}

type ShotRow = Record<string, unknown> & { game_id: string }
type PendingGameOp =
  | { type: 'upsert'; game: GameRecord; removedShotIds?: string[] }
  | { type: 'delete'; gameId: string }

const SHOT_ROWS_PAGE_SIZE = 1000

interface SeasonRow {
  id: string
  name: string
  icon: string | null
  team_name: string | null
  jersey_number: string | null
  start_date: string | null
  end_date: string | null
  logo_url: string | null
  hide_opponents: boolean | null
}

function uid(): string { return getCachedUid() }

function canUseLocalStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

function gameCacheKey(userId: string): string {
  return `hd_games_${userId}`
}

function pendingGamesKey(userId: string): string {
  return `hd_games_pending_${userId}`
}

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

function sortGames(games: GameRecord[]): GameRecord[] {
  return [...games].sort((a, b) => b.date - a.date)
}

function readCachedGames(userId: string): GameRecord[] {
  if (!canUseLocalStorage()) return []
  try {
    const raw = localStorage.getItem(gameCacheKey(userId))
    return raw ? JSON.parse(raw) as GameRecord[] : []
  } catch {
    return []
  }
}

function writeCachedGames(userId: string, games: GameRecord[]): void {
  if (!canUseLocalStorage()) return
  localStorage.setItem(gameCacheKey(userId), JSON.stringify(sortGames(games)))
}

function cacheUpsertGame(userId: string, game: GameRecord): void {
  const existing = readCachedGames(userId).filter(g => g.id !== game.id)
  writeCachedGames(userId, [...existing, game])
}

function cacheDeleteGame(userId: string, gameId: string): void {
  writeCachedGames(userId, readCachedGames(userId).filter(g => g.id !== gameId))
}

function readPendingGameOps(userId: string): PendingGameOp[] {
  if (!canUseLocalStorage()) return []
  try {
    const raw = localStorage.getItem(pendingGamesKey(userId))
    return raw ? JSON.parse(raw) as PendingGameOp[] : []
  } catch {
    return []
  }
}

function writePendingGameOps(userId: string, ops: PendingGameOp[]): void {
  if (!canUseLocalStorage()) return
  if (ops.length === 0) {
    localStorage.removeItem(pendingGamesKey(userId))
    return
  }
  localStorage.setItem(pendingGamesKey(userId), JSON.stringify(ops))
}

function gameIdForOp(op: PendingGameOp): string {
  return op.type === 'upsert' ? op.game.id : op.gameId
}

function queueGameOp(userId: string, op: PendingGameOp): void {
  const gameId = gameIdForOp(op)
  const ops = readPendingGameOps(userId)
  const previous = ops.find(existing => gameIdForOp(existing) === gameId)
  let next = op
  if (op.type === 'upsert' && previous?.type === 'upsert') {
    // Keep removals that have not reached the cloud yet.
    const kept = new Set(op.game.shots.map(s => s.id))
    const removed = new Set([...(previous.removedShotIds ?? []), ...(op.removedShotIds ?? [])])
    next = { ...op, removedShotIds: [...removed].filter(id => !kept.has(id)) }
  }
  writePendingGameOps(userId, [...ops.filter(existing => gameIdForOp(existing) !== gameId), next])
}

function dequeueGameOp(userId: string, done: PendingGameOp): void {
  // A newer change to the same game may have replaced this op while it was in flight.
  const doneJson = JSON.stringify(done)
  writePendingGameOps(userId, readPendingGameOps(userId).filter(op => JSON.stringify(op) !== doneJson))
}

function pendingUpsertIds(userId: string): Set<string> {
  return new Set(readPendingGameOps(userId).filter(op => op.type === 'upsert').map(op => gameIdForOp(op)))
}

function pendingDeleteIds(userId: string): Set<string> {
  return new Set(readPendingGameOps(userId).filter(op => op.type === 'delete').map(op => gameIdForOp(op)))
}

export function getPendingGameSyncCount(userId = uid()): number {
  if (!userId) return 0
  return readPendingGameOps(userId).length
}

export function hasPendingGameSync(gameId: string, userId = uid()): boolean {
  if (!userId) return false
  return readPendingGameOps(userId).some(op => gameIdForOp(op) === gameId)
}

// ── Row ↔ GameRecord transformers ─────────────────────────────────────────────

function timestampToIso(ts: number | undefined): string | null {
  return typeof ts === 'number' && Number.isFinite(ts) ? new Date(ts).toISOString() : null
}

function shotRowToAction(s: Record<string, unknown>): ShotAction {
  const q = s.quarter as string | null
  return {
    id:        s.id        as string,
    type:      s.type      as ActionType,
    isMake:    s.is_make   != null ? Boolean(s.is_make) : undefined,
    timestamp: (s.ts       as number) ?? 0,
    x:         s.x         != null ? (s.x as number) : undefined,
    y:         s.y         != null ? (s.y as number) : undefined,
    zone:      s.zone       != null ? (s.zone as string) : undefined,
    quarter:   q != null ? (isNaN(Number(q)) ? q as Quarter : Number(q) as Quarter) : undefined,
  }
}

function numberFromRow(row: Record<string, unknown>, key: string): number {
  const value = row[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

export function rowToGameSummary(row: Record<string, unknown>): GameStatSummary {
  const summary = emptyGameSummary()
  summary.points = numberFromRow(row, 'points')
  summary.fgMade = numberFromRow(row, 'fg_made')
  summary.fgAttempt = numberFromRow(row, 'fg_attempt')
  summary.threeMade = numberFromRow(row, 'three_made')
  summary.threeAttempt = numberFromRow(row, 'three_attempt')
  summary.twoMade = numberFromRow(row, 'two_made')
  summary.twoAttempt = numberFromRow(row, 'two_attempt')
  summary.ftMade = numberFromRow(row, 'ft_made')
  summary.ftAttempt = numberFromRow(row, 'ft_attempt')
  summary.assists = numberFromRow(row, 'assists')
  summary.turnovers = numberFromRow(row, 'turnovers')
  summary.steals = numberFromRow(row, 'steals')
  summary.blocks = numberFromRow(row, 'blocks')
  summary.offRebounds = numberFromRow(row, 'off_rebounds')
  summary.defRebounds = numberFromRow(row, 'def_rebounds')
  summary.rebounds = numberFromRow(row, 'rebounds')
  summary.actionCount = numberFromRow(row, 'action_count')
  return summary
}

export function gameSummaryToRow(summary: GameStatSummary): Record<string, unknown> {
  return {
    points: summary.points,
    fg_made: summary.fgMade,
    fg_attempt: summary.fgAttempt,
    three_made: summary.threeMade,
    three_attempt: summary.threeAttempt,
    two_made: summary.twoMade,
    two_attempt: summary.twoAttempt,
    ft_made: summary.ftMade,
    ft_attempt: summary.ftAttempt,
    assists: summary.assists,
    turnovers: summary.turnovers,
    steals: summary.steals,
    blocks: summary.blocks,
    off_rebounds: summary.offRebounds,
    def_rebounds: summary.defRebounds,
    rebounds: summary.rebounds,
    action_count: summary.actionCount,
    stats_updated_at: new Date().toISOString(),
  }
}

export function gameRecordToRow(userId: string, game: GameRecord): Record<string, unknown> {
  return {
    id:             game.id,
    user_id:        userId,
    season:         game.season         ?? null,
    name:           game.name,
    date:           game.date,
    my_team_score:  game.myTeamScore    ?? null,
    opponent_score: game.opponentScore  ?? null,
    minutes:        game.minutes        ?? null,
    note:           game.note           ?? null,
    opponent_notes: game.opponentNotes  ?? null,
    video_url:      game.videoUrl       ?? null,
    rating_energy:  game.gameRating?.energy ?? null,
    rating_feel:    game.gameRating?.feel   ?? null,
    rating_focus:   game.gameRating?.focus  ?? null,
    scheduled:      game.scheduled      ?? false,
    ...gameSummaryToRow(calculateGameSummary(game.shots)),
  }
}

function rowToGameRecord(row: Record<string, unknown>, shots: Record<string, unknown>[]): GameRecord {
  const e = row.rating_energy as number | null
  const f = row.rating_feel   as number | null
  const o = row.rating_focus  as number | null
  return {
    id:            row.id            as string,
    name:          row.name          as string,
    date:          row.date          as number,
    season:        row.season        as string | undefined,
    myTeamScore:   row.my_team_score as string | undefined,
    opponentScore: row.opponent_score as string | undefined,
    minutes:       row.minutes       as number | undefined,
    note:          row.note          as string | undefined,
    opponentNotes: row.opponent_notes as string | undefined,
    videoUrl:      row.video_url     as string | undefined,
    gameRating:    e != null || f != null || o != null
                     ? { energy: e ?? 0, feel: f ?? 0, focus: o ?? 0 }
                     : undefined,
    shots:         shots.map(shotRowToAction),
    summary:       row.stats_updated_at != null ? rowToGameSummary(row) : undefined,
    scheduled:     (row.scheduled as boolean) ?? false,
  }
}

// ── CRUD ──────────────────────────────────────────────────────────────────────

// Shots are only ever added or updated here. A shot is deleted only when the user
// removed it, so a stale or shot-less copy of a game cannot erase cloud records.
async function remoteUpsertGame(userId: string, game: GameRecord, removedShotIds: string[]): Promise<void> {
  const sb = getSupabase()

  const row = gameRecordToRow(userId, game)
  // Stats are written last, from the shots that are actually stored.
  for (const key of Object.keys(gameSummaryToRow(emptyGameSummary()))) delete row[key]
  const { error: gameErr } = await sb.from('games').upsert(row)
  if (gameErr) throw gameErr

  if (game.shots.length > 0) {
    const { error: shotsErr } = await sb.from('shots').upsert(
      game.shots.map(s => ({
        id:      s.id,
        game_id: game.id,
        user_id: userId,
        type:    s.type,
        is_make: s.isMake ?? null,
        quarter: s.quarter != null ? String(s.quarter) : null,
        zone:    s.zone    ?? null,
        x:       s.x       ?? null,
        y:       s.y       ?? null,
        ts:      s.timestamp,
        recorded_at: timestampToIso(s.timestamp),
      }))
    )
    if (shotsErr) throw shotsErr
  }

  if (removedShotIds.length > 0) {
    const { error: removeErr } = await sb.from('shots').delete().eq('game_id', game.id).in('id', removedShotIds)
    if (removeErr) throw removeErr
  }

  const stored = await fetchShotRowsForGames(sb, userId, [game.id])
  const { error: statsErr } = await sb
    .from('games')
    .update(gameSummaryToRow(calculateGameSummary(stored.map(shotRowToAction))))
    .eq('id', game.id)
    .eq('user_id', userId)
  if (statsErr) throw statsErr
}

async function remoteDeleteGame(userId: string, gameId: string): Promise<void> {
  const { error } = await getSupabase()
    .from('games')
    .delete()
    .eq('id', gameId)
    .eq('user_id', userId)
  if (error) throw error
}

async function drainPendingGames(userId: string): Promise<void> {
  for (let op = readPendingGameOps(userId)[0]; op; op = readPendingGameOps(userId)[0]) {
    if (op.type === 'upsert') await remoteUpsertGame(userId, op.game, op.removedShotIds ?? [])
    else await remoteDeleteGame(userId, op.gameId)
    dequeueGameOp(userId, op)
  }
}

let activeSync: Promise<void> | null = null

// One sync at a time: overlapping writes of the same game can lose shots.
export async function syncPendingGames(userId = uid()): Promise<void> {
  if (!userId) return
  while (activeSync) await activeSync
  if (isOffline() || readPendingGameOps(userId).length === 0) return
  activeSync = drainPendingGames(userId).finally(() => { activeSync = null })
  await activeSync
}

export async function upsertGame(game: GameRecord, removedShotIds: string[] = []): Promise<void> {
  const u = uid()
  if (!u) return
  cacheUpsertGame(u, game)
  queueGameOp(u, { type: 'upsert', game, removedShotIds })

  try {
    await syncPendingGames(u)
  } catch {
    // Keep the local copy and pending operation for the next online session.
  }
}

// null means the cloud could not be checked.
export async function hasCloudShots(userId: string, gameId: string): Promise<boolean | null> {
  if (isOffline()) return null
  try {
    const { data, error } = await getSupabase()
      .from('shots').select('id').eq('game_id', gameId).eq('user_id', userId).limit(1)
    return error || !data ? null : data.length > 0
  } catch {
    return null
  }
}

export async function fetchShotRowsForGames(
  sb: ReturnType<typeof getSupabase>,
  userId: string,
  gameIds: string[],
  pageSize = SHOT_ROWS_PAGE_SIZE,
): Promise<Record<string, unknown>[]> {
  if (gameIds.length === 0) return []

  const rows: Record<string, unknown>[] = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await sb
      .from('shots')
      .select('*')
      .eq('user_id', userId)
      .in('game_id', gameIds)
      .order('ts', { ascending: true })
      .range(from, from + pageSize - 1)
    if (error) throw error

    const page = (data ?? []) as Record<string, unknown>[]
    rows.push(...page)
    if (page.length < pageSize) break
  }

  return rows
}

export async function getGames(userId: string, options: { includeShots?: boolean } = {}): Promise<GameRecord[]> {
  if (isOffline()) return sortGames(readCachedGames(userId))

  await syncPendingGames(userId).catch(() => {})

  const sb = getSupabase()
  try {
    const { data: gameRows, error: gamesError } = await sb
      .from('games')
      .select('*')
      .eq('user_id', userId)
      .order('date', { ascending: false })
    if (gamesError) throw gamesError

    const games = (gameRows ?? []) as Record<string, unknown>[]
    const ids = games.map(row => row.id as string)
    const idsNeedingShots = options.includeShots
      ? ids
      : games.filter(row => row.stats_updated_at == null).map(row => row.id as string)
    const shotRows = await fetchShotRowsForGames(sb, userId, idsNeedingShots)

    const shotsByGame = new Map<string, Record<string, unknown>[]>()
    for (const shot of shotRows as ShotRow[]) {
      const list = shotsByGame.get(shot.game_id) ?? []
      list.push(shot)
      shotsByGame.set(shot.game_id, list)
    }

    const cachedById = new Map(readCachedGames(userId).map(g => [g.id, g]))
    const remoteGames = games.map(row => {
      const gameId = row.id as string
      const fetchedShots = shotsByGame.get(gameId)
      const remoteGame = rowToGameRecord(row, fetchedShots ?? [])
      const cached = cachedById.get(gameId)
      if (!fetchedShots && cached?.shots.length) return { ...remoteGame, shots: cached.shots }
      return remoteGame
    })
    const pendingUpserts = pendingUpsertIds(userId)
    const pendingDeletes = pendingDeleteIds(userId)
    const cachedPending = readCachedGames(userId).filter(g => pendingUpserts.has(g.id) && !pendingDeletes.has(g.id))
    const merged = sortGames([
      ...remoteGames.filter(g => !pendingDeletes.has(g.id) && !pendingUpserts.has(g.id)),
      ...cachedPending,
    ])
    writeCachedGames(userId, merged)
    return merged
  } catch {
    return sortGames(readCachedGames(userId))
  }
}

export async function getGameById(userId: string, gameId: string): Promise<GameRecord | null> {
  const cached = readCachedGames(userId).find(g => g.id === gameId) ?? null
  if (isOffline()) return cached

  await syncPendingGames(userId).catch(() => {})

  const sb = getSupabase()
  try {
    const { data: game, error: gameError } = await sb
      .from('games')
      .select('*')
      .eq('id', gameId)
      .eq('user_id', userId)
      .single()
    if (gameError || !game) return cached

    const { data: shots, error: shotsError } = await sb
      .from('shots')
      .select('*')
      .eq('game_id', gameId)
      .eq('user_id', userId)
      .order('ts', { ascending: true })
    if (shotsError) throw shotsError

    const remoteGame = rowToGameRecord(game as Record<string, unknown>, (shots ?? []) as Record<string, unknown>[])
    const pendingUpserts = pendingUpsertIds(userId)
    const pendingDeletes = pendingDeleteIds(userId)
    if (pendingDeletes.has(gameId)) return null
    if (pendingUpserts.has(gameId) && cached) return cached
    cacheUpsertGame(userId, remoteGame)
    return remoteGame
  } catch {
    return cached
  }
}

export async function deleteGame(userId: string, gameId: string): Promise<void> {
  cacheDeleteGame(userId, gameId)
  queueGameOp(userId, { type: 'delete', gameId })

  try {
    await syncPendingGames(userId)
  } catch {
    // Keep the delete queued until the device is online again.
  }
}

// ── Season helpers ────────────────────────────────────────────────────────────
// localStorage is the synchronous cache; Supabase is the source of truth.

function userSeasonKey(key: string) {
  const u = uid() || 'anon'
  return `hd_${key}_${u}`
}

export async function loadSeasonData(userId: string): Promise<void> {
  try {
    const sb = getSupabase()
    const [userRow, seasonsRows] = await Promise.all([
      sb.from('users').select('active_season').eq('id', userId).single(),
      sb.from('seasons').select('*').eq('user_id', userId),
    ])
    if (userRow.data?.active_season)
      localStorage.setItem(`hd_season_${userId}`, userRow.data.active_season)
    if (seasonsRows.data) {
      const seasonData = seasonsRows.data as SeasonRow[]
      const ids = seasonData.map(s => s.id)
      localStorage.setItem(`hd_seasons_${userId}`, JSON.stringify(ids))
      const meta: Record<string, SeasonMeta> = {}
      for (const s of seasonData) {
        meta[s.id] = {
          name:          s.name,
          icon:          s.icon ?? 'trophy',
          teamName:      s.team_name     ?? undefined,
          jerseyNumber:  s.jersey_number ?? undefined,
          startDate:     s.start_date    ?? undefined,
          endDate:       s.end_date      ?? undefined,
          logoUrl:       s.logo_url      ?? undefined,
          hideOpponents: s.hide_opponents ?? undefined,
        }
      }
      localStorage.setItem(`hd_season_meta_${userId}`, JSON.stringify(meta))
    }
  } catch { /* offline */ }
}

export function getActiveSeason(): string {
  if (typeof window === 'undefined') return ''
  return localStorage.getItem(userSeasonKey('season')) ?? ''
}

export function setActiveSeason(season: string): void {
  if (typeof window === 'undefined') return
  const u = uid()
  localStorage.setItem(`hd_season_${u || 'anon'}`, season)
  if (u) {
    getSupabase().from('users')
      .update({ active_season: season })
      .eq('id', u)
      .then(() => {})
  }
}

export function getSeasonsList(): string[] {
  if (typeof window === 'undefined') return []
  const raw = localStorage.getItem(userSeasonKey('seasons'))
  return raw ? JSON.parse(raw) : []
}

export async function saveSeasonsList(seasons: string[]): Promise<void> {
  if (typeof window === 'undefined') return
  const u = uid() || 'anon'
  localStorage.setItem(`hd_seasons_${u}`, JSON.stringify(seasons))
}

export function getSeasonMeta(): Record<string, SeasonMeta> {
  if (typeof window === 'undefined') return {}
  try { return JSON.parse(localStorage.getItem(userSeasonKey('season_meta')) ?? '{}') }
  catch { return {} }
}

export async function saveSeasonMeta(meta: Record<string, SeasonMeta>): Promise<void> {
  if (typeof window === 'undefined') return
  const u = uid()
  localStorage.setItem(`hd_season_meta_${u || 'anon'}`, JSON.stringify(meta))
  if (!u) return

  const sb = getSupabase()
  const seasonIds = Object.keys(meta)
  const { data: existingRows, error: existingErr } = await sb
    .from('seasons')
    .select('id')
    .eq('user_id', u)
  if (existingErr) throw existingErr

  const staleIds = ((existingRows ?? []) as Array<{ id: string }>)
    .map(s => s.id)
    .filter(id => !seasonIds.includes(id))
  if (staleIds.length > 0) {
    const { error } = await sb
      .from('seasons')
      .delete()
      .eq('user_id', u)
      .in('id', staleIds)
    if (error) throw error
  }

  if (seasonIds.length === 0) return

  // Strip hideOpponents before Supabase write (handled as column, not JSONB)
  const upsertRows = Object.entries(meta).map(([id, m]) => ({
    id,
    user_id:        u,
    name:           m.name,
    icon:           m.icon,
    team_name:      m.teamName      ?? null,
    jersey_number:  m.jerseyNumber  ?? null,
    start_date:     m.startDate     ?? null,
    end_date:       m.endDate       ?? null,
    logo_url:       m.logoUrl       ?? null,
    hide_opponents: m.hideOpponents ?? false,
  }))
  const { error } = await sb.from('seasons').upsert(upsertRows, { onConflict: 'id,user_id' })
  if (error) throw error
}
