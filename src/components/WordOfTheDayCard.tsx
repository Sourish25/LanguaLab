import { useMemo, useState } from 'react';
import { getWordOfTheDay } from '../data/wordOfTheDay';
import { getWordOfTheDayUsage } from '../data/wordOfTheDayUsage';
import { playSound } from '../domain/soundFx';
import { SoundOnIcon } from './Icons';
import { SyllableDisplay } from './SyllableDisplay';

export interface WordOfTheDayCardProps {
  date?: Date;
}

export function WordOfTheDayCard({ date }: WordOfTheDayCardProps) {
  const [speaking, setSpeaking] = useState(false);

  const { entry, dateLabel } = useMemo(
    () => getWordOfTheDay(date),
    [date],
  );

  const usage = useMemo(() => getWordOfTheDayUsage(entry), [entry]);

  const handlePronounce = () => {
    playSound('click');
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(entry.word);
        utter.lang = 'en-US';
        utter.rate = 0.88;
        utter.onstart = () => setSpeaking(true);
        utter.onend = () => setSpeaking(false);
        utter.onerror = () => setSpeaking(false);
        window.speechSynthesis.speak(utter);
      }
    } catch {
      setSpeaking(false);
    }
  };

  return (
    <section
      className="wotd-card scroll-reveal"
      aria-labelledby="wotd-heading"
      data-testid="word-of-the-day-card"
    >
      <div className="wotd-top-row">
        <div className="wotd-eyebrow">
          <span className="status-tag status-tag-passed">Word of the Day</span>
          <span className="wotd-date">{dateLabel}</span>
        </div>
        <button
          type="button"
          className={`btn btn-secondary btn-sm wotd-pronounce-btn${speaking ? ' is-speaking' : ''}`}
          onClick={handlePronounce}
          aria-label={`Pronounce ${entry.word}`}
        >
          <SoundOnIcon size={15} />
          <span>{speaking ? 'Speaking...' : 'Pronounce'}</span>
        </button>
      </div>

      <div className="wotd-hero">
        <div className="wotd-word-line">
          <h2 id="wotd-heading" className="wotd-word">
            {entry.word}
          </h2>
          <span className="wotd-pos-pill">{entry.partOfSpeech}</span>
        </div>

        <div className="wotd-phonetics-row" aria-label="Pronunciation and syllable breakdown">
          <div className="wotd-meta-chip">
            <span className="wotd-meta-label">Pronunciation</span>
            <strong>{entry.pronunciation}</strong>
          </div>
          <div className="wotd-meta-chip">
            <span className="wotd-meta-label">Phonetic (IPA)</span>
            <strong className="wotd-ipa">{entry.phonetic}</strong>
          </div>
          <div className="wotd-meta-chip">
            <span className="wotd-meta-label">Syllables</span>
            <strong>
              <SyllableDisplay entry={entry} />{' '}
              <span className="wotd-syllable-count">
                ({entry.syllableCount} {entry.syllableCount === 1 ? 'syllable' : 'syllables'})
              </span>
            </strong>
          </div>
        </div>
      </div>

      <div className="wotd-meaning-block">
        <span className="wotd-section-label">Meaning</span>
        <p className="wotd-meaning">{entry.meaning}</p>
      </div>

      <div className="wotd-meaning-block" data-testid="wotd-sentences-section">
        <span className="wotd-section-label">Sentences</span>
        <ul
          style={{
            margin: '4px 0 0',
            paddingLeft: '18px',
            display: 'grid',
            gap: '6px',
          }}
        >
          {usage.sentences.map((sentence) => (
            <li
              key={sentence}
              className="wotd-example"
              style={{ margin: 0, lineHeight: 1.5 }}
            >
              “{sentence}”
            </li>
          ))}
        </ul>
      </div>

      <div className="wotd-meaning-block" data-testid="wotd-application-section">
        <span className="wotd-section-label">Application</span>
        <p className="wotd-meaning" style={{ fontSize: '0.92rem', lineHeight: 1.5 }}>
          {usage.application}
        </p>
        <p
          className="muted-copy"
          style={{ fontSize: '0.84rem', margin: '4px 0 0', lineHeight: 1.45 }}
        >
          <strong>Try it:</strong> {usage.promptToTry}
        </p>
      </div>

      <div className="wotd-rel-grid">
        <div className="wotd-rel-col">
          <span className="wotd-section-label">Synonyms</span>
          <div className="wotd-chip-list">
            {entry.synonyms.map((syn) => (
              <span key={syn} className="wotd-rel-chip is-synonym">
                {syn}
              </span>
            ))}
          </div>
        </div>
        <div className="wotd-rel-col">
          <span className="wotd-section-label">Antonyms</span>
          <div className="wotd-chip-list">
            {entry.antonyms.map((ant) => (
              <span key={ant} className="wotd-rel-chip is-antonym">
                {ant}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
