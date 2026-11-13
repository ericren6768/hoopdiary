-- Admin tier audit log for existing Supabase projects.
-- Run once in Supabase SQL Editor.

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

CREATE INDEX IF NOT EXISTS idx_admin_user_tier_audit_target
  ON public.admin_user_tier_audit(target_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_user_tier_audit_admin
  ON public.admin_user_tier_audit(admin_user_id, created_at DESC);

ALTER TABLE public.admin_user_tier_audit ENABLE ROW LEVEL SECURITY;
