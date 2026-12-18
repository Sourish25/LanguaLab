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

    // Top tab bar contains ONLY Home, Bulk Upload (CSV / JSON), and Question Bank
    const tablist = screen.getByRole('tablist', { name: /Teacher Classroom Sections/i });
    const tabs = within(tablist).getAllByRole('tab');
    const tabNames = tabs.map((t) => t.textContent?.trim() ?? '');
    expect(tabNames).toHaveLength(3);
    expect(tabNames[0]).toBe('Home');
    expect(tabNames[1]).toMatch(/Bulk Upload/i);
    expect(tabNames[2]).toMatch(/Question Bank/i);

    expect(within(tablist).queryByRole('tab', { name: /3-Section Distribution/i })).not.toBeInTheDocument();
    expect(within(tablist).queryByRole('tab', { name: /^Set Question$/i })).not.toBeInTheDocument();
    expect(within(tablist).queryByRole('tab', { name: /^Writing/i })).not.toBeInTheDocument();
    expect(within(tablist).queryByRole('tab', { name: /^Speaking/i })).not.toBeInTheDocument();
    expect(within(tablist).queryByRole('tab', { name: /Student Reports & Remarks/i })).not.toBeInTheDocument();

    // Teacher top bar exposes Home, Assigned Students, Set Question, Set Assignment
    const teacherNav = screen.getByRole('navigation', { name: /Teacher workspace/i });
    expect(within(teacherNav).getByRole('button', { name: /^Home$/i })).toBeInTheDocument();
    expect(within(teacherNav).getByRole('button', { name: /Assigned Students/i })).toBeInTheDocument();
    expect(within(teacherNav).getByRole('button', { name: /^Set Question$/i })).toBeInTheDocument();
    expect(within(teacherNav).getByRole('button', { name: /^Set Assignment$/i })).toBeInTheDocument();

    // Add Writing Question on Home opens unified authoring with all 6 skills
    await user.click(screen.getByRole('button', { name: /Add Writing Question/i }));
    const skillSelect = await screen.findByLabelText(/Skill Module/i);
    const skillOptions = within(skillSelect)
      .getAllByRole('option')
      .map((opt) => opt.textContent?.trim());
    expect(skillOptions).toEqual([
      'Grammar (MCQ)',
      'Vocabulary (MCQ)',
      'Listening (YouTube Video + MCQ)',
      'Reading (Paragraphs + MCQ)',
      'Writing (Topic & Word Limit)',
      'Speaking (Read-Aloud Paragraph)',
    ]);
    await user.click(screen.getByRole('button', { name: /Back to Teacher Home/i }));

    // Unified Question Bank exposes Writing & Speaking filters alongside the other 4 skills
    await user.click(within(tablist).getByRole('tab', { name: /Question Bank/i }));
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
    await screen.findByRole('heading', { name: /Assigned Students/i });

    expect(screen.queryByText(/Share Report, Remark or Warning/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Sent Remarks & Warnings/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Assigned Student IDs/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Teachers in Institute/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Send Report \/ Remark/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Send Warning/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download All Reports \(Excel\)/i })).toBeInTheDocument();

    expectNoEmDashesInUi();
  });

  it('supports optional shared assignment topics & due dates, hides unset due dates from students, and renames Assessments -> Assignments cleanly', async () => {
    const user = userEvent.setup();
    render(<App />);

    await loginAs(user, DEMO_TEACHER_ID, DEMO_TEACHER_PASSWORD);
    await screen.findByRole('heading', { name: /Teacher Studio/i });

    await user.click(screen.getByRole('button', { name: /^Set Assignment$/i }));
    await screen.findByRole('heading', { name: /Distribute Questions Across 3 Sections/i });

    // 1) Publish Assignment WITHOUT a due date
    await user.type(screen.getByLabelText(/Assignment Title/i), 'Week 4 Syntax Lab');
    await user.type(screen.getByLabelText(/Topic \(Optional\)/i), 'Verb Tenses & Aspect');
    await user.click(screen.getByRole('button', { name: /Publish 3-Section Assignment/i }));
    await screen.findByText(/Published "Week 4 Syntax Lab"/i);

    // 2) Publish Assignment WITH a due date
    await user.clear(screen.getByLabelText(/Assignment Title/i));
    await user.type(screen.getByLabelText(/Assignment Title/i), 'Week 5 Audio Drill');
    await user.clear(screen.getByLabelText(/Topic \(Optional\)/i));
    await user.type(screen.getByLabelText(/Topic \(Optional\)/i), 'Critical Listening');
    fireEvent.change(screen.getByLabelText(/Due Date \(Optional\)/i), {
      target: { value: '2028-05-15' },
    });
    await user.click(screen.getByRole('button', { name: /Publish 3-Section Assignment/i }));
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
    expect(within(noDueCard!).getByText(/Section 1 \(Easy\)/i)).toBeInTheDocument();
    expect(within(noDueCard!).queryByText(/Due/i)).not.toBeInTheDocument();

    const withDueCard = screen.getByRole('heading', { name: 'Week 5 Audio Drill' }).closest('article');
    expect(withDueCard).not.toBeNull();
    expect(within(withDueCard!).getByText(/Topic:\s*Critical Listening/i)).toBeInTheDocument();
    expect(within(withDueCard!).getByText(/Due:\s*May 15, 2028/i)).toBeInTheDocument();

    // Now have teacher add a due date to Week 4 and remove the due date from Week 5
    await signOut(user);
    await loginAs(user, DEMO_TEACHER_ID, DEMO_TEACHER_PASSWORD);
    await user.click(screen.getByRole('button', { name: /^Set Assignment$/i }));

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
    await user.click(await screen.findByRole('button', { name: /^Set Assignment$/i }));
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
    expect(within(grammarCard).getByText(/Due \(Foundation\):\s*Apr 17, 2028/i)).toBeInTheDocument();

    const writingCard = screen.getByRole('button', { name: /Open Writing/i }).closest('article')!;
    expect(within(writingCard).getByText(/Due:\s*Apr 25, 2028/i)).toBeInTheDocument();

    const vocabCard = screen.getByRole('button', { name: /Open Vocabulary/i }).closest('article')!;
    expect(within(vocabCard).queryByText(/Due/i)).not.toBeInTheDocument();

    // Open Grammar SkillDetailView: Foundation shows Due, Core & Mastery show nothing
    await user.click(within(grammarCard).getByRole('button', { name: /Open Grammar/i }));
    await screen.findByRole('heading', { name: /^Grammar$/i });
    const foundationTile = screen.getByText('Foundation').closest('.continuous-tick-item') as HTMLElement;
    expect(within(foundationTile).getByText(/Due:\s*Apr 17, 2028/i)).toBeInTheDocument();
    const coreTile = screen.getByText('Core').closest('.continuous-tick-item') as HTMLElement;
    expect(within(coreTile).queryByText(/Due/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Back to Skill Lab/i }));

    // Open WritingView: shows Apr 25, 2028
    await user.click(await screen.findByRole('button', { name: /Open Writing/i }));
    await screen.findByRole('heading', { name: /^Writing Practice$/i });
    expect(screen.getByText(/Due:\s*Apr 25, 2028/i)).toBeInTheDocument();

    // Teacher removes both progression deadlines -> Student sees NOTHING about due dates anywhere
    await signOut(user);
    await loginAs(user, DEMO_TEACHER_ID, DEMO_TEACHER_PASSWORD);
    await user.click(await screen.findByRole('button', { name: /^Set Assignment$/i }));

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
});
