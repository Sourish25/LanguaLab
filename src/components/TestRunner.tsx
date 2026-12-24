import { useEffect, useMemo, useRef, useState } from 'react';
import {
  detectAutomationSignals,
  detectRapidPacingAnomaly,
  isUntrustedBrowserEvent,
} from '../domain/antiAi';
import { SKILL_META } from '../domain/levels';
import type { BuiltAssessment } from '../domain/picker';
import { getQuestionAuthorLabel, isDefaultClslQuestion } from '../domain/actions';
import { playSound } from '../domain/soundFx';
import { formatDurationLabel, formatTimerClock } from '../domain/time';
import { getMistakeTopic, getQuestionTopic, resolveTopicResources } from '../domain/topics';
import { getYouTubeEmbedUrl, parseYouTubeUrl } from '../domain/youtube';
import type {
  MistakeRecord,
  Question,
  StudyLink,
  TestAttempt,
  TopicMaterial,
} from '../types/domain';
import { ConfirmDialog } from './ConfirmDialog';
import { MistakeIcon, ShieldIcon, TimerIcon } from './Icons';

interface AssessmentRunnerProps {
  mode: 'assessment';
  assessment: BuiltAssessment;
  bank?: Question[];
  topicMaterials?: TopicMaterial[];
  onSubmitAssessment: (
    answers: Record<string, number>,
    startedAt: string,
    timing?: { questionTimingsMs: Record<string, number>; totalDurationMs: number; integrityFlags?: string[] },
  ) => {
    attempt: TestAttempt;
    newMistakes: MistakeRecord[];
  };
  onExit: () => void;
  onGoToClearMistakes: (assignmentId: string) => void;
}

interface ClearanceRunnerProps {
  mode: 'clearance';
  mistakes: MistakeRecord[];
  bank?: Question[];
  topicMaterials?: TopicMaterial[];
  onRetryMistake: (mistakeId: string, chosenIndex: 0 | 1 | 2 | 3) => { cleared: boolean };
  onExit: () => void;
}

type TestRunnerProps = AssessmentRunnerProps | ClearanceRunnerProps;

const LETTERS = ['A', 'B', 'C', 'D'] as const;

export function TestRunner(props: TestRunnerProps) {
  if (props.mode === 'clearance') {
    return <MistakeClearanceRunner {...props} />;
  }
  return <AssessmentSessionRunner {...props} />;
}

function QuestionMediaBlock({
  question,
  studyNotes,
  studyLinks,
  showStudyMaterial = false,
}: {
  question: Question;
  studyNotes?: string[];
  studyLinks?: StudyLink[];
  showStudyMaterial?: boolean;
}) {
  const [useStandardPlayer, setUseStandardPlayer] = useState(false);
  const yt = question.youtube
    ? parseYouTubeUrl(question.youtube.url) ??
      (question.youtube.videoId
        ? parseYouTubeUrl(`https://www.youtube.com/watch?v=${question.youtube.videoId}`)
        : null)
    : null;
  useEffect(() => {
    setUseStandardPlayer(false);
  }, [yt?.videoId]);
  const extraLinks = (studyLinks ?? []).filter((link) => {
    if (!yt) return true;
    const parsed = parseYouTubeUrl(link.url);
    return !parsed || parsed.videoId !== yt.videoId;
  });

  return (
    <>
      {question.passage && (
        <article
          className="reading-passage-box"
          aria-label={`Reading passage: ${question.passage.title}`}
          translate="no"
          data-nosnippet=""
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              gap: '0.5rem',
              flexWrap: 'wrap',
              marginBottom: '0.6rem',
            }}
          >
            <h3 style={{ color: 'var(--text-primary)' }}>{question.passage.title}</h3>
            <span className="meta-label">{question.passage.topic}</span>
          </div>
          {question.passage.paragraphs.map((paragraph, idx) => (
            <p key={idx} className="passage-paragraph">
              <span className="paragraph-index">[{idx + 1}]</span>
              {paragraph}
            </p>
          ))}
        </article>
      )}

      {question.youtube && (
        <div className="youtube-box">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.75rem',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <strong style={{ color: 'var(--text-primary)' }}>{question.youtube.title}</strong>
              <span className="muted-copy" style={{ display: 'block', fontSize: '0.84rem' }}>
                Channel: {question.youtube.channel}
              </span>
            </div>
            {yt && (
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setUseStandardPlayer((prev) => !prev)}
                >
                  {useStandardPlayer ? 'Use Privacy Player' : 'Switch Player Mode'}
                </button>
              </div>
            )}
          </div>
          {yt && (
            <div className="youtube-frame-wrap">
              <iframe
                key={`${yt.videoId}-${useStandardPlayer ? 'std' : 'nocookie'}`}
                src={
                  useStandardPlayer
                    ? getYouTubeEmbedUrl(yt.videoId, 'standard')
                    : yt.embedUrl
                }
                title={`Listening lesson: ${question.youtube.title}`}
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>
          )}
          {question.youtube.cueNote && (
            <p className="muted-copy" style={{ fontSize: '0.86rem' }}>
              <strong style={{ color: 'var(--text-primary)' }}>Listening focus:</strong>{' '}
              {question.youtube.cueNote}
            </p>
          )}
          <p className="muted-copy" style={{ fontSize: '0.8rem', margin: 0 }}>
            Echo Tip: Slow playback in the player if needed, pause after key phrases, and silently shadow the speaker to catch weak forms.
          </p>
        </div>
      )}

      {showStudyMaterial && ((studyNotes && studyNotes.length > 0) || extraLinks.length > 0) && (
        <div className="topic-notes-box" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <strong>Topic Study Material ({getQuestionTopic(question)})</strong>
          {studyNotes && studyNotes.length > 0 && (
            <p style={{ fontSize: '0.88rem', color: 'var(--text-primary)' }}>
              {studyNotes.join(' ')}
            </p>
          )}
          {extraLinks.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {extraLinks.map((link) => {
                const parsedLinkYt = link.kind === 'youtube' ? parseYouTubeUrl(link.url) : null;
                if (parsedLinkYt) {
                  return (
                    <div key={link.url} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <span style={{ fontSize: '0.85rem' }}>
                        <strong>YouTube:</strong> {link.title}
                        {link.channelOrSource ? ` (${link.channelOrSource})` : ''}
                      </span>
                      <div className="youtube-frame-wrap">
                        <iframe
                          src={parsedLinkYt.embedUrl}
                          title={`Study lesson: ${link.title}`}
                          loading="lazy"
                          referrerPolicy="strict-origin-when-cross-origin"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                        />
                      </div>
                    </div>
                  );
                }
                return (
                  <a
                    key={link.url}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary btn-sm"
                    style={{ width: 'fit-content' }}
                  >
                    {link.title}
                  </a>
                );
              })}
            </div>
          )}
        </div>
      )}
    </>
  );
}

