import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import {
  DEMO_STUDENT_ID,
  DEMO_STUDENT_PASSWORD,
  DEMO_TEACHER_ID,
  DEMO_TEACHER_PASSWORD,
} from '../domain/accessIds';

function expectNoEmDashesInUi() {
  expect(document.body.textContent ?? '').not.toContain('\u2014');
}

async function loginAs(
  user: ReturnType<typeof userEvent.setup>,
  accessId: string,
  password: string,
) {
  const idInput = await screen.findByLabelText(/Access ID/i);
  const pwInput = screen.getByLabelText(/^Password$/i);
  await user.clear(idInput);
  await user.type(idInput, accessId);
  await user.clear(pwInput);
  await user.type(pwInput, password);
  await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
}

async function signOut(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /^Sign Out$/i }));
  await screen.findByLabelText(/Access ID/i);
}

describe('YouTube Listening Player, Optional Deadlines, Unified Skills & UI Cleanup', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('configures Listening YouTube iframe with safe referrerPolicy, toggles player mode, and ignores iframe blur', async () => {
    const user = userEvent.setup();
    render(<App />);

    await loginAs(user, DEMO_STUDENT_ID, DEMO_STUDENT_PASSWORD);
    await screen.findByRole('heading', { name: /^Skill Lab$/i });

    await user.click(screen.getByRole('button', { name: /Open Listening/i }));
    await screen.findByRole('heading', { name: /^Listening$/i });
    await user.click(screen.getByRole('button', { name: /Practice Listening/i }));

    const iframe = await screen.findByTitle(/Listening lesson:/i);
    expect(iframe.tagName).toBe('IFRAME');
    expect(iframe.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin');
    expect(iframe.getAttribute('allow')).toContain('web-share');
    expect(iframe.getAttribute('src')).toContain('https://www.youtube-nocookie.com/embed/');

    // Toggle between privacy-enhanced embed and standard embed
    const switchBtn = screen.getByRole('button', { name: /Switch Player Mode/i });
    await user.click(switchBtn);
    const updatedIframe = await screen.findByTitle(/Listening lesson:/i);
    expect(updatedIframe.getAttribute('src')).toContain('https://www.youtube.com/embed/');
    expect(screen.getByRole('button', { name: /Use Privacy Player/i })).toBeInTheDocument();

    // Clicking inside the YouTube iframe fires window.blur while document.activeElement is the iframe;
    // this must NOT trigger focus-loss penalties or the human-verification submission hold gate.
    updatedIframe.focus();
    expect(document.activeElement).toBe(updatedIframe);
    act(() => {
      window.dispatchEvent(new Event('blur'));
    });

    expect(screen.queryByText(/Hold to Verify Human Access/i)).not.toBeInTheDocument();
    expectNoEmDashesInUi();
  });

  it('removes clutter tabs/cards in Teacher Studio & Assigned Students while keeping Writing/Speaking unified', async () => {
    const user = userEvent.setup();
    render(<App />);

    await loginAs(user, DEMO_TEACHER_ID, DEMO_TEACHER_PASSWORD);
    await screen.findByRole('heading', { name: /Teacher Studio/i });

    // Lower tab bar removed; all Teacher navigation lives in the top header bar
    expect(screen.queryByRole('tablist', { name: /Teacher Classroom Sections/i })).not.toBeInTheDocument();

    // Teacher top bar exposes Home, Assigned Students, Set Assignment, Question Bank (no redundant Set Question or Bulk Upload)
    const teacherNav = screen.getByRole('navigation', { name: /Teacher workspace/i });
    expect(within(teacherNav).getByRole('button', { name: /^Home$/i })).toBeInTheDocument();
    expect(within(teacherNav).getByRole('button', { name: /Assigned Students/i })).toBeInTheDocument();
    expect(within(teacherNav).queryByRole('button', { name: /^Set Question$/i })).not.toBeInTheDocument();
    expect(within(teacherNav).getByRole('button', { name: /^Assignment$/i })).toBeInTheDocument();
    expect(within(teacherNav).queryByRole('button', { name: /^Bulk Upload$/i })).not.toBeInTheDocument();
    expect(within(teacherNav).getByRole('button', { name: /Question Bank/i })).toBeInTheDocument();

    // Class Overview Home has live dashboard widgets + Set Questions tab launches all 6 skill editors
    expect(screen.getByRole('heading', { name: /Class Overview/i })).toBeInTheDocument();
    await user.click(within(teacherNav).getByRole('button', { name: /^Set Questions$/i }));
    await user.click(screen.getByRole('button', { name: /Add Writing Question/i }));
    expect(await screen.findByRole('heading', { name: /Set Writing Topic & Word Limit/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/Skill Module/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Grammar$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /YouTube & Topic Question Set/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Back to Set Questions/i }));

    // Unified Question Bank exposes Writing & Speaking filters alongside the other 4 skills
    await user.click(within(teacherNav).getByRole('button', { name: /Question Bank/i }));
    const bankSkillFilter = await screen.findByLabelText(/Skill:/i);
    const bankSkillOptions = within(bankSkillFilter)
      .getAllByRole('option')
      .map((opt) => opt.textContent?.trim());
    expect(bankSkillOptions).toEqual(['All', 'Grammar', 'Vocabulary', 'Listening', 'Reading', 'Writing', 'Speaking']);

    await user.selectOptions(bankSkillFilter, 'writing');
    expect(screen.getByRole('heading', { name: /^Student Writing Submissions/i })).toBeInTheDocument();

    await user.selectOptions(bankSkillFilter, 'speaking');
    expect(screen.getByRole('heading', { name: /^Student Speaking Practice Logs/i })).toBeInTheDocument();

    // Open Assigned Students from top bar and verify Screenshot 3 & 4 sections are removed
    await user.click(within(teacherNav).getByRole('button', { name: /Assigned Students/i }));
    await screen.findByRole('heading', { name: /^Assigned Students$/i });

    expect(screen.queryByText(/Share Report, Remark or Warning/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Sent Remarks & Warnings/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Assigned Student IDs/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Teachers in Institute/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download All Reports \(Excel\)/i })).toBeInTheDocument();

    // Roster initially shows only student name/ID buttons; clicking a student reveals controls + 6 skills + Assignments
    expect(screen.getByRole('button', { name: /Demo Student.*STU-00001-1-1/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Student 1-2.*STU-00001-1-2/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Student 1-3.*STU-00001-1-3/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Demo Student.*STU-00001-1-1/i }));
    expect(screen.getByRole('button', { name: /Send Remark \/ Warning/i })).toBeInTheDocument();

    expectNoEmDashesInUi();
  });

  it('supports optional shared assignment topics & due dates, hides unset due dates from students, and renames Assessments -> Assignments cleanly', async () => {
    const user = userEvent.setup();
    render(<App />);

    await loginAs(user, DEMO_TEACHER_ID, DEMO_TEACHER_PASSWORD);
    await screen.findByRole('heading', { name: /Teacher Studio/i });

    await user.click(screen.getByRole('button', { name: /^Assignment$/i }));
    await user.click(screen.getByRole('button', { name: /^Set Assignment$/i }));
    await screen.findByRole('heading', { name: /^Set Assignment$/i });
    expect(screen.queryByText(/Distribute Questions Across 3 Sections/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Allocate question counts across 3 difficulty sections/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Section 1 Difficulty/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Section 1 Questions/i)).not.toBeInTheDocument();

    const skillsGroup = screen.getByRole('group', { name: /Skills Included/i });
    for (const sk of ['Grammar', 'Vocabulary', 'Listening', 'Reading', 'Writing', 'Speaking']) {
      expect(within(skillsGroup).getByRole('checkbox', { name: new RegExp(`^${sk}$`, 'i') })).toBeInTheDocument();
    }

    // 1) Publish Assignment WITHOUT a due date
    await user.type(screen.getByLabelText(/Assignment Title/i), 'Week 4 Syntax Lab');
    await user.type(screen.getByLabelText(/Topic \(Optional\)/i), 'Verb Tenses & Aspect');
    await user.click(screen.getByRole('button', { name: /Publish Assignment/i }));
    await screen.findByText(/Published "Week 4 Syntax Lab"/i);

    // 2) Publish Assignment WITH a due date
    await user.click(screen.getByRole('button', { name: /^Set Assignment$/i }));
    await user.clear(screen.getByLabelText(/Assignment Title/i));
    await user.type(screen.getByLabelText(/Assignment Title/i), 'Week 5 Audio Drill');
    await user.clear(screen.getByLabelText(/Topic \(Optional\)/i));
    await user.type(screen.getByLabelText(/Topic \(Optional\)/i), 'Critical Listening');
    fireEvent.change(screen.getByLabelText(/Due Date \(Optional\)/i), {
      target: { value: '2028-05-15' },
    });
    await user.click(screen.getByRole('button', { name: /Publish Assignment/i }));
    await screen.findByText(/Published "Week 5 Audio Drill"/i);

    // Verify student view: Assignments nav & heading, removed Screenshot 1 header subtitle & filters,
    // skills + topic shown on cards, due date shown ONLY on Week 5 Audio Drill.
    await signOut(user);
    await loginAs(user, DEMO_STUDENT_ID, DEMO_STUDENT_PASSWORD);

    const assignmentsNavBtn = await screen.findByRole('button', { name: /Assignments/i });
    expect(screen.queryByRole('button', { name: /Assessments/i })).not.toBeInTheDocument();
    await user.click(assignmentsNavBtn);

    await screen.findByRole('heading', { name: /^Assignments$/i });
    expect(document.title).toBe('Assignments | LanguaLab');
    expect(screen.queryByText(/English Proficiency Lab \(Cohort A\)/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Skill$/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Status$/i)).not.toBeInTheDocument();

    const noDueCard = screen.getByRole('heading', { name: 'Week 4 Syntax Lab' }).closest('article');
    expect(noDueCard).not.toBeNull();
    expect(within(noDueCard!).getByText(/Skills:\s*Grammar,\s*Vocabulary,\s*Listening,\s*Reading/i)).toBeInTheDocument();
    expect(within(noDueCard!).getByText(/Topic:\s*Verb Tenses & Aspect/i)).toBeInTheDocument();
    expect(within(noDueCard!).getByText(/^12 Qs$/i)).toBeInTheDocument();
    expect(within(noDueCard!).queryByText(/Section 1/i)).not.toBeInTheDocument();
    expect(within(noDueCard!).queryByText(/Due/i)).not.toBeInTheDocument();

    const withDueCard = screen.getByRole('heading', { name: 'Week 5 Audio Drill' }).closest('article');
    expect(withDueCard).not.toBeNull();
    expect(within(withDueCard!).getByText(/Topic:\s*Critical Listening/i)).toBeInTheDocument();
    expect(within(withDueCard!).getByText(/Due:\s*May 15, 2028/i)).toBeInTheDocument();

    // Now have teacher add a due date to Week 4 and remove the due date from Week 5
    await signOut(user);
    await loginAs(user, DEMO_TEACHER_ID, DEMO_TEACHER_PASSWORD);
    await user.click(screen.getByRole('button', { name: /^Assignment$/i }));

    const w4Input = screen.getByLabelText(/Due date for Week 4 Syntax Lab/i);
    fireEvent.change(w4Input, { target: { value: '2028-06-01' } });
    const w4Article = w4Input.closest('article')!;
    await user.click(within(w4Article).getByRole('button', { name: /Set Due Date/i }));
    await screen.findByText(/Due date updated to Jun 1, 2028/i);

    const w5Article = screen.getByLabelText(/Due date for Week 5 Audio Drill/i).closest('article')!;
    await user.click(within(w5Article).getByRole('button', { name: /Remove Due Date/i }));
    await screen.findByText(/Removed due date/i);

    // Check student view again: Week 4 has Jun 1, 2028; Week 5 shows NOTHING about due date
    await signOut(user);
    await loginAs(user, DEMO_STUDENT_ID, DEMO_STUDENT_PASSWORD);
    await user.click(await screen.findByRole('button', { name: /Assignments/i }));

    const updatedW4Card = (await screen.findByRole('heading', { name: 'Week 4 Syntax Lab' })).closest('article')!;
    expect(within(updatedW4Card).getByText(/Due:\s*Jun 1, 2028/i)).toBeInTheDocument();

    const updatedW5Card = screen.getByRole('heading', { name: 'Week 5 Audio Drill' }).closest('article')!;
    expect(within(updatedW5Card).queryByText(/Due/i)).not.toBeInTheDocument();

    expectNoEmDashesInUi();
  }, 20000);

  it('lets teachers set, extend, and remove optional normal progression level deadlines and shows nothing when unset', async () => {
    const user = userEvent.setup();
    render(<App />);

    await loginAs(user, DEMO_TEACHER_ID, DEMO_TEACHER_PASSWORD);
    await user.click(await screen.findByRole('button', { name: /^Assignment$/i }));
    await screen.findByRole('heading', { name: /Normal Progression Level Deadlines/i });

    // Set Foundation (Easy) deadline on Grammar -> 2028-04-10, then extend +7 Days -> Apr 17, 2028
    await user.selectOptions(screen.getByLabelText(/^Progression Skill$/i), 'grammar');
    await user.selectOptions(screen.getByLabelText(/^Progression Level$/i), 'easy');
    fireEvent.change(screen.getByLabelText(/^Deadline Date \(Optional\)$/i), {
      target: { value: '2028-04-10' },
    });
    await user.click(screen.getByRole('button', { name: /Set \/ Extend Level Deadline/i }));
    await screen.findByText(/Due:\s*Apr 10, 2028/i);

    const deadlinesList = screen.getByRole('list', { name: /Active progression level deadlines/i });
    const grammarRow = within(deadlinesList).getByText(/Grammar · Foundation \(Easy\)/i).closest('li')!;
    await user.click(within(grammarRow).getByRole('button', { name: /\+7 Days/i }));
    await within(grammarRow).findByText(/Due:\s*Apr 17, 2028/i);

    // Set Overall Skill deadline on Writing -> 2028-04-20, then extend manually to 2028-04-25
    await user.selectOptions(screen.getByLabelText(/^Progression Skill$/i), 'writing');
    fireEvent.change(screen.getByLabelText(/^Deadline Date \(Optional\)$/i), {
      target: { value: '2028-04-20' },
    });
    await user.click(screen.getByRole('button', { name: /Set \/ Extend Level Deadline/i }));

    const writingEditInput = await screen.findByLabelText(/Extend deadline for Writing Overall Skill/i);
    fireEvent.change(writingEditInput, { target: { value: '2028-04-25' } });
    const writingRow = writingEditInput.closest('li')!;
    await user.click(within(writingRow).getByRole('button', { name: /Extend \/ Save/i }));
    await within(writingRow).findByText(/Due:\s*Apr 25, 2028/i);

    // Student sees deadlines ONLY on Grammar & Writing, nothing on skills without deadlines
    await signOut(user);
    await loginAs(user, DEMO_STUDENT_ID, DEMO_STUDENT_PASSWORD);
    await screen.findByRole('heading', { name: /^Skill Lab$/i });

    const grammarCard = screen.getByRole('button', { name: /Open Grammar/i }).closest('article')!;
    expect(within(grammarCard).getByText(/Due \(Level 1\):\s*Apr 17, 2028/i)).toBeInTheDocument();

    const writingCard = screen.getByRole('button', { name: /Open Writing/i }).closest('article')!;
    expect(within(writingCard).getByText(/Due:\s*Apr 25, 2028/i)).toBeInTheDocument();

    const vocabCard = screen.getByRole('button', { name: /Open Vocabulary/i }).closest('article')!;
    expect(within(vocabCard).queryByText(/Due/i)).not.toBeInTheDocument();

    await user.click(within(grammarCard).getByRole('button', { name: /Open Grammar/i }));
    await screen.findByRole('heading', { name: /^Grammar$/i });
    const level1Tile = screen.getByText('Level 1').closest('.continuous-tick-item') as HTMLElement;
    expect(within(level1Tile).getByText(/Due:\s*Apr 17, 2028/i)).toBeInTheDocument();
    const level2Tile = screen.getByText('Level 2').closest('.continuous-tick-item') as HTMLElement;
    expect(within(level2Tile).queryByText(/Due/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Back to Skill Lab/i }));

    // Open WritingView: shows Apr 25, 2028
    await user.click(await screen.findByRole('button', { name: /Open Writing/i }));
    await screen.findByRole('heading', { name: /^Writing Practice$/i });
    expect(screen.getByText(/Due:\s*Apr 25, 2028/i)).toBeInTheDocument();

    // Teacher removes both progression deadlines -> Student sees NOTHING about due dates anywhere
    await signOut(user);
    await loginAs(user, DEMO_TEACHER_ID, DEMO_TEACHER_PASSWORD);
    await user.click(await screen.findByRole('button', { name: /^Assignment$/i }));

    const removeButtons = screen.getAllByRole('button', { name: /Remove Due Date/i });
    for (const btn of removeButtons) {
      await user.click(btn);
    }

    await waitFor(() => {
      expect(screen.getByText(/No progression level deadlines set/i)).toBeInTheDocument();
    });

    await signOut(user);
    await loginAs(user, DEMO_STUDENT_ID, DEMO_STUDENT_PASSWORD);
    await screen.findByRole('heading', { name: /^Skill Lab$/i });
    expect(screen.queryByText(/Due/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Open Grammar/i }));
    await screen.findByRole('heading', { name: /^Grammar$/i });
    expect(screen.queryByText(/Due:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Due \(/i)).not.toBeInTheDocument();

    expectNoEmDashesInUi();
  }, 20000);

  it('allows selecting Writing and Speaking alongside MCQ skills without difficulty/section inputs and validates edge cases', async () => {
    const user = userEvent.setup();
    render(<App />);

    await loginAs(user, DEMO_TEACHER_ID, DEMO_TEACHER_PASSWORD);

    // Pre-apply Difficulty and Source filters in Question Bank, then switch to Set Assignment
    await user.click(await screen.findByRole('button', { name: /Question Bank/i }));
    await user.selectOptions(screen.getByLabelText(/^Difficulty:/i), 'easy');
    await user.selectOptions(screen.getByLabelText(/^Source:/i), 'seed');

    await user.click(await screen.findByRole('button', { name: /^Assignment$/i }));
    await user.click(await screen.findByRole('button', { name: /^Set Assignment$/i }));
    await screen.findByRole('heading', { name: /^Set Assignment$/i });
    expect(screen.queryByLabelText(/^Difficulty:/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Source:/i)).not.toBeInTheDocument();

    const skillsGroup = screen.getByRole('group', { name: /Skills Included/i });
    const grammarBox = within(skillsGroup).getByRole('checkbox', { name: /^Grammar$/i });
    const vocabBox = within(skillsGroup).getByRole('checkbox', { name: /^Vocabulary$/i });
    const listeningBox = within(skillsGroup).getByRole('checkbox', { name: /^Listening$/i });
    const readingBox = within(skillsGroup).getByRole('checkbox', { name: /^Reading$/i });
    const writingBox = within(skillsGroup).getByRole('checkbox', { name: /^Writing$/i });
    const speakingBox = within(skillsGroup).getByRole('checkbox', { name: /^Speaking$/i });

    // Edge case 1: uncheck all skills -> validation error
    await user.click(grammarBox);
    await user.click(vocabBox);
    await user.click(listeningBox);
    await user.click(readingBox);
    expect(screen.queryByLabelText(/Number of Questions/i)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/Assignment Title/i), 'Empty Skill Check');
    await user.click(screen.getByRole('button', { name: /^Publish Assignment$/i }));
    expect(await screen.findByText(/Select at least one skill to include/i)).toBeInTheDocument();

    // Edge case 2: Writing + Speaking only assignment (no MCQ count input shown)
    await user.click(writingBox);
    await user.click(speakingBox);
    expect(screen.queryByLabelText(/Number of Questions/i)).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText(/Assignment Title/i));
    await user.type(screen.getByLabelText(/Assignment Title/i), 'Expressive Fluency Sprint');
    await user.click(screen.getByRole('button', { name: /^Publish Assignment$/i }));
    await screen.findByText(/Published "Expressive Fluency Sprint"/i);

    // Edge case 3: MCQ + Writing assignment with manual custom question added inline (no Number of Questions input or zero-rep checkbox)
    await user.click(screen.getByRole('button', { name: /^Set Assignment$/i }));
    const skillsGroupAgain = screen.getByRole('group', { name: /Skills Included/i });
    await user.click(within(skillsGroupAgain).getByRole('checkbox', { name: /^Grammar$/i }));
    await user.click(within(skillsGroupAgain).getByRole('checkbox', { name: /^Speaking$/i })); // uncheck speaking, keep Grammar + Writing
    expect(screen.queryByLabelText(/Number of Questions/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Enforce zero repetition/i)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/Assignment Title/i), 'Grammar & Essay Mix');
    await user.click(screen.getByRole('button', { name: /\+ Add Question Manually/i }));
    fireEvent.change(screen.getByLabelText(/Question Prompt/i), {
      target: { value: 'Choose the correct verb: Each student ___ ready.' },
    });
    fireEvent.change(screen.getByLabelText(/Option A/i), { target: { value: 'is' } });
    fireEvent.change(screen.getByLabelText(/Option B/i), { target: { value: 'are' } });
    fireEvent.change(screen.getByLabelText(/Option C/i), { target: { value: 'were' } });
    fireEvent.change(screen.getByLabelText(/Option D/i), { target: { value: 'be' } });
    await user.click(screen.getByRole('button', { name: /Add Question to Assignment/i }));
    expect(screen.getByText(/Choose the correct verb: Each student ___ ready\./i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Publish Assignment \(1 Qs\)/i }));
    await screen.findByText(/Published "Grammar & Essay Mix"/i);

    // Both newly published assignments must be visible in Active Classroom Assignments regardless of Question Bank filters
    expect(screen.getByRole('heading', { name: /Active Classroom Assignments \(2\)/i })).toBeInTheDocument();

    // Sign in as Student and verify both assignments render cleanly and launch properly
    await signOut(user);
    await loginAs(user, DEMO_STUDENT_ID, DEMO_STUDENT_PASSWORD);
    await user.click(await screen.findByRole('button', { name: /Assignments/i }));

    const expressiveCard = (await screen.findByRole('heading', { name: 'Expressive Fluency Sprint' })).closest('article')!;
    expect(within(expressiveCard).getByText(/Skills:\s*Writing,\s*Speaking/i)).toBeInTheDocument();
    expect(within(expressiveCard).queryByRole('button', { name: /Start Assignment/i })).not.toBeInTheDocument();
    expect(within(expressiveCard).getByRole('button', { name: /Open Writing Task/i })).toBeInTheDocument();
    expect(within(expressiveCard).getByRole('button', { name: /Open Speaking Task/i })).toBeInTheDocument();

    const mixedCard = screen.getByRole('heading', { name: 'Grammar & Essay Mix' }).closest('article')!;
    expect(within(mixedCard).getByText(/Skills:\s*Grammar,\s*Writing/i)).toBeInTheDocument();
    expect(within(mixedCard).getByText(/^1 Qs$/i)).toBeInTheDocument();
    expect(within(mixedCard).getByRole('button', { name: /Start Assignment/i })).toBeInTheDocument();
    expect(within(mixedCard).getByRole('button', { name: /Open Writing Task/i })).toBeInTheDocument();

    // Open Writing Task from Expressive card navigates to Writing Practice
    await user.click(within(expressiveCard).getByRole('button', { name: /Open Writing Task/i }));
    await screen.findByRole('heading', { name: /^Writing Practice$/i });

    // Return to Assignments, start and submit the mixed Grammar & Writing MCQ assignment
    await user.click(screen.getByRole('button', { name: /^Assignments$/i }));
    const mixedCardAgain = (await screen.findByRole('heading', { name: 'Grammar & Essay Mix' })).closest('article')!;
    await user.click(within(mixedCardAgain).getByRole('button', { name: /Start Assignment/i }));
    expect(await screen.findByText(/Question 1 of 1/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Submit Assessment$/i }));
    await user.click(screen.getByRole('button', { name: /Submit \(1 blank\)/i }));
    await screen.findByRole('heading', { name: /Assessment Summary: Grammar & Essay Mix/i });
    await user.click(screen.getByRole('button', { name: /Back to Home Dashboard/i }));

    // Verify Teacher Assigned Students -> Assignments renders the unified assignment attempt cleanly
    await signOut(user);
    await loginAs(user, DEMO_TEACHER_ID, DEMO_TEACHER_PASSWORD);
    await user.click(
      within(screen.getByRole('navigation', { name: /Teacher workspace/i })).getByRole('button', {
        name: /Assigned Students/i,
      }),
    );
    await user.click(screen.getByRole('button', { name: /Demo Student.*STU-00001-1-1/i }));
    await user.click(screen.getByRole('button', { name: /^Assignments\s+0\/2/i }));
    expect(screen.getByText(/Skills:\s*Grammar,\s*Writing/i)).toBeInTheDocument();
    expect(screen.getByText(/Latest Score:\s*0\/1 \(0%\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Pending \(1\)/i)).toBeInTheDocument();

    expectNoEmDashesInUi();
  }, 25000);
});
