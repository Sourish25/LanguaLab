import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { DEMO_STUDENT_ID, DEMO_STUDENT_PASSWORD } from '../domain/accessIds';
import {
  THEME_STORAGE_KEY,
  applyTheme,
  loadTheme,
  saveTheme,
  toggleTheme,
} from '../domain/theme';

async function signInAsStudent(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/^Access ID$/i), DEMO_STUDENT_ID);
  await user.type(screen.getByLabelText(/^Password$/i), DEMO_STUDENT_PASSWORD);
  await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
}

describe('Theme helper and WorkspaceRail toggle', () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset.theme;
    document.documentElement.style.colorScheme = '';
  });

  it('defaults to dark mode, handles invalid values, and toggles cleanly', () => {
    expect(loadTheme()).toBe('dark');
    window.localStorage.setItem(THEME_STORAGE_KEY, 'sepia');
    expect(loadTheme()).toBe('dark');

    saveTheme('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(loadTheme()).toBe('light');

    applyTheme('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');

    expect(toggleTheme('light')).toBe('dark');
    expect(toggleTheme('dark')).toBe('light');
  });

  it('places the theme toggle between sound and scroll-to-top, updates data-theme, and persists', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');

    await signInAsStudent(user);

    const rail = screen.getByRole('complementary', { name: /Workspace tools/i });
    const buttons = within(rail).getAllByRole('button');
    expect(buttons).toHaveLength(5);
    expect(buttons[0]).toHaveAccessibleName(/Mute interface sound effects|Enable interface sound effects/i);
    expect(buttons[1]).toHaveAccessibleName('Switch to light mode');
    expect(buttons[1]).toHaveAttribute('aria-pressed', 'false');
    expect(buttons[2]).toHaveAccessibleName('Course Planner');
    expect(buttons[3]).toHaveAccessibleName('Open The Lexicon dictionary');
    expect(buttons[4]).toHaveAccessibleName('Scroll workspace to top');

    await user.click(buttons[1]);
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(buttons[1]).toHaveAccessibleName('Switch to dark mode');
    expect(buttons[1]).toHaveAttribute('aria-pressed', 'true');

    await user.click(buttons[1]);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(buttons[1]).toHaveAccessibleName('Switch to light mode');
    expect(buttons[1]).toHaveAttribute('aria-pressed', 'false');
  });

  it('hydrates stored light theme on initial mount', async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    const user = userEvent.setup({ delay: null });
    render(<App />);

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');

    await signInAsStudent(user);
    const rail = screen.getByRole('complementary', { name: /Workspace tools/i });
    const themeBtn = within(rail).getByRole('button', { name: 'Switch to dark mode' });
    expect(themeBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('expands a circular view transition from the clicked theme button center when supported', async () => {
    const user = userEvent.setup({ delay: null });
    const animateSpy = vi.fn();
    const origAnimate = document.documentElement.animate;
    let resolveReady: () => void = () => {};
    let resolveFinished: () => void = () => {};
    const readyPromise = new Promise<void>((res) => {
      resolveReady = res;
    });
    const finishedPromise = new Promise<void>((res) => {
      resolveFinished = res;
    });
    const startVT = vi.fn((cb: () => void) => {
      cb();
      return { ready: readyPromise, finished: finishedPromise };
    });

    Object.defineProperty(document.documentElement, 'animate', {
      configurable: true,
      value: animateSpy,
    });
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      value: startVT,
    });

    try {
      render(<App />);
      await signInAsStudent(user);

      const rail = screen.getByRole('complementary', { name: /Workspace tools/i });
      const themeBtn = within(rail).getByRole('button', { name: 'Switch to light mode' });
      vi.spyOn(themeBtn, 'getBoundingClientRect').mockReturnValue({
        left: 20,
        top: 120,
        width: 40,
        height: 40,
        right: 60,
        bottom: 160,
        x: 20,
        y: 120,
        toJSON: () => ({}),
      });

      await user.click(themeBtn);
      expect(startVT).toHaveBeenCalledTimes(1);
      expect(document.documentElement.dataset.theme).toBe('light');
      expect(document.documentElement.classList.contains('is-theme-transitioning')).toBe(true);

      resolveReady();
      await Promise.resolve();
      await Promise.resolve();
      expect(animateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          clipPath: [
            'circle(0px at 40px 140px)',
            expect.stringMatching(/^circle\([\d.]+px at 40px 140px\)$/),
          ],
        }),
        expect.objectContaining({
          duration: 950,
          easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
          fill: 'both',
          pseudoElement: '::view-transition-new(root)',
        }),
      );

      resolveFinished();
      await Promise.resolve();
      await Promise.resolve();
      expect(document.documentElement.classList.contains('is-theme-transitioning')).toBe(false);
    } finally {
      Object.defineProperty(document.documentElement, 'animate', {
        configurable: true,
        value: origAnimate,
      });
      Reflect.deleteProperty(document, 'startViewTransition');
    }
  });
});
