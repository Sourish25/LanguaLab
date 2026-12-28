import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveBattleView } from '../components/LiveBattleView';
import { createInitialState } from '../data/seedBank';
import {
  applyCompletedBattleToProfile,
  computeArenaPoints,
  computeHeadToHeadRecord,
  getRankForXp,
  loadArenaProfile,
  pickFiftyFiftyEliminations,
} from '../domain/battleGamification';
import { mergeLiveBattleRooms, saveLiveBattleRoom } from '../domain/liveBattle';

describe('Gamified Live Battle Arena (non-Speaking)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('never eliminates the correct option with 50/50 and computes Double Stakes + 2X Arena Points accurately', () => {
    for (const correct of [0, 1, 2, 3] as const) {
      for (let q = 0; q < 5; q += 1) {
        const eliminated = pickFiftyFiftyEliminations(correct, 9876, q);
        expect(eliminated).toHaveLength(2);
        expect(eliminated).not.toContain(correct);
        expect(new Set(eliminated).size).toBe(2);
      }
    }

    const pts = computeArenaPoints({
      answers: [0, 1, 2, 3, 0],
      correctIndices: [0, 1, 2, 3, 0],
      questionMs: [4000, 4000, 4000, 4000, 4000],
      arenaFormat: 'double-stakes',
      doubleBoostIndex: 4,
    });
    // Q1..Q4: (100+50)=150 each; Q5: 150 * 2 (final) * 2 (2X boost) = 600
    expect(pts.perQuestion).toEqual([150, 150, 150, 150, 600]);
    expect(pts.totalPoints).toBe(1200);
  });

  it('tracks XP, Rank progression, Win Streaks, Badges, Daily Quests, and Head-to-Head stats locally', () => {
    const first = applyCompletedBattleToProfile({
      playerId: 'STU-00001-1-1',
      skill: 'vocabulary',
      outcome: 'win',
      score: 5,
      totalQuestions: 5,
      playerTotalMs: 18_000,
      fastLockCount: 5,
      arenaFormat: 'double-stakes',
      usedDoubleHit: true,
      totalBattlesAfter: 1,
      now: new Date('2026-12-27T10:00:00.000Z'),
    });

    expect(first.breakdown.rankedUp).toBe(true); // crosses Rookie (0) -> Challenger (200)
    expect(first.breakdown.newRank.name).toBe('Challenger');
    const unlockedIds = first.profile.unlockedBadges;
    expect(unlockedIds).toContain('first-win');
    expect(unlockedIds).toContain('speed-demon');
    expect(unlockedIds).toContain('perfectionist');
    expect(unlockedIds).toContain('double-down');
    expect(getRankForXp(loadArenaProfile('STU-00001-1-1').xp).current.name).toBe('Challenger');

    const second = applyCompletedBattleToProfile({
      playerId: 'STU-00001-1-1',
      skill: 'grammar',
      outcome: 'win',
      score: 4,
      totalQuestions: 5,
      playerTotalMs: 28_000,
      fastLockCount: 3,
      arenaFormat: 'blitz',
      usedDoubleHit: false,
      totalBattlesAfter: 2,
      now: new Date('2026-12-27T11:00:00.000Z'),
    });
    expect(second.profile.currentWinStreak).toBe(2);
    expect(second.breakdown.streakXp).toBe(25);
    expect(second.profile.unlockedBadges).toContain('blitz-runner');

    const h2h = computeHeadToHeadRecord(
      [
        {
          id: 'r1',
          roomCode: 'LL-1',
          mode: 'code',
          skill: 'vocabulary',
          studentName: 'Me',
          opponentId: 'STU-2',
          opponentName: 'Riya',
          opponentIsLivePeer: true,
          playerScore: 4,
          opponentScore: 2,
          totalQuestions: 5,
          playerTotalMs: 20_000,
          opponentTotalMs: 24_000,
          outcome: 'win',
          completedAt: '2026-12-27T10:00:00.000Z',
        },
        {
          id: 'r2',
          roomCode: 'LL-2',
          mode: 'code',
          skill: 'grammar',
          studentName: 'Me',
          opponentId: 'STU-2',
          opponentName: 'Riya',
          opponentIsLivePeer: true,
          playerScore: 3,
          opponentScore: 3,
          totalQuestions: 5,
          playerTotalMs: 21_000,
          opponentTotalMs: 21_000,
          outcome: 'draw',
          completedAt: '2026-12-27T10:05:00.000Z',
        },
      ],
      'STU-2',
      'Riya',
    );
    expect(h2h).toEqual({ wins: 1, losses: 0, ties: 1, total: 2 });
  });

  it('merges room arenaFormat and live feed events monotonically', () => {
    const base = {
      code: 'LL-GAME',
      mode: 'code' as const,
      skill: 'grammar' as const,
      seed: 10,
      status: 'active' as const,
      createdAt: 1000,
      arenaFormat: 'blitz' as const,
      host: {
        id: 'STU-1',
        name: 'Host',
        answeredCount: 1,
        correctCount: 1,
        totalMs: 4000,
        answers: [0] as Array<-1 | 0 | 1 | 2 | 3>,
        finished: false,
        updatedAt: 2000,
      },
      feed: [{ id: 'e1', senderId: 'STU-1', senderName: 'Host', kind: 'reaction' as const, code: 'gl' as const, createdAt: 2100 }],
    };
    const incoming = {
      ...base,
      feed: [{ id: 'e2', senderId: 'STU-2', senderName: 'Guest', kind: 'powerup' as const, code: 'doublePoints' as const, createdAt: 2200 }],
    };
    const merged = mergeLiveBattleRooms(base, incoming);
    expect(merged.arenaFormat).toBe('blitz');
    expect(merged.feed?.map((e) => e.id)).toEqual(['e1', 'e2']);
  });

  it('shows Arena Profile, Match Modes for non-Speaking, keeps Speaking untouched, and runs power-ups + reactions + Double Stakes Q5 + XP rewards', () => {
    vi.useFakeTimers();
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

    // Main Game Menu hub displays the 4-mode rotating wheel without the duplicate Profile & Record card
    expect(screen.getByRole('heading', { name: /Choose Your Game/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /View Profile & Stats/i })).not.toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: /Choose a Live Arena mode/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Play 1v1 Duel/i })).toBeInTheDocument();

    // Rotate wheel via tabs to verify Blitz, Speaking, and Writing Commons are accessible
    fireEvent.click(screen.getByRole('tab', { name: /02 Blitz/i }));
    expect(screen.getByRole('button', { name: /Enter Blitz Rush/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /04 Commons/i }));
    expect(screen.getByRole('button', { name: /Open Writing Commons/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /03 Speaking/i }));
    expect(screen.getByRole('button', { name: /Open Speaking Arcade/i })).toBeInTheDocument();

    // Open Profile via top-right Rookie XP pill -> Arena profile banner + trophy shelf toggle
    fireEvent.click(screen.getByRole('button', { name: /Rookie.*XP/i }));
    expect(screen.getByLabelText(/Arena rank and daily challenge/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /View Trophy Shelf/i }));
    expect(screen.getByText('First Blood')).toBeInTheDocument();

    // Back to Game Menu -> Speaking Arcade sub-page keeps MCQ Match Mode selector hidden
    fireEvent.click(screen.getByRole('button', { name: /Back to Game Menu/i }));
    fireEvent.click(screen.getByRole('button', { name: /Open Speaking Arcade/i }));
    expect(screen.queryByRole('radiogroup', { name: /Battle match mode/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Play Speed Pronunciation/i })).toBeInTheDocument();

    // Back to Game Menu -> 1v1 Skill Duel -> pick Vocabulary -> streamlined Match Setup (no 3 Match Mode cards)
    fireEvent.click(screen.getByRole('button', { name: /Back to Game Menu/i }));
    fireEvent.click(screen.getByRole('tab', { name: /01 Duel/i }));
    fireEvent.click(screen.getByRole('button', { name: /Play 1v1 Duel/i }));
    expect(screen.getByText('Word Blitz')).toBeInTheDocument();
    expect(screen.getByText('Syntax Duel')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: /Vocabulary/i }));
    expect(screen.queryByRole('radiogroup', { name: /Battle match mode/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: /Double Stakes/i }));
    fireEvent.click(screen.getByRole('button', { name: /Create Battle Code/i }));
    fireEvent.click(screen.getByRole('button', { name: /Compete Against AI Instead/i }));

    // 1v1 match shows 5-minute countdown timer
    expect(screen.getByLabelText(/Time remaining/i)).toHaveTextContent('05:00');

    // Use 50/50 power-up on Q1 -> eliminates exactly 2 wrong options
    fireEvent.click(screen.getByRole('button', { name: /50\/50/i }));
    const disabledRadios = screen.getAllByRole('radio').filter((r) => (r as HTMLInputElement).disabled);
    expect(disabledRadios).toHaveLength(2);

    // Send a live reaction
    fireEvent.click(screen.getByRole('button', { name: /^GL!$/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/You: Good luck!/i);

    // Answer Q1..Q4
    for (let i = 0; i < 4; i += 1) {
      const enabledRadios = screen.getAllByRole('radio').filter((r) => !(r as HTMLInputElement).disabled);
      fireEvent.click(enabledRadios[0]);
      fireEvent.click(screen.getByRole('button', { name: /Next Question/i }));
    }

    // Q5 in Double Stakes displays dramatic 2X Final Round banner
    expect(screen.getByText(/Final Round · 2X Arena Points Active/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /2X Boost/i }));
    expect(screen.getByText(/2X Boost Active/i)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('radio')[0]);
    fireEvent.click(screen.getByRole('button', { name: /Finish Battle/i }));

    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    // Results screen renders itemized Arena XP Rewards
    expect(screen.getByLabelText(/Arena rewards and XP breakdown/i)).toBeInTheDocument();
    expect(screen.getByText(/XP Earned/i)).toBeInTheDocument();
    expect(loadArenaProfile('STU-00001-1-1').xp).toBeGreaterThan(0);
  });

  it('syncs live peer reactions and power-up alerts between two players in the same room', () => {
    const seed = createInitialState();
    saveLiveBattleRoom({
      code: 'LL-SYNC',
      mode: 'code',
      skill: 'grammar',
      seed: 1234,
      status: 'waiting',
      arenaFormat: 'blitz',
      createdAt: Date.now(),
      host: {
        id: 'STU-00001-1-1',
        name: 'Host Player',
        answeredCount: 0,
        correctCount: 0,
        totalMs: 0,
        answers: [],
        finished: false,
        updatedAt: Date.now(),
      },
    });

    const guestView = render(
      <LiveBattleView
        session={{
          role: 'student',
          accessId: 'STU-00001-1-2',
          instituteId: '00001',
          teacherCode: '1',
          displayName: 'Guest Player',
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
      target: { value: 'LL-SYNC' },
    });
    fireEvent.click(within(guestView.container).getByRole('button', { name: /^Join Battle$/i }));

    // Host inherited Speed Blitz shot clock
    expect(within(guestView.container).getByText(/Shot Clock/i)).toBeInTheDocument();

    // Guest sends +10s Freeze -> clock boosts cleanly
    fireEvent.click(within(guestView.container).getByRole('button', { name: /\+10s Freeze/i }));
    expect(within(guestView.container).getByText(/Clock Boosted/i)).toBeInTheDocument();
  });

  it('gives 15s reading time in Blitz Reading before starting the shot clock and supports Double Stakes in Blitz', () => {
    vi.useFakeTimers();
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

    fireEvent.click(screen.getByRole('tab', { name: /02 Blitz/i }));
    fireEvent.click(screen.getByRole('button', { name: /Enter Blitz Rush/i }));
    fireEvent.click(screen.getByRole('radio', { name: /Reading/i }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Double Stakes/i }));
    fireEvent.click(screen.getByRole('button', { name: /Create Battle Code/i }));
    fireEvent.click(screen.getByRole('button', { name: /Compete Against AI Instead/i }));

    // Reading preview phase appears first before the 15s shot clock widget
    expect(screen.getByText(/Reading Time · 15s/i)).toBeInTheDocument();
    expect(document.querySelector('.arena-shot-clock')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Start Answering Now/i }));
    expect(document.querySelector('.arena-shot-clock')).not.toBeNull();
    expect(screen.getByText(/^Shot Clock$/i)).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('auto-finishes a 1v1 match when the 5-minute time limit expires', () => {
    vi.useFakeTimers();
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

    fireEvent.click(screen.getByRole('button', { name: /Play 1v1 Duel/i }));
    fireEvent.click(screen.getByRole('radio', { name: /Grammar/i }));
    fireEvent.click(screen.getByRole('button', { name: /Create Battle Code/i }));
    fireEvent.click(screen.getByRole('button', { name: /Compete Against AI Instead/i }));

    expect(screen.getByLabelText(/Time remaining/i)).toHaveTextContent('05:00');
    act(() => {
      vi.advanceTimersByTime(5 * 60 * 1000 + 500);
    });

    expect(screen.getByText(/Full 5-Question Breakdown/i)).toBeInTheDocument();
    vi.useRealTimers();
  });
});
