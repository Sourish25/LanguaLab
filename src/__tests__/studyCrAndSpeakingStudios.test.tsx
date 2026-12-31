import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GroupDiscussionStudio } from '../components/GroupDiscussionStudio';
import { HeaderNav } from '../components/HeaderNav';
import { LiveBattleView } from '../components/LiveBattleView';
import { SpeakingView } from '../components/SpeakingView';
import {
  SpeedPronunciationGame,
  doesSpokenMatchTarget,
  getTileFallDurationMs,
} from '../components/SpeedPronunciationGame';
import { StudyHubView } from '../components/StudyHubView';
import { evaluateSpeakingReadAloud } from '../domain/writingSpeaking';
import { createInitialState } from '../data/seedBank';
import {
  MAX_CRS_PER_TEACHER,
  isStudentCr,
  loadTeacherCrIds,
  toggleTeacherCr,
} from '../domain/crRegistry';
import { DEMO_STUDENT_ID, DEMO_TEACHER_ID } from '../domain/accessIds';

const studentSession = {
  role: 'student' as const,
  accessId: DEMO_STUDENT_ID,
  instituteId: '00001',
  teacherCode: '1',
  displayName: 'Demo Student',
  signedInAt: new Date().toISOString(),
};

describe('Study hub, CR assignment limit, and Speaking studios', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('places the Study button immediately to the left of Live Battle for students', () => {
    render(
      <HeaderNav
        session={studentSession}
        studentTab="home"
        unresolvedMistakeCount={0}
        reminderCount={0}
        teacherBankCount={0}
        isTesting={false}
        searchQuery=""
        onSearchChange={vi.fn()}
        onSelectStudentTab={vi.fn()}
        onSelectTeacherTab={vi.fn()}
        onOpenReminders={vi.fn()}
        onExitTest={vi.fn()}
        onSignOut={vi.fn()}
      />,
    );

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    const buttons = within(nav).getAllByRole('button').map((b) => b.textContent?.trim() ?? '');
    const studyIdx = buttons.findIndex((label) => label === 'Study');
    const battleIdx = buttons.findIndex((label) => label === 'Live Battle');
    expect(studyIdx).toBeGreaterThanOrEqual(0);
    expect(battleIdx).toBe(studyIdx + 1);
  });

  it('renders all 7 skills inside StudyHubView with upcoming resources placeholders', () => {
    render(<StudyHubView onBackToHome={vi.fn()} />);

    expect(screen.getByRole('heading', { name: /Study Library/i })).toBeInTheDocument();
    for (const label of [
      'Grammar',
      'Vocabulary',
      'Listening',
      'Reading',
      'Writing',
      'Speaking',
      'Life Skills',
    ]) {
      expect(screen.getByRole('heading', { name: label })).toBeInTheDocument();
    }

    expect(screen.getByRole('heading', { name: /English Communication Skills/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^Life Skills$/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^Thinking$/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^Feeling$/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^Collaborating$/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Open Thinking Resources/i }));
    expect(screen.getByRole('heading', { name: /Life Skills Study Resources/i })).toBeInTheDocument();
    expect(screen.getByText(/Curated Links/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Problem Solving and Decision Making/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Open Problem Solving and Decision Making/i }));
    expect(screen.getByRole('heading', { name: /^Problem Solving and Decision Making$/i })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /Problem Solving and Decision Making Reference Links/i }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Back to Life Skills Sections/i }));
    expect(screen.getByRole('heading', { name: /Life Skills Study Resources/i })).toBeInTheDocument();
  });

  it('enforces a maximum of 2 CRs per teacher and allows assigning a new one after removal', () => {
    expect(MAX_CRS_PER_TEACHER).toBe(2);

    const r1 = toggleTeacherCr(DEMO_TEACHER_ID, 'STU-00001-1-1');
    const r2 = toggleTeacherCr(DEMO_TEACHER_ID, 'STU-00001-1-2');
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect(loadTeacherCrIds(DEMO_TEACHER_ID)).toHaveLength(2);
    expect(isStudentCr(DEMO_TEACHER_ID, 'STU-00001-1-1')).toBe(true);
    expect(isStudentCr(DEMO_TEACHER_ID, 'STU-00001-1-2')).toBe(true);

    // 3rd CR must be rejected
    const r3 = toggleTeacherCr(DEMO_TEACHER_ID, 'STU-00001-1-3');
    expect(r3.ok).toBe(false);
    if (!r3.ok) {
      expect(r3.error).toContain('2');
    }
    expect(loadTeacherCrIds(DEMO_TEACHER_ID)).toHaveLength(2);

    // Removing one allows assigning the 3rd student
    const remove = toggleTeacherCr(DEMO_TEACHER_ID, 'STU-00001-1-1');
    expect(remove.ok).toBe(true);
    expect(isStudentCr(DEMO_TEACHER_ID, 'STU-00001-1-1')).toBe(false);

    const retry = toggleTeacherCr(DEMO_TEACHER_ID, 'STU-00001-1-3');
    expect(retry.ok).toBe(true);
    expect(isStudentCr(DEMO_TEACHER_ID, 'STU-00001-1-3')).toBe(true);
  });

  it('requires 2v2 or 3v3 format in GroupDiscussionStudio and records completed sessions', () => {
    const onRecord = vi.fn();
    render(<GroupDiscussionStudio session={studentSession} onRecordSession={onRecord} />);

    expect(screen.getByText(/2v2 Group \(4 Total\)/i)).toBeInTheDocument();
    expect(screen.getByText(/3v3 Group \(6 Total\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /3v3 Group \(6 Total\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Create 3v3 Group Room/i }));
    expect(screen.getByText(/1\/6 seats filled/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Fill Empty Seats With AI & Start \(3v3\)/i }));
    for (let round = 1; round <= 3; round += 1) {
      fireEvent.change(screen.getByLabelText(new RegExp(`Your Round ${round} Contribution`, 'i')), {
        target: { value: `However, for example, round ${round} supports clear evaluation rules.` },
      });
      fireEvent.click(
        screen.getByRole('button', {
          name: round < 3 ? /Submit Turn & Continue/i : /Submit Closing Point/i,
        }),
      );
    }

    expect(screen.getByText(/Group Discussion Complete \(3v3\)/i)).toBeInTheDocument();
    expect(onRecord).toHaveBeenCalledTimes(1);
    expect(onRecord.mock.calls[0][0].title).toContain('GD (3v3)');
  });

  it('keeps only the 5 canonical speaking sections in SpeakingView without a Role Play card', () => {
    const state = createInitialState();
    render(
      <SpeakingView
        paragraphs={state.speakingParagraphs}
        attempts={state.speakingAttempts}
        classroomName="CLSL Demo"
        session={studentSession}
        onBackToHome={vi.fn()}
        onSubmitSpeaking={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /Open Dialogues/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open Monologue/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open Group Discussions/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open Debates/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open Speaking Practice/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Open Role Play/i })).not.toBeInTheDocument();

    // Learn Phonetics must NOT show on the top-level overview
    expect(screen.queryByRole('button', { name: /Learn Phonetics/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Practice Phonetics/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Improve Pronunciation/i })).not.toBeInTheDocument();

    // Must NOT show inside other speaking sections (e.g. Dialogues)
    fireEvent.click(screen.getByRole('button', { name: /Open Dialogues/i }));
    expect(screen.queryByRole('button', { name: /Learn Phonetics/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Back to Speaking Sections/i }));

    // Must show clubbed Learn Phonetics button inside Speaking Practice only
    fireEvent.click(screen.getByRole('button', { name: /Open Speaking Practice/i }));
    expect(screen.getByRole('button', { name: /^Learn Phonetics$/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Practice Phonetics/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Improve Pronunciation/i })).not.toBeInTheDocument();
  });

  it('places Speed Pronunciation, Role Play, Debates, and Group Discussions under Speaking inside LiveBattleView', () => {
    const state = createInitialState();
    render(
      <LiveBattleView
        session={studentSession}
        bank={state.bank}
        accessIds={state.accessIds}
        battleHistory={[]}
        onRecordBattle={vi.fn()}
        onRecordArenaSession={vi.fn()}
        onBackToHome={vi.fn()}
      />,
    );

    expect(screen.queryByRole('tablist', { name: /Live Battle and Role Play modes/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Open Speaking Arcade/i }));
    expect(screen.getByRole('button', { name: /Play Speed Pronunciation/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open Role Play/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open Debates/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open Group Discussions/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Open Group Discussions/i }));
    expect(screen.getByRole('heading', { name: /Start a Group Discussion/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Back to Speaking/i }));

    fireEvent.click(screen.getByRole('button', { name: /Open Role Play/i }));
    expect(screen.getByRole('button', { name: /Back to Speaking Modes/i })).toBeInTheDocument();
  });

  it('runs the Speed Pronunciation word blitz game, awards score, saves high score, and records session', () => {
    const onRecord = vi.fn();
    render(<SpeedPronunciationGame session={studentSession} onRecordSession={onRecord} />);

    fireEvent.click(screen.getByRole('button', { name: /Start Pronunciation Game/i }));
    const firstWord = screen.getByTestId('blitz-target-word').textContent?.trim() ?? '';
    expect(firstWord.length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText(/Type the word if microphone is unavailable/i), {
      target: { value: firstWord },
    });
    fireEvent.click(screen.getByRole('button', { name: /Check Word/i }));

    expect(screen.getByText(/Score: [1-9]\d*/i)).toBeInTheDocument();
    expect(screen.getByText(/Streak: 1/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Finish Early/i }));
    expect(screen.getByText(/New Personal Best!/i)).toBeInTheDocument();
    expect(onRecord).toHaveBeenCalledTimes(1);
    expect(onRecord.mock.calls[0][0].title).toContain('Speed Pronunciation');
  });

  it('uses faster falling tile speeds that accelerate with streak and accepts both UK and US variants', () => {
    // Faster falling tile speeds across all difficulties
    expect(getTileFallDurationMs('easy', 0)).toBe(3800);
    expect(getTileFallDurationMs('medium', 0)).toBe(3000);
    expect(getTileFallDurationMs('hard', 0)).toBe(2400);
    expect(getTileFallDurationMs('easy', 6)).toBeLessThan(getTileFallDurationMs('easy', 0));
    expect(getTileFallDurationMs('hard', 30)).toBe(1500);

    // British & American spelling/variant acceptance in Speed Pronunciation & Speaking engine
    expect(doesSpokenMatchTarget('color', 'colour')).toBe(true);
    expect(doesSpokenMatchTarget('colour', 'color')).toBe(true);
    expect(doesSpokenMatchTarget('dialog', 'dialogue')).toBe(true);
    expect(doesSpokenMatchTarget('organize', 'organise')).toBe(true);
    expect(doesSpokenMatchTarget('canceled', 'cancelled')).toBe(true);
    expect(doesSpokenMatchTarget('theater', 'theatre')).toBe(true);
    expect(doesSpokenMatchTarget('aluminum', 'aluminium')).toBe(true);
    expect(doesSpokenMatchTarget('inquiry', 'enquiry')).toBe(true);
    expect(doesSpokenMatchTarget('learned', 'learnt')).toBe(true);

    const speakingEval = evaluateSpeakingReadAloud(
      'Her favourite neighbour organised the theatre programme and checked the colour.',
      'Her favorite neighbor organized the theater program and checked the color.',
      4500,
    );
    expect(speakingEval.accuracyPercent).toBe(100);

    // Voice accent switcher is rendered on the setup screen with UK & US accepted indicator
    render(<SpeedPronunciationGame session={studentSession} />);
    expect(screen.getByRole('radio', { name: /US Voice/i })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /UK Voice/i })).toBeInTheDocument();
    expect(screen.getByText(/UK & US accepted/i)).toBeInTheDocument();
  });
});
