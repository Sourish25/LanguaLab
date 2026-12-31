import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { SpeakingView } from '../components/SpeakingView';
import { WritingView } from '../components/WritingView';
import { createInitialState } from '../data/seedBank';
import { extractInsertedSlice, isClipboardLikeInsertion } from '../domain/antiAi';
import {
  DEMO_STUDENT_ID,
  DEMO_STUDENT_PASSWORD,
  DEMO_TEACHER_ID,
  DEMO_TEACHER_PASSWORD,
} from '../domain/accessIds';
import {
  recordSpeakingAttempt,
  recordWritingSubmission,
  scopeStateForStudent,
} from '../domain/actions';
import { loadWorkspaceState } from '../domain/storage';
import * as localAsr from '../domain/localAsr';
import {
  createLocalAsrStreamer,
  resampleTo16k,
} from '../domain/localAsr';
import {
  breakIntoSyllables,
  checkWritingWordLimit,
  countWords,
  evaluateSpeakingReadAloud,
  mergeTranscriptOverlap,
  validateWordLimitRange,
  validateWritingSubmission,
} from '../domain/writingSpeaking';

function expectNoEmDashesInUi() {
  expect(document.body.textContent ?? '').not.toContain('\u2014');
}

async function signInWithId(user: ReturnType<typeof userEvent.setup>, id: string) {
  const input = screen.getByLabelText(/^Access ID$/i);
  const pwInput = screen.getByLabelText(/^Password$/i);
  await user.clear(input);
  await user.type(input, id);
  await user.clear(pwInput);
  await user.type(
    pwInput,
    id.toUpperCase().startsWith('TCH-') ? DEMO_TEACHER_PASSWORD : DEMO_STUDENT_PASSWORD,
  );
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

    // Spoken digits ("7", "8", "21", "150", "1st") must match written number words ("seven", "eight", "twenty-one", "one hundred and fifty", "first")
    const evalSleepNumbers = evaluateSpeakingReadAloud(
      'When students rest for seven to eight hours each night.',
      'when students rest for 7 to 8 hours each night',
      10000,
    );
    expect(evalSleepNumbers.accuracyPercent).toBe(100);
    expect(evalSleepNumbers.matchedWordCount).toBe(10);
    expect(evalSleepNumbers.matchedTargetIndices).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);

    const evalReverseNumbers = evaluateSpeakingReadAloud(
      'Read for 20 minutes on the 1st and 23rd days with 1,000 students.',
      'read for twenty minutes on the first and twenty third days with one thousand students',
      15000,
    );
    expect(evalReverseNumbers.accuracyPercent).toBe(100);
    expect(evalReverseNumbers.matchedTargetIndices).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);

    // Adjacent separate unit numbers must remain distinct and prepositions "to" / "for" must not become digits
    const evalSeparateUnits = evaluateSpeakingReadAloud(
      'Count one two three for me.',
      'count 1 2 3 for me',
      6000,
    );
    expect(evalSeparateUnits.targetWords).toEqual(['count', '1', '2', '3', 'for', 'me']);
    expect(evalSeparateUnits.accuracyPercent).toBe(100);

    // Decimals, percentages, and spoken 4-digit years must normalize bidirectionally
    const evalDecimalsAndYears = evaluateSpeakingReadAloud(
      'In nineteen ninety-five, temperature rose by 3.5 degrees for fifty percent of regions.',
      'in 1995 temperature rose by three point five degrees for 50% of regions',
      14000,
    );
    expect(evalDecimalsAndYears.accuracyPercent).toBe(100);

    const evalDecimalWordsTarget = evaluateSpeakingReadAloud(
      'About three point five million students scored 50% higher.',
      'about 3.5 million students scored fifty percent higher',
      12000,
    );
    expect(evalDecimalWordsTarget.accuracyPercent).toBe(100);
  });

  it('rejects gibberish, digit-mash, single-letter spam, and invalid grammar in WritingView while accepting coherent essays', async () => {
    const gibberishText =
      'jerlogjoiejg oeirrjgio jgior jgioerhjgioheroigjrrqli;gjheoig heqrioh ol3hg li45h oi4hjg oirgio24hjgoiggm, knjrelgoerjlogjge ger erm gera ger dgas sda sa s gs g gr er erh h h g g g g g g g g g g g g g g g g g g g g g g g g g g g n i n i n n i n i n i n i n n i n i n n i n i n ga ga ga gab aggga agag aag a';
    const gibberishCheck = validateWritingSubmission(gibberishText, 60, 150);
    expect(gibberishCheck.valid).toBe(false);
    expect(gibberishCheck.message).toMatch(/unrecognized or gibberish/i);

    const repeatedWordCheck = validateWritingSubmission(
      'good good good good good good.',
      5,
      20,
      { isBulkInsertion: false },
    );
    expect(repeatedWordCheck.valid).toBe(false);
    expect(repeatedWordCheck.message).toMatch(/repeating the same word/i);

    const lowercaseICheck = validateWritingSubmission(
      'Today i read a great book at school.',
      5,
      20,
    );
    expect(lowercaseICheck.valid).toBe(false);
    expect(lowercaseICheck.message).toMatch(/Capitalize the pronoun "I"/i);

    const svAgreementCheck = validateWritingSubmission(
      'They is studying hard for the English exam.',
      5,
      20,
    );
    expect(svAgreementCheck.valid).toBe(false);
    expect(svAgreementCheck.message).toMatch(/subject-verb agreement/i);

    const duplicateWordCheck = validateWritingSubmission(
      'Students study in the the quiet library every morning.',
      5,
      20,
    );
    expect(duplicateWordCheck.valid).toBe(false);
    expect(duplicateWordCheck.message).toMatch(/repeated word "the the"/i);

    const validEssay = validateWritingSubmission(
      'Digital notifications frequently interrupt student focus during study sessions. Turning off phone alerts and scheduling quiet blocks helps learners retain more information.',
      15,
      60,
    );
    expect(validEssay.valid).toBe(true);

    // Legitimate English with hyphens, kn-/ps-/rh- words, contractions, and everyday prose must NOT be falsely rejected
    const validRichProse = validateWritingSubmission(
      "Time-management and long-term planning build self-confidence. The knight knocked quietly because psychology and rhetoric fascinated him, and you've seen how painting landscapes strengthens patience.",
      15,
      60,
    );
    expect(validRichProse.valid).toBe(true);

    // Additional grammar, capitalization, symbol spam, and repeated-sentence checks
    expect(validateWritingSubmission("Today i'm reading a helpful book at home.", 5, 20).valid).toBe(false);
    expect(validateWritingSubmission('Students read daily. reading builds strong focus.', 5, 20).valid).toBe(false);
    expect(validateWritingSubmission('I like to read books. I like to read books. I like to read books. I like to read books.', 10, 40).valid).toBe(false);
    expect(validateWritingSubmission('Students learn quickly. # $ % ^ & *', 5, 20).valid).toBe(false);
    expect(validateWritingSubmission("He don't read books in the evening.", 5, 20).valid).toBe(false);
    expect(validateWritingSubmission('She visited an university library yesterday afternoon.', 5, 20).valid).toBe(false);
    expect(validateWritingSubmission('Students should goes to the quiet library daily.', 5, 20).valid).toBe(false);

    // UI check in WritingView: gibberish submission is blocked and not recorded
    const onSubmitMock = vi.fn();
    const prompt = createInitialState().writingPrompts[0];
    const user = userEvent.setup({ delay: null });
    render(
      <WritingView
        prompts={[prompt]}
        submissions={[]}
        classroomName="Test Lab"
        initialPracticing
        onSubmitWriting={onSubmitMock}
      />,
    );

    const box = screen.getByLabelText(/Your Written Response/i);
    fireEvent.change(box, { target: { value: gibberishText } });
    await user.click(screen.getByRole('button', { name: /Submit Writing Response/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/unrecognized or gibberish/i);
    expect(onSubmitMock).not.toHaveBeenCalled();
  });

  it('detects mobile and desktop clipboard insertions silently without blocking normal typing or swipe', () => {
    expect(extractInsertedSlice('Hello ', 'Hello world')).toBe('world');
    expect(extractInsertedSlice('I went to the lib', 'I went to the library ')).toBe('rary ');
    expect(extractInsertedSlice('Hello world', 'Hello ')).toBe('');

    // Allowed: single-char typing, newline key, autocorrect, single-word swipe, undo/redo, delete
    expect(isClipboardLikeInsertion('', 'H', { inputType: 'insertText', insertedData: 'H' })).toBe(false);
    expect(isClipboardLikeInsertion('Hello', 'Hello\n', { inputType: 'insertLineBreak', insertedData: '\n' })).toBe(false);
    expect(isClipboardLikeInsertion('She is ', 'She is beautiful ', { inputType: 'insertText', insertedData: 'beautiful ' })).toBe(false);
    expect(isClipboardLikeInsertion('teh', 'the', { inputType: 'insertReplacementText', insertedData: 'the' })).toBe(false);
    expect(isClipboardLikeInsertion('abc def ghi', 'abc', { inputType: 'historyUndo' })).toBe(false);
    expect(isClipboardLikeInsertion('Delete all of this text', '')).toBe(false);

    // Blocked: explicit paste/drop events (even 1 word) + mobile clipboard chips (multi-word / newline / long token)
    expect(isClipboardLikeInsertion('', 'word', { inputType: 'insertFromPaste', insertedData: 'word' })).toBe(true);
    expect(isClipboardLikeInsertion('', 'word', { inputType: 'insertFromPasteAsQuotation', insertedData: 'word' })).toBe(true);
    expect(isClipboardLikeInsertion('', 'word', { inputType: 'insertFromDrop', insertedData: 'word' })).toBe(true);
    expect(isClipboardLikeInsertion('Hello ', 'Hello copied text', { inputType: 'insertText', insertedData: 'copied text' })).toBe(true);
    expect(isClipboardLikeInsertion('Line 1', 'Line 1\nLine 2', { inputType: 'insertText', insertedData: '\nLine 2' })).toBe(true);
    expect(isClipboardLikeInsertion('', 'https://example.com/long-copied-essay')).toBe(true);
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
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Maya' },
    }).nextState;

    const afterSpeak = recordSpeakingAttempt(afterWrite, {
      paragraph,
      spokenTranscript: 'Consistent sleep schedules',
      durationMs: 12000,
      recognitionUsed: true,
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Maya' },
    }).nextState;

    const stu1 = scopeStateForStudent(afterSpeak, DEMO_STUDENT_ID);
    const stu2 = scopeStateForStudent(afterSpeak, 'STU-00001-1-2');
    expect(stu1.writingSubmissions).toHaveLength(1);
    expect(stu1.speakingAttempts).toHaveLength(1);
    expect(stu2.writingSubmissions).toHaveLength(0);
    expect(stu2.speakingAttempts).toHaveLength(0);
  });

  it('removes Classroom 3-Section Assessments from Home, lets Teacher set Writing topic & word limit, and enforces limit for Student', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    await signInWithId(user, DEMO_TEACHER_ID);
    await user.click(
      within(screen.getByRole('navigation', { name: /Teacher workspace/i })).getByRole('button', {
        name: /^Set Questions$/i,
      }),
    );
    await user.click(screen.getByRole('button', { name: /Add Writing Question/i }));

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
    await signInWithId(user, DEMO_STUDENT_ID);

    expect(screen.queryByRole('heading', { name: /Classroom 3-Section Assessments/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Excluded for now:/i)).not.toBeInTheDocument();
    expectNoEmDashesInUi();

    await user.click(screen.getByRole('button', { name: /Open Writing/i }));
    expect(screen.getByRole('region', { name: /Writing analytics/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Writing Practice/i })).toBeInTheDocument();
    expect(screen.queryByText(/Original Typing Protected/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Your Written Response/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Your Writing Submissions/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Practice Writing$/i }));
    expect(screen.queryByText(/Original Typing Protected/i)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Urban Gardens in Schools' })).toBeInTheDocument();

    const responseBox = screen.getByLabelText(/Your Written Response/i);

    fireEvent.change(responseBox, { target: { value: 'Gardens help students' } });
    expect(screen.getByTestId('writing-word-count')).toHaveTextContent('Word Count: 3 / 5-10');
    await user.click(screen.getByRole('button', { name: /Submit Writing Response/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Add 2 more words/i);

    fireEvent.change(responseBox, {
      target: {
        value: 'One two three four five six seven eight nine ten eleven twelve',
      },
    });
    expect(screen.getByTestId('writing-word-count')).toHaveTextContent('Word Count: 12 / 5-10');
    await user.click(screen.getByRole('button', { name: /Submit Writing Response/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Reduce by 2 words/i);

    fireEvent.change(responseBox, {
      target: { value: 'School gardens teach biology through daily care.' },
    });
    expect(screen.getByTestId('writing-word-count')).toHaveTextContent('Word Count: 7 / 5-10');
    await user.click(screen.getByRole('button', { name: /Submit Writing Response/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Submitted "Urban Gardens in Schools" \(7 words/i);
    expect(screen.getByRole('heading', { name: /Your Writing Submissions \(1\)/i })).toBeInTheDocument();
    expectNoEmDashesInUi();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInWithId(user, DEMO_TEACHER_ID);
    await user.click(screen.getByRole('button', { name: /Question Bank/i }));
    await user.selectOptions(screen.getByLabelText(/^Skill:/i), 'writing');
    expect(screen.getByText(/Student Writing Submissions \(1\)/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Save Feedback/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Enter feedback before saving/i);
    fireEvent.change(screen.getByLabelText(/Feedback for Demo Student on Urban Gardens in Schools/i), {
      target: { value: 'Concise and clear sentence structure!' },
    });
    await user.click(screen.getByRole('button', { name: /Save Feedback/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Feedback saved for student/i);

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInWithId(user, DEMO_STUDENT_ID);
    await user.click(screen.getByRole('button', { name: /Open Writing/i }));
    await user.click(screen.getByRole('button', { name: /^Practice Writing$/i }));
    expect(screen.getByText(/Concise and clear sentence structure!/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInWithId(user, DEMO_TEACHER_ID);
    await user.click(screen.getByRole('button', { name: /Question Bank/i }));
    await user.selectOptions(screen.getByLabelText(/^Skill:/i), 'writing');
    const writingBankRegion = screen.getByRole('region', { name: /Classroom question bank table/i });
    expect(within(writingBankRegion).getByText((_, el) => el?.textContent === '3 Questions')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /Remove Topic/i })[0]);
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /^Remove Topic$/i }));
    expect(within(writingBankRegion).getByText((_, el) => el?.textContent === '2 Questions')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Student Writing Submissions \(1\)/i })).toBeInTheDocument();
  });

  it('lets Teacher set a Speaking paragraph and lets Student read aloud with live speech recognition and fallback', async () => {
    const user = userEvent.setup({ delay: null });

    let emitStreamUpdate: ((u: localAsr.LocalAsrStreamUpdate) => void) | null = null;
    const availSpy = vi.spyOn(localAsr, 'isLocalAsrAvailable').mockReturnValue(true);
    const readySpy = vi.spyOn(localAsr, 'isLocalAsrReady').mockReturnValue(true);
    vi.spyOn(localAsr, 'preloadLocalAsr').mockImplementation(() => undefined);
    vi.spyOn(localAsr, 'createLocalAsrStreamer').mockImplementation((opts) => {
      emitStreamUpdate = opts?.onUpdate ?? null;
      return {
        sessionId: 1,
        pushAudio: () => undefined,
        hasSpeech: () => true,
        getTranscript: () => 'Solar panels convert sunlight into clean electricity',
        flush: async () => 'Solar panels convert sunlight into clean electricity',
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

    render(<App />);

    await signInWithId(user, DEMO_TEACHER_ID);
    await user.click(
      within(screen.getByRole('navigation', { name: /Teacher workspace/i })).getByRole('button', {
        name: /^Set Questions$/i,
      }),
    );
    await user.click(screen.getByRole('button', { name: /Add Speaking Question/i }));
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
    await signInWithId(user, DEMO_STUDENT_ID);

    await user.click(screen.getByRole('button', { name: /Open Speaking/i }));
    expect(screen.getByRole('region', { name: /Speaking analytics/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Speaking Practice/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Start Reading Aloud/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Your Speaking Practice History/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Practice Speaking$/i }));
    expect(screen.getByRole('heading', { level: 2, name: 'Solar Power Basics' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Start Reading Aloud/i }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(emitStreamUpdate).not.toBeNull();
    act(() => {
      emitStreamUpdate?.({
        transcript: 'Solar panels convert sunlight into clean electricity',
        committedTranscript: 'Solar panels convert sunlight into clean electricity',
        liveTailTranscript: '',
        isCommitting: false,
        isBusy: false,
        committedSegmentCount: 1,
        pendingAudioMs: 0,
      });
    });

    await user.click(screen.getByRole('button', { name: /Stop & Review/i }));
    expect(screen.getByText(/100% \(7\/7\)/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Save Speaking Practice/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Saved speaking practice for "Solar Power Basics"/i);
    expect(screen.getByRole('heading', { name: /Your Speaking Practice History \(1\)/i })).toBeInTheDocument();

    availSpy.mockReturnValue(false);
    readySpy.mockReturnValue(false);
    await user.click(screen.getByRole('button', { name: /Read Aloud Again/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/TinyASR is not supported/i);
    await user.click(screen.getByRole('button', { name: /Stop & Review/i }));
    await user.click(screen.getByRole('button', { name: /Save Speaking Practice/i }));
    expect(screen.getByRole('heading', { name: /Your Speaking Practice History \(2\)/i })).toBeInTheDocument();
    expectNoEmDashesInUi();
    vi.restoreAllMocks();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInWithId(user, DEMO_TEACHER_ID);
    await user.click(screen.getByRole('button', { name: /Question Bank/i }));
    await user.selectOptions(screen.getByLabelText(/^Skill:/i), 'speaking');
    expect(screen.getByText(/Student Speaking Practice Logs \(2\)/i)).toBeInTheDocument();
    const fbInputs = screen.getAllByLabelText(/Feedback for Demo Student on Solar Power Basics/i);
    fireEvent.change(fbInputs[0], { target: { value: 'Excellent clear pronunciation!' } });
    await user.click(screen.getAllByRole('button', { name: /Save Feedback/i })[0]);
    expect(fbInputs[0]).toHaveValue('Excellent clear pronunciation!');
    expect(screen.getByRole('status')).toHaveTextContent(/Feedback saved for student/i);

    const speakingBankRegion = screen.getByRole('region', { name: /Classroom question bank table/i });
    expect(within(speakingBankRegion).getByText((_, el) => el?.textContent === '3 Questions')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /Remove Paragraph/i })[0]);
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /^Remove Paragraph$/i }));
    expect(within(speakingBankRegion).getByText((_, el) => el?.textContent === '2 Questions')).toBeInTheDocument();
  });

  it('prevents getUserMedia race after Stop and resets Writing timer on new prompt arrival', async () => {
    const user = userEvent.setup({ delay: null });
    vi.spyOn(localAsr, 'isLocalAsrAvailable').mockReturnValue(true);
    vi.spyOn(localAsr, 'isLocalAsrReady').mockReturnValue(true);
    vi.spyOn(localAsr, 'preloadLocalAsr').mockImplementation(() => undefined);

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

    await user.click(screen.getByRole('button', { name: /^Practice Speaking$/i }));
    await user.click(screen.getByRole('button', { name: /Start Reading Aloud/i }));
    await user.click(screen.getByRole('button', { name: /Stop & Review/i }));
    await act(async () => {
      resolveMic({
        getTracks: () => [{ stop: trackStop }],
      } as unknown as MediaStream);
      await micPromise;
    });
    expect(trackStop).toHaveBeenCalledTimes(1);
    expect(recorderStart).not.toHaveBeenCalled();
    vi.restoreAllMocks();

    vi.useFakeTimers();
    try {
      const { rerender } = render(
        <WritingView
          prompts={[]}
          submissions={[]}
          classroomName="Test Lab"
          initialPracticing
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
          initialPracticing
          onSubmitWriting={vi.fn()}
        />,
      );
      expect(screen.getByTestId('writing-timer')).toHaveTextContent('Timer: 00:00');
    } finally {
      vi.useRealTimers();
    }
  });

  it('updates Topic/Paragraph Overview counts under search and launches Practice on the matching visible item', async () => {
    const user = userEvent.setup({ delay: null });
    const seed = createInitialState();

    const { unmount } = render(
      <WritingView
        prompts={seed.writingPrompts}
        submissions={[]}
        classroomName="Test Lab"
        searchQuery="Reading"
        onSubmitWriting={vi.fn()}
      />,
    );
    const topicOverview = screen.getByRole('heading', { name: /Topic Overview/i }).closest('article') as HTMLElement;
    expect(within(topicOverview).getByText((_, el) => el?.textContent === '1 Prompt')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Practice Writing$/i }));
    expect(screen.getByRole('heading', { level: 2, name: /Benefits of Daily Reading Habits/i })).toBeInTheDocument();
    unmount();

    render(
      <SpeakingView
        paragraphs={seed.speakingParagraphs}
        attempts={[]}
        classroomName="Test Lab"
        searchQuery="Public Speaking"
        onSubmitSpeaking={vi.fn()}
      />,
    );
    const paragraphOverview = screen.getByRole('heading', { name: /Paragraph Overview/i }).closest('article') as HTMLElement;
    expect(within(paragraphOverview).getByText((_, el) => el?.textContent === '1 Passage')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Practice Speaking$/i }));
    expect(screen.getByRole('heading', { level: 2, name: /Confident Pacing: Public Speaking Clarity/i })).toBeInTheDocument();
  });

  it('scores pronunciation, detects phonetic near-matches, rescues alternatives, merges overlaps, and catches fillers/repeats', () => {
    // Overlap deduping across SpeechRecognition restarts
    expect(
      mergeTranscriptOverlap('Consistent sleep schedules strengthen', 'schedules strengthen memory retention'),
    ).toBe('Consistent sleep schedules strengthen memory retention');
    expect(
      mergeTranscriptOverlap('Read for seven hours', 'each night'),
    ).toBe('Read for seven hours each night');

    // Currency, ampersand, time, UK/US spelling, and "7" <-> "seven"
    const evalRich = evaluateSpeakingReadAloud(
      'Colour & organisation save $5 at 7:30 for seven students.',
      'color and organization save five dollars at seven thirty for 7 students',
      10000,
    );
    expect(evalRich.accuracyPercent).toBe(100);
    expect(evalRich.stuckWords).toHaveLength(0);
    expect(evalRich.pronunciationScore).toBeGreaterThanOrEqual(90);

    // Alternative hypothesis rescue when primary STT mishears "seven" as "heaven"
    const evalNoAlt = evaluateSpeakingReadAloud(
      'Rest for seven hours each night.',
      'rest for heaven hours each night',
      8000,
    );
    expect(evalNoAlt.accuracyPercent).toBeLessThan(100);
    const evalRescued = evaluateSpeakingReadAloud(
      'Rest for seven hours each night.',
      'rest for heaven hours each night',
      8000,
      { alternativeTranscripts: ['rest for 7 hours each night'] },
    );
    expect(evalRescued.accuracyPercent).toBe(100);
    expect(evalRescued.matchedWordCount).toBe(6);

    // Phonetic near-match ("redemption" vs "retention") and syllable coaching + fillers/repeats
    const evalCoach = evaluateSpeakingReadAloud(
      'Consistent sleep schedules strengthen memory retention.',
      'um consistent sleep sleep schedules strengthen memory retension',
      12000,
      { recognitionConfidence: 0.88, pauseCount: 2, longestPauseMs: 1800 },
    );
    expect(evalCoach.approxWordCount).toBeGreaterThanOrEqual(1);
    const retIssue = evalCoach.stuckWords.find((w) => w.word.toLowerCase() === 'retention');
    expect(retIssue?.status).toBe('approx');
    expect(retIssue?.heard).toBe('retension');
    expect(evalCoach.fillerWords).toContain('um');
    expect(evalCoach.repeatedWords).toContain('sleep');
    expect(evalCoach.fluencyScore).toBeLessThan(90);
    expect(evalCoach.pronunciationScore).not.toBeNull();
    expect(evalCoach.clarityScore).not.toBeNull();

    // Syllable helper returns readable chunks
    expect(breakIntoSyllables('vocabulary')).toContain('·');
    expect(breakIntoSyllables('retention')).toContain('·');
  });

  it('renders accent selector, pronunciation scorecard, and stuck words coach in SpeakingView', async () => {
    const user = userEvent.setup({ delay: null });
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
        getTranscript: () => 'um consistent sleep schedules strengthen memory retension',
        flush: async () => 'um consistent sleep schedules strengthen memory retension',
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

    const paragraph = createInitialState().speakingParagraphs[0];
    render(
      <SpeakingView
        paragraphs={[paragraph]}
        attempts={[]}
        classroomName="Test Lab"
        initialPracticing
        onSubmitSpeaking={vi.fn()}
      />,
    );

    const accentSelect = screen.getByLabelText(/Speech accent/i);
    await user.selectOptions(accentSelect, 'en-IN');
    await user.click(screen.getByRole('button', { name: /Start Reading Aloud/i }));
    await act(async () => {
      await Promise.resolve();
    });

    act(() => {
      emitStreamUpdate?.({
        transcript: 'um consistent sleep schedules strengthen memory retension',
        committedTranscript: 'um consistent sleep schedules strengthen memory retension',
        liveTailTranscript: '',
        isCommitting: false,
        isBusy: false,
        committedSegmentCount: 1,
        pendingAudioMs: 0,
      });
    });

    await user.click(screen.getByRole('button', { name: /Stop & Review/i }));
    expect(screen.getByLabelText(/Pronunciation and fluency evaluation/i)).toBeInTheDocument();
    expect(screen.getByText(/Where You Got Stuck/i)).toBeInTheDocument();
    expect(screen.getByText(/Fillers: 1/i)).toBeInTheDocument();
    expectNoEmDashesInUi();
    vi.restoreAllMocks();
  });

  it('unlocks the empty transcript box when local TinyASR is unavailable', async () => {
    const user = userEvent.setup({ delay: null });
    vi.spyOn(localAsr, 'isLocalAsrAvailable').mockReturnValue(false);
    vi.spyOn(localAsr, 'isLocalAsrReady').mockReturnValue(false);

    const paragraph = createInitialState().speakingParagraphs[0];
    render(
      <SpeakingView
        paragraphs={[paragraph]}
        attempts={[]}
        classroomName="Test Lab"
        initialPracticing
        onSubmitSpeaking={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Start Reading Aloud/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/TinyASR is not supported/i);

    await user.click(screen.getByRole('button', { name: /Stop & Review/i }));
    const box = screen.getByLabelText(/Spoken Transcript Check/i);
    expect(box).not.toHaveAttribute('readonly');
    expectNoEmDashesInUi();
    vi.restoreAllMocks();
  });

  it('merges 30s+ multi-segment overlaps cleanly and resamples 48kHz PCM without aliasing blowup', async () => {
    const sleepParagraph =
      'Consistent sleep schedules strengthen memory retention and sharpen morning focus. When students rest for seven to eight hours each night, the brain organizes newly learned vocabulary and prepares for complex problem solving.';

    // Multi-segment overlap stitching with casing, punctuation, number variants, fuzzy seam edge, and duplicate phrase
    const seg1 = 'Consistent sleep schedules strengthen memory retention';
    const seg2 = 'Memory retention, and sharpen morning focus. When students rest for 7 to 8 hours';
    const seg3 = 'seven to eight hours each night, the brain organizes newly';
    const seg4 = 'When students rest for 7 to 8 hours each night'; // duplicate 4+ word phrase already committed
    const seg5 = 'brain organizes newly learned vocabulary and prepares for complex problem solving.';

    let merged = '';
    for (const seg of [seg1, seg2, seg3, seg4, seg5]) {
      merged = mergeTranscriptOverlap(merged, seg);
    }
    const mergedEval = evaluateSpeakingReadAloud(sleepParagraph, merged, 34000);
    expect(mergedEval.accuracyPercent).toBe(100);
    expect(mergedEval.missedWordCount).toBe(0);
    expect(mergedEval.approxWordCount).toBe(0);
    expect(mergedEval.repeatedWords).toEqual([]);

    // 1-edge phonetic fuzzy seam on a 3+ word boundary
    expect(
      mergeTranscriptOverlap(
        'strengthen memory retention and sharpen',
        'retension and sharpen morning focus',
      ),
    ).toBe('strengthen memory retention and sharpen morning focus');

    // Empty and passthrough edge cases
    expect(resampleTo16k(new Float32Array(0), 48000)).toHaveLength(0);
    expect(resampleTo16k(new Float32Array([0.2, -0.2]), 0)).toHaveLength(0);
    const sameRate = new Float32Array([0.1, -0.3, 0.5]);
    expect(resampleTo16k(sameRate, 16000)).toEqual(sameRate);

    // 48kHz -> 16kHz anti-aliased resampling: preserve 1kHz speech band, heavily attenuate 12kHz alias tone
    const sr = 48000;
    const len = 4800; // 100ms
    const tone1k = new Float32Array(len);
    const tone12k = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      tone1k[i] = Math.sin((2 * Math.PI * 1000 * i) / sr);
      tone12k[i] = Math.sin((2 * Math.PI * 12000 * i) / sr);
    }
    const rms = (buf: Float32Array) => {
      // Skip small boundary window to measure steady-state filter response
      const start = Math.floor(buf.length * 0.15);
      const end = Math.ceil(buf.length * 0.85);
      let sum = 0;
      for (let i = start; i < end; i++) sum += buf[i] * buf[i];
      return Math.sqrt(sum / Math.max(1, end - start));
    };

    const out1k = resampleTo16k(tone1k, sr);
    const out12k = resampleTo16k(tone12k, sr);
    expect(out1k).toHaveLength(1600);
    expect(out12k).toHaveLength(1600);
    expect(out1k.every((v) => Number.isFinite(v) && Math.abs(v) <= 1.2)).toBe(true);
    expect(out12k.every((v) => Number.isFinite(v) && Math.abs(v) <= 1.2)).toBe(true);
    expect(rms(out1k)).toBeGreaterThan(0.6); // input RMS ~0.707
    expect(rms(out12k)).toBeLessThan(0.02); // >30dB attenuation above 7kHz prevents aliasing into speech band

    // Long 34s streaming session across pause commits + continuous >8.5s forced split stays bounded
    const commitScripts = [
      'Consistent sleep schedules strengthen memory retention',
      'memory retention and sharpen morning focus.',
      'When students rest for 7 to 8 hours each night,',
      'each night, the brain organizes newly learned vocabulary and prepares for complex problem solving.',
    ];
    let commitCallIdx = 0;
    const seenAudioLengths: number[] = [];
    const streamer = createLocalAsrStreamer({
      isReadyFn: () => true,
      pauseCommitMs: 520,
      maxSegmentMs: 8500,
      transcribeFn: async (audio, meta) => {
        seenAudioLengths.push(audio.length);
        if (meta.priority === 'preview') return '';
        const text = commitScripts[Math.min(commitCallIdx, commitScripts.length - 1)] ?? '';
        commitCallIdx += 1;
        return text;
      },
    });

    const pushToneMs = (ms: number, amp: number, freqHz = 220) => {
      const totalSamples = Math.round((sr * ms) / 1000);
      const chunk = 4096;
      let offset = 0;
      while (offset < totalSamples) {
        const count = Math.min(chunk, totalSamples - offset);
        const buf = new Float32Array(count);
        for (let i = 0; i < count; i++) {
          buf[i] = amp * Math.sin((2 * Math.PI * freqHz * (offset + i)) / sr);
        }
        streamer.pushAudio(buf, sr);
        offset += count;
      }
    };

    // 34s total: voiced phrase + pause + voiced phrase + pause + long 9.5s continuous read + trailing phrase
    pushToneMs(5000, 0.12);
    pushToneMs(700, 0.0);
    pushToneMs(5000, 0.12);
    pushToneMs(700, 0.0);
    pushToneMs(9500, 0.12); // triggers maxSegmentMs split with overlap
    pushToneMs(700, 0.0);
    pushToneMs(6000, 0.12);
    pushToneMs(700, 0.0);
    pushToneMs(5700, 0.12);

    expect(streamer.hasSpeech()).toBe(true);
    const finalTranscript = await streamer.flush();
    expect(seenAudioLengths.length).toBeGreaterThanOrEqual(4);
    expect(Math.max(...seenAudioLengths)).toBeLessThanOrEqual(16000 * 10);
    const streamEval = evaluateSpeakingReadAloud(sleepParagraph, finalTranscript, 34000);
    expect(streamEval.accuracyPercent).toBe(100);
    expect(streamEval.repeatedWords).toEqual([]);

    // abort() discards buffered audio and resolves empty
    const abortedStreamer = createLocalAsrStreamer({
      isReadyFn: () => true,
      transcribeFn: async () => 'should not persist',
    });
    const speechChunk = new Float32Array(4800).fill(0.1);
    abortedStreamer.pushAudio(speechChunk, sr);
    abortedStreamer.abort();
    expect(await abortedStreamer.flush()).toBe('');
  });

  it('rejects false-positive approx matches far ahead or on unrelated words while preserving retension near-match', () => {
    const sleepParagraph =
      'Consistent sleep schedules strengthen memory retention and sharpen morning focus. When students rest for seven to eight hours each night, the brain organizes newly learned vocabulary and prepares for complex problem solving.';

    // Partial reading with unrelated words ("papers", "repairs", "attention") must NOT trigger false approx hits
    const partialWithNoise = evaluateSpeakingReadAloud(
      sleepParagraph,
      'consistent sleep schedules strengthen memory attention and sharpen morning focus when students rest for 7 to 8 hours each night the brain papers repairs',
      24000,
      { isReading: true },
    );

    const statusOf = (word: string) =>
      partialWithNoise.wordEvaluations.find(
        (w) => w.raw.toLowerCase().replace(/[^a-z0-9]/g, '') === word,
      )?.status;

    expect(statusOf('students')).toBe('exact');
    expect(statusOf('rest')).toBe('exact');
    expect(statusOf('seven')).toBe('exact');
    expect(statusOf('eight')).toBe('exact');
    expect(statusOf('brain')).toBe('exact');
    expect(statusOf('retention')).not.toBe('approx');
    expect(statusOf('prepares')).not.toBe('approx');
    expect(partialWithNoise.stuckWords.some((s) => s.word.toLowerCase() === 'prepares' && s.status === 'approx')).toBe(false);

    // Legitimate near-match "retension" -> "retention" remains approx
    const nearMatch = evaluateSpeakingReadAloud(
      'Consistent sleep schedules strengthen memory retention.',
      'consistent sleep schedules strengthen memory retension',
      10000,
    );
    const retEval = nearMatch.wordEvaluations.find((w) => w.raw.toLowerCase().startsWith('retention'));
    expect(retEval?.status).toBe('approx');
    expect(retEval?.heard).toBe('retension');

    // Stopwords must not trigger approx against unrelated target words
    const stopwordEval = evaluateSpeakingReadAloud(
      'When students rest quietly.',
      'them students rest quietly',
      5000,
    );
    expect(stopwordEval.wordEvaluations[0].status).not.toBe('approx');
  });

  it('keeps unread words ahead of lastMatchedTargetIndex neutral during live isReading alignment', async () => {
    const sleepParagraph =
      'Consistent sleep schedules strengthen memory retention and sharpen morning focus. When students rest for seven to eight hours each night, the brain organizes newly learned vocabulary and prepares for complex problem solving.';

    // Unit check: isolated stray match ("solving") far ahead must NOT pull live frontier forward
    const liveEval = evaluateSpeakingReadAloud(
      sleepParagraph,
      'consistent sleep schedules strengthen memory solving',
      9000,
      { isReading: true },
    );
    expect(liveEval.lastMatchedTargetIndex).toBe(4); // "memory"
    expect(liveEval.activeWordIndex).toBe(5); // "retention"
    expect(liveEval.progressPercent).toBe(Math.round((5 / sleepParagraph.split(/\s+/).length) * 100));

    // Trailing approx check in live mode must not mark words far beyond frontier
    const farApprox = evaluateSpeakingReadAloud(
      sleepParagraph,
      'consistent sleep schedules strengthen memory retension prepar',
      9000,
      { isReading: true },
    );
    expect(farApprox.wordEvaluations.find((w) => w.raw === 'retention')?.status).toBe('approx');
    expect(farApprox.wordEvaluations.find((w) => w.raw === 'prepares')?.status).not.toBe('approx');

    // UI check in SpeakingView: words ahead of last matched word stay neutral during live TinyASR reading
    const user = userEvent.setup({ delay: null });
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
        getTranscript: () => 'Consistent sleep schedules strengthen memory solving',
        flush: async () => 'Consistent sleep schedules strengthen memory solving',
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
    const paragraph = createInitialState().speakingParagraphs[0];
    render(
      <SpeakingView
        paragraphs={[paragraph]}
        attempts={[]}
        classroomName="Test Lab"
        initialPracticing
        onSubmitSpeaking={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Start Reading Aloud/i }));
    await act(async () => {
      await Promise.resolve();
    });
    act(() => {
      emitStreamUpdate?.({
        transcript: 'Consistent sleep schedules strengthen memory solving',
        committedTranscript: 'Consistent sleep schedules strengthen memory solving',
        liveTailTranscript: '',
        isCommitting: false,
        isBusy: false,
        committedSegmentCount: 1,
        pendingAudioMs: 0,
      });
    });
    vi.restoreAllMocks();

    const passageBox = screen.getByLabelText(new RegExp(`Read-aloud paragraph: ${paragraph.title}`, 'i'));
    const tokenButtons = within(passageBox).getAllByRole('button');
    // Words 0..4 matched ("Consistent sleep schedules strengthen memory")
    for (let i = 0; i <= 4; i++) {
      expect(tokenButtons[i]).toHaveClass('is-exact');
    }
    // Index 5 ("retention") is the active cursor, neutral (not missed/approx)
    expect(tokenButtons[5]).toHaveClass('is-cursor');
    expect(tokenButtons[5]).not.toHaveClass('is-missed');
    expect(tokenButtons[5]).not.toHaveClass('is-approx');

    // All words ahead of cursor remain neutral (no premature missed/approx highlights)
    for (let i = 6; i < tokenButtons.length; i++) {
      expect(tokenButtons[i]).not.toHaveClass('is-missed');
      expect(tokenButtons[i]).not.toHaveClass('is-approx');
    }

    // After Stop & Review, full review statuses apply (including missed markers)
    await user.click(screen.getByRole('button', { name: /Stop & Review/i }));
    const reviewTokens = within(passageBox).getAllByRole('button');
    expect(reviewTokens[5]).toHaveClass('is-missed');
    expectNoEmDashesInUi();
  });
});
