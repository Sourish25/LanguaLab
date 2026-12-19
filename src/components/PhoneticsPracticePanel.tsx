import { useMemo, useState } from 'react';
import { WORD_OF_THE_DAY_BANK, type WordOfTheDayEntry } from '../data/wordOfTheDay';
import {
  loadPracticedWords,
  markWordPracticed,
} from '../domain/practicedWords';
import { playSound } from '../domain/soundFx';
import { ArrowLeftIcon, SoundOnIcon } from './Icons';
import { getPrimaryStressSyllableIndex, SyllableDisplay } from './SyllableDisplay';

export interface PhoneticsPracticePanelProps {
  onClose: () => void;
}

type PhoneticsQuestionKind = 'syllable-count' | 'stressed-syllable' | 'ipa';

interface PhoneticsQuestion {
  id: string;
  kind: PhoneticsQuestionKind;
  entry: WordOfTheDayEntry;
  prompt: string;
  options: string[];
  correctIndex: number;
}

const LETTERS = ['A', 'B', 'C', 'D'] as const;

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildChallengingIpaDistractors(correctIpa: string): string[] {
  const inner = correctIpa.replace(/^\/|\/$/g, '');
  const distractors = new Set<string>();

  // 1) Stress-shift distractor: move the primary stress mark `ˈ` to another syllable
  const parts = inner.split('.');
  if (parts.length >= 2) {
    const cleanParts = parts.map((p) => p.replace(/ˈ|ˌ/g, ''));
    const origStressIdx = parts.findIndex((p) => p.includes('ˈ'));
    const altIdx = origStressIdx === 0 ? 1 : 0;
    const shifted = cleanParts
      .map((p, i) => (i === altIdx ? `ˈ${p}` : p))
      .join('.');
    const shiftedIpa = `/${shifted}/`;
    if (shiftedIpa !== correctIpa) distractors.add(shiftedIpa);

    if (parts.length >= 3) {
      const altIdx2 = origStressIdx === parts.length - 1 ? parts.length - 2 : parts.length - 1;
      const shifted2 = `/${cleanParts
        .map((p, i) => (i === altIdx2 ? `ˈ${p}` : p))
        .join('.')}/`;
      if (shifted2 !== correctIpa) distractors.add(shifted2);
    }
  }

  // 2) Realistic vowel-swap distractors (keep identical word shape & syllable count)
  const vowelSwaps: Array<[string, string]> = [
    ['ɪ', 'iː'],
    ['iː', 'ɪ'],
    ['ɛ', 'æ'],
    ['æ', 'ɛ'],
    ['ə', 'ɪ'],
    ['ʌ', 'ɒ'],
    ['ɒ', 'ɔː'],
    ['ɔː', 'oʊ'],
    ['oʊ', 'aʊ'],
    ['eɪ', 'aɪ'],
    ['aɪ', 'eɪ'],
    ['uː', 'ʊ'],
    ['ʊ', 'uː'],
    ['ɜː', 'ɑː'],
  ];
  for (const [from, to] of vowelSwaps) {
    if (distractors.size >= 3) break;
    if (inner.includes(from)) {
      const variant = `/${inner.replace(from, to)}/`;
      if (variant !== correctIpa) distractors.add(variant);
    }
  }

  // 3) Subtle voicing/consonant minimal-pair fallback
  const consSwaps: Array<[string, string]> = [
    ['p', 'b'],
    ['t', 'd'],
    ['k', 'ɡ'],
    ['s', 'z'],
    ['f', 'v'],
    ['θ', 'ð'],
    ['n', 'm'],
  ];
  for (const [from, to] of consSwaps) {
    if (distractors.size >= 3) break;
    if (inner.includes(from)) {
      const variant = `/${inner.replace(from, to)}/`;
      if (variant !== correctIpa) distractors.add(variant);
    }
  }

  return Array.from(distractors).slice(0, 3);
}

