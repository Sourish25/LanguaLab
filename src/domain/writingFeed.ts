import { isSupabaseConfigured, supabase } from '../lib/supabase';

export const WRITING_FEED_STORAGE_KEY = 'clsl:writing-feed:v1';
export const WRITING_FEED_CHANNEL_NAME = 'clsl:writing-feed:v1';
export const WRITING_POST_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_POSTS_PER_WEEK = 3;
export const WRITING_BODY_MIN = 15;
export const WRITING_BODY_MAX = 500;
export const COMMENT_MAX = 280;

const WRITING_COMMONS_TABLE = 'writing_commons_posts';

export type WritingFeedTopic = 'Reflection' | 'Argument' | 'Story' | 'Prompt' | 'Note';
export type WritingFeedSort = 'top' | 'new';

export const WRITING_FEED_TOPICS: readonly WritingFeedTopic[] = [
  'Reflection',
  'Argument',
  'Story',
  'Prompt',
  'Note',
] as const;

export interface WritingFeedComment {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: 'student' | 'teacher' | 'admin';
  body: string;
  createdAt: number;
}

export interface WritingFeedPost {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: 'student' | 'teacher' | 'admin';
  topic: WritingFeedTopic;
  body: string;
  createdAt: number;
  likedBy: string[];
  viewedBy: string[];
  comments: WritingFeedComment[];
}

export interface WritingQuotaStatus {
  used: number;
  limit: number;
  remaining: number;
  nextSlotAtMs: number | null;
}

export interface TopEngagerRow {
  authorId: string;
  authorName: string;
  authorRole: 'student' | 'teacher' | 'admin';
  postsCount: number;
  likesReceived: number;
  commentsReceived: number;
  commentsGiven: number;
  viewsReceived: number;
  score: number;
}

type FeedBroadcastMessage = {
  type: 'feed-updated';
  updatedAt: number;
};

let feedChannel: BroadcastChannel | null = null;

function getFeedChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!feedChannel) {
    try {
      feedChannel = new BroadcastChannel(WRITING_FEED_CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return feedChannel;
}

function broadcastFeedUpdate(): void {
  const ch = getFeedChannel();
  if (!ch) return;
  try {
    const payload: FeedBroadcastMessage = { type: 'feed-updated', updatedAt: Date.now() };
    ch.postMessage(payload);
  } catch {
    // Ignore broadcast failures in restricted contexts.
  }
}

function normalizeId(raw: string): string {
  return raw.trim().toUpperCase();
}

function isValidTopic(value: unknown): value is WritingFeedTopic {
  return typeof value === 'string' && (WRITING_FEED_TOPICS as readonly string[]).includes(value);
}

function isValidRole(value: unknown): value is 'student' | 'teacher' | 'admin' {
  return value === 'student' || value === 'teacher' || value === 'admin';
}

function sanitizePost(raw: unknown, now: number): WritingFeedPost | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  if (
    typeof item.id !== 'string' ||
    typeof item.authorId !== 'string' ||
    typeof item.authorName !== 'string' ||
    typeof item.body !== 'string' ||
    typeof item.createdAt !== 'number' ||
    !Number.isFinite(item.createdAt)
  ) {
    return null;
  }
  if (now - item.createdAt >= WRITING_POST_TTL_MS) return null;

  const likedBy = Array.isArray(item.likedBy)
    ? Array.from(new Set(item.likedBy.filter((x): x is string => typeof x === 'string').map(normalizeId)))
    : [];
  const viewedBy = Array.isArray(item.viewedBy)
    ? Array.from(new Set(item.viewedBy.filter((x): x is string => typeof x === 'string').map(normalizeId)))
    : [];
  const comments: WritingFeedComment[] = Array.isArray(item.comments)
    ? item.comments
        .map((c) => {
          if (!c || typeof c !== 'object') return null;
          const cr = c as Record<string, unknown>;
          if (
            typeof cr.id !== 'string' ||
            typeof cr.authorId !== 'string' ||
            typeof cr.authorName !== 'string' ||
            typeof cr.body !== 'string' ||
            typeof cr.createdAt !== 'number'
          ) {
            return null;
          }
          return {
            id: cr.id,
            authorId: normalizeId(cr.authorId),
            authorName: cr.authorName.trim() || 'Writer',
            authorRole: isValidRole(cr.authorRole) ? cr.authorRole : 'student',
            body: cr.body.trim().slice(0, COMMENT_MAX),
            createdAt: cr.createdAt,
          } satisfies WritingFeedComment;
        })
        .filter((c): c is WritingFeedComment => Boolean(c && c.body.length > 0))
    : [];

  return {
    id: item.id,
    authorId: normalizeId(item.authorId),
    authorName: item.authorName.trim() || 'Writer',
    authorRole: isValidRole(item.authorRole) ? item.authorRole : 'student',
    topic: isValidTopic(item.topic) ? item.topic : 'Reflection',
    body: item.body.trim().slice(0, WRITING_BODY_MAX),
    createdAt: item.createdAt,
    likedBy,
    viewedBy,
    comments,
  };
}

export function pruneExpiredWritingPosts(
  posts: WritingFeedPost[],
  now = Date.now(),
): WritingFeedPost[] {
  return posts.filter((post) => now - post.createdAt < WRITING_POST_TTL_MS);
}

function readRawPosts(): unknown[] {
  try {
    const raw = window.localStorage.getItem(WRITING_FEED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writePosts(posts: WritingFeedPost[], shouldBroadcast = true): void {
  try {
    window.localStorage.setItem(WRITING_FEED_STORAGE_KEY, JSON.stringify(posts));
  } catch {
    // Ignore storage quota errors in restricted environments.
  }
  if (shouldBroadcast) {
    broadcastFeedUpdate();
  }
}

export function loadWritingPosts(now = Date.now()): WritingFeedPost[] {
  const raw = readRawPosts();
  const clean: WritingFeedPost[] = [];
  for (const item of raw) {
    const sanitized = sanitizePost(item, now);
    if (sanitized) clean.push(sanitized);
  }
  if (clean.length !== raw.length) {
    writePosts(clean, false);
  }
  return clean;
}

export function subscribeToWritingFeed(onChange: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === WRITING_FEED_STORAGE_KEY) {
      onChange();
    }
  };
  const ch = getFeedChannel();
  const handleMessage = () => onChange();

  window.addEventListener('storage', handleStorage);
  ch?.addEventListener('message', handleMessage);

  let realtimeChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  if (isSupabaseConfigured && supabase) {
    try {
      const channelName = `writing-commons-${Math.random().toString(36).slice(2, 8)}`;
      realtimeChannel = supabase
        .channel(channelName)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: WRITING_COMMONS_TABLE },
          () => onChange(),
        )
        .subscribe();
    } catch {
      realtimeChannel = null;
    }
  }

  return () => {
    window.removeEventListener('storage', handleStorage);
    ch?.removeEventListener('message', handleMessage);
    if (realtimeChannel && supabase) {
      void supabase.removeChannel(realtimeChannel);
    }
  };
}

interface RawWritingCommonsRow {
  id: string;
  author_id: string;
  author_name: string;
  author_role: string;
  topic: string;
  body: string;
  created_at: string;
  expires_at?: string;
  liked_by?: string[] | null;
  viewed_by?: string[] | null;
  comments?: unknown;
}

function mapCloudRow(row: RawWritingCommonsRow, now = Date.now()): WritingFeedPost | null {
  const createdMs = Date.parse(row.created_at);
  if (!Number.isFinite(createdMs)) return null;
  return sanitizePost(
    {
      id: row.id,
      authorId: row.author_id,
      authorName: row.author_name,
      authorRole: row.author_role,
      topic: row.topic,
      body: row.body,
      createdAt: createdMs,
      likedBy: Array.isArray(row.liked_by) ? row.liked_by : [],
      viewedBy: Array.isArray(row.viewed_by) ? row.viewed_by : [],
      comments: Array.isArray(row.comments) ? row.comments : [],
    },
    now,
  );
}

function formatCloudError(message: string): string {
  if (/relation .*writing_commons_posts.* does not exist/i.test(message) || /could not find the table/i.test(message)) {
    return 'Writing Commons database table is not set up yet. Ask the admin to run supabase/migrations/20261230_writing_commons_posts.sql.';
  }
  return message;
}

function mergeSinglePostIntoLocal(updated: WritingFeedPost): WritingFeedPost[] {
  const current = loadWritingPosts();
  const exists = current.some((p) => p.id === updated.id);
  const next = exists
    ? current.map((p) => (p.id === updated.id ? updated : p))
    : [updated, ...current];
  writePosts(next);
  return next;
}

