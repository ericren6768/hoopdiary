-- Tighten social RLS policies for existing HoopDiary Supabase projects.
-- Run once in the Supabase SQL Editor or through your migration process.

DROP POLICY IF EXISTS "friendships_own" ON public.friendships;
DROP POLICY IF EXISTS "friendships_select_own" ON public.friendships;
DROP POLICY IF EXISTS "friendships_insert_own" ON public.friendships;
DROP POLICY IF EXISTS "friendships_update_received_accept" ON public.friendships;
DROP POLICY IF EXISTS "friendships_delete_own" ON public.friendships;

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

DROP POLICY IF EXISTS "cheers_own" ON public.cheers;
DROP POLICY IF EXISTS "cheers_select_own" ON public.cheers;
DROP POLICY IF EXISTS "cheers_insert_from_self" ON public.cheers;
DROP POLICY IF EXISTS "cheers_update_from_self" ON public.cheers;
DROP POLICY IF EXISTS "cheers_delete_from_self" ON public.cheers;

CREATE POLICY "cheers_select_own" ON public.cheers
  FOR SELECT USING ((select auth.uid()) = to_uid OR (select auth.uid()) = from_uid);

CREATE POLICY "cheers_insert_from_self" ON public.cheers
  FOR INSERT WITH CHECK ((select auth.uid()) = from_uid);

CREATE POLICY "cheers_update_from_self" ON public.cheers
  FOR UPDATE USING ((select auth.uid()) = from_uid)
  WITH CHECK ((select auth.uid()) = from_uid);

CREATE POLICY "cheers_delete_from_self" ON public.cheers
  FOR DELETE USING ((select auth.uid()) = from_uid);
