-- Security & performance hardening applied to LanguaLab Supabase project on 2026-12-22.
-- Fixes:
--   * 0011_function_search_path_mutable on trigger functions
--   * 0014_extension_in_public (moves pg_trgm to extensions)
--   * 0028/0029 SECURITY DEFINER RPC exposure (moves 7 RLS helpers to private schema)
--   * workspace_snapshots cross-tenant '00001' bypass
--   * institutes read scoping to caller's own institute (or admin)
--   * live_battle_rooms ownership checks on INSERT/UPDATE/DELETE
--   * 17x auth_rls_initplan ((select auth.uid())) & 8x multiple_permissive_policies

-- 1. Pin mutable search_path on trigger functions.
ALTER FUNCTION public.bump_workspace_snapshot_version()
  SET search_path = public, pg_temp;

ALTER FUNCTION public.guard_profile_immutable_columns()
  SET search_path = public, pg_temp;

-- 2. Move pg_trgm out of public schema into extensions.
ALTER EXTENSION pg_trgm SET SCHEMA extensions;

-- 3. Move SECURITY DEFINER RLS helpers into a non-exposed private schema.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.current_access_id()
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT access_id FROM public.profiles WHERE user_id = (SELECT auth.uid()) LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.current_assigned_teacher_id()
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT assigned_teacher_id FROM public.profiles WHERE user_id = (SELECT auth.uid()) LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.current_profile_access_id()
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT upper(regexp_replace(trim(access_id), '\s+', '', 'g'))
  FROM public.profiles
  WHERE user_id = (SELECT auth.uid())
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.current_profile_institute_id()
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT upper(trim(institute_id))
  FROM public.profiles
  WHERE user_id = (SELECT auth.uid())
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.current_profile_role()
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT role::text
  FROM public.profiles
  WHERE user_id = (SELECT auth.uid())
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.current_role_name()
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT role
  FROM public.profiles
  WHERE user_id = (SELECT auth.uid())
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.is_teacher_of(target_student_id text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.access_id = target_student_id
      AND p.assigned_teacher_id = private.current_access_id()
  );
$$;

REVOKE ALL ON FUNCTION private.current_access_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.current_assigned_teacher_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.current_profile_access_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.current_profile_institute_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.current_profile_role() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.current_role_name() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_teacher_of(text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION private.current_access_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.current_assigned_teacher_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.current_profile_access_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.current_profile_institute_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.current_profile_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.current_role_name() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_teacher_of(text) TO authenticated, service_role;

-- 4. Rewrite RLS policies using private.*, (select auth.uid()), strict institute isolation,
--    live_battle_rooms host/participant checks, and non-overlapping SELECT vs write policies.

-- institutes
DROP POLICY IF EXISTS institutes_admin_all ON public.institutes;
DROP POLICY IF EXISTS institutes_read_auth ON public.institutes;
CREATE POLICY institutes_read_auth ON public.institutes
  FOR SELECT TO authenticated
  USING (
    ((SELECT private.current_profile_role()) = 'admin')
    OR (upper(trim(id)) = (SELECT private.current_profile_institute_id()))
  );
CREATE POLICY institutes_admin_insert ON public.institutes
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_profile_role()) = 'admin');
CREATE POLICY institutes_admin_update ON public.institutes
  FOR UPDATE TO authenticated
  USING ((SELECT private.current_profile_role()) = 'admin')
  WITH CHECK ((SELECT private.current_profile_role()) = 'admin');
CREATE POLICY institutes_admin_delete ON public.institutes
  FOR DELETE TO authenticated
  USING ((SELECT private.current_profile_role()) = 'admin');

-- profiles
DROP POLICY IF EXISTS profiles_select ON public.profiles;
DROP POLICY IF EXISTS profiles_update_self_or_manager ON public.profiles;
CREATE POLICY profiles_select ON public.profiles
  FOR SELECT TO authenticated
  USING (
    (user_id = (SELECT auth.uid()))
    OR ((SELECT private.current_profile_role()) = 'admin')
    OR (((SELECT private.current_profile_role()) = 'teacher') AND (assigned_teacher_id = (SELECT private.current_access_id())))
    OR ((role = 'student') AND (assigned_teacher_id IS NOT NULL) AND (assigned_teacher_id = (SELECT private.current_assigned_teacher_id())))
  );
