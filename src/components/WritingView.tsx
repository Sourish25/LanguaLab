import { useEffect, useMemo, useRef, useState } from 'react';
import {
  evaluateWritingAuthorship,
  extractInsertedSlice,
  isBurstInsertion,
  isClipboardLikeInsertion,
  isJsdomEnvironment,
} from '../domain/antiAi';
import { getPromptAuthorLabel, isDefaultClslPrompt } from '../domain/actions';
import { computeWritingAnalytics } from '../domain/levels';
import { getSkillSections, getWritingSection } from '../domain/skillSections';
import { playSound } from '../domain/soundFx';
import { formatDueDateLabel, formatDurationLabel, formatTimerClock, isDueDateOverdue } from '../domain/time';
import { checkWritingWordLimit, countWords, validateWritingSubmission } from '../domain/writingSpeaking';
import {
  evaluateWritingWithFreeApis,
  type WritingEvalEngineMode,
} from '../domain/writingEvaluator';
import type { WritingAiFeedback, WritingPrompt, WritingSubmission } from '../types/domain';
import { ArrowLeftIcon, SkillIcon, TimerIcon, WritingIcon } from './Icons';

function shortBucketHeader(label: string, fallbackIndex: number): string {
  const words = label.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return `P${fallbackIndex + 1}`;
  if (words.length === 1) return words[0].slice(0, 5).toUpperCase();
  const initials = words.map((w) => w[0] ?? '').join('').slice(0, 4).toUpperCase();
  return initials.length >= 2 ? initials : label.slice(0, 5).toUpperCase();
}

function shortCapsuleName(label: string): string {
  const clean = label.trim();
  return clean.length <= 12 ? clean : `${clean.slice(0, 10).trimEnd()}..`;
}

export interface WritingViewProps {
  prompts: WritingPrompt[];
  submissions: WritingSubmission[];
  classroomName: string;
  deadlineDueDate?: string;
  liveAssignment?: {
    assignmentId: string;
    title: string;
    liveEndsAt: string;
  } | null;
  searchQuery?: string;
  initialPracticing?: boolean;
  onBackToHome?: () => void;
  onPracticeModeChange?: (practicing: boolean) => void;
  onSubmitWriting: (payload: {
    prompt: WritingPrompt;
    responseText: string;
    timeSpentMs: number;
    authorship?: WritingSubmission['authorship'];
    aiFeedback?: WritingAiFeedback;
  }) => WritingSubmission;
}

