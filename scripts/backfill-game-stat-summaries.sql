-- Backfill denormalized per-game stat summaries from public.shots.
-- Safe to re-run: every summary column is overwritten from current shot rows.

WITH shot_stats AS (
  SELECT
    game_id,
    COUNT(*)::int AS action_count,
    COALESCE(SUM(CASE WHEN type = '3PT' AND is_make IS TRUE THEN 3 WHEN type = '2PT' AND is_make IS TRUE THEN 2 WHEN type = 'FT' AND is_make IS TRUE THEN 1 ELSE 0 END), 0)::int AS points,
    COALESCE(SUM(CASE WHEN type IN ('3PT', '2PT') AND is_make IS TRUE THEN 1 ELSE 0 END), 0)::int AS fg_made,
    COALESCE(SUM(CASE WHEN type IN ('3PT', '2PT') THEN 1 ELSE 0 END), 0)::int AS fg_attempt,
    COALESCE(SUM(CASE WHEN type = '3PT' AND is_make IS TRUE THEN 1 ELSE 0 END), 0)::int AS three_made,
    COALESCE(SUM(CASE WHEN type = '3PT' THEN 1 ELSE 0 END), 0)::int AS three_attempt,
    COALESCE(SUM(CASE WHEN type = '2PT' AND is_make IS TRUE THEN 1 ELSE 0 END), 0)::int AS two_made,
    COALESCE(SUM(CASE WHEN type = '2PT' THEN 1 ELSE 0 END), 0)::int AS two_attempt,
    COALESCE(SUM(CASE WHEN type = 'FT' AND is_make IS TRUE THEN 1 ELSE 0 END), 0)::int AS ft_made,
    COALESCE(SUM(CASE WHEN type = 'FT' THEN 1 ELSE 0 END), 0)::int AS ft_attempt,
    COALESCE(SUM(CASE WHEN type = 'AST' THEN 1 ELSE 0 END), 0)::int AS assists,
    COALESCE(SUM(CASE WHEN type = 'TO' THEN 1 ELSE 0 END), 0)::int AS turnovers,
    COALESCE(SUM(CASE WHEN type = 'STL' THEN 1 ELSE 0 END), 0)::int AS steals,
    COALESCE(SUM(CASE WHEN type = 'BLK' THEN 1 ELSE 0 END), 0)::int AS blocks,
    COALESCE(SUM(CASE WHEN type = 'ORB' THEN 1 ELSE 0 END), 0)::int AS off_rebounds,
    COALESCE(SUM(CASE WHEN type = 'DRB' THEN 1 ELSE 0 END), 0)::int AS def_rebounds
  FROM public.shots
  GROUP BY game_id
)
UPDATE public.games g
SET
  points = COALESCE(s.points, 0),
  fg_made = COALESCE(s.fg_made, 0),
  fg_attempt = COALESCE(s.fg_attempt, 0),
  three_made = COALESCE(s.three_made, 0),
  three_attempt = COALESCE(s.three_attempt, 0),
  two_made = COALESCE(s.two_made, 0),
  two_attempt = COALESCE(s.two_attempt, 0),
  ft_made = COALESCE(s.ft_made, 0),
  ft_attempt = COALESCE(s.ft_attempt, 0),
  assists = COALESCE(s.assists, 0),
  turnovers = COALESCE(s.turnovers, 0),
  steals = COALESCE(s.steals, 0),
  blocks = COALESCE(s.blocks, 0),
  off_rebounds = COALESCE(s.off_rebounds, 0),
  def_rebounds = COALESCE(s.def_rebounds, 0),
  rebounds = COALESCE(s.off_rebounds, 0) + COALESCE(s.def_rebounds, 0),
  action_count = COALESCE(s.action_count, 0),
  stats_updated_at = NOW()
FROM shot_stats s
WHERE g.id = s.game_id;

UPDATE public.games g
SET
  points = 0,
  fg_made = 0,
  fg_attempt = 0,
  three_made = 0,
  three_attempt = 0,
  two_made = 0,
  two_attempt = 0,
  ft_made = 0,
  ft_attempt = 0,
  assists = 0,
  turnovers = 0,
  steals = 0,
  blocks = 0,
  off_rebounds = 0,
  def_rebounds = 0,
  rebounds = 0,
  action_count = 0,
  stats_updated_at = NOW()
WHERE NOT EXISTS (
  SELECT 1 FROM public.shots s WHERE s.game_id = g.id
);