CREATE POLICY profiles_update_self_or_manager ON public.profiles
  FOR UPDATE TO authenticated
  USING (
    (user_id = (SELECT auth.uid()))
    OR ((SELECT private.current_profile_role()) = 'admin')
    OR (
      ((SELECT private.current_profile_role()) = 'teacher')
      AND (role = 'student')
      AND (upper(regexp_replace(trim(COALESCE(assigned_teacher_id, '')), '\s+', '', 'g')) = (SELECT private.current_profile_access_id()))
    )
  )
  WITH CHECK (
    (user_id = (SELECT auth.uid()))
    OR ((SELECT private.current_profile_role()) = 'admin')
    OR (
      ((SELECT private.current_profile_role()) = 'teacher')
      AND (role = 'student')
      AND (upper(regexp_replace(trim(COALESCE(assigned_teacher_id, '')), '\s+', '', 'g')) = (SELECT private.current_profile_access_id()))
    )
  );

-- workspace_snapshots: remove cross-tenant '00001' bypass; keep existing cohort access until normalized write RPCs ship.
DROP POLICY IF EXISTS workspace_snapshots_select_active ON public.workspace_snapshots;
DROP POLICY IF EXISTS workspace_snapshots_insert_active ON public.workspace_snapshots;
DROP POLICY IF EXISTS workspace_snapshots_update_active ON public.workspace_snapshots;
CREATE POLICY workspace_snapshots_select_active ON public.workspace_snapshots
  FOR SELECT TO authenticated
  USING (
    ((SELECT private.current_profile_role()) IS NOT NULL)
    AND (
      ((SELECT private.current_profile_role()) = 'admin')
      OR (upper(trim(institute_id)) = (SELECT private.current_profile_institute_id()))
    )
  );
CREATE POLICY workspace_snapshots_insert_active ON public.workspace_snapshots
  FOR INSERT TO authenticated
  WITH CHECK (
    ((SELECT private.current_profile_role()) IS NOT NULL)
    AND (updated_by = (SELECT auth.uid()))
    AND (
      ((SELECT private.current_profile_role()) = 'admin')
      OR (upper(trim(institute_id)) = (SELECT private.current_profile_institute_id()))
    )
  );
CREATE POLICY workspace_snapshots_update_active ON public.workspace_snapshots
  FOR UPDATE TO authenticated
  USING (
    ((SELECT private.current_profile_role()) IS NOT NULL)
    AND (
      ((SELECT private.current_profile_role()) = 'admin')
      OR (upper(trim(institute_id)) = (SELECT private.current_profile_institute_id()))
    )
  )
  WITH CHECK (
    ((SELECT private.current_profile_role()) IS NOT NULL)
    AND (updated_by = (SELECT auth.uid()))
    AND (
      ((SELECT private.current_profile_role()) = 'admin')
      OR (upper(trim(institute_id)) = (SELECT private.current_profile_institute_id()))
    )
  );

-- live_battle_rooms: enforce host ownership on create/delete and host/guest/open-join on update.
DROP POLICY IF EXISTS live_battle_rooms_select_active ON public.live_battle_rooms;
DROP POLICY IF EXISTS live_battle_rooms_insert_active ON public.live_battle_rooms;
DROP POLICY IF EXISTS live_battle_rooms_update_active ON public.live_battle_rooms;
DROP POLICY IF EXISTS live_battle_rooms_delete_active ON public.live_battle_rooms;
CREATE POLICY live_battle_rooms_select_active ON public.live_battle_rooms
  FOR SELECT TO authenticated
  USING ((SELECT private.current_profile_role()) IS NOT NULL);
CREATE POLICY live_battle_rooms_insert_active ON public.live_battle_rooms
  FOR INSERT TO authenticated
  WITH CHECK (
    ((SELECT private.current_profile_role()) IS NOT NULL)
    AND (
      ((SELECT private.current_profile_role()) = 'admin')
      OR (upper(regexp_replace(trim(host_access_id), '\s+', '', 'g')) = (SELECT private.current_profile_access_id()))
    )
  );
