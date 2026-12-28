import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildLearnPhoneticsQuiz,
  getCambridgePronunciationUrl,
  IPA_SOUND_CARDS,
  lookupPhoneticsEntry,
  PHONETICS_SPOTLIGHT_ENTRIES,
  type IpaGroup,
  type PhoneticsDifficulty,
  type PhoneticsQuizFocus,
  type PhoneticsQuizItem,
} from '../data/phoneticsStudio';
import { playSound } from '../domain/soundFx';
import { evaluateSpeakingReadAloud } from '../domain/writingSpeaking';
import { ArrowLeftIcon, SoundOnIcon, SpeakingIcon } from './Icons';

export interface LearnPhoneticsStudioProps {
  onClose: () => void;
}

type StudioTab = 'lookup' | 'sounds' | 'quiz';

interface SpeechRecLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { results: ArrayLike<{ 0?: { transcript?: string } }> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechCtor(): (new () => SpeechRecLike) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecLike;
    webkitSpeechRecognition?: new () => SpeechRecLike;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function speakWord(text: string, lang: 'en-GB' | 'en-US', rate: number): void {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang;
    utter.rate = rate;
    const voices = window.speechSynthesis.getVoices?.() ?? [];
    const exactVoice = voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase());
    const prefixVoice = voices.find((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
    if (exactVoice || prefixVoice) {
      utter.voice = exactVoice ?? prefixVoice ?? null;
    }
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech synthesis errors on restricted environments.
  }
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function LearnPhoneticsStudio({ onClose }: LearnPhoneticsStudioProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>('lookup');

  // Lookup + Pronunciation Practice state
  const [queryInput, setQueryInput] = useState('dictionary');
  const [activeWordQuery, setActiveWordQuery] = useState('dictionary');
  const [judgeTarget, setJudgeTarget] = useState<'word' | 'sentence'>('word');
  const [spokenText, setSpokenText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [durationMs, setDurationMs] = useState(0);
  const startRef = useRef<number>(Date.now());
  const recRef = useRef<SpeechRecLike | null>(null);

  // IPA Sound Lab state
  const [soundGroup, setSoundGroup] = useState<'all' | IpaGroup>('all');
  const [selectedSoundId, setSelectedSoundId] = useState<string>(IPA_SOUND_CARDS[0].id);

  // Quiz state
  const [quizFocus, setQuizFocus] = useState<PhoneticsQuizFocus>('mixed');
  const [quizDifficulty, setQuizDifficulty] = useState<'all' | PhoneticsDifficulty>('all');
  const [quizSeed, setQuizSeed] = useState(0);
  const [quizItemsOverride, setQuizItemsOverride] = useState<PhoneticsQuizItem[] | null>(null);
  const [quizIndex, setQuizIndex] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [checkedAnswer, setCheckedAnswer] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState<number[]>([]);
  const [quizFinished, setQuizFinished] = useState(false);

  useEffect(() => {
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
    };
  }, []);

  const entry = useMemo(() => lookupPhoneticsEntry(activeWordQuery), [activeWordQuery]);
  const targetPhrase =
    judgeTarget === 'word' || entry.source === 'custom' ? entry.word : entry.example;

  const evaluation = useMemo(() => {
    if (!spokenText.trim()) return null;
    return evaluateSpeakingReadAloud(targetPhrase, spokenText, Math.max(800, durationMs));
  }, [targetPhrase, spokenText, durationMs]);

  const verdict =
    evaluation && evaluation.accuracyPercent !== null
      ? evaluation.accuracyPercent >= 85
        ? { label: 'Clear & Accurate', cls: 'status-tag-passed' }
        : evaluation.accuracyPercent >= 50
          ? { label: 'Getting Close - Try Again', cls: 'status-tag-neutral' }
          : { label: 'Listen Slow & Retry', cls: 'status-tag-blocked' }
      : null;

  const visibleSounds = useMemo(
    () =>
      soundGroup === 'all'
        ? IPA_SOUND_CARDS
        : IPA_SOUND_CARDS.filter((s) => s.group === soundGroup),
    [soundGroup],
  );
  const selectedSound =
    visibleSounds.find((s) => s.id === selectedSoundId) ??
    visibleSounds[0] ??
    IPA_SOUND_CARDS[0];

  const baseQuizQuestions = useMemo(
    () => buildLearnPhoneticsQuiz({ focus: quizFocus, difficulty: quizDifficulty, count: 6 }),
    [quizFocus, quizDifficulty, quizSeed],
  );
  const quizQuestions = quizItemsOverride ?? baseQuizQuestions;
  const currentQuiz = quizQuestions[quizIndex];

  const resetQuiz = (nextOverride: PhoneticsQuizItem[] | null = null) => {
    setQuizItemsOverride(nextOverride);
    setQuizIndex(0);
    setSelectedOpt(null);
    setCheckedAnswer(false);
    setQuizAnswers([]);
    setQuizFinished(false);
  };

  const handleLookupSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    playSound('click');
    const clean = queryInput.trim();
    if (!clean) return;
    setActiveWordQuery(clean);
    setSpokenText('');
    setDurationMs(0);
    setMicNotice(null);
  };

  const selectWordChip = (word: string) => {
    playSound('select');
    setQueryInput(word);
    setActiveWordQuery(word);
    setSpokenText('');
    setDurationMs(0);
    setMicNotice(null);
  };

  const handleRandomWord = () => {
    const others = PHONETICS_SPOTLIGHT_ENTRIES.filter(
      (w) => w.word.toLowerCase() !== entry.word.toLowerCase(),
    );
    const pick = others[Math.floor(Math.random() * others.length)] ?? PHONETICS_SPOTLIGHT_ENTRIES[0];
    selectWordChip(pick.word);
  };

  const handleToggleSpeak = () => {
    if (isListening) {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
      setDurationMs(Math.max(800, Date.now() - startRef.current));
      setIsListening(false);
      return;
    }

    setMicNotice(null);
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setMicNotice(
        'Live speech recognition is unavailable in this browser. Type what you spoke below to evaluate it (UK and US accepted).',
      );
      return;
    }

    try {
      const rec = new Ctor();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = 'en-US';
      startRef.current = Date.now();
      rec.onresult = (ev) => {
        let out = '';
        for (let i = 0; i < ev.results.length; i += 1) {
          out += `${ev.results[i]?.[0]?.transcript ?? ''} `;
        }
        setSpokenText(out.trim());
        setDurationMs(Math.max(800, Date.now() - startRef.current));
      };
      rec.onerror = () => {
        setIsListening(false);
        setMicNotice('Microphone input could not be captured. Try again or type your spoken attempt below.');
      };
      rec.onend = () => setIsListening(false);
      rec.start();
      recRef.current = rec;
      setIsListening(true);
      playSound('start');
    } catch {
      setIsListening(false);
      setMicNotice('Could not start speech recognition. Try again or type your attempt below.');
    }
  };

