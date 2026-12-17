import { useEffect, useMemo, useRef, useState } from 'react';
import { evaluateWritingAuthorship, isBurstInsertion } from '../domain/antiAi';
import { computeWritingAnalytics } from '../domain/levels';
import { playSound } from '../domain/soundFx';
import { formatDurationLabel, formatTimerClock } from '../domain/time';
import { checkWritingWordLimit, countWords } from '../domain/writingSpeaking';
import type { WritingPrompt, WritingSubmission } from '../types/domain';
import { ShieldIcon, TimerIcon, WritingIcon } from './Icons';

export interface WritingViewProps {
  prompts: WritingPrompt[];
  submissions: WritingSubmission[];
  classroomName: string;
  searchQuery?: string;
  onBackToHome?: () => void;
  onSubmitWriting: (payload: {
    prompt: WritingPrompt;
    responseText: string;
    timeSpentMs: number;
    authorship?: WritingSubmission['authorship'];
  }) => WritingSubmission;
}

export function WritingView({
  prompts,
  submissions,
  classroomName,
  searchQuery = '',
  onBackToHome,
  onSubmitWriting,
}: WritingViewProps) {
  const [selectedPromptId, setSelectedPromptId] = useState<string>(() => prompts[0]?.id ?? '');
  const [draftText, setDraftText] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [lastSubmitted, setLastSubmitted] = useState<WritingSubmission | null>(null);

  const sessionStartRef = useRef<number>(Date.now());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const keystrokesRef = useRef<number>(0);
  const burstInsertionsRef = useRef<number>(0);
  const blockedPasteRef = useRef<number>(0);
  const isComposingRef = useRef<boolean>(false);
  const [integrityNotice, setIntegrityNotice] = useState<string | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const visiblePrompts = useMemo(() => {
    if (!normalizedQuery) return prompts;
    return prompts.filter((p) => {
      const haystack = `${p.topic} ${p.instructions} ${p.teacherName ?? ''}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [prompts, normalizedQuery]);

  const visibleSubmissions = useMemo(() => {
    if (!normalizedQuery) return submissions;
    return submissions.filter((s) => {
      const haystack = `${s.topic} ${s.responseText} ${s.teacherFeedback ?? ''}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [submissions, normalizedQuery]);

  const selectedPrompt = useMemo(
    () =>
      visiblePrompts.find((p) => p.id === selectedPromptId) ??
      prompts.find((p) => p.id === selectedPromptId) ??
      visiblePrompts[0] ??
      prompts[0] ??
      null,
    [visiblePrompts, prompts, selectedPromptId],
  );

  const prevPromptIdRef = useRef<string | null>(selectedPrompt?.id ?? null);

  useEffect(() => {
    if (selectedPrompt && selectedPrompt.id !== selectedPromptId) {
      setSelectedPromptId(selectedPrompt.id);
    }
  }, [selectedPrompt, selectedPromptId]);

  useEffect(() => {
    const nextId = selectedPrompt?.id ?? null;
    if (prevPromptIdRef.current !== nextId) {
      prevPromptIdRef.current = nextId;
      const now = Date.now();
      sessionStartRef.current = now;
      setNowMs(now);
    }
    if (!selectedPrompt) return;
    const timerId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(timerId);
  }, [selectedPrompt?.id]);

  const handleSelectPrompt = (promptId: string) => {
    if (promptId === selectedPromptId) return;
    playSound('click');
    setSelectedPromptId(promptId);
    setDraftText('');
    setSubmitError(null);
    setLastSubmitted(null);
    setIntegrityNotice(null);
    keystrokesRef.current = 0;
    burstInsertionsRef.current = 0;
    blockedPasteRef.current = 0;
    const now = Date.now();
    sessionStartRef.current = now;
    setNowMs(now);
  };

  const wordCount = countWords(draftText);
  const elapsedMs = Math.max(0, nowMs - sessionStartRef.current);
  const limitCheck = selectedPrompt
    ? checkWritingWordLimit(wordCount, selectedPrompt.minWords, selectedPrompt.maxWords)
    : null;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedPrompt) return;
    setSubmitError(null);

    const check = checkWritingWordLimit(wordCount, selectedPrompt.minWords, selectedPrompt.maxWords);
    if (!check.valid) {
      playSound('error');
      setSubmitError(check.message);
      return;
    }

    const timeSpentMs = Math.max(0, Date.now() - sessionStartRef.current);
    const authorshipReport = evaluateWritingAuthorship(
      {
        typedKeystrokes: keystrokesRef.current,
        burstInsertions: burstInsertionsRef.current,
        blockedPasteAttempts: blockedPasteRef.current,
      },
      wordCount,
    );
    const created = onSubmitWriting({
      prompt: selectedPrompt,
      responseText: draftText,
      timeSpentMs,
      authorship: {
        typedKeystrokes: keystrokesRef.current,
        burstInsertions: burstInsertionsRef.current,
        blockedPasteAttempts: blockedPasteRef.current,
        flagged: authorshipReport.flagged,
        summary: authorshipReport.summary,
      },
    });
    playSound('success');
    setLastSubmitted(created);
    setDraftText('');
    setIntegrityNotice(null);
    keystrokesRef.current = 0;
    burstInsertionsRef.current = 0;
    blockedPasteRef.current = 0;
    const now = Date.now();
    sessionStartRef.current = now;
    setNowMs(now);
  };

  const submissionsByPrompt = useMemo(() => {
    const map = new Map<string, number>();
    for (const sub of submissions) {
      map.set(sub.promptId, (map.get(sub.promptId) ?? 0) + 1);
    }
    return map;
  }, [submissions]);

  const writingAnalytics = useMemo(
    () =>
      computeWritingAnalytics({
        writingPrompts: prompts,
        writingSubmissions: submissions,
      } as Parameters<typeof computeWritingAnalytics>[0]),
    [prompts, submissions],
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="page-header-row">
        <div className="page-title-block">
          <div className="row-wrap">
            <h1>Writing Practice</h1>
            <span className="status-tag status-tag-passed">
              {writingAnalytics.completionPercent}% Complete
            </span>
          </div>
          <p className="page-subtitle">
            {classroomName} · Word-range essay responses
          </p>
        </div>
        <div className="row-wrap">
          <div className="shield-note">
            <ShieldIcon size={14} />
            <span>Original Typing Protected</span>
          </div>
          {onBackToHome && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                onBackToHome();
              }}
            >
              Back to Skill Lab
            </button>
          )}
        </div>
      </div>

      <section className="skill-analytics-strip" aria-label="Writing analytics">
        <article className="bento-card">
          <span className="kpi-label">Completion</span>
          <span className="kpi-value">{writingAnalytics.completionPercent}%</span>
          <progress
            className="skill-progress-bar"
            value={writingAnalytics.completionPercent}
            max={100}
            aria-label={`Writing completion ${writingAnalytics.completionPercent}%`}
          />
          <span className="muted-copy" style={{ fontSize: '0.8rem' }}>
            {writingAnalytics.completedTopics} / {writingAnalytics.totalTopics} topics completed
          </span>
        </article>
        <article className="bento-card">
          <span className="kpi-label">Original Typing Rate</span>
          <span className="kpi-value">
            {writingAnalytics.originalRatePercent !== null
              ? `${writingAnalytics.originalRatePercent}%`
              : '--'}
          </span>
          <span className="muted-copy" style={{ fontSize: '0.8rem' }}>
            {writingAnalytics.verifiedSubmissions} verified · {writingAnalytics.flaggedSubmissions} flagged
          </span>
        </article>
        <article className="bento-card">
          <span className="kpi-label">Teacher Reviewed</span>
          <span className="kpi-value">{writingAnalytics.reviewedSubmissions}</span>
          <span className="muted-copy" style={{ fontSize: '0.8rem' }}>
            {writingAnalytics.averageWords !== null
              ? `Avg ${writingAnalytics.averageWords} words per submission`
              : 'Submit an essay to track average length'}
          </span>
        </article>
      </section>

      {prompts.length === 0 ? (
        <div className="empty-state-box">
          <WritingIcon size={24} />
          <h2>No Writing Topics Published Yet</h2>
          <p className="muted-copy">
            Ask your teacher to set a writing topic and word limit in Teacher Studio under the Writing tab.
          </p>
        </div>
      ) : (
        <div className="home-hero-grid">
          <section className="panel-card scroll-reveal" aria-labelledby="writing-editor-heading">
            {selectedPrompt ? (
              <form
                onSubmit={handleSubmit}
                style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
              >
                <div className="section-header-row" style={{ marginBottom: 0 }}>
                  <div>
                    <span className="status-tag status-tag-neutral" style={{ marginBottom: '8px' }}>
                      Word Limit: {selectedPrompt.minWords} to {selectedPrompt.maxWords} words
                    </span>
                    <h2 id="writing-editor-heading">{selectedPrompt.topic}</h2>
                  </div>
                  <span
                    className="question-timer-pill"
                    data-testid="writing-timer"
                    aria-label={`Writing timer: ${formatTimerClock(elapsedMs)}`}
                  >
                    <TimerIcon size={15} />
                    <span>Timer: {formatTimerClock(elapsedMs)}</span>
                  </span>
                </div>

                <div className="topic-notes-box">
                  <strong style={{ display: 'block', marginBottom: '4px' }}>Prompt Instructions</strong>
                  <p style={{ color: 'var(--text-primary)' }}>{selectedPrompt.instructions}</p>
                  {selectedPrompt.teacherName && (
                    <span className="muted-copy" style={{ display: 'block', marginTop: '6px', fontSize: '0.8rem' }}>
                      Set by {selectedPrompt.teacherName}
                    </span>
                  )}
                </div>

                <div className="field-group">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '8px',
                    }}
                  >
                    <label htmlFor="student-writing-response">Your Written Response</label>
                    <span
                      data-testid="writing-word-count"
                      className={`status-tag ${
                        limitCheck?.status === 'within'
                          ? 'status-tag-passed'
                          : limitCheck?.status === 'over' || limitCheck?.status === 'under'
                            ? 'status-tag-blocked'
                            : 'status-tag-neutral'
                      }`}
                    >
                      Word Count: {wordCount} / {selectedPrompt.minWords}-{selectedPrompt.maxWords}
                    </span>
                  </div>
                  <textarea
                    id="student-writing-response"
                    className="field-control"
                    style={{ minBlockSize: '210px', lineHeight: 1.6 }}
                    value={draftText}
                    spellCheck={false}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    translate="no"
                    data-gramm="false"
                    data-gramm_editor="false"
                    data-enable-grammarly="false"
                    data-ms-editor="false"
                    onCompositionStart={() => {
                      isComposingRef.current = true;
                    }}
                    onCompositionEnd={() => {
                      isComposingRef.current = false;
                    }}
                    onKeyDown={(e) => {
                      if (e.ctrlKey || e.metaKey || e.altKey) return;
                      if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter' || e.key === 'Delete') {
                        keystrokesRef.current += 1;
                      }
                    }}
                    onBeforeInput={(e) => {
                      const native = e.nativeEvent as InputEvent;
                      if (
                        native.inputType === 'insertFromPaste' ||
                        native.inputType === 'insertFromDrop' ||
                        native.inputType === 'insertFromPasteAsQuotation'
                      ) {
                        e.preventDefault();
                        blockedPasteRef.current += 1;
                        playSound('error');
                        setIntegrityNotice('Paste or drop insertion is blocked. Type your response word by word.');
                      }
                    }}
                    onChange={(e) => {
                      const nextValue = e.target.value;
                      if (isBurstInsertion(draftText, nextValue, isComposingRef.current)) {
                        burstInsertionsRef.current += 1;
                        setIntegrityNotice('Bulk text insertion without keystrokes was recorded for your teacher.');
                      }
                      setDraftText(nextValue);
                      if (submitError) setSubmitError(null);
                    }}
                    placeholder={`Write your response here (${selectedPrompt.minWords} to ${selectedPrompt.maxWords} words)...`}
                  />
                  {limitCheck && (
                    <span
                      className="field-hint"
                      style={{
                        color:
                          limitCheck.status === 'within'
                            ? 'var(--accent-lime-text)'
                            : limitCheck.status === 'over'
                              ? 'var(--accent-orange-text)'
                              : 'var(--text-muted)',
                      }}
                    >
                      {limitCheck.message}
                    </span>
                  )}
                </div>

                {integrityNotice && (
                  <p role="status" className="alert-inline-error">
                    {integrityNotice}
                  </p>
                )}

                {submitError && (
                  <p role="alert" className="alert-inline-error">
                    {submitError}
                  </p>
                )}

                {lastSubmitted && lastSubmitted.promptId === selectedPrompt.id && (
                  <div role="status" className="alert-inline-pass">
                    Submitted "{lastSubmitted.topic}" ({lastSubmitted.wordCount} words in{' '}
                    {formatDurationLabel(lastSubmitted.timeSpentMs)}). Your teacher can now review your work.
                  </div>
                )}

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <button type="submit" className="btn btn-primary">
                    Submit Writing Response
                  </button>
                  {draftText.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        setDraftText('');
                        setSubmitError(null);
                      }}
                    >
                      Clear Draft
                    </button>
                  )}
                </div>
              </form>
            ) : (
              <div className="empty-state-box">
                <h2>Select a Writing Topic</h2>
                <p className="muted-copy">Choose a topic from the list to begin practicing.</p>
              </div>
            )}
          </section>

          <aside className="panel-card panel-card-emphasis scroll-reveal" aria-labelledby="writing-topics-heading">
            <div className="section-header-row" style={{ marginBottom: '12px' }}>
              <h2 id="writing-topics-heading">Assigned Topics ({visiblePrompts.length})</h2>
            </div>

            {visiblePrompts.length === 0 ? (
              <div className="empty-state-box">
                <h3>No Topics Match Search</h3>
                <p className="muted-copy">Clear your search filter to see all writing topics.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {visiblePrompts.map((prompt) => {
                  const isActive = selectedPrompt?.id === prompt.id;
                  const count = submissionsByPrompt.get(prompt.id) ?? 0;
                  return (
                    <article
                      key={prompt.id}
                      style={{
                        padding: '14px',
                        borderRadius: 'var(--radius-tile)',
                        background: isActive ? 'var(--accent-lime-soft)' : 'var(--bg-card-hover)',
                        border: isActive
                          ? '2px solid var(--accent-lime)'
                          : '1px solid var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: '8px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <strong style={{ fontSize: '0.98rem' }}>{prompt.topic}</strong>
                        <span className={`status-tag ${count > 0 ? 'status-tag-passed' : 'status-tag-neutral'}`}>
                          {count > 0 ? `Submitted (${count})` : 'Not Attempted'}
                        </span>
                      </div>
                      <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                        {prompt.instructions}
                      </p>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <span className="meta-label" style={{ fontSize: '0.74rem' }}>
                          {prompt.minWords}-{prompt.maxWords} words
                        </span>
                        <button
                          type="button"
                          className={`btn btn-sm ${isActive ? 'btn-primary' : 'btn-secondary'}`}
                          onClick={() => handleSelectPrompt(prompt.id)}
                        >
                          {isActive ? 'Currently Selected' : count > 0 ? 'Write Another Attempt' : 'Attempt Topic'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </aside>
        </div>
      )}

      <section className="panel-card scroll-reveal" aria-labelledby="writing-history-heading">
        <div className="section-header-row" style={{ marginBottom: '12px' }}>
          <div>
            <h2 id="writing-history-heading">Your Writing Submissions ({visibleSubmissions.length})</h2>
            <p className="muted-copy">
              Review your completed responses, word counts, time spent, and any teacher feedback.
            </p>
          </div>
        </div>

        {visibleSubmissions.length === 0 ? (
          <div className="empty-state-box">
            <h3>No Writing Submissions Yet</h3>
            <p className="muted-copy">
              Complete any assigned writing topic above to record your submission here.
            </p>
          </div>
        ) : (
          <div className="assignments-stack">
            {visibleSubmissions.map((sub) => (
              <article key={sub.id} className="assignment-card scroll-reveal">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: '8px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <h3>{sub.topic}</h3>
                    <div className="row-wrap">
                      {sub.authorship?.flagged && (
                        <span className="status-tag status-tag-blocked">Integrity Flagged</span>
                      )}
                      <span className="status-tag status-tag-passed">
                        {sub.wordCount} words ({sub.minWords}-{sub.maxWords})
                      </span>
                    </div>
                  </div>
                  <p className="muted-copy" style={{ fontSize: '0.8rem' }}>
                    Submitted {new Date(sub.submittedAt).toLocaleString()} · Time taken:{' '}
                    {formatDurationLabel(sub.timeSpentMs)}
                  </p>
                  <p
                    style={{
                      fontSize: '0.9rem',
                      color: 'var(--text-primary)',
                      whiteSpace: 'pre-wrap',
                      background: 'var(--bg-card-hover)',
                      padding: '12px',
                      borderRadius: 'var(--radius-control)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    {sub.responseText}
                  </p>
                  {sub.teacherFeedback && (
                    <div className="alert-inline-pass" style={{ fontSize: '0.86rem' }}>
                      <strong>Teacher Feedback:</strong> {sub.teacherFeedback}
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