CREATE POLICY live_battle_rooms_update_active ON public.live_battle_rooms
  FOR UPDATE TO authenticated
  USING (
    ((SELECT private.current_profile_role()) = 'admin')
    OR (upper(regexp_replace(trim(host_access_id), '\s+', '', 'g')) = (SELECT private.current_profile_access_id()))
    OR (upper(regexp_replace(trim(COALESCE(room_json->'guest'->>'id', '')), '\s+', '', 'g')) = (SELECT private.current_profile_access_id()))
    OR (
      status = 'waiting'
      AND (room_json->'guest' IS NULL OR jsonb_typeof(room_json->'guest') = 'null')
      AND (SELECT private.current_profile_role()) IS NOT NULL
    )
  )
  WITH CHECK (
    ((SELECT private.current_profile_role()) = 'admin')
    OR (upper(regexp_replace(trim(host_access_id), '\s+', '', 'g')) = (SELECT private.current_profile_access_id()))
    OR (upper(regexp_replace(trim(COALESCE(room_json->'guest'->>'id', '')), '\s+', '', 'g')) = (SELECT private.current_profile_access_id()))
  );
CREATE POLICY live_battle_rooms_delete_active ON public.live_battle_rooms
  FOR DELETE TO authenticated
  USING (
    ((SELECT private.current_profile_role()) = 'admin')
    OR (upper(regexp_replace(trim(host_access_id), '\s+', '', 'g')) = (SELECT private.current_profile_access_id()))
  );

-- assignments
DROP POLICY IF EXISTS assignments_select ON public.assignments;
DROP POLICY IF EXISTS assignments_write ON public.assignments;
CREATE POLICY assignments_select ON public.assignments
  FOR SELECT TO authenticated
  USING (
    (created_by = 'curriculum')
    OR ((SELECT private.current_profile_role()) = 'admin')
    OR (teacher_id = (SELECT private.current_access_id()))
    OR (teacher_id = (SELECT private.current_assigned_teacher_id()))
  );
CREATE POLICY assignments_insert ON public.assignments
  FOR INSERT TO authenticated
  WITH CHECK (
    ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
    AND ((teacher_id = (SELECT private.current_access_id())) OR ((SELECT private.current_profile_role()) = 'admin'))
  );
CREATE POLICY assignments_update ON public.assignments
  FOR UPDATE TO authenticated
  USING (
    ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
    AND ((teacher_id = (SELECT private.current_access_id())) OR ((SELECT private.current_profile_role()) = 'admin'))
  )
  WITH CHECK (
    ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
    AND ((teacher_id = (SELECT private.current_access_id())) OR ((SELECT private.current_profile_role()) = 'admin'))
  );
CREATE POLICY assignments_delete ON public.assignments
  FOR DELETE TO authenticated
  USING (
    ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
    AND ((teacher_id = (SELECT private.current_access_id())) OR ((SELECT private.current_profile_role()) = 'admin'))
  );

-- attempts
DROP POLICY IF EXISTS attempts_select ON public.attempts;
DROP POLICY IF EXISTS attempts_insert_self ON public.attempts;
CREATE POLICY attempts_select ON public.attempts
  FOR SELECT TO authenticated
  USING (
    (student_user_id = (SELECT auth.uid()))
    OR (student_id = (SELECT private.current_access_id()))
    OR ((SELECT private.current_profile_role()) = 'admin')
    OR private.is_teacher_of(student_id)
  );
CREATE POLICY attempts_insert_self ON public.attempts
  FOR INSERT TO authenticated
  WITH CHECK (
    (student_user_id = (SELECT auth.uid()))
    AND (student_id = (SELECT private.current_access_id()))
  );

-- live_arena_sessions
DROP POLICY IF EXISTS arena_sessions_select ON public.live_arena_sessions;
DROP POLICY IF EXISTS arena_sessions_insert_self ON public.live_arena_sessions;
CREATE POLICY arena_sessions_select ON public.live_arena_sessions
  FOR SELECT TO authenticated
  USING (
    (student_user_id = (SELECT auth.uid()))
    OR (student_id = (SELECT private.current_access_id()))
    OR ((SELECT private.current_profile_role()) = 'admin')
    OR private.is_teacher_of(student_id)
  );
CREATE POLICY arena_sessions_insert_self ON public.live_arena_sessions
  FOR INSERT TO authenticated
  WITH CHECK (
    (student_user_id = (SELECT auth.uid()))
    AND (student_id = (SELECT private.current_access_id()))
  );