export function WritingView({
  prompts,
  submissions,
  deadlineDueDate,
  liveAssignment = null,
  searchQuery = '',
  initialPracticing = false,
  onBackToHome,
  onPracticeModeChange,
  onSubmitWriting,
}: WritingViewProps) {
  const [isPracticing, setIsPracticing] = useState(initialPracticing);
  const [selectedSection, setSelectedSection] = useState<string | null>(
    initialPracticing ? 'All' : null,
  );
  const [selectedPromptId, setSelectedPromptId] = useState<string>(() => prompts[0]?.id ?? '');
  const [draftText, setDraftText] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [lastSubmitted, setLastSubmitted] = useState<WritingSubmission | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiFeedback, setAiFeedback] = useState<WritingAiFeedback | null>(null);
  const [aiFallbackNote, setAiFallbackNote] = useState<string | null>(null);
  const [aiEngineMode, setAiEngineMode] = useState<WritingEvalEngineMode>('auto');

  const sessionStartRef = useRef<number>(Date.now());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const keystrokesRef = useRef<number>(0);
  const burstInsertionsRef = useRef<number>(0);
  const blockedPasteRef = useRef<number>(0);
  const isComposingRef = useRef<boolean>(false);
  const lastDraftRef = useRef<string>('');
  const lastKeyWasCountedRef = useRef<boolean>(false);
  const pendingInputTypeRef = useRef<string>('');
  const [liveAutoNotice, setLiveAutoNotice] = useState<string | null>(null);
  const liveAutoHandledRef = useRef(false);

  const liveEndMs = useMemo(() => {
    if (!liveAssignment?.liveEndsAt) return null;
    const parsed = new Date(liveAssignment.liveEndsAt).getTime();
    return Number.isFinite(parsed) ? parsed : null;
  }, [liveAssignment?.liveEndsAt]);
  const liveExpired = liveEndMs !== null && nowMs >= liveEndMs;
  const liveRemainingMs = liveEndMs !== null ? Math.max(0, liveEndMs - nowMs) : null;

  useEffect(() => {
    liveAutoHandledRef.current = false;
    setLiveAutoNotice(null);
  }, [liveAssignment?.assignmentId, liveAssignment?.liveEndsAt]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const writingSections = useMemo(() => getSkillSections('writing'), []);

  const sectionCards = useMemo(() => {
    const submittedPromptIds = new Set(submissions.map((s) => s.promptId));
    return writingSections.map((sec) => {
      const items = prompts.filter((p) => getWritingSection(p) === sec);
      const done = items.filter((p) => submittedPromptIds.has(p.id)).length;
      return {
        section: sec,
        total: items.length,
        done,
        easy: items.filter((p) => (p.difficulty ?? 'easy') === 'easy').length,
        medium: items.filter((p) => p.difficulty === 'medium').length,
        hard: items.filter((p) => p.difficulty === 'hard').length,
      };
    });
  }, [writingSections, prompts, submissions]);

  const visiblePrompts = useMemo(() => {
    return prompts.filter((p) => {
      if (selectedSection && selectedSection !== 'All' && getWritingSection(p) !== selectedSection) {
        return false;
      }
      if (!normalizedQuery) return true;
      const sec = getWritingSection(p);
      const haystack = `${sec} ${p.topic} ${p.instructions} ${p.teacherName ?? ''}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [prompts, selectedSection, normalizedQuery]);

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
      visiblePrompts[0] ??
      prompts.find((p) => p.id === selectedPromptId) ??
      prompts[0] ??
      null,
    [visiblePrompts, prompts, selectedPromptId],
  );

  useEffect(() => {
    onPracticeModeChange?.(isPracticing);
  }, [isPracticing, onPracticeModeChange]);

  useEffect(() => {
    return () => {
      onPracticeModeChange?.(false);
    };
  }, [onPracticeModeChange]);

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
    if (!selectedPrompt || (!isPracticing && liveEndMs === null)) return;
    if (liveEndMs !== null && nowMs >= liveEndMs) return;
    const timerId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(timerId);
  }, [selectedPrompt?.id, isPracticing, liveEndMs, nowMs]);

  const handleSelectPrompt = (promptId: string) => {
    if (promptId === selectedPromptId) return;
    playSound('click');
    setSelectedPromptId(promptId);
    setDraftText('');
    lastDraftRef.current = '';
    setSubmitError(null);
    setLastSubmitted(null);
    setAiError(null);
    setAiFeedback(null);
    setAiFallbackNote(null);
    keystrokesRef.current = 0;
    burstInsertionsRef.current = 0;
    blockedPasteRef.current = 0;
    lastKeyWasCountedRef.current = false;
    pendingInputTypeRef.current = '';
    const now = Date.now();
    sessionStartRef.current = now;
    setNowMs(now);
  };

  const handleStartPractice = (promptId?: string) => {
    playSound('start');
    if (promptId) {
      setSelectedPromptId(promptId);
    }
    setDraftText('');
    lastDraftRef.current = '';
    setSubmitError(null);
    setLastSubmitted(null);
    setAiError(null);
    setAiFeedback(null);
    setAiFallbackNote(null);
    keystrokesRef.current = 0;
    burstInsertionsRef.current = 0;
    blockedPasteRef.current = 0;
    lastKeyWasCountedRef.current = false;
    pendingInputTypeRef.current = '';
    const now = Date.now();
    sessionStartRef.current = now;
    setNowMs(now);
    setIsPracticing(true);
    document.querySelector('.main-container')?.scrollTo?.({ top: 0 });
  };

  const handleExitPractice = () => {
    playSound('click');
    setSubmitError(null);
    setIsPracticing(false);
    document.querySelector('.main-container')?.scrollTo?.({ top: 0 });
  };

  const wordCount = countWords(draftText);
  const elapsedMs = Math.max(0, nowMs - sessionStartRef.current);
  const limitCheck = selectedPrompt
    ? checkWritingWordLimit(wordCount, selectedPrompt.minWords, selectedPrompt.maxWords)
    : null;
  const liveQualityCheck =
    selectedPrompt && limitCheck?.status === 'within'
      ? validateWritingSubmission(draftText, selectedPrompt.minWords, selectedPrompt.maxWords, {
          isBulkInsertion: burstInsertionsRef.current > 0 && keystrokesRef.current === 0,
        })
      : null;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedPrompt) return;
    if (liveEndMs !== null && Date.now() >= liveEndMs) {
      playSound('error');
      setSubmitError('Live assignment time has ended.');
      return;
    }
    setSubmitError(null);

    const isBulkInsertion = burstInsertionsRef.current > 0 && keystrokesRef.current === 0;
    const check = validateWritingSubmission(
      draftText,
      selectedPrompt.minWords,
      selectedPrompt.maxWords,
      { isBulkInsertion },
    );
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
      ...(aiFeedback ? { aiFeedback } : {}),
    });
    playSound('success');
    setLastSubmitted(created);
    setDraftText('');
    lastDraftRef.current = '';
    setAiFeedback(null);
    setAiFallbackNote(null);
    setAiError(null);
    keystrokesRef.current = 0;
    burstInsertionsRef.current = 0;
    blockedPasteRef.current = 0;
    lastKeyWasCountedRef.current = false;
    pendingInputTypeRef.current = '';
    const now = Date.now();
    sessionStartRef.current = now;
    setNowMs(now);
  };

  const latestLiveStateRef = useRef({
    isPracticing,
    selectedPrompt,
    draftText,
    aiFeedback,
    onSubmitWriting,
    liveAssignment,
  });
  latestLiveStateRef.current = {
    isPracticing,
    selectedPrompt,
    draftText,
    aiFeedback,
    onSubmitWriting,
    liveAssignment,
  };

  useEffect(() => {
    if (liveEndMs === null || nowMs < liveEndMs || liveAutoHandledRef.current) return;
    liveAutoHandledRef.current = true;
    const latest = latestLiveStateRef.current;
    const titleLabel = latest.liveAssignment?.title ? ` "${latest.liveAssignment.title}"` : '';
    if (latest.isPracticing && latest.selectedPrompt && latest.draftText.trim().length > 0) {
      const timeSpentMs = Math.max(0, Date.now() - sessionStartRef.current);
      const wc = countWords(latest.draftText);
      const authorshipReport = evaluateWritingAuthorship(
        {
          typedKeystrokes: keystrokesRef.current,
          burstInsertions: burstInsertionsRef.current,
          blockedPasteAttempts: blockedPasteRef.current,
        },
        wc,
      );
      const created = latest.onSubmitWriting({
        prompt: latest.selectedPrompt,
        responseText: latest.draftText,
        timeSpentMs,
        authorship: {
          typedKeystrokes: keystrokesRef.current,
          burstInsertions: burstInsertionsRef.current,
          blockedPasteAttempts: blockedPasteRef.current,
          flagged: authorshipReport.flagged,
          summary: authorshipReport.summary,
        },
        ...(latest.aiFeedback ? { aiFeedback: latest.aiFeedback } : {}),
      });
      playSound('success');
      setLastSubmitted(created);
      setDraftText('');
      lastDraftRef.current = '';
      setAiFeedback(null);
      setAiFallbackNote(null);
      setSubmitError(null);
      keystrokesRef.current = 0;
      burstInsertionsRef.current = 0;
      blockedPasteRef.current = 0;
      lastKeyWasCountedRef.current = false;
      pendingInputTypeRef.current = '';
      setIsPracticing(false);
      setLiveAutoNotice(
        `Live assignment${titleLabel} time ended. Your written response was automatically submitted.`,
      );
    } else {
      setIsPracticing(false);
      setLiveAutoNotice(`Live assignment${titleLabel} time ended.`);
    }
  }, [liveEndMs, nowMs]);

  const submissionsByPrompt = useMemo(() => {
    const map = new Map<string, number>();
    for (const sub of submissions) {
      map.set(sub.promptId, (map.get(sub.promptId) ?? 0) + 1);
    }
    return map;
  }, [submissions]);

  const writingAnalytics = useMemo(() => {
    const scopedPrompts =
      selectedSection && selectedSection !== 'All'
        ? prompts.filter((p) => getWritingSection(p) === selectedSection)
        : prompts;
    const scopedSubs =
      selectedSection && selectedSection !== 'All'
        ? submissions.filter((s) => getWritingSection(s) === selectedSection)
        : submissions;
    return computeWritingAnalytics({
      writingPrompts: scopedPrompts,
      writingSubmissions: scopedSubs,
    } as Parameters<typeof computeWritingAnalytics>[0]);
  }, [prompts, submissions, selectedSection]);

  const promptBuckets = useMemo(() => {
    if (prompts.length === 0) {
      return [
        {
          key: 'empty-writing',
          label: 'Prompts',
          headerLabel: 'WRT',
          capsuleLabel: 'Prompts',
          unseen: 0,
          verified: 0,
          flagged: 0,
        },
      ];
    }
    const head = prompts.length <= 6 ? prompts : prompts.slice(0, 5);
    const tail = prompts.length > 6 ? prompts.slice(5) : [];

    const summarize = (list: WritingPrompt[]) => {
      let unseen = 0;
      let verified = 0;
      let flagged = 0;
      for (const prompt of list) {
        const subs = submissions.filter((s) => s.promptId === prompt.id);
        if (subs.length === 0) {
          unseen += 1;
        } else {
          for (const sub of subs) {
            if (sub.authorship?.flagged) flagged += 1;
            else verified += 1;
          }
        }
      }
      return { unseen, verified, flagged };
    };

    const items = head.map((prompt, idx) => ({
      key: prompt.id,
      label: prompt.topic,
      headerLabel: shortBucketHeader(prompt.topic, idx),
      capsuleLabel: shortCapsuleName(prompt.topic),
      ...summarize([prompt]),
    }));

    if (tail.length > 0) {
      items.push({
        key: '__other_prompts__',
        label: `Other (${tail.length} topics)`,
        headerLabel: 'OTHER',
        capsuleLabel: 'Other',
        ...summarize(tail),
      });
    }
    return items;
  }, [prompts, submissions]);

  type DotTone = 'dot-orange' | 'dot-lime' | 'dot-white' | 'dot-empty';
  const matrixCols: DotTone[][] = promptBuckets.map((bucket) => {
    const total = Math.max(1, bucket.unseen + bucket.verified + bucket.flagged);
    const scaleUnit = Math.max(1, Math.ceil(total / 5));
    const orangeDots = bucket.flagged > 0 ? Math.min(5, Math.max(1, Math.ceil(bucket.flagged / scaleUnit))) : 0;
    const limeDots =
      bucket.verified > 0
        ? Math.min(5 - orangeDots, Math.max(1, Math.ceil(bucket.verified / scaleUnit)))
        : 0;
    const whiteDots =
      bucket.unseen > 0 ? Math.min(5 - orangeDots - limeDots, Math.ceil(bucket.unseen / scaleUnit)) : 0;

    const col: DotTone[] = [];
    for (let r = 0; r < 5; r++) {
      if (r < orangeDots) col.push('dot-orange');
      else if (r < orangeDots + limeDots) col.push('dot-lime');
      else if (r < orangeDots + limeDots + whiteDots) col.push('dot-white');
      else col.push('dot-empty');
    }
    return col;
  });

  const matrixGridDots: Array<{ key: string; tone: DotTone }> = [];
  for (let rowFromTop = 4; rowFromTop >= 0; rowFromTop--) {
    for (let col = 0; col < matrixCols.length; col++) {
      matrixGridDots.push({
        key: `w-r${rowFromTop}-c${col}`,
        tone: matrixCols[col]?.[rowFromTop] ?? 'dot-empty',
      });
    }
  }

  const originalPct = writingAnalytics.originalRatePercent ?? 0;
  const flaggedPct =
    writingAnalytics.totalSubmissions > 0 ? Math.max(0, 100 - originalPct) : 0;

  return (
    <div className="stack-lg">
      <div className="page-header-row">
        <div className="page-title-block">
          <div className="skill-title-row">
            <div className="skill-icon-box">
              <SkillIcon skill="writing" size={18} />
            </div>
            <h1>Writing Practice</h1>
          </div>
          <p className="page-subtitle skill-meta-line">
            Level {writingAnalytics.level}/{writingAnalytics.maxLevel} · {writingAnalytics.levelCompletionPercent}% of Level {writingAnalytics.level} Complete
          </p>
        </div>
        <div className="row-wrap">
          {liveAssignment && liveRemainingMs !== null && !liveExpired && (
            <span
              data-testid="live-writing-timer"
              className="status-tag status-tag-blocked"
              style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}
            >
              Live Time Left: {formatTimerClock(liveRemainingMs)}
            </span>
          )}
          {!isPracticing ? (
            selectedSection && selectedSection !== 'All' ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  playSound('click');
                  setSelectedSection(null);
                }}
              >
                <ArrowLeftIcon size={16} />
                <span>All Sections</span>
              </button>
            ) : null
          ) : (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleExitPractice}
            >
              <ArrowLeftIcon size={16} />
              <span>Back to Writing</span>
            </button>
          )}
          {onBackToHome && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                playSound('click');
                onBackToHome();
              }}
            >
              <ArrowLeftIcon size={16} />
              <span>Back to Skill Lab</span>
            </button>
          )}
        </div>
      </div>

      {liveAutoNotice && (
        <p role="status" className="alert-inline-pass">
          {liveAutoNotice}
        </p>
      )}

      {!isPracticing ? (
        <>
          {!selectedSection && (
          <section className="panel-card scroll-reveal" aria-labelledby="writing-sections-heading">
        <div className="section-header-row" style={{ marginBottom: '12px' }}>
          <div>
            <h2 id="writing-sections-heading">Choose a Writing Section</h2>
            <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
              Open any of the 6 writing sections to see its analytics and start practicing.
            </p>
          </div>
        </div>

        <div className="skills-grid">
          {sectionCards.map((card) => {
            const pct = card.total > 0 ? Math.round((card.done / card.total) * 100) : 0;
            return (
              <article key={card.section} className="skill-card">
                <div className="skill-card-head">
                  <div className="skill-identity">
                    <div className="skill-icon-box">
                      <WritingIcon size={18} />
                    </div>
                    <div>
                      <h3 style={{ fontSize: '1.02rem', margin: 0 }}>{card.section}</h3>
                      <span className="skill-format-tag">
                        {card.total} Prompt{card.total === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>
                  <div className="skill-level-readout">
                    <span className="level-fraction">{pct}%</span>
                    <span className="level-tier-label">{card.done}/{card.total}</span>
                  </div>
                </div>
                <div className="row-wrap" style={{ gap: '6px', fontSize: '0.76rem' }}>
                  <span className="status-tag status-tag-neutral">Foundational {card.easy}</span>
                  <span className="status-tag status-tag-neutral">Independent {card.medium}</span>
                  <span className="status-tag status-tag-neutral">Proficient {card.hard}</span>
                </div>
                <div style={{ marginTop: 'auto' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      playSound('click');
                      setSelectedSection(card.section);
                      const first = prompts.find((p) => getWritingSection(p) === card.section);
                      if (first) setSelectedPromptId(first.id);
                    }}
                  >
                    Open {card.section}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
          )}

          {selectedSection && (
            <>
              <section className="panel-card panel-card-emphasis scroll-reveal" aria-label={`${selectedSection} controls`}>
                <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
                  <div>
                    <h2 style={{ fontSize: '1.35rem', margin: 0 }}>{selectedSection}</h2>
                    <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
                      {visiblePrompts.length} prompt{visiblePrompts.length === 1 ? '' : 's'} available in this section.
                    </p>
                  </div>
                  <div className="row-wrap" style={{ gap: '8px' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={visiblePrompts.length === 0 || liveExpired}
                      onClick={() => handleStartPractice(visiblePrompts[0]?.id)}
                    >
                      {liveExpired
                        ? 'Live Window Ended'
                        : visiblePrompts.length === 0
                          ? 'No Prompts Yet'
                          : 'Practice Now'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        playSound('click');
                        setSelectedSection(null);
                      }}
                    >
                      <ArrowLeftIcon size={16} />
                      <span>Back to Writing Sections</span>
                    </button>
                  </div>
                </div>
              </section>

      <section className="panel-card scroll-reveal" aria-labelledby="writing-progress-heading">
        <div className="section-header-row" style={{ marginBottom: '12px' }}>
          <div>
            <h2 id="writing-progress-heading">
              {selectedSection && selectedSection !== 'All'
                ? `${selectedSection} Analytics & Progression`
                : 'Skill Progression'}
            </h2>
            <p className="muted-copy">
              {writingAnalytics.completedTopics} of {writingAnalytics.totalTopics} writing topic
              {writingAnalytics.totalTopics === 1 ? '' : 's'} submitted · {writingAnalytics.reviewedSubmissions}{' '}
              teacher reviewed
            </p>
          </div>
          <div className="row-wrap">
            {deadlineDueDate && writingAnalytics.completionPercent < 100 && (() => {
              const label = formatDueDateLabel(deadlineDueDate);
              if (!label) return null;
              const overdue = isDueDateOverdue(deadlineDueDate);
              return (
                <span className={`status-tag ${overdue ? 'status-tag-blocked' : 'status-tag-neutral'}`}>
                  Due: {label}
                  {overdue ? ' (Overdue)' : ''}
                </span>
              );
            })()}
            <span className="bento-total-readout">
              <strong>Level {writingAnalytics.level}/{writingAnalytics.maxLevel}: {writingAnalytics.levelCompletedCount}/{writingAnalytics.levelTotalCount}</strong> ({writingAnalytics.levelCompletionPercent}%) · Overall {writingAnalytics.completedTopics}/{writingAnalytics.totalTopics}
            </span>
          </div>
        </div>

        <progress
          className="skill-progress-bar skill-progress-bar-lg"
          value={writingAnalytics.levelCompletionPercent}
          max={100}
          aria-label={`Writing Level ${writingAnalytics.level} completion ${writingAnalytics.levelCompletionPercent}%`}
        />
      </section>

      <section className="bento-charts-grid" aria-label="Writing analytics">
        <div className="bento-left-column">
          <div className="bento-top-pair">
            <article className="bento-card scroll-reveal">
              <div className="bento-card-head">
                <h2 className="bento-card-title">Originality & Length</h2>
                <div className="legend-inline" aria-hidden="true">
                  <span className="legend-item">
                    <span className="legend-ring ring-lime" />
                    <span>Typed</span>
                  </span>
                  <span className="legend-item">
                    <span className="legend-ring ring-orange" />
                    <span>Flagged</span>
                  </span>
                </div>
              </div>

              <div className="kpi-pair">
                <div className="kpi-item">
                  <span className="kpi-triangle-up" aria-hidden="true">▲</span>
                  <span className="kpi-value">
                    {writingAnalytics.originalRatePercent !== null
                      ? `${writingAnalytics.originalRatePercent}%`
                      : '--'}
                  </span>
                  <span className="kpi-label">Original Typing</span>
                </div>
                <div className="kpi-item">
                  <span className="kpi-triangle-down" aria-hidden="true">▼</span>
                  <span className="kpi-value">
                    {writingAnalytics.averageWords !== null ? writingAnalytics.averageWords : '--'}
                  </span>
                  <span className="kpi-label">Avg Words</span>
                </div>
              </div>

              <div className="sparkline-wrap">
                {writingAnalytics.totalSubmissions === 0 ? (
                  <p className="sparkline-empty">Submit an essay to plot originality bars</p>
                ) : (
                  <div
                    className="single-attempt-bars"
                    role="img"
                    aria-label={`Original typing ${originalPct}%, flagged ${flaggedPct}%`}
                  >
                    <div className="single-bar-row">
                      <span className="single-bar-label">Typed</span>
                      <div className="single-bar-track">
                        <span
                          className="single-bar-fill fill-lime"
                          style={{ width: `${Math.max(6, originalPct)}%` }}
                        />
                      </div>
                      <span className="single-bar-val">{originalPct}%</span>
                    </div>
                    <div className="single-bar-row">
                      <span className="single-bar-label">Flag</span>
                      <div className="single-bar-track">
                        <span
                          className="single-bar-fill fill-orange"
                          style={{ width: `${Math.max(6, flaggedPct)}%` }}
                        />
                      </div>
                      <span className="single-bar-val">{flaggedPct}%</span>
                    </div>
                  </div>
                )}
              </div>
            </article>

            <article className="bento-card scroll-reveal">
              <div className="bento-card-head">
                <h2 className="bento-card-title">Submission Matrix</h2>
                <div className="legend-inline" aria-hidden="true">
                  <span className="legend-item">
                    <span className="legend-ring ring-lime" />
                    <span>OK</span>
                  </span>
                  <span className="legend-item">
                    <span className="legend-ring ring-orange" />
                    <span>Flag</span>
                  </span>
                </div>
              </div>

              <div className="kpi-pair">
                <div className="kpi-item">
                  <span className="kpi-triangle-up" aria-hidden="true">▲</span>
                  <span className="kpi-value">{writingAnalytics.verifiedSubmissions}</span>
                  <span className="kpi-label">Verified</span>
                </div>
                <div className="kpi-item">
                  <span className="kpi-triangle-down" aria-hidden="true">▼</span>
                  <span className="kpi-value">{writingAnalytics.reviewedSubmissions}</span>
                  <span className="kpi-label">Reviewed</span>
                </div>
              </div>

              <div>
                <div
                  className="dot-matrix-grid"
                  style={{
                    gridTemplateColumns: `repeat(${Math.max(1, promptBuckets.length)}, minmax(0, 1fr))`,
                  }}
                  role="img"
                  aria-label={`Writing submission matrix: ${writingAnalytics.verifiedSubmissions} verified, ${writingAnalytics.flaggedSubmissions} flagged`}
                >
                  {matrixGridDots.map((dot) => (
                    <span key={dot.key} className={`matrix-dot ${dot.tone}`} />
                  ))}
                </div>
                <div
                  className="matrix-col-headers"
                  style={{
                    gridTemplateColumns: `repeat(${Math.max(1, promptBuckets.length)}, minmax(0, 1fr))`,
                  }}
                  aria-hidden="true"
                >
                  {promptBuckets.map((bucket) => (
                    <span key={bucket.key} title={bucket.label}>
                      {bucket.headerLabel}
                    </span>
                  ))}
                </div>
              </div>
            </article>
          </div>

          <article className="bento-card scroll-reveal">
            <div className="bento-card-head">
              <h2 className="bento-card-title">Prompt Mix</h2>
              <span className="bento-total-readout">
                Topics: <strong>{prompts.length}</strong>
              </span>
            </div>

            <div className="capsule-chart-cols" role="img" aria-label="Writing prompt submission mix">
              {promptBuckets.map((col) => (
                <div key={col.key} className="capsule-col" title={col.label}>
                  <div className="capsule-track">
                    {col.unseen > 0 && (
                      <span className="capsule-pill capsule-white" title={`${col.unseen} unsubmitted`}>
                        {col.unseen}
                      </span>
                    )}
                    {col.verified > 0 && (
                      <span className="capsule-pill capsule-lime" title={`${col.verified} verified`}>
                        {col.verified}
                      </span>
                    )}
                    {col.flagged > 0 && (
                      <>
                        <span className="capsule-dot-sep" aria-hidden="true" />
                        <span className="capsule-pill capsule-orange" title={`${col.flagged} flagged`}>
                          {col.flagged}
                        </span>
                      </>
                    )}
                    {col.unseen === 0 && col.verified === 0 && col.flagged === 0 && (
                      <span className="capsule-pill capsule-white">0</span>
                    )}
                  </div>
                  <span className="capsule-col-label" title={col.label}>{col.capsuleLabel}</span>
                </div>
              ))}
            </div>

            <div className="bento-legend-row">
              <div className="legend-items">
                <span className="legend-item">
                  <span className="legend-ring ring-white" aria-hidden="true" />
                  <span>Open</span>
                </span>
                <span className="legend-item">
                  <span className="legend-ring ring-lime" aria-hidden="true" />
                  <span>Verified</span>
                </span>
                <span className="legend-item">
                  <span className="legend-ring ring-orange" aria-hidden="true" />
                  <span>Flagged</span>
                </span>
              </div>
              <span className="bento-total-readout">
                Submissions: <strong>{writingAnalytics.totalSubmissions}</strong>
              </span>
            </div>
          </article>
        </div>

        <article className="bento-card bento-card-tall scroll-reveal">
          <div className="bento-card-head">
            <h2 className="bento-card-title">Topic Overview</h2>
            <span className="bento-total-readout">
              <strong>{visiblePrompts.length}</strong> Prompt{visiblePrompts.length === 1 ? '' : 's'}
            </span>
          </div>

          {visiblePrompts.length === 0 ? (
            <div className="empty-state-box">
              <h3>{prompts.length === 0 ? 'No Prompts Active' : 'No Topics Match Search'}</h3>
              <p className="muted-copy">
                {prompts.length === 0
                  ? 'Published writing topics appear here once assigned by your teacher.'
                  : 'Clear your search filter to view writing topics.'}
              </p>
            </div>
          ) : (
            <ul className="section-breakdown-list">
              {visiblePrompts.map((prompt) => {
                const count = submissionsByPrompt.get(prompt.id) ?? 0;
                const latestSub = submissions.find((s) => s.promptId === prompt.id);
                return (
                  <li
                    key={prompt.id}
                    className="section-pill-row"
                    style={{ flexDirection: 'column', alignItems: 'stretch', padding: '12px' }}
                  >
                    <div className="row-between">
                      <div className="row-wrap" style={{ gap: '6px', alignItems: 'center' }}>
                        <span
                          className={`status-tag ${isDefaultClslPrompt(prompt) ? 'status-tag-neutral' : 'status-tag-passed'}`}
                          style={{ fontSize: '0.7rem' }}
                        >
                          {getPromptAuthorLabel(prompt)}
                        </span>
                        <strong>{prompt.topic}</strong>
                      </div>
                      {(latestSub?.teacherFeedback || count > 0) && (
                        <span
                          className={`status-tag ${
                            latestSub?.teacherFeedback
                              ? 'status-tag-passed'
                              : 'status-tag-neutral'
                          }`}
                        >
                          {latestSub?.teacherFeedback
                            ? 'Reviewed'
                            : `${count} Submitted`}
                        </span>
                      )}
                    </div>
                    <div className="row-between" style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      <span>Target: {prompt.minWords} to {prompt.maxWords} words</span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={liveExpired || (!selectedSection && !initialPracticing)}
                        onClick={() => {
                          if (!selectedSection) setSelectedSection(getWritingSection(prompt));
                          handleStartPractice(prompt.id);
                        }}
                      >
                        {!selectedSection && !initialPracticing ? 'Select Section Above' : 'Write Response'}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </article>
      </section>
            </>
          )}
        </>
      ) : (
        <>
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
                    inputMode="text"
                    aria-autocomplete="none"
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
                    onCopy={(e) => {
                      e.preventDefault();
                    }}
                    onCut={(e) => {
                      e.preventDefault();
                    }}
                    onPaste={(e) => {
                      e.preventDefault();
                      blockedPasteRef.current += 1;
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      blockedPasteRef.current += 1;
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                    }}
                    onKeyDown={(e) => {
                      if (e.ctrlKey || e.metaKey || e.altKey) {
                        lastKeyWasCountedRef.current = false;
                        return;
                      }
                      if (
                        e.key.length === 1 ||
                        e.key === 'Backspace' ||
                        e.key === 'Enter' ||
                        e.key === 'Delete'
                      ) {
                        keystrokesRef.current += 1;
                        lastKeyWasCountedRef.current = true;
                      } else {
                        lastKeyWasCountedRef.current = false;
                      }
                    }}
                    onBeforeInput={(e) => {
                      const native = e.nativeEvent as InputEvent;
                      const inputType = native.inputType ?? '';
                      pendingInputTypeRef.current = inputType;
                      if (
                        isClipboardLikeInsertion(lastDraftRef.current, lastDraftRef.current, {
                          inputType,
                          insertedData: native.data,
                        })
                      ) {
                        e.preventDefault();
                        blockedPasteRef.current += 1;
                        pendingInputTypeRef.current = '';
                      }
                    }}
                    onChange={(e) => {
                      const prevValue = lastDraftRef.current;
                      const nextValue = e.target.value;
                      const nativeInput = e.nativeEvent as InputEvent | Event;
                      const inputType =
                        ('inputType' in nativeInput && typeof nativeInput.inputType === 'string'
                          ? nativeInput.inputType
                          : '') || pendingInputTypeRef.current;
                      pendingInputTypeRef.current = '';

                      const inserted = extractInsertedSlice(prevValue, nextValue);
                      const clipboardLike = isClipboardLikeInsertion(prevValue, nextValue, {
                        inputType,
                      });

                      if (clipboardLike) {
                        blockedPasteRef.current += 1;
                        if (isBurstInsertion(prevValue, nextValue, isComposingRef.current)) {
                          burstInsertionsRef.current += 1;
                        }
                        if (!isJsdomEnvironment()) {
                          // Silently snap the uncontrolled DOM value back to last accepted draft without toast slop.
                          const target = e.target;
                          const prevLen = prevValue.length;
                          const nextLen = nextValue.length;
                          let caret = 0;
                          while (
                            caret < prevLen &&
                            caret < nextLen &&
                            prevValue.charCodeAt(caret) === nextValue.charCodeAt(caret)
                          ) {
                            caret += 1;
                          }
                          target.value = prevValue;
                          try {
                            target.setSelectionRange(caret, caret);
                          } catch {
                            // Ignore browsers that disallow selection restoration on blur.
                          }
                          lastKeyWasCountedRef.current = false;
                          return;
                        }
                      } else if (inserted.length > 0 && !lastKeyWasCountedRef.current) {
                        // Mobile soft keyboards (Android Chrome) often fire key='Unidentified'; count genuine typed/swiped words.
                        keystrokesRef.current += Math.min(inserted.length, 6);
                      }

                      lastKeyWasCountedRef.current = false;
                      lastDraftRef.current = nextValue;
                      setDraftText(nextValue);
                      if (submitError) setSubmitError(null);
                      if (aiError) setAiError(null);
                    }}
                    placeholder={`Write your response here (${selectedPrompt.minWords} to ${selectedPrompt.maxWords} words)...`}
                  />
                  {limitCheck && (
                    <span
                      className="field-hint"
                      style={{
                        color:
                          limitCheck.status === 'within'
                            ? liveQualityCheck && !liveQualityCheck.valid
                              ? 'var(--accent-orange-text)'
                              : 'var(--accent-lime-text)'
                            : limitCheck.status === 'over'
                              ? 'var(--accent-orange-text)'
                              : 'var(--text-muted)',
                      }}
                    >
                      {liveQualityCheck && !liveQualityCheck.valid
                        ? liveQualityCheck.message
                        : limitCheck.message}
                    </span>
                  )}
                </div>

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

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <button type="submit" className="btn btn-primary" disabled={liveExpired}>
                    Submit Writing Response
                  </button>
                  <div className="ai-engine-controls">
                    <label className="visually-hidden" htmlFor="writing-ai-engine">
                      Writing evaluation engine
                    </label>
                    <select
                      id="writing-ai-engine"
                      className="field-control ai-engine-select"
                      value={aiEngineMode}
                      disabled={liveExpired || aiBusy}
                      onChange={(e) => setAiEngineMode(e.target.value as WritingEvalEngineMode)}
                    >
                      <option value="auto">Auto (Best Free AI)</option>
                      <option value="languagetool">LanguageTool (Free API)</option>
                      <option value="offline">Offline Rubric (Private)</option>
                    </select>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={liveExpired || aiBusy || draftText.trim().length === 0}
                      onClick={async () => {
                        if (!selectedPrompt) return;
                        setAiError(null);
                        setAiFallbackNote(null);
                        if (countWords(draftText) < 3) {
                          playSound('error');
                          setAiError('Write at least 3 words before running evaluation.');
                          return;
                        }
                        setSubmitError(null);
                        setAiBusy(true);
                        try {
                          const { feedback, fallbackNote } = await evaluateWritingWithFreeApis(
                            {
                              topic: selectedPrompt.topic,
                              instructions: selectedPrompt.instructions,
                              responseText: draftText,
                              minWords: selectedPrompt.minWords,
                              maxWords: selectedPrompt.maxWords,
                              section: getWritingSection(selectedPrompt),
                              submissionId:
                                lastSubmitted?.promptId === selectedPrompt.id ? lastSubmitted.id : undefined,
                            },
                            { engineMode: aiEngineMode },
                          );
                          playSound('success');
                          setAiFeedback(feedback);
                          setAiFallbackNote(fallbackNote ?? null);
                        } catch {
                          playSound('error');
                          setAiError('Could not evaluate your draft right now. Please try again.');
                        } finally {
                          setAiBusy(false);
                        }
                      }}
                    >
                      {aiBusy ? 'Evaluating Draft...' : 'Evaluate & Suggest Improvements'}
                    </button>
                  </div>
                  {draftText.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        setDraftText('');
                        lastDraftRef.current = '';
                        setSubmitError(null);
                        setAiError(null);
                        setAiFeedback(null);
                        setAiFallbackNote(null);
                      }}
                    >
                      Clear Draft
                    </button>
                  )}
                </div>

                <p className="muted-copy" style={{ fontSize: '0.78rem', margin: 0 }}>
                  Auto tries CLSL Gemini AI first, then free open-source LanguageTool + Dictionary API synonyms, and always falls back to the offline CLSL rubric. Choose Offline Rubric to keep your draft strictly in this browser.
                </p>

                {aiError && (
                  <p role="status" className="alert-inline-error">
                    {aiError}
                  </p>
                )}

                {aiFallbackNote && (
                  <p role="status" className="muted-copy" style={{ fontSize: '0.8rem', margin: 0 }}>
                    {aiFallbackNote}
                  </p>
                )}

                {aiFeedback && (
                  <section className="ai-rubric-card" aria-label="AI writing feedback">
                    <div className="ai-rubric-head">
                      <div>
                        <div className="ai-rubric-badges">
                          {aiFeedback.providerLabel && (
                            <span className="status-tag status-tag-neutral">
                              {aiFeedback.providerLabel}
                            </span>
                          )}
                          {aiFeedback.readinessBand && (
                            <span
                              className={`status-tag ${
                                aiFeedback.readinessBand === 'Proficient'
                                  ? 'status-tag-passed'
                                  : 'status-tag-neutral'
                              }`}
                            >
                              {aiFeedback.readinessBand}
                            </span>
                          )}
                        </div>
                        <h3 className="ai-rubric-title">AI Writing Rubric</h3>
                        <p className="muted-copy" style={{ fontSize: '0.8rem' }}>
                          {aiFeedback.summary}
                        </p>
                      </div>
                      <span className="ai-rubric-overall">{aiFeedback.overallScore}/100</span>
                    </div>

                    <div className="ai-rubric-metrics">
                      <div className="ai-rubric-metric">
                        <strong>{aiFeedback.grammarScore}</strong>
                        <span>Grammar</span>
                      </div>
                      <div className="ai-rubric-metric">
                        <strong>{aiFeedback.vocabularyScore}</strong>
                        <span>Vocabulary</span>
                      </div>
                      <div className="ai-rubric-metric">
                        <strong>{aiFeedback.coherenceScore}</strong>
                        <span>Coherence</span>
                      </div>
                      <div className="ai-rubric-metric">
                        <strong>{aiFeedback.relevanceScore}</strong>
                        <span>Relevance</span>
                      </div>
                    </div>

                    {aiFeedback.readability && (
                      <div className="ai-rubric-readability" aria-label="Writing readability snapshot">
                        <div className="ai-readability-stat">
                          <strong>{aiFeedback.readability.wordCount}</strong>
                          <span>Words</span>
                        </div>
                        <div className="ai-readability-stat">
                          <strong>{aiFeedback.readability.sentenceCount}</strong>
                          <span>Sentences</span>
                        </div>
                        <div className="ai-readability-stat">
                          <strong>{aiFeedback.readability.avgWordsPerSentence}</strong>
                          <span>Avg / Sent</span>
                        </div>
                        <div className="ai-readability-stat">
                          <strong>{aiFeedback.readability.uniqueWordPercent}%</strong>
                          <span>Unique</span>
                        </div>
                        <div className="ai-readability-stat">
                          <strong>{aiFeedback.readability.transitionCount}</strong>
                          <span>Links</span>
                        </div>
                      </div>
                    )}

                    {(aiFeedback.strengths.length > 0 || aiFeedback.improvements.length > 0) && (
                      <div className="ai-rubric-lists">
                        {aiFeedback.strengths.length > 0 && (
                          <div>
                            <h4 className="ai-rubric-subhead is-lime">Strengths</h4>
                            <ul>
                              {aiFeedback.strengths.map((item, idx) => (
                                <li key={`s-${idx}`}>{item}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {aiFeedback.improvements.length > 0 && (
                          <div>
                            <h4 className="ai-rubric-subhead is-orange">Next Improvements</h4>
                            <ul>
                              {aiFeedback.improvements.map((item, idx) => (
                                <li key={`i-${idx}`}>{item}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}

                    {aiFeedback.wordUpgrades && aiFeedback.wordUpgrades.length > 0 && (
                      <div className="ai-rubric-corrections">
                        <h4 className="ai-rubric-subhead">Vocabulary Upgrades</h4>
                        {aiFeedback.wordUpgrades.map((u) => (
                          <div key={`up-${u.word}`} className="ai-upgrade-row">
                            <span>
                              Repeated <strong>&ldquo;{u.word}&rdquo;</strong> ({u.count}x) {' -> '} try{' '}
                              <strong>{u.alternatives.join(', ')}</strong>
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {aiFeedback.corrections.length > 0 && (
                      <div className="ai-rubric-corrections">
                        <h4 className="ai-rubric-subhead">Suggested Edits (type fixes into your draft)</h4>
                        {aiFeedback.corrections.map((c, idx) => (
                          <div key={`c-${idx}`} className="ai-correction-row">
                            <span className="ai-correction-pair">
                              <del>{c.original}</del>
                              {' -> '}
                              <strong>{c.suggestion}</strong>
                            </span>
                            {c.reason && <span className="muted-copy">{c.reason}</span>}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}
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
                        {count > 0 && (
                          <span className="status-tag status-tag-passed">
                            Submitted ({count})
                          </span>
                        )}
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
                  {sub.aiFeedback && (
                    <div className="ai-history-summary">
                      <div className="row-between" style={{ gap: '8px', flexWrap: 'wrap' }}>
                        <strong>
                          AI Evaluation: {sub.aiFeedback.overallScore}/100
                        </strong>
                        <span className="status-tag status-tag-neutral">
                          {sub.aiFeedback.providerLabel ?? sub.aiFeedback.model ?? 'CLSL Rubric'}
                        </span>
                      </div>
                      <span className="muted-copy">{sub.aiFeedback.summary}</span>
                    </div>
                  )}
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
        </>
      )}
    </div>
  );
}
