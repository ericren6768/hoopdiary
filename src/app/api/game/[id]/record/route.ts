import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { parseLimitedString } from '@/lib/apiSecurity'
import { gameSummaryToRow } from '@/lib/games'
import { calculateGameSummary, ShotAction } from '@/types/game'

const MAX_SHARED_SHOTS = 500

function toNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function shotRowToAction(row: Record<string, unknown>) {
  const ts = toNumber(row.ts)
  const x = toNumber(row.x)
  const y = toNumber(row.y)
  return {
    id:        row.id,
    type:      row.type,
    isMake:    row.is_make != null ? Boolean(row.is_make) : undefined,
    timestamp: ts ?? 0,
    x:         x ?? undefined,
    y:         y ?? undefined,
    zone:      row.zone ?? undefined,
    quarter:   row.quarter != null && !Number.isNaN(Number(row.quarter)) ? Number(row.quarter) : row.quarter ?? undefined,
  }
}

function requestShotToAction(shot: Record<string, unknown>): ShotAction | null {
  const id = parseLimitedString(shot.id, 120)
  const type = parseLimitedString(shot.type, 16) as ShotAction['type'] | null
  const ts = toNumber(shot.timestamp) ?? toNumber(shot.ts)
  if (!id || !type || ts == null) return null
  return {
    id,
    type,
    isMake: shot.isMake != null ? Boolean(shot.isMake) : undefined,
    timestamp: ts,
    x: toNumber(shot.x) ?? undefined,
    y: toNumber(shot.y) ?? undefined,
    zone: parseLimitedString(shot.zone, 80) ?? undefined,
    quarter: shot.quarter as ShotAction['quarter'],
  }
}

function shotActionToRow(shot: Record<string, unknown>, gameId: string, ownerUid: string) {
  const ts = toNumber(shot.timestamp) ?? toNumber(shot.ts)
  const id = parseLimitedString(shot.id, 120)
  const type = parseLimitedString(shot.type, 16)
  if (!id || !type) return null
  return {
    id,
    game_id: gameId,
    user_id: ownerUid,
    type,
    is_make: shot.isMake ?? null,
    quarter: shot.quarter != null ? String(shot.quarter) : null,
    zone:    parseLimitedString(shot.zone, 80),
    x:       shot.x       ?? null,
    y:       shot.y       ?? null,
    ts,
    recorded_at: ts != null ? new Date(ts).toISOString() : null,
  }
}

async function resolveToken(token: string, gameId: string) {
  const { data } = await supabaseAdmin
    .from('share_tokens')
    .select('game_id, owner_uid, expires_at')
    .eq('token', token)
    .single()
  if (!data) return { error: 'Invalid link', status: 401 as const }
  if (data.game_id !== gameId) return { error: 'Invalid link', status: 400 as const }
  if (new Date(data.expires_at as string) < new Date()) return { error: 'This link has expired', status: 403 as const }
  return { ownerUid: data.owner_uid as string }
}

// GET — load game + owner info for the recorder page
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: gameId } = await params
  const token = req.nextUrl.searchParams.get('token') ?? ''

  const resolved = await resolveToken(token, gameId)
  if ('error' in resolved) return NextResponse.json({ error: resolved.error }, { status: resolved.status })
  const { ownerUid } = resolved

  const [{ data: game }, { data: shots }, { data: profile }] = await Promise.all([
    supabaseAdmin.from('games').select('*').eq('id', gameId).eq('user_id', ownerUid).single(),
    supabaseAdmin.from('shots').select('*').eq('game_id', gameId).eq('user_id', ownerUid).order('ts', { ascending: true }),
    supabaseAdmin.from('users').select('display_name').eq('id', ownerUid).single(),
  ])

  if (!game) return NextResponse.json({ error: 'Game not found' }, { status: 404 })

  return NextResponse.json({
    game: {
      id:            game.id,
      name:          game.name,
      date:          game.date,
      season:        game.season,
      myTeamScore:   game.my_team_score,
      opponentScore: game.opponent_score,
      scheduled:     game.scheduled,
      shots:         (shots ?? []).map(shotRowToAction),
    },
    ownerName: profile?.display_name ?? 'Player',
  })
}

