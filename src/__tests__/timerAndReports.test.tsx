import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { TestRunner } from '../components/TestRunner';
import { createInitialState } from '../data/seedBank';
import {
  DEMO_STUDENT_ID,
  DEMO_STUDENT_PASSWORD,
  DEMO_TEACHER_ID,
} from '../domain/accessIds';
import {
  markTeacherMessageRead,
  recordAssessmentSubmission,
  removeTeacherMessage,
  resetSeenHistory,
  scopeStateForStudent,
  sendTeacherMessage,
} from '../domain/actions';
import { formatDurationLabel, formatTimerClock } from '../domain/time';
import {
  broadcastWorkspaceUpdate,
  createSyncChannel,
  loadWorkspaceState,
  saveWorkspaceState,
} from '../domain/storage';
import type { BuiltAssessment } from '../domain/picker';

describe('Question Timers, Per-Question Student Timing Reports & Teacher Remarks/Warnings', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('formats timer clocks and duration labels accurately for boundary values', () => {
    expect(formatTimerClock(-500)).toBe('00:00');
    expect(formatTimerClock(0)).toBe('00:00');
    expect(formatTimerClock(5400)).toBe('00:05');
    expect(formatTimerClock(65000)).toBe('01:05');
    expect(formatTimerClock(3661000)).toBe('01:01:01');

    expect(formatDurationLabel(undefined)).toBe('0s');
    expect(formatDurationLabel(-10)).toBe('0s');
    expect(formatDurationLabel(12400)).toBe('12s');
    expect(formatDurationLabel(75000)).toBe('1m 15s');
    expect(formatDurationLabel(3665000)).toBe('1h 1m 5s');
  });

  it('tracks live per-question time across navigation and submits accumulated timings per question', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-05-01T10:00:00.000Z'));

    const base = createInitialState();
    const q1 = base.bank[0];
    const q2 = base.bank[1];
    const built: BuiltAssessment = {
      assignmentId: 'assign-timed',
      assignmentTitle: 'Timed Check',
      sections: [
        {
          sectionNumber: 1,
          label: 'Section 1',
          difficulty: 'easy',
          requestedCount: 2,
          questions: [q1, q2],
        },
      ],
      allQuestions: [
        { sectionNumber: 1, question: q1 },
        { sectionNumber: 1, question: q2 },
      ],
      shortages: [],
      totalRequested: 2,
      totalSelected: 2,
    };

    const onSubmit = vi.fn((answers, startedAt, timing) => {
      const res = recordAssessmentSubmission(base, {
        assignmentId: built.assignmentId,
        assignmentTitle: built.assignmentTitle,
        startedAt,
        items: built.allQuestions,
        answers,
        questionTimingsMs: timing?.questionTimingsMs,
        totalDurationMs: timing?.totalDurationMs,
        student: {
          accessId: 'STU-00001-1-2',
          displayName: 'Student 1-2',
        },
      });
      return { attempt: res.attempt, newMistakes: res.newMistakes };
    });

    render(
      <TestRunner
        mode="assessment"
        assessment={built}
        bank={base.bank}
        topicMaterials={base.topicMaterials}
        onSubmitAssessment={onSubmit}
        onExit={vi.fn()}
        onGoToClearMistakes={vi.fn()}
      />,
    );

    expect(screen.getByTestId('question-timer')).toHaveTextContent('Timer: 00:00');

    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(screen.getByTestId('question-timer')).toHaveTextContent('Timer: 00:04');

    fireEvent.click(screen.getAllByRole('radio')[q1.correctIndex]);
    fireEvent.click(screen.getByRole('button', { name: /Next Question/i }));
    expect(screen.getByTestId('question-timer')).toHaveTextContent('Timer: 00:00');

    act(() => {
      vi.advanceTimersByTime(7000);
    });
    expect(screen.getByTestId('question-timer')).toHaveTextContent('Timer: 00:07');

    // Return to Q1 to confirm elapsed time accumulates instead of resetting
    fireEvent.click(screen.getByRole('button', { name: /Previous Question/i }));
    expect(screen.getByTestId('question-timer')).toHaveTextContent('Timer: 00:04');
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByTestId('question-timer')).toHaveTextContent('Timer: 00:06');

    fireEvent.click(screen.getByRole('button', { name: /^Submit Assessment$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Submit \(1 blank\)/i }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const timingArg = onSubmit.mock.calls[0][2];
    expect(timingArg.questionTimingsMs[q1.id]).toBe(6000);
    expect(timingArg.questionTimingsMs[q2.id]).toBe(7000);
    expect(timingArg.totalDurationMs).toBe(13000);

    const returnedAttempt = onSubmit.mock.results[0].value.attempt;
    expect(returnedAttempt.studentId).toBe('STU-00001-1-2');
    expect(returnedAttempt.studentName).toBe('Student 1-2');
    expect(returnedAttempt.totalDurationMs).toBe(13000);
    expect(returnedAttempt.questionDetails).toHaveLength(2);
    expect(returnedAttempt.questionDetails[0].timeSpentMs).toBe(6000);
    expect(returnedAttempt.questionDetails[0].isCorrect).toBe(true);
    expect(returnedAttempt.questionDetails[1].timeSpentMs).toBe(7000);
    expect(returnedAttempt.questionDetails[1].selectedIndex).toBe(-1);
    expect(returnedAttempt.questionDetails[1].isCorrect).toBe(false);
  });

  it('does not falsely flag rapid pacing when a student answers deliberately and leaves remaining items blank', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-05-01T10:00:00.000Z'));

    const base = createInitialState();
    const qs = base.bank.slice(0, 12);
    const built: BuiltAssessment = {
      assignmentId: 'assign-partial',
      assignmentTitle: 'Partial Check',
      sections: [
        {
          sectionNumber: 1,
          label: 'Section 1',
          difficulty: 'easy',
          requestedCount: 12,
          questions: qs,
        },
      ],
      allQuestions: qs.map((question) => ({ sectionNumber: 1 as const, question })),
      shortages: [],
      totalRequested: 12,
      totalSelected: 12,
    };

    const onSubmit = vi.fn((answers, startedAt, timing) => {
      const res = recordAssessmentSubmission(base, {
        assignmentId: built.assignmentId,
        assignmentTitle: built.assignmentTitle,
        startedAt,
        items: built.allQuestions,
        answers,
        questionTimingsMs: timing?.questionTimingsMs,
        totalDurationMs: timing?.totalDurationMs,
        integrityFlags: timing?.integrityFlags,
      });
      return { attempt: res.attempt, newMistakes: res.newMistakes };
    });

    render(
      <TestRunner
        mode="assessment"
        assessment={built}
        bank={base.bank}
        topicMaterials={base.topicMaterials}
        onSubmitAssessment={onSubmit}
        onExit={vi.fn()}
        onGoToClearMistakes={vi.fn()}
      />,
    );

    for (let i = 0; i < 3; i++) {
      act(() => {
        vi.advanceTimersByTime(5000);
      });
      fireEvent.click(screen.getAllByRole('radio')[qs[i].correctIndex]);
      fireEvent.click(screen.getByRole('button', { name: /Next Question/i }));
    }

    fireEvent.click(screen.getByRole('button', { name: /^Submit Assessment$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Submit \(9 blank\)/i }));

    expect(screen.queryByRole('heading', { name: /Human Submission Verification/i })).not.toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][2]?.integrityFlags).toEqual([]);
  });

  it('manages teacher remarks and warnings lifecycle and hydrates legacy storage safely', () => {
    const base = createInitialState();

    // Blank message or missing studentId should be a safe no-op
    const ignoredBlank = sendTeacherMessage(base, {
      studentId: 'STU-1001',
      studentName: 'Demo Student',
      teacherId: 'TCH-1001',
      teacherName: 'Demo Teacher',
      kind: 'warning',
      message: '   ',
    });
    expect(ignoredBlank).toBe(base);

    const withRemark = sendTeacherMessage(base, {
      studentId: 'stu-00001-1-2',
      studentName: 'Student 1-2',
      teacherId: 'tch-00001-1',
      teacherName: 'Demo Teacher',
      kind: 'remark',
      message: 'Well done on Section 1!',
      assignmentId: 'assign-diagnostic-12',
      assignmentTitle: 'Core Diagnostic (3-Section Mixed)',
    });
    expect(withRemark.teacherMessages).toHaveLength(1);
    const msg = withRemark.teacherMessages[0];
    expect(msg.studentId).toBe('STU-00001-1-2');
    expect(msg.teacherId).toBe('TCH-00001-1');
    expect(msg.kind).toBe('remark');
    expect(msg.readAt).toBeUndefined();

    const afterRead = markTeacherMessageRead(withRemark, msg.id);
    expect(afterRead.teacherMessages[0].readAt).toBeDefined();

    // Marking already-read or non-existent message is idempotent
    expect(markTeacherMessageRead(afterRead, msg.id)).toBe(afterRead);
    expect(markTeacherMessageRead(afterRead, 'missing-id')).toBe(afterRead);

    const afterRemove = removeTeacherMessage(afterRead, msg.id);
    expect(afterRemove.teacherMessages).toHaveLength(0);

    // Legacy localStorage without teacherMessages or integrityBlockedByStudent hydrates cleanly
    window.localStorage.setItem(
      'langualab:workspace:v1',
      JSON.stringify({
        schemaVersion: 1,
        classroomName: 'Legacy Lab',
        bank: base.bank.slice(0, 2),
        assignments: base.assignments,
        mistakes: [],
        attempts: [],
        seenQuestionIds: [],
        skillStats: base.skillStats,
      }),
    );
    const { state: hydrated, storageWarning } = loadWorkspaceState();
    expect(storageWarning).toBeNull();
    expect(hydrated.teacherMessages).toEqual([]);
    expect(hydrated.integrityBlockedByStudent).toEqual({});
    expect(hydrated.skillStatsByStudent).toEqual({});
    expect(hydrated.seenQuestionIdsByStudent).toEqual({});
  });

  it('isolates mistakes, section pass gates, skillStats, and seenQuestionIds per student without cross-student corruption', () => {
    const base = createInitialState();
    const q1 = base.bank.find((q) => q.skill === 'grammar' && q.difficulty === 'easy')!;
    const wrongIdx = ((q1.correctIndex + 1) % 4) as 0 | 1 | 2 | 3;

    const sub1 = recordAssessmentSubmission(base, {
      assignmentId: 'assign-core',
      assignmentTitle: 'Core Check',
      startedAt: '2026-05-01T10:00:00.000Z',
      items: [{ sectionNumber: 1, question: q1 }],
      answers: { [q1.id]: wrongIdx },
      questionTimingsMs: { [q1.id]: 4200 },
      totalDurationMs: 4200,
      student: { accessId: 'STU-00001-1-1', displayName: 'Maya' },
    });
    expect(sub1.nextState.mistakes).toHaveLength(1);
    expect(sub1.attempt.sectionSummaries[0].passed).toBe(false);

    const sub2 = recordAssessmentSubmission(sub1.nextState, {
      assignmentId: 'assign-core',
      assignmentTitle: 'Core Check',
      startedAt: '2026-05-01T10:05:00.000Z',
      items: [{ sectionNumber: 1, question: q1 }],
      answers: { [q1.id]: q1.correctIndex },
      questionTimingsMs: { [q1.id]: 3100 },
      totalDurationMs: 3100,
      student: { accessId: 'STU-00001-1-2', displayName: 'Sam' },
    });

    expect(sub2.nextState.mistakes).toHaveLength(1);
    expect(sub2.nextState.mistakes[0].status).toBe('unresolved');
    expect(sub2.nextState.mistakes[0].studentId).toBe('STU-00001-1-1');
    expect(sub2.attempt.sectionSummaries[0].blockingMistakeCount).toBe(0);
    expect(sub2.attempt.sectionSummaries[0].passed).toBe(true);

    const stu1Scoped = scopeStateForStudent(sub2.nextState, 'STU-00001-1-1');
    const stu2Scoped = scopeStateForStudent(sub2.nextState, 'STU-00001-1-2');
    const stu3Scoped = scopeStateForStudent(sub2.nextState, 'STU-00001-1-3');

    expect(stu1Scoped.mistakes).toHaveLength(1);
    expect(stu1Scoped.skillStats.grammar.correctIds).toHaveLength(0);
    expect(stu2Scoped.mistakes).toHaveLength(0);
    expect(stu2Scoped.skillStats.grammar.correctIds).toEqual([q1.id]);
    expect(stu3Scoped.attempts).toHaveLength(0);
    expect(stu3Scoped.mistakes).toHaveLength(0);
    expect(stu3Scoped.seenQuestionIds).toEqual([]);
    expect(stu3Scoped.skillStats.grammar.answeredIds).toEqual([]);

    const afterResetStu2 = resetSeenHistory(sub2.nextState, ['grammar'], 'STU-00001-1-2');
    expect(scopeStateForStudent(afterResetStu2, 'STU-00001-1-2').seenQuestionIds).toEqual([]);
    expect(scopeStateForStudent(afterResetStu2, 'STU-00001-1-1').seenQuestionIds).toEqual([q1.id]);
  });

  it('suppresses same-tab BroadcastChannel self-echo while reacting to external tab updates', () => {
    const channels: Array<{ postMessage: (d: unknown) => void; close: () => void; onmessage: ((e: MessageEvent) => void) | null }> = [];
    class FakeBroadcastChannel {
      onmessage: ((e: MessageEvent) => void) | null = null;
      constructor(_name: string) {
        channels.push(this);
      }
      postMessage(data: unknown) {
        for (const ch of channels) {
          if (ch !== this && ch.onmessage) {
            ch.onmessage({ data } as MessageEvent);
          }
        }
      }
      close() {
        const idx = channels.indexOf(this);
        if (idx >= 0) channels.splice(idx, 1);
      }
    }

    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
    const onExternal = vi.fn();
    const cleanup = createSyncChannel(onExternal);

    // Same-tab broadcast includes TAB_SYNC_ID and must NOT trigger same-tab reload
    broadcastWorkspaceUpdate();
    expect(onExternal).not.toHaveBeenCalled();

    // External tab broadcast with another senderId MUST trigger reload
    const otherTab = new FakeBroadcastChannel('langualab:sync:v1');
    otherTab.postMessage({ updatedAt: Date.now(), senderId: 'other-tab-id' });
    expect(onExternal).toHaveBeenCalledTimes(1);

    otherTab.close();
    cleanup();
    vi.unstubAllGlobals();
  });

  it('freezes MistakeClearanceRunner timer accurately on clearance and delivers live mid-test teacher warnings via sync', async () => {
    const user = userEvent.setup({ delay: null });

    // First verify MistakeClearanceRunner timer freezes at exact elapsed second on verify
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-05-01T10:00:00.000Z'));
    const base = createInitialState();
    const q = base.bank[0];
    const sub = recordAssessmentSubmission(base, {
      assignmentId: 'assign-m',
      assignmentTitle: 'Mistake Timer Test',
      startedAt: '2026-05-01T10:00:00.000Z',
      items: [{ sectionNumber: 1, question: q }],
      answers: { [q.id]: (q.correctIndex + 1) % 4 },
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Maya' },
    });

    const { unmount } = render(
      <TestRunner
        mode="clearance"
        mistakes={sub.newMistakes}
        bank={base.bank}
        topicMaterials={base.topicMaterials}
        onRetryMistake={() => ({ cleared: true })}
        onExit={vi.fn()}
      />,
    );

    act(() => {
      vi.advanceTimersByTime(3200);
    });
    fireEvent.click(screen.getAllByRole('radio')[q.correctIndex]);
    fireEvent.click(screen.getByRole('button', { name: /Finish Clearance Session/i }));
    expect(screen.getByTestId('question-timer')).toHaveTextContent('Timer: 00:03');
    unmount();
    vi.useRealTimers();

    saveWorkspaceState(sub.nextState);
    let syncHandler: (() => void) | null = null;
    const origBC = globalThis.BroadcastChannel;
    class CaptureBC {
      onmessage: ((e: MessageEvent) => void) | null = null;
      constructor() {
        syncHandler = () => {
          this.onmessage?.({ data: { senderId: 'teacher-tab' } } as MessageEvent);
        };
      }
      postMessage() {}
      close() {}
    }
    vi.stubGlobal('BroadcastChannel', CaptureBC);

    try {
      render(<App />);
      await user.type(screen.getByLabelText(/^Access ID$/i), 'STU-00001-1-2');
      await user.type(screen.getByLabelText(/^Password$/i), DEMO_STUDENT_PASSWORD);
      await user.click(screen.getByRole('button', { name: /^Sign In$/i }));

      // STU-00001-1-2 must NOT inherit STU-00001-1-1's mistakes across the 6 unified skills
      expect(screen.getAllByText('0%')).toHaveLength(6);
      expect(screen.queryByText(/Reminder: Clear/i)).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /Open Grammar/i }));
      await user.click(screen.getByRole('button', { name: /Practice Grammar/i }));
      const currentSaved = loadWorkspaceState().state;
      const withWarning = sendTeacherMessage(currentSaved, {
        studentId: 'STU-00001-1-2',
        studentName: 'Student 1-2',
        teacherId: DEMO_TEACHER_ID,
        teacherName: 'Demo Teacher',
        kind: 'warning',
        message: 'Slow down and check verb tense carefully.',
      });
      saveWorkspaceState(withWarning);
      act(() => {
        syncHandler?.();
      });

      expect(screen.getByText('Slow down and check verb tense carefully.')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /^Acknowledge$/i }));
      expect(screen.queryByText('Slow down and check verb tense carefully.')).not.toBeInTheDocument();
    } finally {
      if (origBC) {
        vi.stubGlobal('BroadcastChannel', origBC);
      } else {
        vi.unstubAllGlobals();
      }
    }
  });
});