function buildPhoneticsSession(count = 6): PhoneticsQuestion[] {
  const practiced = loadPracticedWords('phonetics');
  const multiSyllable = WORD_OF_THE_DAY_BANK.filter((w) => w.syllableCount >= 2);
  const fresh = multiSyllable.filter((w) => !practiced.has(w.word.toLowerCase()));
  const sourcePool = fresh.length >= count ? fresh : multiSyllable;
  const pool = shuffle(sourcePool).slice(0, count);
  const kinds: PhoneticsQuestionKind[] = ['syllable-count', 'stressed-syllable', 'ipa'];

  return pool.map((entry, idx) => {
    const kind = kinds[idx % kinds.length];

    if (kind === 'syllable-count') {
      const correct = entry.syllableCount;
      const distractors = new Set<number>([correct]);
      for (const delta of [1, -1, 2, -2, 3]) {
        const candidate = correct + delta;
        if (candidate >= 1 && candidate <= 7 && distractors.size < 4) {
          distractors.add(candidate);
        }
      }
      const vals = shuffle(Array.from(distractors));
      const options = vals.map((n) => `${n} ${n === 1 ? 'syllable' : 'syllables'}`);
      return {
        id: `ph-sc-${entry.word}-${idx}`,
        kind,
        entry,
        prompt: `How many syllables are in "${entry.word}"?`,
        options,
        correctIndex: vals.indexOf(correct),
      };
    }

    if (kind === 'stressed-syllable') {
      const parts = entry.syllables.split('·').map((s) => s.trim()).filter(Boolean);
      const stressIdx = getPrimaryStressSyllableIndex(entry);
      const correctLabel = `${parts[stressIdx]} (syllable #${stressIdx + 1})`;
      const candidateOptions = parts.map((p, i) => `${p} (syllable #${i + 1})`);

      const fillerPool = ['en', 'tion', 'ment', 'al', 'ize'];
      while (candidateOptions.length < 4) {
        const f = fillerPool[candidateOptions.length % fillerPool.length];
        candidateOptions.push(`${f} (syllable #${candidateOptions.length + 1})`);
      }

      const trimmed = candidateOptions.slice(0, 4);
      if (!trimmed.includes(correctLabel)) {
        trimmed[0] = correctLabel;
      }
      const options = shuffle(trimmed);
      return {
        id: `ph-st-${entry.word}-${idx}`,
        kind,
        entry,
        prompt: `Which syllable carries the primary stress in "${entry.syllables}"?`,
        options,
        correctIndex: options.indexOf(correctLabel),
      };
    }

    const hardDistractors = buildChallengingIpaDistractors(entry.phonetic);
    const ipaSet = new Set<string>([entry.phonetic, ...hardDistractors]);
    if (ipaSet.size < 4) {
      const sameSyllables = shuffle(
        WORD_OF_THE_DAY_BANK.filter((w) => w.syllableCount === entry.syllableCount),
      );
      for (const o of sameSyllables) {
        if (ipaSet.size >= 4) break;
        if (o.phonetic !== entry.phonetic) ipaSet.add(o.phonetic);
      }
    }
    const options = shuffle(Array.from(ipaSet));
    return {
      id: `ph-ipa-${entry.word}-${idx}`,
      kind,
      entry,
      prompt: `What is the correct IPA transcription for "${entry.word}"?`,
      options,
      correctIndex: options.indexOf(entry.phonetic),
    };
  });
}

const KIND_LABELS: Record<PhoneticsQuestionKind, string> = {
  'syllable-count': 'Syllable Count',
  'stressed-syllable': 'Primary Stress',
  ipa: 'IPA Transcription',
};

