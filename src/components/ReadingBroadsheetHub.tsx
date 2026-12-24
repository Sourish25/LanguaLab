import { useEffect, useMemo, useState } from 'react';
import {
  BROADSHEET_COLUMNS,
  BROADSHEET_DISPATCHES,
  NOTA_BENE_ITEMS,
  type BroadsheetDispatch,
  type ReadingSectionName,
} from '../data/readingBroadsheet';
import { playSound } from '../domain/soundFx';
import { ArrowLeftIcon, SkillIcon } from './Icons';

interface BroadsheetState {
  readIds: string[];
  savedIds: string[];
}

const STORAGE_KEY = 'langualab:reading-broadsheet:v1';

function readAllState(): Record<string, BroadsheetState> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, BroadsheetState>;
  } catch {
    return {};
  }
}

function loadUserState(studentKey: string): BroadsheetState {
  const norm = studentKey.trim() || 'guest';
  const entry = readAllState()[norm];
  if (!entry) return { readIds: [], savedIds: [] };
  return {
    readIds: Array.isArray(entry.readIds) ? entry.readIds : [],
    savedIds: Array.isArray(entry.savedIds) ? entry.savedIds : [],
  };
}

function saveUserState(studentKey: string, state: BroadsheetState): void {
  const norm = studentKey.trim() || 'guest';
  const all = readAllState();
  all[norm] = state;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors.
  }
}

export interface ReadingBroadsheetHubProps {
  studentKey: string;
  sectionFilter?: ReadingSectionName;
  searchQuery?: string;
  onPracticeSection: (section: ReadingSectionName) => void;
}

