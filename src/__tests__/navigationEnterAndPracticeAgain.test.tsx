import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { TestRunner } from '../components/TestRunner';
import { createInitialState } from '../data/seedBank';
import {
  DEMO_STUDENT_ID,
  DEMO_STUDENT_PASSWORD,
  DEMO_TEACHER_ID,
  DEMO_TEACHER_PASSWORD,
} from '../domain/accessIds';
import { recordAssessmentSubmission } from '../domain/actions';
import type { BuiltAssessment } from '../domain/picker';

async function signInWithId(
  user: ReturnType<typeof userEvent.setup>,
  id: string,
  password = id.startsWith('TCH-') ? DEMO_TEACHER_PASSWORD : DEMO_STUDENT_PASSWORD,
) {
  const input = screen.getByLabelText(/^Access ID$/i);
  const pwInput = screen.getByLabelText(/^Password$/i);
  await user.clear(input);
  await user.type(input, id);
  await user.clear(pwInput);
  await user.type(pwInput, password);
  await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
}

describe('Teacher Top Bar, Hidden Copy-Paste Badge, MCQ Enter Advance, Practice Again & Mistakes Review', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('places Home, Set Questions, Assigned Students, Assignment, and Question Bank in the Teacher top bar', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);
    await signInWithId(user, DEMO_TEACHER_ID);

    const teacherNav = screen.getByRole('navigation', { name: /Teacher workspace/i });
    const navButtons = within(teacherNav).getAllByRole('button');
    expect(navButtons.map((b) => b.textContent?.replace(/\d+/g, '').trim())).toEqual([
      'Home',
      'Set Questions',
      'Assigned Students',
      'Assignment',
      'Question Bank',
      'Leaderboard',
    ]);
    expect(within(teacherNav).getByRole('button', { name: /^Home$/i })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('heading', { name: /Class Overview/i })).toBeInTheDocument();

    await user.click(within(teacherNav).getByRole('button', { name: /Assigned Students/i }));
    expect(within(teacherNav).getByRole('button', { name: /Assigned Students/i })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('heading', { name: /^Assigned Students$/i })).toBeInTheDocument();

    await user.click(within(teacherNav).getByRole('button', { name: /^Set Questions$/i }));
    await user.click(screen.getByRole('button', { name: /Add Grammar Question/i }));
    expect(screen.getByRole('heading', { name: /Add Grammar Question/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /YouTube & Topic Question Set/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Skill Module/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Bulk Upload \(CSV \/ JSON\)/i }));
    expect(screen.getByRole('heading', { name: /Bulk Upload Questions/i })).toBeInTheDocument();

    await user.click(within(teacherNav).getByRole('button', { name: /^Assignment$/i }));
    expect(within(teacherNav).getByRole('button', { name: /^Assignment$/i })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('heading', { name: /^Assignments$/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Set Assignment$/i }));
    expect(screen.getByRole('heading', { name: /^Set Assignment$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Bulk Upload \(CSV \/ JSON\)/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/Number of Questions/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Enforce zero repetition/i)).not.toBeInTheDocument();

    await user.click(within(teacherNav).getByRole('button', { name: /Question Bank/i }));
    expect(within(teacherNav).getByRole('button', { name: /Question Bank/i })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('region', { name: /Classroom question bank table/i })).toBeInTheDocument();

    await user.click(within(teacherNav).getByRole('button', { name: /^Home$/i }));
    expect(within(teacherNav).getByRole('button', { name: /^Home$/i })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('heading', { name: /Class Overview/i })).toBeInTheDocument();
    await user.click(within(teacherNav).getByRole('button', { name: /^Set Questions$/i }));
    expect(screen.getByRole('heading', { name: /Add Questions by Skill & Difficulty/i })).toBeInTheDocument();
  });

  it('never displays Copy-Paste Blocked anywhere in assessment UI while keeping the block popup active', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);
    await signInWithId(user, DEMO_STUDENT_ID);

    await user.click(screen.getByRole('button', { name: /Open Grammar/i }));
    await user.click(screen.getByRole('button', { name: /Practice Grammar/i }));

    expect(screen.queryByText(/Copy-Paste Blocked/i)).not.toBeInTheDocument();

    let pasteEvt!: Event;
    act(() => {
      pasteEvt = new Event('paste', { bubbles: true, cancelable: true });
      document.dispatchEvent(pasteEvt);
    });
    expect(pasteEvt.defaultPrevented).toBe(true);
    expect(screen.getByText(/Copy-Paste Guard Active/i)).toBeInTheDocument();
    expect(screen.queryByText(/Copy-Paste Blocked/i)).not.toBeInTheDocument();
  });

  it('advances MCQ questions on Enter only after selecting an option and respects dialogs and Previous Question button', async () => {
    const user = userEvent.setup({ delay: null });
    const base = createInitialState();
    const qs = base.bank.slice(0, 3);
    const built: BuiltAssessment = {
      assignmentId: 'enter-check',
      assignmentTitle: 'Enter Navigation Check',
      sections: [
        {
          sectionNumber: 1,
          label: 'Section 1',
          difficulty: 'easy',
          requestedCount: 3,
          questions: qs,
        },
      ],
      allQuestions: qs.map((question) => ({ sectionNumber: 1 as const, question })),
      shortages: [],
      totalRequested: 3,
      totalSelected: 3,
    };

    const onSubmit = vi.fn((answers, startedAt) => {
      const res = recordAssessmentSubmission(base, {
        assignmentId: built.assignmentId,
        assignmentTitle: built.assignmentTitle,
        startedAt,
        items: built.allQuestions,
        answers,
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

    expect(screen.getByText(/Question 1 of 3/i)).toBeInTheDocument();

    // Pressing Enter before selecting an option must NOT advance
    await user.keyboard('{Enter}');
    expect(screen.getByText(/Question 1 of 3/i)).toBeInTheDocument();

    // Select an option on Q1 and press Enter -> moves to Q2
    await user.click(screen.getAllByRole('radio')[0]);
    await user.keyboard('{Enter}');
    expect(screen.getByText(/Question 2 of 3/i)).toBeInTheDocument();

    // Focusing Previous Question button and pressing Enter goes back to Q1 (does not advance)
    const prevBtn = screen.getByRole('button', { name: /Previous Question/i });
    prevBtn.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByText(/Question 1 of 3/i)).toBeInTheDocument();

    // Open Exit dialog and press Enter inside dialog -> does not skip to Q2 behind dialog
    await user.click(screen.getByRole('button', { name: /Exit Without Saving/i }));
    expect(screen.getByRole('heading', { name: /Exit assessment without submitting\?/i })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Enter', bubbles: true });
    expect(screen.getByText(/Question 1 of 3/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Return to Question/i }));

    // Advance from Q1 -> Q2 -> Q3 via Enter and verify focus lands in the next question's radio group
    await user.click(screen.getAllByRole('radio')[0]);
    await user.keyboard('{Enter}');
    expect(screen.getByText(/Question 2 of 3/i)).toBeInTheDocument();
    expect(screen.getAllByRole('radio').some((r) => r === document.activeElement)).toBe(true);
    await user.click(screen.getAllByRole('radio')[1]);
    await user.keyboard('{Enter}');
    expect(screen.getByText(/Question 3 of 3/i)).toBeInTheDocument();
    expect(screen.getAllByRole('radio').some((r) => r === document.activeElement)).toBe(true);

    // Pressing Enter on the last question after selecting does not auto-submit
    await user.click(screen.getAllByRole('radio')[2]);
    await user.keyboard('{Enter}');
    expect(screen.getByText(/Question 3 of 3/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    // Even if an external <dialog open> is rendered while on Q2, Enter does not advance to Q3 behind it
    await user.click(screen.getByRole('button', { name: /Previous Question/i }));
    expect(screen.getByText(/Question 2 of 3/i)).toBeInTheDocument();
    await user.click(screen.getAllByRole('radio')[0]);
    const externalDialog = document.createElement('dialog');
    externalDialog.setAttribute('open', '');
    document.body.appendChild(externalDialog);
    try {
      fireEvent.keyDown(window, { key: 'Enter', bubbles: true });
      expect(screen.getByText(/Question 2 of 3/i)).toBeInTheDocument();
    } finally {
      externalDialog.remove();
    }
  });

  it('keeps focus on failed Practice Again item, wraps focus from last card to earlier unresolved card, and retries new choice on Enter in clearance quiz', async () => {
    const user = userEvent.setup({ delay: null });
    const base = createInitialState();
    const customQ = {
      id: 'teacher-no-material-1',
      skill: 'grammar' as const,
      difficulty: 'easy' as const,
      topic: 'Bare Infinitives Edge',
      prompt: 'Choose the bare infinitive after "let": They let him ___ early.',
      options: ['leave', 'to leave', 'leaving', 'left'] as [string, string, string, string],
      correctIndex: 0 as const,
      explanation: 'Causative "let" takes an object followed by a bare infinitive.',
      source: 'teacher' as const,
      createdAt: '2026-06-01T08:00:00.000Z',
    };
    const gramQ2 = base.bank.find((q) => q.id === 'gram-e-02')!;
    const stateWithCustom = { ...base, bank: [customQ, ...base.bank] };

    const seeded = recordAssessmentSubmission(stateWithCustom, {
      assignmentId: 'assign-edge-retry',
      assignmentTitle: 'Edge Retry Diagnostics',
      startedAt: '2026-06-01T09:00:00.000Z',
      items: [
        { sectionNumber: 1, question: customQ },
        { sectionNumber: 1, question: gramQ2 },
      ],
      answers: {
        [customQ.id]: 1,
        [gramQ2.id]: ((gramQ2.correctIndex + 1) % 4) as 0 | 1 | 2 | 3,
      },
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    });
    window.localStorage.setItem('langualab:workspace:v1', JSON.stringify(seeded.nextState));

    render(<App />);
    await signInWithId(user, DEMO_STUDENT_ID);

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Mistakes/i }));
    const customCard = Array.from(document.querySelectorAll('.mistake-card')).find((el) =>
      el.textContent?.includes(customQ.prompt),
    ) as HTMLElement;
    expect(customCard).toBeTruthy();
    expect(customCard.textContent).toContain('Material to Improve (Bare Infinitives Edge)');

    await user.click(within(nav).getByRole('button', { name: /Practice Again/i }));
    const practiceCards = Array.from(document.querySelectorAll('.mistake-card')) as HTMLElement[];
    expect(practiceCards).toHaveLength(2);
    const firstCard = practiceCards[0];
    const secondCard = practiceCards[1];
    const firstQ = firstCard.textContent?.includes(customQ.prompt) ? customQ : gramQ2;
    const secondQ = secondCard.textContent?.includes(customQ.prompt) ? customQ : gramQ2;

    // Wrong answer + Enter on first card must NOT jump focus to second card
    const firstWrongIdx = (firstQ.correctIndex + 1) % 4;
    const firstOtherWrongIdx = (firstQ.correctIndex + 2) % 4;
    const firstWrongRadio = within(firstCard).getAllByRole('radio')[firstWrongIdx] as HTMLInputElement;
    await user.click(firstWrongRadio);
    await user.keyboard('{Enter}');
    expect(within(firstCard).getByRole('status')).toHaveTextContent(/Incorrect/i);
    expect(secondCard.contains(document.activeElement)).toBe(false);

    // Selecting another option clears the stale error banner
    await user.click(within(firstCard).getAllByRole('radio')[firstOtherWrongIdx]);
    expect(within(firstCard).queryByRole('status')).not.toBeInTheDocument();

    // Clearing the LAST card via Enter while the first card is still unresolved wraps focus to the first card
    const secondCorrectRadio = within(secondCard).getAllByRole('radio')[secondQ.correctIndex] as HTMLInputElement;
    await user.click(secondCorrectRadio);
    await user.keyboard('{Enter}');
    expect(within(secondCard).getByRole('status')).toHaveTextContent(/Correct! Cleared/i);
    expect(firstCard.contains(document.activeElement)).toBe(true);

    // Launch Practice Again Quiz for the remaining item (firstQ), verify NO immediate reveal,
    // and Enter completes the quiz to reveal the Clearance Session Summary.
    await user.click(screen.getByRole('button', { name: /Start Practice Again Quiz \(1\)/i }));
    const wrongQuizIdx = (firstQ.correctIndex + 1) % 4;
    await user.click(screen.getAllByRole('radio')[wrongQuizIdx]);
    expect(screen.queryByText(/Incorrect again/i)).not.toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('heading', { name: /Clearance Session Summary/i })).toBeInTheDocument();
    expect(screen.getByText(/1 Still Incorrect/i)).toBeInTheDocument();
  });

  it('separates Mistakes (showing wrong answer, correct answer, logic, materials, no reminders) from Practice Again (blind reattempt)', async () => {
    const user = userEvent.setup({ delay: null });
    const base = createInitialState();
    const gramQ1 = base.bank.find((q) => q.id === 'gram-e-01')!;
    const gramQ2 = base.bank.find((q) => q.id === 'gram-e-02')!;
    const wrongIdx1 = ((gramQ1.correctIndex + 1) % 4) as 0 | 1 | 2 | 3;

    const seeded = recordAssessmentSubmission(base, {
      assignmentId: 'assign-sep-test',
      assignmentTitle: 'Grammar Diagnostics',
      startedAt: '2026-06-01T09:00:00.000Z',
      items: [
        { sectionNumber: 1, question: gramQ1 },
        { sectionNumber: 1, question: gramQ2 },
      ],
      answers: {
        [gramQ1.id]: wrongIdx1,
        // gramQ2 intentionally skipped (-1)
      },
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    });
    window.localStorage.setItem('langualab:workspace:v1', JSON.stringify(seeded.nextState));

    render(<App />);
    await signInWithId(user, DEMO_STUDENT_ID);

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    const navLabels = within(nav)
      .getAllByRole('button')
      .map((b) => b.textContent?.replace(/\d+/g, '').trim());
    expect(navLabels).toEqual(['Home', 'Mistakes', 'Practice Again', 'Assignments', 'Leaderboard']);

    // 1) Mistakes tab shows wrong answer, correct answer, logic/concept, and study materials, without reminders
    await user.click(within(nav).getByRole('button', { name: /Mistakes/i }));
    expect(screen.queryByText(/Active Clearance Reminders/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Send Reminder Now/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pause Timed Reminders/i })).not.toBeInTheDocument();

    const letters = ['A', 'B', 'C', 'D'] as const;
    const mistakeCards = Array.from(document.querySelectorAll('.mistake-card')) as HTMLElement[];
    expect(mistakeCards).toHaveLength(2);

    const cardForQ1 = mistakeCards.find((el) => el.textContent?.includes(gramQ1.prompt))!;
    expect(cardForQ1.textContent).toContain(
      `Your Answer (Incorrect): ${letters[wrongIdx1]}. ${gramQ1.options[wrongIdx1]}`,
    );
    expect(cardForQ1.textContent).toContain(
      `Correct Answer: ${letters[gramQ1.correctIndex]}. ${gramQ1.options[gramQ1.correctIndex]}`,
    );
    expect(cardForQ1.textContent).toContain(`Logic / Concept: ${gramQ1.explanation}`);
    expect(cardForQ1.textContent).toContain('Material to Improve');

    const cardForQ2 = mistakeCards.find((el) => el.textContent?.includes(gramQ2.prompt))!;
    expect(cardForQ2.textContent).toContain('Your Answer (Incorrect): Skipped (no option selected)');
    expect(cardForQ2.textContent).toContain(
      `Correct Answer: ${letters[gramQ2.correctIndex]}. ${gramQ2.options[gramQ2.correctIndex]}`,
    );

    // 2) Practice Again tab lets student reattempt WITHOUT seeing previous answer or spoilers
    await user.click(within(nav).getByRole('button', { name: /Practice Again/i }));
    expect(screen.getByRole('heading', { level: 1, name: /^Practice Again$/i })).toBeInTheDocument();

    const practiceCards = Array.from(document.querySelectorAll('.mistake-card')) as HTMLElement[];
    expect(practiceCards).toHaveLength(2);
    for (const card of practiceCards) {
      expect(card.textContent).not.toContain('Your Answer (Incorrect)');
      expect(card.textContent).not.toContain('Your previous answer');
      expect(card.textContent).not.toContain('Skipped (no option selected)');
      expect(card.textContent).not.toContain('Correct Answer:');
      expect(card.textContent).not.toContain(gramQ1.explanation);
      expect(card.textContent).not.toContain(gramQ2.explanation);
    }

    // Wrong reattempt keeps previous answer hidden and does not reveal correct answer
    const practiceQ1 = practiceCards.find((el) => el.textContent?.includes(gramQ1.prompt))!;
    const wrongAgain = (gramQ1.correctIndex + 2) % 4;
    await user.click(within(practiceQ1).getAllByRole('radio')[wrongAgain]);
    await user.click(within(practiceQ1).getByRole('button', { name: /Submit Answer/i }));
    expect(within(practiceQ1).getByRole('status')).toHaveTextContent(/Incorrect/i);
    expect(practiceQ1.textContent).not.toContain('Your previous answer');
    expect(practiceQ1.textContent).not.toContain('Correct Answer:');

    // Correct reattempt via Enter key clears Q1 and updates header count chip from 2 -> 1
    await user.click(within(practiceQ1).getAllByRole('radio')[gramQ1.correctIndex]);
    await user.keyboard('{Enter}');
    expect(within(practiceQ1).getByRole('status')).toHaveTextContent(/Correct! Cleared/i);
    expect(
      within(nav).getByRole('button', { name: /Practice Again/i }).textContent,
    ).toContain('1');

    // Launch Practice Again Quiz for remaining item and verify Enter finishes with NO immediate reveal
    await user.click(screen.getByRole('button', { name: /Start Practice Again Quiz \(1\)/i }));
    expect(screen.getByRole('heading', { name: /Mistake 1 of 1/i })).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('Your previous answer');
    expect(screen.queryByRole('button', { name: /Verify Answer/i })).not.toBeInTheDocument();
    await user.click(screen.getAllByRole('radio')[gramQ2.correctIndex]);
    await user.keyboard('{Enter}');

    // After completing the quiz, summary shows what was correct, then Done returns to Practice Again empty state
    expect(screen.getByRole('heading', { name: /Clearance Session Summary/i })).toBeInTheDocument();
    expect(screen.getByText(/All Cleared/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Done$/i }));
    expect(screen.getByRole('heading', { name: /No Wrong Answers Pending Practice/i })).toBeInTheDocument();

    // Mistakes tab still preserves history with incorrect answer, correct answer, logic & material
    const refreshedNav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(refreshedNav).getByRole('button', { name: /Mistakes/i }));
    expect(document.querySelectorAll('.mistake-card')).toHaveLength(2);
  });
});
