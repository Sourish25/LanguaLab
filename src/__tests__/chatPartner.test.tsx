import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatPartnerStudio } from '../components/ChatPartnerStudio';
import { SpeakingView } from '../components/SpeakingView';
import { CHAT_SCENARIOS } from '../data/chatPartnerScenarios';
import {
  buildPartnerTurn,
  createInitialConversationMemory,
} from '../domain/chatConversationEngine';
import {
  analyzeChatTurn,
  computeSessionSummary,
  createEmptyChatProfile,
  getAdaptiveLevelSuggestion,
  getPersonalizedFocusTip,
  loadChatPartnerProfile,
  recordChatTurnToProfile,
  type ChatMessage,
} from '../domain/chatPartner';
import {
  autoPunctuateSpokenText,
  detectTextSpeakIssues,
  evaluateContextRelevance,
} from '../domain/chatGuardrails';
import { SKILL_SECTIONS } from '../domain/skillSections';

const BANNED_CRINGE_RE =
  /nice mention of|i appreciate what you said about|frames the tension|got it, you mean|that is a good question!|interesting turn\. oh nice/i;

describe('Chat Partner conversation engine (Judge 1 regression suite)', () => {
  it('never emits cringe keyword-parroting remarks across realistic inputs', () => {
    const inputs = [
      'hi how are you',
      'I played cricket with my friends yesterday and it was awesome',
      'I am really stressed about my exams next week',
      'I watched a great movie on Netflix last night',
      'Yesterday I go to the park for communication',
      'I think phones distract students in class',
      'yes',
      'no',
      'cricket',
      'what do you mean?',
      'what about you?',
      'why?',
      'I am working on a coding project and my manager is tough',
      'my flight was delayed and my bag is missing',
      'I have a headache and need to reschedule my slot',
      'I want to speak English with more confidence',
      'bye thanks for chatting',
    ];

    for (const scenario of CHAT_SCENARIOS) {
      for (const level of ['Foundational', 'Independent', 'Proficient'] as const) {
        let mem = createInitialConversationMemory(scenario.openers[level], level, scenario.id);
        for (const text of inputs) {
          const out = buildPartnerTurn({
            scenarioId: scenario.id,
            level,
            userText: text,
            memory: mem,
          });
          expect(out.text).not.toMatch(BANNED_CRINGE_RE);
          expect(out.text).not.toContain('\u2014');
          expect(out.text.trim().length).toBeGreaterThan(12);
          expect(out.hints.length).toBeGreaterThanOrEqual(2);
          mem = out.nextMemory;
        }
      }
    }
  });

  it('handles positive moods, negation, sarcasm, and exam failure empathetically', () => {
    const mem0 = createInitialConversationMemory('Hey!', 'Independent', 'everyday-chat');

    const happy = buildPartnerTurn({
      scenarioId: 'everyday-chat',
      level: 'Independent',
      userText: 'I am feeling really happy and excited today!',
      memory: mem0,
    });
    expect(happy.topicId).toBe('mood-positive');
    expect(happy.text).not.toMatch(/draining|calm|carry/i);

    const notHappy = buildPartnerTurn({
      scenarioId: 'everyday-chat',
      level: 'Independent',
      userText: 'I am not happy today',
      memory: mem0,
    });
    expect(notHappy.intent).toBe('negative');
    expect(notHappy.text).not.toMatch(/sounds fun|good mood|win/i);

    const sarcasm = buildPartnerTurn({
      scenarioId: 'free-talk',
      level: 'Independent',
      userText: 'Amazing, my laptop crashed right before submission',
      memory: mem0,
    });
    expect(sarcasm.intent).toBe('negative');

    // Counter-argument & fight scene MUST NOT trigger interpersonal heartbreak reply
    const counterArg = buildPartnerTurn({
      scenarioId: 'academic-seminar',
      level: 'Proficient',
      userText: 'My strongest counter-argument is that students still need human feedback.',
      memory: mem0,
    });
    expect(counterArg.text).not.toMatch(/hurts|someone close/i);

    const movieFight = buildPartnerTurn({
      scenarioId: 'everyday-chat',
      level: 'Independent',
      userText: 'We watched a cool fight scene in the movie last night.',
      memory: mem0,
    });
    expect(movieFight.text).not.toMatch(/hurts|someone close/i);

    const notStressed = buildPartnerTurn({
      scenarioId: 'everyday-chat',
      level: 'Independent',
      userText: 'I was not stressed at all today, I felt happy!',
      memory: mem0,
    });
    expect(notStressed.topicId).toBe('mood-positive');

    const failed = buildPartnerTurn({
      scenarioId: 'everyday-chat',
      level: 'Independent',
      userText: 'I failed my exam today',
      memory: mem0,
    });
    expect(failed.text).toMatch(/sorry|breather/i);
    expect(failed.text).not.toMatch(/rereading notes/i);
  });

  it('does not swallow urgent turn-1 issues as greetings or derail short scenario replies', () => {
    const cMem = createInitialConversationMemory('Hello.', 'Independent', 'clinic-support');
    const fever = buildPartnerTurn({
      scenarioId: 'clinic-support',
      level: 'Independent',
      userText: 'Hi, I have a bad fever since yesterday',
      memory: cMem,
    });
    expect(fever.text).toMatch(/start|check-in|video/i);
    expect(fever.text).not.toMatch(/welcome to the campus support desk/i);

    const tomorrow = buildPartnerTurn({
      scenarioId: 'clinic-support',
      level: 'Independent',
      userText: 'Tomorrow',
      memory: fever.nextMemory,
    });
    expect(tomorrow.text).toMatch(/pencilled|reminder|slot/i);

    const anxious = buildPartnerTurn({
      scenarioId: 'clinic-support',
      level: 'Independent',
      userText: 'I have been feeling anxious since Monday morning',
      memory: cMem,
    });
    expect(anxious.text).toMatch(/start|check-in|video/i);

    const tMem = createInitialConversationMemory('Hello.', 'Independent', 'travel-airport');
    const bag1 = buildPartnerTurn({
      scenarioId: 'travel-airport',
      level: 'Independent',
      userText: 'My suitcase is missing',
      memory: tMem,
    });
    expect(bag1.nextMemory.luggageTraceOpened).toBe(true);
    const bag2 = buildPartnerTurn({
      scenarioId: 'travel-airport',
      level: 'Independent',
      userText: 'It is a blue suitcase with flight AI202',
      memory: bag1.nextMemory,
    });
    expect(bag2.text).toMatch(/TR-408|attached|scanned/i);

    const refund = buildPartnerTurn({
      scenarioId: 'travel-airport',
      level: 'Independent',
      userText: 'Can I get a refund instead?',
      memory: tMem,
    });
    expect(refund.text).toMatch(/refund/i);
  });

  it('keeps sports out of job-interview stage 4 and tracks topic continuity cleanly', () => {
    let mem = createInitialConversationMemory('Welcome.', 'Independent', 'job-interview');
    mem = buildPartnerTurn({
      scenarioId: 'job-interview',
      level: 'Independent',
      userText: 'I am a final year student building apps and learning new tools',
      memory: mem,
    }).nextMemory;
    expect(mem.scenarioStage).toBe(1);

    mem = buildPartnerTurn({ scenarioId: 'job-interview', level: 'Independent', userText: 'We fixed deadline gaps', memory: mem }).nextMemory;
    mem = buildPartnerTurn({ scenarioId: 'job-interview', level: 'Independent', userText: 'I want to grow in presentations', memory: mem }).nextMemory;
    mem = buildPartnerTurn({ scenarioId: 'job-interview', level: 'Independent', userText: 'Ready for your wrap up', memory: mem }).nextMemory;
    const stage4 = buildPartnerTurn({
      scenarioId: 'job-interview',
      level: 'Independent',
      userText: 'How does the team share feedback?',
      memory: mem,
    });
    expect(stage4.text).toMatch(/weekly reviews|feedback|team/i);
    expect(stage4.text).not.toMatch(/play yourself or watch/i);

    const eMem = createInitialConversationMemory('Hey!', 'Independent', 'everyday-chat');
    const t1 = buildPartnerTurn({
      scenarioId: 'everyday-chat',
      level: 'Independent',
      userText: 'I love playing cricket with my friends on Sundays',
      memory: eMem,
    });
    const t2 = buildPartnerTurn({
      scenarioId: 'everyday-chat',
      level: 'Independent',
      userText: 'Mostly to clear my head after classes',
      memory: t1.nextMemory,
    });
    expect(t2.topicId).toBe('sports');
  });
});

