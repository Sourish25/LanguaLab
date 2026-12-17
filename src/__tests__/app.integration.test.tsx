import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import {
  DEMO_ADMIN_ID,
  DEMO_ADMIN_PASSWORD,
  DEMO_STUDENT_ID,
  DEMO_STUDENT_PASSWORD,
  DEMO_TEACHER_ID,
  DEMO_TEACHER_PASSWORD,
} from '../domain/accessIds';

async function signInWithId(
  user: ReturnType<typeof userEvent.setup>,
  id: string,
  password = id.startsWith('ADM-')
    ? DEMO_ADMIN_PASSWORD
    : id.startsWith('TCH-')
      ? DEMO_TEACHER_PASSWORD
      : DEMO_STUDENT_PASSWORD,
) {
  const idInput = screen.getByLabelText(/^Access ID$/i);
  const pwInput = screen.getByLabelText(/^Password$/i);
  await user.clear(idInput);
  await user.type(idInput, id);
  await user.clear(pwInput);
  await user.type(pwInput, password);
  await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
}

async function signInAsDemoStudent(user: ReturnType<typeof userEvent.setup>) {
  await signInWithId(user, DEMO_STUDENT_ID, DEMO_STUDENT_PASSWORD);
}

async function signInAsDemoTeacher(user: ReturnType<typeof userEvent.setup>) {
  await signInWithId(user, DEMO_TEACHER_ID, DEMO_TEACHER_PASSWORD);
}

function expectNoEmDashesInUi() {
  expect(document.body.textContent ?? '').not.toContain('\u2014');
}

