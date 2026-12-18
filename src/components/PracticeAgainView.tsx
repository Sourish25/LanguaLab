import { useMemo, useRef, useState } from 'react';
import { playSound } from '../domain/soundFx';
import { getMistakeTopic, topicKey } from '../domain/topics';
import { parseYouTubeUrl } from '../domain/youtube';
import type { ActiveSkill, MistakeRecord } from '../types/domain';

export interface PracticeAgainViewProps {
  mistakes: MistakeRecord[];
  searchQuery?: string;
  onRetrySingleMistake: (mistakeId: string, chosenIndex: 0 | 1 | 2 | 3) => { cleared: boolean };
  onStartPracticeQuiz: (filteredMistakes: MistakeRecord[]) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function PracticeAgainView({
  mistakes,
  searchQuery = '',
  onRetrySingleMistake,
  onStartPracticeQuiz,
}: PracticeAgainViewProps) {
  const [skillFilter, setSkillFilter] = useState<'all' | ActiveSkill>('all');
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [attemptFeedback, setAttemptFeedback] = useState<Record<string, { ok: boolean; message: string }>>({});
  const [sessionClearedIds, setSessionClearedIds] = useState<Record<string, boolean>>({});
  const fieldsetRefs = useRef<Record<string, HTMLFieldSetElement | null>>({});

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const practicePool = useMemo(
    () => mistakes.filter((m) => m.status === 'unresolved' || Boolean(sessionClearedIds[m.id])),
    [mistakes, sessionClearedIds],
  );

  const unresolvedCount = useMemo(
    () => mistakes.filter((m) => m.status === 'unresolved').length,
    [mistakes],
  );

  const sessionClearedCount = useMemo(
    () => Object.values(sessionClearedIds).filter(Boolean).length,
    [sessionClearedIds],
  );

  const availableTopics = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of practicePool) {
      const t = getMistakeTopic(m);
      const k = topicKey(t);
      if (k && !map.has(k)) map.set(k, t);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [practicePool]);