export async function fetchWritingPostsFromCloud(
  now = Date.now(),
): Promise<{ ok: true; posts: WritingFeedPost[] } | { ok: false; error: string; posts: WritingFeedPost[] }> {
  const cached = loadWritingPosts(now);
  if (!isSupabaseConfigured || !supabase) {
    return { ok: true, posts: cached };
  }
  try {
    const cutoffIso = new Date(now).toISOString();
    const { data, error } = await supabase
      .from(WRITING_COMMONS_TABLE)
      .select('id, author_id, author_name, author_role, topic, body, created_at, expires_at, liked_by, viewed_by, comments')
      .gt('expires_at', cutoffIso)
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) {
      return { ok: false, error: formatCloudError(error.message), posts: cached };
    }

    const mapped = (Array.isArray(data) ? data : [])
      .map((row) => mapCloudRow(row as RawWritingCommonsRow, now))
      .filter((p): p is WritingFeedPost => p !== null);
    writePosts(mapped, false);
    return { ok: true, posts: mapped };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach Writing Commons.';
    return { ok: false, error: formatCloudError(msg), posts: cached };
  }
}

export async function createWritingPostCloud(params: {
  authorId: string;
  authorName: string;
  authorRole: 'student' | 'teacher' | 'admin';
  topic: WritingFeedTopic;
  body: string;
}): Promise<{ ok: true; post: WritingFeedPost; posts: WritingFeedPost[] } | { ok: false; error: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return createWritingPost(params);
  }
  const trimmed = params.body.trim();
  if (trimmed.length < WRITING_BODY_MIN) {
    return {
      ok: false,
      error: `Write at least ${WRITING_BODY_MIN} characters so readers have a complete thought.`,
    };
  }
  if (trimmed.length > WRITING_BODY_MAX) {
    return { ok: false, error: `Keep posts under ${WRITING_BODY_MAX} characters.` };
  }
  const now = Date.now();
  const id = makeId('wc');
  const authorId = normalizeId(params.authorId);
  try {
    const { data, error } = await supabase
      .from(WRITING_COMMONS_TABLE)
      .insert({
        id,
        author_id: authorId,
        author_name: params.authorName.trim() || 'Writer',
        author_role: params.authorRole,
        topic: params.topic,
        body: trimmed,
        created_at: new Date(now).toISOString(),
        expires_at: new Date(now + WRITING_POST_TTL_MS).toISOString(),
        liked_by: [],
        viewed_by: [authorId],
        comments: [],
      })
      .select('id, author_id, author_name, author_role, topic, body, created_at, expires_at, liked_by, viewed_by, comments')
      .single();

    if (error) {
      if (/row-level security/i.test(error.message)) {
        return {
          ok: false,
          error: `Weekly limit reached (${MAX_POSTS_PER_WEEK}/${MAX_POSTS_PER_WEEK}) or session expired.`,
        };
      }
      return { ok: false, error: formatCloudError(error.message) };
    }
    const post = mapCloudRow(data as RawWritingCommonsRow, Date.now());
    if (!post) return { ok: false, error: 'Saved post could not be read back.' };
    const posts = mergeSinglePostIntoLocal(post);
    return { ok: true, post, posts };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to publish post.';
    return { ok: false, error: formatCloudError(msg) };
  }
}

export async function toggleLikeWritingPostCloud(
  postId: string,
  userId: string,
): Promise<{ ok: true; posts: WritingFeedPost[] } | { ok: false; error: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: true, posts: toggleLikeWritingPost(postId, userId) };
  }
  try {
    const { data, error } = await supabase.rpc('toggle_writing_commons_like', {
      target_post_id: postId,
    });
    if (error) return { ok: false, error: formatCloudError(error.message) };
    const post = mapCloudRow(data as RawWritingCommonsRow);
    if (!post) return { ok: false, error: 'Post is no longer available.' };
    return { ok: true, posts: mergeSinglePostIntoLocal(post) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not update like.';
    return { ok: false, error: formatCloudError(msg) };
  }
}

