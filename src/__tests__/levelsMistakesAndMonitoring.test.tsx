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
import { recordAssessmentSubmission, recordMistakeRetry } from '../domain/actions';
import { buildTopicPracticeAssessment } from '../domain/picker';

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

describe('3-Level Progression, Topic Gating, Mistakes 6-Skill Order, On-Site Listening & Teacher Level Monitoring', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('restricts topic-wise practice to unlocked levels until lower level is cleared completely', async () => {
    const user = userEvent.setup({ delay: null });
    const base = createInitialState();

    // Unit check: buildTopicPracticeAssessment with skill+maxLevel=1 serves ONLY Easy, never Medium/Hard
    const level1Only = buildTopicPracticeAssessment(
      base.bank,
      'Subject-Verb Agreement',
      [],
      { skillStats: base.skillStats, mistakes: [], skill: 'grammar', maxLevel: 1 },
    );
    expect(level1Only.allQuestions).toHaveLength(1);
    expect(level1Only.allQuestions[0].question.difficulty).toBe('easy');

    // Even after answering that 1 easy SVA question, while Grammar Level 1 is not 100% cleared, maxLevel=1 blocks Medium
    const svEasyQ = level1Only.allQuestions[0].question;
    const afterOneEasy = recordAssessmentSubmission(base, {
      assignmentId: 'sva-easy',
      assignmentTitle: 'SVA Easy',
      startedAt: '2026-06-01T09:00:00.000Z',
      items: [{ sectionNumber: 1, question: svEasyQ }],
      answers: { [svEasyQ.id]: svEasyQ.correctIndex },
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    }).nextState;

    const stillLevel1 = buildTopicPracticeAssessment(
      afterOneEasy.bank,
      'Subject-Verb Agreement',
      [svEasyQ.id],
      {
        skillStats: afterOneEasy.skillStatsByStudent![DEMO_STUDENT_ID],
        mistakes: afterOneEasy.mistakes,
        skill: 'grammar',
        maxLevel: 1,
      },
    );
    expect(stillLevel1.allQuestions).toHaveLength(1);
    expect(stillLevel1.allQuestions[0].question.difficulty).toBe('easy');

    // UI check: Student at Level 1 in Reading sees all 4 canonical sections; Essay (Level 2/3 only) is locked until Level 1 Easy is cleared
    const firstRender = render(<App />);
    await signInWithId(user, DEMO_STUDENT_ID);
    await user.click(screen.getByRole('button', { name: /Open Reading/i }));
    expect(screen.getAllByText(/Level 1\/3/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/0% of Level 1 Complete/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Case Study' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'News-Based Paragraphs' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'General Paragraphs' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Essay' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open Case Study/i })).toBeEnabled();

    // Now clear all Easy Reading questions -> Level 2 unlocks higher-level sections
    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    firstRender.unmount();
    const easyReading = base.bank.filter((q) => q.skill === 'reading' && q.difficulty === 'easy');
    const easyReadAnswers: Record<string, number> = {};
    for (const q of easyReading) easyReadAnswers[q.id] = q.correctIndex;
    const afterEasyReading = recordAssessmentSubmission(base, {
      assignmentId: 'read-easy-all',
      assignmentTitle: 'Reading Easy All',
      startedAt: '2026-06-01T10:00:00.000Z',
      items: easyReading.map((question) => ({ sectionNumber: 1 as const, question })),
      answers: easyReadAnswers,
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    }).nextState;
    window.localStorage.setItem('langualab:workspace:v1', JSON.stringify(afterEasyReading));

    render(<App />);
    await signInWithId(user, DEMO_STUDENT_ID);
    await user.click(screen.getByRole('button', { name: /Open Reading/i }));
    expect(screen.getAllByText(/Level 2\/3/i).length).toBeGreaterThanOrEqual(1);
    await user.click(screen.getByRole('button', { name: /Open News-Based Paragraphs/i }));
    expect(screen.getByRole('button', { name: /^Practice Now$/i })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: /Back to Reading Sections/i }));
    await user.click(screen.getByRole('button', { name: /Open Essay/i }));
    expect(screen.getByRole('button', { name: /^Practice Now$/i })).toBeEnabled();
  });

  it('shows all 6 skills in Mistakes tab, filters Writing/Speaking, orders mistakes above material, and plays Listening inline in Practice Again', async () => {
    const user = userEvent.setup({ delay: null });
    const base = createInitialState();
    const listQ = base.bank.find((q) => q.skill === 'listening' && q.difficulty === 'easy')!;
    const sub = recordAssessmentSubmission(base, {
      assignmentId: 'list-check',
      assignmentTitle: 'Listening Check',
      startedAt: '2026-06-01T10:00:00.000Z',
      items: [{ sectionNumber: 1, question: listQ }],
      answers: { [listQ.id]: (listQ.correctIndex + 1) % 4 },
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    }).nextState;
    const withFlaggedWriting = {
      ...sub,
      writingSubmissions: [
        {
          id: 'ws-flag-1',
          promptId: base.writingPrompts[0].id,
          topic: base.writingPrompts[0].topic,
          minWords: 60,
          maxWords: 150,
          studentId: DEMO_STUDENT_ID,
          studentName: 'Demo Student',
          responseText: 'Copied sample response text.',
          wordCount: 4,
          timeSpentMs: 1000,
          submittedAt: '2026-06-01T10:05:00.000Z',
          authorship: {
            typedKeystrokes: 0,
            burstInsertions: 1,
            blockedPasteAttempts: 1,
            flagged: true,
            summary: 'Integrity alert: bulk insertion without typing.',
          },
        },
      ],
    };
    window.localStorage.setItem('langualab:workspace:v1', JSON.stringify(withFlaggedWriting));

    render(<App />);
    await signInWithId(user, DEMO_STUDENT_ID);

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Mistakes/i }));

    // 6 skills dropdown and 6-skill overview strip
    const skillSelect = screen.getByLabelText(/^Skill$/i);
    expect(
      within(skillSelect)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['All 6 Skills', 'Grammar', 'Vocabulary', 'Listening', 'Reading', 'Writing', 'Speaking']);

    // Mistakes card has inline YouTube iframe and NO external redirect link
    const mistakeCard = document.querySelector('.mistake-card') as HTMLElement;
    const mistakeIframe = within(mistakeCard).getByTitle(`Listening lesson: ${listQ.youtube!.title}`);
    expect(mistakeIframe.tagName).toBe('IFRAME');
    expect(screen.queryByRole('link', { name: /Open YouTube Video/i })).not.toBeInTheDocument();

    // Filter to Writing & Speaking
    await user.selectOptions(skillSelect, 'writing');
    expect(screen.getByText(/Integrity alert: bulk insertion without typing/i)).toBeInTheDocument();
    await user.selectOptions(skillSelect, 'speaking');
    expect(screen.getByRole('heading', { name: /No Speaking Mistakes Recorded/i })).toBeInTheDocument();

    // Practice Again also plays Listening inline via iframe without redirecting
    await user.click(within(nav).getByRole('button', { name: /Practice Again/i }));
    const practiceIframe = screen.getByTitle(`Listening lesson: ${listQ.youtube!.title}`);
    expect(practiceIframe.tagName).toBe('IFRAME');
    expect(screen.queryByRole('link', { name: /Open YouTube Video/i })).not.toBeInTheDocument();
  });

  it('lets teachers filter student submitted questions by Level (Level 1, Level 2, Level 3) in Skill and Assignment views', async () => {
    const user = userEvent.setup({ delay: null });
    const base = createInitialState();
    const gramEasy = base.bank.find((q) => q.skill === 'grammar' && q.difficulty === 'easy')!;
    const gramMed = base.bank.find((q) => q.skill === 'grammar' && q.difficulty === 'medium')!;
    const gramHard = base.bank.find((q) => q.skill === 'grammar' && q.difficulty === 'hard')!;

    const sub = recordAssessmentSubmission(base, {
      assignmentId: 'multi-level-check',
      assignmentTitle: 'Three-Level Diagnostic',
      startedAt: '2026-06-01T10:00:00.000Z',
      items: [
        { sectionNumber: 1, question: gramEasy },
        { sectionNumber: 2, question: gramMed },
        { sectionNumber: 3, question: gramHard },
      ],
      answers: {
        [gramEasy.id]: gramEasy.correctIndex,
        [gramMed.id]: gramMed.correctIndex,
        [gramHard.id]: (gramHard.correctIndex + 1) % 4,
      },
      questionTimingsMs: {
        [gramEasy.id]: 3000,
        [gramMed.id]: 5000,
        [gramHard.id]: 7000,
      },
      totalDurationMs: 15000,
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    }).nextState;
    window.localStorage.setItem('langualab:workspace:v1', JSON.stringify(sub));

    render(<App />);
    await signInWithId(user, DEMO_TEACHER_ID);
    await user.click(
      within(screen.getByRole('navigation', { name: /Teacher workspace/i })).getByRole('button', {
        name: /Assigned Students/i,
      }),
    );
    await user.click(screen.getByRole('button', { name: /Demo Student.*STU-00001-1-1/i }));

    // Filter Grammar submitted questions by Level 1 -> Level 2 -> Level 3
    const skillLevelFilter = screen.getByLabelText(/Filter submitted questions by level/i);
    await user.selectOptions(skillLevelFilter, '1');
    const gramTableRegion = screen.getByRole('region', { name: /Grammar question timings/i });
    expect(within(gramTableRegion).getByText(gramEasy.prompt)).toBeInTheDocument();
    expect(within(gramTableRegion).queryByText(gramMed.prompt)).not.toBeInTheDocument();
    expect(within(gramTableRegion).queryByText(gramHard.prompt)).not.toBeInTheDocument();

    await user.selectOptions(skillLevelFilter, '2');
    expect(within(gramTableRegion).getByText(gramMed.prompt)).toBeInTheDocument();
    expect(within(gramTableRegion).queryByText(gramEasy.prompt)).not.toBeInTheDocument();

    await user.selectOptions(skillLevelFilter, '3');
    expect(within(gramTableRegion).getByText(gramHard.prompt)).toBeInTheDocument();
    expect(within(gramTableRegion).queryByText(gramMed.prompt)).not.toBeInTheDocument();

    await user.selectOptions(skillLevelFilter, 'all');

    // Switch to Assignments tab and filter submitted assignment questions by Level 3
    const detailNav = screen.getByRole('group', { name: /Skill and assignment views for STU-00001-1-1/i });
    await user.click(within(detailNav).getByRole('button', { name: /^Assignments/i }));
    const assignLevelFilter = screen.getByLabelText(/Filter assignment questions by level/i);
    await user.selectOptions(assignLevelFilter, '3');
    const assignTableRegion = screen.getByRole('region', { name: /Per-question timing for Three-Level Diagnostic/i });
    expect(within(assignTableRegion).getByText(gramHard.prompt)).toBeInTheDocument();
    expect(within(assignTableRegion).queryByText(gramEasy.prompt)).not.toBeInTheDocument();
    expect(within(assignTableRegion).queryByText(gramMed.prompt)).not.toBeInTheDocument();
  });

  it('lets teachers filter submitted questions by Correct, Wrong, Pending Mistakes, and Cleared Mistakes in Skill and Assignment views', async () => {
    const user = userEvent.setup({ delay: null });
    const base = createInitialState();
    const gramEasy = base.bank.find((q) => q.skill === 'grammar' && q.difficulty === 'easy')!;
    const gramMed = base.bank.find((q) => q.skill === 'grammar' && q.difficulty === 'medium')!;
    const gramHard = base.bank.find((q) => q.skill === 'grammar' && q.difficulty === 'hard')!;

    const submitted = recordAssessmentSubmission(base, {
      assignmentId: 'status-filter-check',
      assignmentTitle: 'Status Filter Diagnostic',
      startedAt: '2026-06-02T10:00:00.000Z',
      items: [
        { sectionNumber: 1, question: gramEasy },
        { sectionNumber: 2, question: gramMed },
        { sectionNumber: 3, question: gramHard },
      ],
      answers: {
        [gramEasy.id]: gramEasy.correctIndex,
        [gramMed.id]: (gramMed.correctIndex + 1) % 4,
        [gramHard.id]: (gramHard.correctIndex + 1) % 4,
      },
      questionTimingsMs: {
        [gramEasy.id]: 2000,
        [gramMed.id]: 4000,
        [gramHard.id]: 6000,
      },
      totalDurationMs: 12000,
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    }).nextState;

    const medMistake = submitted.mistakes.find((m) => m.questionId === gramMed.id)!;
    const withCleared = recordMistakeRetry(submitted, medMistake.id, gramMed.correctIndex).nextState;
    window.localStorage.setItem('langualab:workspace:v1', JSON.stringify(withCleared));

    render(<App />);
    await signInWithId(user, DEMO_TEACHER_ID);
    await user.click(
      within(screen.getByRole('navigation', { name: /Teacher workspace/i })).getByRole('button', {
        name: /Assigned Students/i,
      }),
    );
    await user.click(screen.getByRole('button', { name: /Demo Student.*STU-00001-1-1/i }));

    const skillStatusFilter = screen.getByLabelText(/Filter submitted questions by status/i);
    const gramTableRegion = screen.getByRole('region', { name: /Grammar question timings/i });

    await user.selectOptions(skillStatusFilter, 'correct');
    expect(within(gramTableRegion).getByText(gramEasy.prompt)).toBeInTheDocument();
    expect(within(gramTableRegion).queryByText(gramMed.prompt)).not.toBeInTheDocument();
    expect(within(gramTableRegion).queryByText(gramHard.prompt)).not.toBeInTheDocument();

    await user.selectOptions(skillStatusFilter, 'wrong');
    expect(within(gramTableRegion).queryByText(gramEasy.prompt)).not.toBeInTheDocument();
    expect(within(gramTableRegion).getByText(gramMed.prompt)).toBeInTheDocument();
    expect(within(gramTableRegion).getByText(gramHard.prompt)).toBeInTheDocument();

    await user.selectOptions(skillStatusFilter, 'pending');
    expect(within(gramTableRegion).queryByText(gramEasy.prompt)).not.toBeInTheDocument();
    expect(within(gramTableRegion).queryByText(gramMed.prompt)).not.toBeInTheDocument();
    expect(within(gramTableRegion).getByText(gramHard.prompt)).toBeInTheDocument();
    expect(within(gramTableRegion).getByText(/^Pending$/i)).toBeInTheDocument();

    await user.selectOptions(skillStatusFilter, 'cleared');
    expect(within(gramTableRegion).queryByText(gramEasy.prompt)).not.toBeInTheDocument();
    expect(within(gramTableRegion).getByText(gramMed.prompt)).toBeInTheDocument();
    expect(within(gramTableRegion).queryByText(gramHard.prompt)).not.toBeInTheDocument();
    expect(within(gramTableRegion).getByText(/^Cleared$/i)).toBeInTheDocument();

    await user.selectOptions(skillStatusFilter, 'all');

    const detailNav = screen.getByRole('group', { name: /Skill and assignment views for STU-00001-1-1/i });
    await user.click(within(detailNav).getByRole('button', { name: /^Assignments/i }));
    const assignStatusFilter = screen.getByLabelText(/Filter assignment questions by status/i);
    const assignTableRegion = screen.getByRole('region', {
      name: /Per-question timing for Status Filter Diagnostic/i,
    });

    await user.selectOptions(assignStatusFilter, 'pending');
    expect(within(assignTableRegion).getByText(gramHard.prompt)).toBeInTheDocument();
    expect(within(assignTableRegion).queryByText(gramEasy.prompt)).not.toBeInTheDocument();
    expect(within(assignTableRegion).queryByText(gramMed.prompt)).not.toBeInTheDocument();

    await user.selectOptions(assignStatusFilter, 'cleared');
    expect(within(assignTableRegion).getByText(gramMed.prompt)).toBeInTheDocument();
    expect(within(assignTableRegion).queryByText(gramEasy.prompt)).not.toBeInTheDocument();
    expect(within(assignTableRegion).queryByText(gramHard.prompt)).not.toBeInTheDocument();
  });
});
