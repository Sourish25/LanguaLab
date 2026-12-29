import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { getWordOfTheDay } from '../data/wordOfTheDay';
import {
  fetchDictionaryEntry,
  fetchLetterWords,
  getCambridgeDictionaryUrl,
  getLocalDictionaryEntry,
  getLocalDictionaryLetters,
  getLocalSuggestions,
  getLocalWordsByLetter,
  getTwoLetterPrefixes,
  playWordPronunciation,
  searchDictionarySuggestions,
  type DictionaryBrowseItem,
  type DictionaryEntry,
} from '../domain/dictionary';
import { playSound } from '../domain/soundFx';
import {
  ArrowLeftIcon,
  CloseIcon,
  DictionaryIcon,
  HomeIcon,
  SearchIcon,
  SoundOnIcon,
} from './Icons';
import { SyllableDisplay } from './SyllableDisplay';

export interface DictionaryPageProps {
  onGoHome: (origin?: { x: number; y: number }) => void;
}

type LexiconView = 'home' | 'browse' | 'word';

interface WordMorphOrigin {
  word: string;
  rect: DOMRect;
}

const LETTERS = getLocalDictionaryLetters();
const QUICK_TRY_WORDS = ['Ephemeral', 'Lucid', 'Resilient'];
const BROWSE_PAGE_SIZE = 100;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function DictionaryPage({ onGoHome }: DictionaryPageProps) {
  const [view, setView] = useState<LexiconView>('home');
  const [previousView, setPreviousView] = useState<'home' | 'browse'>('home');
  const [isViewingWotd, setIsViewingWotd] = useState(false);
  const [activeLetter, setActiveLetter] = useState<string>('A');
  const [activePrefix, setActivePrefix] = useState<string>('');
  const [prefixOpen, setPrefixOpen] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(BROWSE_PAGE_SIZE);
  const todayWotd = useMemo(() => getWordOfTheDay(), []);
  const [letterWords, setLetterWords] = useState<DictionaryBrowseItem[]>(() =>
    getLocalWordsByLetter('A'),
  );
  const [letterLoading, setLetterLoading] = useState(false);

  const [selectedWord, setSelectedWord] = useState<string>('');
  const [entry, setEntry] = useState<DictionaryEntry | null>(null);
  const [entryLoading, setEntryLoading] = useState(false);
  const [notFoundState, setNotFoundState] = useState<{
    word: string;
    suggestions: string[];
    offline: boolean;
  } | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<DictionaryBrowseItem[]>([]);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);

  const [speaking, setSpeaking] = useState(false);
  const stopAudioRef = useRef<(() => void) | null>(null);
  const topSearchInputRef = useRef<HTMLInputElement | null>(null);
  const heroSearchInputRef = useRef<HTMLInputElement | null>(null);
  const wordTitleRef = useRef<HTMLHeadingElement | null>(null);
  const morphOriginRef = useRef<WordMorphOrigin | null>(null);
  const activeSearchContainerRef = useRef<HTMLDivElement | null>(null);

  // Clean up audio on unmount.
  useEffect(
    () => () => {
      stopAudioRef.current?.();
      stopAudioRef.current = null;
    },
    [],
  );

  // Focus the inline search input when opening top-right search.
  useEffect(() => {
    if (searchOpen) {
      topSearchInputRef.current?.focus();
    }
  }, [searchOpen]);

  // Close suggestion dropdown when clicking outside.
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        activeSearchContainerRef.current &&
        target &&
        !activeSearchContainerRef.current.contains(target)
      ) {
        setSuggestionsOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  const browseKey = activePrefix || activeLetter;

  // Load merged local + public A-Z (or 2-letter prefix) entries when browsing.
  useEffect(() => {
    if (view !== 'browse') return undefined;
    const localImmediate = getLocalWordsByLetter(browseKey);
    setLetterWords(localImmediate);
    setVisibleLimit(BROWSE_PAGE_SIZE);
    setLetterLoading(true);
    const controller = new AbortController();
    fetchLetterWords(browseKey, controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) {
          setLetterWords(items);
          setLetterLoading(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLetterLoading(false);
        }
      });
    return () => controller.abort();
  }, [view, browseKey]);

  // Debounced live autocomplete suggestions.
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      setActiveSuggestionIdx(-1);
      return undefined;
    }
    const localNow = getLocalSuggestions(trimmed, 6);
    setSuggestions(localNow);
    setActiveSuggestionIdx(-1);

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      searchDictionarySuggestions(trimmed, controller.signal)
        .then((items) => {
          if (!controller.signal.aborted) {
            setSuggestions(items);
          }
        })
        .catch(() => {
          // Keep instant local matches on abort/offline.
        });
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  // Smooth FLIP word enlargement from the clicked word into the giant Word Detail heading.
  useEffect(() => {
    if (view !== 'word') return;
    const morph = morphOriginRef.current;
    morphOriginRef.current = null;
    const heading = wordTitleRef.current;
    if (!morph || !heading || prefersReducedMotion() || typeof heading.animate !== 'function') {
      return;
    }
    const dest = heading.getBoundingClientRect();
    if (!dest.width || !dest.height || !morph.rect.width || !morph.rect.height) return;

    const dx = morph.rect.left - dest.left;
    const dy = morph.rect.top - dest.top;
    const scale = Math.max(0.32, Math.min(1, morph.rect.height / dest.height));

    heading.animate(
      [
        {
          transformOrigin: 'top left',
          transform: `translate(${dx}px, ${dy}px) scale(${scale})`,
          opacity: 0.78,
        },
        {
          transformOrigin: 'top left',
          transform: 'translate(0px, 0px) scale(1)',
          opacity: 1,
        },
      ],
      {
        duration: 480,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    );
  }, [view, selectedWord]);

  const stopSpeech = useCallback(() => {
    stopAudioRef.current?.();
    stopAudioRef.current = null;
    setSpeaking(false);
  }, []);

  const openWord = useCallback(
    (rawWord: string, originEl?: HTMLElement | null, options?: { isWotd?: boolean }) => {
      const clean = rawWord.trim();
      if (!clean) return;
      playSound('select');
      stopSpeech();

      if (originEl && typeof originEl.getBoundingClientRect === 'function') {
        morphOriginRef.current = {
          word: clean,
          rect: originEl.getBoundingClientRect(),
        };
      }

      if (view !== 'word') {
        setPreviousView(view === 'browse' ? 'browse' : 'home');
      }

      const instantLocal = getLocalDictionaryEntry(clean);
      flushSync(() => {
        setSelectedWord(clean);
        setEntry(instantLocal);
        setNotFoundState(null);
        setEntryLoading(!instantLocal);
        setIsViewingWotd(Boolean(options?.isWotd));
        setView('word');
        setSuggestionsOpen(false);
        setSearchOpen(false);
      });

      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0 });
      }
    },
    [stopSpeech, view],
  );

  // Fetch full public dictionary entry whenever selectedWord changes on the word view.
  useEffect(() => {
    if (view !== 'word' || !selectedWord) return undefined;
    const controller = new AbortController();
    fetchDictionaryEntry(selectedWord, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setEntryLoading(false);
        if (result.status === 'found') {
          setEntry(result.entry);
          setNotFoundState(null);
        } else if (result.status === 'not_found') {
          setEntry(null);
          setNotFoundState({
            word: selectedWord,
            suggestions: result.suggestions,
            offline: result.offline,
          });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setEntryLoading(false);
        }
      });
    return () => controller.abort();
  }, [view, selectedWord]);

  const handleOpenBrowse = (letter?: string) => {
    playSound('click');
    stopSpeech();
    if (letter) setActiveLetter(letter.toUpperCase());
    setView('browse');
    setSearchOpen(false);
    setSuggestionsOpen(false);
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0 });
    }
  };

  const handleBackFromWord = () => {
    playSound('click');
    stopSpeech();
    setIsViewingWotd(false);
    if (previousView === 'browse') {
      setView('browse');
    } else {
      setView('home');
    }
  };

  const handleListen = () => {
    if (!entry) return;
    playSound('click');
    stopSpeech();
    stopAudioRef.current = playWordPronunciation(entry.word, entry.audioUrl, {
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setSuggestionsOpen(true);
        setActiveSuggestionIdx((prev) => (prev + 1) % suggestions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setSuggestionsOpen(true);
        setActiveSuggestionIdx((prev) =>
          prev <= 0 ? suggestions.length - 1 : prev - 1,
        );
      }
    } else if (e.key === 'Escape') {
      setSuggestionsOpen(false);
      setSearchOpen(false);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen =
        activeSuggestionIdx >= 0 ? suggestions[activeSuggestionIdx]?.word : query.trim();
      if (chosen) {
        openWord(chosen, e.currentTarget);
      }
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const chosen =
      activeSuggestionIdx >= 0 ? suggestions[activeSuggestionIdx]?.word : query.trim();
    if (chosen) {
      openWord(chosen, heroSearchInputRef.current ?? topSearchInputRef.current);
    }
  };

  const displayTitle = entry?.word ?? selectedWord;
  const twoLetterPrefixes = useMemo(
    () => getTwoLetterPrefixes(activeLetter),
    [activeLetter],
  );
  const visibleLetterWords = useMemo(
    () => letterWords.slice(0, visibleLimit),
    [letterWords, visibleLimit],
  );
  const remainingWords = Math.max(0, letterWords.length - visibleLetterWords.length);
  const wordCountLabel = useMemo(() => {
    if (letterWords.length > visibleLetterWords.length) {
      return `Showing ${visibleLetterWords.length} of ${letterWords.length} words`;
    }
    return `${letterWords.length} ${letterWords.length === 1 ? 'word' : 'words'}`;
  }, [letterWords.length, visibleLetterWords.length]);

  const renderSuggestions = (isTopBar: boolean) => {
    if (!suggestionsOpen || !query.trim() || suggestions.length === 0) return null;
    return (
      <ul
        className={`lexicon-suggestions${isTopBar ? ' is-topbar' : ''}`}
        role="listbox"
        aria-label="Dictionary word suggestions"
      >
        {suggestions.map((item, idx) => (
          <li key={item.word} role="option" aria-selected={idx === activeSuggestionIdx}>
            <button
              type="button"
              className={`lexicon-suggestion-btn${idx === activeSuggestionIdx ? ' is-active' : ''}`}
              onMouseDown={(e) => {
                // Keep focus until click selects the word.
                e.preventDefault();
                openWord(item.word, e.currentTarget);
              }}
            >
              <span className="lexicon-suggestion-word">{item.word}</span>
              <span className="lexicon-suggestion-pos">{item.partOfSpeech}</span>
              <span className="lexicon-suggestion-gloss">{item.gloss}</span>
            </button>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <div className="lexicon-page" data-testid="dictionary-page">
      <header className="lexicon-topbar" aria-label="Dictionary navigation">
        <div
          className={`lexicon-topbar-inner${view === 'browse' ? ' is-browse' : view === 'word' ? ' is-detail' : ''}`}
        >
          <button
            type="button"
            className="lexicon-home-btn"
            aria-label="Return to Home"
            onClick={(e) => {
              playSound('click');
              stopSpeech();
              const rect = e.currentTarget.getBoundingClientRect();
              onGoHome({
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2,
              });
            }}
          >
            <HomeIcon size={17} />
            <span>Home</span>
          </button>

          {view === 'home' ? (
            <button
              type="button"
              className="lexicon-wotd-pill"
              data-testid="lexicon-wotd-pill"
              aria-label={`Word of the Day: ${todayWotd.entry.word}`}
              onClick={(e) => {
                const wordEl = e.currentTarget.querySelector(
                  '.lexicon-wotd-pill-word',
                ) as HTMLElement | null;
                openWord(todayWotd.entry.word, wordEl ?? e.currentTarget, { isWotd: true });
              }}
            >
              <span className="lexicon-wotd-pill-label">Word of the Day</span>
              <span className="lexicon-wotd-pill-word">{todayWotd.entry.word}</span>
            </button>
          ) : (
            <div className="lexicon-topbar-right" ref={activeSearchContainerRef}>
              {searchOpen ? (
                <form className="lexicon-top-search-form" onSubmit={handleSearchSubmit}>
                  <SearchIcon size={16} />
                  <input
                    ref={topSearchInputRef}
                    type="search"
                    className="lexicon-top-search-input"
                    placeholder="Search any word..."
                    aria-label="Search any word"
                    value={query}
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setSuggestionsOpen(true);
                    }}
                    onFocus={() => setSuggestionsOpen(true)}
                    onKeyDown={handleSearchKeyDown}
                  />
                  <button
                    type="button"
                    className="lexicon-icon-close-btn"
                    aria-label="Close search"
                    onClick={() => {
                      setSearchOpen(false);
                      setSuggestionsOpen(false);
                    }}
                  >
                    <CloseIcon size={14} />
                  </button>
                  {renderSuggestions(true)}
                </form>
              ) : (
                <button
                  type="button"
                  className="lexicon-search-trigger"
                  aria-label="Search dictionary"
                  onClick={() => {
                    playSound('click');
                    setSearchOpen(true);
                    setSuggestionsOpen(Boolean(query.trim()));
                  }}
                >
                  <SearchIcon size={16} />
                  <span>Search</span>
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      <main className="lexicon-main" id="main-content">
        {view === 'home' && (
          <section className="lexicon-landing lexicon-view-enter" aria-labelledby="lexicon-hero-title">
            <span className="lexicon-eyebrow">THE ECLSL DICTIONARY</span>
            <h1 id="lexicon-hero-title" className="lexicon-hero-title">
              Welcome to{' '}
              <br />
              The Lexicon
            </h1>
            <p className="lexicon-hero-sub">
              Look up any English word. Hear it spoken. See it in real sentences.
            </p>

            <div className="lexicon-hero-search-wrap" ref={activeSearchContainerRef}>
              <form className="lexicon-hero-search" onSubmit={handleSearchSubmit} role="search">
                <span className="lexicon-search-glyph" aria-hidden="true">
                  <SearchIcon size={19} />
                </span>
                <input
                  ref={heroSearchInputRef}
                  type="search"
                  className="lexicon-hero-input"
                  placeholder="Search any word"
                  aria-label="Search any word"
                  value={query}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setSuggestionsOpen(true);
                  }}
                  onFocus={() => setSuggestionsOpen(Boolean(query.trim()))}
                  onKeyDown={handleSearchKeyDown}
                />
                {query.trim() && (
                  <button type="submit" className="lexicon-hero-submit">
                    Look up
                  </button>
                )}
              </form>
              {renderSuggestions(false)}
            </div>

            <div className="lexicon-quick-row" aria-label="Try a word">
              <span className="lexicon-quick-label">Try</span>
              {QUICK_TRY_WORDS.map((w) => (
                <button
                  key={w}
                  type="button"
                  className="lexicon-quick-word"
                  onClick={(e) => openWord(w, e.currentTarget)}
                >
                  {w}
                </button>
              ))}
            </div>

            <button
              type="button"
              className={`lexicon-open-btn${query.trim() ? ' is-secondary' : ''}`}
              onClick={() => handleOpenBrowse(activeLetter)}
            >
              <DictionaryIcon size={17} />
              <span>Open Dictionary</span>
            </button>
          </section>
        )}

        {view === 'browse' && (
          <section className="lexicon-browse lexicon-view-enter" aria-labelledby="lexicon-letter-heading">
            <div className="lexicon-browse-top">
              <button
                type="button"
                className="lexicon-back-link"
                onClick={() => {
                  playSound('click');
                  setView('home');
                }}
              >
                <ArrowLeftIcon size={14} />
                <span>The Lexicon</span>
              </button>
            </div>

            <nav className="lexicon-az-bar" aria-label="Browse dictionary by letter">
              {LETTERS.map((letter) => (
                <button
                  key={letter}
                  type="button"
                  className={`lexicon-az-btn${letter === activeLetter ? ' is-active' : ''}`}
                  aria-current={letter === activeLetter ? 'true' : undefined}
                  onClick={() => {
                    playSound('click');
                    setActiveLetter(letter);
                    setActivePrefix('');
                    setVisibleLimit(BROWSE_PAGE_SIZE);
                    setLetterWords(getLocalWordsByLetter(letter));
                  }}
                >
                  {letter}
                </button>
              ))}
            </nav>

            <div className="lexicon-letter-header">
              <div className="lexicon-letter-heading-group">
                <h1 id="lexicon-letter-heading" className="lexicon-letter-title">
                  {activePrefix || activeLetter}
                </h1>
                <button
                  type="button"
                  className={`lexicon-prefix-toggle${prefixOpen || activePrefix ? ' is-active' : ''}`}
                  aria-expanded={prefixOpen}
                  onClick={() => {
                    playSound('click');
                    setPrefixOpen((prev) => !prev);
                  }}
                >
                  {activePrefix ? `Prefix: ${activePrefix}` : 'More prefixes'}
                </button>
              </div>
              <span className="lexicon-letter-count">
                {letterLoading ? 'Loading words...' : wordCountLabel}
              </span>
            </div>

            {prefixOpen && (
              <div className="lexicon-prefix-grid" role="group" aria-label={`Filter ${activeLetter} by starting letters`}>
                <button
                  type="button"
                  className={`lexicon-prefix-btn${!activePrefix ? ' is-active' : ''}`}
                  aria-pressed={!activePrefix}
                  onClick={() => {
                    playSound('click');
                    setActivePrefix('');
                    setVisibleLimit(BROWSE_PAGE_SIZE);
                    setLetterWords(getLocalWordsByLetter(activeLetter));
                  }}
                >
                  All {activeLetter}
                </button>
                {twoLetterPrefixes.map((prefix) => {
                  const selected = activePrefix === prefix;
                  return (
                    <button
                      key={prefix}
                      type="button"
                      className={`lexicon-prefix-btn${selected ? ' is-active' : ''}`}
                      aria-pressed={selected}
                      onClick={() => {
                        playSound('click');
                        setActivePrefix(prefix);
                        setVisibleLimit(BROWSE_PAGE_SIZE);
                        setLetterWords(getLocalWordsByLetter(prefix));
                      }}
                    >
                      {prefix}
                    </button>
                  );
                })}
              </div>
            )}

            {letterWords.length === 0 ? (
              <p className="lexicon-empty">
                {letterLoading
                  ? `Loading words starting with ${activePrefix || activeLetter}...`
                  : `No entries loaded for ${activePrefix || activeLetter} yet. Try searching above or choosing another prefix.`}
              </p>
            ) : (
              <>
                <ul className="lexicon-index-list" aria-label={`Words starting with ${activePrefix || activeLetter}`}>
                  {visibleLetterWords.map((item) => (
                    <li key={item.word} className="lexicon-index-item">
                      <button
                        type="button"
                        className="lexicon-index-btn"
                        onClick={(e) => {
                          const titleEl = e.currentTarget.querySelector(
                            '.lexicon-index-word',
                          ) as HTMLElement | null;
                          openWord(item.word, titleEl ?? e.currentTarget);
                        }}
                      >
                        <span className="lexicon-index-head">
                          <span className="lexicon-index-word">{item.word}</span>
                          <span className="lexicon-index-pos">{item.partOfSpeech}</span>
                        </span>
                        <span className="lexicon-index-gloss">{item.gloss}</span>
                      </button>
                    </li>
                  ))}
                </ul>

                {remainingWords > 0 && (
                  <div className="lexicon-load-more-wrap">
                    <button
                      type="button"
                      className="lexicon-load-more-btn"
                      onClick={() => {
                        playSound('click');
                        setVisibleLimit((prev) => prev + BROWSE_PAGE_SIZE);
                      }}
                    >
                      Load more words ({remainingWords} left)
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {view === 'word' && (
          <article className="lexicon-detail" aria-labelledby="lexicon-word-heading">
            <button
              type="button"
              className="lexicon-back-link"
              onClick={handleBackFromWord}
            >
              <ArrowLeftIcon size={14} />
              <span>{previousView === 'browse' ? `Back to ${activePrefix || activeLetter}` : 'Back to The Lexicon'}</span>
            </button>

            <div className="lexicon-word-hero">
              {isViewingWotd && (
                <p className="lexicon-wotd-eyebrow" data-testid="lexicon-wotd-eyebrow">
                  Word of the Day · {todayWotd.dateLabel}
                </p>
              )}
              <h1 id="lexicon-word-heading" ref={wordTitleRef} className="lexicon-word-title">
                {displayTitle}
              </h1>

              {entry && (
                <div className="lexicon-phonetics-bar">
                  <button
                    type="button"
                    className={`lexicon-listen-btn${speaking ? ' is-speaking' : ''}`}
                    aria-label={`Pronounce ${entry.word}`}
                    onClick={handleListen}
                  >
                    <SoundOnIcon size={16} />
                    <span>{speaking ? 'Playing...' : 'Listen'}</span>
                  </button>

                  <div className="lexicon-pronunciation-meta">
                    {entry.pronunciation ? (
                      <span className="lexicon-respelling">{entry.pronunciation}</span>
                    ) : entry.phonetic ? (
                      <span className="lexicon-ipa">{entry.phonetic}</span>
                    ) : null}

                    {entry.syllables && entry.syllableCount && (
                      <span className="lexicon-syllables">
                        <SyllableDisplay
                          entry={{
                            pronunciation: entry.pronunciation ?? '',
                            syllables: entry.syllables,
                          }}
                        />
                      </span>
                    )}

                    {entry.pronunciation && entry.phonetic && (
                      <span className="lexicon-ipa">{entry.phonetic}</span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {entryLoading && (
              <div className="lexicon-skeleton" aria-live="polite" aria-label="Loading definition">
                <div className="lexicon-skel-line is-short" />
                <div className="lexicon-skel-line is-long" />
                <div className="lexicon-skel-line is-med" />
              </div>
            )}

            {!entryLoading && notFoundState && (
              <div className="lexicon-not-found lexicon-detail-body">
                <p className="lexicon-not-found-title">
                  {notFoundState.offline
                    ? `We could not reach the public dictionary for "${notFoundState.word}".`
                    : `No dictionary entry found for "${notFoundState.word}".`}
                </p>
                {notFoundState.suggestions.length > 0 && (
                  <div className="lexicon-related-group">
                    <span className="lexicon-section-label">Did you mean</span>
                    <div className="lexicon-chip-row">
                      {notFoundState.suggestions.map((s) => (
                        <button
                          key={s}
                          type="button"
                          className="lexicon-chip"
                          onClick={(e) => openWord(s, e.currentTarget)}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="lexicon-not-found-actions">
                  <button
                    type="button"
                    className="lexicon-open-btn is-secondary"
                    onClick={() => handleOpenBrowse(notFoundState.word.charAt(0) || 'A')}
                  >
                    Open Dictionary
                  </button>
                  <a
                    href={getCambridgeDictionaryUrl(notFoundState.word)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="lexicon-cambridge-link"
                  >
                    Open in Cambridge →
                  </a>
                </div>
              </div>
            )}

            {entry && (
              <div className="lexicon-detail-body">
                {entry.meanings.map((group) => (
                  <section key={group.partOfSpeech} className="lexicon-meaning-section">
                    <h2 className="lexicon-pos-heading">{group.partOfSpeech}</h2>
                    <ol className="lexicon-def-list">
                      {group.definitions.map((def, idx) => (
                        <li key={`${group.partOfSpeech}-${idx}`} className="lexicon-def-item">
                          <span className="lexicon-def-num" aria-hidden="true">
                            {idx + 1}
                          </span>
                          <div className="lexicon-def-content">
                            <p className="lexicon-def-text">{def.definition}</p>
                            {def.example && (
                              <p className="lexicon-def-example">“{def.example}”</p>
                            )}
                          </div>
                        </li>
                      ))}
                    </ol>
                  </section>
                ))}

                {(entry.synonyms.length > 0 || entry.antonyms.length > 0) && (
                  <div className="lexicon-related-grid">
                    {entry.synonyms.length > 0 && (
                      <div className="lexicon-related-group">
                        <span className="lexicon-section-label">Synonyms</span>
                        <div className="lexicon-chip-row">
                          {entry.synonyms.map((syn) => (
                            <button
                              key={syn}
                              type="button"
                              className="lexicon-chip is-synonym"
                              onClick={(e) => openWord(syn, e.currentTarget)}
                            >
                              {syn}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {entry.antonyms.length > 0 && (
                      <div className="lexicon-related-group">
                        <span className="lexicon-section-label">Antonyms</span>
                        <div className="lexicon-chip-row">
                          {entry.antonyms.map((ant) => (
                            <button
                              key={ant}
                              type="button"
                              className="lexicon-chip is-antonym"
                              onClick={(e) => openWord(ant, e.currentTarget)}
                            >
                              {ant}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {isViewingWotd && (
                  <figure
                    className="lexicon-wotd-thought"
                    aria-label="A Thought for Today"
                    data-testid="lexicon-wotd-thought"
                  >
                    <span className="lexicon-section-label">A Thought for Today</span>
                    <blockquote className="lexicon-wotd-quote">
                      “{todayWotd.thought.text}”
                    </blockquote>
                    <figcaption className="lexicon-wotd-author">
                      <cite>{todayWotd.thought.author}</cite>
                    </figcaption>
                  </figure>
                )}

                <footer className="lexicon-source-footer">
                  <span>
                    {entry.source === 'bank'
                      ? 'Entry from CLSL Word Bank'
                      : entry.source === 'merged'
                        ? 'Definitions via Free Dictionary API (Wiktionary) and CLSL Word Bank'
                        : 'Definitions via Free Dictionary API (Wiktionary)'}
                  </span>
                  <a
                    href={getCambridgeDictionaryUrl(entry.word)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="lexicon-cambridge-link"
                  >
                    Open in Cambridge →
                  </a>
                </footer>
              </div>
            )}
          </article>
        )}
      </main>
    </div>
  );
}