describe('LanguaLab End-to-End Workspace Integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('enforces pure ID + password login, authenticates Startup Admin provisioning -> Teacher -> Student hierarchy, and isolates Student workspace', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    expect(screen.getByRole('heading', { name: /Sign In to LanguaLab/i })).toBeInTheDocument();
    expect(screen.getByText('Beyond Words, Towards Excellence.')).toBeInTheDocument();
    expect(screen.queryByText(/English Proficiency & Mistake Clearance Studio/i)).not.toBeInTheDocument();
    expect(document.title).toBe('Sign In | LanguaLab');
    const loginBrandSvg = document.querySelector('.brand-mark svg');
    expect(loginBrandSvg).not.toBeNull();
    expect(loginBrandSvg).toHaveAttribute('aria-hidden', 'true');
    const idInput = screen.getByLabelText(/^Access ID$/i);
    expect(idInput).toHaveAttribute('aria-describedby', 'login-access-id-hint');
    expect(idInput).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByLabelText(/Display Name/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Handle/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Provision Institute IDs/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Classroom Bank Readiness/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Demo Working IDs/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Demo Student/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Demo Teacher/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /Workspace role/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /Student workspace/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /Teacher workspace/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Color theme/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sign Out/i })).not.toBeInTheDocument();
    expectNoEmDashesInUi();

    await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Enter your Access ID/i);
    expect(screen.getByRole('alert')).toHaveAttribute('id', 'login-form-error');
    expect(screen.getByLabelText(/^Access ID$/i)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/^Access ID$/i)).toHaveAttribute(
      'aria-describedby',
      'login-access-id-hint login-form-error',
    );

    await user.type(screen.getByLabelText(/^Access ID$/i), 'INVALID-999');
    await user.type(screen.getByLabelText(/^Password$/i), 'WrongPass123');
    await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Invalid ID or password/i);

    await user.clear(screen.getByLabelText(/^Access ID$/i));
    await user.type(screen.getByLabelText(/^Access ID$/i), 'stu-00001-1-1');
    await user.clear(screen.getByLabelText(/^Password$/i));
    await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Enter your password/i);
    expect(screen.getByLabelText(/^Password$/i)).toHaveAttribute('aria-invalid', 'true');

    await user.type(screen.getByLabelText(/^Password$/i), 'WrongPassword!');
    await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Verify your assigned credentials/i);

    const pwToggle = screen.getByRole('button', { name: /Show password/i });
    await user.click(pwToggle);
    expect(screen.getByLabelText(/^Password$/i)).toHaveAttribute('type', 'text');

    await user.clear(screen.getByLabelText(/^Password$/i));
    await user.type(screen.getByLabelText(/^Password$/i), DEMO_STUDENT_PASSWORD);
    await user.click(screen.getByRole('button', { name: /^Sign In$/i }));

    expect(screen.getByRole('heading', { level: 1, name: /Skill Lab/i })).toBeInTheDocument();
    expect(document.title).toBe('LanguaLab | Beyond Words, Towards Excellence.');
    const workspaceLogoSvg = document.querySelector('.brand-disc svg');
    expect(workspaceLogoSvg).not.toBeNull();
    expect(workspaceLogoSvg).toHaveAttribute('aria-hidden', 'true');
    const headerEl = document.querySelector('.top-header') as HTMLElement;
    expect(within(headerEl).getByText('Demo Student')).toBeInTheDocument();
    expect(within(headerEl).queryByText(/@/)).not.toBeInTheDocument();
    expect(within(headerEl).getByText(DEMO_STUDENT_ID)).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /Teacher workspace/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Set Question/i })).not.toBeInTheDocument();

    expect(screen.getByRole('heading', { name: /Skill Progression/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Skill Accuracy/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Mistake Matrix/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Question Bank Mix/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Grammar' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Vocabulary' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Listening' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Reading' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Writing' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Speaking' })).toBeInTheDocument();
    expect(screen.getAllByText('0%')).toHaveLength(6);
    expect(screen.getByRole('complementary', { name: /Home Mistake Vault/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open mistake reminders/i })).toBeInTheDocument();
    expectNoEmDashesInUi();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    expect(screen.getByRole('heading', { name: /Sign In to LanguaLab/i })).toBeInTheDocument();
    expect(window.localStorage.getItem('langualab:session:v1')).toBeNull();

    // Sign in as authenticated Startup Admin (ADM-LANGUALAB-1) to register an institute, issue a Teacher ID, and allocate Student IDs
    await signInWithId(user, DEMO_ADMIN_ID, DEMO_ADMIN_PASSWORD);
    expect(screen.getByRole('heading', { level: 1, name: /Startup Provisioning Console/i })).toBeInTheDocument();
    expect(document.title).toBe('Startup Provisioning Console | LanguaLab');

    await user.clear(screen.getByLabelText(/^Institute Code$/i));
    await user.type(screen.getByLabelText(/^Institute Code$/i), '00042');
    await user.type(screen.getByLabelText(/^Organization Name$/i), 'Oakridge Academy');
    await user.clear(screen.getByLabelText(/Purchased Teacher Seats/i));
    await user.type(screen.getByLabelText(/Purchased Teacher Seats/i), '2');
    await user.clear(screen.getByLabelText(/Purchased Student Seats/i));
    await user.type(screen.getByLabelText(/Purchased Student Seats/i), '5');
    await user.click(screen.getByRole('button', { name: /^Register Institute$/i }));
    expect(screen.getByText(/Registered institute "Oakridge Academy" \(00042\)/i)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/Target Institute/i), '00042');
    await user.clear(screen.getByLabelText(/Student Seat Quota/i));
    await user.type(screen.getByLabelText(/Student Seat Quota/i), '3');
    await user.type(screen.getByLabelText(/Teacher Display Name/i), 'Prof. Elena Vance');
    await user.type(screen.getByLabelText(/Initial Teacher Password/i), 'OakTch#42');
    await user.click(screen.getByRole('button', { name: /^Issue Teacher ID$/i }));
    expect(screen.getByText(/Issued Teacher ID "TCH-00042-1"/i)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/Assigned Teacher ID/i), 'TCH-00042-1');
    await user.clear(screen.getByLabelText(/Number of Student IDs/i));
    await user.type(screen.getByLabelText(/Number of Student IDs/i), '2');
    await user.type(screen.getByLabelText(/Student Label Prefix/i), 'Oak Cohort');
    await user.type(screen.getByLabelText(/Initial Student Password/i), 'OakStu#42');
    await user.click(screen.getByRole('button', { name: /^Allocate Student IDs$/i }));
    expect(screen.getByText(/Allocated 2 Student ID\(s\) directly to TCH-00042-1/i)).toBeInTheDocument();
    expect(screen.getAllByText('STU-00042-1-1').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('STU-00042-1-2').length).toBeGreaterThanOrEqual(1);
    expectNoEmDashesInUi();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInWithId(user, 'TCH-00042-1', 'OakTch#42');
    expect(screen.getByRole('heading', { level: 1, name: /Teacher Studio/i })).toBeInTheDocument();
    expect(screen.getByText('2 / 3 Seats')).toBeInTheDocument();

    // Teacher can update an assigned student's display name and issue remaining quota seat
    const assignedList = screen.getByRole('list', { name: /Assigned student access IDs/i });
    const firstStuRow = within(assignedList).getByText('STU-00042-1-1').closest('li') as HTMLElement;
    await user.click(within(firstStuRow).getByRole('button', { name: /^Edit Name$/i }));
    await user.clear(screen.getByLabelText(/Display name for STU-00042-1-1/i));
    await user.type(screen.getByLabelText(/Display name for STU-00042-1-1/i), 'Nia Kapoor');
    await user.click(screen.getByRole('button', { name: /^Save Name$/i }));
    expect(screen.getByText(/Display name for STU-00042-1-1 updated to "Nia Kapoor"/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Assigned Name/i), 'Alex Rivera');
    await user.type(screen.getByLabelText(/Initial Password/i), 'AlexPass#42');
    await user.click(screen.getByRole('button', { name: /Issue Remaining Seat \(1 left\)/i }));
    expect(screen.getByText(/Issued student ID "STU-00042-1-3" \(Alex Rivera\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Seat Quota Full/i })).toBeDisabled();

    // Update teacher password via HeaderNav Change Password modal and sign in with the new password
    await user.click(screen.getByRole('button', { name: /^Change password$/i }));
    await user.type(screen.getByLabelText(/Current Password/i), 'OakTch#42');
    await user.type(screen.getByLabelText(/^New Password$/i), 'OakTchNew#99');
    await user.type(screen.getByLabelText(/Confirm New Password/i), 'OakTchNew#99');
    await user.click(screen.getByRole('button', { name: /Update Password/i }));
    expect(screen.getByText(/Password updated for TCH-00042-1/i)).toBeInTheDocument();

    // Native dialog close (light-dismiss) must sync React state so the modal can be reopened
    const pwDialog = document.querySelector('dialog.modal-dialog') as HTMLDialogElement;
    fireEvent(pwDialog, new Event('close'));
    await user.click(screen.getByRole('button', { name: /^Change password$/i }));
    expect(screen.getByRole('heading', { name: /Change Password/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Close/i }));

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInWithId(user, 'STU-00042-1-1', 'OakStu#42');
    expect(screen.getByRole('heading', { level: 1, name: /Skill Lab/i })).toBeInTheDocument();
    const stuHeader = document.querySelector('.top-header') as HTMLElement;
    expect(within(stuHeader).getByText('Nia Kapoor')).toBeInTheDocument();
    expect(within(stuHeader).getByText('STU-00042-1-1')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInWithId(user, 'TCH-00042-1', 'OakTchNew#99');
    expect(screen.getByRole('heading', { level: 1, name: /Teacher Studio/i })).toBeInTheDocument();
  });

  it('leaves copy-paste active on Login and Teacher editors while strictly blocking it across Student views and inputs', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    const loginInput = screen.getByLabelText(/^Access ID$/i);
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

    const target = screen.getByRole('heading', { name: /Skill Progression/i });
    const topHeader = document.querySelector('.top-header') as HTMLElement;
    expect(within(topHeader).queryByText(/Copy-Paste Blocked/i)).not.toBeInTheDocument();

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

  it('keeps Mistake Vault explanation hidden until retry, omits difficulty labels from Mistakes, and resets clearance quiz on relaunch', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);
    await signInAsDemoStudent(user);

    await user.click(screen.getByRole('button', { name: /Open Grammar/i }));
    await user.click(screen.getByRole('button', { name: /Practice Grammar/i }));
    await user.click(screen.getByRole('button', { name: /^Submit Assessment$/i }));
    await user.click(screen.getByRole('button', { name: /Submit \(6 blank\)/i }));
    await user.click(screen.getByRole('button', { name: /Back to Home Dashboard/i }));

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Mistakes/i }));

    expect(screen.queryByLabelText(/Difficulty Section/i)).not.toBeInTheDocument();
    expect(screen.getAllByText(/Reveals after your retry attempt/i).length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /Send Reminder Now/i }));
    expect(screen.getByText(/^Mistake Clearance Reminder$/i)).toBeInTheDocument();

    const saved = JSON.parse(window.localStorage.getItem('langualab:workspace:v1')!);
    const firstMistake = saved.mistakes[0];
    const firstCard = document.querySelector('.mistake-card') as HTMLElement;
    expect(firstCard.textContent).not.toContain('(easy)');
    expect(firstCard.textContent).not.toContain('(medium)');
    expect(firstCard.textContent).not.toContain('(hard)');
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

    await user.click(screen.getByRole('button', { name: /Open Listening/i }));
    await user.click(screen.getByRole('button', { name: /Practice Listening/i }));
    expect(screen.getByRole('link', { name: /Open Video on YouTube/i })).toHaveAttribute(
      'href',
      expect.stringContaining('https://www.youtube.com/watch?v='),
    );
    expectNoEmDashesInUi();
    await user.click(screen.getByRole('button', { name: /Exit Without Saving/i }));
    await user.click(screen.getByRole('button', { name: /Exit Assessment/i }));
    await user.click(screen.getByRole('button', { name: /Back to Skill Lab/i }));

    await user.click(screen.getByRole('button', { name: /Open Reading/i }));
    await user.click(screen.getByRole('button', { name: /Practice Reading/i }));
    expect(screen.getByLabelText(/Reading passage:/i)).toBeInTheDocument();
    expect(screen.getAllByText(/^\[\d+\]$/).length).toBeGreaterThanOrEqual(2);
    await user.click(screen.getByRole('button', { name: /^Submit Assessment$/i }));
    await user.click(screen.getByRole('button', { name: /Submit \(6 blank\)/i }));

    expect(screen.getByText(/Blocked: Clear 6 Mistakes to Pass/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Back to Home Dashboard/i }));
    expect(document.querySelector('.reminder-banner')).toBeNull();
    const mistakePanel = screen.getByRole('complementary', { name: /Home Mistake Vault/i });
    expect(
      within(mistakePanel).getByRole('button', { name: /Clear All Pending \(6\)/i }),
    ).toBeInTheDocument();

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
    expect(within(readingCard).getByLabelText(/Reading completion 25%/i)).toBeInTheDocument();
  });

  it('protects in-progress assessment answers via Reminders toast/dialog and HeaderNav Exit Test / Sign Out confirmations', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);
    await signInAsDemoStudent(user);

    await user.click(screen.getByRole('button', { name: /Open Grammar/i }));
    await user.click(screen.getByRole('button', { name: /Practice Grammar/i }));
    await user.click(screen.getByRole('button', { name: /^Submit Assessment$/i }));
    await user.click(screen.getByRole('button', { name: /Submit \(6 blank\)/i }));
    await user.click(screen.getByRole('button', { name: /Back to Home Dashboard/i }));

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Mistakes/i }));
    await user.click(screen.getByRole('button', { name: /Send Reminder Now/i }));
    expect(screen.getByText(/^Mistake Clearance Reminder$/i)).toBeInTheDocument();

    await user.click(within(nav).getByRole('button', { name: /^Home$/i }));
    await user.click(screen.getByRole('button', { name: /Open Vocabulary/i }));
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

    expect(screen.getByRole('heading', { name: /Vocabulary Progressive Practice/i })).toBeInTheDocument();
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
    await user.click(screen.getByRole('button', { name: /Open Vocabulary/i }));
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

    await user.click(screen.getByRole('button', { name: /Open Grammar/i }));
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
    expect(screen.queryByRole('heading', { name: 'Friday 3-Tier Sprint' })).not.toBeInTheDocument();
    const studentNav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(studentNav).getByRole('button', { name: /Assessments/i }));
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

    const studentNav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(studentNav).getByRole('button', { name: /Assessments/i }));
    expect(screen.queryByLabelText(/^Difficulty:/i)).not.toBeInTheDocument();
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

  it('shows live question timers, records per-question student timings for the teacher, and delivers teacher remarks & warnings to the target student', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    await signInAsDemoStudent(user);
    await user.click(screen.getByRole('button', { name: /Open Grammar/i }));
    await user.click(screen.getByRole('button', { name: /Practice Grammar/i }));

    expect(screen.getByTestId('question-timer')).toHaveTextContent(/Timer:\s*\d{2}:\d{2}/i);
    await user.click(screen.getAllByRole('radio')[0]);
    await user.click(screen.getByRole('button', { name: /Next Question/i }));
    expect(screen.getByTestId('question-timer')).toHaveTextContent(/Timer:\s*\d{2}:\d{2}/i);
    await user.click(screen.getAllByRole('radio')[1]);

    await user.click(screen.getByRole('button', { name: /^Submit Assessment$/i }));
    await user.click(screen.getByRole('button', { name: /Submit \(4 blank\)/i }));
    expect(screen.getByText(/Total Time Taken/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Back to Home Dashboard/i }));

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInAsDemoTeacher(user);

    await user.click(screen.getByRole('tab', { name: /Student Reports & Remarks \(1\)/i }));
    expect(screen.getByRole('heading', { name: /Student Performance, Question Timing & Teacher Feedback/i })).toBeInTheDocument();
    expect(screen.getByText(/Grammar Progressive Practice/i)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /Per-question timing for Grammar Progressive Practice/i })).toBeInTheDocument();
    expect(screen.getAllByText(/\d{2}:\d{2} \(\d+s\)/).length).toBeGreaterThanOrEqual(6);
    expectNoEmDashesInUi();

    await user.selectOptions(screen.getByLabelText(/^Student$/i), DEMO_STUDENT_ID);
    await user.selectOptions(screen.getByLabelText(/Message Type/i), 'warning');
    fireEvent.change(screen.getByLabelText(/Warning Message/i), {
      target: { value: 'Please take time to read all 4 options carefully.' },
    });
    await user.click(screen.getByRole('button', { name: /Send Warning to Student/i }));
    expect(screen.getByText(new RegExp(`Sent warning to Demo Student \\(${DEMO_STUDENT_ID}\\)`, 'i'))).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/^Student$/i), 'STU-00001-1-2');
    await user.selectOptions(screen.getByLabelText(/Message Type/i), 'remark');
    fireEvent.change(screen.getByLabelText(/Remark Message/i), {
      target: { value: 'Great progress on your vocabulary drills.' },
    });
    await user.click(screen.getByRole('button', { name: /Share Remark with Student/i }));
    expect(screen.getByText(/Sent remark to Student 1-2 \(STU-00001-1-2\)/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInWithId(user, DEMO_STUDENT_ID, DEMO_STUDENT_PASSWORD);
    expect(screen.getByRole('heading', { name: /Teacher Remarks & Warnings/i })).toBeInTheDocument();
    expect(screen.getByText('Please take time to read all 4 options carefully.')).toBeInTheDocument();
    expect(screen.queryByText('Great progress on your vocabulary drills.')).not.toBeInTheDocument();
    expectNoEmDashesInUi();

    await user.click(screen.getByRole('button', { name: /^Acknowledge$/i }));
    expect(screen.queryByRole('button', { name: /^Acknowledge$/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInAsDemoTeacher(user);
    await user.click(screen.getByRole('tab', { name: /Student Reports & Remarks/i }));
    expect(screen.getByText('Read by student')).toBeInTheDocument();
    expect(screen.getByText('Unread')).toBeInTheDocument();

    // Another teacher in the same institute (TCH-00001-2) must NOT see STU-00001-1-1's attempts or remarks
    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInWithId(user, 'TCH-00001-2', 'Teacher#00002');
    expect(screen.getByRole('tab', { name: /Student Reports & Remarks \(0\)/i })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /Student Reports & Remarks/i }));
    expect(screen.getByText(/No Student Submissions Yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/Grammar Progressive Practice/i)).not.toBeInTheDocument();
  });

  it('shows accurate unlocked counts and progressive pool notices in AssessmentsView without exposing difficulty tags', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);
    await signInAsDemoStudent(user);

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Assessments/i }));

    expect(screen.queryByText(/Section 1: Foundation/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Section 2: Core Proficiency/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Section 3: Mastery Challenge/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: /Vocabulary/i }));
    await user.click(screen.getByRole('checkbox', { name: /Listening/i }));
    await user.click(screen.getByRole('checkbox', { name: /Reading/i }));
    expect(screen.getByText(/Available in current progression: 9 · Total bank: 26/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Launch Progressive Practice \(12 Requested\)/i }));
    expect(screen.getByText(/Progressive pool notice:/i)).toBeInTheDocument();
    expect(screen.getByText(/Selected 9 of 12 requested questions/i)).toBeInTheDocument();
  });
});
