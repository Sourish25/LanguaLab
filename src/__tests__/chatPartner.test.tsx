import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatPartnerStudio } from '../components/ChatPartnerStudio';
import { SpeakingView } from '../components/SpeakingView';
import { CHAT_SCENARIOS } from '../data/chatPartnerScenarios';
import {
  analyzeChatTurn,
  computeSessionSummary,
  createEmptyChatProfile,
  generatePartnerReply,
  getAdaptiveLevelSuggestion,
  getPersonalizedFocusTip,
  loadChatPartnerProfile,
  recordChatTurnToProfile,
  type ChatMessage,
} from '../domain/chatPartner';
import { SKILL_SECTIONS } from '../domain/skillSections';

describe('Chat Partner domain engine', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('detects spoken grammar mistakes, fillers, WPM, tricky words, and vocab upgrades', async () => {
    const fb = await analyzeChatTurn(
      'Yesterday I go to the conference and um I am agree about those very good informations regarding communication',
      'Independent',
      {
        viaVoice: true,
        durationMs: 7500,
        recognitionConfidence: 0.88,
      },
    );

    expect(fb.corrections.some((c) => /went/i.test(c.suggestion))).toBe(true);
    expect(fb.corrections.some((c) => /i agree/i.test(c.suggestion))).toBe(true);
    expect(fb.corrections.some((c) => /information/i.test(c.suggestion))).toBe(true);
    expect(fb.grammarScore).toBeLessThan(80);
    expect(fb.pronunciation.fillerCount).toBeGreaterThanOrEqual(1);
    expect(fb.pronunciation.wpm).toBeGreaterThan(0);
    expect(fb.pronunciation.trickyWords.some((w) => w.word === 'communication' || w.word === 'conference')).toBe(true);
    expect(fb.vocabUpgrade).not.toBeNull();
    expect(fb.recastHint).toContain('Natural recast:');
  });

  it('skips trailing-period nagging for voice turns and merges mocked LanguageTool results', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        matches: [
          {
            message: 'Use "is" instead of "are".',
            shortMessage: 'Agreement',
            offset: 13,
            length: 3,
            replacements: [{ value: 'is' }],
            rule: { id: 'EN_TEST', category: { id: 'GRAMMAR' } },
          },
        ],
      }),
    }) as unknown as typeof fetch;

    const fb = await analyzeChatTurn('The schedule are clear today', 'Independent', {
      viaVoice: true,
      durationMs: 3000,
      fetchImpl: mockFetch,
    });

    expect(fb.usedLiveGrammarApi).toBe(true);
    expect(fb.corrections.some((c) => c.suggestion === 'is')).toBe(true);
    expect(fb.corrections.some((c) => /end your final sentence/i.test(c.reason))).toBe(false);
  });

  it('generates implicit recasts, non-repeating follow-ups, and level-aware leads', async () => {
    const fbWithFix = await analyzeChatTurn('Yesterday I go home early', 'Foundational');
    const r1 = generatePartnerReply({
      scenarioId: 'everyday-chat',
      level: 'Foundational',
      userText: 'Yesterday I go home early',
      feedback: fbWithFix,
      turnIndex: 0,
      usedFollowUpIndices: [],
    });
    expect(r1.text).toContain('Got it, you mean');

    const fbClean = await analyzeChatTurn(
      'Balancing deadlines requires thoughtful planning and clear communication with teammates every afternoon.',
      'Proficient',
    );
    const r2 = generatePartnerReply({
      scenarioId: 'everyday-chat',
      level: 'Proficient',
      userText: 'Balancing deadlines requires thoughtful planning and clear communication with teammates every afternoon.',
      feedback: fbClean,
      turnIndex: 0,
      usedFollowUpIndices: [0],
    });
    expect(r2.followUpIndex).not.toBe(0);
    expect(r2.text.length).toBeGreaterThan(20);
  });

  it('recommends stepping up or down after 3 scored turns', () => {
    const highTurns: ChatMessage[] = [1, 2, 3].map((n) => ({
      id: `u${n}`,
      role: 'user',
      text: 'I believe consistent habits help learners improve steadily when they reflect on each conversation carefully.',
      timestamp: '10:00',
      feedback: {
        grammarScore: 95,
        correctedText: 'ok',
        corrections: [],
        pronunciation: {
          score: 92,
          confidenceLabel: 'Clear',
          wpm: 120,
          paceLabel: 'Ideal Pace',
          fillerCount: 0,
          fillerWords: [],
          trickyWords: [],
        },
        vocabUpgrade: null,
        recastHint: null,
        usedLiveGrammarApi: false,
      },
    }));

    const up = getAdaptiveLevelSuggestion('Foundational', highTurns);
    expect(up?.direction).toBe('up');
    expect(up?.suggestedLevel).toBe('Independent');

    const lowTurns: ChatMessage[] = [1, 2, 3].map((n) => ({
      id: `l${n}`,
      role: 'user',
      text: 'yesterday i go',
      timestamp: '10:00',
      feedback: {
        grammarScore: 45,
        correctedText: 'yesterday i went',
        corrections: [],
        pronunciation: {
          score: 50,
          confidenceLabel: 'Needs Repetition',
          wpm: 70,
          paceLabel: 'Slightly Slow',
          fillerCount: 2,
          fillerWords: ['um', 'uh'],
          trickyWords: [],
        },
        vocabUpgrade: null,
        recastHint: null,
        usedLiveGrammarApi: false,
      },
    }));

    const down = getAdaptiveLevelSuggestion('Independent', lowTurns);
    expect(down?.direction).toBe('down');
    expect(down?.suggestedLevel).toBe('Foundational');
  });

  it('persists profile metrics, computes focus tip, and builds session summary', async () => {
    let profile = createEmptyChatProfile('stu-test-1');
    const fb = await analyzeChatTurn('Yesterday I go to class and yesterday I come home late', 'Independent');
    profile = recordChatTurnToProfile(profile, {
      text: 'Yesterday I go to class and yesterday I come home late',
      feedback: fb,
      scenarioId: 'everyday-chat',
      level: 'Independent',
    });

    const loaded = loadChatPartnerProfile('stu-test-1');
    expect(loaded.totalTurns).toBe(1);
    expect(loaded.errorCountsByCategory.Tense).toBeGreaterThanOrEqual(2);
    expect(getPersonalizedFocusTip(loaded).headline).toContain('Tense');

    const summary = computeSessionSummary([
      {
        id: 'u1',
        role: 'user',
        text: 'Yesterday I go to class and yesterday I come home late',
        timestamp: '10:00',
        feedback: fb,
      },
    ]);
    expect(summary.turnCount).toBe(1);
    expect(summary.recommendedStudyTopic.label).toBe('Grammar -> Tenses');
  });
});

