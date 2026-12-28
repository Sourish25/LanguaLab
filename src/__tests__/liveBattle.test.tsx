import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialState } from '../data/seedBank';
import {
  BATTLE_QUESTION_COUNT,
  BATTLE_SKILLS,
  buildLiveBattlePacket,
  determineBattleOutcome,
  getLiveBattleRoom,
  mergeLiveBattleRooms,
  saveLiveBattleRoom,
} from '../domain/liveBattle';
import { LiveBattleView } from '../components/LiveBattleView';
import { TeacherStudentReportsPanel } from '../components/TeacherStudentReportsPanel';
import { DEMO_STUDENT_ID, DEMO_TEACHER_ID } from '../domain/accessIds';
import { saveSession } from '../domain/storage';
import App from '../App';

describe('Live Battle Practice', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('supports all 7 skills with 5 MCQs each and 1 paragraph for reading', () => {
    expect([...BATTLE_SKILLS]).toEqual([
      'vocabulary',
      'grammar',
      'reading',
      'listening',
      'writing',
      'speaking',
      'life-skills',
    ]);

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

    // Listening, Writing, Speaking, Life Skills: 5 MCQs each, no passage
    for (const extraSkill of ['listening', 'writing', 'speaking', 'life-skills'] as const) {
      const pkt = buildLiveBattlePacket(extraSkill, state.bank, 2026);
      expect(pkt.questions).toHaveLength(BATTLE_QUESTION_COUNT);
      expect(pkt.passage).toBeNull();
      expect(pkt.skill).toBe(extraSkill);
    }
  });

  it('determines winner by score and treats equal scores as a tie regardless of time', () => {
    expect(determineBattleOutcome(4, 3, 50_000, 20_000)).toBe('win');
    expect(determineBattleOutcome(2, 4, 15_000, 45_000)).toBe('loss');
    expect(determineBattleOutcome(4, 4, 25_000, 30_000)).toBe('draw');
    expect(determineBattleOutcome(4, 4, 35_000, 30_000)).toBe('draw');
    expect(determineBattleOutcome(4, 4, 30_000, 30_000)).toBe('draw');
  });

  it('merges concurrent host and guest battle room updates monotonically without losing progress', () => {
    const hostAhead = {
      code: 'LL-SYNC',
      mode: 'code' as const,
      skill: 'vocabulary' as const,
      seed: 101,
      status: 'active' as const,
      createdAt: 1000,
      startedAt: 2000,
      host: {
        id: 'STU-00001-1-1',
        name: 'Host',
        answeredCount: 5,
        correctCount: 4,
        totalMs: 12000,
        answers: [0, 1, 2, 3, 0] as Array<-1 | 0 | 1 | 2 | 3>,
        finished: true,
        updatedAt: 5000,
      },
      guest: {
        id: 'STU-00001-1-2',
        name: 'Guest',
        answeredCount: 1,
        correctCount: 1,
        totalMs: 3000,
        answers: [0] as Array<-1 | 0 | 1 | 2 | 3>,
        finished: false,
        updatedAt: 2500,
      },
    };
    const guestAhead = {
      ...hostAhead,
      host: {
        ...hostAhead.host,
        answeredCount: 1,
        correctCount: 1,
        totalMs: 2000,
        answers: [0] as Array<-1 | 0 | 1 | 2 | 3>,
        finished: false,
        updatedAt: 2200,
      },
      guest: {
        ...hostAhead.guest,
        answeredCount: 5,
        correctCount: 5,
        totalMs: 15000,
        answers: [0, 1, 2, 3, 1] as Array<-1 | 0 | 1 | 2 | 3>,
        finished: true,
        updatedAt: 5100,
      },
    };
    const merged = mergeLiveBattleRooms(hostAhead, guestAhead);
    expect(merged.status).toBe('finished');
    expect(merged.host.answeredCount).toBe(5);
    expect(merged.host.finished).toBe(true);
    expect(merged.guest?.answeredCount).toBe(5);
    expect(merged.guest?.finished).toBe(true);
  });

  it('shows all 7 skills in the Student Live Battle tab and runs a share-code battle', () => {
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
    expect(screen.getByRole('heading', { name: /Choose Your Game/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Play 1v1 Duel/i }));
    const radioGroup = screen.getByRole('radiogroup', { name: /Battle skill selection/i });
    expect(radioGroup.textContent).toContain('Vocabulary');
    expect(radioGroup.textContent).toContain('Grammar');
    expect(radioGroup.textContent).toContain('Reading');
    expect(radioGroup.textContent).toContain('Listening');
    expect(radioGroup.textContent).toContain('Writing');
    expect(radioGroup.textContent).toContain('Life Skills');

    // Select Reading and create a shareable battle code from Match Setup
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

    fireEvent.click(screen.getByRole('button', { name: /Play 1v1 Duel/i }));
    fireEvent.click(screen.getByRole('radio', { name: /Vocabulary/i }));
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

  it('provides a Sanako-style Role Play mode alongside Live Battles with role swap, room codes, and AI partner dialogue', () => {
    vi.useFakeTimers();
    const state = createInitialState();

    render(
      <LiveBattleView
        session={{
          role: 'student',
          accessId: 'STU-00001-1-1',
          instituteId: '00001',
          teacherCode: '1',
          displayName: 'Demo Student',
          signedInAt: new Date().toISOString(),
        }}
        bank={state.bank}
        accessIds={state.accessIds}
        battleHistory={[]}
        onRecordBattle={vi.fn()}
        onBackToHome={vi.fn()}
      />,
    );

    // No separate top-level mode switcher; Speaking skill holds Speed Pronunciation, Role Play, Debates, and GD
    expect(screen.queryByRole('tablist', { name: /Live Battle and Role Play modes/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /03 Speaking/i }));
    fireEvent.click(screen.getByRole('button', { name: /Open Speaking Arcade/i }));
    fireEvent.click(screen.getByRole('button', { name: /Open Role Play/i }));
    expect(screen.getByRole('heading', { name: /Choose a Role-Play Scenario/i })).toBeInTheDocument();
    expect(screen.getByText(/Ordering at a Busy Cafe/i)).toBeInTheDocument();

    // Swap roles (Barista -> Customer)
    fireEvent.click(screen.getByRole('button', { name: /Swap Roles/i }));
    expect(screen.getByRole('button', { name: /Swap Roles \(Customer ↔ Barista\)/i })).toBeInTheDocument();

    // Create a shareable Role Play booth code (RP-XXXX)
    fireEvent.click(screen.getByRole('button', { name: /Create Role-Play Code/i }));
    const rpCode = screen.getByTestId('roleplay-room-code').textContent!.trim();
    expect(rpCode).toMatch(/^RP-[A-Z0-9]{4}$/);

    // Launch AI Partner dialogue from waiting room
    fireEvent.click(screen.getByRole('button', { name: /Practice With AI Partner Instead/i }));
    expect(screen.getByRole('log', { name: /Role-play dialogue transcript/i })).toBeInTheDocument();

    // AI plays Role A (Barista) turns automatically; student responds on Role B (Customer) turns
    for (let i = 0; i < 3; i += 1) {
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      const textarea = screen.getByLabelText(/Your role-play response/i);
      fireEvent.change(textarea, { target: { value: `Customer response turn ${i + 1}.` } });
      fireEvent.click(
        screen.getByRole('button', {
          name: i === 2 ? /Finish Role Play/i : /Send Turn/i,
        }),
      );
    }

    expect(screen.getByRole('heading', { name: /Ordering at a Busy Cafe/i })).toBeInTheDocument();
    expect(screen.getByText(/Role Play Completed/i)).toBeInTheDocument();
    expect(screen.getByText(/Full Dialogue Transcript/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Swap Roles & Practice as Barista/i })).toBeInTheDocument();
  });

  it('provides a Debates mode with For/Against stance flip, DB room codes, AI debate rounds, and discourse marker scorecard', () => {
    vi.useFakeTimers();
    const state = createInitialState();

    render(
      <LiveBattleView
        session={{
          role: 'student',
          accessId: 'STU-00001-1-1',
          instituteId: '00001',
          teacherCode: '1',
          displayName: 'Demo Student',
          signedInAt: new Date().toISOString(),
        }}
        bank={state.bank}
        accessIds={state.accessIds}
        battleHistory={[]}
        onRecordBattle={vi.fn()}
        onBackToHome={vi.fn()}
      />,
    );

    expect(screen.queryByRole('tablist', { name: /Live Battle and Role Play modes/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /03 Speaking/i }));
    fireEvent.click(screen.getByRole('button', { name: /Open Speaking Arcade/i }));
    fireEvent.click(screen.getByRole('button', { name: /Open Debates/i }));
    expect(screen.getByRole('heading', { name: /Select a Debate Motion/i })).toBeInTheDocument();

    // Flip stance (For -> Against) and create a debate room code
    fireEvent.click(screen.getByRole('button', { name: /Flip Stance/i }));
    fireEvent.click(screen.getByRole('button', { name: /Create Debate Code/i }));
    const dbCode = screen.getByTestId('debate-room-code').textContent!.trim();
    expect(dbCode).toMatch(/^DB-[A-Z0-9]{4}$/);

    // Launch AI debate from waiting room
    fireEvent.click(screen.getByRole('button', { name: /Debate AI Opponent Instead/i }));
    expect(screen.getByRole('log', { name: /Debate argument feed/i })).toBeInTheDocument();

    // AI argues For (3 rounds); student argues Against (3 rounds)
    for (let i = 0; i < 3; i += 1) {
      act(() => {
        vi.advanceTimersByTime(1100);
      });
      const textarea = screen.getByLabelText(/Your debate argument/i);
      fireEvent.change(textarea, {
        target: { value: `However, because of round ${i + 1}, guided rules are therefore better.` },
      });
      fireEvent.click(
        screen.getByRole('button', {
          name: i === 2 ? /Finish Debate/i : /Submit Argument/i,
        }),
      );
    }

    expect(screen.getByText(/Debate Completed/i)).toBeInTheDocument();
    expect(screen.getByText(/Full Debate Transcript/i)).toBeInTheDocument();
    expect(screen.getByText(/Discourse Markers/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Flip Stance & Argue Support Ban/i })).toBeInTheDocument();
  });

  it('shows teachers time spent per student broken down by Duel, Role Play, and Debate', () => {
    const state = createInitialState();
    state.liveBattleHistory = [
      {
        id: 'btl-test-1',
        roomCode: 'LL-ABCD',
        mode: 'code',
        skill: 'grammar',
        studentId: DEMO_STUDENT_ID,
        studentName: 'Demo Student',
        opponentName: 'Riya Sharma (AI)',
        opponentIsLivePeer: false,
        playerScore: 4,
        opponentScore: 3,
        totalQuestions: 5,
        playerTotalMs: 45_000,
        opponentTotalMs: 52_000,
        outcome: 'win',
        completedAt: '2026-06-15T10:00:00.000Z',
      },
    ];
    state.liveArenaSessions = [
      {
        id: 'rp-test-1',
        section: 'roleplay',
        roomCode: 'RP-1234',
        title: 'Ordering at a Busy Cafe',
        detailLabel: 'Role: Customer',
        studentId: DEMO_STUDENT_ID,
        studentName: 'Demo Student',
        opponentName: 'Barista (AI)',
        opponentIsLivePeer: false,
        durationMs: 120_000,
        turnsCompleted: 3,
        wordsSpoken: 42,
        completed: true,
        completedAt: '2026-06-15T11:00:00.000Z',
      },
      {
        id: 'db-test-1',
        section: 'debate',
        roomCode: 'DB-5678',
        title: 'Schools should ban smartphones during the entire school day.',
        detailLabel: 'AGAINST (Oppose Ban)',
        studentId: DEMO_STUDENT_ID,
        studentName: 'Demo Student',
        opponentName: 'Proposition (AI)',
        opponentIsLivePeer: false,
        durationMs: 180_000,
        turnsCompleted: 3,
        wordsSpoken: 75,
        discourseMarkersCount: 4,
        completed: true,
        completedAt: '2026-06-15T12:00:00.000Z',
      },
    ];

    render(
      <TeacherStudentReportsPanel
        state={state}
        session={{
          role: 'teacher',
          accessId: DEMO_TEACHER_ID,
          instituteId: '00001',
          teacherCode: '1',
          displayName: 'Demo Teacher',
          signedInAt: new Date().toISOString(),
        }}
        searchQuery=""
        onSendTeacherMessage={vi.fn()}
        onSendTeacherAnnouncement={vi.fn(() => 1)}
        onRemoveTeacherMessage={vi.fn()}
      />,
    );

    // Click Demo Student to inspect detail tabs
    fireEvent.click(screen.getByRole('button', { name: /Demo Student/i }));

    // Open the Live Battle detail section
    fireEvent.click(screen.getByRole('button', { name: /Live Battle/i }));

    const section = screen.getByLabelText(/Live Battle activity for STU-00001-1-1/i);
    expect(section.textContent).toContain('Live Battle Time Breakdown');
    expect(section.textContent).toContain('Duel (5 MCQs)');
    expect(section.textContent).toContain('45s');
    expect(section.textContent).toContain('Role Play');
    expect(section.textContent).toContain('2m 0s');
    expect(section.textContent).toContain('Debate');
    expect(section.textContent).toContain('3m 0s');
    expect(section.textContent).toContain('Ordering at a Busy Cafe');
    expect(section.textContent).toContain('Schools should ban smartphones');
    expect(section.textContent).toContain('4 markers');
  });

  it('shows a Join Room form on the Share This Battle Code waiting screen and cleans up the old room when joining a friend', () => {
    const seed = createInitialState();

    // Another student already created room LL-PEER
    saveLiveBattleRoom({
      code: 'LL-PEER',
      mode: 'code',
      skill: 'vocabulary',
      seed: 4242,
      status: 'waiting',
      createdAt: Date.now(),
      host: {
        id: 'STU-00001-1-2',
        name: 'Student 1-2',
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
          accessId: 'STU-00001-1-1',
          instituteId: '00001',
          teacherCode: '1',
          displayName: 'Demo Student',
          signedInAt: new Date().toISOString(),
        }}
        bank={seed.bank}
        accessIds={seed.accessIds}
        battleHistory={[]}
        onRecordBattle={vi.fn()}
        onBackToHome={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Play 1v1 Duel/i }));
    fireEvent.click(screen.getByRole('radio', { name: /Vocabulary/i }));
    fireEvent.click(screen.getByRole('button', { name: /Create Battle Code/i }));
    const createdCode = screen.getByTestId('battle-room-code').textContent?.trim() ?? '';
    expect(createdCode).toMatch(/^LL-/);
    expect(getLiveBattleRoom(createdCode)).not.toBeNull();

    const joinInput = screen.getByLabelText(/Have a friend's code\? Join their room instead/i);
    fireEvent.change(joinInput, { target: { value: 'LL-PEER' } });
    fireEvent.click(screen.getByRole('button', { name: /^Join Room$/i }));

    // Old waiting room is cleaned up and student enters the friend's active battle
    expect(getLiveBattleRoom(createdCode)).toBeNull();
    expect(getLiveBattleRoom('LL-PEER')?.status).toBe('active');
    expect(screen.getByText(/Question 1 of 5/i)).toBeInTheDocument();
  });

  it('lets players choose the same or a different skill for a rematch after a round finishes', () => {
    const seed = createInitialState();

    render(
      <LiveBattleView
        session={{
          role: 'student',
          accessId: 'STU-00001-1-1',
          instituteId: '00001',
          teacherCode: '1',
          displayName: 'Demo Student',
          signedInAt: new Date().toISOString(),
        }}
        bank={seed.bank}
        accessIds={seed.accessIds}
        battleHistory={[]}
        onRecordBattle={vi.fn()}
        onBackToHome={vi.fn()}
      />,
    );

    // Create a Vocabulary code room and play against AI
    fireEvent.click(screen.getByRole('button', { name: /Play 1v1 Duel/i }));
    fireEvent.click(screen.getByRole('radio', { name: /Vocabulary/i }));
    fireEvent.click(screen.getByRole('button', { name: /Create Battle Code/i }));
    fireEvent.click(screen.getByRole('button', { name: /Compete Against AI Instead/i }));

    // Answer all 5 MCQs
    for (let i = 0; i < 5; i += 1) {
      fireEvent.click(screen.getAllByRole('radio')[0]);
      fireEvent.click(
        screen.getByRole('button', { name: i === 4 ? /Finish Battle/i : /Next Question/i }),
      );
    }

    // Reveal results and verify Rematch Skill selector defaults to Vocabulary
    fireEvent.click(screen.getByRole('button', { name: /Show My Results Now/i }));
    const rematchGroup = screen.getByRole('group', { name: /Choose skill for rematch/i });
    expect(within(rematchGroup).getByRole('button', { name: /^Vocabulary$/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Switch rematch skill to Grammar and start rematch
    fireEvent.click(within(rematchGroup).getByRole('button', { name: /^Grammar$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Rematch \(Grammar\)/i }));

    expect(screen.getByText(/Question 1 of 5/i)).toBeInTheDocument();
    expect(screen.getByText(/^Grammar$/i)).toBeInTheDocument();
  });

  it('syncs two-player rematch requests: waits for opponent, prompts the other player, and starts immediately when both accept', () => {
    const seed = createInitialState();

    // Render Host (Student 1-1)
    const hostView = render(
      <LiveBattleView
        session={{
          role: 'student',
          accessId: 'STU-00001-1-1',
          instituteId: '00001',
          teacherCode: '1',
          displayName: 'Demo Student',
          signedInAt: new Date().toISOString(),
        }}
        bank={seed.bank}
        accessIds={seed.accessIds}
        battleHistory={[]}
        onRecordBattle={vi.fn()}
        onBackToHome={vi.fn()}
      />,
    );

    fireEvent.click(within(hostView.container).getByRole('button', { name: /Play 1v1 Duel/i }));
    fireEvent.click(within(hostView.container).getByRole('radio', { name: /Vocabulary/i }));
    fireEvent.click(within(hostView.container).getByRole('button', { name: /Create Battle Code/i }));
    const code = within(hostView.container).getByTestId('battle-room-code').textContent?.trim() ?? '';

    // Render Guest (Student 1-2) and join Host's room
    const guestView = render(
      <LiveBattleView
        session={{
          role: 'student',
          accessId: 'STU-00001-1-2',
          instituteId: '00001',
          teacherCode: '1',
          displayName: 'Student 1-2',
          signedInAt: new Date().toISOString(),
        }}
        bank={seed.bank}
        accessIds={seed.accessIds}
        battleHistory={[]}
        onRecordBattle={vi.fn()}
        onBackToHome={vi.fn()}
      />,
    );

    fireEvent.change(within(guestView.container).getByLabelText(/Enter battle room code/i), {
      target: { value: code },
    });
    fireEvent.click(within(guestView.container).getByRole('button', { name: /^Join Battle$/i }));
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'langualab:live-battle:rooms:v1',
          newValue: window.localStorage.getItem('langualab:live-battle:rooms:v1'),
        }),
      );
    });

    // Both finish all 5 MCQs
    for (let i = 0; i < 5; i += 1) {
      fireEvent.click(within(hostView.container).getAllByRole('radio')[0]);
      fireEvent.click(
        within(hostView.container).getByRole('button', {
          name: i === 4 ? /Finish Battle/i : /Next Question/i,
        }),
      );
      fireEvent.click(within(guestView.container).getAllByRole('radio')[0]);
      fireEvent.click(
        within(guestView.container).getByRole('button', {
          name: i === 4 ? /Finish Battle/i : /Next Question/i,
        }),
      );
    }
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'langualab:live-battle:rooms:v1',
          newValue: window.localStorage.getItem('langualab:live-battle:rooms:v1'),
        }),
      );
    });

    // Host chooses Grammar and presses Rematch -> sees Waiting for Student 1-2
    const hostRematchGroup = within(hostView.container).getByRole('group', {
      name: /Choose skill for rematch/i,
    });
    fireEvent.click(within(hostRematchGroup).getByRole('button', { name: /^Grammar$/i }));
    fireEvent.click(within(hostView.container).getByRole('button', { name: /Rematch \(Grammar\)/i }));
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'langualab:live-battle:rooms:v1',
          newValue: window.localStorage.getItem('langualab:live-battle:rooms:v1'),
        }),
      );
    });

    expect(
      within(hostView.container).getByText(/Waiting for Student 1-2 to accept rematch \(Grammar\)/i),
    ).toBeInTheDocument();

    // Guest is prompted to accept or decline the Grammar rematch
    expect(
      within(guestView.container).getByText(/Demo Student wants a rematch in Grammar!/i),
    ).toBeInTheDocument();

    // Guest accepts -> BOTH players immediately start the new Grammar battle!
    fireEvent.click(
      within(guestView.container).getByRole('button', { name: /Accept Rematch \(Grammar\)/i }),
    );
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'langualab:live-battle:rooms:v1',
          newValue: window.localStorage.getItem('langualab:live-battle:rooms:v1'),
        }),
      );
    });

    expect(within(hostView.container).getByText(/Question 1 of 5/i)).toBeInTheDocument();
    expect(within(hostView.container).getByText(/^Grammar$/i)).toBeInTheDocument();
    expect(within(guestView.container).getByText(/Question 1 of 5/i)).toBeInTheDocument();
    expect(within(guestView.container).getByText(/^Grammar$/i)).toBeInTheDocument();
  });

  it('shows Tie for equal-score battle history, hides mode switcher after creating Role Play/Debate code, and offers Go Random in both', () => {
    const seed = createInitialState();

    render(
      <LiveBattleView
        session={{
          role: 'student',
          accessId: 'STU-00001-1-1',
          instituteId: '00001',
          teacherCode: '1',
          displayName: 'Rohit',
          signedInAt: new Date().toISOString(),
        }}
        bank={seed.bank}
        accessIds={seed.accessIds}
        battleHistory={[
          {
            id: 'hist-tie-1',
            roomCode: 'LL-P920',
            mode: 'code',
            skill: 'vocabulary',
            studentId: 'STU-00001-1-1',
            studentName: 'Rohit',
            opponentId: 'STU-00001-1-2',
            opponentName: 'Student 1-2',
            opponentIsLivePeer: true,
            playerScore: 4,
            opponentScore: 4,
            totalQuestions: 5,
            playerTotalMs: 138000,
            opponentTotalMs: 120000,
            // Even legacy rows recorded as 'loss' must display as Tie when scores are equal
            outcome: 'loss',
            completedAt: new Date().toISOString(),
          },
        ]}
        onRecordBattle={vi.fn()}
        onBackToHome={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Rookie.*XP/i }));
    expect(screen.getByText('Tie')).toBeInTheDocument();
    expect(screen.getByText('1T')).toBeInTheDocument();
    expect(screen.queryByText('Defeat')).not.toBeInTheDocument();

    // Return to Game Menu -> Speaking Arcade -> Role Play -> Go Random exists -> Create Code hides Back to Speaking Modes
    fireEvent.click(screen.getByRole('button', { name: /Back to Game Menu/i }));
    fireEvent.click(screen.getByRole('tab', { name: /03 Speaking/i }));
    fireEvent.click(screen.getByRole('button', { name: /Open Speaking Arcade/i }));
    fireEvent.click(screen.getByRole('button', { name: /Open Role Play/i }));
    expect(screen.getByRole('button', { name: /^Go Random$/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Create Role-Play Code/i }));
    expect(screen.getByTestId('roleplay-room-code')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Back to Speaking Modes/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Cancel Booth/i }));
    expect(screen.getByRole('button', { name: /Back to Speaking Modes/i })).toBeInTheDocument();

    // Back to Speaking modes -> Debates -> Go Random exists -> Create Code hides Back to Speaking Modes
    fireEvent.click(screen.getByRole('button', { name: /Back to Speaking Modes/i }));
    fireEvent.click(screen.getByRole('button', { name: /Open Debates/i }));
    expect(screen.getByRole('button', { name: /^Go Random$/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Create Debate Code/i }));
    expect(screen.getByTestId('debate-room-code')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Back to Speaking Modes/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Cancel Room/i }));
    expect(screen.getByRole('button', { name: /Back to Speaking Modes/i })).toBeInTheDocument();
  });
});
