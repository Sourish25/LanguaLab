import { describe, expect, it } from 'vitest';
import { createInitialState } from '../data/seedBank';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  diffAddedWorkspaceIds,
  diffDeletedWorkspaceIds,
  MAX_TOMBSTONES_PER_COLLECTION,
  mergeTombstones,
  mergeWorkspaceStates,
  packWorkspaceSnapshotEnvelope,
  stripWorkspaceSecrets,
  subtractTombstones,
  unpackWorkspaceSnapshot,
} from '../lib/syncMerge';
import type {
  Assignment,
  LanguaLabState,
  MistakeRecord,
  Question,
  SpeakingAttempt,
  StudentTeacherMessage,
  TestAttempt,
  WritingSubmission,
} from '../types/domain';

function makeAttempt(overrides: Partial<TestAttempt>): TestAttempt {
  return {
    id: 'att-default',
    assignmentId: 'asn-1',
    assignmentTitle: 'Diagnostic 1',
    studentId: 'STU-00001-1-1',
    studentName: 'Demo Student',
    startedAt: '2026-12-01T10:00:00.000Z',
    completedAt: '2026-12-01T10:05:00.000Z',
    totalQuestions: 3,
    correctCount: 2,
    wrongCount: 1,
    questionIds: ['q1', 'q2', 'q3'],
    wrongQuestionIds: ['q3'],
    sectionSummaries: [],
    ...overrides,
  };
}

function makeMistake(overrides: Partial<MistakeRecord>): MistakeRecord {
  return {
    id: 'mst-1',
    questionId: 'q-1',
    skill: 'grammar',
    difficulty: 'easy',
    sectionNumber: 1,
    assignmentId: 'asn-1',
    assignmentTitle: 'Diagnostic 1',
    studentId: 'STU-00001-1-1',
    prompt: 'She ___ to school daily.',
    options: ['go', 'goes', 'going', 'gone'],
    correctIndex: 1,
    lastWrongIndex: 0,
    explanation: 'Third-person singular takes -es.',
    attemptCount: 1,
    status: 'unresolved',
    createdAt: '2026-12-01T10:05:00.000Z',
    updatedAt: '2026-12-01T10:05:00.000Z',
    ...overrides,
  };
}

function makeAssignment(overrides: Partial<Assignment>): Assignment {
  return {
    id: 'asn-custom-1',
    title: 'Grammar Quiz',
    description: 'Practice tenses',
    skills: ['grammar'],
    sections: [{ sectionNumber: 1, label: 'Easy', difficulty: 'easy', questionCount: 3 }],
    createdBy: 'teacher',
    teacherId: 'TCH-00001-1',
    teacherName: 'Demo Teacher',
    createdAt: '2026-12-01T09:00:00.000Z',
    preventRepeat: true,
    ...overrides,
  };
}

function makeQuestion(overrides: Partial<Question>): Question {
  return {
    id: 'q-custom-1',
    skill: 'grammar',
    difficulty: 'easy',
    topic: 'Tenses',
    prompt: 'Choose the right verb.',
    options: ['am', 'is', 'are', 'be'],
    correctIndex: 1,
    explanation: 'Singular subject takes is.',
    source: 'teacher',
    createdAt: '2026-12-01T09:00:00.000Z',
    ...overrides,
  };
}

function makeMessage(overrides: Partial<StudentTeacherMessage>): StudentTeacherMessage {
  return {
    id: 'msg-1',
    studentId: 'STU-00001-1-1',
    studentName: 'Demo Student',
    teacherId: 'TCH-00001-1',
    teacherName: 'Demo Teacher',
    kind: 'announcement',
    message: 'New quiz posted.',
    createdAt: '2026-12-01T09:00:00.000Z',
    ...overrides,
  };
}

function makeWritingSubmission(overrides: Partial<WritingSubmission>): WritingSubmission {
  return {
    id: 'ws-1',
    promptId: 'wp-1',
    topic: 'Sleep Hygiene',
    minWords: 50,
    maxWords: 150,
    studentId: 'STU-00001-1-1',
    studentName: 'Demo Student',
    responseText: 'Consistent sleep supports focus and memory.',
    wordCount: 6,
    timeSpentMs: 30_000,
    submittedAt: '2026-12-01T10:10:00.000Z',
    ...overrides,
  };
}