export function ReadingBroadsheetHub({
  studentKey,
  sectionFilter,
  searchQuery = '',
  onPracticeSection,
}: ReadingBroadsheetHubProps) {
  const [userState, setUserState] = useState<BroadsheetState>(() => loadUserState(studentKey));
  const [filter, setFilter] = useState<'all' | 'saved' | 'unread'>('all');
  const [openDispatchId, setOpenDispatchId] = useState<string | null>(null);
  const [lensTab, setLensTab] = useState<'thesis' | 'vocab' | 'question'>('thesis');

  useEffect(() => {
    setUserState(loadUserState(studentKey));
  }, [studentKey]);

  const readSet = useMemo(() => new Set(userState.readIds), [userState.readIds]);
  const savedSet = useMemo(() => new Set(userState.savedIds), [userState.savedIds]);

  const toggleSaved = (id: string) => {
    playSound('click');
    setUserState((prev) => {
      const nextSaved = prev.savedIds.includes(id)
        ? prev.savedIds.filter((item) => item !== id)
        : [...prev.savedIds, id];
      const next = { ...prev, savedIds: nextSaved };
      saveUserState(studentKey, next);
      return next;
    });
  };

  const markRead = (id: string) => {
    setUserState((prev) => {
      if (prev.readIds.includes(id)) return prev;
      const next = { ...prev, readIds: [...prev.readIds, id] };
      saveUserState(studentKey, next);
      return next;
    });
  };

  const openDispatch = (dispatch: BroadsheetDispatch) => {
    playSound('click');
    setOpenDispatchId(dispatch.id);
    setLensTab('thesis');
  };

  const activeDispatch = openDispatchId
    ? BROADSHEET_DISPATCHES.find((d) => d.id === openDispatchId) ?? null
    : null;

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const scopedDispatches = useMemo(
    () =>
      sectionFilter
        ? BROADSHEET_DISPATCHES.filter((d) => d.linkedSection === sectionFilter)
        : BROADSHEET_DISPATCHES,
    [sectionFilter],
  );

  const scopedNotaBene = useMemo(
    () =>
      sectionFilter
        ? NOTA_BENE_ITEMS.filter((nb) => nb.linkedSection === sectionFilter)
        : NOTA_BENE_ITEMS,
    [sectionFilter],
  );

  const scopedReadCount = scopedDispatches.filter((d) => readSet.has(d.id)).length;
  const scopedSavedCount = scopedDispatches.filter((d) => savedSet.has(d.id)).length;

  const matchesFilter = (dispatch: BroadsheetDispatch) => {
    if (sectionFilter && dispatch.linkedSection !== sectionFilter) return false;
    if (filter === 'saved' && !savedSet.has(dispatch.id)) return false;
    if (filter === 'unread' && readSet.has(dispatch.id)) return false;
    if (!normalizedQuery) return true;
    const hay = `${dispatch.headline} ${dispatch.teaser} ${dispatch.sourceDesk} ${dispatch.linkedSection}`.toLowerCase();
    return hay.includes(normalizedQuery);
  };

  // ---- INLINE BROADSHEET READER ----
  if (activeDispatch) {
    const isRead = readSet.has(activeDispatch.id);
    const isSaved = savedSet.has(activeDispatch.id);
    const colMeta = BROADSHEET_COLUMNS.find((c) => c.id === activeDispatch.column);

    return (
      <section className="panel-card stack-md" aria-label={`Reading Dispatch: ${activeDispatch.headline}`}>
        <div
          className="row-between"
          style={{
            flexWrap: 'wrap',
            gap: '10px',
            paddingBottom: '12px',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div className="row-wrap" style={{ gap: '8px' }}>
            <span className="status-tag status-tag-passed">{colMeta?.title ?? 'Chronicle'}</span>
            <span className="status-tag status-tag-neutral">{activeDispatch.sourceDesk}</span>
            <span className="status-tag status-tag-neutral">{activeDispatch.level}</span>
            <span className="meta-label">{activeDispatch.readTime} read</span>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              playSound('click');
              setOpenDispatchId(null);
            }}
          >
            <ArrowLeftIcon size={16} />
            <span>{sectionFilter ? `Back to ${sectionFilter}` : 'Back to Chronicle'}</span>
          </button>
        </div>

        <header className="stack-sm">
          <h2 style={{ fontSize: 'clamp(1.45rem, 3vw, 1.9rem)', margin: 0, lineHeight: 1.2 }}>
            {activeDispatch.headline}
          </h2>
          <p className="muted-copy" style={{ fontSize: '0.94rem', margin: 0 }}>
            {activeDispatch.teaser}
          </p>
        </header>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
            gap: '20px',
            alignItems: 'start',
          }}
        >
          {/* Numbered editorial paragraphs */}
          <article className="stack-md" style={{ minWidth: 0 }}>
            {activeDispatch.paragraphs.map((para, idx) => (
              <p
                key={`${activeDispatch.id}-p-${idx}`}
                style={{
                  margin: 0,
                  fontSize: '0.98rem',
                  lineHeight: 1.75,
                  color: 'var(--text-primary)',
                }}
              >
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.78rem',
                    color: 'var(--accent-lime-text)',
                    marginRight: '8px',
                  }}
                >
                  [{idx + 1}]
                </span>
                {para}
              </p>
            ))}

            <div className="row-wrap" style={{ gap: '8px', paddingTop: '8px' }}>
              <button
                type="button"
                className={isRead ? 'btn btn-secondary btn-sm' : 'btn btn-primary btn-sm'}
                onClick={() => {
                  playSound('success');
                  markRead(activeDispatch.id);
                }}
              >
                {isRead ? 'Marked as Read' : 'Mark as Read'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => toggleSaved(activeDispatch.id)}
              >
                {isSaved ? 'Saved to List' : 'Save for Later'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  playSound('start');
                  onPracticeSection(activeDispatch.linkedSection);
                }}
              >
                Practice {activeDispatch.linkedSection} MCQs
              </button>
            </div>
          </article>

          {/* Unique CLSL Margin Lens side panel */}
          <aside
            aria-label="Margin Lens reading guide"
            style={{
              padding: '14px 16px',
              borderRadius: 'var(--radius-tile)',
              background: 'var(--bg-pill)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div className="row-between" style={{ gap: '8px' }}>
              <strong style={{ fontSize: '0.86rem', color: 'var(--accent-lime-text)' }}>
                Margin Lens
              </strong>
              <span className="meta-label">Reader Aid</span>
            </div>

            <div className="row-wrap" style={{ gap: '6px' }} role="tablist" aria-label="Margin Lens tools">
              <button
                type="button"
                role="tab"
                aria-selected={lensTab === 'thesis'}
                className={`btn btn-sm ${lensTab === 'thesis' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setLensTab('thesis')}
              >
                Thesis &amp; Tone
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={lensTab === 'vocab'}
                className={`btn btn-sm ${lensTab === 'vocab' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setLensTab('vocab')}
              >
                Vocab ({activeDispatch.keyVocab.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={lensTab === 'question'}
                className={`btn btn-sm ${lensTab === 'question' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setLensTab('question')}
              >
                Reflect
              </button>
            </div>

            {lensTab === 'thesis' && (
              <div className="stack-sm">
                <div>
                  <span className="meta-label">Core Thesis</span>
                  <p style={{ margin: '4px 0 0', fontSize: '0.88rem', lineHeight: 1.55 }}>
                    {activeDispatch.thesis}
                  </p>
                </div>
                <div style={{ paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                  <span className="meta-label">Register &amp; Tone</span>
                  <p className="muted-copy" style={{ margin: '4px 0 0', fontSize: '0.85rem' }}>
                    {activeDispatch.tone}
                  </p>
                </div>
              </div>
            )}

            {lensTab === 'vocab' && (
              <ul className="stack-sm" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
                {activeDispatch.keyVocab.map((v) => (
                  <li
                    key={v.term}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 'var(--radius-control)',
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <strong style={{ color: 'var(--accent-lime-text)', fontSize: '0.88rem' }}>
                      {v.term}
                    </strong>
                    <p className="muted-copy" style={{ margin: '2px 0 0', fontSize: '0.82rem' }}>
                      {v.meaning}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            {lensTab === 'question' && (
              <div className="stack-sm">
                <span className="meta-label">Critical Question</span>
                <p style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.6 }}>
                  {activeDispatch.criticalQuestion}
                </p>
              </div>
            )}
          </aside>
        </div>
      </section>
    );
  }

  // ---- 3-COLUMN ALDAILY-INSPIRED CLSL CHRONICLE ----
  return (
    <section className="panel-card stack-md" aria-labelledby="clsl-chronicle-heading">
      {/* Broadsheet Masthead */}
      <div
        style={{
          borderBottom: '2px solid var(--border-control)',
          paddingBottom: '12px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: '12px',
        }}
      >
        <div>
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '0.72rem',
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: 'var(--accent-lime-text)',
              display: 'block',
              marginBottom: '4px',
            }}
          >
            {sectionFilter
              ? `CLSL Reading Digest · ${sectionFilter}`
              : 'CLSL Reading Digest · Essays, Articles & Case Dispatches'}
          </span>
          <h2 id="clsl-chronicle-heading" style={{ fontSize: sectionFilter ? '1.35rem' : '1.65rem', margin: 0, letterSpacing: '0.02em' }}>
            {sectionFilter ? `${sectionFilter} Dispatches` : 'The CLSL Chronicle'}
          </h2>
          <p className="muted-copy" style={{ fontSize: '0.84rem', margin: '4px 0 0' }}>
            {sectionFilter
              ? `Curated ${sectionFilter.toLowerCase()} pieces with an interactive Margin Lens.`
              : 'Browse concise features, essays, and case studies with an interactive Margin Lens.'}
          </p>
        </div>

        <div className="row-wrap" style={{ gap: '6px' }}>
          <span className="status-tag status-tag-neutral">
            Read: {scopedReadCount}/{scopedDispatches.length}
          </span>
          <span className="status-tag status-tag-neutral">
            Saved: {scopedSavedCount}
          </span>
        </div>
      </div>

      {/* Filter pills */}
      <div className="row-wrap" style={{ gap: '6px' }} role="group" aria-label="Filter Chronicle dispatches">
        {(['all', 'unread', 'saved'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            aria-pressed={filter === mode}
            className={`btn btn-sm ${filter === mode ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              playSound('select');
              setFilter(mode);
            }}
          >
            {mode === 'all' ? 'All Dispatches' : mode === 'unread' ? 'Unread' : `Saved (${scopedSavedCount})`}
          </button>
        ))}
      </div>

      {/* Single-section grid OR 3-column broadsheet layout */}
      {sectionFilter ? (
        (() => {
          const items = scopedDispatches.filter(matchesFilter);
          return items.length === 0 ? (
            <p className="muted-copy" style={{ fontSize: '0.84rem', margin: 0 }}>
              No {sectionFilter.toLowerCase()} dispatches match this filter.
            </p>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
                gap: '16px',
              }}
            >
              {items.map((item) => {
                const isRead = readSet.has(item.id);
                const isSaved = savedSet.has(item.id);
                return (
                  <article
                    key={item.id}
                    style={{
                      borderTop: '2px solid var(--accent-lime)',
                      paddingTop: '12px',
                      paddingBottom: '12px',
                      borderBottom: '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <div className="row-between" style={{ gap: '6px', flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.72rem',
                          color: 'var(--accent-orange-text)',
                        }}
                      >
                        {item.sourceDesk} · {item.readTime}
                      </span>
                      <span className="meta-label">
                        {isRead ? 'Read' : isSaved ? 'Saved' : item.level}
                      </span>
                    </div>
                    <h4 style={{ fontSize: '1rem', margin: 0, lineHeight: 1.32 }}>
                      {item.headline}
                    </h4>
                    <p className="muted-copy" style={{ fontSize: '0.83rem', margin: 0, lineHeight: 1.5 }}>
                      {item.teaser}
                    </p>
                    <div className="row-wrap" style={{ gap: '8px', alignItems: 'center', marginTop: 'auto', paddingTop: '4px' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                        onClick={() => openDispatch(item)}
                      >
                        Read more...
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '4px 9px', fontSize: '0.76rem' }}
                        onClick={() => toggleSaved(item.id)}
                      >
                        {isSaved ? 'Saved' : 'Save'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          );
        })()
      ) : (
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))',
          gap: '16px',
        }}
      >
        {BROADSHEET_COLUMNS.map((col) => {
          const items = BROADSHEET_DISPATCHES.filter(
            (d) => d.column === col.id && matchesFilter(d),
          );
          return (
            <div
              key={col.id}
              style={{
                borderTop: '2px solid var(--accent-lime)',
                paddingTop: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              <div>
                <h3 style={{ fontSize: '1.08rem', margin: 0, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  {col.title}
                </h3>
                <span className="muted-copy" style={{ fontSize: '0.78rem' }}>
                  {col.subtitle}
                </span>
              </div>

              {items.length === 0 ? (
                <p className="muted-copy" style={{ fontSize: '0.84rem', margin: 0 }}>
                  No dispatches match this filter.
                </p>
              ) : (
                items.map((item) => {
                  const isRead = readSet.has(item.id);
                  const isSaved = savedSet.has(item.id);
                  return (
                    <article
                      key={item.id}
                      style={{
                        paddingBottom: '12px',
                        borderBottom: '1px solid var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                      }}
                    >
                      <div className="row-between" style={{ gap: '6px', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: '0.72rem',
                            color: 'var(--accent-orange-text)',
                          }}
                        >
                          {item.sourceDesk} · {item.readTime}
                        </span>
                        <span className="meta-label">
                          {isRead ? 'Read' : isSaved ? 'Saved' : item.level}
                        </span>
                      </div>

                      <h4 style={{ fontSize: '0.98rem', margin: 0, lineHeight: 1.32 }}>
                        {item.headline}
                      </h4>
                      <p className="muted-copy" style={{ fontSize: '0.82rem', margin: 0, lineHeight: 1.48 }}>
                        {item.teaser}
                      </p>

                      <div className="row-wrap" style={{ gap: '8px', alignItems: 'center', marginTop: '2px' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                          onClick={() => openDispatch(item)}
                        >
                          Read more...
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '4px 9px', fontSize: '0.76rem' }}
                          onClick={() => toggleSaved(item.id)}
                        >
                          {isSaved ? 'Saved' : 'Save'}
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          );
        })}
      </div>
      )}

      {/* Signature Nota Bene strip */}
      <div
        aria-label="Nota Bene reading notes"
        style={{
          borderTop: '2px solid var(--accent-orange)',
          paddingTop: '12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div className="row-between" style={{ gap: '8px', flexWrap: 'wrap' }}>
          <strong style={{ fontSize: '0.9rem', letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--accent-orange-text)' }}>
            Nota Bene · Reading Signals
          </strong>
          <span className="meta-label">Mark well before starting MCQs</span>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
            gap: '10px',
          }}
        >
          {scopedNotaBene.map((nb) => (
            <div
              key={nb.id}
              style={{
                padding: '10px 12px',
                borderRadius: 'var(--radius-control)',
                background: 'var(--bg-pill)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <div className="row-wrap" style={{ gap: '6px', alignItems: 'center' }}>
                <SkillIcon skill="reading" size={14} />
                <strong style={{ fontSize: '0.82rem' }}>{nb.label}</strong>
              </div>
              <p className="muted-copy" style={{ fontSize: '0.79rem', margin: 0, lineHeight: 1.45 }}>
                {nb.note}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
