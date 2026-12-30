import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { HomeDashboard } from '../components/HomeDashboard';
import { LifeSkillsView } from '../components/LifeSkillsView';
import { TeacherStudentReportsPanel } from '../components/TeacherStudentReportsPanel';
import { DEMO_STUDENT_ID, DEMO_TEACHER_ID } from '../domain/accessIds';
import { recordLiveArenaSession, recordLiveBattle } from '../domain/actions';
import {
  computeLiveBattleTimeTotals,
  isTimeOnlyArenaRecord,
  mergeBrowserLiveDataIntoState,
  sanitizeStateForCloud,
  saveLocalLiveArenaSessions,
  saveLocalLiveBattleHistory,
} from '../domain/liveBattleStorage';
import { createInitialState } from '../data/seedBank';
import {
  getLifeSkillSectionsByCategory,
  LIFE_SKILL_CATEGORIES,
  LIFE_SKILL_SECTIONS,
} from '../data/lifeSkills';

describe('Life Skills, CLSL branding, and browser-only Live Battle privacy', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('defines all 9 Life Skills sections with exact requested labels', () => {
    expect(LIFE_SKILL_SECTIONS.map((s) => s.label)).toEqual([
      'Critical Thinking and Metacognition',
      'Problem Solving and Decision Making',
      'Innovation and Creativity',
      'Leadership and Cultural Intelligence',
      'Human-AI Interaction',
      'Emotional Intelligence',
      'Compassion',
      'Resilience',
      'Ethicality',
    ]);
  });

  it('groups all 9 Life Skills into Thinking, Feeling, and Collaborating (3 each) with no overlap', () => {
    expect(LIFE_SKILL_CATEGORIES.map((c) => c.label)).toEqual([
      'Thinking',
      'Feeling',
      'Collaborating',
    ]);
    expect(getLifeSkillSectionsByCategory('thinking').map((s) => s.label)).toEqual([
      'Critical Thinking and Metacognition',
      'Problem Solving and Decision Making',
      'Innovation and Creativity',
    ]);
    expect(getLifeSkillSectionsByCategory('feeling').map((s) => s.label)).toEqual([
      'Emotional Intelligence',
      'Compassion',
      'Resilience',
    ]);
    expect(getLifeSkillSectionsByCategory('collaboration').map((s) => s.label)).toEqual([
      'Leadership and Cultural Intelligence',
      'Ethicality',
      'Human-AI Interaction',
    ]);
  });

  it('shows English Communication Skills (6) next to Life Skills with Thinking, Feeling, and Collaborating cards', async () => {
    const user = userEvent.setup();
    let opened = false;
    let pickedCategory: string | null = null;
    render(
      <HomeDashboard
        state={createInitialState()}
        studentId={DEMO_STUDENT_ID}
        searchQuery=""
        onOpenSkill={() => undefined}
        onOpenLifeSkills={() => {
          opened = true;
        }}
        onOpenLifeSkillsCategory={(cat) => {
          pickedCategory = cat;
        }}
      />,
    );

    expect(screen.getByText(/across 7 skills/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'English Communication Skills' })).toBeInTheDocument();
    expect(screen.getByText('6 Skills')).toBeInTheDocument();
    const skillHeadings = screen
      .getByRole('region', { name: /English Communication Skills/i })
      .querySelectorAll('article h3');
    expect(Array.from(skillHeadings).map((el) => el.textContent?.trim())).toEqual([
      'Vocabulary',
      'Grammar',
      'Listening',
      'Speaking',
      'Reading',
      'Writing',
    ]);
    expect(screen.getByRole('heading', { name: 'Life Skills' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Thinking' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Feeling' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Collaborating' })).toBeInTheDocument();

    expect(screen.queryByText(/3 Categories · 9 Sections/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Open Life Skills/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Open Thinking/i }));
    expect(pickedCategory).toBe('thinking');
    expect(opened).toBe(false);
  });

  it('filters LifeSkillsView by initialCategory and category filter buttons', async () => {
    const user = userEvent.setup();
    render(
      <LifeSkillsView
        studentId={DEMO_STUDENT_ID}
        initialCategory="thinking"
        searchQuery=""
        onBackToHome={() => undefined}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Critical Thinking and Metacognition' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Problem Solving and Decision Making' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Innovation and Creativity' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Emotional Intelligence' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Feeling \(3\)/i }));
    expect(screen.getByRole('heading', { name: 'Emotional Intelligence' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Compassion' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Resilience' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Problem Solving and Decision Making' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Collaborating \(3\)/i }));
    expect(screen.getByRole('heading', { name: 'Leadership and Cultural Intelligence' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Human-AI Interaction' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ethicality' })).toBeInTheDocument();
  });

  it('completes a Life Skills scenario quiz and shows review only after finishing', async () => {
    const user = userEvent.setup();
    render(
      <LifeSkillsView
        studentId={DEMO_STUDENT_ID}
        searchQuery=""
        onBackToHome={() => undefined}
      />,
    );

    for (const label of [
      'Critical Thinking and Metacognition',
      'Problem Solving and Decision Making',
      'Innovation and Creativity',
      'Emotional Intelligence',
      'Compassion',
      'Resilience',
      'Leadership and Cultural Intelligence',
      'Human-AI Interaction',
      'Ethicality',
    ]) {
      expect(screen.getByRole('heading', { name: label })).toBeInTheDocument();
    }

    const startBtns = screen.getAllByRole('button', { name: /Start Section/i });
    await user.click(startBtns[0]);
    expect(screen.getByText(/Results reveal after completing all scenarios/i)).toBeInTheDocument();

    const section = LIFE_SKILL_SECTIONS[0];
    for (let i = 0; i < section.questions.length; i += 1) {
      const q = section.questions[i];
      await user.click(screen.getByRole('radio', { name: new RegExp(q.options[q.correctIndex].slice(0, 20), 'i') }));
      const nextBtn =
        i < section.questions.length - 1
          ? screen.getByRole('button', { name: /Next Scenario/i })
          : screen.getByRole('button', { name: /Finish & Review/i });
      await user.click(nextBtn);
    }

    expect(screen.getByText(/Session Complete/i)).toBeInTheDocument();
    expect(screen.getByText(/Critical Thinking and Metacognition: 4\/4 \(100%\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Key Takeaways/i)).toBeInTheDocument();
  });

  it('strips all Live Battle details from cloud payloads and syncs only time spent per section', () => {
    let state = createInitialState();
    state = recordLiveBattle(state, {
      id: 'duel-secret-1',
      roomCode: 'LL-SECR',
      mode: 'code',
      skill: 'vocabulary',
      studentId: DEMO_STUDENT_ID,
      studentName: 'Demo Student',
      opponentName: 'Private Rival',
      opponentIsLivePeer: true,
      playerScore: 4,
      opponentScore: 2,
      totalQuestions: 5,
      playerTotalMs: 65_000,
      opponentTotalMs: 70_000,
      outcome: 'win',
      completedAt: '2026-12-20T10:00:00.000Z',
    });
    state = recordLiveArenaSession(state, {
      id: 'rp-secret-1',
      section: 'roleplay',
      roomCode: 'RP-SECR',
      title: 'Private Cafe Scenario',
      detailLabel: 'Role: Customer',
      studentId: DEMO_STUDENT_ID,
      studentName: 'Demo Student',
      opponentName: 'Secret Peer',
      opponentIsLivePeer: true,
      durationMs: 120_000,
      turnsCompleted: 4,
      wordsSpoken: 88,
      completed: true,
      completedAt: '2026-12-20T10:10:00.000Z',
    });

    const cloud = sanitizeStateForCloud(state);
    expect(cloud.liveBattleHistory).toEqual([]);
    expect(cloud.liveArenaSessions).toHaveLength(2);
    for (const rec of cloud.liveArenaSessions ?? []) {
      expect(isTimeOnlyArenaRecord(rec)).toBe(true);
      expect(rec.title).toBe('');
      expect(rec.detailLabel).toBe('');
      expect(rec.opponentName).toBe('');
      expect(rec.roomCode).toBeUndefined();
      expect(rec.wordsSpoken).toBeUndefined();
      expect(rec.studentName).toBe('');
    }

    const totals = computeLiveBattleTimeTotals(
      DEMO_STUDENT_ID,
      cloud.liveBattleHistory,
      cloud.liveArenaSessions,
    );
    expect(totals).toEqual({
      duelMs: 65_000,
      roleplayMs: 120_000,
      debateMs: 0,
      totalMs: 185_000,
    });

    // Browser storage restores full records on the student's own device without relying on cloud
    saveLocalLiveBattleHistory(state.liveBattleHistory ?? []);
    saveLocalLiveArenaSessions(state.liveArenaSessions ?? []);
    const mergedBack = mergeBrowserLiveDataIntoState(cloud);
    expect(mergedBack.liveBattleHistory?.some((b) => b.id === 'duel-secret-1')).toBe(true);
    expect(mergedBack.liveArenaSessions?.some((s) => s.id === 'rp-secret-1')).toBe(true);

    // No double counting when both local full history and time-only record are present
    const mergedTotals = computeLiveBattleTimeTotals(
      DEMO_STUDENT_ID,
      mergedBack.liveBattleHistory,
      mergedBack.liveArenaSessions,
    );
    expect(mergedTotals).toEqual(totals);
  });

  it('shows teacher the time-only breakdown when cloud has only time records', async () => {
    const user = userEvent.setup();
    let state = createInitialState();
    state = recordLiveBattle(state, {
      id: 'duel-1',
      roomCode: 'LL-9999',
      mode: 'random',
      skill: 'grammar',
      studentId: DEMO_STUDENT_ID,
      studentName: 'Demo Student',
      opponentName: 'Hidden Opponent',
      opponentIsLivePeer: false,
      playerScore: 3,
      opponentScore: 2,
      totalQuestions: 5,
      playerTotalMs: 90_000,
      opponentTotalMs: 95_000,
      outcome: 'win',
      completedAt: '2026-12-20T10:00:00.000Z',
    });
    const cloudOnly = sanitizeStateForCloud(state);

    render(
      <TeacherStudentReportsPanel
        state={cloudOnly}
        session={{
          role: 'teacher',
          accessId: DEMO_TEACHER_ID,
          displayName: 'Demo Teacher',
          signedInAt: '2026-12-20T09:00:00.000Z',
        }}
        searchQuery=""
        onSendTeacherMessage={() => undefined}
        onSendTeacherAnnouncement={() => 0}
        onRemoveTeacherMessage={() => undefined}
      />,
    );

    await user.click(screen.getByRole('button', { name: new RegExp(`${DEMO_STUDENT_ID}(?!\\d)`, 'i') }));
    await user.click(screen.getByRole('button', { name: /Live Battle/i }));
    expect(screen.getByText(/Only total time spent is synced/i)).toBeInTheDocument();
    expect(screen.getAllByText(/1m 30s/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/Hidden Opponent/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/LL-9999/i)).not.toBeInTheDocument();
  });

  it('shows all 9 skills in Student Home style inside Teacher student detail view and drills into sub-sections', async () => {
    const user = userEvent.setup();
    const state = createInitialState();

    render(
      <TeacherStudentReportsPanel
        state={state}
        session={{
          role: 'teacher',
          accessId: DEMO_TEACHER_ID,
          displayName: 'Demo Teacher',
          signedInAt: '2026-12-20T09:00:00.000Z',
        }}
        searchQuery=""
        onSendTeacherMessage={() => undefined}
        onSendTeacherAnnouncement={() => 0}
        onRemoveTeacherMessage={() => undefined}
      />,
    );

    await user.click(screen.getByRole('button', { name: new RegExp(`${DEMO_STUDENT_ID}(?!\\d)`, 'i') }));

    // Student Home-style split: 6 English Communication Skills + 3 Life Skills categories
    expect(screen.getByRole('heading', { name: 'English Communication Skills' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Life Skills' })).toBeInTheDocument();
    for (const label of [
      'Vocabulary',
      'Grammar',
      'Listening',
      'Speaking',
      'Reading',
      'Writing',
      'Thinking',
      'Feeling',
      'Collaborating',
    ]) {
      expect(screen.getByRole('button', { name: new RegExp(`^Open ${label}$`, 'i') })).toBeInTheDocument();
    }

    // Drill into Thinking category -> see 3 sub-sections -> inspect Critical Thinking
    await user.click(screen.getByRole('button', { name: /^Open Thinking$/i }));
    expect(screen.getByRole('heading', { name: /Thinking Progress & Sub-Sections/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Critical Thinking and Metacognition' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Problem Solving and Decision Making' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Innovation and Creativity' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Inspect Critical Thinking and Metacognition/i }));
    expect(screen.getByRole('heading', { name: /Critical Thinking and Metacognition Overview/i })).toBeInTheDocument();

    // Return to All 9 Skills and drill into Grammar sub-sections
    await user.click(screen.getByRole('button', { name: /^All 9 Skills$/i }));
    await user.click(screen.getByRole('button', { name: /^Open Grammar$/i }));
    expect(screen.getByRole('heading', { name: /Grammar Progress & Performance/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Topic Breakdown/i })).toBeInTheDocument();
  });

  it('paginates Assigned Students roster cleanly (20 per page) with filter pills and sorting', async () => {
    const user = userEvent.setup();
    const state = createInitialState();

    render(
      <TeacherStudentReportsPanel
        state={state}
        session={{
          role: 'teacher',
          accessId: DEMO_TEACHER_ID,
          displayName: 'Demo Teacher',
          signedInAt: '2026-12-20T09:00:00.000Z',
        }}
        searchQuery=""
        onSendTeacherMessage={() => undefined}
        onSendTeacherAnnouncement={() => 0}
        onRemoveTeacherMessage={() => undefined}
      />,
    );

    expect(screen.getByText(/Showing 1 to 20 of 100/i)).toBeInTheDocument();
    expect(screen.getByText(/Page 1 of 5/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /All \(100\)/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Sort:/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    expect(screen.getByText(/Showing 21 to 40 of 100/i)).toBeInTheDocument();
    expect(screen.getByText(/Page 2 of 5/i)).toBeInTheDocument();
  });
});
