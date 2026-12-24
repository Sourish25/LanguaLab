import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ListeningDictationStudio } from '../components/ListeningDictationStudio';
import { SkillDetailView } from '../components/SkillDetailView';
import { DICTATION_LESSONS, DICTATION_TRACKS } from '../data/listeningDictation';
import { createInitialState } from '../data/seedBank';
import {
  buildEchoGapPrompt,
  buildHintSentence,
  evaluateDictation,
  evaluateEchoGaps,
  loadDictationProgress,
  recordDictationCompletion,
} from '../domain/listeningDictation';

describe('CLSL Echo Dictation engine and studio', () => {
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
  });

  it('tracks completed sentences, lessons, and consecutive-day streaks in localStorage', () => {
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
  });

  it('renders all 5 Echo tracks plus Video MCQ Lessons and filters by CEFR level', () => {
    const onStartVideo = vi.fn();
    render(
      <ListeningDictationStudio
        studentKey="STU-TEST"
        videoQuestionCount={24}
        onStartVideoMcq={onStartVideo}
      />,
    );

    expect(screen.getByRole('heading', { name: /Active Dictation Tracks/i })).toBeInTheDocument();
    for (const track of DICTATION_TRACKS) {
      expect(screen.getByRole('heading', { name: track.label })).toBeInTheDocument();
    }
    expect(screen.getByRole('heading', { name: /Video MCQ Lessons/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'C1-C2' }));
    expect(screen.getByRole('heading', { name: 'News & Global Briefs' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Academic & IELTS' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Short Stories' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Start Video Lessons/i }));
    expect(onStartVideo).toHaveBeenCalledTimes(1);
  });

  it('runs Type Mode (hint, paste guard, check, Ear Note), Echo Gap, and Shadow Read modes', () => {
    const firstLesson = DICTATION_LESSONS[0];
    const firstSentence = firstLesson.sentences[0];

    render(
      <ListeningDictationStudio
        studentKey="STU-ECHO"
        videoQuestionCount={10}
        onStartVideoMcq={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Open Short Stories/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /Start Lesson/i })[0]);
    expect(screen.getByRole('heading', { name: firstLesson.title })).toBeInTheDocument();

    // Hint reveals the first word progressively
    fireEvent.click(screen.getByRole('button', { name: /Hint \(Next Word\)/i }));
    expect(screen.getByLabelText(/Word slot hints/i).textContent).toContain('Last');

    // Paste guard blocks pasting cheats
    const input = screen.getByLabelText(/Type exactly what you hear/i);
    fireEvent.paste(input);
    expect(screen.getByText(/Paste is disabled for Echo Dictation/i)).toBeInTheDocument();

    // Exact typed answer scores 100% and reveals Ear Note
    fireEvent.change(input, { target: { value: firstSentence.text } });
    fireEvent.click(screen.getByRole('button', { name: /Check Answer/i }));
    expect(screen.getByText(/Exact match! Great ear./i)).toBeInTheDocument();
    expect(screen.getByLabelText(/CLSL Ear Note/i)).toBeInTheDocument();

    // Switch to Echo Gap mode and fill focus words
    fireEvent.click(screen.getByRole('tab', { name: /Echo Gap/i }));
    firstSentence.focusWords.forEach((word, idx) => {
      fireEvent.change(screen.getByLabelText(new RegExp(`Missing word ${idx + 1}`, 'i')), {
        target: { value: word },
      });
    });
    fireEvent.click(screen.getByRole('button', { name: /Check Gaps/i }));
    expect(screen.getByText(/focus words correct \(100%\)/i)).toBeInTheDocument();

    // Switch to Shadow Read mode and score typed echo fallback
    fireEvent.click(screen.getByRole('tab', { name: /Shadow Read/i }));
    fireEvent.change(screen.getByLabelText(/Your spoken echo/i), {
      target: { value: firstSentence.text },
    });
    fireEvent.click(screen.getByRole('button', { name: /Score Echo/i }));
    expect(screen.getByText(/Echo Accuracy:/i)).toBeInTheDocument();
  });

  it('embeds Echo Studio cleanly inside SkillDetailView Listening while keeping Practice Listening intact', () => {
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

    expect(screen.getByRole('heading', { name: /Active Dictation Tracks/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Practice Listening/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Topic Breakdown/i })).toBeInTheDocument();
  });
});