  const handleCheckQuiz = () => {
    if (selectedOpt === null || !currentQuiz) return;
    const isCorrect = selectedOpt === currentQuiz.correctIndex;
    playSound(isCorrect ? 'success' : 'error');
    setCheckedAnswer(true);
  };

  const handleNextQuiz = () => {
    if (selectedOpt === null) return;
    const nextAnswers = [...quizAnswers, selectedOpt];
    setQuizAnswers(nextAnswers);
    setSelectedOpt(null);
    setCheckedAnswer(false);
    if (quizIndex >= quizQuestions.length - 1) {
      setQuizFinished(true);
    } else {
      setQuizIndex((prev) => prev + 1);
    }
  };

  const correctTotal = quizAnswers.reduce(
    (sum, pick, idx) => sum + (pick === quizQuestions[idx]?.correctIndex ? 1 : 0),
    0,
  );
  const missedQuestions = quizQuestions.filter(
    (q, idx) => quizAnswers[idx] !== undefined && quizAnswers[idx] !== q.correctIndex,
  );

  return (
    <section
      className="lp-shell"
      aria-labelledby="learn-phonetics-heading"
      data-testid="learn-phonetics-studio"
    >
      <div className="lp-header">
        <div>
          <span className="status-tag status-tag-passed">Pronunciation &amp; IPA Studio</span>
          <h2 id="learn-phonetics-heading" className="lp-title">
            Learn Phonetics
          </h2>
          <p className="muted-copy" style={{ fontSize: '0.86rem', margin: '4px 0 0' }}>
            Explore UK &amp; US pronunciation with syllable stress, browse the IPA Sound Lab, practice speaking words aloud, and attempt phonetics questions.
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
          <ArrowLeftIcon size={15} />
          <span>Back to Speaking</span>
        </button>
      </div>

      {/* Unified 3-mode segmented tabs */}
      <div className="lp-tabs" role="tablist" aria-label="Learn Phonetics sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'lookup'}
          className="lp-tab-btn"
          onClick={() => {
            playSound('select');
            setActiveTab('lookup');
          }}
        >
          Sound &amp; Lookup
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'sounds'}
          className="lp-tab-btn"
          onClick={() => {
            playSound('select');
            setActiveTab('sounds');
          }}
        >
          IPA Sound Lab ({IPA_SOUND_CARDS.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'quiz'}
          className="lp-tab-btn"
          onClick={() => {
            playSound('select');
            setActiveTab('quiz');
          }}
        >
          Phonetics Quiz
        </button>
      </div>

      {/* TAB 1: Sound & Lookup (Cambridge-inspired dual UK/US + Speak Along coach) */}
      {activeTab === 'lookup' && (
        <div className="stack-md">
          <form className="lp-search-row" onSubmit={handleLookupSubmit}>
            <label htmlFor="lp-word-lookup" className="visually-hidden">
              Search any English word for pronunciation
            </label>
            <input
              id="lp-word-lookup"
              type="text"
              className="field-control lp-search-input"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Search any word (e.g., dictionary, schedule, subtle, epitome)"
            />
            <button type="submit" className="btn btn-primary btn-sm">
              Look Up
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleRandomWord}>
              Random Word
            </button>
          </form>

          <div className="lp-chip-strip" aria-label="Spotlight pronunciation words">
            <span className="meta-label" style={{ marginRight: '4px' }}>Try:</span>
            {PHONETICS_SPOTLIGHT_ENTRIES.slice(0, 10).map((item) => (
              <button
                key={item.word}
                type="button"
                className={`lp-word-chip${entry.word.toLowerCase() === item.word.toLowerCase() ? ' is-active' : ''}`}
                onClick={() => selectWordChip(item.word)}
              >
                {item.word}
              </button>
            ))}
          </div>

          <article className="lp-word-card" aria-label={`Pronunciation card for ${entry.word}`}>
            <div className="lp-word-head">
              <div>
                <h3 className="lp-word-title">{entry.word}</h3>
                <div className="lp-word-badges">
                  <span className="wotd-pos-pill">{entry.partOfSpeech}</span>
                  <span className="status-tag status-tag-neutral">
                    {entry.difficulty === 'easy'
                      ? 'Foundational'
                      : entry.difficulty === 'medium'
                        ? 'Independent'
                        : 'Proficient'}
                  </span>
                  {entry.silentLetters && entry.silentLetters.length > 0 && (
                    <span className="lp-silent-pill">
                      Silent: {entry.silentLetters.join(', ')}
                    </span>
                  )}
                </div>
              </div>
              <a
                className="btn btn-secondary btn-sm"
                href={getCambridgePronunciationUrl(entry.word)}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open on Cambridge
              </a>
            </div>

            {/* Interactive Stress-Beat Visualiser */}
            <div className="lp-stress-wrap">
              <span className="meta-label">Syllable Stress Beats</span>
              <div className="lp-stress-row" aria-label={`Syllables for ${entry.word}`}>
                {entry.syllables.map((syl, idx) => (
                  <span
                    key={`${syl}-${idx}`}
                    className={`lp-syllable-tile${idx === entry.stressIndex ? ' is-stressed' : ''}`}
                  >
                    {idx === entry.stressIndex ? syl.toUpperCase() : syl}
                  </span>
                ))}
              </div>
            </div>

            {/* Dual UK / US Cards */}
            <div className="lp-accent-grid">
              <div className="lp-accent-box is-uk">
                <div className="lp-accent-top">
                  <span className="lp-accent-label">UK · British English</span>
                  <div className="row-wrap" style={{ gap: '6px' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        playSound('click');
                        speakWord(entry.word, 'en-GB', 0.95);
                      }}
                    >
                      <SoundOnIcon size={14} />
                      <span>Listen UK</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        playSound('click');
                        speakWord(entry.word, 'en-GB', 0.65);
                      }}
                    >
                      Slow
                    </button>
                  </div>
                </div>
                <span className="lp-ipa-text">{entry.ukIpa}</span>
                <span className="lp-guide-text">{entry.ukGuide}</span>
              </div>