export async function recordWritingPostViewCloud(
  postId: string,
  userId: string,
): Promise<WritingFeedPost[] | null> {
  if (!isSupabaseConfigured || !supabase) {
    return recordWritingPostView(postId, userId);
  }
  try {
    const { data, error } = await supabase.rpc('record_writing_commons_view', {
      target_post_id: postId,
    });
    if (error || !data) return null;
    const post = mapCloudRow(data as RawWritingCommonsRow);
    if (!post) return null;
    return mergeSinglePostIntoLocal(post);
  } catch {
    return null;
  }
}

export async function addWritingCommentCloud(params: {
  postId: string;
  authorId: string;
  authorName: string;
  authorRole: 'student' | 'teacher' | 'admin';
  body: string;
}): Promise<{ ok: true; posts: WritingFeedPost[] } | { ok: false; error: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return addWritingComment(params);
  }
  const trimmed = params.body.trim();
  if (!trimmed) return { ok: false, error: 'Write a short reply before posting.' };
  if (trimmed.length > COMMENT_MAX) {
    return { ok: false, error: `Keep replies under ${COMMENT_MAX} characters.` };
  }
  try {
    const { data, error } = await supabase.rpc('add_writing_commons_comment', {
      target_post_id: params.postId,
      comment_id: makeId('cm'),
      comment_body: trimmed,
    });
    if (error) return { ok: false, error: formatCloudError(error.message) };
    const post = mapCloudRow(data as RawWritingCommonsRow);
    if (!post) return { ok: false, error: 'This post is no longer available.' };
    return { ok: true, posts: mergeSinglePostIntoLocal(post) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not post reply.';
    return { ok: false, error: formatCloudError(msg) };
  }
}

export async function deleteWritingPostCloud(params: {
  postId: string;
  actorId: string;
  actorRole: 'student' | 'teacher' | 'admin';
}): Promise<{ ok: true; posts: WritingFeedPost[] } | { ok: false; error: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return deleteWritingPost(params);
  }
  try {
    const { error } = await supabase
      .from(WRITING_COMMONS_TABLE)
      .delete()
      .eq('id', params.postId);
    if (error) return { ok: false, error: formatCloudError(error.message) };
    const next = loadWritingPosts().filter((p) => p.id !== params.postId);
    writePosts(next);
    return { ok: true, posts: next };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not delete post.';
    return { ok: false, error: formatCloudError(msg) };
  }
}

export async function deleteWritingCommentCloud(params: {
  postId: string;
  commentId: string;
  actorId: string;
  actorRole: 'student' | 'teacher' | 'admin';
}): Promise<{ ok: true; posts: WritingFeedPost[] } | { ok: false; error: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return deleteWritingComment(params);
  }
  try {
    const { data, error } = await supabase.rpc('delete_writing_commons_comment', {
      target_post_id: params.postId,
      target_comment_id: params.commentId,
    });
    if (error) return { ok: false, error: formatCloudError(error.message) };
    const post = mapCloudRow(data as RawWritingCommonsRow);
    if (!post) return { ok: false, error: 'Post not found.' };
    return { ok: true, posts: mergeSinglePostIntoLocal(post) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not remove reply.';
    return { ok: false, error: formatCloudError(msg) };
  }
}

