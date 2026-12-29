import { useEffect, useMemo, useRef, useState } from 'react';
import { playSound } from '../domain/soundFx';
import {
  addWritingCommentCloud,
  canModerateWritingItem,
  COMMENT_MAX,
  computeTopEngagers,
  createWritingPostCloud,
  deleteWritingCommentCloud,
  deleteWritingPostCloud,
  fetchWritingPostsFromCloud,
  formatPostShareText,
  formatRelativeAge,
  formatTimeRemaining,
  getWeeklyPostQuota,
  loadWritingPosts,
  recordWritingPostViewCloud,
  sortWritingPosts,
  subscribeToWritingFeed,
  toggleLikeWritingPostCloud,
  WRITING_BODY_MAX,
  WRITING_BODY_MIN,
  WRITING_FEED_TOPICS,
  WRITING_POST_TTL_MS,
  type WritingFeedPost,
  type WritingFeedSort,
  type WritingFeedTopic,
} from '../domain/writingFeed';
import { isSupabaseConfigured } from '../lib/supabase';
import type { UserSession } from '../types/domain';
import {
  ArrowLeftIcon,
  CheckIcon,
  ChevronDownIcon,
  CommentIcon,
  EyeIcon,
  HeartIcon,
  SearchIcon,
  ShareIcon,
  TrashIcon,
} from './Icons';

interface WritingCommonsViewProps {
  session: UserSession;
  mode: 'student' | 'teacher';
  standalone?: boolean;
  onBack?: () => void;
  searchQuery?: string;
}

