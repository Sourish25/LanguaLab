import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { SpeakingView } from '../components/SpeakingView';
import { WritingView } from '../components/WritingView';
import { createInitialState } from '../data/seedBank';
import {
  recordSpeakingAttempt,
  recordWritingSubmission,
  scopeStateForStudent,
} from '../domain/actions';
import { loadWorkspaceState } from '../domain/storage';
import {
  checkWritingWordLimit,
  countWords,
  evaluateSpeakingReadAloud,
  validateWordLimitRange,
} from '../domain/writingSpeaking';

function expectNoEmDashesInUi() {
  expect(document.body.textContent ?? '').not.toContain('\u2014');
}

async function signInWithId(user: ReturnType<typeof userEvent.setup>, id: string) {
  const input = screen.getByLabelText(/Student or Teacher ID/i);
  await user.clear(input);
  await user.type(input, id);
  await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
}

describe('Writing Practice, Speaking Read-Aloud & Home Cleanup', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('counts words, validates word limits, and evaluates speaking read-aloud accuracy accurately', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('   \n\t  ')).toBe(0);
    expect(countWords('One   two\nthree  four')).toBe(4);

    expect(validateWordLimitRange(-1, 50)).toMatch(/negative/i);
    expect(validateWordLimitRange(10, 0)).toMatch(/at least 1/i);
    expect(validateWordLimitRange(80, 40)).toMatch(/cannot exceed/i);
    expect(validateWordLimitRange(0, 50)).toBeNull();
    expect(validateWordLimitRange(50, 150)).toBeNull();

    expect(checkWritingWordLimit(0, 10, 20).status).toBe('empty');
    expect(checkWritingWordLimit(5, 10, 20).status).toBe('under');
    expect(checkWritingWordLimit(10, 10, 20).valid).toBe(true);
    expect(checkWritingWordLimit(20, 10, 20).valid).toBe(true);
    expect(checkWritingWordLimit(21, 10, 20).status).toBe('over');

    // Repeated filler words must not inflate accuracy above unique ordered matches
    const evalRepeated = evaluateSpeakingReadAloud(
      'Consistent sleep strengthens memory.',
      'sleep sleep sleep sleep sleep',
      15000,
    );
    expect(evalRepeated.targetWords).toEqual(['consistent', 'sleep', 'strengthens', 'memory']);
    expect(evalRepeated.matchedWordCount).toBe(1);
    expect(evalRepeated.accuracyPercent).toBe(25);
    expect(evalRepeated.wordsPerMinute).toBe(20);

    const evalEmpty = evaluateSpeakingReadAloud('Consistent sleep strengthens memory.', '   ', 4000);
    expect(evalEmpty.matchedWordCount).toBe(0);
    expect(evalEmpty.accuracyPercent).toBeNull();
    expect(evalEmpty.wordsPerMinute).toBeNull();

    // Hyphenated and slashed words in teacher paragraph must match space-separated SpeechRecognition output
    const evalHyphen = evaluateSpeakingReadAloud(
      'This well-known read-aloud exercise builds day/night fluency.',
      'this well known read aloud exercise builds day night fluency',
      10000,
    );
    expect(evalHyphen.matchedWordCount).toBe(evalHyphen.targetWords.length);
    expect(evalHyphen.accuracyPercent).toBe(100);
    expect(evalHyphen.matchedTargetIndices).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('hydrates legacy snapshots missing writing/speaking fields and isolates submissions per student', () => {
    const base = createInitialState();
    window.localStorage.setItem(
      'langualab:workspace:v1',
      JSON.stringify({
        schemaVersion: 1,
        classroomName: 'Legacy Lab',
        bank: base.bank.slice(0, 2),
        assignments: base.assignments,
        mistakes: [],
        attempts: [],
        seenQuestionIds: [],
        skillStats: base.skillStats,
      }),
    );

    const { state: hydrated, storageWarning } = loadWorkspaceState();
    expect(storageWarning).toBeNull();
    expect(hydrated.writingPrompts.length).toBeGreaterThan(0);
    expect(hydrated.speakingParagraphs.length).toBeGreaterThan(0);
    expect(hydrated.writingSubmissions).toEqual([]);
    expect(hydrated.speakingAttempts).toEqual([]);

    const prompt = hydrated.writingPrompts[0];
    const paragraph = hydrated.speakingParagraphs[0];

    const afterWrite = recordWritingSubmission(hydrated, {
      prompt,
      responseText: 'One two three four five six',
      timeSpentMs: 8000,
      student: { accessId: 'STU-1001', displayName: 'Maya', handle: '@maya' },
    }).nextState;

    const afterSpeak = recordSpeakingAttempt(afterWrite, {
      paragraph,
      spokenTranscript: 'Consistent sleep schedules',
      durationMs: 12000,
      recognitionUsed: true,
      student: { accessId: 'STU-1001', displayName: 'Maya', handle: '@maya' },
    }).nextState;

    const stu1 = scopeStateForStudent(afterSpeak, 'STU-1001');
    const stu2 = scopeStateForStudent(afterSpeak, 'STU-1002');
    expect(stu1.writingSubmissions).toHaveLength(1);
    expect(stu1.speakingAttempts).toHaveLength(1);
    expect(stu2.writingSubmissions).toHaveLength(0);
    expect(stu2.speakingAttempts).toHaveLength(0);
  });

  it('removes Classroom 3-Section Assessments from Home, lets Teacher set Writing topic & word limit, and enforces limit for Student', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    // Teacher creates a Writing topic with strict word limit (5 to 10 words)
    await signInWithId(user, 'TCH-1001');
    await user.click(screen.getByRole('tab', { name: /Writing/i }));

    fireEvent.change(screen.getByLabelText(/^Writing Topic$/i), {
      target: { value: 'Urban Gardens in Schools' },
    });
    fireEvent.change(screen.getByLabelText(/Writing Instructions \/ Prompt/i), {
      target: { value: 'Describe why rooftop or school gardens help students learn.' },
    });
    fireEvent.change(screen.getByLabelText(/Minimum Words/i), { target: { value: '' } });
    expect(screen.getByLabelText(/Minimum Words/i)).toHaveValue(null);
    await user.click(screen.getByRole('button', { name: /Publish Writing Topic/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Enter both minimum and maximum word limits/i);

    fireEvent.change(screen.getByLabelText(/Minimum Words/i), { target: { value: '20' } });
    fireEvent.change(screen.getByLabelText(/Maximum Words/i), { target: { value: '10' } });
    await user.click(screen.getByRole('button', { name: /Publish Writing Topic/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/cannot exceed maximum/i);

    fireEvent.change(screen.getByLabelText(/Minimum Words/i), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText(/Maximum Words/i), { target: { value: '10' } });
    await user.click(screen.getByRole('button', { name: /Publish Writing Topic/i }));
    expect(screen.getByText(/Published writing topic "Urban Gardens in Schools"/i)).toBeInTheDocument();
    expectNoEmDashesInUi();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInWithId(user, 'STU-1001');

    // Home must NOT show Classroom 3-Section Assessments or Excluded note
    expect(screen.queryByRole('heading', { name: /Classroom 3-Section Assessments/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Excluded for now:/i)).not.toBeInTheDocument();
    expectNoEmDashesInUi();

    // Navigate to Writing via Home quick card
    await user.click(screen.getByRole('button', { name: /Open Writing Practice/i }));
    expect(screen.getByRole('heading', { level: 1, name: /Writing Practice/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Urban Gardens in Schools' })).toBeInTheDocument();

    const responseBox = screen.getByLabelText(/Your Written Response/i);

    // Under minimum (3 words)
    fireEvent.change(responseBox, { target: { value: 'Gardens help students' } });
    expect(screen.getByTestId('writing-word-count')).toHaveTextContent('Word Count: 3 / 5-10');
    await user.click(screen.getByRole('button', { name: /Submit Writing Response/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Add 2 more words/i);

    // Over maximum (12 words)
    fireEvent.change(responseBox, {
      target: {
        value: 'One two three four five six seven eight nine ten eleven twelve',
      },
    });
    expect(screen.getByTestId('writing-word-count')).toHaveTextContent('Word Count: 12 / 5-10');
    await user.click(screen.getByRole('button', { name: /Submit Writing Response/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Reduce by 2 words/i);

    // Within limit (7 words)
    fireEvent.change(responseBox, {
      target: { value: 'School gardens teach biology through daily care.' },
    });
    expect(screen.getByTestId('writing-word-count')).toHaveTextContent('Word Count: 7 / 5-10');
    await user.click(screen.getByRole('button', { name: /Submit Writing Response/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Submitted "Urban Gardens in Schools" \(7 words/i);
    expect(screen.getByRole('heading', { name: /Your Writing Submissions \(1\)/i })).toBeInTheDocument();
    expectNoEmDashesInUi();

    // Teacher reviews submission and student sees feedback
    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInWithId(user, 'TCH-1001');
    await user.click(screen.getByRole('tab', { name: /Writing/i }));
    expect(screen.getByText(/Student Writing Submissions \(1\)/i)).toBeInTheDocument();
    // Clicking Save Feedback with blank text warns instead of silently doing nothing
    await user.click(screen.getByRole('button', { name: /Save Feedback/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Enter feedback before saving/i);
    fireEvent.change(screen.getByLabelText(/Feedback for Demo Student on Urban Gardens in Schools/i), {
      target: { value: 'Concise and clear sentence structure!' },
    });
    await user.click(screen.getByRole('button', { name: /Save Feedback/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Feedback saved for student/i);

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInWithId(user, 'STU-1001');
    await user.click(screen.getByRole('button', { name: /Open Writing Practice/i }));
    expect(screen.getByText(/Concise and clear sentence structure!/i)).toBeInTheDocument();

    // Teacher can also remove a published writing topic with confirmation
    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInWithId(user, 'TCH-1001');
    await user.click(screen.getByRole('tab', { name: /Writing/i }));
    expect(screen.getByRole('heading', { name: /Published Writing Topics \(3\)/i })).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /Remove Topic/i })[0]);
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /^Remove Topic$/i }));
    expect(screen.getByRole('heading', { name: /Published Writing Topics \(2\)/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Student Writing Submissions \(1\)/i })).toBeInTheDocument();
  });

  it('lets Teacher set a Speaking paragraph and lets Student read aloud with live speech recognition and fallback', async () => {
    const user = userEvent.setup({ delay: null });

    // Mock Web Speech API
    let latestRec: {
      onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
      start: () => void;
      stop: () => void;
    } | null = null;

    class MockSpeechRecognition {
      continuous = false;
      interimResults = false;
      lang = 'en-US';
      onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null = null;
      onerror = null;
      onend = null;
      start() {
        latestRec = this;
      }
      stop() {}
    }

    render(<App />);

    // Teacher adds a Speaking paragraph
    await signInWithId(user, 'TCH-1001');
    await user.click(screen.getByRole('tab', { name: /Speaking/i }));
    fireEvent.change(screen.getByLabelText(/Paragraph Title/i), {
      target: { value: 'Solar Power Basics' },
    });
    fireEvent.change(screen.getByLabelText(/^Topic$/i), {
      target: { value: 'Clean Energy' },
    });
    fireEvent.change(screen.getByLabelText(/Paragraph to Read Out Loud/i), {
      target: { value: 'Solar panels convert sunlight into clean electricity.' },
    });
    fireEvent.change(screen.getByLabelText(/Pronunciation \/ Delivery Cue/i), {
      target: { value: 'Enunciate "electricity" clearly.' },
    });
    await user.click(screen.getByRole('button', { name: /Publish Speaking Paragraph/i }));
    expect(screen.getByText(/Published speaking paragraph "Solar Power Basics"/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInWithId(user, 'STU-1001');

    // First test with SpeechRecognition available
    vi.stubGlobal('SpeechRecognition', MockSpeechRecognition);
    await user.click(screen.getByRole('button', { name: /Open Speaking Practice/i }));
    expect(screen.getByRole('heading', { level: 1, name: /Speaking Practice/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Solar Power Basics' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Start Reading Aloud/i }));
    expect(latestRec).not.toBeNull();
    act(() => {
      latestRec?.onresult?.({
        results: [{ 0: { transcript: 'Solar panels convert sunlight into clean electricity' } }],
      });
    });

    await user.click(screen.getByRole('button', { name: /Stop & Review/i }));
    expect(screen.getByText(/100% \(7\/7\)/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Save Speaking Practice/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Saved speaking practice for "Solar Power Basics"/i);
    expect(screen.getByRole('heading', { name: /Your Speaking Practice History \(1\)/i })).toBeInTheDocument();

    // Now test graceful fallback when SpeechRecognition is unavailable
    vi.unstubAllGlobals();
    await user.click(screen.getByRole('button', { name: /Read Aloud Again/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Live speech recognition is not supported/i);
    await user.click(screen.getByRole('button', { name: /Stop & Review/i }));
    await user.click(screen.getByRole('button', { name: /Save Speaking Practice/i }));
    expect(screen.getByRole('heading', { name: /Your Speaking Practice History \(2\)/i })).toBeInTheDocument();
    expectNoEmDashesInUi();

    // Teacher sees speaking practice log and can add feedback and remove paragraphs
    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInWithId(user, 'TCH-1001');
    await user.click(screen.getByRole('tab', { name: /Speaking/i }));
    expect(screen.getByText(/Student Speaking Practice Logs \(2\)/i)).toBeInTheDocument();
    const fbInputs = screen.getAllByLabelText(/Feedback for Demo Student on Solar Power Basics/i);
    fireEvent.change(fbInputs[0], { target: { value: 'Excellent clear pronunciation!' } });
    await user.click(screen.getAllByRole('button', { name: /Save Feedback/i })[0]);
    expect(fbInputs[0]).toHaveValue('Excellent clear pronunciation!');
    expect(screen.getByRole('status')).toHaveTextContent(/Feedback saved for student/i);

    expect(screen.getByRole('heading', { name: /Published Speaking Paragraphs \(3\)/i })).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /Remove Paragraph/i })[0]);
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /^Remove Paragraph$/i }));
    expect(screen.getByRole('heading', { name: /Published Speaking Paragraphs \(2\)/i })).toBeInTheDocument();
  });

  it('prevents getUserMedia race after Stop, restarts SpeechRecognition across pauses, and resets Writing timer on new prompt arrival', async () => {
    const user = userEvent.setup({ delay: null });

    // 1. SpeechRecognition mid-session onend auto-restart + getUserMedia cancellation after Stop
    const instances: Array<{
      onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
      onend: (() => void) | null;
      onerror: ((e: { error?: string }) => void) | null;
      start: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
    }> = [];

    class RestartingSpeechRecognition {
      continuous = false;
      interimResults = false;
      lang = 'en-US';
      onresult = null;
      onerror = null;
      onend = null;
      start = vi.fn(() => {
        instances.push(this);
      });
      stop = vi.fn();
    }

    const trackStop = vi.fn();
    let resolveMic!: (stream: MediaStream) => void;
    const micPromise = new Promise<MediaStream>((resolve) => {
      resolveMic = resolve;
    });
    const recorderStart = vi.fn();
    class MockMediaRecorder {
      mimeType = 'audio/webm';
      state = 'inactive';
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start = recorderStart;
      stop = vi.fn();
    }

    vi.stubGlobal('SpeechRecognition', RestartingSpeechRecognition);
    vi.stubGlobal('MediaRecorder', MockMediaRecorder);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn(() => micPromise) },
    });

    const paragraph = createInitialState().speakingParagraphs[0];
    render(
      <SpeakingView
        paragraphs={[paragraph]}
        attempts={[]}
        classroomName="Test Lab"
        onSubmitSpeaking={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Start Reading Aloud/i }));
    expect(instances).toHaveLength(1);

    // Emit partial speech, then browser ends recognition on a pause while still reading
    act(() => {
      instances[0].onresult?.({
        results: [{ 0: { transcript: 'Consistent sleep schedules' } }],
      });
      instances[0].onend?.();
    });

    // Must have restarted a second SpeechRecognition instance and preserved prior transcript
    expect(instances).toHaveLength(2);
    act(() => {
      instances[1].onresult?.({
        results: [{ 0: { transcript: 'strengthen memory retention' } }],
      });
    });
    expect(screen.getByLabelText(/Captured Spoken Transcript/i)).toHaveValue(
      'Consistent sleep schedules strengthen memory retention',
    );

    // Stop BEFORE getUserMedia resolves
    await user.click(screen.getByRole('button', { name: /Stop & Review/i }));
    await act(async () => {
      resolveMic({
        getTracks: () => [{ stop: trackStop }],
      } as unknown as MediaStream);
      await micPromise;
    });
    expect(trackStop).toHaveBeenCalledTimes(1);
    expect(recorderStart).not.toHaveBeenCalled();

    // 2. WritingView timer resets cleanly when transitioning from empty prompts to a newly published prompt
    vi.useFakeTimers();
    try {
      const { rerender } = render(
        <WritingView
          prompts={[]}
          submissions={[]}
          classroomName="Test Lab"
          onSubmitWriting={vi.fn()}
        />,
      );
      act(() => {
        vi.advanceTimersByTime(15000);
      });
      const prompt = createInitialState().writingPrompts[0];
      rerender(
        <WritingView
          prompts={[prompt]}
          submissions={[]}
          classroomName="Test Lab"
          onSubmitWriting={vi.fn()}
        />,
      );
      expect(screen.getByTestId('writing-timer')).toHaveTextContent('Timer: 00:00');
    } finally {
      vi.useRealTimers();
    }
  });
});
