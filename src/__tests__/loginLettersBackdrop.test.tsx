import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import {
  BACKGROUND_LETTER_HOLD_MS,
  LoginLettersBackdrop,
} from '../components/LoginLettersBackdrop';
import { LoginScreen } from '../components/LoginScreen';
import { createInitialState } from '../data/seedBank';
import {
  DEMO_STUDENT_ID,
  DEMO_STUDENT_PASSWORD,
  DEMO_TEACHER_ID,
  DEMO_TEACHER_PASSWORD,
} from '../domain/accessIds';

describe('3D English Letters Backdrop (Login & Site-Wide)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders all 26 English letters inside an aria-hidden backdrop and lifts nearby letters on cursor move', () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    render(<LoginScreen state={createInitialState()} onSignIn={vi.fn()} />);

    const backdrop = screen.getByTestId('login-letters-backdrop');
    expect(backdrop).toHaveAttribute('aria-hidden', 'true');

    vi.spyOn(backdrop, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 1000,
      height: 800,
      right: 1000,
      bottom: 800,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const letters = Array.from(backdrop.querySelectorAll<HTMLElement>('.login-letter-slot'));
    const alphabet = letters.map((el) => el.textContent).sort().join('');
    expect(alphabet).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');

    // Move cursor directly over letter A (7%, 20% => 70, 160)
    fireEvent.mouseMove(window, { clientX: 70, clientY: 160 });
    expect(rafCallbacks.length).toBeGreaterThan(0);
    rafCallbacks.shift()!(16);

    const letterA = letters.find((el) => el.textContent === 'A')!;
    const letterZ = letters.find((el) => el.textContent === 'Z')!;
    expect(letterA.getAttribute('data-near')).toBe('true');
    expect(parseFloat(letterA.style.getPropertyValue('--lift-y'))).toBeLessThan(-20);
    expect(parseFloat(letterA.style.getPropertyValue('--lift-z'))).toBeGreaterThan(80);
    expect(letterZ.getAttribute('data-near')).toBeNull();
    expect(letterZ.style.getPropertyValue('--lift-y')).toBe('0px');
    expect(letterZ.style.getPropertyValue('--tilt-x')).toBe('0deg');
    expect(letterZ.style.getPropertyValue('--tilt-y')).toBe('0deg');
    // Whole-stage parallax tilt is disabled so distant letters do not move with the cursor
    expect(backdrop.style.getPropertyValue('--stage-rx') || '0deg').toBe('0deg');
    expect(backdrop.style.getPropertyValue('--stage-ry') || '0deg').toBe('0deg');

    // Leaving the window smoothly resets letter A
    fireEvent.pointerLeave(window);
    rafCallbacks.shift()!(32);
    expect(letterA.getAttribute('data-near')).toBeNull();
    expect(letterA.style.getPropertyValue('--lift-y')).toBe('0px');
    expect(letterA.style.getPropertyValue('--lift-z')).toBe('0px');
  });

  it('renders the interactive 3D letters backdrop across signed-in Student and Teacher pages', async () => {
    const user = userEvent.setup({ delay: null });
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    render(<App />);

    // Login screen uses login variant
    expect(screen.getByTestId('login-letters-backdrop')).toBeInTheDocument();

    // Sign in as Student -> workspace variant is mounted behind .app-shell
    await user.type(screen.getByLabelText(/^Access ID$/i), DEMO_STUDENT_ID);
    await user.type(screen.getByLabelText(/^Password$/i), DEMO_STUDENT_PASSWORD);
    await user.click(screen.getByRole('button', { name: /^Sign In$/i }));

    const studentBackdrop = screen.getByTestId('site-letters-backdrop');
    expect(studentBackdrop).toHaveAttribute('aria-hidden', 'true');
    expect(studentBackdrop.className).toContain('is-workspace');
    expect(studentBackdrop.querySelectorAll('.login-letter-slot')).toHaveLength(26);
    const centerWorkspaceLetters = Array.from(
      studentBackdrop.querySelectorAll<HTMLElement>('.login-letter-slot'),
    ).filter((el) => {
      const x = parseFloat(el.style.left);
      const y = parseFloat(el.style.top);
      return x >= 35 && x <= 65 && y >= 25 && y <= 75;
    });
    expect(centerWorkspaceLetters.length).toBeGreaterThanOrEqual(4);

    vi.spyOn(studentBackdrop, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 1000,
      height: 800,
      right: 1000,
      bottom: 800,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    fireEvent.mouseMove(window, { clientX: 70, clientY: 160 });
    while (rafCallbacks.length > 0) rafCallbacks.shift()!(16);
    const letterA = Array.from(studentBackdrop.querySelectorAll<HTMLElement>('.login-letter-slot')).find(
      (el) => el.textContent === 'A',
    )!;
    expect(letterA.getAttribute('data-near')).toBe('true');

    // Persists across Teacher workspace as well
    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await user.type(screen.getByLabelText(/^Access ID$/i), DEMO_TEACHER_ID);
    await user.type(screen.getByLabelText(/^Password$/i), DEMO_TEACHER_PASSWORD);
    await user.click(screen.getByRole('button', { name: /^Sign In$/i }));

    const teacherBackdrop = screen.getByTestId('site-letters-backdrop');
    expect(teacherBackdrop).toHaveAttribute('aria-hidden', 'true');
    expect(teacherBackdrop.className).toContain('is-workspace');
    expect(teacherBackdrop.querySelectorAll('.login-letter-slot')).toHaveLength(26);
  });

  it('requires holding a background letter for 3 seconds before picking it up and moving it around', () => {
    vi.useFakeTimers();
    try {
      render(<LoginLettersBackdrop variant="workspace" />);
      const backdrop = screen.getByTestId('site-letters-backdrop');
      vi.spyOn(backdrop, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        top: 0,
        width: 1000,
        height: 800,
        right: 1000,
        bottom: 800,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      });

      const letterA = Array.from(backdrop.querySelectorAll<HTMLElement>('.login-letter-slot')).find(
        (el) => el.textContent === 'A',
      )!;

      // Releasing before 3 seconds does NOT pick up the letter
      fireEvent.pointerDown(letterA, { clientX: 70, clientY: 160, button: 0 });
      expect(letterA.getAttribute('data-holding')).toBe('true');
      expect(screen.getByTestId('letter-hold-ring')).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(BACKGROUND_LETTER_HOLD_MS - 500);
      });
      expect(screen.queryByTestId('carried-letter')).not.toBeInTheDocument();
      fireEvent.pointerUp(window);
      expect(letterA.getAttribute('data-holding')).toBeNull();
      expect(screen.queryByTestId('letter-hold-ring')).not.toBeInTheDocument();

      // Holding for full 3 seconds via empty background hit-test (simulating z-index overlay above backdrop)
      fireEvent.mouseDown(document.body, { clientX: 70, clientY: 160, button: 0 });
      expect(letterA.getAttribute('data-holding')).toBe('true');
      expect(screen.getByTestId('letter-hold-ring')).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(BACKGROUND_LETTER_HOLD_MS);
      });
      expect(screen.queryByTestId('letter-hold-ring')).not.toBeInTheDocument();
      expect(letterA.getAttribute('data-picked')).toBe('true');
      const ghost = screen.getByTestId('carried-letter');
      expect(ghost.textContent).toBe('A');

      // Drag to (600, 400) -> 60%, 50%
      fireEvent.mouseMove(window, { clientX: 600, clientY: 400 });
      expect(parseFloat(ghost.style.left)).toBe(600);
      expect(parseFloat(ghost.style.top)).toBe(400);
      expect(parseFloat(letterA.style.left)).toBe(60);
      expect(parseFloat(letterA.style.top)).toBe(50);

      // Release -> ghost disappears and letter rests at its new position
      fireEvent.pointerUp(window);
      expect(screen.queryByTestId('carried-letter')).not.toBeInTheDocument();
      expect(letterA.getAttribute('data-picked')).toBeNull();
      expect(parseFloat(letterA.style.left)).toBe(60);
      expect(parseFloat(letterA.style.top)).toBe(50);
    } finally {
      vi.useRealTimers();
    }
  });
});