-- live_battle_history
DROP POLICY IF EXISTS battle_hist_select ON public.live_battle_history;
DROP POLICY IF EXISTS battle_hist_insert_self ON public.live_battle_history;
CREATE POLICY battle_hist_select ON public.live_battle_history
  FOR SELECT TO authenticated
  USING (
    (student_user_id = (SELECT auth.uid()))
    OR (student_id = (SELECT private.current_access_id()))
    OR ((SELECT private.current_profile_role()) = 'admin')
    OR private.is_teacher_of(student_id)
  );
CREATE POLICY battle_hist_insert_self ON public.live_battle_history
  FOR INSERT TO authenticated
  WITH CHECK (
    (student_user_id = (SELECT auth.uid()))
    AND (student_id = (SELECT private.current_access_id()))
  );

-- mistakes
DROP POLICY IF EXISTS mistakes_select ON public.mistakes;
DROP POLICY IF EXISTS mistakes_write_self ON public.mistakes;
CREATE POLICY mistakes_select ON public.mistakes
  FOR SELECT TO authenticated
  USING (
    (student_user_id = (SELECT auth.uid()))
    OR (student_id = (SELECT private.current_access_id()))
    OR ((SELECT private.current_profile_role()) = 'admin')
    OR private.is_teacher_of(student_id)
  );
CREATE POLICY mistakes_insert_self ON public.mistakes
  FOR INSERT TO authenticated
  WITH CHECK (
    (student_user_id = (SELECT auth.uid()))
    AND (student_id = (SELECT private.current_access_id()))
  );
CREATE POLICY mistakes_update_self ON public.mistakes
  FOR UPDATE TO authenticated
  USING ((student_user_id = (SELECT auth.uid())) OR (student_id = (SELECT private.current_access_id())))
  WITH CHECK ((student_user_id = (SELECT auth.uid())) AND (student_id = (SELECT private.current_access_id())));
CREATE POLICY mistakes_delete_self ON public.mistakes
  FOR DELETE TO authenticated
  USING ((student_user_id = (SELECT auth.uid())) OR (student_id = (SELECT private.current_access_id())));

-- progression_deadlines
DROP POLICY IF EXISTS deadlines_select ON public.progression_deadlines;
DROP POLICY IF EXISTS deadlines_write ON public.progression_deadlines;
CREATE POLICY deadlines_select ON public.progression_deadlines
  FOR SELECT TO authenticated
  USING (
    ((SELECT private.current_profile_role()) = 'admin')
    OR (teacher_id = (SELECT private.current_access_id()))
    OR (teacher_id = (SELECT private.current_assigned_teacher_id()))
  );
CREATE POLICY deadlines_insert ON public.progression_deadlines
  FOR INSERT TO authenticated
  WITH CHECK (
    ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
    AND ((teacher_id = (SELECT private.current_access_id())) OR ((SELECT private.current_profile_role()) = 'admin'))
  );
CREATE POLICY deadlines_update ON public.progression_deadlines
  FOR UPDATE TO authenticated
  USING (
    ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
    AND ((teacher_id = (SELECT private.current_access_id())) OR ((SELECT private.current_profile_role()) = 'admin'))
  )
  WITH CHECK (
    ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
    AND ((teacher_id = (SELECT private.current_access_id())) OR ((SELECT private.current_profile_role()) = 'admin'))
  );
CREATE POLICY deadlines_delete ON public.progression_deadlines
  FOR DELETE TO authenticated
  USING (
    ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
    AND ((teacher_id = (SELECT private.current_access_id())) OR ((SELECT private.current_profile_role()) = 'admin'))
  );

-- questions
DROP POLICY IF EXISTS questions_select ON public.questions;
DROP POLICY IF EXISTS questions_teacher_write ON public.questions;
CREATE POLICY questions_select ON public.questions
  FOR SELECT TO authenticated
  USING (
    (source = 'seed')
    OR ((SELECT private.current_profile_role()) = 'admin')
    OR (teacher_id = (SELECT private.current_access_id()))
    OR (teacher_id = (SELECT private.current_assigned_teacher_id()))
  );
CREATE POLICY questions_teacher_insert ON public.questions
  FOR INSERT TO authenticated
  WITH CHECK (
    ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
    AND ((teacher_id = (SELECT private.current_access_id())) OR ((SELECT private.current_profile_role()) = 'admin'))
  );