              <div className="lp-accent-box is-us">
                <div className="lp-accent-top">
                  <span className="lp-accent-label">US · American English</span>
                  <div className="row-wrap" style={{ gap: '6px' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        playSound('click');
                        speakWord(entry.word, 'en-US', 0.95);
                      }}
                    >
                      <SoundOnIcon size={14} />
                      <span>Listen US</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        playSound('click');
                        speakWord(entry.word, 'en-US', 0.65);
                      }}
                    >
                      Slow
                    </button>
                  </div>
                </div>
                <span className="lp-ipa-text">{entry.usIpa}</span>
                <span className="lp-guide-text">{entry.usGuide}</span>
              </div>
            </div>

            <div className="lp-tip-box">
              <span className="meta-label">CLSL Coach Tip</span>
              <p style={{ margin: 0 }}>{entry.tip}</p>
              {entry.source !== 'custom' && (
                <p className="muted-copy" style={{ margin: '4px 0 0', fontStyle: 'italic' }}>
                  "{entry.example}"
                </p>
              )}
            </div>

            {/* Integrated Speak Along Coach */}
            <div className="lp-speak-box">
              <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
                <span className="meta-label">Practice Saying It (UK &amp; US Accepted)</span>
                {entry.source !== 'custom' && (
                  <div className="row-wrap" style={{ gap: '6px' }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${judgeTarget === 'word' ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => {
                        setJudgeTarget('word');
                        setSpokenText('');
                      }}
                    >
                      Word Only
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${judgeTarget === 'sentence' ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => {
                        setJudgeTarget('sentence');
                        setSpokenText('');
                      }}
                    >
                      Full Sentence
                    </button>
                  </div>
                )}
              </div>

              <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                <button
                  type="button"
                  className={`btn btn-sm ${isListening ? 'btn-danger' : 'btn-primary'}`}
                  onClick={handleToggleSpeak}
                >
                  <SpeakingIcon size={14} />
                  <span>{isListening ? 'Stop Listening' : 'Speak Along'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    playSound('click');
                    setActiveTab('quiz');
                  }}
                >
                  Attempt Phonetics Quiz
                </button>
              </div>

              {micNotice && (
                <div className="status-banner status-banner-warn" role="alert" style={{ fontSize: '0.84rem' }}>
                  {micNotice}
                </div>
              )}

              <div className="field-group">
                <label htmlFor="lp-spoken-input">Your Spoken Attempt (Auto-filled or Type to Test)</label>
                <input
                  id="lp-spoken-input"
                  type="text"
                  className="field-control"
                  value={spokenText}
                  placeholder={`Speak or type: "${targetPhrase}"`}
                  onChange={(e) => {
                    setSpokenText(e.target.value);
                    if (durationMs === 0) setDurationMs(1200);
                  }}
                />
              </div>

              {evaluation && verdict && (
                <div className="row-between" aria-live="polite" style={{ flexWrap: 'wrap', gap: '8px' }}>
                  <span className={`status-tag ${verdict.cls}`}>{verdict.label}</span>
                  <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-lime-text)' }}>
                    {evaluation.accuracyPercent ?? 0}% Accuracy ({evaluation.matchedWordCount}/{evaluation.targetWords.length} words)
                  </strong>
                </div>
              )}
            </div>
          </article>
        </div>
      )}

      {/* TAB 2: Interactive IPA Sound Lab */}
      {activeTab === 'sounds' && (
        <div className="stack-md">
          <div className="row-wrap" role="group" aria-label="Filter IPA sounds" style={{ gap: '8px' }}>
            {([
              { id: 'all', label: 'All Sounds' },
              { id: 'vowels', label: 'Vowels' },
              { id: 'diphthongs', label: 'Diphthongs' },
              { id: 'consonants', label: 'Consonants' },
            ] as const).map((grp) => (
              <button
                key={grp.id}
                type="button"
                className={`btn btn-sm ${soundGroup === grp.id ? 'btn-primary' : 'btn-secondary'}`}
                aria-pressed={soundGroup === grp.id}
                onClick={() => {
                  playSound('select');
                  setSoundGroup(grp.id);
                }}
              >
                {grp.label}
              </button>
            ))}
          </div>

          <div className="lp-sound-grid" role="list" aria-label="IPA symbol chart">
            {visibleSounds.map((sound) => (
              <button
                key={sound.id}
                type="button"
                role="listitem"
                className={`lp-sound-tile${selectedSound.id === sound.id ? ' is-selected' : ''}`}
                onClick={() => {
                  playSound('select');
                  setSelectedSoundId(sound.id);
                }}
              >
                <span className="lp-sound-symbol">/{sound.symbol}/</span>
                <span className="lp-sound-name">{sound.label}</span>
              </button>
            ))}
          </div>

          <div className="lp-sound-detail" aria-live="polite">
            <div className="row-between" style={{ flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <span className="meta-label">{selectedSound.group}</span>
                <h3 style={{ margin: '2px 0 0', fontSize: '1.35rem', fontFamily: 'var(--font-mono)' }}>
                  /{selectedSound.symbol}/ · {selectedSound.label}
                </h3>
              </div>
              <span className="status-tag status-tag-neutral">Contrast: {selectedSound.contrast}</span>
            </div>
            <p style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.5 }}>{selectedSound.howToSay}</p>
            <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
              <span className="meta-label">Hear examples:</span>
              {selectedSound.examples.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    playSound('click');
                    speakWord(ex.replace(/\s*\(.*\)$/, ''), 'en-GB', 0.9);
                  }}
                >
                  <SoundOnIcon size={13} />
                  <span>{ex}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Interactive Phonetics Quiz */}
      {activeTab === 'quiz' && (
        <div className="stack-md">
          <div className="row-wrap" style={{ gap: '10px', alignItems: 'flex-end' }}>
            <div className="field-group" style={{ flex: '1 1 190px' }}>
              <label htmlFor="lp-quiz-focus">Question Focus</label>
              <select
                id="lp-quiz-focus"
                className="field-control"
                value={quizFocus}
                onChange={(e) => {
                  setQuizFocus(e.target.value as PhoneticsQuizFocus);
                  resetQuiz(null);
                }}
              >
                <option value="mixed">Mixed (All Topics)</option>
                <option value="silent-letters">Silent Letters</option>
                <option value="uk-us">UK vs US Pronunciation</option>
                <option value="ipa-match">IPA Matching</option>
                <option value="stress-syllables">Stress &amp; Syllables</option>
              </select>
            </div>
            <div className="field-group" style={{ flex: '1 1 170px' }}>
              <label htmlFor="lp-quiz-diff">Level</label>
              <select
                id="lp-quiz-diff"
                className="field-control"
                value={quizDifficulty}
                onChange={(e) => {
                  setQuizDifficulty(e.target.value as 'all' | PhoneticsDifficulty);
                  resetQuiz(null);
                }}
              >
                <option value="all">All Levels</option>
                <option value="easy">Foundational</option>
                <option value="medium">Independent</option>
                <option value="hard">Proficient</option>
              </select>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('start');
                setQuizSeed((s) => s + 1);
                resetQuiz(null);
              }}
            >
              New Set
            </button>
          </div>

          {!quizFinished && currentQuiz ? (
            <div className="lp-quiz-card">
              <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
                <div className="row-wrap" style={{ gap: '6px' }}>
                  <span className="status-tag status-tag-passed">{currentQuiz.focus.replace('-', ' ')}</span>
                  <span className="battle-format-badge">
                    {currentQuiz.difficulty === 'easy'
                      ? 'Foundational'
                      : currentQuiz.difficulty === 'medium'
                        ? 'Independent'
                        : 'Proficient'}
                  </span>
                </div>
                <div className="row-wrap" style={{ gap: '6px', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      playSound('click');
                      speakWord(currentQuiz.word, 'en-GB', 0.9);
                    }}
                  >
                    <SoundOnIcon size={13} />
                    <span>Hear UK</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      playSound('click');
                      speakWord(currentQuiz.word, 'en-US', 0.9);
                    }}
                  >
                    <SoundOnIcon size={13} />
                    <span>Hear US</span>
                  </button>
                  <span className="battle-q-counter">
                    Question {quizIndex + 1} of {quizQuestions.length}
                  </span>
                </div>
              </div>

              <h3 style={{ margin: 0, fontSize: '1.15rem' }}>{currentQuiz.prompt}</h3>

              <fieldset className="mcq-fieldset battle-mcq-fieldset">
                <legend className="visually-hidden">Select your answer</legend>
                {currentQuiz.options.map((opt, idx) => {
                  const checked = selectedOpt === idx;
                  const isCorrectOpt = idx === currentQuiz.correctIndex;
                  const stateClass = checkedAnswer
                    ? isCorrectOpt
                      ? ' is-correct'
                      : checked
                        ? ' is-wrong'
                        : ''
                    : checked
                      ? ' is-selected'
                      : '';
                  return (
                    <label key={`${currentQuiz.id}-${idx}`} className={`mcq-option-label battle-mcq-option${stateClass}`}>
                      <input
                        type="radio"
                        name={`lp-quiz-${currentQuiz.id}`}
                        checked={checked}
                        disabled={checkedAnswer}
                        onChange={() => {
                          if (checkedAnswer) return;
                          playSound('select');
                          setSelectedOpt(idx);
                        }}
                      />
                      <span className="battle-option-badge">{OPTION_LETTERS[idx]}</span>
                      <span className="battle-option-text">{opt}</span>
                    </label>
                  );
                })}
              </fieldset>

              {checkedAnswer && (
                <div
                  role="status"
                  className={`lp-explanation-box ${selectedOpt === currentQuiz.correctIndex ? 'is-correct' : 'is-wrong'}`}
                >
                  <strong>
                    {selectedOpt === currentQuiz.correctIndex ? 'Correct! ' : 'Not quite. '}
                  </strong>
                  <span>{currentQuiz.explanation}</span>
                </div>
              )}

              <div className="row-between" style={{ flexWrap: 'wrap', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    selectWordChip(currentQuiz.word);
                    setActiveTab('lookup');
                  }}
                >
                  Inspect "{currentQuiz.word}" in Lookup
                </button>
                {!checkedAnswer ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={selectedOpt === null}
                    onClick={handleCheckQuiz}
                  >
                    Check Answer
                  </button>
                ) : (
                  <button type="button" className="btn btn-primary" onClick={handleNextQuiz}>
                    {quizIndex >= quizQuestions.length - 1 ? 'View Quiz Score' : 'Next Question'}
                  </button>
                )}
              </div>
            </div>
          ) : quizQuestions.length === 0 ? (
            <div className="lp-quiz-card">
              <p className="muted-copy" style={{ margin: 0 }}>
                No questions match that exact focus and level filter yet. Try switching Level to All Levels.
              </p>
            </div>
          ) : (
            <div className="lp-quiz-card">
              <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <span className="status-tag status-tag-passed">Quiz Complete</span>
                  <h3 style={{ margin: '6px 0 0', fontSize: '1.35rem' }}>
                    Score: {correctTotal}/{quizQuestions.length} ({Math.round((correctTotal / Math.max(1, quizQuestions.length)) * 100)}%)
                  </h3>
                </div>
                <div className="row-wrap" style={{ gap: '8px' }}>
                  {missedQuestions.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        playSound('start');
                        resetQuiz(missedQuestions);
                      }}
                    >
                      Retry Missed ({missedQuestions.length})
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      playSound('start');
                      setQuizSeed((s) => s + 1);
                      resetQuiz(null);
                    }}
                  >
                    Practice New Set
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