  const filteredQuestions = useMemo(() => {
    return practicePool.filter((m) => {
      const mTopic = getMistakeTopic(m);
      if (skillFilter !== 'all' && m.skill !== skillFilter) return false;
      if (topicFilter !== 'all' && topicKey(mTopic) !== topicKey(topicFilter)) return false;
      if (normalizedQuery) {
        const haystack = `${m.prompt} ${m.assignmentTitle} ${m.skill} ${mTopic}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [practicePool, skillFilter, topicFilter, normalizedQuery]);

  const pendingFiltered = useMemo(
    () => filteredQuestions.filter((m) => m.status === 'unresolved'),
    [filteredQuestions],
  );

  const handleSubmitAttempt = (mistake: MistakeRecord, advanceFocus = false) => {
    if (mistake.status === 'cleared' || sessionClearedIds[mistake.id]) return;
    const chosen = selectedAnswers[mistake.id];
    if (chosen !== 0 && chosen !== 1 && chosen !== 2 && chosen !== 3) {
      playSound('error');
      setAttemptFeedback((prev) => ({
        ...prev,
        [mistake.id]: { ok: false, message: 'Select an answer option before submitting.' },
      }));
      return;
    }

    const { cleared } = onRetrySingleMistake(mistake.id, chosen);
    if (cleared) {
      playSound('success');
      setSessionClearedIds((prev) => ({ ...prev, [mistake.id]: true }));
      setAttemptFeedback((prev) => ({
        ...prev,
        [mistake.id]: {
          ok: true,
          message: `Correct! Cleared from pending mistakes (Section ${mistake.sectionNumber} updated).`,
        },
      }));
    } else {
      playSound('error');
      setAttemptFeedback((prev) => ({
        ...prev,
        [mistake.id]: {
          ok: false,
          message: 'Incorrect. Try another option carefully.',
        },
      }));
    }

    if (advanceFocus && cleared) {
      const currentIdx = filteredQuestions.findIndex((item) => item.id === mistake.id);
      const isStillPending = (item: MistakeRecord) =>
        item.id !== mistake.id && item.status === 'unresolved' && !sessionClearedIds[item.id];
      const nextPending =
        filteredQuestions.slice(currentIdx + 1).find(isStillPending) ??
        filteredQuestions.slice(0, Math.max(0, currentIdx)).find(isStillPending);
      if (nextPending) {
        const nextFieldset = fieldsetRefs.current[nextPending.id];
        const firstRadio = nextFieldset?.querySelector<HTMLInputElement>('input[type="radio"]');
        firstRadio?.focus();
      }
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="panel-card scroll-reveal">
        <div className="section-header-row">
          <div>
            <h1>Practice Again</h1>
            <p className="muted-copy">
              Reattempt the questions you missed without seeing your previous answers. Answer correctly to clear each item.
            </p>
          </div>
          {pendingFiltered.length > 0 && (
            <button
              type="button"
              className="btn btn-mistake"
              onClick={() => {
                playSound('start');
                onStartPracticeQuiz(pendingFiltered);
              }}
            >
              Start Practice Again Quiz ({pendingFiltered.length})
            </button>
          )}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))',
            gap: '0.85rem',
            marginTop: '0.5rem',
          }}
        >
          <div className="section-pill-row">
            <span>Remaining to Practice</span>
            <strong style={{ color: unresolvedCount > 0 ? 'var(--accent-orange-text)' : 'var(--accent-lime-text)' }}>
              {unresolvedCount}
            </strong>
          </div>
          <div className="section-pill-row">
            <span>Cleared This Session</span>
            <strong style={{ color: 'var(--accent-lime-text)' }}>{sessionClearedCount}</strong>
          </div>
        </div>
      </div>

      {practicePool.length > 0 && (
        <div role="search">
          <div className="filter-toolbar" aria-label="Filter practice again questions">
            <div className="field-group">
              <label htmlFor="filter-practice-skill">Skill</label>
              <select
                id="filter-practice-skill"
                className="field-control"
                value={skillFilter}
                onChange={(e) => setSkillFilter(e.target.value as 'all' | ActiveSkill)}
              >
                <option value="all">All 4 Skills</option>
                <option value="grammar">Grammar</option>
                <option value="vocabulary">Vocabulary</option>
                <option value="listening">Listening</option>
                <option value="reading">Reading</option>
              </select>
            </div>

            <div className="field-group">
              <label htmlFor="filter-practice-topic">Topic</label>
              <select
                id="filter-practice-topic"
                className="field-control"
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value)}
              >
                <option value="all">All Topics ({availableTopics.length})</option>
                {availableTopics.map((topicName) => (
                  <option key={topicName} value={topicName}>
                    {topicName}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {filteredQuestions.length === 0 ? (
        <div className="empty-state-box">
          <h3>
            {practicePool.length === 0
              ? 'No Wrong Answers Pending Practice'
              : 'No Questions Match Current Filters'}
          </h3>
          <p className="muted-copy">
            {practicePool.length === 0
              ? 'You have zero unresolved wrong answers right now. Any missed questions from assessments or skill practice will appear here for a blind reattempt.'
              : 'Try switching the skill, topic filter, or search query to practice other missed questions.'}
          </p>
        </div>
      ) : (
        <div className="mistake-list">
          {filteredQuestions.map((mistake) => {
            const parsedYt = mistake.youtube
              ? parseYouTubeUrl(mistake.youtube.url) ??
                (mistake.youtube.videoId
                  ? parseYouTubeUrl(`https://www.youtube.com/watch?v=${mistake.youtube.videoId}`)
                  : null)
              : null;
            const feedback = attemptFeedback[mistake.id];
            const selected = selectedAnswers[mistake.id];
            const isCleared = mistake.status === 'cleared' || Boolean(sessionClearedIds[mistake.id]);
            const mistakeTopic = getMistakeTopic(mistake);

            return (
              <article
                key={mistake.id}
                className={`mistake-card scroll-reveal ${!isCleared ? 'mistake-card-pending' : ''}`}
              >
                <div className="mistake-meta-strip">
                  <span className={`status-tag ${isCleared ? 'status-tag-passed' : 'status-tag-blocked'}`}>
                    {isCleared ? 'Cleared' : 'Practice Again'}
                  </span>
                  <span className="meta-label">Topic: {mistakeTopic}</span>
                  <span className="meta-label">Skill: {mistake.skill}</span>
                  <span className="meta-label">Section {mistake.sectionNumber}</span>
                  <span className="meta-label">{mistake.assignmentTitle}</span>
                </div>

                {mistake.passage && (
                  <details className="reading-passage-box" style={{ padding: '0.85rem 1rem' }}>
                    <summary style={{ cursor: 'pointer', fontWeight: 700 }}>
                      Reading Passage: {mistake.passage.title} ({mistake.passage.paragraphs.length} paragraphs)
                    </summary>
                    <div style={{ marginTop: '0.75rem' }}>
                      {mistake.passage.paragraphs.map((para, idx) => (
                        <p key={idx} className="passage-paragraph" style={{ fontSize: '0.95rem' }}>
                          <span className="paragraph-index">[{idx + 1}]</span>
                          {para}
                        </p>
                      ))}
                    </div>
                  </details>
                )}

                {mistake.youtube && (
                  <div className="youtube-box" style={{ padding: '0.75rem 0.95rem' }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '0.5rem',
                        alignItems: 'center',
                      }}
                    >
                      <strong>
                        Listening Clip: {mistake.youtube.title} ({mistake.youtube.channel})
                      </strong>
                      {parsedYt && (
                        <a
                          href={parsedYt.watchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-secondary btn-sm"
                        >
                          Open YouTube Video
                        </a>
                      )}
                    </div>
                  </div>
                )}

                <h3 style={{ fontSize: '1.08rem' }}>{mistake.prompt}</h3>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  <fieldset
                    ref={(el) => {
                      fieldsetRefs.current[mistake.id] = el;
                    }}
                    className="mcq-fieldset"
                    onKeyDown={(e) => {
                      if (
                        e.key === 'Enter' &&
                        !e.repeat &&
                        !e.ctrlKey &&
                        !e.metaKey &&
                        !e.altKey &&
                        !e.shiftKey &&
                        selected !== undefined &&
                        !isCleared
                      ) {
                        const target = e.target as HTMLElement | null;
                        if (target && (target.tagName === 'BUTTON' || target.tagName === 'A' || target.tagName === 'SUMMARY')) {
                          return;
                        }
                        e.preventDefault();
                        handleSubmitAttempt(mistake, true);
                      }
                    }}
                  >
                    <legend style={{ fontWeight: 700, fontSize: '0.9rem', marginBottom: '0.4rem' }}>
                      Select your answer:
                    </legend>
                    {mistake.options.map((opt, optIdx) => (
                      <label key={optIdx} className="mcq-option-label">
                        <input
                          type="radio"
                          name={`practice-again-${mistake.id}`}
                          value={optIdx}
                          checked={selected === optIdx}
                          disabled={isCleared}
                          onChange={() => {
                            playSound('select');
                            setSelectedAnswers((prev) => ({ ...prev, [mistake.id]: optIdx }));
                            setAttemptFeedback((prev) => {
                              const current = prev[mistake.id];
                              if (!current || current.ok) return prev;
                              const next = { ...prev };
                              delete next[mistake.id];
                              return next;
                            });
                          }}
                        />
                        <span>
                          <strong>{OPTION_LETTERS[optIdx]}.</strong> {opt}
                        </span>
                      </label>
                    ))}
                  </fieldset>

                  {feedback && (
                    <div
                      role="status"
                      style={{
                        padding: '0.75rem 0.95rem',
                        borderRadius: 'var(--radius-control)',
                        background: feedback.ok ? 'var(--accent-lime-soft)' : 'var(--accent-orange-soft)',
                        border: `1px solid ${feedback.ok ? 'var(--accent-lime)' : 'var(--accent-orange)'}`,
                      }}
                    >
                      <strong
                        style={{
                          fontSize: '0.88rem',
                          color: feedback.ok ? 'var(--accent-lime-text)' : 'var(--accent-orange-text)',
                        }}
                      >
                        {feedback.message}
                      </strong>
                      {isCleared && (
                        <p style={{ marginTop: '6px', fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                          <strong>Logic / Concept:</strong> {mistake.explanation}
                        </p>
                      )}
                    </div>
                  )}

                  {!isCleared && (
                    <div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => handleSubmitAttempt(mistake, false)}
                      >
                        Submit Answer
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