export function WritingCommonsView({
  session,
  mode,
  standalone = false,
  onBack,
  searchQuery = '',
}: WritingCommonsViewProps) {
  const actorId = (session.accessId ?? `${session.role}-${session.displayName}`).toUpperCase();
  const actorRole = session.role;
  const actorName = session.displayName || 'Writer';

  const [posts, setPosts] = useState<WritingFeedPost[]>(() => loadWritingPosts());
  const [feedError, setFeedError] = useState<string | null>(null);
  const [feedLoading, setFeedLoading] = useState<boolean>(() => isSupabaseConfigured);
  const [sort, setSort] = useState<WritingFeedSort>('top');
  const [topicFilter, setTopicFilter] = useState<'all' | WritingFeedTopic>('all');
  const [localSearch, setLocalSearch] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [composerOpen, setComposerOpen] = useState(false);
  const [draftTopic, setDraftTopic] = useState<WritingFeedTopic>(
    mode === 'teacher' ? 'Prompt' : 'Reflection',
  );
  const [draftBody, setDraftBody] = useState('');
  const [composerError, setComposerError] = useState<string | null>(null);

  const [expandedPostIds, setExpandedPostIds] = useState<Record<string, boolean>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyErrors, setReplyErrors] = useState<Record<string, string>>({});
  const [copiedPostId, setCopiedPostId] = useState<string | null>(null);
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<string | null>(null);
  const [confirmDeleteCommentKey, setConfirmDeleteCommentKey] = useState<string | null>(null);

  const recordedViewsRef = useRef<Set<string>>(new Set());
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      const now = Date.now();
      setNowMs(now);
      if (isSupabaseConfigured) {
        void fetchWritingPostsFromCloud(now).then((res) => {
          if (!active) return;
          setFeedLoading(false);
          setPosts(res.posts);
          setFeedError(res.ok ? null : res.error);
        });
      } else {
        setFeedLoading(false);
        setPosts(loadWritingPosts(now));
      }
    };
    refresh();
    const unsubscribe = subscribeToWritingFeed(refresh);
    const interval = window.setInterval(refresh, 60_000);
    return () => {
      active = false;
      unsubscribe();
      window.clearInterval(interval);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const effectiveSearch = (mode === 'teacher' && searchQuery.trim() ? searchQuery : localSearch)
    .trim()
    .toLowerCase();

  const quota = useMemo(
    () => getWeeklyPostQuota(posts, actorId, nowMs),
    [posts, actorId, nowMs],
  );

  const visiblePosts = useMemo(() => {
    const filtered = posts.filter((post) => {
      if (topicFilter !== 'all' && post.topic !== topicFilter) return false;
      if (!effectiveSearch) return true;
      return (
        post.body.toLowerCase().includes(effectiveSearch) ||
        post.authorName.toLowerCase().includes(effectiveSearch) ||
        post.topic.toLowerCase().includes(effectiveSearch)
      );
    });
    return sortWritingPosts(filtered, sort);
  }, [posts, topicFilter, effectiveSearch, sort]);

  const topEngagers = useMemo(() => computeTopEngagers(posts, 5), [posts]);

  // Passively record one view per user per post shown in the feed.
  useEffect(() => {
    for (const post of visiblePosts) {
      const key = `${actorId}:${post.id}`;
      if (recordedViewsRef.current.has(key) || post.viewedBy.includes(actorId)) {
        recordedViewsRef.current.add(key);
        continue;
      }
      recordedViewsRef.current.add(key);
      void recordWritingPostViewCloud(post.id, actorId).then((updated) => {
        if (updated) setPosts(updated);
      });
    }
  }, [visiblePosts, actorId]);

  const handlePublish = async (event: React.FormEvent) => {
    event.preventDefault();
    setComposerError(null);
    const result = await createWritingPostCloud({
      authorId: actorId,
      authorName: actorName,
      authorRole: actorRole,
      topic: draftTopic,
      body: draftBody,
    });
    if (!result.ok) {
      playSound('click');
      setComposerError(result.error);
      return;
    }
    playSound('success');
    setFeedError(null);
    setPosts(result.posts);
    setDraftBody('');
    setComposerOpen(false);
    setNowMs(Date.now());
  };

  const handleToggleLike = async (postId: string) => {
    playSound('select');
    const result = await toggleLikeWritingPostCloud(postId, actorId);
    if (!result.ok) {
      setFeedError(result.error);
      return;
    }
    setFeedError(null);
    setPosts(result.posts);
  };

  const handleToggleComments = (postId: string) => {
    playSound('click');
    setExpandedPostIds((prev) => ({ ...prev, [postId]: !prev[postId] }));
  };

  const handleShare = async (post: WritingFeedPost) => {
    playSound('click');
    const shareText = formatPostShareText(post);
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      try {
        const helper = document.createElement('textarea');
        helper.value = shareText;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        copied = document.execCommand('copy');
        document.body.removeChild(helper);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopiedPostId(post.id);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedPostId(null), 2200);
    }
  };

  const handleAddComment = async (postId: string, event: React.FormEvent) => {
    event.preventDefault();
    const draft = replyDrafts[postId] ?? '';
    const result = await addWritingCommentCloud({
      postId,
      authorId: actorId,
      authorName: actorName,
      authorRole: actorRole,
      body: draft,
    });
    if (!result.ok) {
      setReplyErrors((prev) => ({ ...prev, [postId]: result.error }));
      return;
    }
    playSound('click');
    setFeedError(null);
    setPosts(result.posts);
    setReplyDrafts((prev) => ({ ...prev, [postId]: '' }));
    setReplyErrors((prev) => {
      const next = { ...prev };
      delete next[postId];
      return next;
    });
  };

  const handleDeletePost = async (postId: string) => {
    const result = await deleteWritingPostCloud({
      postId,
      actorId,
      actorRole,
    });
    setConfirmDeletePostId(null);
    if (!result.ok) {
      setFeedError(result.error);
      return;
    }
    playSound('click');
    setFeedError(null);
    setPosts(result.posts);
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    const result = await deleteWritingCommentCloud({
      postId,
      commentId,
      actorId,
      actorRole,
    });
    setConfirmDeleteCommentKey(null);
    if (!result.ok) {
      setFeedError(result.error);
      return;
    }
    playSound('click');
    setFeedError(null);
    setPosts(result.posts);
  };

  const isTeacherView = mode === 'teacher' || actorRole === 'teacher' || actorRole === 'admin';
  const nextSlotLabel = quota.nextSlotAtMs
    ? formatTimeRemaining(quota.nextSlotAtMs, nowMs)
    : null;

  const content = (
    <section
      className={`commons-page${standalone ? ' is-standalone' : ''}`}
      aria-labelledby="writing-commons-heading"
    >
      {!standalone && onBack && (
        <div className="commons-topbar">
          <button
            type="button"
            className="commons-back-btn"
            onClick={() => {
              playSound('click');
              onBack();
            }}
          >
            <ArrowLeftIcon size={15} />
            <span>Game Menu</span>
          </button>
        </div>
      )}

      <header className="commons-header">
        <div className="commons-header-copy">
          <span className="commons-eyebrow">
            {isTeacherView ? 'Community Moderation' : 'Live Arena · Writing'}
          </span>
          <h1 id="writing-commons-heading" className="commons-title">
            Writing Commons
          </h1>
          <p className="commons-subtitle">
            {isTeacherView
              ? 'Monitor public writing from the past 7 days and remove anything inappropriate.'
              : 'Short public writing that clears after 7 days.'}
          </p>
        </div>

        {!standalone && (
          <div className="commons-header-actions">
            <span
              className={`commons-quota-pill${quota.remaining === 0 ? ' is-empty' : ''}`}
              aria-live="polite"
            >
              {quota.remaining > 0
                ? `${quota.remaining}/${quota.limit} posts left`
                : `0 left · opens in ${nextSlotLabel ?? '7d'}`}
            </span>
            <button
              type="button"
              className="btn btn-primary commons-write-btn"
              disabled={quota.remaining <= 0 && !composerOpen}
              onClick={() => {
                playSound('select');
                setComposerError(null);
                setComposerOpen((prev) => !prev);
              }}
            >
              {composerOpen ? 'Close' : isTeacherView ? 'Post Prompt' : 'Write Post'}
            </button>
          </div>
        )}
      </header>

      {feedError && (
        <div className="status-banner status-banner-warn" role="alert">
          {feedError}
        </div>
      )}

      {composerOpen && (
        <form className="commons-composer" onSubmit={(e) => { void handlePublish(e); }}>
          <div className="commons-composer-topics" role="radiogroup" aria-label="Choose post topic">
            {WRITING_FEED_TOPICS.map((topic) => {
              const active = draftTopic === topic;
              return (
                <button
                  key={topic}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`commons-topic-chip${active ? ' is-active' : ''}`}
                  onClick={() => {
                    playSound('select');
                    setDraftTopic(topic);
                  }}
                >
                  {topic}
                </button>
              );
            })}
          </div>

          <label htmlFor={mode === 'student' ? 'student-writing-response' : 'teacher-commons-post'} className="visually-hidden">
            Write your public post
          </label>
          <textarea
            id={mode === 'student' ? 'student-writing-response' : 'teacher-commons-post'}
            className="commons-textarea"
            placeholder={
              isTeacherView
                ? 'Share a weekly prompt or community reminder...'
                : 'Share a crisp thought, short story, or argument in your own words...'
            }
            value={draftBody}
            maxLength={WRITING_BODY_MAX}
            onChange={(e) => {
              setComposerError(null);
              setDraftBody(e.target.value);
            }}
          />

          {composerError && (
            <p className="alert-inline-error" role="alert" style={{ margin: 0 }}>
              {composerError}
            </p>
          )}

          <div className="commons-composer-foot">
            <span className="commons-char-meta">
              {draftBody.trim().length} / {WRITING_BODY_MAX} chars (min {WRITING_BODY_MIN}) · clears in 7 days
            </span>
            <div className="commons-composer-btns">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setComposerOpen(false);
                  setComposerError(null);
                }}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                Publish Post
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="commons-controls">
        <div className="commons-sort-tabs" role="tablist" aria-label="Sort posts">
          <button
            type="button"
            role="tab"
            aria-selected={sort === 'top'}
            className={`commons-sort-btn${sort === 'top' ? ' is-active' : ''}`}
            onClick={() => {
              playSound('click');
              setSort('top');
            }}
          >
            Top
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sort === 'new'}
            className={`commons-sort-btn${sort === 'new' ? ' is-active' : ''}`}
            onClick={() => {
              playSound('click');
              setSort('new');
            }}
          >
            New
          </button>
        </div>

        <div className="commons-filter-group">
          <div className="commons-select-wrap">
            <label htmlFor="commons-topic-filter" className="visually-hidden">
              Filter by topic
            </label>
            <select
              id="commons-topic-filter"
              className="commons-select"
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value as 'all' | WritingFeedTopic)}
            >
              <option value="all">All Topics</option>
              {WRITING_FEED_TOPICS.map((topic) => (
                <option key={topic} value={topic}>
                  {topic}
                </option>
              ))}
            </select>
            <span className="commons-select-chevron" aria-hidden="true">
              <ChevronDownIcon size={14} />
            </span>
          </div>

          <div className="commons-search-wrap">
            <span className="commons-search-icon" aria-hidden="true">
              <SearchIcon size={15} />
            </span>
            <label htmlFor="commons-search-input" className="visually-hidden">
              Search posts
            </label>
            <input
              id="commons-search-input"
              type="search"
              className="commons-search-input"
              placeholder="Search posts..."
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="commons-layout">
        <div className="commons-stream" aria-live="polite">
          {visiblePosts.length === 0 ? (
            <div className="commons-empty">
              <h2>
                {feedLoading
                  ? 'Loading posts...'
                  : posts.length === 0
                    ? 'No posts yet this week.'
                    : 'No matching posts.'}
              </h2>
              {!feedLoading && (
                <>
                  <p>
                    {posts.length === 0
                      ? 'Every post lives here for 7 days and then clears automatically. Start the conversation with one clear paragraph.'
                      : 'Try switching topics or clearing your search.'}
                  </p>
                  {posts.length === 0 && quota.remaining > 0 && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        playSound('select');
                        setComposerOpen(true);
                      }}
                    >
                      Write the First Post
                    </button>
                  )}
                </>
              )}
            </div>
          ) : (
            visiblePosts.map((post) => {
              const liked = post.likedBy.includes(actorId);
              const expanded = Boolean(expandedPostIds[post.id]);
              const expiresAt = post.createdAt + WRITING_POST_TTL_MS;
              const hoursLeft = (expiresAt - nowMs) / (60 * 60 * 1000);
              const canDelete = canModerateWritingItem(actorRole, actorId, post.authorId);
              const isCopied = copiedPostId === post.id;
              const isConfirmingDelete = confirmDeletePostId === post.id;

              return (
                <article key={post.id} className="commons-post">
                  <div className="commons-post-meta">
                    <span className="commons-author-name">{post.authorName}</span>
                    {post.authorRole !== 'student' && (
                      <span className="commons-role-tag">{post.authorRole}</span>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="commons-post-topic">{post.topic}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeAge(post.createdAt, nowMs)}</span>
                    <span className={`commons-expiry${hoursLeft < 24 ? ' is-soon' : ''}`}>
                      {formatTimeRemaining(expiresAt, nowMs)} left
                    </span>
                  </div>

                  <p className="commons-post-body">{post.body}</p>

                  <div className="commons-post-actions">
                    <button
                      type="button"
                      className={`commons-action-btn${liked ? ' is-liked' : ''}`}
                      aria-pressed={liked}
                      aria-label={liked ? `Unlike post (${post.likedBy.length})` : `Like post (${post.likedBy.length})`}
                      onClick={() => {
                        void handleToggleLike(post.id);
                      }}
                    >
                      <HeartIcon size={15} filled={liked} />
                      <span>{post.likedBy.length}</span>
                    </button>

                    <button
                      type="button"
                      className="commons-action-btn"
                      aria-expanded={expanded}
                      aria-label={`Comments (${post.comments.length})`}
                      onClick={() => handleToggleComments(post.id)}
                    >
                      <CommentIcon size={15} />
                      <span>{post.comments.length}</span>
                    </button>

                    <button
                      type="button"
                      className={`commons-action-btn${isCopied ? ' is-copied' : ''}`}
                      aria-label="Share post"
                      onClick={() => {
                        void handleShare(post);
                      }}
                    >
                      {isCopied ? <CheckIcon size={14} /> : <ShareIcon size={15} />}
                      <span>{isCopied ? 'Copied' : 'Share'}</span>
                    </button>

                    {canDelete && !isConfirmingDelete && (
                      <button
                        type="button"
                        className="commons-action-btn is-danger"
                        aria-label="Delete post"
                        onClick={() => setConfirmDeletePostId(post.id)}
                      >
                        <TrashIcon size={15} />
                        <span>{isTeacherView ? 'Remove' : 'Delete'}</span>
                      </button>
                    )}

                    {canDelete && isConfirmingDelete && (
                      <div className="commons-confirm-inline" role="group" aria-label="Confirm post deletion">
                        <span>Remove?</span>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            void handleDeletePost(post.id);
                          }}
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setConfirmDeletePostId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    )}

                    <span className="commons-views" aria-label={`${post.viewedBy.length} views`}>
                      <EyeIcon size={15} />
                      <span>{post.viewedBy.length}</span>
                    </span>
                  </div>

                  {expanded && (
                    <div className="commons-thread">
                      {post.comments.map((comment) => {
                        const canDeleteReply = canModerateWritingItem(
                          actorRole,
                          actorId,
                          comment.authorId,
                        );
                        const replyKey = `${post.id}:${comment.id}`;
                        const confirmingReply = confirmDeleteCommentKey === replyKey;
                        return (
                          <div key={comment.id} className="commons-comment">
                            <div className="commons-comment-head">
                              <strong>{comment.authorName}</strong>
                              {comment.authorRole !== 'student' && (
                                <span className="commons-role-tag">{comment.authorRole}</span>
                              )}
                              <span>{formatRelativeAge(comment.createdAt, nowMs)}</span>
                              {canDeleteReply && !confirmingReply && (
                                <button
                                  type="button"
                                  className="commons-comment-delete"
                                  onClick={() => setConfirmDeleteCommentKey(replyKey)}
                                >
                                  Remove
                                </button>
                              )}
                              {canDeleteReply && confirmingReply && (
                                <span className="commons-confirm-inline" style={{ marginLeft: 'auto' }}>
                                  <button
                                    type="button"
                                    className="commons-comment-delete"
                                    onClick={() => {
                                      void handleDeleteComment(post.id, comment.id);
                                    }}
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    className="commons-comment-delete"
                                    onClick={() => setConfirmDeleteCommentKey(null)}
                                  >
                                    Cancel
                                  </button>
                                </span>
                              )}
                            </div>
                            <p className="commons-comment-body">{comment.body}</p>
                          </div>
                        );
                      })}

                      <form
                        className="commons-reply-form"
                        onSubmit={(e) => {
                          void handleAddComment(post.id, e);
                        }}
                      >
                        <label htmlFor={`reply-${post.id}`} className="visually-hidden">
                          Write a reply
                        </label>
                        <input
                          id={`reply-${post.id}`}
                          type="text"
                          className="commons-reply-input"
                          placeholder="Add a reply..."
                          maxLength={COMMENT_MAX}
                          value={replyDrafts[post.id] ?? ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                        />
                        <button type="submit" className="btn btn-secondary btn-sm">
                          Reply
                        </button>
                      </form>
                      {replyErrors[post.id] && (
                        <p className="alert-inline-error" role="alert" style={{ margin: 0 }}>
                          {replyErrors[post.id]}
                        </p>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>

        <aside className="commons-rail" aria-label="Community highlights">
          <div className="commons-rail-section">
            <h2 className="commons-rail-title">Top Engagers</h2>
            {topEngagers.length === 0 ? (
              <p className="muted-copy" style={{ margin: 0, fontSize: '0.84rem' }}>
                Rankings appear once writers post and react this week.
              </p>
            ) : (
              <ol className="commons-engager-list">
                {topEngagers.map((person, idx) => (
                  <li key={person.authorId} className="commons-engager-row">
                    <span className="commons-engager-id">
                      <span className="commons-engager-rank">0{idx + 1}</span>
                      <span className="commons-engager-name">{person.authorName}</span>
                    </span>
                    <span className="commons-engager-stats">
                      {person.likesReceived} {person.likesReceived === 1 ? 'like' : 'likes'} · {person.postsCount} {person.postsCount === 1 ? 'post' : 'posts'}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="commons-rail-section">
            <h2 className="commons-rail-title">House Rules</h2>
            <ul className="commons-rules-list">
              <li>3 posts per writer each rolling 7 days.</li>
              <li>Every post deletes automatically after 7 days.</li>
              <li>Keep it thoughtful. Teachers can remove posts or replies.</li>
            </ul>
          </div>
        </aside>
      </div>
    </section>
  );

  if (!standalone) return content;

  return (
    <div className="commons-shell">
      <header className="commons-shell-topbar">
        <div className="commons-shell-topbar-inner">
          {onBack ? (
            <button
              type="button"
              className="commons-back-btn"
              onClick={() => {
                playSound('click');
                onBack();
              }}
            >
              <ArrowLeftIcon size={15} />
              <span>{isTeacherView ? 'Back to Dashboard' : 'Back to Arena'}</span>
            </button>
          ) : (
            <span />
          )}

          <div className="commons-header-actions">
            <span
              className={`commons-quota-pill${quota.remaining === 0 ? ' is-empty' : ''}`}
              aria-live="polite"
            >
              {quota.remaining > 0
                ? `${quota.remaining}/${quota.limit} posts left`
                : `0 left · opens in ${nextSlotLabel ?? '7d'}`}
            </span>
            <button
              type="button"
              className="btn btn-primary commons-write-btn"
              disabled={quota.remaining <= 0 && !composerOpen}
              onClick={() => {
                playSound('select');
                setComposerError(null);
                setComposerOpen((prev) => !prev);
              }}
            >
              {composerOpen ? 'Close' : isTeacherView ? 'Post Prompt' : 'Write Post'}
            </button>
          </div>
        </div>
      </header>

      <main className="commons-shell-main">{content}</main>
    </div>
  );
}
