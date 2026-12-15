import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';

async function signInAsDemoStudent(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /Demo Student/i }));
}

async function signInAsDemoTeacher(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /Demo Teacher/i }));
}

function expectNoEmDashesInUi() {
  expect(document.body.textContent ?? '').not.toContain('\u2014');
}

describe('LanguaLab End-to-End Workspace Integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('enforces ID-based login without role tabs, validates IDs, normalizes handles, isolates Student workspace, and returns on Sign Out', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    expect(screen.getByRole('heading', { name: /Sign In to LanguaLab/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Classroom Bank Readiness/i })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /Workspace role/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /Student workspace/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /Teacher workspace/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Color theme/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sign Out/i })).not.toBeInTheDocument();
    expect(screen.getByText('STU-1001')).toBeInTheDocument();
    expect(screen.getByText('TCH-1001')).toBeInTheDocument();
    expectNoEmDashesInUi();

    await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Enter your Student or Teacher ID/i);

    await user.type(screen.getByLabelText(/Student or Teacher ID/i), 'INVALID-999');
    await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Invalid or unrecognized ID/i);

    await user.clear(screen.getByLabelText(/Student or Teacher ID/i));
    await user.type(screen.getByLabelText(/Student or Teacher ID/i), 'stu-1001');
    await user.type(screen.getByLabelText(/Display Name/i), 'Maya Patel');
    await user.type(screen.getByLabelText(/Handle/i), '  maya  ');
    await user.click(screen.getByRole('button', { name: /^Sign In$/i }));

    expect(screen.getByRole('heading', { level: 1, name: /Skill Lab/i })).toBeInTheDocument();
    expect(screen.getByText('Maya Patel')).toBeInTheDocument();
    expect(screen.getByText('@maya')).toBeInTheDocument();
    expect(screen.getByText('STU-1001')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /Teacher workspace/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Set Question/i })).not.toBeInTheDocument();

    expect(screen.getByRole('heading', { name: /Skill Proficiency Levels/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Grammar' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Vocabulary' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Listening' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Reading' })).toBeInTheDocument();
    expect(screen.getByText(/Speaking and Writing modules will be added/i)).toBeInTheDocument();
    expect(screen.getAllByText('0 / 4')).toHaveLength(4);

    const homeTabs = screen.getByRole('tablist', { name: /Home workspace tabs/i });
    expect(within(homeTabs).getByRole('tab', { name: /Mistakes/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open mistake reminders/i })).toBeInTheDocument();
    expectNoEmDashesInUi();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    expect(screen.getByRole('heading', { name: /Sign In to LanguaLab/i })).toBeInTheDocument();
    expect(window.localStorage.getItem('langualab:session:v1')).toBeNull();

    // Sign in directly with Demo Teacher ID TCH-1001, issue a new Student ID, and sign in with it.
    await user.type(screen.getByLabelText(/Student or Teacher ID/i), 'TCH-1001');
    await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
    expect(screen.getByRole('heading', { level: 1, name: /Teacher Studio/i })).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Assigned Name/i), 'Alex Rivera');
    await user.type(screen.getByLabelText(/Custom ID/i), 'STU-2050');
    await user.click(screen.getByRole('button', { name: /Issue New Student ID/i }));
    expect(screen.getByText(/Issued student ID "STU-2050" \(Alex Rivera\)/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await user.type(screen.getByLabelText(/Student or Teacher ID/i), 'STU-2050');
    await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
    expect(screen.getByRole('heading', { level: 1, name: /Skill Lab/i })).toBeInTheDocument();
    expect(screen.getByText('Alex Rivera')).toBeInTheDocument();
    expect(screen.getByText('STU-2050')).toBeInTheDocument();
  });

  it('leaves copy-paste active on Login and Teacher editors while strictly blocking it across Student views and inputs', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    const loginInput = screen.getByLabelText(/Display Name/i);
    let loginPaste!: Event;
    act(() => {
      loginPaste = new Event('paste', { bubbles: true, cancelable: true });
      loginInput.dispatchEvent(loginPaste);
    });
    expect(loginPaste.defaultPrevented).toBe(false);

    await signInAsDemoTeacher(user);
    await user.click(screen.getByRole('tab', { name: /Set Question/i }));
    const teacherEditor = document.querySelector('[data-teacher-editor="true"]') as HTMLElement;
    expect(teacherEditor).not.toBeNull();
    const teacherPrompt = screen.getByLabelText(/Question Prompt/i);

    for (const evt of [
      new Event('copy', { bubbles: true, cancelable: true }),
      new Event('cut', { bubbles: true, cancelable: true }),
      new Event('paste', { bubbles: true, cancelable: true }),
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
      new InputEvent('beforeinput', {
        inputType: 'insertFromPaste',
        data: 'teacher-snippet',
        bubbles: true,
        cancelable: true,
      }),
    ]) {
      act(() => {
        teacherPrompt.dispatchEvent(evt);
      });
      expect(evt.defaultPrevented).toBe(false);
    }

    let teacherCtrlC!: KeyboardEvent;
    act(() => {
      teacherCtrlC = new KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true, cancelable: true });
      document.dispatchEvent(teacherCtrlC);
    });
    expect(teacherCtrlC.defaultPrevented).toBe(false);
    expect(screen.queryByText(/Copy-Paste Blocked/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInAsDemoStudent(user);

    const target = screen.getByRole('heading', { name: /Skill Proficiency Levels/i });

    let copyEvt!: Event;
    act(() => {
      copyEvt = new Event('copy', { bubbles: true, cancelable: true });
      target.dispatchEvent(copyEvt);
    });
    expect(copyEvt.defaultPrevented).toBe(true);
    expect(screen.getByText(/Copy-Paste Guard Active/i)).toBeInTheDocument();

    let cutEvt!: Event;
    act(() => {
      cutEvt = new Event('cut', { bubbles: true, cancelable: true });
      target.dispatchEvent(cutEvt);
    });
    expect(cutEvt.defaultPrevented).toBe(true);

    let pasteEvt!: Event;
    act(() => {
      pasteEvt = new Event('paste', { bubbles: true, cancelable: true });
      target.dispatchEvent(pasteEvt);
    });
    expect(pasteEvt.defaultPrevented).toBe(true);

    let ctxEvt!: Event;
    act(() => {
      ctxEvt = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
      target.dispatchEvent(ctxEvt);
    });
    expect(ctxEvt.defaultPrevented).toBe(true);

    let ctrlC!: KeyboardEvent;
    act(() => {
      ctrlC = new KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true, cancelable: true });
      document.dispatchEvent(ctrlC);
    });
    expect(ctrlC.defaultPrevented).toBe(true);

    let ctrlV!: KeyboardEvent;
    act(() => {
      ctrlV = new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, bubbles: true, cancelable: true });
      document.dispatchEvent(ctrlV);
    });
    expect(ctrlV.defaultPrevented).toBe(true);

    let beforePaste!: InputEvent;
    act(() => {
      beforePaste = new InputEvent('beforeinput', {
        inputType: 'insertFromPaste',
        data: 'cheated',
        bubbles: true,
        cancelable: true,
      });
      target.dispatchEvent(beforePaste);
    });
    expect(beforePaste.defaultPrevented).toBe(true);

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Assessments/i }));

    const titleInput = screen.getByLabelText(/Session Title/i);
    let inputPasteEvt!: Event;
    act(() => {
      inputPasteEvt = new Event('paste', { bubbles: true, cancelable: true });
      titleInput.dispatchEvent(inputPasteEvt);
    });
    expect(inputPasteEvt.defaultPrevented).toBe(true);
    expect(screen.getByText(/Copy-Paste Guard Active/i)).toBeInTheDocument();
  });

  it('keeps Mistake Vault explanation hidden until retry, preserves clear banner, and resets clearance quiz on relaunch', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);
    await signInAsDemoStudent(user);

    await user.click(screen.getByRole('button', { name: /Practice Grammar/i }));
    await user.click(screen.getByRole('button', { name: /^Submit Assessment$/i }));
    await user.click(screen.getByRole('button', { name: /Submit \(6 blank\)/i }));
    await user.click(screen.getByRole('button', { name: /Back to Home Dashboard/i }));

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Mistakes/i }));

    expect(screen.getAllByText(/Reveals after your retry attempt/i).length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /Send Reminder Now/i }));
    expect(screen.getByText(/^Mistake Clearance Reminder$/i)).toBeInTheDocument();

    const saved = JSON.parse(window.localStorage.getItem('langualab:workspace:v1')!);
    const firstMistake = saved.mistakes[0];
    const firstCard = document.querySelector('.mistake-card') as HTMLElement;
    expect(firstCard.textContent).not.toContain(firstMistake.explanation);
    const wrongIndex = (firstMistake.correctIndex + 1) % 4;
    await user.click(within(firstCard).getAllByRole('radio')[wrongIndex]);
    await user.click(within(firstCard).getByRole('button', { name: /Verify & Clear Mistake/i }));
    expect(within(firstCard).getByRole('status')).toHaveTextContent(/Still incorrect/i);
    expect(firstCard.textContent).toContain(firstMistake.explanation);

    await user.click(within(firstCard).getAllByRole('radio')[firstMistake.correctIndex]);
    await user.click(within(firstCard).getByRole('button', { name: /Verify & Clear Mistake/i }));
    expect(screen.getByText(/progress updated/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Start Clearance Quiz \(5\)/i }));
    expect(screen.getByRole('heading', { name: /Clearing Mistake 1 of 5 \(0 cleared this session\)/i })).toBeInTheDocument();
    const nextSaved = JSON.parse(window.localStorage.getItem('langualab:workspace:v1')!);
    const nextTarget = nextSaved.mistakes.find((m: { status: string }) => m.status === 'unresolved');
    const quizRadios = screen.getAllByRole('radio');
    await user.click(quizRadios[nextTarget.correctIndex]);
    await user.click(screen.getByRole('button', { name: /Verify Answer/i }));
    expect(screen.getByRole('heading', { name: /\(1 cleared this session\)/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Open mistake reminders/i }));
    await user.click(screen.getByRole('button', { name: /Clear Pending Mistakes/i }));
    expect(screen.getByRole('heading', { name: /Clearing Mistake 1 of 4 \(0 cleared this session\)/i })).toBeInTheDocument();
  });

  it('renders YouTube Listening links and multi-paragraph Reading passages, captures missed answers, and updates skill levels on clearance', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);
    await signInAsDemoStudent(user);

    await user.click(screen.getByRole('button', { name: /Practice Listening/i }));
    expect(screen.getByRole('link', { name: /Open Video on YouTube/i })).toHaveAttribute(
      'href',
      expect.stringContaining('https://www.youtube.com/watch?v='),
    );
    expectNoEmDashesInUi();
    await user.click(screen.getByRole('button', { name: /Exit Without Saving/i }));
    await user.click(screen.getByRole('button', { name: /Exit Assessment/i }));

    await user.click(screen.getByRole('button', { name: /Practice Reading/i }));
    expect(screen.getByLabelText(/Reading passage:/i)).toBeInTheDocument();
    expect(screen.getAllByText(/^\[\d+\]$/).length).toBeGreaterThanOrEqual(2);
    await user.click(screen.getByRole('button', { name: /^Submit Assessment$/i }));
    await user.click(screen.getByRole('button', { name: /Submit \(6 blank\)/i }));

    expect(screen.getByText(/Blocked: Clear 6 Mistakes to Pass/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Back to Home Dashboard/i }));
    expect(screen.getByText(/Reminder: Clear 6 mistakes to pass blocked sections/i)).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Mistakes/i }));
    expect(screen.getByRole('heading', { name: /Mistake Vault & Section Clearance/i })).toBeInTheDocument();
    expect(screen.getByText(/Active Clearance Reminders/i)).toBeInTheDocument();
    expectNoEmDashesInUi();

    await user.click(screen.getByRole('button', { name: /Start Clearance Quiz \(6\)/i }));
    for (let step = 0; step < 6; step += 1) {
      const saved = JSON.parse(window.localStorage.getItem('langualab:workspace:v1')!);
      const nextMistake = saved.mistakes.find((m: { status: string }) => m.status === 'unresolved');
      const radios = screen.getAllByRole('radio');
      await user.click(radios[nextMistake.correctIndex]);
      await user.click(screen.getByRole('button', { name: /Verify Answer/i }));
      await user.click(
        screen.getByRole('button', { name: step < 5 ? /Next Mistake/i : /Finish Clearance Session/i }),
      );
    }

    await user.click(
      within(screen.getByRole('navigation', { name: /Student workspace/i })).getByRole('button', { name: /^Home$/i }),
    );
    const readingCard = screen.getByRole('heading', { name: 'Reading' }).closest('article') as HTMLElement;
    expect(within(readingCard).getByText('4 / 4')).toBeInTheDocument();
  });

  it('protects in-progress assessment answers via Reminders toast/dialog and HeaderNav Exit Test / Sign Out confirmations', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);
    await signInAsDemoStudent(user);

    await user.click(screen.getByRole('button', { name: /Practice Grammar/i }));
    await user.click(screen.getByRole('button', { name: /^Submit Assessment$/i }));
    await user.click(screen.getByRole('button', { name: /Submit \(6 blank\)/i }));
    await user.click(screen.getByRole('button', { name: /Back to Home Dashboard/i }));

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Mistakes/i }));
    await user.click(screen.getByRole('button', { name: /Send Reminder Now/i }));
    expect(screen.getByText(/^Mistake Clearance Reminder$/i)).toBeInTheDocument();

    await user.click(within(nav).getByRole('button', { name: /^Home$/i }));
    await user.click(screen.getByRole('button', { name: /Practice Vocabulary/i }));

    const vocabRadios = screen.getAllByRole('radio');
    await user.click(vocabRadios[1]);
    expect(vocabRadios[1]).toBeChecked();

    await user.click(screen.getByRole('button', { name: /Exit Test/i }));
    expect(screen.getByRole('heading', { name: /^Leave active assessment\?$/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Return to Assessment/i }));
    expect(screen.getAllByRole('radio')[1]).toBeChecked();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    expect(screen.getByRole('heading', { name: /Leave active assessment and sign out\?/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Return to Assessment/i }));
    expect(screen.getAllByRole('radio')[1]).toBeChecked();

    await user.click(screen.getByRole('button', { name: /Clear Mistakes Now/i }));
    expect(
      screen.getByRole('heading', { name: /Leave active assessment to clear mistakes\?/i }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Return to Assessment/i }));

    expect(screen.getByRole('heading', { name: /Vocabulary 3-Section Drill/i })).toBeInTheDocument();
    expect(screen.getAllByRole('radio')[1]).toBeChecked();
    expect(screen.getByText(/^Mistake Clearance Reminder$/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Open mistake reminders/i }));
    expect(screen.getByText(/Assessment in progress:/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Clear Pending Mistakes/i }));
    expect(
      screen.getByRole('heading', { name: /Leave active assessment to clear mistakes\?/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Discard Answers & Clear Mistakes/i }));
    expect(screen.getByRole('heading', { name: /Clearing Mistake 1 of 6/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Exit Quiz/i }));
    await user.click(
      within(screen.getByRole('navigation', { name: /Student workspace/i })).getByRole('button', { name: /^Home$/i }),
    );
    await user.click(screen.getByRole('button', { name: /Practice Vocabulary/i }));
    await user.click(screen.getAllByRole('radio')[0]);
    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await user.click(screen.getByRole('button', { name: /Discard Answers & Sign Out/i }));
    expect(screen.getByRole('heading', { name: /Sign In to LanguaLab/i })).toBeInTheDocument();
  });

  it('launches clearance directly from post-submission Assessment Summary via Reminders without discard prompt', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);
    await signInAsDemoStudent(user);

    await user.click(screen.getByRole('button', { name: /Practice Grammar/i }));
    await user.click(screen.getByRole('button', { name: /^Submit Assessment$/i }));
    await user.click(screen.getByRole('button', { name: /Submit \(6 blank\)/i }));

    expect(screen.getByRole('heading', { name: /Assessment Summary:/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Open mistake reminders/i }));
    expect(screen.queryByText(/Assessment in progress:/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Clear Pending Mistakes/i }));

    expect(screen.queryByRole('heading', { name: /Leave active assessment/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Clearing Mistake 1 of 6/i })).toBeInTheDocument();
  });

  it('isolates Teacher Studio, supports Set/Edit Question with stale media cleanup & Cancel Edit, and reflects 3-section assignments to Students', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);
    await signInAsDemoTeacher(user);

    expect(screen.getByRole('heading', { level: 1, name: /Teacher Studio/i })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /Student workspace/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Skill Proficiency Levels/i })).not.toBeInTheDocument();
    expectNoEmDashesInUi();

    await user.click(screen.getByRole('tab', { name: /Set Question/i }));
    await user.selectOptions(screen.getByLabelText(/Skill Module/i), 'listening');
    fireEvent.change(screen.getByLabelText(/YouTube Video URL/i), {
      target: { value: 'https://www.youtube.com/watch?v=XakoA2D0Okw' },
    });
    fireEvent.change(screen.getByLabelText(/Video Title/i), {
      target: { value: 'Modals Listening Clip' },
    });
    fireEvent.change(screen.getByLabelText(/Channel Name/i), {
      target: { value: 'TED-Ed' },
    });
    fireEvent.change(screen.getByLabelText(/Question Prompt/i), {
      target: { value: 'Which modal verb signals polite permission in the clip?' },
    });
    fireEvent.change(screen.getByLabelText(/Option A/i), { target: { value: 'May' } });
    fireEvent.change(screen.getByLabelText(/Option B/i), { target: { value: 'Musted' } });
    fireEvent.change(screen.getByLabelText(/Option C/i), { target: { value: 'Canning' } });
    fireEvent.change(screen.getByLabelText(/Option D/i), { target: { value: 'Shall to' } });
    await user.click(screen.getByRole('button', { name: /Save Question to Bank/i }));
    expect(screen.getByText(/Added listening \(easy\) question to the bank/i)).toBeInTheDocument();

    const beforeEditState = JSON.parse(window.localStorage.getItem('langualab:workspace:v1')!);
    const createdQuestion = beforeEditState.bank.find(
      (q: { prompt: string }) => q.prompt === 'Which modal verb signals polite permission in the clip?',
    );
    expect(createdQuestion).toBeDefined();
    expect(createdQuestion.youtube?.videoId).toBe('XakoA2D0Okw');

    await user.click(screen.getByRole('tab', { name: /Question Bank \(101\)/i }));
    const createdRow = screen
      .getByText(/Which modal verb signals polite permission in the clip\?/i)
      .closest('tr') as HTMLElement;
    await user.click(within(createdRow).getByRole('button', { name: /^Edit$/i }));

    expect(screen.getByRole('heading', { name: /Edit Bank Question/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cancel Edit/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Cancel Edit/i }));
    expect(screen.getByRole('heading', { name: /Add Individual Question to Bank/i })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Question Bank \(101\)/i }));
    const rowAgain = screen
      .getByText(/Which modal verb signals polite permission in the clip\?/i)
      .closest('tr') as HTMLElement;
    await user.click(within(rowAgain).getByRole('button', { name: /^Edit$/i }));

    await user.selectOptions(screen.getByLabelText(/Skill Module/i), 'grammar');
    await user.selectOptions(screen.getByLabelText(/Difficulty & Target Section/i), 'hard');
    fireEvent.change(screen.getByLabelText(/Question Prompt/i), {
      target: { value: 'Select the formal modal verb for polite permission.' },
    });
    await user.click(screen.getByRole('button', { name: /Save Question Changes/i }));
    expect(screen.getByText(/Updated grammar \(hard\) question in the bank/i)).toBeInTheDocument();

    const afterEditState = JSON.parse(window.localStorage.getItem('langualab:workspace:v1')!);
    const updatedQuestion = afterEditState.bank.find(
      (q: { id: string }) => q.id === createdQuestion.id,
    );
    expect(updatedQuestion.id).toBe(createdQuestion.id);
    expect(updatedQuestion.source).toBe('teacher');
    expect(updatedQuestion.createdAt).toBe(createdQuestion.createdAt);
    expect(updatedQuestion.skill).toBe('grammar');
    expect(updatedQuestion.difficulty).toBe('hard');
    expect(updatedQuestion.prompt).toBe('Select the formal modal verb for polite permission.');
    expect(updatedQuestion.youtube).toBeUndefined();

    await user.click(screen.getByRole('tab', { name: /3-Section Distribution/i }));
    fireEvent.change(screen.getByLabelText(/Assignment Title/i), {
      target: { value: 'Friday 3-Tier Sprint' },
    });
    fireEvent.submit(screen.getByRole('button', { name: /Publish 3-Section Assignment/i }).closest('form')!);
    expect(screen.getByText(/Published "Friday 3-Tier Sprint"/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInAsDemoStudent(user);
    expect(screen.getByRole('heading', { name: 'Friday 3-Tier Sprint' })).toBeInTheDocument();
  });

  it('supports Teacher CSV upload, Deleting a teacher-added question, and empty/loading/error bulk upload states', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);
    await signInAsDemoTeacher(user);

    await user.click(screen.getByRole('tab', { name: /Bulk Upload/i }));
    expect(screen.getByRole('heading', { name: /No Question File Queued/i })).toBeInTheDocument();

    let rejectText!: (err: Error) => void;
    const brokenFile = new File(['bad'], 'corrupt-pack.csv', { type: 'text/csv' });
    Object.defineProperty(brokenFile, 'text', {
      value: () =>
        new Promise<string>((_, reject) => {
          rejectText = reject;
        }),
    });

    const fileInput = screen.getByLabelText(/Select CSV or JSON Question File/i) as HTMLInputElement;
    await user.upload(fileInput, brokenFile);
    expect(screen.getByText(/Reading and validating corrupt-pack\.csv/i)).toBeInTheDocument();

    await act(async () => {
      rejectText(new Error('Permission denied'));
    });

    expect(await screen.findByText(/Upload Error:/i)).toBeInTheDocument();
    expect(screen.getByText(/Could not read "corrupt-pack\.csv" \(Permission denied\)/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Clear$/i }));
    expect(screen.getByRole('heading', { name: /No Question File Queued/i })).toBeInTheDocument();

    const emptyJsonFile = new File(['[]'], 'empty-pack.json', { type: 'application/json' });
    Object.defineProperty(emptyJsonFile, 'text', { value: async () => '[]' });
    await user.upload(fileInput, emptyJsonFile);
    expect(await screen.findByRole('alert')).toHaveTextContent(/JSON contains 0 questions/i);
    await user.click(screen.getByRole('button', { name: /^Clear$/i }));
    expect(screen.getByRole('heading', { name: /No Question File Queued/i })).toBeInTheDocument();

    const csvText = [
      'skill,difficulty,prompt,optionA,optionB,optionC,optionD,correctOption',
      'grammar,easy,"Which modal expresses polite permission?",May,Musted,Canning,Shall to,A',
    ].join('\n');
    const csvFile = new File([csvText], 'teacher-pack.csv', { type: 'text/csv' });
    Object.defineProperty(csvFile, 'text', { value: async () => csvText });

    await user.upload(fileInput, csvFile);
    expect(await screen.findByText(/Import Validation Summary: teacher-pack\.csv/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Import 1 Valid Question/i }));
    expect(screen.getByText(/Imported 1 valid question\(s\)/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Question Bank \(101\)/i }));
    expect(screen.getByText(/Which modal expresses polite permission\?/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Delete$/i }));
    await user.click(screen.getByRole('button', { name: /Delete Question/i }));
    expect(screen.getByRole('tab', { name: /Question Bank \(100\)/i })).toBeInTheDocument();
  });

  it('filters visible items via the top-bar search pill and page-header filter pills in Student and Teacher views', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);
    await signInAsDemoStudent(user);

    await user.selectOptions(screen.getByLabelText(/^Skill:/i), 'reading');
    expect(screen.getByRole('heading', { name: 'Reading' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Grammar' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Reset dashboard filters/i }));
    expect(screen.getByRole('heading', { name: 'Grammar' })).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/^Status:/i), 'blocked');
    expect(screen.getByRole('heading', { name: /No Assessments Match Current Filters/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Reset Filters/i }));

    await user.click(screen.getByRole('button', { name: /Search workspace/i }));
    const studentSearch = screen.getByRole('searchbox', { name: /Filter assessments and mistakes/i });
    await user.type(studentSearch, 'zzzz-no-match');
    expect(screen.getByRole('heading', { name: /No Assessments Match Current Filters/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Clear search filter/i }));
    expect(screen.queryByRole('heading', { name: /No Assessments Match Current Filters/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInAsDemoTeacher(user);

    await user.click(screen.getByRole('tab', { name: /Question Bank \(100\)/i }));
    await user.selectOptions(screen.getByLabelText(/^Skill:/i), 'listening');
    await user.selectOptions(screen.getByLabelText(/^Difficulty:/i), 'hard');
    await user.selectOptions(screen.getByLabelText(/^Source:/i), 'teacher');
    expect(screen.getByRole('heading', { name: /No Questions Match Current Filters/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Reset teacher filters/i }));
    expect(screen.getByText(/Showing 100 question\(s\) in the classroom bank/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Search workspace/i }));
    const teacherSearch = screen.getByRole('searchbox', { name: /Filter question bank and assignments/i });
    await user.type(teacherSearch, 'TED-Ed');
    expect(screen.queryByText(/Showing 100 question\(s\)/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Clear search filter/i }));
    expect(screen.getByText(/Showing 100 question\(s\) in the classroom bank/i)).toBeInTheDocument();
  });
});
