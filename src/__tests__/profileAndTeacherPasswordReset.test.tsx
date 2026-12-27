import { fireEvent, render, screen, within } from '@testing-library/react';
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

async function signInWithId(
  user: ReturnType<typeof userEvent.setup>,
  id: string,
  password: string,
) {
  const idInput = screen.getByLabelText(/^Access ID$/i);
  const pwInput = screen.getByLabelText(/^Password$/i);
  await user.clear(idInput);
  await user.type(idInput, id);
  await user.clear(pwInput);
  await user.type(pwInput, password);
  await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
}

describe('Profile customization, isolation, and teacher password resets', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('lets teacher reset an assigned student password directly from the Assigned Students roster and reset their own password', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    await signInWithId(user, DEMO_TEACHER_ID, DEMO_TEACHER_PASSWORD);

    // Teacher opens Assigned Students and clicks Reset Password next to Student 1-2
    const teacherNav = screen.getByRole('navigation', { name: /Teacher workspace/i });
    await user.click(within(teacherNav).getByRole('button', { name: /^Assigned Students/i }));
    const studentRow = screen
      .getByRole('button', { name: /Student 1-2(?:\s|$).*STU-00001-1-2(?!\d)/i })
      .closest('.assigned-student-roster-row') as HTMLElement;
    await user.click(within(studentRow).getByRole('button', { name: /^Reset Password$/i }));

    const pwInput = screen.getByLabelText(/New Password for Student 1-2 \(STU-00001-1-2\)/i);
    await user.type(pwInput, 'NewStuPass123');
    await user.click(screen.getByRole('button', { name: /^Save Password$/i }));
    expect(screen.getByText(/Password updated for Student 1-2 \(STU-00001-1-2\)/i)).toBeInTheDocument();

    // Teacher opens own profile, changes display name, and resets own password
    await user.click(screen.getByRole('button', { name: /Open teacher profile/i }));
    const dialog = screen.getByRole('dialog');
    const nameInput = within(dialog).getByLabelText(/^Display Name$/i);
    expect(nameInput).toHaveValue('Demo Teacher');
    await user.clear(nameInput);
    await user.type(nameInput, 'Prof. Maya');
    await user.click(within(dialog).getByRole('button', { name: /^Save Name$/i }));
    expect(within(dialog).getByText(/Display name updated/i)).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText(/^Current Password$/i), DEMO_TEACHER_PASSWORD);
    await user.type(within(dialog).getByLabelText(/^New Password$/i), 'NewTeachPass123');
    await user.type(within(dialog).getByLabelText(/^Confirm New Password$/i), 'NewTeachPass123');
    await user.click(within(dialog).getByRole('button', { name: /^Update Password$/i }));
    expect(within(dialog).getByText(/Password updated for TCH-00001-1/i)).toBeInTheDocument();
    expectNoEmDashesInUi();

    await user.click(within(dialog).getByRole('button', { name: /^Close$/i }));
    await user.click(screen.getByRole('button', { name: /^Sign Out$/i }));

    // Verify teacher can sign in with new password and sees updated display name (not Student 1)
    await signInWithId(user, DEMO_TEACHER_ID, 'NewTeachPass123');
    expect(within(screen.getByRole('banner')).getByText('Prof. Maya')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Sign Out$/i }));

    // Verify Student 1-2 can sign in with the reset password and does NOT inherit teacher/student 1 name
    await signInWithId(user, 'STU-00001-1-2', 'NewStuPass123');
    expect(within(screen.getByRole('banner')).getByText('Student 1-2')).toBeInTheDocument();
    expectNoEmDashesInUi();
  }, 20000);

  it('rejects SVG avatars, supports per-account local avatar upload without leaking to other accounts, and keeps Student display names distinct', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    await signInWithId(user, DEMO_STUDENT_ID, DEMO_STUDENT_PASSWORD);
    await user.click(screen.getByRole('button', { name: /Open student profile/i }));
    const dialog = screen.getByRole('dialog');

    const fileInput = dialog.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    // SVG must be rejected
    const svgFile = new File(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], 'evil.svg', {
      type: 'image/svg+xml',
    });
    fireEvent.change(fileInput, { target: { files: [svgFile] } });
    expect(await within(dialog).findByText(/SVG files are not allowed/i)).toBeInTheDocument();

    // Valid PNG uploads cleanly for Student 1
    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const pngFile = new File([pngBytes], 'avatar.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [pngFile] } });
    expect(await within(dialog).findByText(/Profile photo updated/i)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /^Remove Photo$/i })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /^Close$/i }));
    await user.click(screen.getByRole('button', { name: /^Sign Out$/i }));

    // Student 1-2 must NOT inherit Student 1's photo or display name
    await signInWithId(user, 'STU-00001-1-2', DEMO_STUDENT_PASSWORD);
    expect(within(screen.getByRole('banner')).getByText('Student 1-2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Open student profile/i }));
    const dialog2 = screen.getByRole('dialog');
    expect(within(dialog2).queryByRole('button', { name: /^Remove Photo$/i })).not.toBeInTheDocument();
    expect(within(dialog2).getByLabelText(/^Display Name$/i)).toHaveValue('Student 1-2');
    expect(within(dialog2).getByRole('button', { name: /^Upload Photo$/i })).toBeInTheDocument();
    expectNoEmDashesInUi();
  }, 15000);

  it('propagates updated student display name and profile picture to Leaderboard and Teacher views', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    await signInWithId(user, DEMO_STUDENT_ID, DEMO_STUDENT_PASSWORD);
    await user.click(screen.getByRole('button', { name: /Open student profile/i }));
    const dialog = screen.getByRole('dialog');

    // Update Student 1 display name and upload PNG avatar
    const nameInput = within(dialog).getByLabelText(/^Display Name$/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Rohan Verma');
    await user.click(within(dialog).getByRole('button', { name: /^Save Name$/i }));
    expect(within(dialog).getByText(/Display name updated/i)).toBeInTheDocument();

    const fileInput = dialog.querySelector('input[type="file"]') as HTMLInputElement;
    const pngFile = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], 'rohan.png', {
      type: 'image/png',
    });
    fireEvent.change(fileInput, { target: { files: [pngFile] } });
    expect(await within(dialog).findByText(/Profile photo updated/i)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /^Close$/i }));

    // Student Leaderboard podium & table show updated name and avatar image
    const studentNav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(studentNav).getByRole('button', { name: /^Leaderboard$/i }));
    expect(screen.getAllByText('Rohan Verma').length).toBeGreaterThanOrEqual(2);
    expect(document.querySelectorAll('.greek-avatar-img').length).toBeGreaterThanOrEqual(1);
    expect(document.querySelectorAll('.leaderboard-row-avatar-img').length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('button', { name: /^Sign Out$/i }));

    // Teacher sees updated name and avatar image in Teacher Home, Assigned Students, and Leaderboard
    await signInWithId(user, DEMO_TEACHER_ID, DEMO_TEACHER_PASSWORD);
    expect(screen.getByText('Rohan Verma')).toBeInTheDocument();
    expect(document.querySelectorAll('.standings-avatar-img').length).toBeGreaterThanOrEqual(1);

    const teacherNav = screen.getByRole('navigation', { name: /Teacher workspace/i });
    await user.click(within(teacherNav).getByRole('button', { name: /^Assigned Students/i }));
    expect(screen.getByText('Rohan Verma')).toBeInTheDocument();
    expect(document.querySelectorAll('.leaderboard-row-avatar-img').length).toBeGreaterThanOrEqual(1);

    await user.click(within(teacherNav).getByRole('button', { name: /^Leaderboard$/i }));
    expect(screen.getAllByText('Rohan Verma').length).toBeGreaterThanOrEqual(2);
    expect(document.querySelectorAll('.greek-avatar-img').length).toBeGreaterThanOrEqual(1);
    expectNoEmDashesInUi();
  }, 20000);
});
