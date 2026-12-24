import { useEffect, useMemo, useRef, useState } from 'react';
import { WORD_OF_THE_DAY_BANK } from '../data/wordOfTheDay';
import {
  loadPracticedWords,
  markWordPracticed,
  resetPracticedWords,
} from '../domain/practicedWords';
import { playSound } from '../domain/soundFx';
import { evaluateSpeakingReadAloud } from '../domain/writingSpeaking';
import { ArrowLeftIcon, SoundOnIcon, SpeakingIcon } from './Icons';
import { SyllableDisplay } from './SyllableDisplay';

export interface PronunciationCoachPanelProps {
  onClose: () => void;
}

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

function findUnpracticedIndex(
  startIdx: number,
  direction: 1 | -1,
  practiced: Set<string>,
): number {
  const total = WORD_OF_THE_DAY_BANK.length;
  for (let step = 0; step < total; step += 1) {
    const candidate = ((startIdx + step * direction) % total + total) % total;
    if (!practiced.has(WORD_OF_THE_DAY_BANK[candidate].word.toLowerCase())) {
      return candidate;
    }
  }
  return ((startIdx % total) + total) % total;
}

export function PronunciationCoachPanel({ onClose }: PronunciationCoachPanelProps) {
  const [practiced, setPracticed] = useState<Set<string>>(() =>
    loadPracticedWords('pronunciation'),
  );
  const [index, setIndex] = useState(() =>
    findUnpracticedIndex(0, 1, loadPracticedWords('pronunciation')),
  );
  const [spokenText, setSpokenText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isPlayingModel, setIsPlayingModel] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [durationMs, setDurationMs] = useState(0);
  const startRef = useRef<number>(Date.now());
  const recRef = useRef<SpeechRecLike | null>(null);

  const entry = WORD_OF_THE_DAY_BANK[index % WORD_OF_THE_DAY_BANK.length];
  const targetPhrase = `${entry.word}. ${entry.example}`;

  const [judgeTarget, setJudgeTarget] = useState<'word' | 'sentence'>('word');
  const [accent, setAccent] = useState<'en-US' | 'en-GB' | 'en-IN'>('en-US');
  const activeTarget = judgeTarget === 'word' ? entry.word : entry.example;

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

  const evaluation = useMemo(() => {
    if (!spokenText.trim()) return null;
    return evaluateSpeakingReadAloud(activeTarget, spokenText, Math.max(800, durationMs));
  }, [activeTarget, spokenText, durationMs]);

  useEffect(() => {
    if (!evaluation || !spokenText.trim()) return;
    const key = entry.word.trim().toLowerCase();
    if (practiced.has(key)) return;
    setPracticed(markWordPracticed('pronunciation', entry.word));
  }, [evaluation, spokenText, entry.word, practiced]);

  const handleListen = (rate: number) => {
    playSound('click');
    setNotice(null);
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(activeTarget);
        utter.lang = accent;
        utter.rate = rate;
        utter.onstart = () => setIsPlayingModel(true);
        utter.onend = () => setIsPlayingModel(false);
        utter.onerror = () => setIsPlayingModel(false);
        window.speechSynthesis.speak(utter);
      } else {
        setNotice('Text-to-speech is not available in this browser.');
      }
    } catch {
      setIsPlayingModel(false);
    }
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

    setNotice(null);
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setNotice('Live speech recognition is unavailable in this browser. Type what you spoke below to judge it with the speaking engine.');
      return;
    }

    try {
      const rec = new Ctor();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = accent;
      startRef.current = Date.now();
      rec.onresult = (event) => {
        let out = '';
        for (let i = 0; i < event.results.length; i += 1) {
          out += `${event.results[i]?.[0]?.transcript ?? ''} `;
        }
        setSpokenText(out.trim());
        setDurationMs(Math.max(800, Date.now() - startRef.current));
      };
      rec.onerror = () => {
        setIsListening(false);
        setNotice('Microphone input could not be captured. You can try again or type your spoken attempt below.');
      };
      rec.onend = () => {
        setIsListening(false);
      };
      rec.start();
      recRef.current = rec;
      setIsListening(true);
      playSound('start');
    } catch {
      setIsListening(false);
      setNotice('Could not start speech recognition. Try again or type what you spoke below.');
    }
  };

  const switchWord = (nextIdx: number, direction: 1 | -1 = 1) => {
    playSound('click');
    const resolved = findUnpracticedIndex(nextIdx, direction, practiced);
    setIndex(resolved);
    setSpokenText('');
    setDurationMs(0);
    setNotice(null);
  };

  const remainingCount = Math.max(0, WORD_OF_THE_DAY_BANK.length - practiced.size);

  const verdict =
    evaluation && evaluation.accuracyPercent !== null
      ? evaluation.accuracyPercent >= 85
        ? { label: 'Clear & Accurate', cls: 'status-tag-passed' }
        : evaluation.accuracyPercent >= 50
          ? { label: 'Getting Close - Try Again', cls: 'status-tag-neutral' }
          : { label: 'Practice Slowly & Retry', cls: 'status-tag-blocked' }
      : null;

  return (
    <section
      className="bento-card stack-md"
      aria-labelledby="pronunciation-coach-heading"
      data-testid="pronunciation-coach-panel"
      style={{
        borderColor: 'rgba(184, 242, 90, 0.35)',
        background:
          'radial-gradient(circle at 0% 0%, rgba(184, 242, 90, 0.08), transparent 55%), rgba(16, 18, 16, 0.92)',
      }}
    >
      <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span className="status-tag status-tag-passed">Pronunciation Coach</span>
          <h2 id="pronunciation-coach-heading" style={{ margin: '6px 0 0', fontSize: '1.25rem' }}>
            Improve Pronunciation
          </h2>
          <p className="muted-copy" style={{ fontSize: '0.84rem', margin: '4px 0 0' }}>
            Listen to the model pronunciation, speak along, and get judged by the Speaking engine. Both British and American pronunciations are accepted.
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
          <ArrowLeftIcon size={15} />
          <span>Back to Speaking</span>
        </button>
      </div>

      <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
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
        <div className="row-wrap" style={{ gap: '4px' }} role="radiogroup" aria-label="Pronunciation accent">
          {([
            { code: 'en-US', label: 'US' },
            { code: 'en-GB', label: 'UK' },
            { code: 'en-IN', label: 'IN' },
          ] as const).map((opt) => (
            <button
              key={opt.code}
              type="button"
              role="radio"
              aria-checked={accent === opt.code}
              className={`btn btn-sm ${accent === opt.code ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                playSound('select');
                setAccent(opt.code);
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="muted-copy" style={{ fontSize: '0.78rem', fontFamily: 'var(--font-mono)' }}>
            {remainingCount} left
          </span>
          {remainingCount === 0 && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                resetPracticedWords('pronunciation');
                setPracticed(new Set());
                setIndex(0);
              }}
            >
              Reset History
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => switchWord(index - 1, -1)}>
            Prev
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              const unpracticedIndices = WORD_OF_THE_DAY_BANK
                .map((w, i) => (practiced.has(w.word.toLowerCase()) ? -1 : i))
                .filter((i) => i >= 0 && i !== index);
              if (unpracticedIndices.length > 0) {
                const pick = unpracticedIndices[Math.floor(Math.random() * unpracticedIndices.length)];
                switchWord(pick, 1);
              } else {
                switchWord(Math.floor(Math.random() * WORD_OF_THE_DAY_BANK.length), 1);
              }
            }}
          >
            Random
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => switchWord(index + 1, 1)}>
            Next Word
          </button>
        </div>
      </div>

      <div
        className="wotd-meaning-block"
        style={{ gap: '10px', padding: '18px 20px' }}
      >
        <div className="row-wrap" style={{ alignItems: 'baseline', gap: '10px' }}>
          <strong style={{ fontSize: '1.9rem', fontFamily: 'var(--font-display)', color: '#fff' }}>
            {entry.word}
          </strong>
          <span className="wotd-pos-pill">{entry.partOfSpeech}</span>
          <span className="wotd-ipa" style={{ fontSize: '0.96rem' }}>{entry.phonetic}</span>
        </div>
        <div className="row-wrap" style={{ gap: '16px', fontSize: '0.88rem' }}>
          <span>
            <span className="muted-copy">Guide: </span>
            <strong>{entry.pronunciation}</strong>
          </span>
          <span>
            <span className="muted-copy">Syllables: </span>
            <strong><SyllableDisplay entry={entry} /></strong>
          </span>
        </div>
        {judgeTarget === 'sentence' && (
          <p className="wotd-example" style={{ fontSize: '0.98rem', color: 'var(--text-primary)' }}>
            “{entry.example}”
          </p>
        )}
      </div>

      <div className="row-wrap" style={{ gap: '10px' }}>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => handleListen(0.95)}
        >
          <SoundOnIcon size={15} />
          <span>{isPlayingModel ? 'Playing...' : 'Listen'}</span>
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => handleListen(0.65)}
        >
          <SoundOnIcon size={15} />
          <span>Listen Slow (0.65x)</span>
        </button>
        <button
          type="button"
          className={`btn ${isListening ? 'btn-danger' : 'btn-primary'}`}
          onClick={handleToggleSpeak}
        >
          <SpeakingIcon size={15} />
          <span>{isListening ? 'Stop Listening' : 'Speak Along'}</span>
        </button>
      </div>

      {notice && (
        <div className="status-banner status-banner-warn" role="alert" style={{ fontSize: '0.84rem' }}>
          {notice}
        </div>
      )}

      <div className="field-group">
        <label htmlFor="pronunciation-transcript-input">Your Spoken Attempt (Auto-filled or Type to Test)</label>
        <input
          id="pronunciation-transcript-input"
          type="text"
          className="field-control"
          placeholder={`Speak or type: "${targetPhrase.split('.')[0]}"`}
          value={spokenText}
          onChange={(e) => {
            setSpokenText(e.target.value);
            if (durationMs === 0) setDurationMs(1200);
          }}
        />
      </div>

      {evaluation && verdict && (
        <div
          className="wotd-meaning-block"
          aria-live="polite"
          data-testid="pronunciation-judgment"
          style={{
            borderColor:
              (evaluation.accuracyPercent ?? 0) >= 85
                ? 'rgba(184, 242, 90, 0.5)'
                : 'rgba(255, 138, 30, 0.45)',
          }}
        >
          <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
            <span className={`status-tag ${verdict.cls}`}>{verdict.label}</span>
            <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '1.05rem', color: 'var(--accent-lime-text)' }}>
              {evaluation.accuracyPercent ?? 0}% Accuracy ({evaluation.matchedWordCount}/{evaluation.targetWords.length} words)
            </strong>
          </div>
        </div>
      )}
    </section>
  );
}
