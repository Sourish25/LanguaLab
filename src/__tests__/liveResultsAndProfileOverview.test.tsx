import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { createInitialState } from '../data/seedBank';
import {
  DEMO_STUDENT_ID,
  DEMO_STUDENT_PASSWORD,
  DEMO_TEACHER_ID,
  DEMO_TEACHER_PASSWORD,
} from '../domain/accessIds';
import { recordAssessmentSubmission } from '../domain/actions';
import type { Assignment } from '../types/domain';

function expectNoEmDashesInUi() {
  expect(document.body.textContent ?? '').not.toContain('\u2014');
}

async function signInWithId(
  user: ReturnType<typeof userEvent.setup>,
  id: string,
  password = id.startsWith('TCH-') ? DEMO_TEACHER_PASSWORD : DEMO_STUDENT_PASSWORD,
) {
  const idInput = screen.getByLabelText(/^Access ID$/i);
  const pwInput = screen.getByLabelText(/^Password$/i);
  await user.clear(idInput);
  await user.type(idInput, id);
  await user.clear(pwInput);
  await user.type(pwInput, password);
  await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
}

describe('Live assignment result publishing and student profile overview', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('hides live assignment results and mistakes from students until the teacher publishes them', async () => {
    const user = userEvent.setup({ delay: null });
    const base = createInitialState();
    const gramQ = base.bank.find((q) => q.skill === 'grammar' && q.difficulty === 'easy')!;
    const wrongIndex = ([0, 1, 2, 3] as const).find((i) => i !== gramQ.correctIndex)!;

    const liveAssignment: Assignment = {
      id: 'live-hold-results-1',
      title: 'Hidden Live Quiz',
      description: 'Live quiz whose results remain hidden until published.',
      createdBy: 'teacher',
      teacherId: DEMO_TEACHER_ID,
      teacherName: 'Demo Teacher',
      createdAt: '2026-06-01T08:55:00.000Z',
      skills: ['grammar'],
      preventRepeat: false,
      liveSchedule: {
        startsAt: '2026-06-01T08:50:00.000Z',
        durationMinutes: 30,
      },
      sections: [
        { sectionNumber: 1, label: 'Grammar Section', difficulty: 'easy', questionCount: 1 },
      ],
    };

    const withAssignment = {
      ...base,
      assignments: [liveAssignment, ...base.assignments],
    };

    const submitted = recordAssessmentSubmission(withAssignment, {
      assignmentId: liveAssignment.id,
      assignmentTitle: liveAssignment.title,
      startedAt: '2026-06-01T09:00:00.000Z',
      items: [{ sectionNumber: 1, question: gramQ }],
      answers: { [gramQ.id]: wrongIndex },
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    });

    window.localStorage.setItem('langualab:workspace:v1', JSON.stringify(submitted.nextState));

    // 1. Student sees "Response Recorded", zero score/mistakes in Assignments, Mistakes, Practice Again, and Profile Overview
    render(<App />);
    await signInWithId(user, DEMO_STUDENT_ID);

    const studentNav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(studentNav).getByRole('button', { name: /^Assignments$/i }));

    const liveCards = screen
      .getAllByRole('heading', { name: 'Hidden Live Quiz' })
      .map((el) => el.closest('article')!);
    expect(liveCards.length).toBe(2);
    for (const liveCard of liveCards) {
      expect(within(liveCard).getAllByText(/Response Recorded/i).length).toBeGreaterThan(0);
      expect(within(liveCard).queryByText(/Score:/i)).not.toBeInTheDocument();
      expect(within(liveCard).queryByRole('button', { name: /Clear Pending Mistakes/i })).not.toBeInTheDocument();
    }

    await user.click(within(studentNav).getByRole('button', { name: /^Mistakes/i }));
    expect(screen.queryByText(gramQ.prompt)).not.toBeInTheDocument();

    await user.click(within(studentNav).getByRole('button', { name: /^Practice Again/i }));
    expect(screen.queryByText(gramQ.prompt)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Open student profile/i }));
    const profileDialog = screen.getByRole('dialog');
    await user.click(within(profileDialog).getByRole('tab', { name: /^Overview$/i }));
    expect(
      within(profileDialog).getByText(/Practice any skill to see your mastered and weak topics here/i),
    ).toBeInTheDocument();
    await user.click(within(profileDialog).getByRole('button', { name: /^Close$/i }));
    expectNoEmDashesInUi();

    await user.click(screen.getByRole('button', { name: /^Sign Out$/i }));

    // 2. Teacher signs in and publishes results
    await signInWithId(user, DEMO_TEACHER_ID);

    const teacherNav = screen.getByRole('navigation', { name: /Teacher workspace/i });
    await user.click(within(teacherNav).getByRole('button', { name: /^Assignment$/i }));

    const teacherCard = screen.getByText('Hidden Live Quiz').closest('article')!;
    expect(within(teacherCard).getByText(/Results Hidden/i)).toBeInTheDocument();
    await user.click(within(teacherCard).getByRole('button', { name: /^Publish Results$/i }));
    expect(within(teacherCard).getByText(/^Results Published$/)).toBeInTheDocument();
    expectNoEmDashesInUi();

    await user.click(screen.getByRole('button', { name: /^Sign Out$/i }));

    // 3. Student signs back in and now sees score, mistake, and weak topic in Profile Overview
    await signInWithId(user, DEMO_STUDENT_ID);

    const navAfter = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(navAfter).getByRole('button', { name: /^Assignments$/i }));
    const completedCard = screen
      .getAllByRole('heading', { name: 'Hidden Live Quiz' })
      .map((el) => el.closest('article')!)
      .find((card) => within(card).queryByText(/Score:/i));
    expect(completedCard).toBeDefined();
    expect(within(completedCard!).getByText(/Score:\s*0\s*\/\s*1/i)).toBeInTheDocument();

    await user.click(within(navAfter).getByRole('button', { name: /^Mistakes/i }));
    expect(screen.getByText(gramQ.prompt)).toBeInTheDocument();
    expectNoEmDashesInUi();
  }, 20000);

  it('filters student profile overview topics by skill and mastered / needs attention status', async () => {
    const user = userEvent.setup({ delay: null });
    const base = createInitialState();
    const gramQ = base.bank.find((q) => q.skill === 'grammar' && q.difficulty === 'easy')!;
    const vocabQ = base.bank.find((q) => q.skill === 'vocabulary' && q.difficulty === 'easy')!;
    const wrongVocabIndex = ([0, 1, 2, 3] as const).find((i) => i !== vocabQ.correctIndex)!;

    const seeded = recordAssessmentSubmission(base, {
      assignmentId: 'regular-overview-1',
      assignmentTitle: 'Regular Practice Check',
      startedAt: '2026-06-01T09:00:00.000Z',
      items: [
        { sectionNumber: 1, question: gramQ },
        { sectionNumber: 1, question: vocabQ },
      ],
      answers: {
        [gramQ.id]: gramQ.correctIndex,
        [vocabQ.id]: wrongVocabIndex,
      },
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    });

    window.localStorage.setItem('langualab:workspace:v1', JSON.stringify(seeded.nextState));

    render(<App />);
    await signInWithId(user, DEMO_STUDENT_ID);

    await user.click(screen.getByRole('button', { name: /Open student profile/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('tab', { name: /^Overview$/i }));

    expect(within(dialog).getByText(/Mastered: 1/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/Needs Attention: 1/i)).toBeInTheDocument();

    const list = within(dialog).getByRole('list', { name: /Filtered topics/i });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);

    // Filter by Mastered status
    const statusGroup = within(dialog).getByRole('group', { name: /Filter overview by topic status/i });
    await user.click(within(statusGroup).getByRole('button', { name: /^Mastered$/i }));
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(within(list).getByText(gramQ.topic ?? 'General')).toBeInTheDocument();

    // Filter by Needs Attention status + Vocabulary skill
    await user.click(within(statusGroup).getByRole('button', { name: /^Needs Attention$/i }));
    const skillGroup = within(dialog).getByRole('group', { name: /Filter overview by skill/i });
    await user.click(within(skillGroup).getByRole('button', { name: /^Vocabulary$/i }));
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(within(list).getByText(vocabQ.topic ?? 'General')).toBeInTheDocument();

    // Skill mismatch shows empty state
    await user.click(within(skillGroup).getByRole('button', { name: /^Grammar$/i }));
    expect(within(dialog).getByText(/No topics match the selected skill and status filters/i)).toBeInTheDocument();
    expectNoEmDashesInUi();
  }, 15000);
});
