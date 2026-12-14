import { useMemo, useState } from 'react';
import { SKILL_META } from '../domain/levels';
import type { BuiltAssessment } from '../domain/picker';
import { parseYouTubeUrl } from '../domain/youtube';
import type {
  MistakeRecord,
  Question,
  SectionNumber,
  TestAttempt,
} from '../types/domain';
import { ConfirmDialog } from './ConfirmDialog';
import { MistakeIcon, ShieldIcon } from './Icons';

interface AssessmentRunnerProps {
  mode: 'assessment';
  assessment: BuiltAssessment;
  onSubmitAssessment: (answers: Record<string, number>, startedAt: string) => {
    attempt: TestAttempt;
    newMistakes: MistakeRecord[];
  };
  onExit: () => void;
  onGoToClearMistakes: (assignmentId: string) => void;
}

interface ClearanceRunnerProps {
  mode: 'clearance';
  mistakes: MistakeRecord[];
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

function QuestionMediaBlock({ question }: { question: Question }) {
  const yt = question.youtube ? parseYouTubeUrl(question.youtube.url) : null;

  return (
    <>
      {question.passage && (
        <article className="reading-passage-box" aria-label={`Reading passage: ${question.passage.title}`}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
            <h3>{question.passage.title}</h3>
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div>
              <strong>{question.youtube.title}</strong>
              <span className="muted-copy" style={{ display: 'block', fontSize: '0.84rem' }}>
                Channel: {question.youtube.channel}
              </span>
            </div>
            {yt && (
              <a
                href={yt.watchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
              >
                Open Video on YouTube
              </a>
            )}
          </div>
          {yt && (
            <div className="youtube-frame-wrap">
              <iframe
                key={yt.videoId}
                src={yt.embedUrl}
                title={`Listening lesson: ${question.youtube.title}`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          )}
          {question.youtube.cueNote && (
            <p className="muted-copy" style={{ fontSize: '0.85rem' }}>
              <strong>Listening focus:</strong> {question.youtube.cueNote}
            </p>
          )}
        </div>
      )}
    </>
  );
}

function AssessmentSessionRunner({
  assessment,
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
  const [submittedResult, setSubmittedResult] = useState<{
    attempt: TestAttempt;
    newMistakes: MistakeRecord[];
  } | null>(null);

  const items = assessment.allQuestions;
  const currentItem = items[currentIndex];

  const answeredCount = useMemo(
    () => items.filter((item) => answers[item.question.id] !== undefined).length,
    [items, answers],
  );
  const unansweredCount = items.length - answeredCount;

  const finalizeSubmission = () => {
    const res = onSubmitAssessment(answers, startedAt);
    setSubmittedResult(res);
  };

  const handleRequestSubmit = () => {
    if (unansweredCount > 0) {
      setConfirmSubmitOpen(true);
    } else {
      finalizeSubmission();
    }
  };

  if (items.length === 0) {
    return (
      <div className="empty-state-box">
        <h1>No Unseen Questions Remaining</h1>
        <p className="muted-copy">
          Every question matching your selected skills and difficulty levels has already been seen in previous runs (zero repetition enforced). Reset your question cycle or upload more questions in Teacher mode.
        </p>
        <button type="button" className="btn btn-primary" onClick={onExit}>
          Return to Dashboard
        </button>
      </div>
    );
  }

  if (submittedResult) {
    const { attempt, newMistakes } = submittedResult;
    const totalPending = attempt.sectionSummaries.reduce((acc, s) => acc + s.blockingMistakeCount, 0);

    return (
      <section className="panel-card" aria-labelledby="result-heading">
        <div className="section-header-row">
          <div>
            <h1 id="result-heading">Assessment Summary: {attempt.assignmentTitle}</h1>
            <p className="muted-copy">
              Completed {attempt.totalQuestions} unique questions across {attempt.sectionSummaries.length} difficulty section(s).
            </p>
          </div>
          <span className={`status-tag ${totalPending > 0 ? 'status-tag-blocked' : 'status-tag-passed'}`}>
            {totalPending > 0
              ? `Blocked: Clear ${totalPending} Mistake${totalPending === 1 ? '' : 's'} to Pass`
              : 'All Sections Passed'}
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))',
            gap: '0.85rem',
            marginBottom: '1.25rem',
          }}
        >
          <div className="section-pill-row">
            <span>Score</span>
            <strong>
              {attempt.correctCount} / {attempt.totalQuestions} (
              {Math.round((attempt.correctCount / attempt.totalQuestions) * 100)}%)
            </strong>
          </div>
          <div className="section-pill-row">
            <span>Saved to Mistakes Tab</span>
            <strong style={{ color: attempt.wrongCount > 0 ? 'var(--accent-mistake-text)' : 'var(--status-pass-text)' }}>
              {attempt.wrongCount}
            </strong>
          </div>
        </div>

        <h2 style={{ fontSize: '1.15rem', marginBottom: '0.7rem' }}>3-Section Pass Gate Breakdown</h2>
        <ul className="section-breakdown-list" style={{ marginBottom: '1.35rem' }}>
          {attempt.sectionSummaries.map((sec) => (
            <li key={sec.sectionNumber} className="section-pill-row" style={{ padding: '0.75rem 0.9rem' }}>
              <span>
                <strong>
                  Section {sec.sectionNumber} ({sec.difficulty})
                </strong>{' '}
                · {sec.correctCount}/{sec.totalQuestions} correct
              </span>
              <span className={`status-tag ${sec.passed ? 'status-tag-passed' : 'status-tag-blocked'}`}>
                {sec.passed
                  ? 'Section Passed'
                  : `Reminder: Clear ${sec.blockingMistakeCount} mistake(s) to pass`}
              </span>
            </li>
          ))}
        </ul>

        {newMistakes.length > 0 && (
          <div
            style={{
              background: 'var(--accent-mistake-soft)',
              border: '1px solid var(--accent-mistake)',
              borderRadius: 'var(--radius-md)',
              padding: '1rem',
              marginBottom: '1.25rem',
            }}
          >
            <strong style={{ color: 'var(--accent-mistake-text)' }}>
              Action Required: {newMistakes.length} mistake(s) added to your Mistakes tab
            </strong>
            <p style={{ fontSize: '0.9rem', marginTop: '0.25rem' }}>
              You will continue receiving reminders until these mistakes are retried and cleared.
            </p>
          </div>
        )}

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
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

  const jumpToSection = (sectionNumber: SectionNumber) => {
    const idx = items.findIndex((i) => i.sectionNumber === sectionNumber);
    if (idx !== -1) setCurrentIndex(idx);
  };

  return (
    <div>
      {assessment.shortages.length > 0 && (
        <div
          role="status"
          style={{
            marginBottom: '1rem',
            padding: '0.8rem 1rem',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--brand-navy-soft)',
            border: '1px solid var(--border-subtle)',
            fontSize: '0.88rem',
          }}
        >
          <strong>No-repetition pool notice:</strong> Selected {assessment.totalSelected} of{' '}
          {assessment.totalRequested} requested questions because remaining unseen questions in the bank are exhausted for some tiers.
        </div>
      )}

      <div className="test-workspace">
        <aside className="section-nav-sidebar" aria-label="Assessment section navigation">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div>
              <h2 style={{ fontSize: '1.05rem' }}>{assessment.assignmentTitle}</h2>
              <p className="muted-copy" style={{ fontSize: '0.82rem', marginTop: '0.2rem' }}>
                {answeredCount} of {items.length} answered
              </p>
            </div>

            <div className="shield-note" style={{ width: 'fit-content' }}>
              <ShieldIcon size={14} />
              <span>Copy-Paste Blocked</span>
            </div>

            <div>
              <strong style={{ fontSize: '0.84rem', display: 'block', marginBottom: '0.45rem' }}>
                3-Section Distribution
              </strong>
              <ul className="section-breakdown-list">
                {assessment.sections.map((sec) => {
                  const isActive = currentItem.sectionNumber === sec.sectionNumber;
                  return (
                    <li key={sec.sectionNumber}>
                      <button
                        type="button"
                        className="section-pill-row"
                        style={{
                          width: '100%',
                          border: isActive ? '2px solid var(--brand-navy)' : '1px solid var(--border-subtle)',
                          cursor: sec.questions.length > 0 ? 'pointer' : 'not-allowed',
                        }}
                        disabled={sec.questions.length === 0}
                        onClick={() => jumpToSection(sec.sectionNumber)}
                      >
                        <span>
                          Sec {sec.sectionNumber}: {sec.difficulty}
                        </span>
                        <strong>{sec.questions.length} Qs</strong>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            <details className="question-nav-details" open={navOpen}>
              <summary>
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
                      aria-label={`Question ${idx + 1}, Section ${item.sectionNumber}${isAnswered ? ', answered' : ''}`}
                      onClick={() => setCurrentIndex(idx)}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </details>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.5rem' }}>
              <button type="button" className="btn btn-primary" onClick={handleRequestSubmit}>
                Submit Assessment
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setConfirmExitOpen(true)}>
                Exit Without Saving
              </button>
            </div>
          </div>
        </aside>

        <section className="question-stage" aria-live="off">
          <div className="mistake-meta-strip">
            <span className="status-tag status-tag-neutral">
              Section {currentItem.sectionNumber} ({currentItem.question.difficulty})
            </span>
            <span className="meta-label">
              Skill: {SKILL_META[currentItem.question.skill].label}
            </span>
            <span className="meta-label">
              Question {currentIndex + 1} of {items.length}
            </span>
          </div>

          <QuestionMediaBlock question={currentItem.question} />

          <h1 style={{ fontSize: 'clamp(1.15rem, 1rem + 0.6vw, 1.45rem)', lineHeight: 1.4 }}>
            {currentItem.question.prompt}
          </h1>

          <fieldset className="mcq-fieldset">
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
                    onChange={() =>
                      setAnswers((prev) => ({
                        ...prev,
                        [currentItem.question.id]: optIdx,
                      }))
                    }
                  />
                  <span>
                    <strong>{LETTERS[optIdx]}.</strong> {optionText}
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
              gap: '0.75rem',
              flexWrap: 'wrap',
              paddingTop: '0.5rem',
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <button
              type="button"
              className="btn btn-secondary"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            >
              Previous Question
            </button>

            {currentIndex < items.length - 1 ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setCurrentIndex((i) => Math.min(items.length - 1, i + 1))}
              >
                Next Question
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={handleRequestSubmit}>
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
          finalizeSubmission();
        }}
        onCancel={() => setConfirmSubmitOpen(false)}
      >
        <p className="muted-copy">
          You have <strong>{unansweredCount}</strong> unanswered question(s). Any blank item will be graded as a mistake and saved in your Mistakes tab until you clear it.
        </p>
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
  const [selected, setSelected] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ cleared: boolean; message: string } | null>(null);
  const [clearedCount, setClearedCount] = useState(0);

  if (queue.length === 0) {
    return (
      <div className="empty-state-box">
        <h1>No Pending Mistakes to Clear</h1>
        <button type="button" className="btn btn-primary" onClick={onExit}>
          Back to Mistakes Tab
        </button>
      </div>
    );
  }

  const current = queue[index];
  const virtualQuestion: Question = {
    id: current.questionId,
    skill: current.skill,
    difficulty: current.difficulty,
    prompt: current.prompt,
    options: current.options,
    correctIndex: current.correctIndex,
    explanation: current.explanation,
    source: 'seed',
    createdAt: current.createdAt,
    youtube: current.youtube,
    passage: current.passage,
  };

  const handleCheckAnswer = () => {
    if (selected !== 0 && selected !== 1 && selected !== 2 && selected !== 3) return;
    const result = onRetryMistake(current.id, selected);
    if (result.cleared) {
      setClearedCount((c) => c + 1);
      setFeedback({
        cleared: true,
        message: `Cleared. Section ${current.sectionNumber} blocker removed for this question.`,
      });
    } else {
      setFeedback({
        cleared: false,
        message: 'Incorrect again. Study the explanation below and retry or proceed to the next item.',
      });
    }
  };

  const handleNext = () => {
    if (index < queue.length - 1) {
      setIndex((i) => i + 1);
      setSelected(null);
      setFeedback(null);
    } else {
      onExit();
    }
  };

  return (
    <section className="question-stage" aria-labelledby="clearance-heading">
      <div className="section-header-row" style={{ marginBottom: 0 }}>
        <div>
          <span className="status-tag status-tag-blocked">
            <MistakeIcon size={14} /> Mistake Clearance Quiz
          </span>
          <h1 id="clearance-heading" style={{ fontSize: '1.35rem', marginTop: '0.45rem' }}>
            Clearing Mistake {index + 1} of {queue.length} ({clearedCount} cleared this session)
          </h1>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onExit}>
          Exit Quiz
        </button>
      </div>

      <div className="mistake-meta-strip">
        <span className="meta-label">Skill: {current.skill}</span>
        <span className="meta-label">
          Section {current.sectionNumber} ({current.difficulty})
        </span>
        <span className="meta-label">{current.assignmentTitle}</span>
      </div>

      <QuestionMediaBlock question={virtualQuestion} />

      <h2 style={{ fontSize: '1.2rem', lineHeight: 1.45 }}>{current.prompt}</h2>

      <fieldset className="mcq-fieldset">
        <legend className="visually-hidden">Choose the corrected answer</legend>
        {current.options.map((optionText, optIdx) => (
          <label key={optIdx} className="mcq-option-label">
            <input
              type="radio"
              name={`clear-quiz-${current.id}`}
              value={optIdx}
              checked={selected === optIdx}
              disabled={feedback?.cleared === true}
              onChange={() => setSelected(optIdx)}
            />
            <span>
              <strong>{LETTERS[optIdx]}.</strong> {optionText}
            </span>
          </label>
        ))}
      </fieldset>

      {feedback && (
        <div
          role="status"
          style={{
            padding: '0.9rem 1rem',
            borderRadius: 'var(--radius-sm)',
            background: feedback.cleared ? 'var(--status-pass-soft)' : 'var(--accent-mistake-soft)',
            border: `1px solid ${feedback.cleared ? 'var(--status-pass-text)' : 'var(--accent-mistake)'}`,
          }}
        >
          <strong style={{ color: feedback.cleared ? 'var(--status-pass-text)' : 'var(--accent-mistake-text)' }}>
            {feedback.message}
          </strong>
          <p style={{ marginTop: '0.35rem', fontSize: '0.9rem' }}>
            <strong>Explanation:</strong> {current.explanation}
          </p>
        </div>
      )}

      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
        {!feedback?.cleared && (
          <button
            type="button"
            className="btn btn-primary"
            disabled={selected === null}
            onClick={handleCheckAnswer}
          >
            Verify Answer
          </button>
        )}
        {feedback && (
          <button type="button" className="btn btn-navy" onClick={handleNext}>
            {index < queue.length - 1 ? 'Next Mistake' : 'Finish Clearance Session'}
          </button>
        )}
      </div>
    </section>
  );
}
