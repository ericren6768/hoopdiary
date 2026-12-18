export type ActionType = '3PT' | '2PT' | 'FT' | 'AST' | 'TO' | 'STL' | 'BLK' | 'ORB' | 'DRB';

export const ShotType = {
  THREE_PT:   '3PT' as ActionType,
  TWO_PT:     '2PT' as ActionType,
  FREE_THROW: 'FT'  as ActionType,
  ASSIST:     'AST' as ActionType,
  TURNOVER:   'TO'  as ActionType,
  STEAL:      'STL' as ActionType,
  BLOCK:      'BLK' as ActionType,
  OFF_REB:    'ORB' as ActionType,
  DEF_REB:    'DRB' as ActionType,
} as const;

export type Quarter = 1 | 2 | 3 | 4 | 'OT';

export type ShotAction = {
  id: string;
  type: ActionType;
  isMake?: boolean;
  timestamp: number;
  x?: number;
  y?: number;
  zone?: string;
  quarter?: Quarter;
};

export type GameStatSummary = {
  points: number;
  fgMade: number;
  fgAttempt: number;
  threeMade: number;
  threeAttempt: number;
  twoMade: number;
  twoAttempt: number;
  ftMade: number;
  ftAttempt: number;
  assists: number;
  turnovers: number;
  steals: number;
  blocks: number;
  offRebounds: number;
  defRebounds: number;
  rebounds: number;
  actionCount: number;
};

export type GameRecord = {
  id: string;
  name: string;
  date: number;
  season?: string;
  myTeamScore?: string;
  opponentScore?: string;
  minutes?: number;
  note?: string;
  opponentNotes?: string;
  videoUrl?: string;
  gameRating?: { energy: number; feel: number; focus: number };
  shots: ShotAction[];
  summary?: GameStatSummary;
  scheduled?: boolean;
};

const HOOP_CX = 250, HOOP_CY = 54, ARC_R = 210
export function getShotZone(x: number, y: number): string {
  const dist = Math.sqrt((x - HOOP_CX) ** 2 + (y - HOOP_CY) ** 2)
  if (dist <= 55)            return 'restricted'
  if (y <= 100 && x <= 45)  return 'corner3_left'
  if (y <= 100 && x >= 455) return 'corner3_right'
  if (dist > ARC_R)         return 'above_arc_3'
  if (x >= 170 && x <= 330 && y <= 190) return 'paint'
  if (x < 170)              return 'left_mid'
  if (x > 330)              return 'right_mid'
  return 'top_mid'
}

export function calcScore(shots: ShotAction[]): number {
  return calculateGameSummary(shots).points;
}

export function calcStats(shots: ShotAction[]) {
  const summary = calculateGameSummary(shots);
  return {
    score: summary.points,
    stats: {
      '3PT': { make: summary.threeMade, attempt: summary.threeAttempt },
      '2PT': { make: summary.twoMade, attempt: summary.twoAttempt },
      'FT':  { make: summary.ftMade, attempt: summary.ftAttempt },
      AST: summary.assists,
      TO:  summary.turnovers,
      STL: summary.steals,
      BLK: summary.blocks,
      ORB: summary.offRebounds,
      DRB: summary.defRebounds,
    },
  };
}

export function pct(make: number, attempt: number): string {
  if (attempt === 0) return '—';
  return Math.round((make / attempt) * 100) + '%';
}

export function emptyGameSummary(): GameStatSummary {
  return {
    points: 0,
    fgMade: 0,
    fgAttempt: 0,
    threeMade: 0,
    threeAttempt: 0,
    twoMade: 0,
    twoAttempt: 0,
    ftMade: 0,
    ftAttempt: 0,
    assists: 0,
    turnovers: 0,
    steals: 0,
    blocks: 0,
    offRebounds: 0,
    defRebounds: 0,
    rebounds: 0,
    actionCount: 0,
  };
}

export function calculateGameSummary(shots: ShotAction[]): GameStatSummary {
  const summary = emptyGameSummary();
  for (const shot of shots) {
    summary.actionCount += 1;
    if (shot.type === '3PT') {
      summary.fgAttempt += 1;
      summary.threeAttempt += 1;
      if (shot.isMake) {
        summary.points += 3;
        summary.fgMade += 1;
        summary.threeMade += 1;
      }
    } else if (shot.type === '2PT') {
      summary.fgAttempt += 1;
      summary.twoAttempt += 1;
      if (shot.isMake) {
        summary.points += 2;
        summary.fgMade += 1;
        summary.twoMade += 1;
      }
    } else if (shot.type === 'FT') {
      summary.ftAttempt += 1;
      if (shot.isMake) {
        summary.points += 1;
        summary.ftMade += 1;
      }
    } else if (shot.type === 'AST') summary.assists += 1;
    else if (shot.type === 'TO') summary.turnovers += 1;
    else if (shot.type === 'STL') summary.steals += 1;
    else if (shot.type === 'BLK') summary.blocks += 1;
    else if (shot.type === 'ORB') summary.offRebounds += 1;
    else if (shot.type === 'DRB') summary.defRebounds += 1;
  }
  summary.rebounds = summary.offRebounds + summary.defRebounds;
  return summary;
}

// Cloud shots plus any local ones it does not have yet, minus shots undone here.
export function mergeShots(cloud: ShotAction[], local: ShotAction[], removedIds: ReadonlySet<string> = new Set()): ShotAction[] {
  const cloudIds = new Set(cloud.map(s => s.id));
  return [...cloud, ...local.filter(s => !cloudIds.has(s.id))]
    .filter(s => !removedIds.has(s.id))
    .sort((a, b) => a.timestamp - b.timestamp);
}

export function getGameSummary(game: GameRecord): GameStatSummary {
  return game.summary ?? calculateGameSummary(game.shots);
}

export function getGameMadeShots(game: GameRecord): number {
  const summary = getGameSummary(game);
  return summary.fgMade + summary.ftMade;
}