export function getWeeklyPostQuota(
  posts: WritingFeedPost[],
  authorId: string,
  now = Date.now(),
): WritingQuotaStatus {
  const normId = normalizeId(authorId);
  const activeMine = pruneExpiredWritingPosts(posts, now)
    .filter((p) => p.authorId === normId)
    .sort((a, b) => a.createdAt - b.createdAt);

  const used = activeMine.length;
  const remaining = Math.max(0, MAX_POSTS_PER_WEEK - used);
  const nextSlotAtMs =
    used >= MAX_POSTS_PER_WEEK && activeMine[0]
      ? activeMine[0].createdAt + WRITING_POST_TTL_MS
      : null;

  return { used, limit: MAX_POSTS_PER_WEEK, remaining, nextSlotAtMs };
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createWritingPost(params: {
  authorId: string;
  authorName: string;
  authorRole: 'student' | 'teacher' | 'admin';
  topic: WritingFeedTopic;
  body: string;
  now?: number;
}): { ok: true; post: WritingFeedPost; posts: WritingFeedPost[] } | { ok: false; error: string } {
  const now = params.now ?? Date.now();
  const trimmed = params.body.trim();
  if (trimmed.length < WRITING_BODY_MIN) {
    return {
      ok: false,
      error: `Write at least ${WRITING_BODY_MIN} characters so readers have a complete thought.`,
    };
  }
  if (trimmed.length > WRITING_BODY_MAX) {
    return { ok: false, error: `Keep posts under ${WRITING_BODY_MAX} characters.` };
  }

  const current = loadWritingPosts(now);
  const quota = getWeeklyPostQuota(current, params.authorId, now);
  if (quota.remaining <= 0) {
    const wait = quota.nextSlotAtMs ? formatTimeRemaining(quota.nextSlotAtMs, now) : 'a few days';
    return {
      ok: false,
      error: `Weekly limit reached (${MAX_POSTS_PER_WEEK}/${MAX_POSTS_PER_WEEK}). Next slot opens in ${wait}.`,
    };
  }

  const post: WritingFeedPost = {
    id: makeId('wc'),
    authorId: normalizeId(params.authorId),
    authorName: params.authorName.trim() || 'Writer',
    authorRole: params.authorRole,
    topic: params.topic,
    body: trimmed,
    createdAt: now,
    likedBy: [],
    viewedBy: [normalizeId(params.authorId)],
    comments: [],
  };

  const next = [post, ...current];
  writePosts(next);
  return { ok: true, post, posts: next };
}

export function toggleLikeWritingPost(
  postId: string,
  userId: string,
  now = Date.now(),
): WritingFeedPost[] {
  const normUser = normalizeId(userId);
  const current = loadWritingPosts(now);
  let changed = false;
  const next = current.map((post) => {
    if (post.id !== postId) return post;
    changed = true;
    const hasLiked = post.likedBy.includes(normUser);
    const likedBy = hasLiked
      ? post.likedBy.filter((id) => id !== normUser)
      : [...post.likedBy, normUser];
    return { ...post, likedBy };
  });
  if (changed) writePosts(next);
  return next;
}

export function recordWritingPostView(
  postId: string,
  userId: string,
  now = Date.now(),
): WritingFeedPost[] {
  const normUser = normalizeId(userId);
  const current = loadWritingPosts(now);
  let changed = false;
  const next = current.map((post) => {
    if (post.id !== postId) return post;
    if (post.viewedBy.includes(normUser)) return post;
    changed = true;
    return { ...post, viewedBy: [...post.viewedBy, normUser] };
  });
  if (changed) writePosts(next);
  return next;
}

export function addWritingComment(params: {
  postId: string;
  authorId: string;
  authorName: string;
  authorRole: 'student' | 'teacher' | 'admin';
  body: string;
  now?: number;
}): { ok: true; posts: WritingFeedPost[] } | { ok: false; error: string } {
  const now = params.now ?? Date.now();
  const trimmed = params.body.trim();
  if (!trimmed) {
    return { ok: false, error: 'Write a short reply before posting.' };
  }
  if (trimmed.length > COMMENT_MAX) {
    return { ok: false, error: `Keep replies under ${COMMENT_MAX} characters.` };
  }

  const current = loadWritingPosts(now);
  let found = false;
  const next = current.map((post) => {
    if (post.id !== params.postId) return post;
    found = true;
    const comment: WritingFeedComment = {
      id: makeId('cm'),
      authorId: normalizeId(params.authorId),
      authorName: params.authorName.trim() || 'Writer',
      authorRole: params.authorRole,
      body: trimmed,
      createdAt: now,
    };
    return { ...post, comments: [...post.comments, comment] };
  });

  if (!found) {
    return { ok: false, error: 'This post is no longer available.' };
  }
  writePosts(next);
  return { ok: true, posts: next };
}

export function canModerateWritingItem(
  actorRole: 'student' | 'teacher' | 'admin',
  actorId: string,
  ownerId: string,
): boolean {
  if (actorRole === 'teacher' || actorRole === 'admin') return true;
  return normalizeId(actorId) === normalizeId(ownerId);
}

export function deleteWritingPost(params: {
  postId: string;
  actorId: string;
  actorRole: 'student' | 'teacher' | 'admin';
  now?: number;
}): { ok: true; posts: WritingFeedPost[] } | { ok: false; error: string } {
  const now = params.now ?? Date.now();
  const current = loadWritingPosts(now);
  const target = current.find((p) => p.id === params.postId);
  if (!target) return { ok: false, error: 'Post not found.' };
  if (!canModerateWritingItem(params.actorRole, params.actorId, target.authorId)) {
    return { ok: false, error: 'Only the author or a teacher can remove this post.' };
  }
  const next = current.filter((p) => p.id !== params.postId);
  writePosts(next);
  return { ok: true, posts: next };
}

export function deleteWritingComment(params: {
  postId: string;
  commentId: string;
  actorId: string;
  actorRole: 'student' | 'teacher' | 'admin';
  now?: number;
}): { ok: true; posts: WritingFeedPost[] } | { ok: false; error: string } {
  const now = params.now ?? Date.now();
  const current = loadWritingPosts(now);
  const post = current.find((p) => p.id === params.postId);
  if (!post) return { ok: false, error: 'Post not found.' };
  const comment = post.comments.find((c) => c.id === params.commentId);
  if (!comment) return { ok: false, error: 'Reply not found.' };
  if (!canModerateWritingItem(params.actorRole, params.actorId, comment.authorId)) {
    return { ok: false, error: 'Only the author or a teacher can remove this reply.' };
  }
  const next = current.map((p) =>
    p.id === params.postId
      ? { ...p, comments: p.comments.filter((c) => c.id !== params.commentId) }
      : p,
  );
  writePosts(next);
  return { ok: true, posts: next };
}

export function computePostEngagementScore(post: WritingFeedPost): number {
  return post.likedBy.length * 10 + post.comments.length * 3 + Math.floor(post.viewedBy.length * 0.5);
}

export function sortWritingPosts(
  posts: WritingFeedPost[],
  sort: WritingFeedSort,
): WritingFeedPost[] {
  const copy = [...posts];
  if (sort === 'new') {
    return copy.sort((a, b) => b.createdAt - a.createdAt);
  }
  return copy.sort((a, b) => {
    const diff = computePostEngagementScore(b) - computePostEngagementScore(a);
    if (diff !== 0) return diff;
    return b.createdAt - a.createdAt;
  });
}

export function computeTopEngagers(posts: WritingFeedPost[], limit = 5): TopEngagerRow[] {
  const byId = new Map<string, TopEngagerRow>();

  const ensure = (
    authorId: string,
    authorName: string,
    authorRole: 'student' | 'teacher' | 'admin',
  ): TopEngagerRow => {
    const existing = byId.get(authorId);
    if (existing) return existing;
    const created: TopEngagerRow = {
      authorId,
      authorName,
      authorRole,
      postsCount: 0,
      likesReceived: 0,
      commentsReceived: 0,
      commentsGiven: 0,
      viewsReceived: 0,
      score: 0,
    };
    byId.set(authorId, created);
    return created;
  };

  for (const post of posts) {
    const author = ensure(post.authorId, post.authorName, post.authorRole);
    author.postsCount += 1;
    author.likesReceived += post.likedBy.length;
    author.commentsReceived += post.comments.length;
    author.viewsReceived += post.viewedBy.length;
    for (const comment of post.comments) {
      const commenter = ensure(comment.authorId, comment.authorName, comment.authorRole);
      commenter.commentsGiven += 1;
    }
  }

  const rows = Array.from(byId.values()).map((row) => ({
    ...row,
    score:
      row.likesReceived * 5 +
      row.commentsReceived * 2 +
      row.postsCount * 2 +
      row.commentsGiven * 2,
  }));

  return rows
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.likesReceived !== a.likesReceived) return b.likesReceived - a.likesReceived;
      return b.postsCount - a.postsCount;
    })
    .slice(0, limit);
}

export function formatRelativeAge(createdAt: number, now = Date.now()): string {
  const deltaMs = Math.max(0, now - createdAt);
  const mins = Math.floor(deltaMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function formatTimeRemaining(expiresAtMs: number, now = Date.now()): string {
  const leftMs = Math.max(0, expiresAtMs - now);
  const totalMins = Math.ceil(leftMs / 60_000);
  if (totalMins < 60) return `${Math.max(1, totalMins)}m`;
  const hours = Math.floor(totalMins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}

export function formatPostShareText(post: WritingFeedPost): string {
  return `"${post.body}"\n${post.authorName} on CLSL Writing Commons (${post.topic})`;
}
