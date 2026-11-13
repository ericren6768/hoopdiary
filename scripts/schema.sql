-- ============================================================
-- HoopDiary — Supabase Schema
-- Run this in Supabase SQL Editor before migration
-- ============================================================

-- ── users ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.users (
  id                  UUID        PRIMARY KEY,  -- matches Supabase Auth uid
  firebase_uid        TEXT        UNIQUE,       -- transition reference, drop after cutover
  email               TEXT,
  display_name        TEXT,
  avatar              TEXT,
  position            TEXT,                     -- player position (PG/SG/SF/PF/C)
  basketball_started_on DATE,                   -- first day the player started playing basketball
  invite_code         TEXT        UNIQUE,
  active_season       TEXT,
  streak              INT         NOT NULL DEFAULT 0,
  last_trained_date   TEXT,                     -- YYYY-MM-DD
  sessions_this_week  INT         NOT NULL DEFAULT 0,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── seasons ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.seasons (
  id             TEXT    NOT NULL,
  user_id        UUID    NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name           TEXT    NOT NULL,
  icon           TEXT,
  team_name      TEXT,
  jersey_number  TEXT,
  start_date     DATE,
  end_date       DATE,
  logo_url       TEXT,
  hide_opponents BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_seasons_user ON public.seasons(user_id);

-- ── games ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.games (
  id                     TEXT        PRIMARY KEY,
  user_id                UUID        NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  season                 TEXT,
  name                   TEXT        NOT NULL,
  date                   BIGINT      NOT NULL,
  my_team_score          TEXT,
  opponent_score         TEXT,
  minutes                INT,
  note                   TEXT,
  opponent_notes         TEXT,
  video_url              TEXT,
  rating_energy          SMALLINT,
  rating_feel            SMALLINT,
  rating_focus           SMALLINT,
  scheduled              BOOLEAN     NOT NULL DEFAULT FALSE,
  points                 INT         NOT NULL DEFAULT 0,
  fg_made                INT         NOT NULL DEFAULT 0,
  fg_attempt             INT         NOT NULL DEFAULT 0,
  three_made             INT         NOT NULL DEFAULT 0,
  three_attempt          INT         NOT NULL DEFAULT 0,
  two_made               INT         NOT NULL DEFAULT 0,
  two_attempt            INT         NOT NULL DEFAULT 0,
  ft_made                INT         NOT NULL DEFAULT 0,
  ft_attempt             INT         NOT NULL DEFAULT 0,
  assists                INT         NOT NULL DEFAULT 0,
  turnovers              INT         NOT NULL DEFAULT 0,
  steals                 INT         NOT NULL DEFAULT 0,
  blocks                 INT         NOT NULL DEFAULT 0,
  off_rebounds           INT         NOT NULL DEFAULT 0,
  def_rebounds           INT         NOT NULL DEFAULT 0,
  rebounds               INT         NOT NULL DEFAULT 0,
  action_count           INT         NOT NULL DEFAULT 0,
  stats_updated_at       TIMESTAMPTZ,
  share_token            TEXT,
  share_token_expires_at BIGINT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_games_user_date ON public.games(user_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_games_season    ON public.games(user_id, season);
CREATE INDEX IF NOT EXISTS idx_games_user_points ON public.games(user_id, points DESC);

-- ── shots ────────────────────────────────────────────────────
-- Covers all ActionType: 3PT / 2PT / FT / AST / TO / STL / BLK / ORB / DRB
-- Non-shot types (AST/TO/STL/BLK/ORB/DRB) have is_make/x/y/zone = NULL
CREATE TABLE IF NOT EXISTS public.shots (
  id      TEXT    PRIMARY KEY,
  game_id TEXT    NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  user_id UUID    NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type    TEXT    NOT NULL,
  is_make BOOLEAN,
  quarter TEXT,               -- '1'|'2'|'3'|'4'|'OT'
  zone    TEXT,
  x       REAL,
  y       REAL,
  ts      BIGINT,
  recorded_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_shots_game      ON public.shots(game_id);
CREATE INDEX IF NOT EXISTS idx_shots_game_ts   ON public.shots(game_id, ts);
CREATE INDEX IF NOT EXISTS idx_shots_recorded_at ON public.shots(user_id, recorded_at);
CREATE INDEX IF NOT EXISTS idx_shots_user_type ON public.shots(user_id, type);
CREATE INDEX IF NOT EXISTS idx_shots_zone      ON public.shots(user_id, zone);

-- ── user_tiers ───────────────────────────────────────────────
-- tier: 1=FREE 2=PRO 9=GIFTED 21=ADMIN
CREATE TABLE IF NOT EXISTS public.user_tiers (
  user_id                UUID        PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  tier                   SMALLINT    NOT NULL DEFAULT 1,
  expires_at             TIMESTAMPTZ,
  stripe_customer_id     TEXT        UNIQUE,
  stripe_subscription_id TEXT,
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_tiers_stripe ON public.user_tiers(stripe_customer_id);

-- ── admin_user_tier_audit ───────────────────────────────────
CREATE TABLE IF NOT EXISTS public.admin_user_tier_audit (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id       UUID        NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  target_user_id      UUID        NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  previous_tier       SMALLINT    NOT NULL,
  previous_expires_at TIMESTAMPTZ,
  new_tier            SMALLINT    NOT NULL,
  new_expires_at      TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_user_tier_audit_target ON public.admin_user_tier_audit(target_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_user_tier_audit_admin  ON public.admin_user_tier_audit(admin_user_id, created_at DESC);

-- ── user_invite_codes ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.user_invite_codes (
  code    TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  email   TEXT
);

-- ── friendships ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.friendships (
  id           TEXT PRIMARY KEY,  -- '{initiatedBy}_{receivedBy}' (Supabase UIDs)
  initiated_by UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  received_by  UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status       TEXT NOT NULL DEFAULT 'pending',  -- 'pending'|'accepted'
  requested_at BIGINT,
  connected_at BIGINT
);

CREATE INDEX IF NOT EXISTS idx_friendships_initiated ON public.friendships(initiated_by);
CREATE INDEX IF NOT EXISTS idx_friendships_received  ON public.friendships(received_by);

-- ── cheers ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.cheers (
  id         TEXT        PRIMARY KEY,  -- '{toUid}_{date}_{fromUid}_{type}' (Supabase UIDs)
  to_uid     UUID        NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  from_uid   UUID        NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  date       DATE        NOT NULL,
  type       TEXT        NOT NULL,    -- 'grind'|'fire'|'support'|'ball'
  created_at BIGINT,
  expires_at TIMESTAMPTZ              -- 90 days
);

CREATE INDEX IF NOT EXISTS idx_cheers_to_uid ON public.cheers(to_uid, date);

-- ── share_tokens ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.share_tokens (
  token      TEXT        PRIMARY KEY,
  game_id    TEXT        NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  owner_uid  UUID        NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);

-- ── feedback ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.feedback (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  type       TEXT,        -- 'Bug'|'Feature'|'Feedback'
  body       TEXT,
  email      TEXT,
  user_id    UUID,        -- nullable, no FK (user may not exist)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── training_plans ───────────────────────────────────────────
-- drills kept as JSONB: PlannedDrill[] with customName/customDuration overrides
CREATE TABLE IF NOT EXISTS public.training_plans (
  user_id UUID  NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  date    DATE  NOT NULL,
  drills  JSONB NOT NULL DEFAULT '[]',
  PRIMARY KEY (user_id, date)
);

-- ── training_logs ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.training_logs (
  user_id          UUID     NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  date             DATE     NOT NULL,
  drills_completed SMALLINT NOT NULL DEFAULT 0,
  drills_total     SMALLINT NOT NULL DEFAULT 0,
  total_minutes    SMALLINT NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, date)
);

CREATE INDEX IF NOT EXISTS idx_training_logs_user_date ON public.training_logs(user_id, date DESC);

-- ── shot_tracker_sessions ───────────────────────────────────
CREATE TABLE IF NOT EXISTS public.shot_tracker_sessions (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID        NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  started_at       TIMESTAMPTZ NOT NULL,
  ended_at         TIMESTAMPTZ NOT NULL,
  duration_seconds INTEGER     NOT NULL DEFAULT 0,
  attempts         INTEGER     NOT NULL DEFAULT 0,
  makes            INTEGER     NOT NULL DEFAULT 0,
  shot_pct         NUMERIC(5,4) NOT NULL DEFAULT 0,
  source           TEXT        NOT NULL DEFAULT 'vision',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT shot_tracker_sessions_duration_nonnegative CHECK (duration_seconds >= 0),
  CONSTRAINT shot_tracker_sessions_attempts_nonnegative CHECK (attempts >= 0),
  CONSTRAINT shot_tracker_sessions_makes_nonnegative CHECK (makes >= 0),
  CONSTRAINT shot_tracker_sessions_makes_lte_attempts CHECK (makes <= attempts),
  CONSTRAINT shot_tracker_sessions_shot_pct_range CHECK (shot_pct >= 0 AND shot_pct <= 1),
  CONSTRAINT shot_tracker_sessions_ended_after_started CHECK (ended_at >= started_at),
  CONSTRAINT shot_tracker_sessions_source_known CHECK (source IN ('vision'))
);

CREATE INDEX IF NOT EXISTS idx_shot_tracker_sessions_user_started
  ON public.shot_tracker_sessions(user_id, started_at DESC);

-- ── injuries ─────────────────────────────────────────────────
-- Migrated from localStorage hd_injuries on first client login
CREATE TABLE IF NOT EXISTS public.injuries (
  id            TEXT        PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id       UUID        NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  body_part     TEXT        NOT NULL,
  severity      TEXT        NOT NULL DEFAULT 'Light',
  rest_days     SMALLINT    NOT NULL DEFAULT 0,
  note          TEXT,
  date          DATE,
  resolved      BOOLEAN     NOT NULL DEFAULT FALSE,
  resolved_date DATE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_injuries_user ON public.injuries(user_id);
CREATE INDEX IF NOT EXISTS idx_injuries_user_date ON public.injuries(user_id, date DESC);

-- ── RLS ──────────────────────────────────────────────────────
ALTER TABLE public.users             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seasons           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.games             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shots             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_tiers        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_user_tier_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_invite_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friendships       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cheers            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.share_tokens      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_plans    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_logs     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shot_tracker_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.injuries          ENABLE ROW LEVEL SECURITY;

-- users
CREATE POLICY "users_own"      ON public.users             USING (auth.uid() = id);
-- seasons
CREATE POLICY "seasons_own"    ON public.seasons           USING (auth.uid() = user_id);
-- games
CREATE POLICY "games_own"      ON public.games             USING (auth.uid() = user_id);
-- shots
CREATE POLICY "shots_own"      ON public.shots             USING (auth.uid() = user_id);
-- tiers: read own only (writes are service-role only via webhook/admin)
CREATE POLICY "tiers_read_own" ON public.user_tiers        FOR SELECT USING (auth.uid() = user_id);
-- admin audit: service-role only; no client policy
-- invite codes
CREATE POLICY "codes_read_own" ON public.user_invite_codes FOR SELECT USING (auth.uid() = user_id);
-- friendships: users can see/delete their links; only initiators create pending links; only receivers accept
CREATE OR REPLACE FUNCTION public.prevent_friendship_party_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.id <> OLD.id OR NEW.initiated_by <> OLD.initiated_by OR NEW.received_by <> OLD.received_by THEN
    RAISE EXCEPTION 'friendship parties cannot be changed';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_friendship_party_changes() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prevent_friendship_party_changes ON public.friendships;
CREATE TRIGGER prevent_friendship_party_changes
  BEFORE UPDATE ON public.friendships
  FOR EACH ROW EXECUTE FUNCTION public.prevent_friendship_party_changes();

CREATE POLICY "friendships_select_own" ON public.friendships
  FOR SELECT USING ((select auth.uid()) = initiated_by OR (select auth.uid()) = received_by);
CREATE POLICY "friendships_insert_own" ON public.friendships
  FOR INSERT WITH CHECK (
    (select auth.uid()) = initiated_by
    AND status = 'pending'
    AND id = initiated_by::text || '_' || received_by::text
  );
CREATE POLICY "friendships_update_received_accept" ON public.friendships
  FOR UPDATE USING ((select auth.uid()) = received_by)
  WITH CHECK (
    (select auth.uid()) = received_by
    AND status IN ('pending', 'accepted')
    AND id = initiated_by::text || '_' || received_by::text
  );
CREATE POLICY "friendships_delete_own" ON public.friendships
  FOR DELETE USING ((select auth.uid()) = initiated_by OR (select auth.uid()) = received_by);
-- cheers: recipients can read; only senders can create or change their own cheers
CREATE POLICY "cheers_select_own" ON public.cheers
  FOR SELECT USING ((select auth.uid()) = to_uid OR (select auth.uid()) = from_uid);
CREATE POLICY "cheers_insert_from_self" ON public.cheers
  FOR INSERT WITH CHECK ((select auth.uid()) = from_uid);
CREATE POLICY "cheers_update_from_self" ON public.cheers
  FOR UPDATE USING ((select auth.uid()) = from_uid)
  WITH CHECK ((select auth.uid()) = from_uid);
CREATE POLICY "cheers_delete_from_self" ON public.cheers
  FOR DELETE USING ((select auth.uid()) = from_uid);
-- share tokens: owner only
CREATE POLICY "share_tokens_own" ON public.share_tokens    USING (auth.uid() = owner_uid);
-- feedback: insert own, read own
CREATE POLICY "feedback_own"   ON public.feedback
  FOR ALL USING (auth.uid() = user_id);
-- training
CREATE POLICY "plans_own"      ON public.training_plans    USING (auth.uid() = user_id);
CREATE POLICY "logs_own"       ON public.training_logs     USING (auth.uid() = user_id);
CREATE POLICY "shot_tracker_sessions_select_own"
  ON public.shot_tracker_sessions
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "shot_tracker_sessions_insert_own"
  ON public.shot_tracker_sessions
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "shot_tracker_sessions_update_own"
  ON public.shot_tracker_sessions
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "shot_tracker_sessions_delete_own"
  ON public.shot_tracker_sessions
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);
-- injuries
CREATE POLICY "injuries_own"   ON public.injuries          USING (auth.uid() = user_id);
