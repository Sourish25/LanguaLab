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

    expect(screen.getByRole('heading', { name: /^Sign In$/i })).toBeInTheDocument();
    expect(screen.queryByText(/Enter your assigned Student, Teacher, or Admin ID and password\./i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Format: STU-00001-1-1/i)).not.toBeInTheDocument();
    expect(screen.getByText('Communication and Life Skills Lab')).toBeInTheDocument();
    expect(screen.queryByText(/English Proficiency & Mistake Clearance Studio/i)).not.toBeInTheDocument();
    expect(document.title).toBe('Sign In | CLSL');
    const loginBrandSvg = document.querySelector('.brand-mark svg');
    expect(loginBrandSvg).not.toBeNull();
    expect(loginBrandSvg).toHaveAttribute('aria-hidden', 'true');
    const idInput = screen.getByLabelText(/^Access ID$/i);
    expect(idInput).not.toHaveAttribute('aria-describedby');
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
      'login-form-error',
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
    expect(document.title).toBe('CLSL | Communication and Life Skills Lab');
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
    expect(screen.getByRole('heading', { name: 'Life Skills' })).toBeInTheDocument();
    expect(screen.getAllByText('0%')).toHaveLength(7);
    expect(screen.queryByRole('complementary', { name: /Home Mistake Vault/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Skill:/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reset dashboard filters/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open notifications \(0 unread\)/i })).toBeInTheDocument();
    expectNoEmDashesInUi();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    expect(screen.getByRole('heading', { name: /^Sign In$/i })).toBeInTheDocument();
    expect(window.localStorage.getItem('langualab:session:v1')).toBeNull();

    // Sign in as authenticated Startup Admin (ADM-LANGUALAB-1) to register an institute, issue a Teacher ID, and allocate Student IDs
    await signInWithId(user, DEMO_ADMIN_ID, DEMO_ADMIN_PASSWORD);
    expect(screen.getByRole('heading', { level: 1, name: /Startup Provisioning Console/i })).toBeInTheDocument();
    expect(document.title).toBe('Startup Provisioning Console | CLSL');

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
    expect(screen.queryByText(/Instructor Workspace/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Bank Skill Distribution/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/3-Section Pool Capacity/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/bank questions/i)).not.toBeInTheDocument();

    // Teacher top bar has Home, Set Questions, Assigned Students, Assignment, Question Bank
    const teacherNav = screen.getByRole('navigation', { name: /Teacher workspace/i });
    expect(within(teacherNav).getByRole('button', { name: /^Home$/i })).toBeInTheDocument();
    expect(within(teacherNav).queryByRole('button', { name: /^Set Question$/i })).not.toBeInTheDocument();
    expect(within(teacherNav).getByRole('button', { name: /^Assignment$/i })).toBeInTheDocument();
    await user.click(within(teacherNav).getByRole('button', { name: /Assigned Students/i }));
    expect(screen.getByRole('heading', { name: /^Assigned Students$/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Assigned Student IDs/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Share Report, Remark or Warning/i })).not.toBeInTheDocument();
    expect(screen.getByText('STU-00042-1-1')).toBeInTheDocument();
    expect(screen.getByText('STU-00042-1-2')).toBeInTheDocument();

    // Update teacher password via HeaderNav profile avatar modal (no separate Password button)
    expect(screen.queryByRole('button', { name: /Change password/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Open teacher profile/i }));
    expect(screen.getByRole('heading', { name: /Teacher Profile/i })).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Current Password/i), 'OakTch#42');
    await user.type(screen.getByLabelText(/^New Password$/i), 'OakTchNew#99');
    await user.type(screen.getByLabelText(/Confirm New Password/i), 'OakTchNew#99');
    await user.click(screen.getByRole('button', { name: /Update Password/i }));
    expect(screen.getByText(/Password updated for TCH-00042-1/i)).toBeInTheDocument();

    // Native dialog close (light-dismiss) must sync React state so the modal can be reopened
    const pwDialog = document.querySelector('dialog.modal-dialog') as HTMLDialogElement;
    fireEvent(pwDialog, new Event('close'));
    await user.click(screen.getByRole('button', { name: /Open teacher profile/i }));
    expect(screen.getByRole('heading', { name: /Change Password/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Close/i }));

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInWithId(user, 'STU-00042-1-1', 'OakStu#42');
    expect(screen.getByRole('heading', { level: 1, name: /Skill Lab/i })).toBeInTheDocument();
    const stuHeader = document.querySelector('.top-header') as HTMLElement;
    expect(within(stuHeader).getByText('Oak Cohort 1')).toBeInTheDocument();
    expect(within(stuHeader).getByText('STU-00042-1-1')).toBeInTheDocument();
    expect(within(stuHeader).queryByRole('button', { name: /Password/i })).not.toBeInTheDocument();

    // Clicking student initials opens Student Profile with student info & Change Password form
    await user.click(within(stuHeader).getByRole('button', { name: /Open student profile/i }));
    expect(screen.getByRole('heading', { name: /Student Profile/i })).toBeInTheDocument();
    const profileDetails = screen.getByRole('list', { name: /Profile details/i });
    expect(within(profileDetails).getByText('Oak Cohort 1')).toBeInTheDocument();
    expect(within(profileDetails).getByText('STU-00042-1-1')).toBeInTheDocument();
    expect(within(profileDetails).getByText('TCH-00042-1')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Change Password/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Close/i }));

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
    await user.click(
      within(screen.getByRole('navigation', { name: /Teacher workspace/i })).getByRole('button', {
        name: /^Set Questions$/i,
      }),
    );
    await user.click(screen.getByRole('button', { name: /Add Grammar Question/i }));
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
    await user.click(within(nav).getByRole('button', { name: /^Home$/i }));
    await user.click(screen.getByRole('button', { name: /Open Writing/i }));
    await user.click(screen.getByRole('button', { name: /^Practice Writing$/i }));

    const essayBox = screen.getByLabelText(/Your Written Response/i);
    let inputPasteEvt!: Event;
    act(() => {
      inputPasteEvt = new Event('paste', { bubbles: true, cancelable: true });
      essayBox.dispatchEvent(inputPasteEvt);
    });
    expect(inputPasteEvt.defaultPrevented).toBe(true);
    expect(screen.getByText(/Copy-Paste Guard Active/i)).toBeInTheDocument();

    await user.click(within(nav).getByRole('button', { name: /^Home$/i }));
    await user.click(screen.getByRole('button', { name: /Open Grammar/i }));
    await user.click(screen.getByRole('button', { name: /Practice Grammar/i }));
    expect(screen.queryByText(/Copy-Paste Blocked/i)).not.toBeInTheDocument();
    act(() => {
      const runnerCopy = new Event('copy', { bubbles: true, cancelable: true });
      document.dispatchEvent(runnerCopy);
    });
    expect(screen.getByText(/Copy-Paste Guard Active/i)).toBeInTheDocument();
  });

  it('shows incorrect answer, correct answer, logic/concept & material in Mistakes without reminders, and lets Practice Again reattempt without showing previous answer', async () => {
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
    expect(screen.queryByText(/Active Clearance Reminders/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Send Reminder Now/i })).not.toBeInTheDocument();

    const saved = JSON.parse(window.localStorage.getItem('langualab:workspace:v1')!);
    const firstMistake = saved.mistakes[0];
    const letters = ['A', 'B', 'C', 'D'] as const;
    const firstCard = document.querySelector('.mistake-card') as HTMLElement;
    expect(firstCard.textContent).not.toContain('(easy)');
    expect(firstCard.textContent).not.toContain('(medium)');
    expect(firstCard.textContent).not.toContain('(hard)');
    expect(firstCard.textContent).toContain('Your Answer (Incorrect): Skipped (no option selected)');
    expect(firstCard.textContent).toContain(
      `Correct Answer: ${letters[firstMistake.correctIndex]}. ${firstMistake.options[firstMistake.correctIndex]}`,
    );
    expect(firstCard.textContent).toContain(firstMistake.explanation);
    expect(firstCard.textContent).toContain('Material to Improve');

    // Switch to Practice Again tab right next to Mistakes tab
    await user.click(within(nav).getByRole('button', { name: /Practice Again/i }));
    expect(screen.getByRole('heading', { level: 1, name: /^Practice Again$/i })).toBeInTheDocument();
    const practiceCard = document.querySelector('.mistake-card') as HTMLElement;
    expect(practiceCard.textContent).not.toContain('Your Answer (Incorrect)');
    expect(practiceCard.textContent).not.toContain('Your previous answer');
    expect(practiceCard.textContent).not.toContain(firstMistake.explanation);

    const wrongIndex = (firstMistake.correctIndex + 1) % 4;
    await user.click(within(practiceCard).getAllByRole('radio')[wrongIndex]);
    await user.click(within(practiceCard).getByRole('button', { name: /Submit Answer/i }));
    expect(within(practiceCard).getByRole('status')).toHaveTextContent(/Incorrect/i);
    expect(practiceCard.textContent).not.toContain('Your previous answer');
    expect(practiceCard.textContent).not.toContain(firstMistake.explanation);

    await user.click(within(practiceCard).getAllByRole('radio')[firstMistake.correctIndex]);
    await user.click(within(practiceCard).getByRole('button', { name: /Submit Answer/i }));
    expect(within(practiceCard).getByRole('status')).toHaveTextContent(/Correct! Cleared/i);

    await user.click(screen.getByRole('button', { name: /Start Practice Again Quiz \(5\)/i }));
    expect(screen.getByRole('heading', { name: /Mistake 1 of 5 \(0 of 5 answered\)/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Verify Answer/i })).not.toBeInTheDocument();
    const quizRadios = screen.getAllByRole('radio');
    await user.click(quizRadios[0]);
    expect(screen.getByRole('heading', { name: /Mistake 1 of 5 \(1 of 5 answered\)/i })).toBeInTheDocument();
    expect(screen.queryByText(/Cleared\./i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Incorrect again/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Open notifications \(0 unread\)/i }));
    expect(screen.getByText(/No notifications from your teacher yet/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Close$/i }));

    await user.click(screen.getByRole('button', { name: /Exit Quiz/i }));
    await user.click(screen.getByRole('button', { name: /Start Practice Again Quiz \(5\)/i }));
    expect(screen.getByRole('heading', { name: /Mistake 1 of 5 \(0 of 5 answered\)/i })).toBeInTheDocument();
  });

  it('plays YouTube Listening videos inline without redirecting, renders Reading passages, and updates skill level % on clearance', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);
    await signInAsDemoStudent(user);

    await user.click(screen.getByRole('button', { name: /Open Listening/i }));
    await user.click(screen.getByRole('button', { name: /Practice Listening/i }));
    const listeningIframe = await screen.findByTitle(/Listening lesson:/i);
    expect(listeningIframe.tagName).toBe('IFRAME');
    expect(listeningIframe.getAttribute('src')).toContain('https://www.youtube-nocookie.com/embed/');
    expect(screen.queryByRole('link', { name: /Open Video on YouTube/i })).not.toBeInTheDocument();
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

    expect(screen.getByText(/Clear 6 Mistakes to Pass/i)).toBeInTheDocument();
    expect(screen.queryByText(/Blocked:/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Back to Home Dashboard/i }));
    expect(document.querySelector('.reminder-banner')).toBeNull();
    expect(screen.queryByRole('complementary', { name: /Home Mistake Vault/i })).not.toBeInTheDocument();
    const readingCardOnHome = screen.getByRole('heading', { name: 'Reading' }).closest('article') as HTMLElement;
    expect(within(readingCardOnHome).getByText(/6 mistake\(s\) pending clearance/i)).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Mistakes/i }));
    expect(screen.getByRole('heading', { name: /Mistake Vault & Concept Review/i })).toBeInTheDocument();
    expect(screen.queryByText(/Active Clearance Reminders/i)).not.toBeInTheDocument();
    expectNoEmDashesInUi();

    await user.click(within(nav).getByRole('button', { name: /Practice Again/i }));
    await user.click(screen.getByRole('button', { name: /Start Practice Again Quiz \(6\)/i }));
    const savedBeforeQuiz = JSON.parse(window.localStorage.getItem('langualab:workspace:v1')!);
    for (let step = 0; step < 6; step += 1) {
      const promptHeading = screen.getByRole('heading', { level: 2 }).textContent?.trim();
      const matchedMistake = savedBeforeQuiz.mistakes.find(
        (m: { status: string; prompt: string }) => m.status === 'unresolved' && m.prompt === promptHeading,
      );
      const radios = screen.getAllByRole('radio');
      await user.click(radios[matchedMistake.correctIndex]);
      await user.click(
        screen.getByRole('button', { name: step < 5 ? /Next Mistake/i : /Finish Clearance Session/i }),
      );
    }

    expect(screen.getByRole('heading', { name: /Clearance Session Summary/i })).toBeInTheDocument();
    expect(screen.getByText(/All Cleared/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Done$/i }));

    await user.click(
      within(screen.getByRole('navigation', { name: /Student workspace/i })).getByRole('button', { name: /^Home$/i }),
    );
    const readingCard = screen.getByRole('heading', { name: 'Reading' }).closest('article') as HTMLElement;
    expect(within(readingCard).getByText(/Level 1\/3/i)).toBeInTheDocument();
    expect(within(readingCard).getByLabelText(/Reading completion 75%/i)).toBeInTheDocument();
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

    expect(screen.getByRole('heading', { name: /Vocabulary Progressive Practice/i })).toBeInTheDocument();
    expect(screen.getAllByRole('radio')[1]).toBeChecked();

    await user.click(screen.getByRole('button', { name: /Open notifications \(0 unread\)/i }));
    expect(screen.getByText(/No notifications from your teacher yet/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Close$/i }));

    expect(screen.getByRole('heading', { name: /Vocabulary Progressive Practice/i })).toBeInTheDocument();
    expect(screen.getAllByRole('radio')[1]).toBeChecked();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await user.click(screen.getByRole('button', { name: /Discard Answers & Sign Out/i }));
    expect(screen.getByRole('heading', { name: /^Sign In$/i })).toBeInTheDocument();
  });

  it('launches clearance directly from post-submission Assessment Summary without discard prompt', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);
    await signInAsDemoStudent(user);

    await user.click(screen.getByRole('button', { name: /Open Grammar/i }));
    await user.click(screen.getByRole('button', { name: /Practice Grammar/i }));
    await user.click(screen.getByRole('button', { name: /^Submit Assessment$/i }));
    await user.click(screen.getByRole('button', { name: /Submit \(6 blank\)/i }));

    expect(screen.getByRole('heading', { name: /Assessment Summary:/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Clear Blocking Mistakes Now \(6\)/i }));

    expect(screen.queryByRole('heading', { name: /Leave active assessment/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Mistake 1 of 6/i })).toBeInTheDocument();
  });

  it('isolates Teacher Studio, supports Set/Edit Question with stale media cleanup & Cancel Edit, and reflects 3-section assignments to Students', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);
    await signInAsDemoTeacher(user);

    expect(screen.getByRole('heading', { level: 1, name: /Teacher Studio/i })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /Student workspace/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Skill Proficiency Levels/i })).not.toBeInTheDocument();
    expectNoEmDashesInUi();

    await user.click(
      within(screen.getByRole('navigation', { name: /Teacher workspace/i })).getByRole('button', {
        name: /^Set Questions$/i,
      }),
    );
    await user.click(screen.getByRole('button', { name: /Add Listening Question/i }));
    expect(screen.queryByLabelText(/Skill Module/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /YouTube & Topic Question Set/i })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Topic Name/i), {
      target: { value: 'Polite Modals' },
    });
    fireEvent.change(screen.getByLabelText(/YouTube Video Link/i), {
      target: { value: 'https://www.youtube.com/watch?v=XakoA2D0Okw' },
    });
    fireEvent.change(screen.getByLabelText(/Video Title/i), {
      target: { value: 'Modals Listening Clip' },
    });
    fireEvent.change(screen.getByLabelText(/Channel Name/i), {
      target: { value: 'TED-Ed' },
    });
    await user.click(screen.getByRole('button', { name: /\+ Add YouTube Link/i }));
    await user.selectOptions(screen.getByLabelText(/^Difficulty$/i), 'easy');
    fireEvent.change(screen.getByLabelText(/Question Prompt/i), {
      target: { value: 'Which modal verb signals polite permission in the clip?' },
    });
    fireEvent.change(screen.getByLabelText(/Option A/i), { target: { value: 'May' } });
    fireEvent.change(screen.getByLabelText(/Option B/i), { target: { value: 'Musted' } });
    fireEvent.change(screen.getByLabelText(/Option C/i), { target: { value: 'Canning' } });
    fireEvent.change(screen.getByLabelText(/Option D/i), { target: { value: 'Shall to' } });
    await user.click(screen.getByRole('button', { name: /Insert Question Set to Bank/i }));
    expect(screen.getByText(/Inserted 1 question\(s\) for topic "Polite Modals"/i)).toBeInTheDocument();

    const beforeEditState = JSON.parse(window.localStorage.getItem('langualab:workspace:v1')!);
    const createdQuestion = beforeEditState.bank.find(
      (q: { prompt: string }) => q.prompt === 'Which modal verb signals polite permission in the clip?',
    );
    expect(createdQuestion).toBeDefined();
    expect(createdQuestion.youtube?.videoId).toBe('XakoA2D0Okw');

    await user.click(screen.getByRole('button', { name: /Question Bank 105/i }));
    const createdRow = screen
      .getByText(/Which modal verb signals polite permission in the clip\?/i)
      .closest('tr') as HTMLElement;
    await user.click(within(createdRow).getByRole('button', { name: /^Edit$/i }));

    expect(screen.getByRole('heading', { name: /Edit Listening Question/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cancel Edit/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Cancel Edit/i }));
    expect(screen.getByRole('heading', { name: /Add Listening Video & Questions/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Question Bank 105/i }));
    const rowAgain = screen
      .getByText(/Which modal verb signals polite permission in the clip\?/i)
      .closest('tr') as HTMLElement;
    await user.click(within(rowAgain).getByRole('button', { name: /^Edit$/i }));

    await user.selectOptions(screen.getByLabelText(/Difficulty & Target Section/i), 'hard');
    fireEvent.change(screen.getByLabelText(/Question Prompt/i), {
      target: { value: 'Select the formal modal verb for polite permission.' },
    });
    await user.click(screen.getByRole('button', { name: /Save Question Changes/i }));
    expect(screen.getByText(/Updated listening \(hard\) question in the bank/i)).toBeInTheDocument();

    const afterEditState = JSON.parse(window.localStorage.getItem('langualab:workspace:v1')!);
    const updatedQuestion = afterEditState.bank.find(
      (q: { id: string }) => q.id === createdQuestion.id,
    );
    expect(updatedQuestion.id).toBe(createdQuestion.id);
    expect(updatedQuestion.source).toBe('teacher');
    expect(updatedQuestion.createdAt).toBe(createdQuestion.createdAt);
    expect(updatedQuestion.skill).toBe('listening');
    expect(updatedQuestion.difficulty).toBe('hard');
    expect(updatedQuestion.prompt).toBe('Select the formal modal verb for polite permission.');
    expect(updatedQuestion.youtube?.videoId).toBe('XakoA2D0Okw');

    await user.click(screen.getByRole('button', { name: /^Home$/i }));
    await user.click(screen.getByRole('button', { name: /^Assignment$/i }));
    await user.click(screen.getByRole('button', { name: /^Set Assignment$/i }));
    fireEvent.change(screen.getByLabelText(/Assignment Title/i), {
      target: { value: 'Friday 3-Tier Sprint' },
    });
    fireEvent.submit(screen.getByRole('button', { name: /Publish Assignment/i }).closest('form')!);
    expect(screen.getByText(/Published "Friday 3-Tier Sprint"/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInAsDemoStudent(user);
    expect(screen.queryByRole('heading', { name: 'Friday 3-Tier Sprint' })).not.toBeInTheDocument();
    const studentNav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(studentNav).getByRole('button', { name: /Assignments/i }));
    expect(screen.getByRole('heading', { name: 'Friday 3-Tier Sprint' })).toBeInTheDocument();
  });

  it('supports Teacher CSV upload, Deleting a teacher-added question, and empty/loading/error bulk upload states', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);
    await signInAsDemoTeacher(user);

    await user.click(
      within(screen.getByRole('navigation', { name: /Teacher workspace/i })).getByRole('button', {
        name: /^Set Questions$/i,
      }),
    );
    await user.click(screen.getByRole('button', { name: /Add Grammar Question/i }));
    await user.click(screen.getByRole('button', { name: /Bulk Upload \(CSV \/ JSON\)/i }));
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

    await user.click(screen.getByRole('button', { name: /Question Bank 105/i }));
    expect(screen.getByText(/Which modal expresses polite permission\?/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Delete$/i }));
    await user.click(screen.getByRole('button', { name: /Delete Question/i }));
    expect(screen.getByRole('button', { name: /Question Bank 104/i })).toBeInTheDocument();
  });

  it('filters visible items via the top-bar search pill and page-header filter pills in Student and Teacher views', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);
    await signInAsDemoStudent(user);

    await user.click(screen.getByRole('button', { name: /Search workspace/i }));
    const homeSearch = screen.getByRole('searchbox', { name: /Filter assignments and mistakes/i });
    await user.type(homeSearch, 'Reading');
    expect(screen.getByRole('heading', { name: 'Reading' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Grammar' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Clear search filter/i }));
    expect(screen.getByRole('heading', { name: 'Grammar' })).toBeInTheDocument();

    const studentNav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(studentNav).getByRole('button', { name: /Assignments/i }));
    expect(screen.queryByLabelText(/^Difficulty:/i)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /No Assignments Shared Yet/i })).toBeInTheDocument();

    await user.click(within(studentNav).getByRole('button', { name: /Mistakes/i }));
    expect(screen.queryByText(/Blocked Sections/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInAsDemoTeacher(user);

    await user.click(screen.getByRole('button', { name: /Question Bank 104/i }));
    await user.selectOptions(screen.getByLabelText(/^Skill:/i), 'listening');
    await user.selectOptions(screen.getByLabelText(/^Difficulty:/i), 'hard');
    await user.selectOptions(screen.getByLabelText(/^Source:/i), 'teacher');
    expect(screen.getByRole('heading', { name: /No Questions Match Current Filters/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Reset teacher filters/i }));
    const bankRegion = screen.getByRole('region', { name: /Classroom question bank table/i });
    expect(within(bankRegion).getByText((_, el) => el?.textContent?.trim() === '104 Questions')).toBeInTheDocument();
    expect(screen.queryByText(/Core Seed/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Search workspace/i }));
    const teacherSearch = screen.getByRole('searchbox', { name: /Filter question bank and assignments/i });
    await user.type(teacherSearch, 'TED-Ed');
    expect(within(bankRegion).queryByText((_, el) => el?.textContent?.trim() === '104 Questions')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Clear search filter/i }));
    expect(within(bankRegion).getByText((_, el) => el?.textContent?.trim() === '104 Questions')).toBeInTheDocument();
  });

  it('shows live question timers and records per-question student timings for the teacher isolated per teacher cohort', async () => {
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

    await user.click(
      within(screen.getByRole('navigation', { name: /Teacher workspace/i })).getByRole('button', {
        name: /Assigned Students/i,
      }),
    );
    expect(screen.getByRole('heading', { name: /^Assigned Students$/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Demo Student.*STU-00001-1-1/i }));
    expect(screen.getAllByText(/Grammar Progressive Practice/i).length).toBeGreaterThanOrEqual(1);
    await user.click(screen.getByRole('button', { name: /^Assignments/i }));
    expect(screen.getAllByText(/Grammar Progressive Practice/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('region', { name: /Per-question timing for Grammar Progressive Practice/i })).toBeInTheDocument();
    expect(screen.getAllByText(/\d{2}:\d{2} \(\d+s\)/).length).toBeGreaterThanOrEqual(6);
    expectNoEmDashesInUi();

    // Another teacher in the same institute (TCH-00001-2) must NOT see STU-00001-1-1's attempts
    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInWithId(user, 'TCH-00001-2', 'Teacher#00002');
    await user.click(
      within(screen.getByRole('navigation', { name: /Teacher workspace/i })).getByRole('button', {
        name: /Assigned Students/i,
      }),
    );
    await user.click(screen.getByRole('button', { name: /STU-00001-2-1/i }));
    await user.click(screen.getByRole('button', { name: /^Assignments/i }));
    expect(screen.getByText(/No Student Submissions Yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/Grammar Progressive Practice/i)).not.toBeInTheDocument();
  });

  it('shows only teacher-shared assignments under Assignments and removes curriculum tests, builder, filter pills, and Blocked wording', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    // Another teacher (TCH-00001-2) publishes an assignment for their students
    await signInWithId(user, 'TCH-00001-2', 'Teacher#00002');
    await user.click(screen.getByRole('button', { name: /^Assignment$/i }));
    await user.click(screen.getByRole('button', { name: /^Set Assignment$/i }));
    fireEvent.change(screen.getByLabelText(/Assignment Title/i), {
      target: { value: 'Teacher 2 Exclusive Quiz' },
    });
    fireEvent.submit(screen.getByRole('button', { name: /Publish Assignment/i }).closest('form')!);
    expect(screen.getByText(/Published "Teacher 2 Exclusive Quiz"/i)).toBeInTheDocument();

    // Demo teacher (TCH-00001-1) publishes an assignment for STU-00001-1-1
    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInAsDemoTeacher(user);
    await user.click(screen.getByRole('button', { name: /^Assignment$/i }));
    await user.click(screen.getByRole('button', { name: /^Set Assignment$/i }));
    fireEvent.change(screen.getByLabelText(/Assignment Title/i), {
      target: { value: 'Teacher 1 Shared Quiz' },
    });
    fireEvent.submit(screen.getByRole('button', { name: /Publish Assignment/i }).closest('form')!);
    expect(screen.queryByText('Teacher 2 Exclusive Quiz')).not.toBeInTheDocument();
    expect(screen.queryByText(/Core Diagnostic/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInAsDemoStudent(user);

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Assignments/i }));

    expect(screen.queryByText(/Progressive Practice Builder/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Core Diagnostic/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Unit Fluency Check/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Full 100-Problem Mastery Exam/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Teacher 2 Exclusive Quiz')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Teacher 1 Shared Quiz' })).toBeInTheDocument();
    expect(screen.queryByText(/^Blocked$/i)).not.toBeInTheDocument();

    // Filter assignments by search query
    await user.click(screen.getByRole('button', { name: /Search workspace/i }));
    const studentSearch = screen.getByRole('searchbox', { name: /Filter assignments and mistakes/i });
    await user.type(studentSearch, 'zzzz-no-match');
    expect(screen.getByRole('heading', { name: /No Assignments Match Current Filters/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Clear search filter/i }));
    expect(screen.getByRole('heading', { name: 'Teacher 1 Shared Quiz' })).toBeInTheDocument();
  });
});