export function PhoneticsPracticePanel({ onClose }: PhoneticsPracticePanelProps) {
  const [sessionSeed, setSessionSeed] = useState(0);
  const questions = useMemo(() => buildPhoneticsSession(6), [sessionSeed]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [finished, setFinished] = useState(false);

  const current = questions[currentIndex];

  const handleListen = (word: string) => {
    playSound('click');
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(word);
        utter.lang = 'en-US';
        utter.rate = 0.88;
        window.speechSynthesis.speak(utter);
      }
    } catch {
      // ignore TTS errors
    }
  };

  const handleNext = () => {
    if (selected === null) return;
    playSound('click');
    const nextAnswers = [...answers, selected];
    setAnswers(nextAnswers);
    setSelected(null);
    if (currentIndex >= questions.length - 1) {
      for (const q of questions) {
        markWordPracticed('phonetics', q.entry.word);
      }
      setFinished(true);
    } else {
      setCurrentIndex((prev) => prev + 1);
    }
  };

  const handleRestart = () => {
    playSound('start');
    setSessionSeed((s) => s + 1);
    setCurrentIndex(0);
    setSelected(null);
    setAnswers([]);
    setFinished(false);
  };

  const correctCount = answers.reduce(
    (sum, pick, idx) => sum + (pick === questions[idx]?.correctIndex ? 1 : 0),
    0,
  );

  return (
    <section
      className="bento-card stack-md"
      aria-labelledby="phonetics-practice-heading"
      data-testid="phonetics-practice-panel"
      style={{
        borderColor: 'rgba(184, 242, 90, 0.35)',
        background:
          'radial-gradient(circle at 100% 0%, rgba(184, 242, 90, 0.08), transparent 55%), rgba(16, 18, 16, 0.92)',
      }}
    >
      <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span className="status-tag status-tag-passed">Phonetics Drill</span>
          <h2 id="phonetics-practice-heading" style={{ margin: '6px 0 0', fontSize: '1.25rem' }}>
            Practice Phonetics
          </h2>
          <p className="muted-copy" style={{ fontSize: '0.84rem', margin: '4px 0 0' }}>
            Test syllable counts, primary stressed syllables, and IPA transcriptions.
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
          <ArrowLeftIcon size={15} />
          <span>Back to Speaking</span>
        </button>
      </div>

      {!finished && current ? (
        <div className="stack-md">
          <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
            <span className="battle-format-badge">{KIND_LABELS[current.kind]}</span>
            <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleListen(current.entry.word)}
              >
                <SoundOnIcon size={14} />
                <span>Hear Word</span>
              </button>
              <span className="battle-q-counter">
                Question {currentIndex + 1} of {questions.length}
              </span>
            </div>
          </div>

          <h3 style={{ margin: 0, fontSize: '1.14rem' }}>{current.prompt}</h3>

          <fieldset className="mcq-fieldset battle-mcq-fieldset">
            <legend className="visually-hidden">Select your answer</legend>
            {current.options.map((opt, idx) => {
              const checked = selected === idx;
              return (
                <label
                  key={opt}
                  className={`mcq-option-label battle-mcq-option${checked ? ' is-selected' : ''}`}
                >
                  <input
                    type="radio"
                    name={`phonetics-q-${currentIndex}`}
                    checked={checked}
                    onChange={() => {
                      playSound('select');
                      setSelected(idx);
                    }}
                  />
                  <span className="battle-option-badge">{LETTERS[idx]}</span>
                  <span
                    className="battle-option-text"
                    style={current.kind === 'ipa' ? { fontFamily: 'var(--font-mono)' } : undefined}
                  >
                    {opt}
                  </span>
                </label>
              );
            })}
          </fieldset>

          <div className="row-between" style={{ flexWrap: 'wrap', gap: '10px' }}>
            <span className="muted-copy" style={{ fontSize: '0.82rem' }}>
              Results and stressed syllables reveal after finishing.
            </span>
            <button
              type="button"
              className="btn btn-primary"
              disabled={selected === null}
              onClick={handleNext}
            >
              {currentIndex >= questions.length - 1 ? 'Finish Drill' : 'Next Question'}
            </button>
          </div>
        </div>
      ) : (
        <div className="stack-md">
          <div className="row-between" style={{ flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.2rem' }}>
                Score: {correctCount}/{questions.length} ({Math.round((correctCount / questions.length) * 100)}%)
              </h3>
              <p className="muted-copy" style={{ fontSize: '0.84rem', margin: '4px 0 0' }}>
                Primary stressed syllables are highlighted in red below.
              </p>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleRestart}>
              Practice New Set
            </button>
          </div>

          <div className="battle-review-list">
            {questions.map((q, idx) => {
              const pick = answers[idx] ?? -1;
              const isCorrect = pick === q.correctIndex;
              return (
                <div
                  key={q.id}
                  className={`battle-review-item ${isCorrect ? 'is-correct' : 'is-wrong'}`}
                >
                  <div className="battle-review-head">
                    <span className="battle-q-counter">Q{idx + 1}</span>
                    <span className={`status-tag ${isCorrect ? 'status-tag-passed' : 'status-tag-blocked'}`}>
                      {isCorrect ? 'Correct' : 'Incorrect'}
                    </span>
                    <span className="battle-format-badge">{KIND_LABELS[q.kind]}</span>
                  </div>
                  <p className="battle-review-prompt">{q.prompt}</p>
                  <div className="battle-review-answers">
                    <div>
                      <span className="muted-copy">Your answer: </span>
                      <strong>{pick >= 0 ? q.options[pick] : 'Skipped'}</strong>
                    </div>
                    <div>
                      <span className="muted-copy">Correct: </span>
                      <strong className="battle-correct-text">{q.options[q.correctIndex]}</strong>
                    </div>
                    <div>
                      <span className="muted-copy">Breakdown: </span>
                      <strong>
                        <SyllableDisplay entry={q.entry} /> · {q.entry.phonetic}
                      </strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