describe('Chat Partner grammar & scoring accuracy (Judge 2 regression suite)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('avoids false positives on valid questions, idioms, articles, UK spelling, and spoken words', async () => {
    const cleanSentences = [
      'Does she have time to review this?',
      'Did I go to the gym yesterday?',
      'Since last week I have been studying consistently.',
      'Someone like you is rare in a project team.',
      'I need a URL for an LLM course and an MBA guide.',
      'Plan A is better than waiting.',
      'He is married with two kids and lives near the metro.',
      'I want to place an order for pizza and spicy pasta.',
      'Yeah, I drank chai with my roommate and watched a movie.',
      "Honestly, I'm confident and wifi works fine at the hostel.",
      'I can revert back to the old version if needed.',
      'That is a good name for a startup.',
      'Do you know where the station is? I mean to leave soon.',
      'I want to organise something different with everyone tomorrow.',
      'Good morning, I feel good today and everyone is comfortable.',
      'I brought many water bottles and read many news articles.',
      'Working with people is my strength and meeting you is great.',
      'I need a USA visa, an MP3 file, and an MSc degree.',
      'An apple is fresh, and I go to the gym that opened last week.',
      'After last night I feel exhausted, yet that makes it work.',
      'Does this phrase sound good in English?',
      'He is married with a big family and placed his first order for coffee.',
      'In order for food to stay fresh, keep it cool.',
    ];

    for (const sentence of cleanSentences) {
      const fb = await analyzeChatTurn(sentence, 'Independent', { viaVoice: false });
      expect(fb.corrections, `Unexpected edit on: "${sentence}" -> ${JSON.stringify(fb.corrections)}`).toHaveLength(0);
    }
  });

  it('catches real spoken errors, preserves repeated fixes, and handles collocation tense', async () => {
    const fb = await analyzeChatTurn(
      'yesterday i go to college, ate a apple and a apple, and passed out from school with informations',
      'Independent',
      { viaVoice: false },
    );
    expect(fb.corrections.some((c) => /went/i.test(c.suggestion))).toBe(true);
    expect(fb.corrections.some((c) => /graduated from school/i.test(c.suggestion))).toBe(true);
    expect(fb.corrections.some((c) => /information/i.test(c.suggestion))).toBe(true);
    // Both occurrences of "a apple" are corrected!
    expect(fb.correctedText.match(/an apple/gi)?.length).toBe(2);
    expect(fb.pronunciation.score).toBeNull();
  });

  it('handles voice ASR softly, computes WPM, skips typed pronunciation inflation, and ranks summary drills', async () => {
    const voiceTurn = await analyzeChatTurn('Yesterday I go to class and um I feel tired', 'Independent', {
      viaVoice: true,
      durationMs: 4500,
      recognitionConfidence: 0.4,
    });
    // ASR floor keeps voice score fair (not wrecked to 40)
    expect(voiceTurn.pronunciation.score).toBeGreaterThanOrEqual(55);
    expect(voiceTurn.pronunciation.wpm).toBeGreaterThan(0);

    const typedClean: ChatMessage[] = [1, 2, 3].map((n) => ({
      id: `t${n}`,
      role: 'user',
      text: 'Consistent daily practice builds natural rhythm and confidence during conversations.',
      timestamp: '10:00',
      viaVoice: false,
      feedback: {
        grammarScore: 96,
        correctedText: 'ok',
        corrections: [],
        minorTips: [],
        polishedText: 'ok',
        contextCheck: { status: 'on-topic', score: 100, label: 'On-Topic', issue: null, tip: null },
        spokenPunctuation: null,
        pronunciation: {
          score: null,
          confidenceLabel: 'Typed',
          wpm: null,
          paceLabel: 'Text Turn',
          fillerCount: 0,
          fillerWords: [],
          trickyWords: [],
        },
        vocabUpgrade: null,
        recastHint: null,
        coachingNote: null,
        usedLiveGrammarApi: false,
      },
    }));
    expect(getAdaptiveLevelSuggestion('Foundational', typedClean)?.suggestedLevel).toBe('Independent');

    let profile = createEmptyChatProfile('stu-j2');
    const spellErr = await analyzeChatTurn('My gramar and speling need wrk today.', 'Independent', { viaVoice: false });
    profile = recordChatTurnToProfile(profile, {
      text: 'Yesterday I go home and yesterday I come late.',
      feedback: await analyzeChatTurn('Yesterday I go home and yesterday I come late.', 'Independent'),
      scenarioId: 'everyday-chat',
      level: 'Independent',
    });
    expect(loadChatPartnerProfile('stu-j2').errorCountsByCategory.Tense).toBeGreaterThanOrEqual(2);
    expect(getPersonalizedFocusTip(profile).headline).toContain('Tense');

    const spellSummary = computeSessionSummary([
      {
        id: 'u1',
        role: 'user',
        text: 'My gramar and speling need wrk today.',
        timestamp: '10:00',
        feedback: spellErr,
      },
    ]);
    expect(spellSummary.recommendedStudyTopic.label).toContain('Spelling');
    expect(spellSummary.clarityAvg).toBeNull();
  });

  it('flags little capitalization, proper noun, apostrophe, and punctuation tips while keeping turn Clean', async () => {
    const fb = await analyzeChatTurn('im learning english on monday and i dont quit', 'Independent', {
      viaVoice: false,
    });
    expect(fb.corrections).toHaveLength(0);
    expect(fb.grammarScore).toBe(100);
    expect(fb.minorTips.some((t) => /I'm/i.test(t.suggestion))).toBe(true);
    expect(fb.minorTips.some((t) => t.suggestion === 'English')).toBe(true);
    expect(fb.minorTips.some((t) => t.suggestion === 'Monday')).toBe(true);
    expect(fb.minorTips.some((t) => t.suggestion === 'I')).toBe(true);
    expect(fb.minorTips.some((t) => t.suggestion === "don't")).toBe(true);
    expect(fb.minorTips.some((t) => /\.$/.test(t.suggestion))).toBe(true);
    expect(fb.polishedText).toBe("I'm learning English on Monday and I don't quit.");

    const q = await analyzeChatTurn('where are you going', 'Independent', { viaVoice: false });
    expect(q.corrections).toHaveLength(0);
    expect(q.polishedText).toBe('Where are you going?');

    const clean = await analyzeChatTurn('I enjoy reading books on Sunday mornings.', 'Independent', {
      viaVoice: false,
    });
    expect(clean.corrections).toHaveLength(0);
    expect(clean.minorTips).toHaveLength(0);
    expect(clean.polishedText).toBe('I enjoy reading books on Sunday mornings.');

    // Regression checks from committee audit:
    const cantSleep = await analyzeChatTurn('Cant sleep tonight', 'Independent', { viaVoice: false });
    expect(cantSleep.corrections).toHaveLength(0);
    expect(cantSleep.polishedText).toBe("Can't sleep tonight.");

    const excl = await analyzeChatTurn('What a great idea', 'Independent', { viaVoice: false });
    expect(excl.polishedText).toBe('What a great idea.');

    const multi1 = await analyzeChatTurn('Do I like tea? Yes I do', 'Independent', { viaVoice: false });
    expect(multi1.polishedText).toBe('Do I like tea? Yes I do.');

    const multi2 = await analyzeChatTurn('I like tea. Do you like coffee', 'Independent', { viaVoice: false });
    expect(multi2.polishedText).toBe('I like tea. Do you like coffee?');

    const marchVerb = await analyzeChatTurn('They will march to the station.', 'Independent', { viaVoice: false });
    expect(marchVerb.minorTips).toHaveLength(0);

    const marchMonth = await analyzeChatTurn('I will visit in march.', 'Independent', { viaVoice: false });
    expect(marchMonth.polishedText).toBe('I will visit in March.');

    const spacePunct = await analyzeChatTurn('hello , world', 'Independent', { viaVoice: false });
    expect(spacePunct.polishedText).toBe('Hello, world.');

    const overlapPeriod = await analyzeChatTurn('i ate a apple', 'Independent', { viaVoice: false });
    expect(overlapPeriod.polishedText).toBe('I ate an apple.');

    const amAbbr = await analyzeChatTurn('I study at 7 a.m. every day.', 'Independent', { viaVoice: false });
    expect(amAbbr.minorTips).toHaveLength(0);
  });

  it('blocks text-speak ("u", "ur", "pls", "thx"), flags rude/gibberish/off-topic inputs, and auto-punctuates speech', async () => {
    // Exact screenshot regression: "u are stupid" in Job Interview
    const ss = await analyzeChatTurn('u are stupid', 'Independent', {
      viaVoice: false,
      scenarioId: 'job-interview',
      lastPartnerText: 'Tell me about a project where you made a contribution.',
    });
    expect(ss.corrections.some((c) => c.original.toLowerCase() === 'u' && /you/i.test(c.suggestion))).toBe(true);
    expect(ss.contextCheck.status).toBe('inappropriate');
    expect(ss.grammarScore).toBeLessThanOrEqual(20);
    expect(ss.polishedText).not.toMatch(/\bU\s+are\b/);

    const iMem = createInitialConversationMemory('Tell me about a project.', 'Independent', 'job-interview');
    const rudeReply = buildPartnerTurn({
      scenarioId: 'job-interview',
      level: 'Independent',
      userText: 'u are stupid',
      memory: iMem,
      contextStatus: ss.contextCheck.status,
    });
    expect(rudeReply.text).toMatch(/respectful|polite/i);
    expect(rudeReply.text).not.toMatch(/conventional candidate/i);

    // Random grammatically-perfect off-topic sentences must NOT be Clean
    const offInterview = await analyzeChatTurn('I ate tasty mango pizza at the mall.', 'Independent', {
      scenarioId: 'job-interview',
      lastPartnerText: 'Walk me through a challenge you handled at work.',
    });
    expect(offInterview.contextCheck.status).toBe('off-topic');
    expect(offInterview.grammarScore).toBeLessThanOrEqual(45);

    const offClinic = await analyzeChatTurn('The cricket final was thrilling last night.', 'Independent', {
      scenarioId: 'clinic-support',
      lastPartnerText: 'When did your fever start?',
    });
    expect(offClinic.contextCheck.status).toBe('off-topic');

    const absurd = evaluateContextRelevance({
      text: 'I saw purple elephants dancing on the table.',
      scenarioId: 'everyday-chat',
    });
    expect(absurd.status).toBe('off-topic');

    expect(evaluateContextRelevance({ text: 'asdfgh qwert', scenarioId: 'everyday-chat' }).status).toBe('gibberish');
    expect(evaluateContextRelevance({ text: '123456', scenarioId: 'everyday-chat' }).status).toBe('gibberish');

    // Text-speak shorthand flagged while legitimate single-letter labels pass
    const shorthand = detectTextSpeakIssues('thx pls msg me tmrw abt ur convo rn', 'everyday-chat');
    expect(shorthand.length).toBeGreaterThanOrEqual(6);
    expect(detectTextSpeakIssues('Plan B is better than Section C.', 'academic-seminar')).toHaveLength(0);

    // Auto-punctuation for voice submissions
    const voiceAuto = autoPunctuateSpokenText(
      'yeah i think phones distract students however sometimes i need them for notes what do you think',
    );
    expect(voiceAuto.autoPunctuated).toContain('Yeah, I think phones distract students.');
    expect(voiceAuto.autoPunctuated).toContain('However,');
    expect(voiceAuto.autoPunctuated.endsWith('?')).toBe(true);
    expect(voiceAuto.notes.length).toBeGreaterThan(0);

    // Summary must NOT put inappropriate turns inside Before vs After Polish
    const summary = computeSessionSummary([
      {
        id: 'bad-1',
        role: 'user',
        text: 'u are stupid',
        timestamp: '10:00',
        feedback: ss,
      },
    ]);
    expect(summary.beforeAfterPairs).toHaveLength(0);

    // Zero false rejections on legitimate student turns across scenarios:
    expect(evaluateContextRelevance({ text: 'My name is Rohit', scenarioId: 'job-interview', turnCount: 0 }).status).toBe('on-topic');
    expect(evaluateContextRelevance({ text: 'I took responsibility for communication', scenarioId: 'job-interview', turnCount: 1 }).status).toBe('on-topic');
    expect(evaluateContextRelevance({ text: 'Thank you, I am all set.', scenarioId: 'travel-airport', turnCount: 2 }).status).toBe('on-topic');
    expect(evaluateContextRelevance({ text: 'Climate change is getting worse', scenarioId: 'academic-seminar', turnCount: 1 }).status).toBe('on-topic');
    expect(evaluateContextRelevance({ text: 'Pretty good so far', scenarioId: 'everyday-chat', turnCount: 1 }).status).toBe('on-topic');
    expect(evaluateContextRelevance({ text: 'My friend Maya is crazy about cricket', scenarioId: 'everyday-chat' }).status).toBe('on-topic');
    expect(evaluateContextRelevance({ text: 'no no no', scenarioId: 'everyday-chat' }).status).toBe('on-topic');
    expect(evaluateContextRelevance({ text: '2026', scenarioId: 'everyday-chat' }).status).toBe('on-topic');
    expect(evaluateContextRelevance({ text: 'lol', scenarioId: 'everyday-chat' }).status).toBe('off-topic');

    // Technical & title tokens NOT mangled as text-speak:
    expect(detectTextSpeakIssues('I work in R&D using C++ with Dr. R Rao.', 'job-interview')).toHaveLength(0);
    expect(detectTextSpeakIssues('Around 500 BC, Fr. John moved 50 nm.', 'academic-seminar')).toHaveLength(0);

    // Auto-punctuation must NOT shred mid-clause adverbs, double commas, or label imperatives as questions:
    expect(autoPunctuateSpokenText('I think that is actually really cool').autoPunctuated).toBe('I think that is actually really cool.');
    expect(autoPunctuateSpokenText('I like to read books, but I hate math').autoPunctuated).toBe('I like to read books, but I hate math.');
    expect(autoPunctuateSpokenText('Have a great day').autoPunctuated).toBe('Have a great day.');

    // Repeated off-topic retries must NOT nest quotes!
    const off1 = buildPartnerTurn({ scenarioId: 'job-interview', level: 'Independent', userText: 'mango pizza', memory: iMem, contextStatus: 'off-topic' });
    const off2 = buildPartnerTurn({ scenarioId: 'job-interview', level: 'Independent', userText: 'banana curry', memory: off1.nextMemory, contextStatus: 'off-topic' });
    expect(off2.nextMemory.lastPartnerText).toBe('Tell me about a project.');
    expect(off2.text.match(/Let us/g)?.length ?? 0).toBeLessThanOrEqual(2);
  });

  it('merges mocked LanguageTool results with picky mode disabled', async () => {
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
    });

    const fb = await analyzeChatTurn('The schedule are clear today', 'Independent', {
      viaVoice: true,
      durationMs: 3000,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    expect(fb.usedLiveGrammarApi).toBe(true);
    expect(fb.corrections.some((c) => c.suggestion === 'is')).toBe(true);
    const bodyArg = mockFetch.mock.calls[0]?.[1]?.body?.toString() ?? '';
    expect(bodyArg).not.toContain('level=picky');
  });
});