CREATE POLICY questions_teacher_update ON public.questions
  FOR UPDATE TO authenticated
  USING (
    ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
    AND ((teacher_id = (SELECT private.current_access_id())) OR ((SELECT private.current_profile_role()) = 'admin'))
  )
  WITH CHECK (
    ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
    AND ((teacher_id = (SELECT private.current_access_id())) OR ((SELECT private.current_profile_role()) = 'admin'))
  );
CREATE POLICY questions_teacher_delete ON public.questions
  FOR DELETE TO authenticated
  USING (
    ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
    AND ((teacher_id = (SELECT private.current_access_id())) OR ((SELECT private.current_profile_role()) = 'admin'))
  );

-- seen_questions
DROP POLICY IF EXISTS seen_questions_self ON public.seen_questions;
CREATE POLICY seen_questions_self ON public.seen_questions
  FOR ALL TO authenticated
  USING (student_user_id = (SELECT auth.uid()))
  WITH CHECK (student_user_id = (SELECT auth.uid()));

-- speaking_attempts
DROP POLICY IF EXISTS speaking_attempts_select ON public.speaking_attempts;
DROP POLICY IF EXISTS speaking_attempts_insert_self ON public.speaking_attempts;
DROP POLICY IF EXISTS speaking_attempts_update_teacher ON public.speaking_attempts;
CREATE POLICY speaking_attempts_select ON public.speaking_attempts
  FOR SELECT TO authenticated
  USING (
    (student_user_id = (SELECT auth.uid()))
    OR (student_id = (SELECT private.current_access_id()))
    OR ((SELECT private.current_profile_role()) = 'admin')
    OR private.is_teacher_of(student_id)
  );
CREATE POLICY speaking_attempts_insert_self ON public.speaking_attempts
  FOR INSERT TO authenticated
  WITH CHECK (
    (student_user_id = (SELECT auth.uid()))
    AND (student_id = (SELECT private.current_access_id()))
  );
CREATE POLICY speaking_attempts_update_teacher ON public.speaking_attempts
  FOR UPDATE TO authenticated
  USING (((SELECT private.current_profile_role()) = 'admin') OR private.is_teacher_of(student_id))
  WITH CHECK (((SELECT private.current_profile_role()) = 'admin') OR private.is_teacher_of(student_id));

-- speaking_paragraphs
DROP POLICY IF EXISTS speaking_paragraphs_select ON public.speaking_paragraphs;
DROP POLICY IF EXISTS speaking_paragraphs_write ON public.speaking_paragraphs;
CREATE POLICY speaking_paragraphs_select ON public.speaking_paragraphs
  FOR SELECT TO authenticated
  USING (
    (created_by = 'curriculum')
    OR ((SELECT private.current_profile_role()) = 'admin')
    OR (teacher_id = (SELECT private.current_access_id()))
    OR (teacher_id = (SELECT private.current_assigned_teacher_id()))
  );
CREATE POLICY speaking_paragraphs_insert ON public.speaking_paragraphs
  FOR INSERT TO authenticated
  WITH CHECK (
    ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
    AND ((teacher_id = (SELECT private.current_access_id())) OR ((SELECT private.current_profile_role()) = 'admin'))
  );
CREATE POLICY speaking_paragraphs_update ON public.speaking_paragraphs
  FOR UPDATE TO authenticated
  USING (
    ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
    AND ((teacher_id = (SELECT private.current_access_id())) OR ((SELECT private.current_profile_role()) = 'admin'))
  )
  WITH CHECK (
    ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
    AND ((teacher_id = (SELECT private.current_access_id())) OR ((SELECT private.current_profile_role()) = 'admin'))
  );
CREATE POLICY speaking_paragraphs_delete ON public.speaking_paragraphs
  FOR DELETE TO authenticated
  USING (
    ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
    AND ((teacher_id = (SELECT private.current_access_id())) OR ((SELECT private.current_profile_role()) = 'admin'))
  );

-- teacher_messages
DROP POLICY IF EXISTS teacher_messages_insert_teacher ON public.teacher_messages;
DROP POLICY IF EXISTS teacher_messages_select ON public.teacher_messages;
DROP POLICY IF EXISTS teacher_messages_read_student ON public.teacher_messages;
CREATE POLICY teacher_messages_select ON public.teacher_messages
  FOR SELECT TO authenticated
  USING (
    (student_id = (SELECT private.current_access_id()))
    OR (teacher_id = (SELECT private.current_access_id()))
    OR ((SELECT private.current_profile_role()) = 'admin')
  );
