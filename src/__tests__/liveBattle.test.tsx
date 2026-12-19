import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialState } from '../data/seedBank';
import {
  BATTLE_QUESTION_COUNT,
  BATTLE_SKILLS,
  buildLiveBattlePacket,
  determineBattleOutcome,
  getLiveBattleRoom,
  saveLiveBattleRoom,
} from '../domain/liveBattle';
import { LiveBattleView } from '../components/LiveBattleView';
import { saveSession } from '../domain/storage';
import { DEMO_STUDENT_ID } from '../domain/accessIds';
import App from '../App';

describe('Live Battle Practice', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('restricts skills to vocabulary, grammar, and reading only, with 5 MCQs and 1 paragraph for reading', () => {
    expect([...BATTLE_SKILLS]).toEqual(['vocabulary', 'grammar', 'reading']);

    const state = createInitialState();

    // Vocabulary: 5 MCQs, no passage, deterministic by seed
    const vocabA = buildLiveBattlePacket('vocabulary', state.bank, 12345);
    const vocabB = buildLiveBattlePacket('vocabulary', state.bank, 12345);
    expect(vocabA.questions).toHaveLength(BATTLE_QUESTION_COUNT);
    expect(vocabA.passage).toBeNull();
    expect(vocabA.questions.every((q) => q.skill === 'vocabulary')).toBe(true);
    expect(vocabA.questions.map((q) => q.id)).toEqual(vocabB.questions.map((q) => q.id));

    // Grammar: 5 MCQs, no passage
    const grammar = buildLiveBattlePacket('grammar', state.bank, 99);
    expect(grammar.questions).toHaveLength(BATTLE_QUESTION_COUNT);
    expect(grammar.passage).toBeNull();
    expect(grammar.questions.every((q) => q.skill === 'grammar')).toBe(true);

    // Reading: strictly 1 paragraph + 5 MCQs linked to that passage
    const reading = buildLiveBattlePacket('reading', state.bank, 777);
    expect(reading.questions).toHaveLength(BATTLE_QUESTION_COUNT);
    expect(reading.passage).not.toBeNull();
    expect(reading.passage!.paragraphs).toHaveLength(1);
    expect(reading.questions.every((q) => q.skill === 'reading')).toBe(true);
    expect(reading.questions.every((q) => q.passageId === reading.passage!.id)).toBe(true);
  });

  it('determines winner by accuracy first and breaks ties with faster completion time', () => {
    expect(determineBattleOutcome(4, 3, 50_000, 20_000)).toBe('win');
    expect(determineBattleOutcome(2, 4, 15_000, 45_000)).toBe('loss');
    expect(determineBattleOutcome(4, 4, 25_000, 30_000)).toBe('win');
    expect(determineBattleOutcome(4, 4, 35_000, 30_000)).toBe('loss');
    expect(determineBattleOutcome(4, 4, 30_000, 30_000)).toBe('draw');
  });

  it('shows only Vocabulary, Grammar, and Reading in the Student Live Battle tab and runs a share-code battle', () => {
    vi.useFakeTimers();
    const state = createInitialState();
    saveSession({
      role: 'student',
      accessId: DEMO_STUDENT_ID,
      instituteId: '00001',
      teacherCode: '1',
      displayName: 'Demo Student',
      signedInAt: new Date().toISOString(),
    });

    render(<App />);

    // Open Live Battle from student top navigation
    fireEvent.click(screen.getByRole('button', { name: /Live Battle/i }));
    expect(screen.getByRole('heading', { name: /Live Battle Practice/i })).toBeInTheDocument();

    const radioGroup = screen.getByRole('radiogroup', { name: /Battle skill selection/i });
    expect(radioGroup.textContent).toContain('Vocabulary');
    expect(radioGroup.textContent).toContain('Grammar');
    expect(radioGroup.textContent).toContain('Reading');
    expect(radioGroup.textContent).not.toContain('Listening');
    expect(radioGroup.textContent).not.toContain('Writing');
    expect(radioGroup.textContent).not.toContain('Speaking');

    // Select Reading and create a shareable battle code
    fireEvent.click(screen.getByRole('radio', { name: /Reading/i }));
    fireEvent.click(screen.getByRole('button', { name: /Create Battle Code/i }));

    const codeBox = screen.getByTestId('battle-room-code');
    const code = codeBox.textContent!.trim();
    expect(code).toMatch(/^LL-[A-Z0-9]{4}$/);
    const saved = getLiveBattleRoom(code);
    expect(saved?.skill).toBe('reading');
    expect(saved?.status).toBe('waiting');

    // Start immediately against an AI opponent
    fireEvent.click(screen.getByRole('button', { name: /Compete Against AI Instead/i }));

    // Reading battle shows strictly 1 paragraph and properly styled MCQ option cards
    const passageAside = screen.getByLabelText('Reading battle paragraph');
    expect(passageAside.querySelectorAll('.battle-single-paragraph')).toHaveLength(1);
    expect(screen.getByText('Question 1 of 5')).toBeInTheDocument();
    expect(document.querySelectorAll('.mcq-option-label.battle-mcq-option')).toHaveLength(4);
    expect(document.querySelectorAll('.battle-option-badge')).toHaveLength(4);

    // Answer all 5 questions without seeing right/wrong mid-battle
    for (let i = 0; i < 5; i += 1) {
      const options = screen.getAllByRole('radio');
      fireEvent.click(options[0]);
      // Deferred grading: no "Correct" or "Incorrect" badge while answering
      expect(screen.queryByText(/^Incorrect$/i)).not.toBeInTheDocument();
      const nextBtn = screen.getByRole('button', {
        name: i === 4 ? /Finish Battle/i : /Next Question/i,
      });
      fireEvent.click(nextBtn);
    }

    // Wait for simulated opponent or click Show My Results Now
    expect(screen.getByRole('button', { name: /Show My Results Now/i })).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    expect(screen.getByText(/Full 5-Question Breakdown/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Correct answer:/i)).toHaveLength(5);
    expect(state.bank.length).toBeGreaterThan(0);
  });

  it('lets a second student join an existing shared battle code', () => {
    const state = createInitialState();
    saveLiveBattleRoom({
      code: 'LL-TEST',
      mode: 'code',
      skill: 'grammar',
      seed: 4242,
      status: 'waiting',
      createdAt: Date.now(),
      host: {
        id: 'STU-00001-1-1',
        name: 'Host Student',
        answeredCount: 0,
        correctCount: 0,
        totalMs: 0,
        answers: [],
        finished: false,
        updatedAt: Date.now(),
      },
    });

    render(
      <LiveBattleView
        session={{
          role: 'student',
          accessId: 'STU-00001-1-2',
          instituteId: '00001',
          teacherCode: '1',
          displayName: 'Guest Student',
          signedInAt: new Date().toISOString(),
        }}
        bank={state.bank}
        accessIds={state.accessIds}
        battleHistory={[]}
        onRecordBattle={vi.fn()}
        onBackToHome={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Enter battle room code/i), {
      target: { value: 'll-test' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Join Battle/i }));

    expect(screen.getByText('Question 1 of 5')).toBeInTheDocument();
    expect(screen.getByText('Host Student')).toBeInTheDocument();
    expect(screen.getByText('LL-TEST')).toBeInTheDocument();
    expect(getLiveBattleRoom('LL-TEST')?.status).toBe('active');
    expect(getLiveBattleRoom('LL-TEST')?.guest?.id).toBe('STU-00001-1-2');
  });

  it('asks the student whether to compete against AI when no real player is in the random queue', () => {
    vi.useFakeTimers();
    const state = createInitialState();

    render(
      <LiveBattleView
        session={{
          role: 'student',
          accessId: 'STU-00001-1-9',
          instituteId: '00001',
          teacherCode: '1',
          displayName: 'Solo Student',
          signedInAt: new Date().toISOString(),
        }}
        bank={state.bank}
        accessIds={state.accessIds}
        battleHistory={[]}
        onRecordBattle={vi.fn()}
        onBackToHome={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Find Random Opponent/i }));
    expect(screen.getByRole('heading', { name: /Finding an Opponent/i })).toBeInTheDocument();

    // After search window expires, prompt user instead of silently starting an AI bot
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByRole('heading', { name: /No Live Player Found/i })).toBeInTheDocument();
    expect(screen.getByText(/Play Against AI Opponent\?/i)).toBeInTheDocument();
    expect(screen.queryByText('Question 1 of 5')).not.toBeInTheDocument();

    // Opting in starts the AI battle immediately
    fireEvent.click(screen.getByRole('button', { name: /^Compete Against AI$/i }));
    expect(screen.getByText('Question 1 of 5')).toBeInTheDocument();
    expect(screen.getByText(/\(AI\)/i)).toBeInTheDocument();
  });
});
