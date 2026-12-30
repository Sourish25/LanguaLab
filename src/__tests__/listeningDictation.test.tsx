import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ListeningAudioAuthorPanel } from '../components/ListeningAudioAuthorPanel';
import { ListeningDictationStudio } from '../components/ListeningDictationStudio';
import { SkillDetailView } from '../components/SkillDetailView';
import { DICTATION_LESSONS, DICTATION_TRACKS } from '../data/listeningDictation';
import { createInitialState } from '../data/seedBank';
import {
  assignSpeakerVoices,
  estimateLessonDurationSeconds,
  getPauseAfterTurnMs,
  getTurnProsody,
  parseWrittenScriptToSentences,
} from '../domain/listeningAudio';
import {
  buildEchoGapPrompt,
  buildHintSentence,
  evaluateComprehensionAnswers,
  evaluateDictation,
  evaluateEchoGaps,
  getNextPlaybackSpeed,
  loadDictationProgress,
  recordDictationCompletion,
} from '../domain/listeningDictation';

describe('CLSL Listening Studio engine and UI', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('evaluates dictation word-by-word, builds progressive hints, and grades Echo Gap blanks', () => {
    const exact = evaluateDictation(
      'Last Monday I woke up early.',
      'last monday i woke up early',
    );
    expect(exact.exactMatch).toBe(true);
    expect(exact.accuracyPercent).toBe(100);

    const partial = evaluateDictation(
      'The streets were quiet.',
      'The strets were',
    );
    expect(partial.exactMatch).toBe(false);
    expect(partial.matchedCount).toBe(2);
    expect(partial.diff[1].status).toBe('close');
    expect(partial.diff[3].status).toBe('missing');

    const hints0 = buildHintSentence('I woke up early.', 0);
    expect(hints0[0]).toMatch(/^_+$/);
    const hints2 = buildHintSentence('I woke up early.', 2);
    expect(hints2[0]).toBe('I');
    expect(hints2[1]).toBe('woke');
    expect(hints2[2]).toMatch(/^_+$/);

    const gap = buildEchoGapPrompt('Please leave the heavy bag near the seat.', ['leave', 'seat']);
    expect(gap.answers).toEqual(['leave', 'seat']);
    const graded = evaluateEchoGaps(gap.answers, ['LEAVE', 'sit']);
    expect(graded.correctCount).toBe(1);
    expect(graded.accuracyPercent).toBe(50);
    expect(graded.allCorrect).toBe(false);

    // British and American variants both grade as exact matches
    const ukUsDictation = evaluateDictation(
      'We organised the theatre programme and checked the colour.',
      'We organized the theater program and checked the color.',
    );
    expect(ukUsDictation.exactMatch).toBe(true);
    expect(ukUsDictation.accuracyPercent).toBe(100);

    const ukUsGaps = evaluateEchoGaps(
      ['behaviour', 'cancelled', 'learnt'],
      ['behavior', 'canceled', 'learned'],
    );
    expect(ukUsGaps.allCorrect).toBe(true);
    expect(ukUsGaps.accuracyPercent).toBe(100);

    // Single speed button cycle helper
    expect(getNextPlaybackSpeed(0.75)).toBe(0.9);
    expect(getNextPlaybackSpeed(0.9)).toBe(1);
    expect(getNextPlaybackSpeed(1)).toBe(1.15);
    expect(getNextPlaybackSpeed(1.15)).toBe(0.75);
  });

  it('prefers natural voices, separates dialogue speakers, and tunes prosody and pauses', () => {
    const voices = [
      { name: 'eSpeak en-gb', lang: 'en-GB', localService: true },
      { name: 'Microsoft Libby Online (Natural)', lang: 'en-GB', localService: false },
      { name: 'Microsoft Ryan Online (Natural)', lang: 'en-GB', localService: false },
      { name: 'Google US English', lang: 'en-US', localService: false },
    ];
    const map = assignSpeakerVoices(
      [{ speaker: 'Maya' }, { speaker: 'Devon' }],
      'en-GB',
      voices,
    );
    expect(map.get('Maya')?.voice?.name).toContain('Libby');
    expect(map.get('Devon')?.voice?.name).toContain('Ryan');

    const questionProsody = getTurnProsody('Are you free tomorrow?', { pitch: 1, rateFactor: 0.98 }, 1, false);
    const statementProsody = getTurnProsody('Yes, see you then.', { pitch: 1, rateFactor: 0.98 }, 1, true);
    expect(questionProsody.pitch).toBeGreaterThan(statementProsody.pitch);
    expect(getPauseAfterTurnMs('Maya', 'Devon')).toBeGreaterThan(getPauseAfterTurnMs('Maya', 'Maya'));
  });

  it('tracks completed sentences, lessons, comprehension checks, and streaks in localStorage', () => {
    const day1 = new Date('2026-12-20T10:00:00.000Z');
    const day2 = new Date('2026-12-21T10:00:00.000Z');
    const lessonIds = ['s1', 's2'];

    recordDictationCompletion('STU-1', {
      sentenceId: 's1',
      lessonId: 'l1',
      lessonSentenceIds: lessonIds,
      accuracyPercent: 90,
      wordsDecoded: 6,
      now: day1,
    });
    let prog = loadDictationProgress('STU-1');
    expect(prog.streakDays).toBe(1);
    expect(prog.completedSentenceIds).toEqual(['s1']);
    expect(prog.completedLessonIds).toEqual([]);

    recordDictationCompletion('STU-1', {
      sentenceId: 's2',
      lessonId: 'l1',
      lessonSentenceIds: lessonIds,
      accuracyPercent: 100,
      wordsDecoded: 8,
      now: day2,
    });
    prog = loadDictationProgress('STU-1');
    expect(prog.streakDays).toBe(2);
    expect(prog.completedLessonIds).toEqual(['l1']);
    expect(prog.totalWordsDecoded).toBe(14);

    const quizScore = evaluateComprehensionAnswers(
      [
        { id: 'q1', correctIndex: 1 },
        { id: 'q2', correctIndex: 0 },
      ],
      { q1: 1, q2: 2 },
    );
    expect(quizScore.allAnswered).toBe(true);
    expect(quizScore.correctCount).toBe(1);
    expect(quizScore.accuracyPercent).toBe(50);
  });

  it('renders all 5 listening tracks without Video MCQ Lessons and filters by Foundational/Independent/Proficient', () => {
    render(
      <ListeningDictationStudio
        studentKey="STU-TEST"
      />,
    );

    expect(screen.getByRole('heading', { name: /Active Listening Tracks/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Foundational' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Independent' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Proficient' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'A1-A2' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'B1-B2' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'C1-C2' })).not.toBeInTheDocument();

    for (const track of DICTATION_TRACKS) {
      expect(screen.getByRole('heading', { name: track.label })).toBeInTheDocument();
    }
    expect(screen.queryByRole('heading', { name: /Video MCQ Lessons/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Proficient' }));
    expect(screen.getByRole('heading', { name: 'News & Global Briefs' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Academic & Lectures' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Short Stories' })).not.toBeInTheDocument();
  });

  it('plays full audio with a single speed toggle, keeps accent selector, and runs Comprehension, Echo Gap, Dictation Type, and Shadow Read', () => {
    const firstLesson = DICTATION_LESSONS[0];
    const fullText = firstLesson.sentences.map((s) => s.text).join(' ');

    render(
      <ListeningDictationStudio
        studentKey="STU-ECHO"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Open Short Stories/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /Start Listening/i })[0]);
    expect(screen.getByRole('heading', { name: firstLesson.title })).toBeInTheDocument();
    expect(screen.getByText(/Before You Listen: Key Phrases/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Play Full Audio/i })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /Audio playback progress/i })).toBeInTheDocument();
    expect(screen.getByText(/Apache-2\.0/i)).toBeInTheDocument();
    expect(screen.queryByText(/Sentence 1 of/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Slow 0\.7x/i })).not.toBeInTheDocument();

    // Single cycling playback speed button
    const speedBtn = screen.getByRole('button', { name: /Change playback speed \(currently 1x\)/i });
    fireEvent.click(speedBtn);
    expect(screen.getByRole('button', { name: /Change playback speed \(currently 1\.15x\)/i })).toBeInTheDocument();

    // Accent switcher stays intact (and switches from lesson default UK to US cleanly)
    const accentSelect = screen.getByLabelText(/Select speaker accent/i) as HTMLSelectElement;
    expect(accentSelect).toBeInTheDocument();
    fireEvent.change(accentSelect, { target: { value: 'en-US' } });
    expect(accentSelect.value).toBe('en-US');

    // Comprehension check works end-to-end
    for (const q of firstLesson.comprehension) {
      const escaped = q.options[q.correctIndex].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      fireEvent.click(screen.getByRole('button', { name: new RegExp(escaped) }));
    }
    fireEvent.click(screen.getByRole('button', { name: /Check Answers/i }));
    expect(screen.getByText(new RegExp(`Comprehension Score: ${firstLesson.comprehension.length}/${firstLesson.comprehension.length} \\(100%\\)`, 'i'))).toBeInTheDocument();

    // Transcript & Ear Notes toggle cleanly
    fireEvent.click(screen.getByRole('button', { name: /Show Transcript/i }));
    expect(screen.getByText(firstLesson.sentences[0].text)).toBeInTheDocument();
    expect(screen.getAllByText(/Ear Note:/i).length).toBe(firstLesson.sentences.length);

    // Switch to Dictation Type mode: hint, paste guard, full-passage check
    fireEvent.click(screen.getByRole('tab', { name: /Dictation Type/i }));
    fireEvent.click(screen.getByRole('button', { name: /Hint \(\+3 Words\)/i }));
    expect(screen.getByLabelText(/Word slot hints/i).textContent).toContain('Last');
    const input = screen.getByLabelText(/Listen to the full audio and type what you hear/i);
    fireEvent.paste(input);
    expect(screen.getByText(/Paste is disabled in Listening exercises/i)).toBeInTheDocument();
    fireEvent.change(input, { target: { value: fullText } });
    fireEvent.click(screen.getByRole('button', { name: /Check Answer/i }));
    expect(screen.getByText(/Exact match! Great ear./i)).toBeInTheDocument();

    // Switch to Echo Gap mode: full passage blanks graded cleanly
    fireEvent.click(screen.getByRole('tab', { name: /Echo Gap/i }));
    const allGapAnswers = firstLesson.sentences.flatMap((s) =>
      buildEchoGapPrompt(s.text, s.focusWords).answers,
    );
    allGapAnswers.forEach((word, idx) => {
      fireEvent.change(screen.getByLabelText(new RegExp(`^Missing word ${idx + 1}$`, 'i')), {
        target: { value: word },
      });
    });
    fireEvent.click(screen.getByRole('button', { name: /Check Gaps/i }));
    expect(screen.getByText(/focus words correct \(100%\)/i)).toBeInTheDocument();

    // Switch to Shadow Read mode and score typed echo fallback
    fireEvent.click(screen.getByRole('tab', { name: /Shadow Read/i }));
    fireEvent.change(screen.getByLabelText(/Your spoken echo/i), {
      target: { value: fullText },
    });
    fireEvent.click(screen.getByRole('button', { name: /Score Echo/i }));
    expect(screen.getByText(/Echo Accuracy:/i)).toBeInTheDocument();
  });

  it('keeps all built-in lessons with valid durations, distinct core voice profiles, 10 Movies scenes, and Apache-2.0 MP3 audio metadata', () => {
    const coreLessons = DICTATION_LESSONS.filter((l) => l.trackId !== 'movies');
    const movieLessons = DICTATION_LESSONS.filter((l) => l.trackId === 'movies');
    expect(movieLessons).toHaveLength(10);

    const coreProfiles = new Set(coreLessons.map((l) => l.voiceProfileId));
    expect(coreProfiles.size).toBe(coreLessons.length);

    for (const lesson of coreLessons) {
      const sec = estimateLessonDurationSeconds(lesson.sentences, 1);
      expect(sec, `${lesson.id} estimated ${sec}s`).toBeGreaterThanOrEqual(75);
      expect(sec, `${lesson.id} estimated ${sec}s`).toBeLessThanOrEqual(300);
      expect(lesson.audioUrl).toBe(`/audio/listening/${lesson.id}.mp3`);
      expect(lesson.audioLicense).toContain('Apache-2.0');
      expect(lesson.audioVoices?.length).toBeGreaterThan(0);
    }

    for (const movie of movieLessons) {
      const sec = estimateLessonDurationSeconds(movie.sentences, 1);
      expect(sec, `${movie.id} estimated ${sec}s`).toBeGreaterThanOrEqual(30);
      expect(sec, `${movie.id} estimated ${sec}s`).toBeLessThanOrEqual(120);
      expect(movie.audioUrl).toBe(`/audio/listening/${movie.id}.mp3`);
      expect(movie.audioLicense).toContain('Apache-2.0');
      expect(movie.audioVoices?.length).toBeGreaterThanOrEqual(2);
    }

    const parsed = parseWrittenScriptToSentences(
      'Maya: Good morning, could I book a room for Friday?\nDevon: Sure, room four is open at ten fifteen.',
      't1',
    );
    expect(parsed).toHaveLength(2);
    expect(parsed[0].speaker).toBe('Maya');
    expect(parsed[1].speaker).toBe('Devon');
    expect(parsed[0].focusWords.length).toBeGreaterThan(0);

    const voices = [
      { name: 'Voice One Natural', lang: 'en-GB', localService: false },
      { name: 'Voice Two Natural', lang: 'en-GB', localService: false },
      { name: 'Voice Three Natural', lang: 'en-GB', localService: false },
    ];
    const vA = assignSpeakerVoices([{ speaker: 'Narrator' }], 'en-GB', voices, { voiceProfileId: 'uk-warm' });
    const vB = assignSpeakerVoices([{ speaker: 'Narrator' }], 'en-GB', voices, { voiceProfileId: 'uk-host' });
    expect(vA.get('Narrator')?.voice?.name).not.toBe(vB.get('Narrator')?.voice?.name);
  });

  it('allows a teacher to convert a written script into an audio lesson scoped only to their students', () => {
    const teacherView = render(
      <ListeningAudioAuthorPanel
        isAdminMode={false}
        teacherId="TCH-00001-1"
        teacherName="Prof. Nair"
      />,
    );

    fireEvent.change(screen.getByLabelText(/Audio Lesson Title/i), {
      target: { value: 'Clinic Appointment Call' },
    });
    fireEvent.change(screen.getByLabelText(/Written Script \(Required\)/i), {
      target: {
        value:
          'Patient: Good morning, I need to reschedule my Friday check-up.\nReceptionist: No problem, we have an opening next Monday morning at nine thirty.',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /\+ Add Comprehension MCQ/i }));
    fireEvent.change(screen.getByLabelText(/Audio question 1 prompt/i), {
      target: { value: 'When is the new opening?' },
    });
    fireEvent.change(screen.getByLabelText(/Audio question 1 option A/i), { target: { value: 'Monday at nine thirty' } });
    fireEvent.change(screen.getByLabelText(/Audio question 1 option B/i), { target: { value: 'Friday at noon' } });
    fireEvent.change(screen.getByLabelText(/Audio question 1 option C/i), { target: { value: 'Wednesday evening' } });
    fireEvent.change(screen.getByLabelText(/Audio question 1 option D/i), { target: { value: 'Saturday morning' } });
    fireEvent.click(screen.getByRole('button', { name: /Publish Audio Lesson/i }));

    expect(screen.getByRole('status')).toHaveTextContent(/Published "Clinic Appointment Call"/i);
    teacherView.unmount();

    // Assigned student sees the teacher-authored lesson
    const studentView = render(
      <ListeningDictationStudio
        studentKey="STU-1"
        studentTeacherId="TCH-00001-1"
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Open Conversations/i }));
    expect(screen.getByRole('heading', { name: 'Clinic Appointment Call' })).toBeInTheDocument();
    expect(screen.getByText(/Prof\. Nair/i)).toBeInTheDocument();
    studentView.unmount();

    // Student under another teacher does NOT see it
    render(
      <ListeningDictationStudio
        studentKey="STU-2"
        studentTeacherId="TCH-00001-2"
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Open Conversations/i }));
    expect(screen.queryByRole('heading', { name: 'Clinic Appointment Call' })).not.toBeInTheDocument();
  });

  it('embeds Listening Studio cleanly inside SkillDetailView Listening while keeping Practice Listening intact', () => {
    const state = createInitialState();
    render(
      <SkillDetailView
        state={state}
        skill="listening"
        studentKey="STU-00001-1-1"
        onBackToHome={vi.fn()}
        onStartProgressivePractice={vi.fn()}
        onStartSkillMistakeClearance={vi.fn()}
        onPracticeTopic={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: /Active Listening Tracks/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Practice Listening/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Topic Breakdown/i })).toBeInTheDocument();
  });
});
