import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { createInitialState } from '../data/seedBank';
import {
  detectAutomationSignals,
  detectRapidPacingAnomaly,
  evaluateWritingAuthorship,
} from '../domain/antiAi';
import {
  DEMO_STUDENT_ID,
  DEMO_STUDENT_PASSWORD,
  DEMO_TEACHER_ID,
  DEMO_TEACHER_PASSWORD,
} from '../domain/accessIds';
import { computeAllSkillCards, computeSkillLevels } from '../domain/levels';
import { isSoundEnabled, playSound } from '../domain/soundFx';
import * as localAsr from '../domain/localAsr';

async function signInWithId(
  user: ReturnType<typeof userEvent.setup>,
  id: string,
  password = id.startsWith('TCH-') ? DEMO_TEACHER_PASSWORD : DEMO_STUDENT_PASSWORD,
) {
  const input = screen.getByLabelText(/^Access ID$/i);
  const pwInput = screen.getByLabelText(/^Password$/i);
  await user.clear(input);
  await user.type(input, id);
  await user.clear(pwInput);
  await user.type(pwInput, password);
  await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
}

describe('Unified 6-Skill Architecture, Anti-AI Hardening & Sound FX', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    Object.defineProperty(navigator, 'webdriver', {
      configurable: true,
      value: false,
    });
  });

  it('unifies Speaking and Writing into the 6-skill grid with completion %, renames Skill Progression, and removes Home clutter', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);
    await signInWithId(user, DEMO_STUDENT_ID);

    const studentNav = screen.getByRole('navigation', { name: /Student workspace/i });
    const navButtons = within(studentNav).getAllByRole('button');
    expect(navButtons.map((b) => b.textContent?.replace(/\d+/g, '').trim())).toEqual([
      'Home',
      'Mistakes',
      'Practice Again',
      'Assignments',
      'Leaderboard',
    ]);
    expect(within(studentNav).queryByRole('button', { name: /Writing/i })).not.toBeInTheDocument();
    expect(within(studentNav).queryByRole('button', { name: /Speaking/i })).not.toBeInTheDocument();

    expect(screen.queryByRole('heading', { name: /Writing & Speaking Practice/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Skill Progression/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /3-Section Progress/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Difficulty:/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Skill Accuracy/i })).not.toBeInTheDocument();

    const skillsSection = screen.getByRole('region', { name: /Skill Progression/i });
    for (const skillName of ['Grammar', 'Vocabulary', 'Listening', 'Reading', 'Writing', 'Speaking']) {
      expect(within(skillsSection).getByRole('heading', { name: skillName })).toBeInTheDocument();
      expect(
        within(skillsSection).getByLabelText(new RegExp(`${skillName} completion 0%`, 'i')),
      ).toBeInTheDocument();
      expect(within(skillsSection).getByRole('button', { name: new RegExp(`Open ${skillName}`, 'i') })).toBeInTheDocument();
    }

    expect(screen.queryByLabelText(/^Skill:/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reset dashboard filters/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('complementary', { name: /Home Mistake Vault/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Open Speaking/i }));
    expect(screen.getByRole('heading', { level: 1, name: /Speaking Practice/i })).toBeInTheDocument();
    expect(document.querySelector('.page-header-row .skill-icon-box svg')).not.toBeNull();
    expect(document.querySelector('.bento-charts-grid')).not.toBeNull();
    expect(screen.getByRole('heading', { name: /^Skill Progression$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Practice Speaking$/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Start Reading Aloud/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Assigned Paragraphs/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Your Speaking Practice History/i })).not.toBeInTheDocument();

    // Practice Passage in Paragraph Overview opens that passage in practice mode
    await user.click(screen.getAllByRole('button', { name: /Practice Passage/i })[1]);
    expect(screen.getByRole('button', { name: /Start Reading Aloud/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Back to Speaking/i }));
    expect(screen.getByRole('button', { name: /^Practice Speaking$/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Back to Skill Lab/i }));
    expect(screen.getByRole('heading', { level: 1, name: /Skill Lab/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Open Writing/i }));
    expect(screen.getByRole('heading', { level: 1, name: /Writing Practice/i })).toBeInTheDocument();
    expect(document.querySelector('.page-header-row .skill-icon-box svg')).not.toBeNull();
    expect(document.querySelector('.bento-charts-grid')).not.toBeNull();
    expect(screen.getByRole('heading', { name: /^Skill Progression$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Practice Writing$/i })).toBeInTheDocument();
    expect(screen.queryByText(/Original Typing Protected/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Your Written Response/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Assigned Topics/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Your Writing Submissions/i })).not.toBeInTheDocument();

    // Write Essay in Topic Overview opens that prompt in practice mode without Original Typing Protected
    await user.click(screen.getAllByRole('button', { name: /Write Essay/i })[1]);
    expect(screen.queryByText(/Original Typing Protected/i)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Benefits of Daily Reading Habits/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Back to Writing/i }));
    expect(screen.getByRole('button', { name: /^Practice Writing$/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Back to Skill Lab/i }));

    const rail = screen.getByRole('complementary', { name: /Workspace tools/i });
    expect(within(rail).getAllByRole('button')).toHaveLength(3);
    expect(within(rail).queryByRole('button', { name: /Build Custom/i })).not.toBeInTheDocument();
    expect(within(rail).queryByRole('button', { name: /Mistake Vault/i })).not.toBeInTheDocument();
  });

  it('computes Writing and Speaking proficiency levels accurately out of 3 starting at Level 1 without altering computeSkillLevels contract', () => {
    const base = createInitialState();
    expect(computeSkillLevels(base)).toHaveLength(4);

    const cardsInitial = computeAllSkillCards(base);
    expect(cardsInitial.map((c) => c.skill)).toEqual([
      'grammar',
      'vocabulary',
      'listening',
      'reading',
      'writing',
      'speaking',
    ]);
    expect(cardsInitial.every((c) => c.level === 1 && c.maxLevel === 3 && c.levelCompletionPercent === 0)).toBe(true);

    const progressedState = {
      ...base,
      writingSubmissions: [
        {
          id: 'ws-1',
          promptId: base.writingPrompts[0].id,
          topic: base.writingPrompts[0].topic,
          minWords: 50,
          maxWords: 150,
          studentName: 'Demo Student',
          responseText: 'Sample writing essay one.',
          wordCount: 70,
          timeSpentMs: 45000,
          submittedAt: '2026-06-01T10:00:00.000Z',
          teacherFeedback: 'Well organized.',
        },
        {
          id: 'ws-2',
          promptId: base.writingPrompts[1].id,
          topic: base.writingPrompts[1].topic,
          minWords: 50,
          maxWords: 120,
          studentName: 'Demo Student',
          responseText: 'Sample writing essay two.',
          wordCount: 65,
          timeSpentMs: 42000,
          submittedAt: '2026-06-01T10:10:00.000Z',
        },
      ],
      speakingAttempts: [
        {
          id: 'sa-1',
          paragraphId: base.speakingParagraphs[0].id,
          title: base.speakingParagraphs[0].title,
          topic: base.speakingParagraphs[0].topic,
          targetParagraph: base.speakingParagraphs[0].paragraph,
          spokenTranscript: 'Consistent sleep schedules',
          targetWordCount: 30,
          matchedWordCount: 27,
          accuracyPercent: 90,
          durationMs: 14000,
          wordsPerMinute: 120,
          recognitionUsed: true,
          studentName: 'Demo Student',
          submittedAt: '2026-06-01T10:15:00.000Z',
        },
        {
          id: 'sa-2',
          paragraphId: base.speakingParagraphs[1].id,
          title: base.speakingParagraphs[1].title,
          topic: base.speakingParagraphs[1].topic,
          targetParagraph: base.speakingParagraphs[1].paragraph,
          spokenTranscript: 'Effective speakers guide',
          targetWordCount: 28,
          matchedWordCount: 25,
          accuracyPercent: 89,
          durationMs: 13000,
          wordsPerMinute: 118,
          recognitionUsed: true,
          studentName: 'Demo Student',
          submittedAt: '2026-06-01T10:20:00.000Z',
        },
      ],
    };

    const cardsAfter = computeAllSkillCards(progressedState);
    expect(cardsAfter.find((c) => c.skill === 'writing')?.level).toBe(3);
    expect(cardsAfter.find((c) => c.skill === 'writing')?.levelCompletionPercent).toBe(100);
    expect(cardsAfter.find((c) => c.skill === 'speaking')?.level).toBe(3);
    expect(cardsAfter.find((c) => c.skill === 'speaking')?.levelCompletionPercent).toBe(100);
  });

  it('toggles sound effects preference and triggers Web Audio oscillators only when enabled', async () => {
    const user = userEvent.setup({ delay: null });
    const startSpy = vi.fn();
    const stopSpy = vi.fn();

    class MockAudioContext {
      currentTime = 0;
      state = 'running';
      destination = {};
      resume = vi.fn().mockResolvedValue(undefined);
      createOscillator = () => ({
        type: 'sine',
        frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn(),
        start: startSpy,
        stop: stopSpy,
      });
      createGain = () => ({
        gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn(),
      });
    }

    vi.stubGlobal('AudioContext', MockAudioContext);

    expect(isSoundEnabled()).toBe(true);
    playSound('select');
    expect(startSpy).toHaveBeenCalledTimes(1);

    render(<App />);
    await signInWithId(user, DEMO_STUDENT_ID);
    const callsBeforeMute = startSpy.mock.calls.length;

    const soundBtn = screen.getByRole('button', { name: /Mute interface sound effects/i });
    expect(soundBtn).toHaveAttribute('aria-pressed', 'true');
    await user.click(soundBtn);

    expect(isSoundEnabled()).toBe(false);
    expect(screen.getByRole('button', { name: /Enable interface sound effects/i })).toHaveAttribute('aria-pressed', 'false');

    playSound('success');
    expect(startSpy).toHaveBeenCalledTimes(callsBeforeMute);
  });

  it('enforces honeypot rejection, webdriver human verification gate, inspection blocking, and Teacher telemetry', async () => {
    const user = userEvent.setup({ delay: null });
    const first = render(<App />);
    const trapInput = document.getElementById('login-org-website') as HTMLInputElement;
    fireEvent.change(trapInput, { target: { value: 'https://bot-crawler.example' } });
    await user.type(screen.getByLabelText(/^Access ID$/i), DEMO_STUDENT_ID);
    await user.type(screen.getByLabelText(/^Password$/i), DEMO_STUDENT_PASSWORD);
    await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Automated form submission rejected/i);
    first.unmount();

    vi.useFakeTimers();
    Object.defineProperty(navigator, 'webdriver', {
      configurable: true,
      value: true,
    });
    expect(detectAutomationSignals().detected).toBe(true);

    render(<App />);
    expect(screen.getByText(/Automated Browser Detected/i)).toBeInTheDocument();
    expect(document.querySelector('.hold-verify-fill')).toBeNull();

    fireEvent.change(screen.getByLabelText(/^Access ID$/i), {
      target: { value: DEMO_STUDENT_ID },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: DEMO_STUDENT_PASSWORD },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Complete the human hold verification/i);

    const holdBtn = screen.getByRole('button', { name: /Hold to Verify Human Access/i });
    fireEvent.pointerDown(holdBtn);
    act(() => {
      vi.advanceTimersByTime(1300);
    });
    fireEvent.pointerUp(holdBtn);
    expect(screen.getByText(/Human Presence Confirmed/i)).toBeInTheDocument();

    vi.useRealTimers();
    Object.defineProperty(navigator, 'webdriver', {
      configurable: true,
      value: false,
    });

    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));
    expect(screen.getByRole('heading', { level: 1, name: /Skill Lab/i })).toBeInTheDocument();

    let f12Event!: KeyboardEvent;
    act(() => {
      f12Event = new KeyboardEvent('keydown', { key: 'F12', code: 'F12', bubbles: true, cancelable: true });
      document.dispatchEvent(f12Event);
    });
    expect(f12Event.defaultPrevented).toBe(true);
    expect(screen.getByText(/Page export and developer inspection is disabled/i)).toBeInTheDocument();

    let macDevToolsEvent!: KeyboardEvent;
    act(() => {
      macDevToolsEvent = new KeyboardEvent('keydown', {
        key: 'i',
        code: 'KeyI',
        metaKey: true,
        altKey: true,
        bubbles: true,
        cancelable: true,
      });
      document.dispatchEvent(macDevToolsEvent);
    });
    expect(macDevToolsEvent.defaultPrevented).toBe(true);

    await user.click(screen.getByRole('button', { name: /Open Writing/i }));
    // Browsing the Writing analytics overview must not trigger active-task focus-loss penalties
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    expect(screen.queryByText(/Tab switch detected during an active task/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Practice Writing$/i }));
    expect(screen.queryByText(/Original Typing Protected/i)).not.toBeInTheDocument();
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    expect(screen.getByText(/Tab switch detected during an active task/i)).toBeInTheDocument();

    const essayBox = screen.getByLabelText(/Your Written Response/i);
    expect(essayBox).toHaveAttribute('data-gramm', 'false');
    const bulkEssay = new Array(65).fill('practice').join(' ');
    fireEvent.change(essayBox, { target: { value: bulkEssay } });
    expect(screen.getByText(/Bulk text insertion without keystrokes was recorded/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Submit Writing Response/i }));
    expect(screen.getByText(/Submitted "Technology and Deep Focus in Study"/i)).toBeInTheDocument();

    // Flagged essays must not promote student Writing completion out of 0%
    await user.click(screen.getByRole('button', { name: /Back to Skill Lab/i }));
    const writingCard = screen.getByRole('heading', { name: 'Writing' }).closest('article') as HTMLElement;
    expect(within(writingCard).getByText('0%')).toBeInTheDocument();

    const saved = JSON.parse(window.localStorage.getItem('langualab:workspace:v1')!);
    expect(saved.focusLossByStudent[DEMO_STUDENT_ID]).toBe(1);

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInWithId(user, DEMO_TEACHER_ID);

    const teacherNav = screen.getByRole('navigation', { name: /Teacher workspace/i });
    expect(
      within(teacherNav)
        .getAllByRole('button')
        .map((b) => b.textContent?.replace(/\d+/g, '').trim()),
    ).toEqual([
      'Home',
      'Set Questions',
      'Assigned Students',
      'Assignment',
      'Question Bank',
      'Leaderboard',
    ]);

    await user.click(within(teacherNav).getByRole('button', { name: /Question Bank/i }));
    await user.selectOptions(screen.getByLabelText(/^Skill:/i), 'writing');
    expect(screen.getByText(/Integrity Flagged/i)).toBeInTheDocument();

    await user.click(within(teacherNav).getByRole('button', { name: /Assigned Students/i }));
    await user.click(screen.getByRole('button', { name: /Demo Student.*STU-00001-1-1/i }));
    expect(screen.getByText(/1 tab switch\(es\)/i)).toBeInTheDocument();
    const skillNav = screen.getByRole('group', { name: /Skill and assignment views for STU-00001-1-1/i });
    expect(within(skillNav).getByRole('button', { name: /^Writing\s*0%$/i })).toBeInTheDocument();
    expect(within(skillNav).getByRole('button', { name: /^Speaking\s*0%$/i })).toBeInTheDocument();
  });

  it('flags automated rapid pacing and non-keystroke bulk writing entries cleanly', () => {
    expect(detectRapidPacingAnomaly({ q1: 120, q2: 200, q3: 180 }, 3)).toBe(true);
    expect(detectRapidPacingAnomaly({ q1: 4200, q2: 5100, q3: 3900 }, 3)).toBe(false);
    expect(detectRapidPacingAnomaly({ q1: 100, q2: 120 }, 2)).toBe(false);

    const flagged = evaluateWritingAuthorship(
      { typedKeystrokes: 2, burstInsertions: 1, blockedPasteAttempts: 0 },
      55,
    );
    expect(flagged.flagged).toBe(true);
    expect(flagged.summary).toContain('Integrity alert');

    const clean = evaluateWritingAuthorship(
      { typedKeystrokes: 280, burstInsertions: 0, blockedPasteAttempts: 0 },
      55,
    );
    expect(clean.flagged).toBe(false);
    expect(clean.summary).toContain('Original typing verified');
  });

  it('locks captured speech transcripts, intercepts rapid robotic MCQ submissions, escalates failed logins, and detects split-window blur', async () => {
    const user = userEvent.setup({ delay: null });

    // 3 consecutive invalid login attempts activate human verification even without webdriver
    render(<App />);
    for (let i = 0; i < 3; i++) {
      const input = screen.getByLabelText(/^Access ID$/i);
      const pwInput = screen.getByLabelText(/^Password$/i);
      await user.clear(input);
      await user.type(input, `TCH-00001-9${i}`);
      await user.clear(pwInput);
      await user.type(pwInput, 'WrongPass123');
      await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
    }
    expect(screen.getByText(/Human Verification Required/i)).toBeInTheDocument();

    vi.useFakeTimers();
    const gateBtn = screen.getByRole('button', { name: /Hold to Verify Human Access/i });
    fireEvent.pointerDown(gateBtn);
    act(() => {
      vi.advanceTimersByTime(1300);
    });
    fireEvent.pointerUp(gateBtn);
    vi.useRealTimers();

    fireEvent.change(screen.getByLabelText(/^Access ID$/i), {
      target: { value: DEMO_STUDENT_ID },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: DEMO_STUDENT_PASSWORD },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));
    expect(screen.getByRole('heading', { level: 1, name: /Skill Lab/i })).toBeInTheDocument();

    // Captured TinyASR transcript stays read-only after Stop & Review
    let emitStreamUpdate: ((u: localAsr.LocalAsrStreamUpdate) => void) | null = null;
    vi.spyOn(localAsr, 'isLocalAsrAvailable').mockReturnValue(true);
    vi.spyOn(localAsr, 'isLocalAsrReady').mockReturnValue(true);
    vi.spyOn(localAsr, 'preloadLocalAsr').mockImplementation(() => undefined);
    vi.spyOn(localAsr, 'createLocalAsrStreamer').mockImplementation((opts) => {
      emitStreamUpdate = opts?.onUpdate ?? null;
      return {
        sessionId: 1,
        pushAudio: () => undefined,
        hasSpeech: () => true,
        getTranscript: () => 'Consistent sleep schedules',
        flush: async () => 'Consistent sleep schedules',
        abort: () => undefined,
      };
    });
    class MockAudioContext {
      sampleRate = 48000;
      destination = {};
      createMediaStreamSource() {
        return { connect: vi.fn(), disconnect: vi.fn() };
      }
      createAnalyser() {
        return {
          fftSize: 128,
          smoothingTimeConstant: 0.72,
          frequencyBinCount: 64,
          getByteFrequencyData: vi.fn(),
          getByteTimeDomainData: vi.fn(),
        };
      }
      createScriptProcessor() {
        return { onaudioprocess: null, connect: vi.fn(), disconnect: vi.fn() };
      }
      createGain() {
        return { gain: { value: 0 }, connect: vi.fn(), disconnect: vi.fn() };
      }
      close() {
        return Promise.resolve();
      }
    }
    class MockMediaRecorder {
      mimeType = 'audio/webm';
      state = 'inactive';
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() { this.state = 'recording'; }
      stop() { this.state = 'inactive'; this.onstop?.(); }
    }
    vi.stubGlobal('AudioContext', MockAudioContext);
    vi.stubGlobal('MediaRecorder', MockMediaRecorder);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: vi.fn() }] })),
      },
    });

    await user.click(screen.getByRole('button', { name: /Open Speaking/i }));
    await user.click(screen.getByRole('button', { name: /^Practice Speaking$/i }));
    await user.click(screen.getByRole('button', { name: /Start Reading Aloud/i }));
    act(() => {
      emitStreamUpdate?.({
        transcript: 'Consistent sleep schedules',
        committedTranscript: 'Consistent sleep schedules',
        liveTailTranscript: '',
        isCommitting: false,
        isBusy: false,
        committedSegmentCount: 1,
        pendingAudioMs: 0,
      });
    });
    await user.click(screen.getByRole('button', { name: /Stop & Review/i }));
    expect(screen.getByLabelText(/Captured Spoken Transcript/i)).toHaveAttribute('readonly');
    vi.restoreAllMocks();

    // Split-window blur during active Speaking task logs focus loss without document.hidden
    act(() => {
      window.dispatchEvent(new Event('blur'));
    });
    expect(screen.getByText(/Tab switch detected during an active task/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Back to Skill Lab/i }));

    // Rapid robotic answering (>=3 answers at <450ms/item) blocks instant MCQ submission behind hold gate
    await user.click(screen.getByRole('button', { name: /Open Grammar/i }));
    await user.click(screen.getByRole('button', { name: /Practice Grammar/i }));
    for (let q = 0; q < 3; q++) {
      fireEvent.click(screen.getAllByRole('radio')[0]);
      fireEvent.click(screen.getByRole('button', { name: /Next Question/i }));
    }
    fireEvent.click(screen.getByRole('button', { name: /^Submit Assessment$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Submit \(3 blank\)/i }));

    expect(screen.getByRole('heading', { name: /Human Submission Verification/i })).toBeInTheDocument();
    vi.useFakeTimers();
    const subHoldBtn = screen.getByRole('button', { name: /Hold to Verify Human Submission/i });
    fireEvent.pointerDown(subHoldBtn);
    act(() => {
      vi.advanceTimersByTime(1300);
    });
    fireEvent.pointerUp(subHoldBtn);
    vi.useRealTimers();

    expect(screen.getByRole('heading', { name: /Assessment Summary:/i })).toBeInTheDocument();
  });

  it('catches stealth zero-keystroke scripted fills on Login and focus shifts during TestRunner with >=900ms hold checks', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    // Stealth browser agent with webdriver=false uses bulk fill (0 keystrokes)
    fireEvent.change(screen.getByLabelText(/^Access ID$/i), {
      target: { value: DEMO_STUDENT_ID },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: DEMO_STUDENT_PASSWORD },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/Automated or zero-keystroke form fill detected/i);
    expect(screen.getByRole('region', { name: /Human presence verification/i })).toBeInTheDocument();

    vi.useFakeTimers();
    const loginHold = screen.getByRole('button', { name: /Hold to Verify Human Access/i });
    fireEvent.pointerDown(loginHold);
    act(() => {
      vi.advanceTimersByTime(1100);
    });
    fireEvent.pointerUp(loginHold);
    vi.useRealTimers();

    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));
    expect(screen.getByRole('heading', { level: 1, name: /Skill Lab/i })).toBeInTheDocument();

    // Start Grammar practice with slow dwell (>600ms/question) and trigger focus blur during test
    await user.click(screen.getByRole('button', { name: /Open Grammar/i }));
    await user.click(screen.getByRole('button', { name: /Practice Grammar/i }));
    vi.useFakeTimers();
    act(() => {
      vi.advanceTimersByTime(800);
    });
    fireEvent.click(screen.getAllByRole('radio')[0]);
    act(() => {
      window.dispatchEvent(new Event('blur'));
    });
    expect(screen.getByText(/Focus shifted away 1 time/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Submit Assessment$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Submit \(5 blank\)/i }));

    expect(screen.getByRole('heading', { name: /Human Submission Verification/i })).toBeInTheDocument();
    expect(screen.getByText(/Window focus left the assessment tab/i)).toBeInTheDocument();

    const subHold = screen.getByRole('button', { name: /Hold to Verify Human Submission/i });
    fireEvent.pointerDown(subHold);
    act(() => {
      vi.advanceTimersByTime(1100);
    });
    fireEvent.pointerUp(subHold);
    vi.useRealTimers();

    expect(screen.getByRole('heading', { name: /Assessment Summary:/i })).toBeInTheDocument();
    const saved = JSON.parse(window.localStorage.getItem('langualab:workspace:v1')!);
    expect(saved.attempts[0].integrityFlags?.some((f: string) => /focus/i.test(f))).toBe(true);
  });
});