function AssessmentSessionRunner({
  assessment,
  bank = [],
  topicMaterials = [],
  onSubmitAssessment,
  onExit,
  onGoToClearMistakes,
}: AssessmentRunnerProps) {
  const [startedAt] = useState(() => new Date().toISOString());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [navOpen] = useState(() =>
    typeof window === 'undefined' ? true : window.innerWidth > 960,
  );
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [startGateAutomation] = useState(() => detectAutomationSignals());
  const [startGateVerified, setStartGateVerified] = useState(() => !detectAutomationSignals().detected);
  const [startHoldProgress, setStartHoldProgress] = useState(0);
  const startHoldTimerRef = useRef<number | null>(null);
  const startHoldStartRef = useRef<number>(0);
  const [humanSubmitGateOpen, setHumanSubmitGateOpen] = useState(false);
  const [humanGateReason, setHumanGateReason] = useState('');
  const [humanHoldProgress, setHumanHoldProgress] = useState(0);
  const humanHoldTimerRef = useRef<number | null>(null);
  const humanHoldStartRef = useRef<number>(0);
  const focusLossDuringTestRef = useRef<number>(0);
  const [focusLossCount, setFocusLossCount] = useState(0);
  const untrustedInteractionRef = useRef<boolean>(false);
  const [submittedResult, setSubmittedResult] = useState<{
    attempt: TestAttempt;
    newMistakes: MistakeRecord[];
  } | null>(null);
  const [liveAutoSubmitted, setLiveAutoSubmitted] = useState(false);
  const liveAutoSubmittedRef = useRef(false);

  const items = assessment.allQuestions;
  const currentItem = items[currentIndex];

  const questionElapsedMsRef = useRef<Record<string, number>>({});
  const activeQuestionIdRef = useRef<string | null>(items[0]?.question.id ?? null);
  const activeQuestionStartRef = useRef<number>(Date.now());
  const assessmentStartRef = useRef<number>(Date.now());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const mcqFieldsetRef = useRef<HTMLFieldSetElement | null>(null);
  const pendingEnterFocusRef = useRef(false);

  const liveEndMs = useMemo(() => {
    if (!assessment.liveEndsAt) return null;
    const parsed = new Date(assessment.liveEndsAt).getTime();
    return Number.isFinite(parsed) ? parsed : null;
  }, [assessment.liveEndsAt]);
  const liveRemainingMs = liveEndMs !== null ? Math.max(0, liveEndMs - nowMs) : null;

  useEffect(() => {
    if (submittedResult || items.length === 0) return;
    const timerId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(timerId);
  }, [submittedResult, items.length]);

  useEffect(() => {
    const nextId = currentItem?.question.id ?? null;
    if (activeQuestionIdRef.current === nextId) return;
    const now = Date.now();
    if (activeQuestionIdRef.current) {
      const delta = Math.max(0, now - activeQuestionStartRef.current);
      questionElapsedMsRef.current[activeQuestionIdRef.current] =
        (questionElapsedMsRef.current[activeQuestionIdRef.current] ?? 0) + delta;
    }
    activeQuestionIdRef.current = nextId;
    activeQuestionStartRef.current = now;
    setNowMs(now);
  }, [currentItem?.question.id]);

  const isSameActive = Boolean(currentItem && activeQuestionIdRef.current === currentItem.question.id);
  const currentQuestionElapsedMs = currentItem
    ? (questionElapsedMsRef.current[currentItem.question.id] ?? 0) +
      (isSameActive ? Math.max(0, nowMs - activeQuestionStartRef.current) : 0)
    : 0;
  const totalElapsedMs = Math.max(0, nowMs - assessmentStartRef.current);

  const answeredCount = useMemo(
    () => items.filter((item) => answers[item.question.id] !== undefined).length,
    [items, answers],
  );
  const unansweredCount = items.length - answeredCount;

  const stopStartHold = (reset = true) => {
    if (startHoldTimerRef.current !== null) {
      window.clearInterval(startHoldTimerRef.current);
      startHoldTimerRef.current = null;
    }
    if (reset) setStartHoldProgress(0);
  };

  const stopSubmissionHold = (reset = true) => {
    if (humanHoldTimerRef.current !== null) {
      window.clearInterval(humanHoldTimerRef.current);
      humanHoldTimerRef.current = null;
    }
    if (reset) setHumanHoldProgress(0);
  };

  useEffect(() => {
    return () => {
      stopStartHold(false);
      stopSubmissionHold(false);
    };
  }, []);

  useEffect(() => {
    if (!startGateVerified || submittedResult || items.length === 0) return;

    const recordFocusShift = () => {
      if (humanSubmitGateOpen) return;
      focusLossDuringTestRef.current += 1;
      setFocusLossCount(focusLossDuringTestRef.current);
    };

    const handleWindowBlur = () => {
      if (document.activeElement?.tagName === 'IFRAME') return;
      recordFocusShift();
    };

    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        recordFocusShift();
      }
    };

    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [startGateVerified, submittedResult, humanSubmitGateOpen, items.length]);

  const currentQuestionSelected = currentItem
    ? answers[currentItem.question.id] !== undefined
    : false;

  useEffect(() => {
    if (
      !startGateVerified ||
      submittedResult ||
      confirmSubmitOpen ||
      confirmExitOpen ||
      humanSubmitGateOpen ||
      items.length === 0 ||
      !currentQuestionSelected ||
      currentIndex >= items.length - 1
    ) {
      return;
    }

    const handleEnterAdvance = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) {
        return;
      }
      if (typeof document !== 'undefined' && document.querySelector('dialog[open]')) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target) {
        if (target.closest('dialog, header, .section-nav-sidebar, .workspace-rail')) return;
        const tag = target.tagName;
        if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY' || tag === 'SELECT' || tag === 'TEXTAREA') {
          return;
        }
        if (tag === 'INPUT' && (target as HTMLInputElement).type !== 'radio') {
          return;
        }
      }
      if (isUntrustedBrowserEvent(e)) {
        untrustedInteractionRef.current = true;
      }
      e.preventDefault();
      playSound('click');
      pendingEnterFocusRef.current = true;
      setCurrentIndex((i) => Math.min(items.length - 1, i + 1));
    };

    window.addEventListener('keydown', handleEnterAdvance);
    return () => window.removeEventListener('keydown', handleEnterAdvance);
  }, [
    startGateVerified,
    submittedResult,
    confirmSubmitOpen,
    confirmExitOpen,
    humanSubmitGateOpen,
    items.length,
    currentQuestionSelected,
    currentIndex,
  ]);

  useEffect(() => {
    if (!pendingEnterFocusRef.current) return;
    pendingEnterFocusRef.current = false;
    const fieldset = mcqFieldsetRef.current;
    if (!fieldset) return;
    const targetRadio =
      fieldset.querySelector<HTMLInputElement>('input[type="radio"]:checked') ??
      fieldset.querySelector<HTMLInputElement>('input[type="radio"]');
    targetRadio?.focus();
  }, [currentIndex]);

  const startLaunchHold = (nativeEvt?: Event) => {
    if (isUntrustedBrowserEvent(nativeEvt)) {
      untrustedInteractionRef.current = true;
      return;
    }
    stopStartHold(false);
    startHoldStartRef.current = Date.now();
    startHoldTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startHoldStartRef.current;
      const pct = Math.min(100, Math.round((elapsed / 1000) * 100));
      setStartHoldProgress(pct);
      if (elapsed >= 1000) {
        stopStartHold(false);
        playSound('success');
        setStartGateVerified(true);
      }
    }, 40);
  };

  const collectTimingSnapshot = () => {
    const now = Date.now();
    const activeId = activeQuestionIdRef.current;
    if (activeId) {
      const delta = Math.max(0, now - activeQuestionStartRef.current);
      questionElapsedMsRef.current[activeId] =
        (questionElapsedMsRef.current[activeId] ?? 0) + delta;
      activeQuestionStartRef.current = now;
    }
    const questionTimingsMs: Record<string, number> = {};
    const answeredTimingsMs: Record<string, number> = {};
    for (const item of items) {
      const elapsed = Math.round(questionElapsedMsRef.current[item.question.id] ?? 0);
      questionTimingsMs[item.question.id] = elapsed;
      if (answers[item.question.id] !== undefined) {
        answeredTimingsMs[item.question.id] = elapsed;
      }
    }
    const totalDurationMs = Math.max(0, now - assessmentStartRef.current);
    return { questionTimingsMs, answeredTimingsMs, totalDurationMs };
  };

  const finalizeSubmission = (bypassHumanGate = false) => {
    const { questionTimingsMs, answeredTimingsMs, totalDurationMs } = collectTimingSnapshot();
    const integrityFlags: string[] = [];
    const automation = detectAutomationSignals();
    // Evaluate pacing strictly against answered items so skipped 0ms items do not skew detection.
    const rapidPacing = detectRapidPacingAnomaly(answeredTimingsMs, answeredCount);
    const focusLost = focusLossDuringTestRef.current > 0;
    const untrusted = untrustedInteractionRef.current;
    if (automation.detected) {
      integrityFlags.push('Automated browser detected during test');
    }
    if (rapidPacing) {
      integrityFlags.push('Rapid pacing (<450ms/item) flagged');
    }
    if (focusLost) {
      integrityFlags.push(
        `Window focus switched away ${focusLossDuringTestRef.current} time(s) during test`,
      );
    }
    if (untrusted) {
      integrityFlags.push('Untrusted programmatic event flagged');
    }

    if (!bypassHumanGate && (automation.detected || rapidPacing || focusLost || untrusted)) {
      playSound('error');
      const reason = automation.detected
        ? automation.reasons[0]
        : untrusted
          ? 'Programmatic DOM events were triggered during the assessment'
          : focusLost
            ? 'Window focus left the assessment tab or shifted to a sidebar tool'
            : 'Unusually rapid response pacing (<450ms per question) detected';
      setHumanGateReason(reason);
      setHumanHoldProgress(0);
      setHumanSubmitGateOpen(true);
      return;
    }

    const res = onSubmitAssessment(answers, startedAt, {
      questionTimingsMs,
      totalDurationMs,
      integrityFlags,
    });
    if (assessment.liveEndsAt) {
      playSound('click');
    } else {
      playSound(res.newMistakes.length === 0 ? 'success' : 'click');
    }
    setHumanSubmitGateOpen(false);
    setSubmittedResult(res);
  };

  const startSubmissionHold = (nativeEvt?: Event) => {
    if (isUntrustedBrowserEvent(nativeEvt)) {
      untrustedInteractionRef.current = true;
      return;
    }
    stopSubmissionHold(false);
    humanHoldStartRef.current = Date.now();
    humanHoldTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - humanHoldStartRef.current;
      const pct = Math.min(100, Math.round((elapsed / 1000) * 100));
      setHumanHoldProgress(pct);
      if (elapsed >= 1000) {
        stopSubmissionHold(false);
        finalizeSubmission(true);
      }
    }, 40);
  };

  const finalizeSubmissionRef = useRef<(bypassHumanGate?: boolean) => void>(() => {});
  finalizeSubmissionRef.current = finalizeSubmission;

  useEffect(() => {
    if (liveEndMs === null || submittedResult || items.length === 0) return;
    if (nowMs >= liveEndMs && !liveAutoSubmittedRef.current) {
      liveAutoSubmittedRef.current = true;
      setConfirmSubmitOpen(false);
      setConfirmExitOpen(false);
      setHumanSubmitGateOpen(false);
      setLiveAutoSubmitted(true);
      finalizeSubmissionRef.current(true);
    }
  }, [liveEndMs, nowMs, submittedResult, items.length]);

  const handleRequestSubmit = () => {
    playSound('click');
    if (unansweredCount > 0) {
      setConfirmSubmitOpen(true);
    } else {
      finalizeSubmission(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="empty-state-box">
        <h1>No Unseen Questions Remaining</h1>
        <p className="muted-copy">
          Every matching question in this filter has already been seen. Clear your filters or ask a teacher to add fresh questions.
        </p>
        <button type="button" className="btn btn-primary" onClick={onExit}>
          Return to Assessments
        </button>
      </div>
    );
  }

  if (!startGateVerified) {
    return (
      <section className="panel-card stack-md" aria-label="Human presence assessment check">
        <div className="shield-note" style={{ width: 'fit-content' }}>
          <ShieldIcon size={14} />
          <span>Human Presence Required</span>
        </div>
        <h1>Verify Human Presence to Begin Assessment</h1>
        <p className="muted-copy">
          Browser automation signals were detected ({startGateAutomation.reasons[0] || 'automated agent signal'}).
          Press and hold the verification button for 1 second to open {assessment.assignmentTitle}.
        </p>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className="hold-verify-btn"
            onPointerDown={(e) => startLaunchHold(e.nativeEvent)}
            onPointerUp={() => stopStartHold(true)}
            onPointerLeave={() => stopStartHold(true)}
            onPointerCancel={() => stopStartHold(true)}
            onKeyDown={(e) => {
              if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                e.preventDefault();
                startLaunchHold(e.nativeEvent);
              }
            }}
            onKeyUp={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                stopStartHold(true);
              }
            }}
          >
            {startHoldProgress > 0 && (
              <span
                className="hold-verify-fill"
                style={{ width: `${startHoldProgress}%` }}
                aria-hidden="true"
              />
            )}
            <span className="hold-verify-label">
              {startHoldProgress > 0
                ? `Unlocking (${startHoldProgress}%)...`
                : 'Hold to Start Assessment'}
            </span>
          </button>
          <button type="button" className="btn btn-secondary" onClick={onExit}>
            Return to Assessments
          </button>
        </div>
      </section>
    );
  }

  if (submittedResult) {
    const { attempt, newMistakes } = submittedResult;
    const isLivePendingPublish = Boolean(assessment.liveEndsAt);

    if (isLivePendingPublish) {
      return (
        <section className="panel-card" aria-labelledby="result-heading" data-testid="live-response-recorded">
          <div className="section-header-row">
            <div>
              <h1 id="result-heading">Response Recorded</h1>
              <p className="muted-copy">
                Your answers for {attempt.assignmentTitle} have been saved. Your score, correct answers, and mistakes will be visible once your teacher publishes the results.
              </p>
            </div>
            <span className="status-tag status-tag-neutral">Awaiting Publication</span>
          </div>

          {liveAutoSubmitted && (
            <p role="status" className="alert-inline-pass" style={{ marginBottom: '16px' }}>
              Live assignment time ended. Your responses were automatically submitted.
            </p>
          )}

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))',
              gap: '12px',
              marginBottom: '20px',
            }}
          >
            <div
              className="section-pill-row"
              style={{
                padding: '14px 16px',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-tile)',
                background: '#101010',
              }}
            >
              <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Questions Submitted</span>
              <strong
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontVariantNumeric: 'tabular-nums',
                  color: 'var(--text-primary)',
                  fontSize: '1.05rem',
                }}
              >
                {attempt.totalQuestions}
              </strong>
            </div>
            <div
              className="section-pill-row"
              style={{
                padding: '14px 16px',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-tile)',
                background: '#101010',
              }}
            >
              <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Total Time Taken</span>
              <strong
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontVariantNumeric: 'tabular-nums',
                  color: 'var(--text-primary)',
                  fontSize: '1.05rem',
                }}
              >
                {formatTimerClock(attempt.totalDurationMs ?? 0)} ({formatDurationLabel(attempt.totalDurationMs ?? 0)})
              </strong>
            </div>
          </div>

          <div className="row-wrap">
            <button type="button" className="btn btn-primary" onClick={onExit}>
              Return to Assignments
            </button>
          </div>
        </section>
      );
    }

    const totalPending = attempt.sectionSummaries.reduce((acc, s) => acc + s.blockingMistakeCount, 0);
    const scorePercent = Math.round((attempt.correctCount / Math.max(1, attempt.totalQuestions)) * 100);

    return (
      <section className="panel-card" aria-labelledby="result-heading">
        <div className="section-header-row">
          <div>
            <h1 id="result-heading">Assessment Summary: {attempt.assignmentTitle}</h1>
            <p className="muted-copy">
              Completed {attempt.totalQuestions} unique questions.
            </p>
          </div>
          <span className={`status-tag ${totalPending > 0 ? 'status-tag-blocked' : 'status-tag-passed'}`}>
            {totalPending > 0
              ? `Clear ${totalPending} Mistake${totalPending === 1 ? '' : 's'} to Pass`
              : 'Passed'}
          </span>
        </div>

        {liveAutoSubmitted && (
          <p role="status" className="alert-inline-pass" style={{ marginBottom: '16px' }}>
            Live assignment time ended. Your responses were automatically submitted.
          </p>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))',
            gap: '12px',
            marginBottom: '20px',
          }}
        >
          <div
            className="section-pill-row"
            style={{
              padding: '14px 16px',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-tile)',
            }}
          >
            <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Score</span>
            <strong
              style={{
                fontFamily: 'var(--font-mono)',
                fontVariantNumeric: 'tabular-nums',
                color: 'var(--text-primary)',
                fontSize: '1.05rem',
              }}
            >
              {attempt.correctCount} / {attempt.totalQuestions} ({scorePercent}%)
            </strong>
          </div>
          <div
            className="section-pill-row"
            style={{
              padding: '14px 16px',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-tile)',
            }}
          >
            <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Saved to Mistakes Tab</span>
            <strong
              style={{
                fontFamily: 'var(--font-mono)',
                fontVariantNumeric: 'tabular-nums',
                color: attempt.wrongCount > 0 ? 'var(--accent-orange-text)' : 'var(--accent-lime-text)',
                fontSize: '1.05rem',
              }}
            >
              {attempt.wrongCount}
            </strong>
          </div>
          <div
            className="section-pill-row"
            style={{
              padding: '14px 16px',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-tile)',
            }}
          >
            <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Total Time Taken</span>
            <strong
              style={{
                fontFamily: 'var(--font-mono)',
                fontVariantNumeric: 'tabular-nums',
                color: 'var(--text-primary)',
                fontSize: '1.05rem',
              }}
            >
              {formatDurationLabel(attempt.totalDurationMs)}
            </strong>
          </div>
        </div>

        {newMistakes.length > 0 && (
          <div
            style={{
              background: 'var(--accent-orange-soft)',
              border: '1px solid var(--accent-orange)',
              borderRadius: 'var(--radius-tile)',
              padding: '16px',
              marginBottom: '20px',
            }}
          >
            <strong style={{ color: 'var(--accent-orange-text)' }}>
              Action Required: {newMistakes.length} mistake(s) added to your Mistakes tab
            </strong>
            <p style={{ fontSize: '0.9rem', marginTop: '6px', color: 'var(--text-primary)' }}>
              You will continue receiving reminders until these mistakes are retried and cleared.
            </p>
          </div>
        )}

        <div style={{ marginBottom: '22px' }}>
          <div className="section-header-row" style={{ marginBottom: '12px' }}>
            <h2 style={{ fontSize: '1.08rem' }}>Question Review</h2>
            <div className="row-wrap" style={{ gap: '8px' }}>
              <span className="status-tag status-tag-passed">
                {attempt.correctCount} Correct
              </span>
              <span className="status-tag status-tag-blocked">
                {attempt.wrongCount} Incorrect
              </span>
            </div>
          </div>
          <ul
            aria-label="Quiz results breakdown"
            style={{
              margin: 0,
              padding: 0,
              listStyle: 'none',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            {items.map((item, idx) => {
              const q = item.question;
              const chosen = answers[q.id];
              const isCorrect = chosen === q.correctIndex;
              const isSkipped = chosen === undefined;
              const qTimeMs =
                attempt.questionDetails?.find((d) => d.questionId === q.id)?.timeSpentMs ?? 0;
              return (
                <li
                  key={q.id}
                  style={{
                    padding: '14px 16px',
                    borderRadius: 'var(--radius-tile)',
                    border: `1px solid ${
                      isCorrect ? 'rgba(184, 242, 90, 0.35)' : 'rgba(255, 138, 30, 0.4)'
                    }`,
                    background: 'var(--bg-card-hover)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div className="row-between" style={{ gap: '8px', flexWrap: 'wrap' }}>
                    <div className="row-wrap" style={{ gap: '8px' }}>
                      <span
                        className={`status-tag ${
                          isCorrect ? 'status-tag-passed' : 'status-tag-blocked'
                        }`}
                      >
                        {isCorrect ? 'Correct' : isSkipped ? 'Skipped' : 'Incorrect'}
                      </span>
                      <span
                        className={`status-tag ${isDefaultClslQuestion(q) ? 'status-tag-neutral' : 'status-tag-passed'}`}
                        style={{ fontSize: '0.72rem' }}
                      >
                        {getQuestionAuthorLabel(q)}
                      </span>
                      <span className="meta-label">Q{idx + 1}</span>
                      <span className="meta-label">Topic: {getQuestionTopic(q)}</span>
                      <span className="meta-label">Skill: {q.skill}</span>
                    </div>
                    {qTimeMs > 0 && (
                      <span
                        className="meta-label"
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {formatDurationLabel(qTimeMs)}
                      </span>
                    )}
                  </div>
                  <p style={{ fontWeight: 600, fontSize: '0.96rem', color: 'var(--text-primary)' }}>
                    {q.prompt}
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.88rem' }}>
                    <span
                      style={{
                        color: isCorrect ? 'var(--accent-lime-text)' : 'var(--accent-orange-text)',
                      }}
                    >
                      <strong>Your Answer:</strong>{' '}
                      {isSkipped
                        ? 'No answer selected'
                        : `${LETTERS[chosen]}. ${q.options[chosen]}`}
                    </span>
                    {!isCorrect && (
                      <span style={{ color: 'var(--accent-lime-text)' }}>
                        <strong>Correct Answer:</strong> {LETTERS[q.correctIndex]}.{' '}
                        {q.options[q.correctIndex]}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          {totalPending > 0 && (
            <button
              type="button"
              className="btn btn-mistake"
              onClick={() => onGoToClearMistakes(attempt.assignmentId)}
            >
              Clear Blocking Mistakes Now ({totalPending})
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={onExit}>
            Back to Home Dashboard
          </button>
        </div>
      </section>
    );
  }

  return (
    <div>
      {assessment.shortages.length > 0 && (
        <div
          role="status"
          style={{
            marginBottom: '16px',
            padding: '12px 16px',
            borderRadius: 'var(--radius-tile)',
            background: 'var(--bg-card-hover)',
            border: '1px solid var(--border-control)',
            color: 'var(--text-primary)',
            fontSize: '0.88rem',
          }}
        >
          {assessment.assignmentId.startsWith('custom-progressive-') ? (
            <>
              <strong>Progressive pool notice:</strong> Selected {assessment.totalSelected} of{' '}
              {assessment.totalRequested} requested questions from your current level. Complete remaining questions and clear pending mistakes to advance automatically.
            </>
          ) : (
            <>
              <strong>No-repetition pool notice:</strong> Selected {assessment.totalSelected} of{' '}
              {assessment.totalRequested} requested questions from the remaining unseen questions in the bank.
            </>
          )}
        </div>
      )}

      <div className="test-workspace">
        <aside className="section-nav-sidebar" aria-label="Assessment navigation">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <h2 style={{ fontSize: '1.1rem', textTransform: 'uppercase' }}>
                {assessment.assignmentTitle}
              </h2>
              <p
                className="muted-copy"
                style={{
                  fontSize: '0.82rem',
                  marginTop: '4px',
                  fontFamily: 'var(--font-mono)',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {answeredCount} of {items.length} answered
              </p>
              <p
                className="muted-copy"
                style={{
                  fontSize: '0.82rem',
                  marginTop: '2px',
                  fontFamily: 'var(--font-mono)',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                Total Time: {formatTimerClock(totalElapsedMs)}
              </p>
              {liveRemainingMs !== null && (
                <p
                  data-testid="live-assignment-timer"
                  className="status-tag status-tag-blocked"
                  style={{
                    marginTop: '6px',
                    width: 'fit-content',
                    fontFamily: 'var(--font-mono)',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  Live Time Left: {formatTimerClock(liveRemainingMs)}
                </p>
              )}
            </div>

            {focusLossCount > 0 && (
              <p role="status" className="alert-inline-error" style={{ fontSize: '0.78rem' }}>
                Focus shifted away {focusLossCount} time{focusLossCount === 1 ? '' : 's'}. Hold verification required on submit.
              </p>
            )}

            <details className="question-nav-details" open={navOpen}>
              <summary style={{ color: 'var(--text-primary)' }}>
                Question Navigator ({items.length} questions)
              </summary>
              <div className="question-grid-dots">
                {items.map((item, idx) => {
                  const isAnswered = answers[item.question.id] !== undefined;
                  const isCurrent = idx === currentIndex;
                  return (
                    <button
                      key={item.question.id}
                      type="button"
                      className={`q-dot ${isCurrent ? 'current' : isAnswered ? 'answered' : ''}`}
                      aria-label={`Question ${idx + 1}${isAnswered ? ', answered' : ''}`}
                      onClick={(e) => {
                        if (isUntrustedBrowserEvent(e.nativeEvent)) {
                          untrustedInteractionRef.current = true;
                        }
                        playSound('click');
                        setCurrentIndex(idx);
                      }}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </details>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '4px' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={(e) => {
                  if (isUntrustedBrowserEvent(e.nativeEvent)) {
                    untrustedInteractionRef.current = true;
                  }
                  handleRequestSubmit();
                }}
              >
                Submit Assessment
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setConfirmExitOpen(true)}>
                Exit Without Saving
              </button>
            </div>
          </div>
        </aside>

        <section className="question-stage scroll-reveal" aria-live="off" translate="no" data-nosnippet="">
          <div className="mistake-meta-strip">
            <span className="meta-label">
              Skill: {SKILL_META[currentItem.question.skill].label}
            </span>
            <span className="meta-label">
              Topic: {getQuestionTopic(currentItem.question)}
            </span>
            <span
              className="meta-label"
              style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}
            >
              Question {currentIndex + 1} of {items.length}
            </span>
            <span
              className="question-timer-pill"
              data-testid="question-timer"
              aria-label={`Question timer: ${formatTimerClock(currentQuestionElapsedMs)}`}
            >
              <TimerIcon size={15} />
              <span>Timer: {formatTimerClock(currentQuestionElapsedMs)}</span>
            </span>
          </div>

          {(() => {
            const isTopicPractice = assessment.assignmentId.startsWith('topic-practice-');
            const topicRes = isTopicPractice
              ? resolveTopicResources(getQuestionTopic(currentItem.question), { bank, topicMaterials })
              : null;
            return (
              <QuestionMediaBlock
                question={currentItem.question}
                showStudyMaterial={isTopicPractice}
                studyNotes={topicRes?.studyNotes}
                studyLinks={topicRes?.links}
              />
            );
          })()}

          <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
            <span
              className={`status-tag ${isDefaultClslQuestion(currentItem.question) ? 'status-tag-neutral' : 'status-tag-passed'}`}
              data-testid="question-author-badge"
            >
              {getQuestionAuthorLabel(currentItem.question)}
            </span>
            <span className="meta-label">
              {getQuestionTopic(currentItem.question)}
            </span>
          </div>

          <h1
            style={{
              fontFamily: 'var(--font-sans)',
              textTransform: 'none',
              letterSpacing: 'normal',
              fontWeight: 700,
              fontSize: 'clamp(1.12rem, 1rem + 0.5vw, 1.38rem)',
              lineHeight: 1.45,
              color: 'var(--text-primary)',
            }}
          >
            {currentItem.question.prompt}
          </h1>

          <fieldset key={currentItem.question.id} ref={mcqFieldsetRef} className="mcq-fieldset">
            <legend className="visually-hidden">Select one answer option</legend>
            {currentItem.question.options.map((optionText, optIdx) => {
              const checked = answers[currentItem.question.id] === optIdx;
              return (
                <label key={optIdx} className="mcq-option-label">
                  <input
                    type="radio"
                    name={`q-${currentItem.question.id}`}
                    value={optIdx}
                    checked={checked}
                    onClick={(e) => {
                      if (isUntrustedBrowserEvent(e.nativeEvent)) {
                        untrustedInteractionRef.current = true;
                      }
                    }}
                    onChange={() => {
                      playSound('select');
                      setAnswers((prev) => ({
                        ...prev,
                        [currentItem.question.id]: optIdx,
                      }));
                    }}
                  />
                  <span>
                    <strong style={{ fontFamily: 'var(--font-mono)' }}>{LETTERS[optIdx]}.</strong>{' '}
                    {optionText}
                  </span>
                </label>
              );
            })}
          </fieldset>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              flexWrap: 'wrap',
              paddingTop: '12px',
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <button
              type="button"
              className="btn btn-secondary"
              disabled={currentIndex === 0}
              onClick={(e) => {
                if (isUntrustedBrowserEvent(e.nativeEvent)) {
                  untrustedInteractionRef.current = true;
                }
                playSound('click');
                setCurrentIndex((i) => Math.max(0, i - 1));
              }}
            >
              Previous Question
            </button>

            {currentIndex < items.length - 1 ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={(e) => {
                  if (isUntrustedBrowserEvent(e.nativeEvent)) {
                    untrustedInteractionRef.current = true;
                  }
                  playSound('click');
                  setCurrentIndex((i) => Math.min(items.length - 1, i + 1));
                }}
              >
                Next Question
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={(e) => {
                  if (isUntrustedBrowserEvent(e.nativeEvent)) {
                    untrustedInteractionRef.current = true;
                  }
                  handleRequestSubmit();
                }}
              >
                Finish &amp; Submit Assessment
              </button>
            )}
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={confirmSubmitOpen}
        title="Submit with unanswered questions?"
        confirmLabel={`Submit (${unansweredCount} blank)`}
        cancelLabel="Keep Answering"
        confirmTone="mistake"
        onConfirm={() => {
          setConfirmSubmitOpen(false);
          finalizeSubmission(false);
        }}
        onCancel={() => setConfirmSubmitOpen(false)}
      >
        <p className="muted-copy">
          You have <strong>{unansweredCount}</strong> unanswered question(s). Any blank item will be graded as a mistake and saved in your Mistakes tab until you clear it.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={humanSubmitGateOpen}
        title="Human Submission Verification"
        confirmLabel="Return to Questions"
        showCancel={false}
        onConfirm={() => {
          stopSubmissionHold(true);
          setHumanSubmitGateOpen(false);
        }}
        onCancel={() => {
          stopSubmissionHold(true);
          setHumanSubmitGateOpen(false);
        }}
      >
        <div className="stack-sm">
          <p className="muted-copy">
            Automated submission protection triggered ({humanGateReason}). Press and hold below to verify human presence and submit this assessment.
          </p>
          <button
            type="button"
            className="hold-verify-btn"
            onPointerDown={(e) => startSubmissionHold(e.nativeEvent)}
            onPointerUp={() => stopSubmissionHold(true)}
            onPointerLeave={() => stopSubmissionHold(true)}
            onPointerCancel={() => stopSubmissionHold(true)}
            onKeyDown={(e) => {
              if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                e.preventDefault();
                startSubmissionHold(e.nativeEvent);
              }
            }}
            onKeyUp={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                stopSubmissionHold(true);
              }
            }}
          >
            {humanHoldProgress > 0 && (
              <span
                className="hold-verify-fill"
                style={{ width: `${humanHoldProgress}%` }}
                aria-hidden="true"
              />
            )}
            <span className="hold-verify-label">
              {humanHoldProgress > 0
                ? `Verifying (${humanHoldProgress}%)...`
                : 'Hold to Verify Human Submission'}
            </span>
          </button>
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmExitOpen}
        title="Exit assessment without submitting?"
        confirmLabel="Exit Assessment"
        cancelLabel="Return to Question"
        confirmTone="mistake"
        onConfirm={() => {
          setConfirmExitOpen(false);
          onExit();
        }}
        onCancel={() => setConfirmExitOpen(false)}
      >
        <p className="muted-copy">
          Your current answers in this active attempt have not been submitted yet.
        </p>
      </ConfirmDialog>
    </div>
  );
}

function MistakeClearanceRunner({
  mistakes,
  onRetryMistake,
  onExit,
}: ClearanceRunnerProps) {
  const [queue] = useState<MistakeRecord[]>(() => mistakes);
  const [index, setIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, 0 | 1 | 2 | 3>>({});
  const [clearedCount, setClearedCount] = useState(0);
  const [sessionResults, setSessionResults] = useState<
    Record<string, { cleared: boolean; chosenIndex: 0 | 1 | 2 | 3 }>
  >({});
  const [sessionComplete, setSessionComplete] = useState(false);
  const [sessionStartMs] = useState<number>(() => Date.now());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const clearanceFieldsetRef = useRef<HTMLFieldSetElement | null>(null);
  const pendingClearanceFocusRef = useRef(false);

  useEffect(() => {
    if (queue.length === 0 || sessionComplete) return;
    const timerId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(timerId);
  }, [queue.length, sessionComplete]);

  const clearanceElapsedMs = Math.max(0, nowMs - sessionStartMs);
  const current = queue[index];
  const selected = current ? selectedAnswers[current.id] ?? null : null;
  const answeredCount = queue.filter((item) => selectedAnswers[item.id] !== undefined).length;

  const handleFinishRef = useRef<() => void>(() => {});
  const handleNextRef = useRef<() => void>(() => {});

  const handleFinishSession = () => {
    const finishNow = Date.now();
    setNowMs(finishNow);
    const nextResults: Record<string, { cleared: boolean; chosenIndex: 0 | 1 | 2 | 3 }> = {};
    let totalCleared = 0;

    for (const item of queue) {
      const chosen = selectedAnswers[item.id];
      if (chosen === undefined) continue;
      const result = onRetryMistake(item.id, chosen);
      nextResults[item.id] = {
        cleared: result.cleared,
        chosenIndex: chosen,
      };
      if (result.cleared) {
        totalCleared += 1;
      }
    }

    setSessionResults(nextResults);
    setClearedCount(totalCleared);
    setSessionComplete(true);
    playSound(totalCleared === queue.length && queue.length > 0 ? 'success' : 'click');
  };

  const handlePrev = () => {
    if (index <= 0) return;
    playSound('click');
    pendingClearanceFocusRef.current = true;
    setIndex((i) => i - 1);
  };

  const handleNext = () => {
    if (index < queue.length - 1) {
      playSound('click');
      pendingClearanceFocusRef.current = true;
      setIndex((i) => i + 1);
    } else {
      handleFinishSession();
    }
  };

  handleFinishRef.current = handleFinishSession;
  handleNextRef.current = handleNext;

  useEffect(() => {
    if (queue.length === 0 || sessionComplete) return;
    const handleClearanceEnter = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) {
        return;
      }
      if (typeof document !== 'undefined' && document.querySelector('dialog[open]')) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target) {
        if (target.closest('dialog, header, .workspace-rail')) return;
        const tag = target.tagName;
        if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY' || tag === 'SELECT' || tag === 'TEXTAREA') {
          return;
        }
        if (tag === 'INPUT' && (target as HTMLInputElement).type !== 'radio') {
          return;
        }
      }
      if (selected !== null) {
        e.preventDefault();
        if (index < queue.length - 1) {
          handleNextRef.current();
        } else {
          handleFinishRef.current();
        }
      }
    };
    window.addEventListener('keydown', handleClearanceEnter);
    return () => window.removeEventListener('keydown', handleClearanceEnter);
  }, [queue.length, sessionComplete, index, selected]);

  useEffect(() => {
    if (!pendingClearanceFocusRef.current) return;
    pendingClearanceFocusRef.current = false;
    const firstRadio = clearanceFieldsetRef.current?.querySelector<HTMLInputElement>('input[type="radio"]');
    firstRadio?.focus();
  }, [index]);

  if (queue.length === 0 || !current) {
    return (
      <div className="empty-state-box">
        <h1>No Pending Mistakes to Clear</h1>
        <button type="button" className="btn btn-primary" onClick={onExit}>
          Back to Mistakes Tab
        </button>
      </div>
    );
  }

  if (sessionComplete) {
    const incorrectCount = queue.length - clearedCount;
    return (
      <section className="panel-card" aria-labelledby="clearance-summary-heading">
        <div className="section-header-row">
          <div>
            <h1 id="clearance-summary-heading">Clearance Session Summary</h1>
            <p className="muted-copy">
              Reviewed {queue.length} mistake{queue.length === 1 ? '' : 's'} in{' '}
              {formatDurationLabel(clearanceElapsedMs)}.
            </p>
          </div>
          <span
            className={`status-tag ${
              incorrectCount > 0 ? 'status-tag-blocked' : 'status-tag-passed'
            }`}
          >
            {incorrectCount === 0
              ? 'All Cleared'
              : `${incorrectCount} Still Incorrect`}
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))',
            gap: '12px',
            marginBottom: '20px',
          }}
        >
          <div
            className="section-pill-row"
            style={{
              padding: '14px 16px',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-tile)',
            }}
          >
            <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Correct (Cleared)</span>
            <strong
              style={{
                fontFamily: 'var(--font-mono)',
                color: 'var(--accent-lime-text)',
                fontSize: '1.05rem',
              }}
            >
              {clearedCount}
            </strong>
          </div>
          <div
            className="section-pill-row"
            style={{
              padding: '14px 16px',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-tile)',
            }}
          >
            <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Incorrect (Pending)</span>
            <strong
              style={{
                fontFamily: 'var(--font-mono)',
                color: incorrectCount > 0 ? 'var(--accent-orange-text)' : 'var(--accent-lime-text)',
                fontSize: '1.05rem',
              }}
            >
              {incorrectCount}
            </strong>
          </div>
          <div
            className="section-pill-row"
            style={{
              padding: '14px 16px',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-tile)',
            }}
          >
            <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Time Taken</span>
            <strong
              data-testid="question-timer"
              style={{
                fontFamily: 'var(--font-mono)',
                fontVariantNumeric: 'tabular-nums',
                color: 'var(--text-primary)',
                fontSize: '1.05rem',
              }}
            >
              Timer: {formatTimerClock(clearanceElapsedMs)}
            </strong>
          </div>
        </div>

        <ul
          aria-label="Clearance quiz results"
          style={{
            margin: '0 0 22px',
            padding: 0,
            listStyle: 'none',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          {queue.map((item, idx) => {
            const outcome = sessionResults[item.id];
            const isCleared = Boolean(outcome?.cleared);
            return (
              <li
                key={item.id}
                style={{
                  padding: '14px 16px',
                  borderRadius: 'var(--radius-tile)',
                  border: `1px solid ${
                    isCleared ? 'rgba(184, 242, 90, 0.35)' : 'rgba(255, 138, 30, 0.4)'
                  }`,
                  background: 'var(--bg-card-hover)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div className="row-wrap" style={{ gap: '8px' }}>
                  <span
                    className={`status-tag ${
                      isCleared ? 'status-tag-passed' : 'status-tag-blocked'
                    }`}
                  >
                    {isCleared ? 'Correct' : outcome ? 'Incorrect' : 'Skipped'}
                  </span>
                  <span className="meta-label">Q{idx + 1}</span>
                  <span className="meta-label">Topic: {getMistakeTopic(item)}</span>
                  <span className="meta-label">Skill: {item.skill}</span>
                </div>
                <p style={{ fontWeight: 600, fontSize: '0.96rem', color: 'var(--text-primary)' }}>
                  {item.prompt}
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.88rem' }}>
                  {outcome ? (
                    <span
                      style={{
                        color: isCleared ? 'var(--accent-lime-text)' : 'var(--accent-orange-text)',
                      }}
                    >
                      <strong>Your Answer:</strong> {LETTERS[outcome.chosenIndex]}.{' '}
                      {item.options[outcome.chosenIndex]}
                    </span>
                  ) : (
                    <span style={{ color: 'var(--accent-orange-text)' }}>
                      <strong>Status:</strong> Not answered in this session.
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" onClick={onExit}>
            Done
          </button>
        </div>
      </section>
    );
  }

  const currentTopic = getMistakeTopic(current);
  const virtualQuestion: Question = {
    id: current.questionId,
    skill: current.skill,
    difficulty: current.difficulty,
    topic: currentTopic,
    prompt: current.prompt,
    options: current.options,
    correctIndex: current.correctIndex,
    explanation: current.explanation,
    studyNote: current.studyNote,
    topicLinks: current.topicLinks,
    source: 'seed',
    createdAt: current.createdAt,
    youtube: current.youtube,
    passage: current.passage,
  };

  return (
    <section className="question-stage scroll-reveal" aria-labelledby="clearance-heading" translate="no" data-nosnippet="">
      <div className="section-header-row" style={{ marginBottom: 0 }}>
        <div>
          <span className="status-tag status-tag-blocked">
            <MistakeIcon size={14} /> Mistake Clearance Quiz
          </span>
          <h1
            id="clearance-heading"
            style={{
              fontSize: '1.4rem',
              marginTop: '8px',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            Mistake {index + 1} of {queue.length} ({answeredCount} of {queue.length} answered)
          </h1>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onExit}>
          Exit Quiz
        </button>
      </div>

      <div className="mistake-meta-strip">
        <span className="meta-label">Topic: {currentTopic}</span>
        <span className="meta-label">Skill: {current.skill}</span>
        <span className="meta-label">{current.assignmentTitle}</span>
        <span
          className="question-timer-pill"
          data-testid="question-timer"
          aria-label={`Session timer: ${formatTimerClock(clearanceElapsedMs)}`}
        >
          <TimerIcon size={15} />
          <span>Timer: {formatTimerClock(clearanceElapsedMs)}</span>
        </span>
      </div>

      <QuestionMediaBlock
        question={virtualQuestion}
        showStudyMaterial={false}
      />

      <h2
        style={{
          fontFamily: 'var(--font-sans)',
          textTransform: 'none',
          letterSpacing: 'normal',
          fontWeight: 700,
          fontSize: '1.18rem',
          lineHeight: 1.45,
          color: 'var(--text-primary)',
        }}
      >
        {current.prompt}
      </h2>

      <fieldset key={current.id} ref={clearanceFieldsetRef} className="mcq-fieldset">
        <legend className="visually-hidden">Choose the corrected answer</legend>
        {current.options.map((optionText, optIdx) => (
          <label key={optIdx} className="mcq-option-label">
            <input
              type="radio"
              name={`clear-quiz-${current.id}`}
              value={optIdx}
              checked={selected === optIdx}
              onChange={() => {
                playSound('select');
                setSelectedAnswers((prev) => ({
                  ...prev,
                  [current.id]: optIdx as 0 | 1 | 2 | 3,
                }));
              }}
            />
            <span>
              <strong style={{ fontFamily: 'var(--font-mono)' }}>{LETTERS[optIdx]}.</strong>{' '}
              {optionText}
            </span>
          </label>
        ))}
      </fieldset>

      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
        {index > 0 && (
          <button type="button" className="btn btn-secondary" onClick={handlePrev}>
            Previous Mistake
          </button>
        )}
        <button
          type="button"
          className="btn btn-primary"
          disabled={selected === null}
          onClick={handleNext}
        >
          {index < queue.length - 1 ? 'Next Mistake' : 'Finish Clearance Session'}
        </button>
      </div>
    </section>
  );
}
