import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App, { STUDENT_IDLE_TIMEOUT_MS } from '../App';
import {
  stepLetterBodies,
  type FloatingLetterBody,
} from '../components/IdleLettersPlayground';
import {
  DEMO_STUDENT_ID,
  DEMO_TEACHER_ID,
} from '../domain/accessIds';
import { loadSession, saveSession } from '../domain/storage';

describe('Student 10-Minute Idle Timeout & Interactive Colliding Letters Playground', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T10:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('resolves elastic collisions, separates overlapping letters, bounces off walls, and lets grabbed letters knock others', () => {
    const bodies: FloatingLetterBody[] = [
      {
        char: 'A',
        x: 100,
        y: 200,
        vx: 160,
        vy: 0,
        radius: 30,
        rotZ: 0,
        vRot: 0,
        mass: 900,
        tone: 'lime',
        flash: 0,
      },
      {
        char: 'B',
        x: 150,
        y: 200,
        vx: -160,
        vy: 0,
        radius: 30,
        rotZ: 0,
        vRot: 0,
        mass: 900,
        tone: 'orange',
        flash: 0,
      },
    ];

    const hits = stepLetterBodies(bodies, 800, 600, 0.016, null);
    expect(hits).toBe(1);
    // Separated so distance >= sum of radii
    expect(bodies[1].x - bodies[0].x).toBeGreaterThanOrEqual(59.9);
    // Velocities reversed (bounced apart)
    expect(bodies[0].vx).toBeLessThan(0);
    expect(bodies[1].vx).toBeGreaterThan(0);
    expect(bodies[0].flash).toBe(1);
    expect(bodies[1].flash).toBe(1);

    // Wall bounce keeps letter strictly inside viewport
    const wallBody: FloatingLetterBody[] = [
      {
        char: 'W',
        x: 10,
        y: 200,
        vx: -200,
        vy: 0,
        radius: 30,
        rotZ: 0,
        vRot: 0,
        mass: 900,
        tone: 'neutral',
        flash: 0,
      },
    ];
    stepLetterBodies(wallBody, 800, 600, 0.016, null);
    expect(wallBody[0].x).toBeGreaterThanOrEqual(30);
    expect(wallBody[0].vx).toBeGreaterThan(0);

    // Grabbed letter stays pinned while knocking the colliding letter away
    const grabPair: FloatingLetterBody[] = [
      { ...bodies[0], x: 200, y: 200, vx: 300, vy: 0, flash: 0 },
      { ...bodies[1], x: 240, y: 200, vx: 0, vy: 0, flash: 0 },
    ];
    stepLetterBodies(grabPair, 800, 600, 0.016, 0);
    expect(grabPair[0].x).toBe(200);
    expect(grabPair[1].x).toBeGreaterThanOrEqual(260);
    expect(grabPair[1].vx).toBeGreaterThan(0);
  });

  it('terminates an idle Student session after 10 minutes, supports grabbing letters, and respects activity resets', () => {
    saveSession({
      role: 'student',
      accessId: DEMO_STUDENT_ID,
      instituteId: '00001',
      teacherCode: '1',
      displayName: 'Demo Student',
      signedInAt: new Date().toISOString(),
    });

    render(<App />);
    expect(screen.getByRole('heading', { name: /Skill Lab/i })).toBeInTheDocument();

    // Advance 9 minutes -> still signed in
    act(() => {
      vi.advanceTimersByTime(STUDENT_IDLE_TIMEOUT_MS - 60_000);
    });
    expect(screen.getByRole('heading', { name: /Skill Lab/i })).toBeInTheDocument();
    expect(screen.queryByTestId('idle-letters-playground')).not.toBeInTheDocument();

    // Activity resets the 10-minute timer
    act(() => {
      fireEvent.keyDown(window, { key: 'a' });
      vi.advanceTimersByTime(STUDENT_IDLE_TIMEOUT_MS - 1_000);
    });
    expect(screen.getByRole('heading', { name: /Skill Lab/i })).toBeInTheDocument();

    // Final idle second terminates session and launches floating letters playground
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(loadSession()).toBeNull();
    const playground = screen.getByTestId('idle-letters-playground');
    expect(playground).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Session Ended/i })).toBeInTheDocument();
    expect(playground.querySelectorAll('.idle-letter-tile')).toHaveLength(26);

    // Grab & drag letter A
    const letterA = screen.getByRole('button', { name: 'Floating letter A' });
    fireEvent.pointerDown(letterA, { clientX: 120, clientY: 160, pointerId: 1 });
    expect(letterA.getAttribute('data-grabbed')).toBe('true');
    fireEvent.pointerMove(window, { clientX: 300, clientY: 260, pointerId: 1 });
    fireEvent.pointerUp(window, { pointerId: 1 });
    expect(letterA.getAttribute('data-grabbed')).toBeNull();

    // Sign In Again returns cleanly to Login screen
    fireEvent.click(screen.getByRole('button', { name: /Sign In Again/i }));
    expect(screen.queryByTestId('idle-letters-playground')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^Sign In$/i })).toBeInTheDocument();
  });

  it('does NOT terminate idle Teacher sessions after 10 minutes', () => {
    saveSession({
      role: 'teacher',
      accessId: DEMO_TEACHER_ID,
      instituteId: '00001',
      teacherCode: '1',
      displayName: 'Demo Teacher',
      signedInAt: new Date().toISOString(),
    });

    render(<App />);
    expect(screen.getByRole('heading', { name: /Teacher Studio/i })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(STUDENT_IDLE_TIMEOUT_MS + 60_000);
    });

    expect(loadSession()?.role).toBe('teacher');
    expect(screen.getByRole('heading', { name: /Teacher Studio/i })).toBeInTheDocument();
    expect(screen.queryByTestId('idle-letters-playground')).not.toBeInTheDocument();
  });
});
