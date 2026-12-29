import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HeaderNav } from '../components/HeaderNav';
import { WritingCommonsView } from '../components/WritingCommonsView';
import {
  addWritingComment,
  computeTopEngagers,
  createWritingPost,
  deleteWritingComment,
  deleteWritingPost,
  getWeeklyPostQuota,
  loadWritingPosts,
  MAX_POSTS_PER_WEEK,
  recordWritingPostView,
  sortWritingPosts,
  toggleLikeWritingPost,
  WRITING_FEED_STORAGE_KEY,
  WRITING_POST_TTL_MS,
} from '../domain/writingFeed';
import type { UserSession } from '../types/domain';

const STUDENT_A: UserSession = {
  role: 'student',
  accessId: 'STU-00001-1-1',
  instituteId: '00001',
  teacherCode: '1',
  displayName: 'Aarav Rao',
  signedInAt: '2026-12-28T00:00:00.000Z',
};

const TEACHER_A: UserSession = {
  role: 'teacher',
  accessId: 'TCH-00001-1',
  instituteId: '00001',
  teacherCode: '1',
  displayName: 'Prof. Mehta',
  signedInAt: '2026-12-28T00:00:00.000Z',
};

describe('Writing Commons domain and UI', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('auto-expires posts older than 7 days and enforces 3 posts per week per author', () => {
    const baseNow = 1_800_000_000_000;
    const oldCreatedAt = baseNow - WRITING_POST_TTL_MS - 1_000;

    window.localStorage.setItem(
      WRITING_FEED_STORAGE_KEY,
      JSON.stringify([
        {
          id: 'expired-1',
          authorId: 'STU-00001-1-1',
          authorName: 'Aarav Rao',
          authorRole: 'student',
          topic: 'Reflection',
          body: 'This old reflection should be removed automatically.',
          createdAt: oldCreatedAt,
          likedBy: [],
          viewedBy: ['STU-00001-1-1'],
          comments: [],
        },
      ]),
    );

    expect(loadWritingPosts(baseNow)).toHaveLength(0);

    for (let i = 0; i < MAX_POSTS_PER_WEEK; i += 1) {
      const created = createWritingPost({
        authorId: 'STU-00001-1-1',
        authorName: 'Aarav Rao',
        authorRole: 'student',
        topic: 'Reflection',
        body: `Thoughtful writing sample number ${i + 1} for this week.`,
        now: baseNow + i * 1000,
      });
      expect(created.ok).toBe(true);
    }

    const fourth = createWritingPost({
      authorId: 'STU-00001-1-1',
      authorName: 'Aarav Rao',
      authorRole: 'student',
      topic: 'Argument',
      body: 'Fourth post should be blocked by the weekly cap.',
      now: baseNow + 5000,
    });
    expect(fourth.ok).toBe(false);
    expect(getWeeklyPostQuota(loadWritingPosts(baseNow + 5000), 'STU-00001-1-1', baseNow + 5000).remaining).toBe(0);
  });

  it('tracks likes, deduplicated views, comments, top sorting, Top Engagers, and teacher moderation', () => {
    const now = 1_800_000_000_000;
    const p1 = createWritingPost({
      authorId: 'STU-1',
      authorName: 'Riya',
      authorRole: 'student',
      topic: 'Story',
      body: 'A morning train taught me how silence sounds when snow slows everything.',
      now,
    });
    const p2 = createWritingPost({
      authorId: 'STU-2',
      authorName: 'Kabir',
      authorRole: 'student',
      topic: 'Argument',
      body: 'Short handwritten notes beat ten unread tabs during exam revision.',
      now: now + 5000,
    });
    expect(p1.ok && p2.ok).toBe(true);
    if (!p1.ok || !p2.ok) return;

    toggleLikeWritingPost(p1.post.id, 'STU-2', now + 6000);
    toggleLikeWritingPost(p1.post.id, 'STU-3', now + 7000);
    recordWritingPostView(p1.post.id, 'STU-2', now + 7500);
    recordWritingPostView(p1.post.id, 'STU-2', now + 7600);
    const replied = addWritingComment({
      postId: p1.post.id,
      authorId: 'STU-2',
      authorName: 'Kabir',
      authorRole: 'student',
      body: 'Strong imagery in that first line.',
      now: now + 8000,
    });
    expect(replied.ok).toBe(true);

    const fresh = loadWritingPosts(now + 9000);
    const target = fresh.find((p) => p.id === p1.post.id)!;
    expect(target.likedBy).toHaveLength(2);
    expect(target.viewedBy).toEqual(['STU-1', 'STU-2']);
    expect(sortWritingPosts(fresh, 'top')[0].id).toBe(p1.post.id);
    expect(sortWritingPosts(fresh, 'new')[0].id).toBe(p2.post.id);
    expect(computeTopEngagers(fresh)[0].authorName).toBe('Riya');

    // Another student cannot delete Riya's post
    const denied = deleteWritingPost({
      postId: p1.post.id,
      actorId: 'STU-2',
      actorRole: 'student',
      now: now + 10_000,
    });
    expect(denied.ok).toBe(false);

    // Teacher can remove comments and posts cleanly
    const delComment = deleteWritingComment({
      postId: p1.post.id,
      commentId: target.comments[0].id,
      actorId: 'TCH-00001-1',
      actorRole: 'teacher',
      now: now + 10_100,
    });
    expect(delComment.ok).toBe(true);
    const delPost = deleteWritingPost({
      postId: p1.post.id,
      actorId: 'TCH-00001-1',
      actorRole: 'teacher',
      now: now + 10_200,
    });
    expect(delPost.ok).toBe(true);
    expect(loadWritingPosts(now + 10_300)).toHaveLength(1);
  });

  it('uses silent student-writing-response id for students and renders Community tab for teachers', async () => {
    const onBack = vi.fn();
    const { rerender } = render(
      <WritingCommonsView session={STUDENT_A} mode="student" standalone onBack={onBack} />,
    );

    expect(document.querySelector('.commons-shell')).not.toBeNull();
    expect(screen.getByRole('button', { name: /Back to Arena/i })).toBeInTheDocument();
    expect(screen.getByText(/No posts yet this week/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Write Post/i }));
    const textarea = screen.getByRole('textbox', { name: /Write your public post/i });
    expect(textarea).toHaveAttribute('id', 'student-writing-response');

    fireEvent.change(textarea, {
      target: { value: 'Clear sentences respect the reader more than ornate vocabulary ever could.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Publish Post/i }));
    await waitFor(() => {
      expect(screen.getByText(/Clear sentences respect the reader/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/2\/3 posts left/i)).toBeInTheDocument();

    // Teacher view shows Remove button for moderation
    rerender(<WritingCommonsView session={TEACHER_A} mode="teacher" />);
    expect(screen.getByText(/Community Moderation/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Delete post/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm/i }));
    await waitFor(() => {
      expect(screen.getByText(/No posts yet this week/i)).toBeInTheDocument();
    });

    // HeaderNav includes Community tab for teachers
    const onSelectTeacherTab = vi.fn();
    render(
      <HeaderNav
        session={TEACHER_A}
        studentTab="home"
        teacherTab="community"
        unresolvedMistakeCount={0}
        reminderCount={0}
        teacherBankCount={0}
        isTesting={false}
        searchQuery=""
        onSearchChange={vi.fn()}
        onSelectStudentTab={vi.fn()}
        onSelectTeacherTab={onSelectTeacherTab}
        onOpenReminders={vi.fn()}
        onOpenProfile={vi.fn()}
        onExitTest={vi.fn()}
        onSignOut={vi.fn()}
      />,
    );
    const communityBtn = screen.getByRole('button', { name: /Community/i });
    expect(communityBtn).toHaveAttribute('aria-current', 'page');
    fireEvent.click(communityBtn);
    expect(onSelectTeacherTab).toHaveBeenCalledWith('community');
  });
});