describe('ChatPartnerStudio UI and SpeakingView integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('walks through lobby -> typed mistake turn -> coach strip -> summary with original CLSL branding', async () => {
    const onBack = vi.fn();
    const { container } = render(<ChatPartnerStudio studentKey="stu-ui-1" onBack={onBack} />);

    // Zero TalkPal trademark copy or em dashes anywhere in rendered UI
    expect(container.textContent).not.toMatch(/talkpal/i);
    expect(container.textContent).not.toContain('\u2014');

    expect(CHAT_SCENARIOS.length).toBe(6);
    fireEvent.click(screen.getByRole('button', { name: 'Foundational' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Start Chat' })[0]);

    expect(screen.getByRole('heading', { name: 'Everyday Chat' })).toBeInTheDocument();

    const input = screen.getByLabelText('Type your response');
    fireEvent.change(input, { target: { value: 'Yesterday I go to the park for communication' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => {
      expect(screen.getByText(/Live Grammar Coach/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Natural recast:/i)).toBeInTheDocument();
    expect(screen.getByText(/Say Corrected/i)).toBeInTheDocument();
    expect(screen.getByText('communication', { selector: '.chatp-tricky-chip strong' })).toBeInTheDocument();
    expect(screen.getByText('communication.')).toBeInTheDocument();
    expect(container.textContent).not.toContain('forcommunication');
    expect(container.textContent).not.toContain('\u2014');

    fireEvent.click(screen.getByRole('button', { name: /End & Review Session/i }));
    expect(screen.getByRole('heading', { name: 'Session Coaching Summary' })).toBeInTheDocument();
    expect(screen.getByText(/Recommended Next Study Topic:/i)).toBeInTheDocument();
    expect(loadChatPartnerProfile('stu-ui-1').sessionsCompleted).toBe(1);
  });

  it('exposes Open Chat Partner inside SpeakingView without altering SKILL_SECTIONS.speaking', () => {
    expect(SKILL_SECTIONS.speaking).toEqual([
      'Dialogues',
      'Monologue',
      'Group Discussions',
      'Debates',
      'Speaking Practice',
    ]);

    render(
      <SpeakingView
        session={{
          role: 'student',
          accessId: 'STU-00001-1-1',
          displayName: 'Student One',
          signedInAt: new Date().toISOString(),
        }}
        paragraphs={[]}
        attempts={[]}
        classroomName="Class A"
        onSubmitSpeaking={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Open Chat Partner/i }));
    expect(screen.getByRole('heading', { name: 'Chat Partner' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Back to Speaking Sections/i }));
    expect(screen.getByRole('heading', { name: 'Choose a Speaking Section' })).toBeInTheDocument();
  });
});