// POST — save shots from recorder (User B)
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: gameId } = await params
  const body = await req.json()
  const { token, shots, removedShotIds, myTeamScore, opponentScore } = body
  if (!Array.isArray(shots) && shots !== undefined) {
    return NextResponse.json({ error: 'Invalid shots' }, { status: 400 })
  }
  if (Array.isArray(shots) && shots.length > MAX_SHARED_SHOTS) {
    return NextResponse.json({ error: 'Too many shots' }, { status: 413 })
  }
  if (removedShotIds !== undefined && (
    !Array.isArray(removedShotIds) || removedShotIds.length > MAX_SHARED_SHOTS || !removedShotIds.every(id => parseLimitedString(id, 120))
  )) {
    return NextResponse.json({ error: 'Invalid removed shots' }, { status: 400 })
  }

  const resolved = await resolveToken(token, gameId)
  if ('error' in resolved) return NextResponse.json({ error: resolved.error }, { status: resolved.status })
  const { ownerUid } = resolved

  const updateData: Record<string, unknown> = {}
  if (myTeamScore !== undefined) {
    const score = parseLimitedString(myTeamScore, 8)
    if (!score) return NextResponse.json({ error: 'Invalid score' }, { status: 400 })
    updateData.my_team_score = score
  }
  if (opponentScore !== undefined) {
    const score = parseLimitedString(opponentScore, 8)
    if (!score) return NextResponse.json({ error: 'Invalid score' }, { status: 400 })
    updateData.opponent_score = score
  }

  if (Array.isArray(shots)) {
    const validShotObjects = shots.filter((s): s is Record<string, unknown> => s != null && typeof s === 'object' && !Array.isArray(s))
    if (validShotObjects.length !== shots.length) {
      return NextResponse.json({ error: 'Invalid shots' }, { status: 400 })
    }

    const shotActions = validShotObjects
      .map(requestShotToAction)
      .filter((s): s is ShotAction => s != null)
    const shotRows = validShotObjects
      .map((s: Record<string, unknown>) => shotActionToRow(s, gameId, ownerUid))
      .filter((s): s is NonNullable<ReturnType<typeof shotActionToRow>> => s != null)
    if (shotActions.length !== shots.length || shotRows.length !== shots.length) {
      return NextResponse.json({ error: 'Invalid shots' }, { status: 400 })
    }

    // Add and remove individual shots; the owner may be recording too. Existing ids
    // are left alone, so a link can never alter shots that belong to another game.
    if (shotRows.length > 0) {
      const { error } = await supabaseAdmin.from('shots').upsert(shotRows, { onConflict: 'id', ignoreDuplicates: true })
      if (error) return NextResponse.json({ error: 'Failed to save shots' }, { status: 500 })
    }
    if (removedShotIds?.length > 0) {
      const { error } = await supabaseAdmin.from('shots').delete().eq('game_id', gameId).eq('user_id', ownerUid).in('id', removedShotIds)
      if (error) return NextResponse.json({ error: 'Failed to save shots' }, { status: 500 })
    }
    const { data: stored, error: storedError } = await supabaseAdmin.from('shots').select('*').eq('game_id', gameId).eq('user_id', ownerUid)
    if (storedError) return NextResponse.json({ error: 'Failed to save shots' }, { status: 500 })
    Object.assign(updateData, gameSummaryToRow(calculateGameSummary((stored ?? []).map(shotRowToAction) as ShotAction[])))
  }

  if (Object.keys(updateData).length > 0) {
    const { error } = await supabaseAdmin.from('games').update(updateData).eq('id', gameId).eq('user_id', ownerUid)
    if (error) return NextResponse.json({ error: 'Failed to save game' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