describe('ChatPartnerStudio UI & SpeakingView integration (Judge 3 regression suite)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('supports Voice & Display drawer, 0-turn neutral exit, helper toggles, and Before/After summary', async () => {
    const onBack = vi.fn();
    const { container } = render(<ChatPartnerStudio studentKey="stu-ui-2" onBack={onBack} />);

    expect(container.textContent).not.toMatch(/talkpal/i);
    expect(container.textContent).not.toContain('\u2014');

    fireEvent.click(screen.getAllByRole('button', { name: 'Start Chat' })[0]);
    expect(screen.getByRole('heading', { name: 'Everyday Chat' })).toBeInTheDocument();

    // 0-turn exit shows neutral state (no fake lime 0% Session Complete badge)
    fireEvent.click(screen.getByRole('button', { name: /End & Review Session/i }));
    expect(screen.getByRole('heading', { name: 'Ready When You Are' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Overall session score')).not.toBeInTheDocument();

    // Return to room and open Voice & Display disclosure
    fireEvent.click(screen.getByRole('button', { name: 'Return to Chat' }));
    fireEvent.click(screen.getByRole('button', { name: /Voice & Display/i }));
    expect(screen.getByLabelText('Partner accent')).toBeInTheDocument();

    // Quick tools work and hide safely under Hide Partner Text
    fireEvent.click(screen.getByRole('button', { name: /Show simpler version/i }));
    expect(screen.getByText(/Simpler version/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hide Partner Text' }));
    expect(screen.queryByText(/Simpler version/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hide Partner Text' }));

    const input = screen.getByLabelText('Type your response');
    fireEvent.change(input, { target: { value: 'yesterday i go to play cricket for communication' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Open detailed overview for this answer/i })).toBeInTheDocument();
    });

    // Open the answer dropdown to reveal major fixes, minor polish tips, and pronunciation cues
    fireEvent.click(screen.getByRole('button', { name: /Open detailed overview for this answer/i }));
    expect(screen.getByText(/Grammar & Phrasing Coach/i)).toBeInTheDocument();
    expect(screen.getByText(/Little Polish Tips/i)).toBeInTheDocument();
    expect(screen.getByText(/Polished version/i)).toBeInTheDocument();

    expect(container.textContent).not.toMatch(BANNED_CRINGE_RE);
    expect(container.textContent).not.toContain('->');
    expect(container.textContent).not.toContain('\u2014');
    expect(screen.getByText('communication', { selector: '.chatp-tricky-chip strong' })).toBeInTheDocument();

    // Send a turn with ONLY minor polish tips (capitalization, proper noun, apostrophe, missing period)
    fireEvent.change(input, { target: { value: 'im learning english on monday' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => {
      expect(screen.getByText(/Clean · \d+ polish/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /End & Review Session/i }));
    expect(screen.getByRole('heading', { name: 'Session Coaching Summary' })).toBeInTheDocument();
    expect(screen.getByText(/Before vs After Polish/i)).toBeInTheDocument();
    expect(loadChatPartnerProfile('stu-ui-2').sessionsCompleted).toBe(1);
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
