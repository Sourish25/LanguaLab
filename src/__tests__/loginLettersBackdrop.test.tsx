import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoginScreen } from '../components/LoginScreen';
import { createInitialState } from '../data/seedBank';

describe('LoginScreen 3D English Letters Backdrop', () => {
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

    // Leaving the window smoothly resets letter A
    fireEvent.pointerLeave(window);
    rafCallbacks.shift()!(32);
    expect(letterA.getAttribute('data-near')).toBeNull();
    expect(letterA.style.getPropertyValue('--lift-y')).toBe('0px');
    expect(letterA.style.getPropertyValue('--lift-z')).toBe('0px');
  });
});
