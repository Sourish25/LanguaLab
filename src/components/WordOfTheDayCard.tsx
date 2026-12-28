import { useEffect, useMemo, useState } from 'react';
import {
  formatArchiveDateLabel,
  getArchiveDate,
  getDayOfYearIndex,
  getWordOfTheDay,
  MAX_WOTD_ARCHIVE_DAYS,
} from '../data/wordOfTheDay';
import { getWordOfTheDayUsage } from '../data/wordOfTheDayUsage';
import { playSound } from '../domain/soundFx';
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  SoundOnIcon,
} from './Icons';
import { SyllableDisplay } from './SyllableDisplay';

export interface WordOfTheDayCardProps {
  date?: Date;
}

export function WordOfTheDayCard({ date }: WordOfTheDayCardProps) {
  const [mountDate] = useState(() => new Date());
  const [daysAgo, setDaysAgo] = useState(0);
  const [isCollapsed, setIsCollapsed] = useState(true);
  const [speaking, setSpeaking] = useState(false);

  const baseDate = date ?? mountDate;
  const baseDayIndex = getDayOfYearIndex(baseDate);

  useEffect(() => {
    setDaysAgo(0);
  }, [baseDayIndex]);

  useEffect(() => () => {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore synthesis cancellation errors in unsupported environments.
    }
  }, []);

  const activeDate = useMemo(
    () => getArchiveDate(baseDate, daysAgo),
    [baseDate, daysAgo],
  );

  const { entry, thought } = useMemo(
    () => getWordOfTheDay(activeDate),
    [activeDate],
  );

  const dateDisplay = useMemo(
    () => formatArchiveDateLabel(activeDate, baseDate),
    [activeDate, baseDate],
  );

  const usage = useMemo(() => getWordOfTheDayUsage(entry), [entry]);

  const isToday = daysAgo === 0;
  const isAtOldest = daysAgo >= MAX_WOTD_ARCHIVE_DAYS;

  const stopSpeech = () => {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore synthesis cancellation errors in unsupported environments.
    }
    setSpeaking(false);
  };

  const handleNavigate = (nextDaysAgo: number) => {
    const clamped = Math.max(0, Math.min(MAX_WOTD_ARCHIVE_DAYS, nextDaysAgo));
    if (clamped === daysAgo) return;
    playSound('click');
    stopSpeech();
    setDaysAgo(clamped);
  };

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
      className={`wotd-card scroll-reveal${isCollapsed ? ' is-collapsed' : ''}`}
      aria-labelledby="wotd-heading"
      data-testid="word-of-the-day-card"
    >
      <div className="wotd-top-row">
        <div className="wotd-header-main">
          <div className="wotd-eyebrow">
            <span className={`status-tag ${isToday ? 'status-tag-passed' : 'wotd-archive-badge'}`}>
              {isToday ? 'Word of the Day' : `Archive · ${daysAgo}d ago`}
            </span>
            <span className="wotd-date" data-testid="wotd-date-label">
              {dateDisplay}
            </span>
          </div>

          <div className="wotd-word-line">
            <h2 id="wotd-heading" className="wotd-word">
              {entry.word}
            </h2>
            <span className="wotd-pos-pill">{entry.partOfSpeech}</span>
          </div>
        </div>

        <div className="wotd-top-actions">
          <button
            type="button"
            className={`btn btn-secondary btn-sm wotd-pronounce-btn${speaking ? ' is-speaking' : ''}`}
            onClick={handlePronounce}
            aria-label={`Pronounce ${entry.word}`}
          >
            <SoundOnIcon size={15} />
            <span>{speaking ? 'Speaking...' : 'Pronounce'}</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm wotd-toggle-btn"
            aria-expanded={!isCollapsed}
            aria-controls="wotd-body"
            aria-label={isCollapsed ? 'Expand Word of the Day' : 'Minimize Word of the Day'}
            onClick={() => {
              playSound('click');
              setIsCollapsed((prev) => !prev);
            }}
          >
            <span>{isCollapsed ? 'Expand' : 'Minimize'}</span>
            <span
              className={`wotd-toggle-chevron${isCollapsed ? ' is-collapsed' : ''}`}
              aria-hidden="true"
            >
              <ChevronDownIcon size={14} />
            </span>
          </button>
        </div>
      </div>

      <div
        id="wotd-body"
        className={`wotd-collapse${isCollapsed ? ' is-collapsed' : ''}`}
        aria-hidden={isCollapsed}
        data-testid="wotd-body"
      >
        <div className="wotd-collapse-inner">
          <div className="wotd-archive-row">
            <div
              className="wotd-archive-nav"
              role="group"
              aria-label="Word of the Day archive navigation"
              data-testid="wotd-archive-nav"
            >
              <button
                type="button"
                className="btn btn-secondary btn-sm wotd-nav-btn"
                onClick={() => handleNavigate(daysAgo + 1)}
                disabled={isAtOldest}
                aria-label="Previous day"
              >
                <ChevronLeftIcon size={14} />
                <span>Prev</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm wotd-nav-btn wotd-nav-today"
                onClick={() => handleNavigate(0)}
                disabled={isToday}
                aria-label="Today"
              >
                Today
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm wotd-nav-btn"
                onClick={() => handleNavigate(daysAgo - 1)}
                disabled={isToday}
                aria-label="Next day"
              >
                <span>Next</span>
                <ChevronRightIcon size={14} />
              </button>
            </div>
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

          <div className="wotd-meaning-block is-definition">
            <span className="wotd-section-label">Meaning</span>
            <p className="wotd-meaning">{entry.meaning}</p>
          </div>

          <div className="wotd-meaning-block" data-testid="wotd-sentences-section">
            <span className="wotd-section-label">Usage Sentences</span>
            <ul className="wotd-usage-list">
              {usage.usageExamples.map((item, idx) => (
                <li
                  key={`${item.context}-${idx}`}
                  className="wotd-usage-item"
                >
                  <span
                    className={`wotd-context-tag is-${item.context.toLowerCase()}`}
                  >
                    {item.context}
                  </span>
                  <span className="wotd-example">“{item.sentence}”</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="wotd-meaning-block" data-testid="wotd-application-section">
            <span className="wotd-section-label">Application</span>
            <p className="wotd-meaning wotd-application-text">
              {usage.application}
            </p>
            <p className="muted-copy wotd-try-it">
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

          <figure
            className="wotd-thought-block"
            aria-label="A Thought for Today"
            data-testid="wotd-thought-section"
          >
            <span className="wotd-section-label">A Thought for Today</span>
            <blockquote className="wotd-thought-quote">
              “{thought.text}”
            </blockquote>
            <figcaption className="wotd-thought-author">
              <cite>{thought.author}</cite>
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}