CREATE POLICY teacher_messages_insert_teacher ON public.teacher_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
    AND (teacher_id = (SELECT private.current_access_id()))
  );
CREATE POLICY teacher_messages_read_student ON public.teacher_messages
  FOR UPDATE TO authenticated
  USING (student_id = (SELECT private.current_access_id()))
  WITH CHECK (student_id = (SELECT private.current_access_id()));

-- topic_materials
DROP POLICY IF EXISTS topic_materials_select ON public.topic_materials;
DROP POLICY IF EXISTS topic_materials_write ON public.topic_materials;
CREATE POLICY topic_materials_select ON public.topic_materials
  FOR SELECT TO authenticated
  USING (true);
CREATE POLICY topic_materials_insert ON public.topic_materials
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']));
CREATE POLICY topic_materials_update ON public.topic_materials
  FOR UPDATE TO authenticated
  USING ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
  WITH CHECK ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']));
CREATE POLICY topic_materials_delete ON public.topic_materials
  FOR DELETE TO authenticated
  USING ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']));

-- writing_prompts
DROP POLICY IF EXISTS writing_prompts_select ON public.writing_prompts;
DROP POLICY IF EXISTS writing_prompts_write ON public.writing_prompts;
CREATE POLICY writing_prompts_select ON public.writing_prompts
  FOR SELECT TO authenticated
  USING (
    (created_by = 'curriculum')
    OR ((SELECT private.current_profile_role()) = 'admin')
    OR (teacher_id = (SELECT private.current_access_id()))
    OR (teacher_id = (SELECT private.current_assigned_teacher_id()))
  );
CREATE POLICY writing_prompts_insert ON public.writing_prompts
  FOR INSERT TO authenticated
  WITH CHECK (
    ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
    AND ((teacher_id = (SELECT private.current_access_id())) OR ((SELECT private.current_profile_role()) = 'admin'))
  );
CREATE POLICY writing_prompts_update ON public.writing_prompts
  FOR UPDATE TO authenticated
  USING (
    ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
    AND ((teacher_id = (SELECT private.current_access_id())) OR ((SELECT private.current_profile_role()) = 'admin'))
  )
  WITH CHECK (
    ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
    AND ((teacher_id = (SELECT private.current_access_id())) OR ((SELECT private.current_profile_role()) = 'admin'))
  );
CREATE POLICY writing_prompts_delete ON public.writing_prompts
  FOR DELETE TO authenticated
  USING (
    ((SELECT private.current_profile_role()) = ANY (ARRAY['teacher', 'admin']))
    AND ((teacher_id = (SELECT private.current_access_id())) OR ((SELECT private.current_profile_role()) = 'admin'))
  );

-- writing_submissions
DROP POLICY IF EXISTS writing_subs_select ON public.writing_submissions;
DROP POLICY IF EXISTS writing_subs_insert_self ON public.writing_submissions;
DROP POLICY IF EXISTS writing_subs_update_teacher ON public.writing_submissions;
CREATE POLICY writing_subs_select ON public.writing_submissions
  FOR SELECT TO authenticated
  USING (
    (student_user_id = (SELECT auth.uid()))
    OR (student_id = (SELECT private.current_access_id()))
    OR ((SELECT private.current_profile_role()) = 'admin')
    OR private.is_teacher_of(student_id)
  );
CREATE POLICY writing_subs_insert_self ON public.writing_submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    (student_user_id = (SELECT auth.uid()))
    AND (student_id = (SELECT private.current_access_id()))
  );
CREATE POLICY writing_subs_update_teacher ON public.writing_submissions
  FOR UPDATE TO authenticated
  USING (((SELECT private.current_profile_role()) = 'admin') OR private.is_teacher_of(student_id))
  WITH CHECK (((SELECT private.current_profile_role()) = 'admin') OR private.is_teacher_of(student_id));

-- 5. Remove old public SECURITY DEFINER helper functions.
DROP FUNCTION IF EXISTS public.current_access_id();
DROP FUNCTION IF EXISTS public.current_assigned_teacher_id();
DROP FUNCTION IF EXISTS public.current_profile_access_id();
DROP FUNCTION IF EXISTS public.current_profile_institute_id();
DROP FUNCTION IF EXISTS public.current_profile_role();
DROP FUNCTION IF EXISTS public.current_role_name();
DROP FUNCTION IF EXISTS public.is_teacher_of(text);
