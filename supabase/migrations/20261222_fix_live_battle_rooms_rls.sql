-- Fixes 42501 on guest upsert (INSERT ... ON CONFLICT DO UPDATE) and avoids 42P17 RLS recursion
-- by checking existing room state inside a non-exposed private SECURITY DEFINER helper.
CREATE OR REPLACE FUNCTION private.can_guest_upsert_battle_room(target_code text, new_guest_id text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.live_battle_rooms existing
    WHERE existing.code = target_code
      AND upper(regexp_replace(trim(COALESCE(new_guest_id, '')), '\s+', '', 'g')) = private.current_profile_access_id()
      AND (
        (
          existing.status = 'waiting'
          AND (existing.room_json->'guest' IS NULL OR jsonb_typeof(existing.room_json->'guest') = 'null')
        )
        OR upper(regexp_replace(trim(COALESCE(existing.room_json->'guest'->>'id', '')), '\s+', '', 'g')) = private.current_profile_access_id()
      )
  );
$$;

REVOKE ALL ON FUNCTION private.can_guest_upsert_battle_room(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_guest_upsert_battle_room(text, text) TO authenticated, service_role;

DROP POLICY IF EXISTS live_battle_rooms_insert_active ON public.live_battle_rooms;
CREATE POLICY live_battle_rooms_insert_active ON public.live_battle_rooms
  FOR INSERT TO authenticated
  WITH CHECK (
    ((SELECT private.current_profile_role()) IS NOT NULL)
    AND (
      ((SELECT private.current_profile_role()) = 'admin')
      OR (upper(regexp_replace(trim(host_access_id), '\s+', '', 'g')) = (SELECT private.current_profile_access_id()))
      OR private.can_guest_upsert_battle_room(code, room_json->'guest'->>'id')
    )
  );
