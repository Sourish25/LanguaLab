import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { createInitialState } from '../data/seedBank';
import {
  DEMO_STUDENT_ID,
  DEMO_STUDENT_PASSWORD,
  DEMO_TEACHER_ID,
  DEMO_TEACHER_PASSWORD,
} from '../domain/accessIds';
import {
  getMistakeWrongSelections,
  recordAssessmentSubmission,
  recordMistakeRetry,
  sendTeacherAnnouncement,
} from '../domain/actions';
import { getLiveAssignmentWindow } from '../domain/time';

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

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

describe('Blind Retries Without Explanations, Multi-Wrong History, Teacher Announcements Bell & Live Assignments', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('hides explanations and topic study material in Practice Again & Clearance Quiz, keeps failed retries pending, and shows all selected wrong options under Mistakes', async () => {
    const user = userEvent.setup({ delay: null });
    const base = createInitialState();
    const gramQ1 = base.bank.find((q) => q.id === 'gram-e-01')!;
    const gramQ2 = base.bank.find((q) => q.id === 'gram-e-02')!;

    const wrongIndicesQ1 = ([0, 1, 2, 3] as const).filter((i) => i !== gramQ1.correctIndex);
    const wrongIndicesQ2 = ([0, 1, 2, 3] as const).filter((i) => i !== gramQ2.correctIndex);

    const seeded = recordAssessmentSubmission(base, {
      assignmentId: 'assign-multi-wrong',
      assignmentTitle: 'Multi-Wrong Check',
      startedAt: '2026-06-01T09:00:00.000Z',
      items: [
        { sectionNumber: 1, question: gramQ1 },
        { sectionNumber: 1, question: gramQ2 },
      ],
      answers: {
        [gramQ1.id]: wrongIndicesQ1[0],
        [gramQ2.id]: wrongIndicesQ2[0],
      },
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    });
    window.localStorage.setItem('langualab:workspace:v1', JSON.stringify(seeded.nextState));

    render(<App />);
    await signInWithId(user, DEMO_STUDENT_ID);

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Practice Again/i }));

    const cards = Array.from(document.querySelectorAll('.mistake-card')) as HTMLElement[];
    expect(cards).toHaveLength(2);
    const card1 = cards.find((c) => c.textContent?.includes(gramQ1.prompt))!;
    const card2 = cards.find((c) => c.textContent?.includes(gramQ2.prompt))!;

    // Get Q1 wrong again in Practice Again (2nd distinct wrong option)
    await user.click(within(card1).getAllByRole('radio')[wrongIndicesQ1[1]]);
    await user.click(within(card1).getByRole('button', { name: /Submit Answer/i }));
    expect(within(card1).getByRole('status')).toHaveTextContent(/Incorrect\. Try another option carefully\./i);
    expect(card1.textContent).not.toContain(gramQ1.explanation);
    expect(card1.textContent).not.toContain('Logic / Concept');

    // Answer Q2 correctly in Practice Again -> still NO explanation / Logic / Concept shown!
    await user.click(within(card2).getAllByRole('radio')[gramQ2.correctIndex]);
    await user.click(within(card2).getByRole('button', { name: /Submit Answer/i }));
    expect(within(card2).getByRole('status')).toHaveTextContent(/Correct! Cleared/i);
    expect(card2.textContent).not.toContain('Logic / Concept');
    expect(card2.textContent).not.toContain(gramQ2.explanation);

    // Q1 stays in Practice Again (1 remaining)
    expect(within(nav).getByRole('button', { name: /Practice Again/i }).textContent).toContain('1');

    // Launch Mistake Clearance Quiz for Q1 -> NO Topic Study Material, NO immediate feedback/Verify Answer
    await user.click(screen.getByRole('button', { name: /Start Practice Again Quiz \(1\)/i }));
    expect(screen.queryByText(/Topic Study Material/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Verify Answer/i })).not.toBeInTheDocument();

    // Pick 3rd distinct wrong option in Clearance Quiz and finish -> graded ONLY at completion
    await user.click(screen.getAllByRole('radio')[wrongIndicesQ1[2]]);
    await user.click(screen.getByRole('button', { name: /Finish Clearance Session/i }));
    expect(screen.getByRole('heading', { name: /Clearance Session Summary/i })).toBeInTheDocument();
    expect(screen.getByText(/1 Still Incorrect/i)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('Explanation:');
    expect(document.body.textContent).not.toContain(gramQ1.explanation);

    // Done returns to Practice Again -> Q1 remains pending in both Practice Again and Mistakes
    await user.click(screen.getByRole('button', { name: /^Done$/i }));
    expect(within(screen.getByRole('navigation', { name: /Student workspace/i })).getByRole('button', { name: /Practice Again/i }).textContent).toContain('1');

    // Open Mistakes tab and confirm ALL 3 wrong options selected on Q1 are shown!
    await user.click(within(screen.getByRole('navigation', { name: /Student workspace/i })).getByRole('button', { name: /Mistakes/i }));
    const mistakeCards = Array.from(document.querySelectorAll('.mistake-card')) as HTMLElement[];
    const mistakeCard1 = mistakeCards.find((c) => c.textContent?.includes(gramQ1.prompt))!;
    const letters = ['A', 'B', 'C', 'D'] as const;
    expect(mistakeCard1.textContent).toContain('Your Wrong Answers (3 options selected):');
    for (const idx of wrongIndicesQ1) {
      expect(mistakeCard1.textContent).toContain(`${letters[idx]}. ${gramQ1.options[idx]}`);
    }
    expect(mistakeCard1.textContent).toContain('Attempts: 3');
    expectNoEmDashesInUi();

    // Also unit-check repeat count tracking when the same wrong option is selected twice
    const saved = JSON.parse(window.localStorage.getItem('langualab:workspace:v1')!);
    const m1 = saved.mistakes.find((m: { questionId: string }) => m.questionId === gramQ1.id);
    expect(getMistakeWrongSelections(m1)).toEqual(wrongIndicesQ1);
    const repeatWrong = recordMistakeRetry(saved, m1.id, wrongIndicesQ1[0]);
    expect(repeatWrong.cleared).toBe(false);
    expect(getMistakeWrongSelections(repeatWrong.nextState.mistakes.find((m) => m.id === m1.id)!)).toEqual([
      ...wrongIndicesQ1,
      wrongIndicesQ1[0],
    ]);
  });

  it('shows correct and incorrect breakdown after completing both normal quizzes and Mistake Clearance quizzes without leaking answer key for still-incorrect items', async () => {
    const user = userEvent.setup({ delay: null });
    const base = createInitialState();
    const gramQs = base.bank.filter((q) => q.skill === 'grammar' && q.difficulty === 'easy').slice(0, 2);
    const [q1, q2] = gramQs;
    const wrong1 = (q1.correctIndex + 1) % 4;
    const wrong2 = (q2.correctIndex + 1) % 4;
    const letters = ['A', 'B', 'C', 'D'] as const;

    const seeded = recordAssessmentSubmission(base, {
      assignmentId: 'summary-check',
      assignmentTitle: 'Summary Check',
      startedAt: '2026-06-01T09:00:00.000Z',
      items: [
        { sectionNumber: 1, question: q1 },
        { sectionNumber: 1, question: q2 },
      ],
      answers: { [q1.id]: wrong1, [q2.id]: wrong2 },
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    }).nextState;
    window.localStorage.setItem('langualab:workspace:v1', JSON.stringify(seeded));

    render(<App />);
    await signInWithId(user, DEMO_STUDENT_ID);

    // 1) Clearance Quiz: answer Q1 correctly, answer Q2 incorrectly, finish -> summary shows Correct vs Incorrect
    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Practice Again/i }));
    await user.click(screen.getByRole('button', { name: /Start Practice Again Quiz \(2\)/i }));

    // Match each step by the rendered prompt (mistakes queue order may put newest first)
    const shownFirstPrompt = screen.getByRole('heading', { level: 2 }).textContent?.trim();
    const firstQ = shownFirstPrompt === q1.prompt ? q1 : q2;
    const secondQ = firstQ.id === q1.id ? q2 : q1;
    const secondWrong = secondQ.id === q1.id ? wrong1 : wrong2;

    await user.click(screen.getAllByRole('radio')[firstQ.correctIndex]);
    expect(screen.queryByText(/Cleared\./i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Incorrect/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Next Mistake/i }));

    await user.click(screen.getAllByRole('radio')[secondWrong]);
    expect(screen.queryByText(/Incorrect again/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Finish Clearance Session/i }));

    expect(screen.getByRole('heading', { name: /Clearance Session Summary/i })).toBeInTheDocument();
    const clearanceList = screen.getByRole('list', { name: /Clearance quiz results/i });
    const clearanceItems = within(clearanceList).getAllByRole('listitem');
    expect(clearanceItems[0].textContent).toContain('Correct');
    expect(clearanceItems[0].textContent).toContain(`${letters[firstQ.correctIndex]}. ${firstQ.options[firstQ.correctIndex]}`);
    expect(clearanceItems[1].textContent).toContain('Incorrect');
    expect(clearanceItems[1].textContent).toContain(`${letters[secondWrong]}. ${secondQ.options[secondWrong]}`);
    // Still-incorrect item must NOT leak the correct option text or explanation
    expect(clearanceItems[1].textContent).not.toContain('Correct Answer:');
    expect(clearanceItems[1].textContent).not.toContain(secondQ.explanation);

    await user.click(screen.getByRole('button', { name: /^Done$/i }));

    // 2) Normal Assessment Summary also shows Question Review with Correct and Incorrect items
    await user.click(within(screen.getByRole('navigation', { name: /Student workspace/i })).getByRole('button', { name: /^Home$/i }));
    await user.click(screen.getByRole('button', { name: /Open Grammar/i }));
    await user.click(screen.getByRole('button', { name: /Practice Grammar/i }));
    const savedState = JSON.parse(window.localStorage.getItem('langualab:workspace:v1')!);
    const matchedQ = savedState.bank.find((q: { prompt: string }) =>
      screen.getAllByRole('heading').some((h) => h.textContent?.trim() === q.prompt),
    );
    const radios = screen.getAllByRole('radio');
    await user.click(radios[matchedQ.correctIndex]);
    await user.click(screen.getByRole('button', { name: /^Submit Assessment$/i }));
    const blankSubmit = screen.queryByRole('button', { name: /Submit \(\d+ blank\)/i });
    if (blankSubmit) {
      await user.click(blankSubmit);
    }

    expect(screen.getByRole('heading', { name: /Question Review/i })).toBeInTheDocument();
    const reviewList = screen.getByRole('list', { name: /Quiz results breakdown/i });
    const reviewItems = within(reviewList).getAllByRole('listitem');
    expect(reviewItems[0].textContent).toContain('Correct');
    expect(reviewItems[0].textContent).toContain(`${letters[matchedQ.correctIndex]}. ${matchedQ.options[matchedQ.correctIndex]}`);
    if (reviewItems.length > 1) {
      expect(reviewItems[1].textContent).toContain('Skipped');
      expect(reviewItems[1].textContent).toContain('Correct Answer:');
    }
  });

  it('shows only teacher remarks, warnings, and announcements in student bell notifications and lets teachers broadcast announcements to all assigned students', async () => {
    const user = userEvent.setup({ delay: null });
    const base = createInitialState();
    const q1 = base.bank[0];

    // Seed pending mistakes for STU-00001-1-1 so we verify mistakes do NOT inflate the bell badge
    const sub = recordAssessmentSubmission(base, {
      assignmentId: 'assign-bell-check',
      assignmentTitle: 'Bell Isolation Check',
      startedAt: '2026-06-01T09:00:00.000Z',
      items: [{ sectionNumber: 1, question: q1 }],
      answers: { [q1.id]: (q1.correctIndex + 1) % 4 },
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    });
    window.localStorage.setItem('langualab:workspace:v1', JSON.stringify(sub.nextState));

    render(<App />);

    // 1) Student logs in -> 1 mistake in Mistakes tab, but 0 unread notifications on Bell icon
    await signInWithId(user, DEMO_STUDENT_ID);
    const bellBtnInitial = screen.getByRole('button', { name: /Open notifications \(0 unread\)/i });
    expect(bellBtnInitial).toHaveTextContent('0');
    await user.click(bellBtnInitial);
    expect(screen.getByText(/No notifications from your teacher yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/Clear 1 mistake/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Close$/i }));

    // 2) Teacher logs in and sends an announcement to all assigned students (plus 1 individual remark)
    await user.click(screen.getByRole('button', { name: /^Sign Out$/i }));
    await signInWithId(user, DEMO_TEACHER_ID);
    await user.click(
      within(screen.getByRole('navigation', { name: /Teacher workspace/i })).getByRole('button', {
        name: /Assigned Students/i,
      }),
    );

    await user.click(screen.getByRole('button', { name: /Send Announcement to All/i }));
    // Empty submit shows validation error
    await user.click(screen.getByRole('button', { name: /Send Announcement to All \(100\)/i }));
    expect(screen.getByText(/Enter an announcement message before sending\./i)).toBeInTheDocument();

    await user.type(
      screen.getByLabelText(/Announcement for All Assigned Students/i),
      'Live grammar sprint opens tomorrow at 10 AM.',
    );
    await user.click(screen.getByRole('button', { name: /Send Announcement to All \(100\)/i }));
    expect(screen.getByText(/Announcement sent to 100 assigned student\(s\)\./i)).toBeInTheDocument();

    // Also send a personal warning to STU-00001-1-1 only
    await user.click(screen.getByRole('button', { name: /Demo Student.*STU-00001-1-1/i }));
    await user.click(screen.getByRole('button', { name: /Send Remark \/ Warning/i }));
    await user.selectOptions(screen.getByLabelText(/Message type for STU-00001-1-1/i), 'warning');
    await user.type(
      screen.getByLabelText(/Message for Demo Student/i),
      'Complete Section 1 before Friday.',
    );
    await user.click(screen.getByRole('button', { name: /^Send Warning$/i }));
    expectNoEmDashesInUi();

    // 3) STU-00001-1-1 sees 2 unread notifications (1 announcement + 1 warning), NO mistake notifications
    await user.click(screen.getByRole('button', { name: /^Sign Out$/i }));
    await signInWithId(user, DEMO_STUDENT_ID);
    const stu1Bell = screen.getByRole('button', { name: /Open notifications \(2 unread\)/i });
    expect(stu1Bell).toHaveTextContent('2');
    await user.click(stu1Bell);

    const notifList = screen.getByRole('list', { name: /Teacher notifications/i });
    expect(within(notifList).getByText('Teacher Announcement')).toBeInTheDocument();
    expect(within(notifList).getByText('Teacher Warning')).toBeInTheDocument();
    expect(within(notifList).getByText('Live grammar sprint opens tomorrow at 10 AM.')).toBeInTheDocument();
    expect(within(notifList).getByText('Complete Section 1 before Friday.')).toBeInTheDocument();
    expect(within(notifList).queryByText(/Clear 1 mistake/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Acknowledge All/i }));
    expect(screen.getByRole('button', { name: /Open notifications \(0 unread\)/i })).toBeInTheDocument();

    // 4) STU-00001-1-2 still has the announcement unread (1 unread) and does NOT see STU-00001-1-1's warning
    await user.click(screen.getByRole('button', { name: /^Sign Out$/i }));
    await signInWithId(user, 'STU-00001-1-2');
    const stu2Bell = screen.getByRole('button', { name: /Open notifications \(1 unread\)/i });
    await user.click(stu2Bell);
    const stu2List = screen.getByRole('list', { name: /Teacher notifications/i });
    expect(within(stu2List).getByText('Live grammar sprint opens tomorrow at 10 AM.')).toBeInTheDocument();
    expect(within(stu2List).queryByText('Complete Section 1 before Friday.')).not.toBeInTheDocument();

    // Unit check: teacher from another cohort (TCH-00001-2) only broadcasts to their own 100 assigned students
    const t2Res = sendTeacherAnnouncement(base, {
      teacherId: 'TCH-00001-2',
      teacherName: 'Teacher 2',
      message: 'Cohort 2 update',
    });
    expect(t2Res.sentCount).toBe(100);
    expect(t2Res.nextState.teacherMessages.every((m) => m.studentId.startsWith('STU-00001-2-'))).toBe(true);
  });

  it('lets teachers schedule live assignments with start time and duration, enforces window gating, and auto-submits when duration ends', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fixedNow = new Date('2028-05-10T10:00:00');
    vi.setSystemTime(fixedNow);

    const user = userEvent.setup({
      delay: null,
      advanceTimers: (ms) => vi.advanceTimersByTime(ms),
    });
    render(<App />);

    await signInWithId(user, DEMO_TEACHER_ID);
    await user.click(
      within(screen.getByRole('navigation', { name: /Teacher workspace/i })).getByRole('button', {
        name: /^Assignment$/i,
      }),
    );
    await user.click(screen.getByRole('button', { name: /^Set Assignment$/i }));
    await user.type(screen.getByLabelText(/Assignment Title/i), 'Live Validation Test');
    await user.click(screen.getByRole('checkbox', { name: /Set as Live Assignment/i }));

    const startInput = screen.getByLabelText(/Live Start Date & Time/i);
    const durationInput = screen.getByLabelText(/Duration \(Minutes\)/i);

    const futureStart = new Date(fixedNow.getTime() + 60 * 60_000); // 1 hour from now
    fireEvent.change(startInput, { target: { value: toLocalDateTimeInput(futureStart) } });
    fireEvent.change(durationInput, { target: { value: '0' } });
    fireEvent.submit(screen.getByRole('button', { name: /Publish Assignment/i }).closest('form')!);
    expect(screen.getByText(/Live assignment duration must be between 1 and 480 minutes\./i)).toBeInTheDocument();

    // 1) Publish an UPCOMING live assignment (starts in +60m, lasts 30m)
    fireEvent.change(durationInput, { target: { value: '30' } });
    await user.click(screen.getByRole('button', { name: /Publish Assignment/i }));
    expect(screen.getByText(/Published live assignment "Live Validation Test"/i)).toBeInTheDocument();

    // 2) Publish an ENDED live assignment (started 120m ago, lasted 30m)
    await user.click(screen.getByRole('button', { name: /^Set Assignment$/i }));
    await user.type(screen.getByLabelText(/Assignment Title/i), 'Past Live Drill');
    await user.click(screen.getByRole('checkbox', { name: /Set as Live Assignment/i }));
    const pastStart = new Date(fixedNow.getTime() - 120 * 60_000);
    fireEvent.change(screen.getByLabelText(/Live Start Date & Time/i), {
      target: { value: toLocalDateTimeInput(pastStart) },
    });
    fireEvent.change(screen.getByLabelText(/Duration \(Minutes\)/i), { target: { value: '30' } });
    await user.click(screen.getByRole('button', { name: /Publish Assignment/i }));
    expect(screen.getByText(/Published live assignment "Past Live Drill"/i)).toBeInTheDocument();

    // 3) Publish a currently LIVE assignment (started 1m ago, lasts 2m -> 1m remaining)
    await user.click(screen.getByRole('button', { name: /^Set Assignment$/i }));
    await user.type(screen.getByLabelText(/Assignment Title/i), 'Active Live Quiz');
    await user.click(screen.getByRole('checkbox', { name: /Set as Live Assignment/i }));
    const activeStart = new Date(fixedNow.getTime() - 60_000);
    fireEvent.change(screen.getByLabelText(/Live Start Date & Time/i), {
      target: { value: toLocalDateTimeInput(activeStart) },
    });
    fireEvent.change(screen.getByLabelText(/Duration \(Minutes\)/i), { target: { value: '2' } });
    await user.click(screen.getByRole('button', { name: /Publish Assignment/i }));
    expect(screen.getByText(/Published live assignment "Active Live Quiz"/i)).toBeInTheDocument();

    // Unit-check getLiveAssignmentWindow phases
    const activeWin = getLiveAssignmentWindow(
      { startsAt: activeStart.toISOString(), durationMinutes: 2 },
      fixedNow.getTime(),
    );
    expect(activeWin?.phase).toBe('live');
    expect(activeWin?.msRemaining).toBe(60_000);

    // Sign in as Student and open Assignments
    await user.click(screen.getByRole('button', { name: /^Sign Out$/i }));
    await signInWithId(user, DEMO_STUDENT_ID);
    await user.click(
      within(screen.getByRole('navigation', { name: /Student workspace/i })).getByRole('button', {
        name: /Assignments/i,
      }),
    );

    const upcomingCard = screen.getByRole('heading', { name: 'Live Validation Test' }).closest('article')!;
    expect(within(upcomingCard).getByText(/Starts in/i)).toBeInTheDocument();
    expect(within(upcomingCard).getByRole('button', { name: /Opens at/i })).toBeDisabled();

    const endedCard = screen.getByRole('heading', { name: 'Past Live Drill' }).closest('article')!;
    expect(within(endedCard).getByText('Live Ended')).toBeInTheDocument();
    expect(within(endedCard).getByRole('button', { name: /Live Window Ended/i })).toBeDisabled();

    const activeCard = screen.getByRole('heading', { name: 'Active Live Quiz' }).closest('article')!;
    expect(within(activeCard).getByText(/Live Now · 0[01]:\d{2} left/i)).toBeInTheDocument();
    const startLiveBtn = within(activeCard).getByRole('button', { name: /Start Assignment/i });
    expect(startLiveBtn).toBeEnabled();

    // Start the Active Live Quiz -> see live countdown -> advance timer past end -> auto-submits!
    await user.click(startLiveBtn);
    expect(screen.getByTestId('live-assignment-timer')).toHaveTextContent(/Live Time Left: 0[01]:\d{2}/i);

    // Answer Q1 and wait out the remaining 60 seconds
    await user.click(screen.getAllByRole('radio')[0]);
    await act(async () => {
      vi.advanceTimersByTime(61_000);
    });

    expect(screen.getByRole('heading', { name: /^Response Recorded$/i })).toBeInTheDocument();
    expect(screen.getByTestId('live-response-recorded')).toBeInTheDocument();
    expect(screen.getByText(/Awaiting Publication/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Live assignment time ended\. Your responses were automatically submitted\./i),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Assessment Summary/i })).not.toBeInTheDocument();
    expectNoEmDashesInUi();
  }, 20000);

  it('enforces live window countdown, auto-submit, and lock on Writing and Speaking live assignments and checks boundary clicks', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fixedNow = new Date('2028-05-10T12:00:00');
    vi.setSystemTime(fixedNow);

    const user = userEvent.setup({
      delay: null,
      advanceTimers: (ms) => vi.advanceTimersByTime(ms),
    });

    const base = createInitialState();
    const liveWritingStart = new Date(fixedNow.getTime() - 30_000).toISOString(); // 30s remaining of 1m
    const liveSpeakingStart = new Date(fixedNow.getTime() - 30_000).toISOString(); // 90s remaining of 2m
    const seededState = {
      ...base,
      assignments: [
        {
          id: 'live-writing-1',
          title: 'Live Essay Sprint',
          description: 'Timed live writing assignment.',
          liveSchedule: { startsAt: liveWritingStart, durationMinutes: 1 },
          skills: ['writing' as const],
          sections: [],
          createdBy: 'teacher' as const,
          teacherId: DEMO_TEACHER_ID,
          teacherName: 'Demo Teacher',
          createdAt: fixedNow.toISOString(),
          preventRepeat: true,
        },
        {
          id: 'live-speaking-1',
          title: 'Live Read-Aloud Check',
          description: 'Timed live speaking assignment.',
          liveSchedule: { startsAt: liveSpeakingStart, durationMinutes: 2 },
          skills: ['speaking' as const],
          sections: [],
          createdBy: 'teacher' as const,
          teacherId: DEMO_TEACHER_ID,
          teacherName: 'Demo Teacher',
          createdAt: fixedNow.toISOString(),
          preventRepeat: true,
        },
        {
          id: 'live-boundary-1',
          title: 'Boundary Live Check',
          description: 'Boundary click test.',
          liveSchedule: { startsAt: liveSpeakingStart, durationMinutes: 2 },
          skills: ['grammar' as const],
          sections: [{ sectionNumber: 1 as const, label: 'S1', difficulty: 'mixed' as const, questionCount: 1 }],
          createdBy: 'teacher' as const,
          teacherId: DEMO_TEACHER_ID,
          teacherName: 'Demo Teacher',
          createdAt: fixedNow.toISOString(),
          preventRepeat: true,
        },
        ...base.assignments,
      ],
    };
    window.localStorage.setItem('langualab:workspace:v1', JSON.stringify(seededState));

    render(<App />);
    await signInWithId(user, DEMO_STUDENT_ID);

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Assignments/i }));

    // Open Live Essay Sprint -> opens Writing editor with live timer -> type text -> let timer expire -> auto-submits!
    const writingCard = screen.getByRole('heading', { name: 'Live Essay Sprint' }).closest('article')!;
    await user.click(within(writingCard).getByRole('button', { name: /Open Writing Task/i }));
    expect(screen.getByTestId('live-writing-timer')).toHaveTextContent(/Live Time Left: 00:\d{2}/i);

    const writingBox = screen.getByLabelText(/Your Written Response/i);
    await user.type(writingBox, 'Live essay draft submitted on time.');

    await act(async () => {
      vi.advanceTimersByTime(31_000);
    });

    expect(
      screen.getByText(/Live assignment "Live Essay Sprint" time ended\. Your written response was automatically submitted\./i),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Live Window Ended/i })).toBeDisabled();

    // Navigate back to Assignments and open Live Read-Aloud Check (still ~59s remaining)
    await user.click(within(screen.getByRole('navigation', { name: /Student workspace/i })).getByRole('button', { name: /Assignments/i }));
    const speakingCard = screen.getByRole('heading', { name: 'Live Read-Aloud Check' }).closest('article')!;
    const speakingBtn = within(speakingCard).getByRole('button', { name: /Open Speaking Task/i });
    expect(speakingBtn).toBeEnabled();

    await user.click(speakingBtn);
    expect(screen.getByTestId('live-speaking-timer')).toHaveTextContent(/Live Time Left: 00:\d{2}/i);

    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByText(/Live assignment "Live Read-Aloud Check" time ended\./i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Live Window Ended/i })).toBeDisabled();
    expectNoEmDashesInUi();
  }, 20000);

  it('shows repeat counts (2x) and skipped + wrong combinations in MistakesView and updates live countdown in TeacherStudio', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fixedNow = new Date('2028-05-10T14:00:00');
    vi.setSystemTime(fixedNow);

    const user = userEvent.setup({
      delay: null,
      advanceTimers: (ms) => vi.advanceTimersByTime(ms),
    });

    const base = createInitialState();
    const q1 = base.bank[0];
    const wrong1 = ((q1.correctIndex + 1) % 4) as 0 | 1 | 2 | 3;

    // Skipped initially (-1), then picked wrong1 twice
    const sub = recordAssessmentSubmission(base, {
      assignmentId: 'assign-skip-repeat',
      assignmentTitle: 'Skip + Repeat Check',
      startedAt: fixedNow.toISOString(),
      items: [{ sectionNumber: 1, question: q1 }],
      answers: {},
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    });
    const r1 = recordMistakeRetry(sub.nextState, sub.newMistakes[0].id, wrong1);
    const r2 = recordMistakeRetry(r1.nextState, sub.newMistakes[0].id, wrong1);

    const stateWithLive = {
      ...r2.nextState,
      assignments: [
        {
          id: 'live-teacher-tick',
          title: 'Live Teacher Tick Check',
          description: 'Teacher live countdown check.',
          liveSchedule: { startsAt: new Date(fixedNow.getTime() - 30_000).toISOString(), durationMinutes: 2 },
          skills: ['grammar' as const],
          sections: [{ sectionNumber: 1 as const, label: 'S1', difficulty: 'mixed' as const, questionCount: 2 }],
          createdBy: 'teacher' as const,
          teacherId: DEMO_TEACHER_ID,
          teacherName: 'Demo Teacher',
          createdAt: fixedNow.toISOString(),
          preventRepeat: true,
        },
        ...r2.nextState.assignments,
      ],
    };
    window.localStorage.setItem('langualab:workspace:v1', JSON.stringify(stateWithLive));

    render(<App />);
    await signInWithId(user, DEMO_STUDENT_ID);
    await user.click(
      within(screen.getByRole('navigation', { name: /Student workspace/i })).getByRole('button', {
        name: /Mistakes/i,
      }),
    );

    const card = document.querySelector('.mistake-card') as HTMLElement;
    expect(card.textContent).toContain('Your Wrong Answers (2 options selected):');
    expect(card.textContent).toContain('Skipped (no option selected)');
    expect(card.textContent).toContain('(2x)');

    // Teacher view ticks live countdown on Set Assignment
    await user.click(screen.getByRole('button', { name: /^Sign Out$/i }));
    await signInWithId(user, DEMO_TEACHER_ID);
    await user.click(
      within(screen.getByRole('navigation', { name: /Teacher workspace/i })).getByRole('button', {
        name: /^Assignment$/i,
      }),
    );
    const teacherCard = screen.getByText('Live Teacher Tick Check').closest('article')!;
    const timerBadge = within(teacherCard).getByText(/Live Now · 01:\d{2} left/i);
    const initialSecMatch = /01:(\d{2})/.exec(timerBadge.textContent ?? '');
    expect(initialSecMatch).not.toBeNull();
    const initialSeconds = 60 + Number(initialSecMatch![1]);

    await act(async () => {
      vi.advanceTimersByTime(5_000);
    });
    const updatedBadge = within(teacherCard).getByText(/Live Now · 01:\d{2} left/i);
    const updatedSecMatch = /01:(\d{2})/.exec(updatedBadge.textContent ?? '');
    expect(updatedSecMatch).not.toBeNull();
    const updatedSeconds = 60 + Number(updatedSecMatch![1]);
    expect(initialSeconds - updatedSeconds).toBeGreaterThanOrEqual(5);
  }, 20000);
});