function makeSpeakingAttempt(overrides: Partial<SpeakingAttempt>): SpeakingAttempt {
  return {
    id: 'sp-1',
    paragraphId: 'par-1',
    title: 'Sleep Science',
    topic: 'Articulation',
    targetParagraph: 'Consistent sleep schedules strengthen memory retention.',
    spokenTranscript: 'Consistent sleep schedules strengthen memory retention.',
    targetWordCount: 6,
    matchedWordCount: 6,
    accuracyPercent: 100,
    durationMs: 4000,
    wordsPerMinute: 90,
    recognitionUsed: true,
    studentId: 'STU-00001-1-1',
    studentName: 'Demo Student',
    submittedAt: '2026-12-01T10:12:00.000Z',
    ...overrides,
  };
}

describe('syncMerge and Supabase test-env guard', () => {
  it('keeps Supabase completely disabled in test mode', () => {
    expect(isSupabaseConfigured).toBe(false);
    expect(supabase).toBeNull();
  });

  it('merges concurrent submissions from two students without losing either', () => {
    const base = createInitialState();
    const local: LanguaLabState = {
      ...base,
      attempts: [
        makeAttempt({
          id: 'att-stu-1',
          studentId: 'STU-00001-1-1',
          completedAt: '2026-12-01T10:05:00.000Z',
        }),
      ],
      writingSubmissions: [makeWritingSubmission({ id: 'ws-stu-1', studentId: 'STU-00001-1-1' })],
      speakingAttempts: [makeSpeakingAttempt({ id: 'sp-stu-1', studentId: 'STU-00001-1-1' })],
      seenQuestionIdsByStudent: { 'stu-00001-1-1': ['q1', 'q2'] },
      integrityBlockedByStudent: { 'STU-00001-1-1': 2 },
      focusLossByStudent: { 'STU-00001-1-1': 1 },
      integrityBlockedCount: 2,
      skillStatsByStudent: {
        'stu-00001-1-1': {
          ...base.skillStats,
          grammar: {
            answeredIds: ['q1', 'q2'],
            correctIds: ['q1'],
            weightedPointsEarned: 1,
            weightedPointsPossible: 2,
          },
        },
      },
    };

    const remote: LanguaLabState = {
      ...base,
      attempts: [
        makeAttempt({
          id: 'att-stu-2',
          studentId: 'STU-00001-1-2',
          completedAt: '2026-12-01T10:06:00.000Z',
        }),
      ],
      writingSubmissions: [makeWritingSubmission({ id: 'ws-stu-2', studentId: 'STU-00001-1-2' })],
      speakingAttempts: [makeSpeakingAttempt({ id: 'sp-stu-2', studentId: 'STU-00001-1-2' })],
      seenQuestionIdsByStudent: {
        'STU-00001-1-1': ['q2', 'q3'],
        'STU-00001-1-2': ['q4'],
      },
      integrityBlockedByStudent: { 'STU-00001-1-1': 1, 'STU-00001-1-2': 3 },
      focusLossByStudent: { 'STU-00001-1-1': 4, 'STU-00001-1-2': 2 },
      integrityBlockedCount: 3,
      skillStatsByStudent: {
        'STU-00001-1-1': {
          ...base.skillStats,
          grammar: {
            answeredIds: ['q2', 'q3'],
            correctIds: ['q2', 'q3'],
            weightedPointsEarned: 2,
            weightedPointsPossible: 2,
          },
        },
        'STU-00001-1-2': {
          ...base.skillStats,
          reading: {
            answeredIds: ['r1'],
            correctIds: ['r1'],
            weightedPointsEarned: 3,
            weightedPointsPossible: 3,
          },
        },
      },
    };

    const merged = mergeWorkspaceStates(local, remote);
    expect(merged.attempts.map((a) => a.id)).toEqual(['att-stu-1', 'att-stu-2']);
    expect(merged.writingSubmissions.map((w) => w.id).sort()).toEqual(['ws-stu-1', 'ws-stu-2']);
    expect(merged.speakingAttempts.map((s) => s.id).sort()).toEqual(['sp-stu-1', 'sp-stu-2']);
    expect(merged.seenQuestionIdsByStudent?.['STU-00001-1-1']).toEqual(['q1', 'q2', 'q3']);
    expect(merged.seenQuestionIdsByStudent?.['STU-00001-1-2']).toEqual(['q4']);
    expect(merged.integrityBlockedCount).toBe(3);
    expect(merged.integrityBlockedByStudent).toEqual({ 'STU-00001-1-1': 2, 'STU-00001-1-2': 3 });
    expect(merged.focusLossByStudent).toEqual({ 'STU-00001-1-1': 4, 'STU-00001-1-2': 2 });
    expect(merged.skillStatsByStudent?.['STU-00001-1-1'].grammar).toEqual({
      answeredIds: ['q1', 'q2', 'q3'],
      correctIds: ['q1', 'q2', 'q3'],
      weightedPointsEarned: 3,
      weightedPointsPossible: 3,
    });
    expect(merged.skillStatsByStudent?.['STU-00001-1-2'].reading.correctIds).toEqual(['r1']);
  });

  it('resolves teacher assignment + student attempt race and preserves 3-way dueDate edits', () => {
    const base = createInitialState();
    const sharedAssignment = makeAssignment({ id: 'asn-shared', dueDate: undefined });
    const baseWithShared: LanguaLabState = { ...base, assignments: [sharedAssignment] };

    const teacherRemote: LanguaLabState = {
      ...baseWithShared,
      assignments: [
        makeAssignment({
          id: 'asn-shared',
          dueDate: '2026-12-31T23:59:00.000Z',
        }),
        makeAssignment({
          id: 'asn-new-by-teacher',
          title: 'Week 2 Quiz',
          createdAt: '2026-12-02T09:00:00.000Z',
        }),
      ],
      teacherMessages: [makeMessage({ id: 'msg-announce' })],
    };

    const studentLocal: LanguaLabState = {
      ...baseWithShared,
      attempts: [makeAttempt({ id: 'att-race-1' })],
    };

    const merged = mergeWorkspaceStates(studentLocal, teacherRemote, { base: baseWithShared });
    expect(merged.attempts.map((a) => a.id)).toEqual(['att-race-1']);
    expect(merged.assignments.map((a) => a.id)).toEqual(['asn-new-by-teacher', 'asn-shared']);
    expect(merged.assignments.find((a) => a.id === 'asn-shared')?.dueDate).toBe(
      '2026-12-31T23:59:00.000Z',
    );
    expect(merged.teacherMessages.map((m) => m.id)).toEqual(['msg-announce']);
  });

  it('ensures cleared mistake beats unresolved even if unresolved has a newer updatedAt', () => {
    const base = createInitialState();
    const local: LanguaLabState = {
      ...base,
      mistakes: [
        makeMistake({
          id: 'mst-race',
          status: 'unresolved',
          attemptCount: 3,
          updatedAt: '2026-12-05T12:00:00.000Z',
          wrongSelections: [0, 2],
        }),
      ],
    };
    const remote: LanguaLabState = {
      ...base,
      mistakes: [
        makeMistake({
          id: 'mst-race',
          status: 'cleared',
          attemptCount: 2,
          updatedAt: '2026-12-05T10:00:00.000Z',
          clearedAt: '2026-12-05T10:00:00.000Z',
          wrongSelections: [0, 3],
        }),
      ],
    };

    const merged = mergeWorkspaceStates(local, remote);
    expect(merged.mistakes).toHaveLength(1);
    expect(merged.mistakes[0].status).toBe('cleared');
    expect(merged.mistakes[0].clearedAt).toBe('2026-12-05T10:00:00.000Z');
    expect(merged.mistakes[0].attemptCount).toBe(3);
    expect(merged.mistakes[0].wrongSelections).toEqual([0, 3, 2]);
  });

  it('preserves message readAt and submission teacher reviews/AI feedback across conflict', () => {
    const base = createInitialState();
    const local: LanguaLabState = {
      ...base,
      teacherMessages: [makeMessage({ id: 'm1', readAt: '2026-12-01T11:00:00.000Z' })],
      writingSubmissions: [
        makeWritingSubmission({
          id: 'ws-rev',
          aiScore: 84,
          aiFeedback: {
            overallScore: 84,
            grammarScore: 85,
            vocabularyScore: 82,
            coherenceScore: 85,
            relevanceScore: 84,
            summary: 'Clear structure.',
            strengths: ['Concise'],
            improvements: ['Add example'],
            corrections: [],
            checkedAt: '2026-12-01T11:05:00.000Z',
          },
        }),
      ],
      speakingAttempts: [makeSpeakingAttempt({ id: 'sp-rev' })],
    };
    const remote: LanguaLabState = {
      ...base,
      teacherMessages: [makeMessage({ id: 'm1', readAt: undefined })],
      writingSubmissions: [
        makeWritingSubmission({
          id: 'ws-rev',
          teacherFeedback: 'Great thesis sentence.',
          reviewedAt: '2026-12-01T12:00:00.000Z',
        }),
      ],
      speakingAttempts: [
        makeSpeakingAttempt({
          id: 'sp-rev',
          teacherFeedback: 'Steady pacing.',
          reviewedAt: '2026-12-01T12:05:00.000Z',
        }),
      ],
    };

    const merged = mergeWorkspaceStates(local, remote);
    expect(merged.teacherMessages[0].readAt).toBe('2026-12-01T11:00:00.000Z');
    expect(merged.writingSubmissions[0].teacherFeedback).toBe('Great thesis sentence.');
    expect(merged.writingSubmissions[0].reviewedAt).toBe('2026-12-01T12:00:00.000Z');
    expect(merged.writingSubmissions[0].aiScore).toBe(84);
    expect(merged.writingSubmissions[0].aiFeedback?.overallScore).toBe(84);
    expect(merged.speakingAttempts[0].teacherFeedback).toBe('Steady pacing.');
    expect(merged.speakingAttempts[0].reviewedAt).toBe('2026-12-01T12:05:00.000Z');
  });

  it('lets tombstone deletions win over stale copies in local or remote across all tracked collections', () => {
    const base = createInitialState();
    const local: LanguaLabState = {
      ...base,
      bank: [makeQuestion({ id: 'q-del' }), makeQuestion({ id: 'q-keep' })],
      assignments: [makeAssignment({ id: 'asn-del' }), makeAssignment({ id: 'asn-keep' })],
      accessIds: [
        ...base.accessIds,
        {
          id: 'STU-00001-1-99',
          role: 'student',
          instituteId: '00001',
          teacherCode: '1',
          studentCode: '99',
          assignedTeacherId: 'TCH-00001-1',
          label: 'Revoked Student',
          passwordHash: 'sha256:salt:secret',
          createdAt: '2026-12-01T08:00:00.000Z',
        },
      ],
      teacherMessages: [makeMessage({ id: 'msg-del' }), makeMessage({ id: 'msg-keep' })],
      writingPrompts: [
        {
          id: 'wp-del',
          topic: 'Deleted',
          instructions: 'None',
          minWords: 20,
          maxWords: 50,
          createdBy: 'teacher',
          createdAt: '2026-12-01T08:00:00.000Z',
        },
      ],
      speakingParagraphs: [
        {
          id: 'sp-del',
          title: 'Deleted',
          topic: 'Articulation',
          paragraph: 'Old paragraph.',
          createdBy: 'teacher',
          createdAt: '2026-12-01T08:00:00.000Z',
        },
      ],
      progressionDeadlines: [
        {
          id: 'dl-del',
          teacherId: 'TCH-00001-1',
          skill: 'grammar',
          dueDate: '2026-12-20',
          updatedAt: '2026-12-01T08:00:00.000Z',
        },
      ],
    };

    const remote: LanguaLabState = {
      ...base,
      bank: [makeQuestion({ id: 'q-del' })],
      assignments: [makeAssignment({ id: 'asn-del' })],
      accessIds: [
        ...base.accessIds,
        {
          id: 'stu-00001-1-99',
          role: 'student',
          instituteId: '00001',
          teacherCode: '1',
          studentCode: '99',
          assignedTeacherId: 'TCH-00001-1',
          label: 'Stale Copy',
          passwordHash: 'sha256:other:secret',
          createdAt: '2026-12-01T08:00:00.000Z',
        },
      ],
      teacherMessages: [makeMessage({ id: 'msg-del' })],
      writingPrompts: local.writingPrompts,
      speakingParagraphs: local.speakingParagraphs,
      progressionDeadlines: local.progressionDeadlines,
    };

    const merged = mergeWorkspaceStates(local, remote, {
      deletedIds: {
        bank: ['q-del'],
        assignments: ['asn-del'],
        accessIds: ['stu-00001-1-99'],
        teacherMessages: ['msg-del'],
        writingPrompts: ['wp-del'],
        speakingParagraphs: ['sp-del'],
        progressionDeadlines: ['dl-del'],
      },
    });

    expect(merged.bank.map((q) => q.id)).toEqual(['q-keep']);
    expect(merged.assignments.map((a) => a.id)).toEqual(['asn-keep']);
    expect(merged.accessIds.some((c) => c.id.toUpperCase() === 'STU-00001-1-99')).toBe(false);
    expect(merged.teacherMessages.map((m) => m.id)).toEqual(['msg-keep']);
    expect(merged.writingPrompts).toEqual([]);
    expect(merged.speakingParagraphs).toEqual([]);
    expect(merged.progressionDeadlines).toEqual([]);
  });

  it('never leaks passwordHash and never overwrites remote accessId label with stale blank', () => {
    const base = createInitialState();
    const local: LanguaLabState = {
      ...base,
      accessIds: [
        {
          id: 'STU-00001-1-1',
          role: 'student',
          instituteId: '00001',
          teacherCode: '1',
          studentCode: '1',
          assignedTeacherId: 'TCH-00001-1',
          label: '   ',
          passwordHash: 'sha256:leak:local',
          createdAt: '2026-12-01T08:00:00.000Z',
        },
        {
          id: 'STU-00001-1-5',
          role: 'student',
          instituteId: '00001',
          teacherCode: '1',
          studentCode: '5',
          assignedTeacherId: 'TCH-00001-1',
          label: 'Student 1-5',
          passwordHash: 'sha256:leak:placeholder',
          createdAt: '2026-12-01T08:00:00.000Z',
        },
      ],
    };

    const remote: LanguaLabState = {
      ...base,
      accessIds: [
        {
          id: 'STU-00001-1-1',
          role: 'student',
          instituteId: '00001',
          teacherCode: '1',
          studentCode: '1',
          assignedTeacherId: 'TCH-00001-1',
          label: 'Aarav Sharma',
          passwordHash: 'sha256:leak:remote',
          createdAt: '2026-12-01T08:00:00.000Z',
        },
        {
          id: 'STU-00001-1-5',
          role: 'student',
          instituteId: '00001',
          teacherCode: '1',
          studentCode: '5',
          assignedTeacherId: 'TCH-00001-1',
          label: 'Meera Iyer',
          passwordHash: 'sha256:leak:remote2',
          createdAt: '2026-12-01T08:00:00.000Z',
        },
      ],
    };

    const merged = mergeWorkspaceStates(local, remote);
    expect(merged.accessIds.find((c) => c.id === 'STU-00001-1-1')?.label).toBe('Aarav Sharma');
    expect(merged.accessIds.find((c) => c.id === 'STU-00001-1-5')?.label).toBe('Meera Iyer');
    expect(merged.accessIds.every((c) => c.passwordHash === '')).toBe(true);

    // Real names starting with "Teacher "/"Student " must not be misclassified as placeholders.
    const namedLocal: LanguaLabState = {
      ...base,
      accessIds: [
        {
          id: 'TCH-00001-3',
          role: 'teacher',
          instituteId: '00001',
          teacherCode: '3',
          label: 'Teacher Priya',
          passwordHash: '',
          createdAt: '2026-12-01T08:00:00.000Z',
        },
        {
          id: 'STU-00001-1-6',
          role: 'student',
          instituteId: '00001',
          teacherCode: '1',
          studentCode: '6',
          assignedTeacherId: 'TCH-00001-1',
          label: 'Student Aarav',
          passwordHash: '',
          createdAt: '2026-12-01T08:00:00.000Z',
        },
      ],
    };
    const namedRemote: LanguaLabState = {
      ...base,
      accessIds: [
        { ...namedLocal.accessIds[0], label: 'Teacher 00001-3' },
        { ...namedLocal.accessIds[1], label: 'Student 1-6' },
      ],
    };
    const namedMerged = mergeWorkspaceStates(namedLocal, namedRemote);
    expect(namedMerged.accessIds.find((c) => c.id === 'TCH-00001-3')?.label).toBe('Teacher Priya');
    expect(namedMerged.accessIds.find((c) => c.id === 'STU-00001-1-6')?.label).toBe('Student Aarav');

    const stripped = stripWorkspaceSecrets(local);
    expect(stripped.accessIds.every((c) => c.passwordHash === '')).toBe(true);

    const envelope = packWorkspaceSnapshotEnvelope(local, {
      version: 4,
      tombstones: { bank: ['q-old'] },
      updatedAt: '2026-12-01T12:00:00.000Z',
    });
    expect(envelope.state.accessIds.every((c) => c.passwordHash === '')).toBe(true);
    expect(JSON.stringify(envelope)).not.toContain('sha256:');
  });

  it('supports backward-compatible snapshot unpacking, diffing, and tombstone capping', () => {
    const base = createInitialState();
    const rawUnpacked = unpackWorkspaceSnapshot(base);
    expect(rawUnpacked.meta.version).toBe(0);
    expect(rawUnpacked.state?.classroomName).toBe(base.classroomName);

    const env = packWorkspaceSnapshotEnvelope(base, {
      version: 7,
      tombstones: { assignments: ['asn-1', 'asn-1'], accessIds: ['stu-00001-1-9'] },
      updatedAt: '2026-12-02T00:00:00.000Z',
    });
    const envUnpacked = unpackWorkspaceSnapshot(env);
    expect(envUnpacked.meta.version).toBe(7);
    expect(envUnpacked.meta.tombstones).toEqual({
      assignments: ['asn-1'],
      accessIds: ['STU-00001-1-9'],
    });

    const next: LanguaLabState = {
      ...base,
      assignments: [makeAssignment({ id: 'asn-added' })],
      bank: base.bank.slice(1),
    };
    const deleted = diffDeletedWorkspaceIds(base, next);
    const added = diffAddedWorkspaceIds(base, next);
    expect(deleted.bank).toEqual([base.bank[0].id]);
    expect(added.assignments).toEqual(['asn-added']);

    const manyIds = Array.from({ length: MAX_TOMBSTONES_PER_COLLECTION + 25 }, (_, i) => `q-${i}`);
    const capped = mergeTombstones({ bank: manyIds }, { bank: ['q-0'] });
    expect(capped.bank?.length).toBe(MAX_TOMBSTONES_PER_COLLECTION);
    expect(capped.bank?.[capped.bank.length - 1]).toBe('q-0');

    expect(subtractTombstones(capped, { bank: ['q-0'] }).bank?.includes('q-0')).toBe(false);
  });

  it('is deterministic and merges live battles, arena sessions, institutes, and topic materials', () => {
    const base = createInitialState();
    const local: LanguaLabState = {
      ...base,
      institutes: [
        {
          id: '00001',
          name: 'LanguaLab Flagship',
          purchasedTeacherSeats: 8,
          purchasedStudentSeats: 50,
          createdAt: '2026-01-15T09:00:00.000Z',
        },
      ],
      topicMaterials: [
        {
          topic: 'Tenses',
          summary: 'Updated guide',
          links: [{ title: 'Video', url: 'https://example.com/v1', kind: 'youtube' }],
          updatedAt: '2026-12-02T10:00:00.000Z',
        },
      ],
      liveBattleHistory: [
        {
          id: 'lb-1',
          roomCode: 'AB12',
          mode: 'code',
          skill: 'grammar',
          studentName: 'Demo Student',
          opponentName: 'Peer',
          opponentIsLivePeer: true,
          playerScore: 4,
          opponentScore: 3,
          totalQuestions: 5,
          playerTotalMs: 12000,
          opponentTotalMs: 14000,
          outcome: 'win',
          completedAt: '2026-12-01T10:00:00.000Z',
        },
      ],
      liveArenaSessions: [
        {
          id: 'la-1',
          section: 'debate',
          title: 'Remote Work',
          detailLabel: 'Pro',
          studentName: 'Demo Student',
          opponentName: 'Bot',
          opponentIsLivePeer: false,
          durationMs: 60000,
          turnsCompleted: 4,
          completed: true,
          completedAt: '2026-12-01T10:00:00.000Z',
        },
      ],
      rewardedLeaderboardCycles: ['2026-W48'],
    };

    const remote: LanguaLabState = {
      ...base,
      institutes: [
        {
          id: '00001',
          name: 'LanguaLab Flagship',
          purchasedTeacherSeats: 5,
          purchasedStudentSeats: 120,
          createdAt: '2026-01-15T09:00:00.000Z',
        },
        {
          id: '00002',
          name: 'North Campus',
          purchasedTeacherSeats: 3,
          purchasedStudentSeats: 30,
          createdAt: '2026-02-01T09:00:00.000Z',
        },
      ],
      topicMaterials: [
        {
          topic: 'tenses',
          summary: 'Old guide',
          links: [{ title: 'Old', url: 'https://example.com/old', kind: 'article' }],
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
      ],
      liveBattleHistory: [
        {
          id: 'lb-2',
          roomCode: 'CD34',
          mode: 'random',
          skill: 'vocabulary',
          studentName: 'Peer',
          opponentName: 'Demo Student',
          opponentIsLivePeer: true,
          playerScore: 5,
          opponentScore: 2,
          totalQuestions: 5,
          playerTotalMs: 10000,
          opponentTotalMs: 13000,
          outcome: 'win',
          completedAt: '2026-12-02T10:00:00.000Z',
        },
      ],
      liveArenaSessions: [
        {
          id: 'la-2',
          section: 'roleplay',
          title: 'Airport',
          detailLabel: 'Traveler',
          studentName: 'Peer',
          opponentName: 'Bot',
          opponentIsLivePeer: false,
          durationMs: 45000,
          turnsCompleted: 3,
          completed: true,
          completedAt: '2026-12-02T10:00:00.000Z',
        },
      ],
      rewardedLeaderboardCycles: ['2026-W48', '2026-W49'],
    };

    const merged = mergeWorkspaceStates(local, remote);
    expect(merged.institutes?.find((i) => i.id === '00001')).toMatchObject({
      purchasedTeacherSeats: 8,
      purchasedStudentSeats: 120,
    });
    expect(merged.institutes?.some((i) => i.id === '00002')).toBe(true);
    expect(merged.topicMaterials.find((t) => t.topic.toLowerCase() === 'tenses')?.summary).toBe(
      'Updated guide',
    );
    expect(merged.liveBattleHistory?.map((b) => b.id)).toEqual(['lb-2', 'lb-1']);
    expect(merged.liveArenaSessions?.map((s) => s.id)).toEqual(['la-2', 'la-1']);
    expect(merged.rewardedLeaderboardCycles).toEqual(['2026-W48', '2026-W49']);
  });

  it('recomputes weightedPointsEarned and weightedPointsPossible accurately on concurrent answers', () => {
    const base = createInitialState();
    const easyQ: Question = {
      id: 'q-wt-easy',
      skill: 'grammar',
      difficulty: 'easy',
      topic: 'Tenses',
      prompt: 'Easy question',
      options: ['A', 'B', 'C', 'D'],
      correctIndex: 0,
      explanation: 'Exp',
      source: 'teacher',
      createdAt: '2026-12-01T10:00:00.000Z',
    };
    const hardQ: Question = {
      id: 'q-wt-hard',
      skill: 'grammar',
      difficulty: 'hard',
      topic: 'Clauses',
      prompt: 'Hard question',
      options: ['A', 'B', 'C', 'D'],
      correctIndex: 2,
      explanation: 'Exp',
      source: 'teacher',
      createdAt: '2026-12-01T10:00:00.000Z',
    };
    const emptyStats = {
      grammar: { answeredIds: [], correctIds: [], weightedPointsEarned: 0, weightedPointsPossible: 0 },
      vocabulary: { answeredIds: [], correctIds: [], weightedPointsEarned: 0, weightedPointsPossible: 0 },
      listening: { answeredIds: [], correctIds: [], weightedPointsEarned: 0, weightedPointsPossible: 0 },
      reading: { answeredIds: [], correctIds: [], weightedPointsEarned: 0, weightedPointsPossible: 0 },
    };
    const local: LanguaLabState = {
      ...base,
      bank: [easyQ, hardQ],
      skillStatsByStudent: {
        'STU-00001-1-1': {
          ...emptyStats,
          grammar: {
            answeredIds: ['q-wt-easy'],
            correctIds: ['q-wt-easy'],
            weightedPointsEarned: 1,
            weightedPointsPossible: 1,
          },
        },
      },
    };
    const remote: LanguaLabState = {
      ...base,
      bank: [easyQ, hardQ],
      skillStatsByStudent: {
        'STU-00001-1-1': {
          ...emptyStats,
          grammar: {
            answeredIds: ['q-wt-hard'],
            correctIds: ['q-wt-hard'],
            weightedPointsEarned: 3,
            weightedPointsPossible: 3,
          },
        },
      },
    };

    const merged = mergeWorkspaceStates(local, remote);
    const grammar = merged.skillStatsByStudent?.['STU-00001-1-1']?.grammar;
    expect(grammar?.answeredIds).toEqual(['q-wt-easy', 'q-wt-hard']);
    expect(grammar?.correctIds).toEqual(['q-wt-easy', 'q-wt-hard']);
    expect(grammar?.weightedPointsPossible).toBe(4);
    expect(grammar?.weightedPointsEarned).toBe(4);
  });

  it('honors resetSeenHistory via 3-way merge without losing concurrent new seen questions', () => {
    const base = createInitialState();
    const baseWithSeen: LanguaLabState = {
      ...base,
      seenQuestionIds: ['q-old-1', 'q-old-2'],
      seenQuestionIdsByStudent: {
        'STU-00001-1-1': ['q-old-1', 'q-old-2'],
      },
    };
    // Device A reset seen history (dropped q-old-1, q-old-2).
    const localAfterReset: LanguaLabState = {
      ...baseWithSeen,
      seenQuestionIds: [],
      seenQuestionIdsByStudent: {
        'STU-00001-1-1': [],
      },
    };
    // Device B concurrently answered a brand new question q-new-3.
    const remoteWithNew: LanguaLabState = {
      ...baseWithSeen,
      seenQuestionIds: ['q-old-1', 'q-old-2', 'q-new-3'],
      seenQuestionIdsByStudent: {
        'STU-00001-1-1': ['q-old-1', 'q-old-2', 'q-new-3'],
      },
    };

    const merged = mergeWorkspaceStates(localAfterReset, remoteWithNew, { base: baseWithSeen });
    expect(merged.seenQuestionIds).toEqual(['q-new-3']);
    expect(merged.seenQuestionIdsByStudent?.['STU-00001-1-1']).toEqual(['q-new-3']);
  });
});
