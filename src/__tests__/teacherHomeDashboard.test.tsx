import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TeacherHomeDashboard } from '../components/TeacherHomeDashboard';
import { createInitialState } from '../data/seedBank';
import { DEMO_STUDENT_ID, DEMO_TEACHER_ID } from '../domain/accessIds';

describe('TeacherHomeDashboard redesigned overview', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('shows actionable KPIs, Skill Health, horizontal Assignment Progress, and filters out unattempted 0% rows from Student Spotlight', async () => {
    const user = userEvent.setup();
    const base = createInitialState();
    const state = {
      ...base,
      assignments: [
        {
          id: 'asg-live-1',
          title: 'Grammar Quiz 1',
          description: 'Quick check',
          skills: ['grammar' as const],
          sections: [],
          preventRepeat: false,
          createdBy: 'teacher' as const,
          teacherId: DEMO_TEACHER_ID,
          createdAt: '2026-12-20T09:00:00.000Z',
        },
      ],
      attempts: [
        {
          id: 'att-1',
          assignmentId: 'asg-live-1',
          assignmentTitle: 'Grammar Quiz 1',
          studentId: DEMO_STUDENT_ID,
          startedAt: '2026-12-21T09:00:00.000Z',
          completedAt: '2026-12-21T09:01:00.000Z',
          totalDurationMs: 60_000,
          totalQuestions: 2,
          correctCount: 1,
          wrongCount: 1,
          questionIds: ['g-e-1', 'g-e-2'],
          wrongQuestionIds: ['g-e-2'],
          sectionSummaries: [],
          questionDetails: [
            {
              questionId: 'g-e-1',
              sectionNumber: 1 as const,
              skill: 'grammar' as const,
              difficulty: 'easy' as const,
              topic: 'Tenses',
              prompt: 'Q1',
              options: ['A', 'B', 'C', 'D'] as [string, string, string, string],
              selectedIndex: 0 as const,
              correctIndex: 0 as const,
              isCorrect: true,
              timeSpentMs: 25_000,
            },
            {
              questionId: 'g-e-2',
              sectionNumber: 1 as const,
              skill: 'grammar' as const,
              difficulty: 'easy' as const,
              topic: 'Tenses',
              prompt: 'Q2',
              options: ['A', 'B', 'C', 'D'] as [string, string, string, string],
              selectedIndex: 1 as const,
              correctIndex: 0 as const,
              isCorrect: false,
              timeSpentMs: 35_000,
            },
          ],
        },
      ],
      mistakes: [
        {
          id: 'm-1',
          studentId: DEMO_STUDENT_ID,
          assignmentId: 'asg-live-1',
          assignmentTitle: 'Grammar Quiz 1',
          questionId: 'g-e-2',
          skill: 'grammar' as const,
          difficulty: 'easy' as const,
          topic: 'Tenses',
          prompt: 'Q2',
          options: ['A', 'B', 'C', 'D'] as [string, string, string, string],
          sectionNumber: 1 as const,
          lastWrongIndex: 1 as const,
          wrongIndices: [1 as const],
          correctIndex: 0 as const,
          explanation: 'Check tense',
          status: 'unresolved' as const,
          attemptCount: 1,
          createdAt: '2026-12-21T09:01:00.000Z',
          updatedAt: '2026-12-21T09:01:00.000Z',
        },
      ],
    };

    const onNavigate = vi.fn();
    render(
      <TeacherHomeDashboard
        state={state}
        session={{
          role: 'teacher',
          accessId: DEMO_TEACHER_ID,
          displayName: 'Demo Teacher',
          signedInAt: '2026-12-21T09:00:00.000Z',
        }}
        onNavigateTab={onNavigate}
      />,
    );

    // High-signal KPIs
    expect(screen.getByRole('heading', { name: /Class Overview/i })).toBeInTheDocument();
    expect(screen.getByText('1/100')).toBeInTheDocument();
    expect(screen.getAllByText('50%').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/avg 30s\/Q/i)).toBeInTheDocument();

    // Skill Health & Horizontal Assignment Progress
    expect(screen.getByRole('heading', { name: /Class Skill Health/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Assignment Progress/i })).toBeInTheDocument();
    expect(screen.getByText('1/100 (1%)')).toBeInTheDocument();

    // Student Spotlight shows ONLY active student, NOT unattempted Student 1-10/1-100
    expect(screen.getByRole('tab', { name: /Top Active \(1\)/i })).toBeInTheDocument();
    expect(screen.getByText('Demo Student')).toBeInTheDocument();
    expect(screen.queryByText('Student 1-10')).not.toBeInTheDocument();
    expect(screen.queryByText('Student 1-100')).not.toBeInTheDocument();

    // Needs Attention tab shows Demo Student (pending mistake + 50% accuracy)
    await user.click(screen.getByRole('tab', { name: /Needs Attention \(1\)/i }));
    expect(screen.getByText('Demo Student')).toBeInTheDocument();
    expect(screen.getAllByText(/1 pending/i).length).toBeGreaterThanOrEqual(2);

    // Quick navigation buttons work
    await user.click(screen.getByRole('button', { name: /^Set Questions$/i }));
    expect(onNavigate).toHaveBeenCalledWith('questions');
  });
});
