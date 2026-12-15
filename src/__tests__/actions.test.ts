import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialState } from '../data/seedBank';
import {
  buildAccessCredential,
  DEMO_STUDENT_ID,
  DEMO_TEACHER_ID,
  resolveAccessCredential,
} from '../domain/accessIds';
import {
  addAccessCredential,
  addQuestionsToBank,
  recordAssessmentSubmission,
  removeAccessCredential,
  updateQuestionInBank,
} from '../domain/actions';
import { loadSession, saveSession, SESSION_STORAGE_KEY } from '../domain/storage';
import type { Question, UserSession } from '../types/domain';

describe('Question Bank Edit Action & Session Storage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('updates a seed question in place, preserves id/source/createdAt, and leaves MistakeRecord history intact', () => {
    const base = createInitialState();
    const targetIndex = base.bank.findIndex((q) => q.id === 'gram-e-01');
    expect(targetIndex).toBeGreaterThanOrEqual(0);
    const original = base.bank[targetIndex];

    const sub = recordAssessmentSubmission(base, {
      assignmentId: 'assign-core',
      assignmentTitle: 'Core Check',
      startedAt: '2026-03-01T10:00:00.000Z',
      items: [{ sectionNumber: 1, question: original }],
      answers: { [original.id]: ((original.correctIndex + 1) % 4) as 0 | 1 | 2 | 3 },
    });

    const edited: Question = {
      ...original,
      prompt: 'Updated grammar prompt for seed question.',
      options: ['Choice 1', 'Choice 2', 'Choice 3', 'Choice 4'],
      correctIndex: 2,
      explanation: 'Updated explanation for future attempts.',
      source: 'teacher',
      createdAt: '2099-01-01T00:00:00.000Z',
    };

    const next = updateQuestionInBank(sub.nextState, edited);
    expect(next.bank).toHaveLength(sub.nextState.bank.length);
    const updated = next.bank[targetIndex];
    expect(updated.id).toBe(original.id);
    expect(updated.source).toBe('seed');
    expect(updated.createdAt).toBe(original.createdAt);
    expect(updated.prompt).toBe('Updated grammar prompt for seed question.');
    expect(updated.correctIndex).toBe(2);

    expect(next.mistakes[0].prompt).toBe(original.prompt);
    expect(next.mistakes[0].correctIndex).toBe(original.correctIndex);
  });

  it('updates a teacher question and strips stale skill-specific media fields when skill changes', () => {
    const base = createInitialState();
    const teacherListening: Question = {
      id: 'teacher-q-custom-1',
      skill: 'listening',
      difficulty: 'medium',
      prompt: 'What was the speaker summarizing?',
      options: ['Option A', 'Option B', 'Option C', 'Option D'],
      correctIndex: 1,
      explanation: 'Listen to the opening thesis.',
      source: 'teacher',
      createdAt: '2026-03-01T09:00:00.000Z',
      youtube: {
        url: 'https://www.youtube.com/watch?v=XakoA2D0Okw',
        videoId: 'XakoA2D0Okw',
        title: 'Listening Clip',
        channel: 'TED-Ed',
      },
    };

    const withTeacher = addQuestionsToBank(base, [teacherListening]);
    const switchedToReading = updateQuestionInBank(withTeacher, {
      ...teacherListening,
      skill: 'reading',
      difficulty: 'hard',
      passageId: 'teacher-pass-1',
      passage: {
        id: 'teacher-pass-1',
        title: 'Printing History',
        topic: 'History',
        paragraphs: ['Movable type reshaped literacy across cities.'],
      },
    });

    const readingResult = switchedToReading.bank[0];
    expect(readingResult.skill).toBe('reading');
    expect(readingResult.difficulty).toBe('hard');
    expect(readingResult.youtube).toBeUndefined();
    expect(readingResult.passage?.title).toBe('Printing History');
    expect(readingResult.source).toBe('teacher');
    expect(readingResult.createdAt).toBe('2026-03-01T09:00:00.000Z');

    const switchedToGrammar = updateQuestionInBank(switchedToReading, {
      ...readingResult,
      skill: 'grammar',
    });

    const grammarResult = switchedToGrammar.bank[0];
    expect(grammarResult.skill).toBe('grammar');
    expect(grammarResult.passage).toBeUndefined();
    expect(grammarResult.passageId).toBeUndefined();
    expect(grammarResult.youtube).toBeUndefined();
  });

  it('returns state unchanged when updateQuestionInBank cannot find the question id', () => {
    const base = createInitialState();
    const missing: Question = {
      ...base.bank[0],
      id: 'non-existent-id',
      prompt: 'Should not be added.',
    };

    const next = updateQuestionInBank(base, missing);
    expect(next).toBe(base);
  });

  it('saves, loads, and clears UserSession cleanly', () => {
    expect(loadSession()).toBeNull();

    const studentSession: UserSession = {
      role: 'student',
      displayName: 'Demo Student',
      handle: '@student',
      signedInAt: '2026-03-01T12:00:00.000Z',
    };
    expect(saveSession(studentSession)).toBeNull();
    expect(loadSession()).toEqual(studentSession);

    const teacherSession: UserSession = {
      role: 'teacher',
      displayName: 'Demo Teacher',
      handle: '@teacher',
      signedInAt: '2026-03-01T12:05:00.000Z',
    };
    expect(saveSession(teacherSession)).toBeNull();
    expect(loadSession()).toEqual(teacherSession);

    expect(saveSession(null)).toBeNull();
    expect(loadSession()).toBeNull();
  });

  it('falls back to null when stored session data is malformed or invalid', () => {
    window.localStorage.setItem(SESSION_STORAGE_KEY, '{not-valid-json');
    expect(loadSession()).toBeNull();

    window.localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ role: 'admin', displayName: 'Invalid', handle: '@admin' }),
    );
    expect(loadSession()).toBeNull();

    window.localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ role: 'student', displayName: '   ', handle: '@student' }),
    );
    expect(loadSession()).toBeNull();

    window.localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ role: 'teacher', displayName: 'Teacher', handle: '' }),
    );
    expect(loadSession()).toBeNull();
  });

  it('returns an error message when saveSession encounters a storage failure', () => {
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    const err = saveSession({
      role: 'student',
      displayName: 'Demo Student',
      handle: '@student',
      signedInAt: '2026-03-01T12:00:00.000Z',
    });

    expect(err).toContain('Unable to persist sign-in session');
    setItemSpy.mockRestore();
  });

  it('resolves demo Student and Teacher IDs, issues unique role-prefixed IDs, and protects demo IDs from revocation', () => {
    const base = createInitialState();

    const demoStudent = resolveAccessCredential(base.accessIds, `  ${DEMO_STUDENT_ID.toLowerCase()}  `);
    const demoTeacher = resolveAccessCredential(base.accessIds, DEMO_TEACHER_ID);
    expect(demoStudent?.role).toBe('student');
    expect(demoTeacher?.role).toBe('teacher');
    expect(resolveAccessCredential(base.accessIds, 'UNKNOWN-1')).toBeNull();

    const badPrefix = buildAccessCredential(base.accessIds, 'teacher', { customId: 'STU-9999' });
    expect('error' in badPrefix).toBe(true);

    const created = buildAccessCredential(base.accessIds, 'teacher', {
      customId: 'TCH-2025',
      label: 'Prof. Kim',
    });
    expect('credential' in created).toBe(true);
    if ('credential' in created) {
      const added = addAccessCredential(base, created.credential);
      expect(resolveAccessCredential(added.accessIds, 'tch-2025')?.role).toBe('teacher');

      const protectedDemo = removeAccessCredential(added, DEMO_TEACHER_ID);
      expect(protectedDemo.accessIds).toHaveLength(added.accessIds.length);

      const revoked = removeAccessCredential(added, 'TCH-2025');
      expect(resolveAccessCredential(revoked.accessIds, 'TCH-2025')).toBeNull();
    }
  });
});
