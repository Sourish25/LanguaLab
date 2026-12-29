-- Writing Commons (Mode 4) cloud storage with 7-day auto-expiry,
-- 3 posts/week enforcement, atomic like/view/comment RPCs, and Realtime sync.

CREATE TABLE IF NOT EXISTS public.writing_commons_posts (
  id text PRIMARY KEY,
  author_id text NOT NULL,
  author_name text NOT NULL,
  author_role text NOT NULL CHECK (author_role IN ('student', 'teacher', 'admin')),
  topic text NOT NULL CHECK (topic IN ('Reflection', 'Argument', 'Story', 'Prompt', 'Note')),
  body text NOT NULL CHECK (char_length(body) BETWEEN 15 AND 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  liked_by text[] NOT NULL DEFAULT '{}'::text[],
  viewed_by text[] NOT NULL DEFAULT '{}'::text[],
  comments jsonb NOT NULL DEFAULT '[]'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_writing_commons_posts_expires_at
  ON public.writing_commons_posts (expires_at DESC);

CREATE INDEX IF NOT EXISTS idx_writing_commons_posts_author_expires
  ON public.writing_commons_posts (author_id, expires_at DESC);

ALTER TABLE public.writing_commons_posts ENABLE ROW LEVEL SECURITY;

-- Private helper avoids 42P17 RLS recursion when counting active weekly posts.
CREATE OR REPLACE FUNCTION private.writing_commons_active_post_count(target_author_id text)
RETURNS integer
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT count(*)::integer
  FROM public.writing_commons_posts p
  WHERE p.author_id = upper(regexp_replace(trim(COALESCE(target_author_id, '')), '\s+', '', 'g'))
    AND p.expires_at > now();
$$;

REVOKE ALL ON FUNCTION private.writing_commons_active_post_count(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.writing_commons_active_post_count(text) TO authenticated, service_role;

-- Opportunistic 7-day cleanup on every insert (zero cron/billing overhead).
CREATE OR REPLACE FUNCTION private.prune_expired_writing_commons_posts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  DELETE FROM public.writing_commons_posts
  WHERE expires_at <= now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.prune_expired_writing_commons_posts() FROM PUBLIC, anon;

DROP TRIGGER IF EXISTS trg_prune_expired_writing_commons_posts ON public.writing_commons_posts;
CREATE TRIGGER trg_prune_expired_writing_commons_posts
  BEFORE INSERT ON public.writing_commons_posts
  FOR EACH STATEMENT
  EXECUTE FUNCTION private.prune_expired_writing_commons_posts();

-- Stamp canonical author_name from profiles on insert so writers cannot spoof names.
CREATE OR REPLACE FUNCTION private.stamp_writing_commons_author_name()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_name text;
BEGIN
  SELECT NULLIF(trim(display_name), '')
  INTO v_name
  FROM public.profiles
  WHERE user_id = (SELECT auth.uid())
  LIMIT 1;
  IF v_name IS NOT NULL THEN
    NEW.author_name := v_name;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.stamp_writing_commons_author_name() FROM PUBLIC, anon;

DROP TRIGGER IF EXISTS trg_stamp_writing_commons_author_name ON public.writing_commons_posts;
CREATE TRIGGER trg_stamp_writing_commons_author_name
  BEFORE INSERT ON public.writing_commons_posts
  FOR EACH ROW
  EXECUTE FUNCTION private.stamp_writing_commons_author_name();

-- RLS Policies: strictly authenticated users only (no anon access).
DROP POLICY IF EXISTS writing_commons_select_auth ON public.writing_commons_posts;
CREATE POLICY writing_commons_select_auth ON public.writing_commons_posts
  FOR SELECT TO authenticated
  USING (
    ((SELECT private.current_profile_role()) IS NOT NULL)
    AND expires_at > now()
  );

DROP POLICY IF EXISTS writing_commons_insert_self ON public.writing_commons_posts;
CREATE POLICY writing_commons_insert_self ON public.writing_commons_posts
  FOR INSERT TO authenticated
  WITH CHECK (
    ((SELECT private.current_profile_role()) IS NOT NULL)
    AND upper(regexp_replace(trim(author_id), '\s+', '', 'g')) = (SELECT private.current_profile_access_id())
    AND author_role = (SELECT private.current_profile_role())
    AND char_length(trim(body)) BETWEEN 15 AND 500
    AND cardinality(liked_by) = 0
    AND jsonb_typeof(comments) = 'array'
    AND jsonb_array_length(comments) = 0
    AND cardinality(viewed_by) <= 1
    AND expires_at <= (now() + interval '7 days 5 minutes')
    AND (SELECT private.writing_commons_active_post_count(author_id)) < 3
  );

DROP POLICY IF EXISTS writing_commons_delete_owner_or_mod ON public.writing_commons_posts;
CREATE POLICY writing_commons_delete_owner_or_mod ON public.writing_commons_posts
  FOR DELETE TO authenticated
  USING (
    ((SELECT private.current_profile_role()) IN ('teacher', 'admin'))
    OR upper(regexp_replace(trim(author_id), '\s+', '', 'g')) = (SELECT private.current_profile_access_id())
  );

-- Atomic RPC: toggle like for the caller only (prevents race overwrites and spoofing).
CREATE OR REPLACE FUNCTION public.toggle_writing_commons_like(target_post_id text)
RETURNS public.writing_commons_posts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor text := private.current_profile_access_id();
  v_role text := private.current_profile_role();
  v_row public.writing_commons_posts;
BEGIN
  IF v_actor IS NULL OR v_role IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  UPDATE public.writing_commons_posts p
  SET liked_by = CASE
    WHEN v_actor = ANY(p.liked_by) THEN array_remove(p.liked_by, v_actor)
    ELSE array_append(p.liked_by, v_actor)
  END
  WHERE p.id = target_post_id
    AND p.expires_at > now()
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Post not found or expired';
  END IF;

  RETURN v_row;
END;
$$;

-- Atomic RPC: record deduplicated view for the caller.
CREATE OR REPLACE FUNCTION public.record_writing_commons_view(target_post_id text)
RETURNS public.writing_commons_posts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor text := private.current_profile_access_id();
  v_role text := private.current_profile_role();
  v_row public.writing_commons_posts;
BEGIN
  IF v_actor IS NULL OR v_role IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  UPDATE public.writing_commons_posts p
  SET viewed_by = CASE
    WHEN v_actor = ANY(p.viewed_by) THEN p.viewed_by
    ELSE array_append(p.viewed_by, v_actor)
  END
  WHERE p.id = target_post_id
    AND p.expires_at > now()
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Post not found or expired';
  END IF;

  RETURN v_row;
END;
$$;

-- Atomic RPC: append a validated reply using server-verified identity.
CREATE OR REPLACE FUNCTION public.add_writing_commons_comment(
  target_post_id text,
  comment_id text,
  comment_body text
)
RETURNS public.writing_commons_posts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor text := private.current_profile_access_id();
  v_role text := private.current_profile_role();
  v_name text;
  v_clean_body text := left(trim(COALESCE(comment_body, '')), 280);
  v_comment jsonb;
  v_row public.writing_commons_posts;
BEGIN
  IF v_actor IS NULL OR v_role IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF char_length(v_clean_body) = 0 THEN
    RAISE EXCEPTION 'Reply cannot be empty';
  END IF;

  SELECT COALESCE(NULLIF(trim(display_name), ''), 'Writer')
  INTO v_name
  FROM public.profiles
  WHERE user_id = (SELECT auth.uid())
  LIMIT 1;

  v_comment := jsonb_build_object(
    'id', comment_id,
    'authorId', v_actor,
    'authorName', COALESCE(v_name, 'Writer'),
    'authorRole', v_role,
    'body', v_clean_body,
    'createdAt', floor(extract(epoch FROM now()) * 1000)::bigint
  );

  UPDATE public.writing_commons_posts p
  SET comments = COALESCE(p.comments, '[]'::jsonb) || jsonb_build_array(v_comment)
  WHERE p.id = target_post_id
    AND p.expires_at > now()
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Post not found or expired';
  END IF;

  RETURN v_row;
END;
$$;

-- Atomic RPC: delete a reply (author, teacher, or admin only).
CREATE OR REPLACE FUNCTION public.delete_writing_commons_comment(
  target_post_id text,
  target_comment_id text
)
RETURNS public.writing_commons_posts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor text := private.current_profile_access_id();
  v_role text := private.current_profile_role();
  v_owner text;
  v_row public.writing_commons_posts;
BEGIN
  IF v_actor IS NULL OR v_role IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT upper(regexp_replace(trim(COALESCE(elem->>'authorId', '')), '\s+', '', 'g'))
  INTO v_owner
  FROM public.writing_commons_posts p,
       LATERAL jsonb_array_elements(COALESCE(p.comments, '[]'::jsonb)) elem
  WHERE p.id = target_post_id
    AND p.expires_at > now()
    AND elem->>'id' = target_comment_id
  LIMIT 1;

  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'Reply not found';
  END IF;

  IF v_role NOT IN ('teacher', 'admin') AND v_owner <> v_actor THEN
    RAISE EXCEPTION 'Only the author or a teacher can remove this reply';
  END IF;

  UPDATE public.writing_commons_posts p
  SET comments = COALESCE(
    (
      SELECT jsonb_agg(elem)
      FROM jsonb_array_elements(COALESCE(p.comments, '[]'::jsonb)) elem
      WHERE elem->>'id' <> target_comment_id
    ),
    '[]'::jsonb
  )
  WHERE p.id = target_post_id
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.toggle_writing_commons_like(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_writing_commons_view(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.add_writing_commons_comment(text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_writing_commons_comment(text, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.toggle_writing_commons_like(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.record_writing_commons_view(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.add_writing_commons_comment(text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.delete_writing_commons_comment(text, text) TO authenticated, service_role;

-- Enable live cross-device updates via Supabase Realtime.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1
       FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public'
         AND tablename = 'writing_commons_posts'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.writing_commons_posts;
  END IF;
END $$;
