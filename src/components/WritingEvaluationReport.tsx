import { useMemo, useState, type ReactNode } from 'react';
import type {
  WritingAiCorrection,
  WritingAiFeedback,
  WritingErrorCategory,
} from '../types/domain';

export interface WritingEvaluationReportProps {
  feedback: WritingAiFeedback;
  responseText?: string;
  title?: string;
  fallbackNote?: string | null;
  compact?: boolean;
  defaultExpanded?: boolean;
}

const CATEGORY_ORDER: readonly WritingErrorCategory[] = [
  'Spelling',
  'Grammar',
  'Tense',
  'Word Form',
  'Punctuation',
  'Capitalization',
  'Style',
];

function resolveCategory(c: WritingAiCorrection): WritingErrorCategory {
  if (c.category) return c.category;
  const r = `${c.reason} ${c.original}`.toLowerCase();
  if (/spell|typo|misspell/.test(r)) return 'Spelling';
  if (/tense/.test(r)) return 'Tense';
  if (/adverb|adjective|word form|part of speech/.test(r)) return 'Word Form';
  if (/capital/.test(r)) return 'Capitalization';
  if (/punctuat|comma|period|spacing/.test(r)) return 'Punctuation';
  if (/style|contraction|formal|tone|wordy/.test(r)) return 'Style';
  return 'Grammar';
}

function resolveCorrectionSpans(
  text: string,
  corrections: readonly WritingAiCorrection[],
): Array<{ start: number; end: number; index: number; item: WritingAiCorrection }> {
  const spans: Array<{ start: number; end: number; index: number; item: WritingAiCorrection }> = [];
  const occupied = (start: number, end: number) =>
    spans.some((s) => start < s.end && end > s.start);

  corrections.forEach((item, idx) => {
    if (
      typeof item.offset === 'number' &&
      typeof item.length === 'number' &&
      item.offset >= 0 &&
      item.length > 0 &&
      item.offset + item.length <= text.length
    ) {
      if (!occupied(item.offset, item.offset + item.length)) {
        spans.push({
          start: item.offset,
          end: item.offset + item.length,
          index: idx + 1,
          item,
        });
        return;
      }
    }
    const needle = item.original.trim();
    if (!needle) return;
    let searchFrom = 0;
    while (searchFrom < text.length) {
      const pos = text.toLowerCase().indexOf(needle.toLowerCase(), searchFrom);
      if (pos === -1) break;
      const end = pos + needle.length;
      if (!occupied(pos, end)) {
        spans.push({ start: pos, end, index: idx + 1, item });
        break;
      }
      searchFrom = pos + 1;
    }
  });

  return spans.sort((a, b) => a.start - b.start);
}

function renderAnnotatedText(
  text: string,
  corrections: readonly WritingAiCorrection[],
): ReactNode {
  const spans = resolveCorrectionSpans(text, corrections);
  if (spans.length === 0) return text;

  const nodes: ReactNode[] = [];
  let cursor = 0;

  for (const span of spans) {
    if (span.start > cursor) {
      nodes.push(<span key={`t-${cursor}`}>{text.slice(cursor, span.start)}</span>);
    }
    const cat = resolveCategory(span.item);
    nodes.push(
      <mark
        key={`m-${span.start}-${span.index}`}
        className="ai-inline-mark"
        title={`#${span.index} ${cat}: ${span.item.original} -> ${span.item.suggestion}`}
      >
        <span>{text.slice(span.start, span.end)}</span>
        <sup className="ai-inline-badge">{span.index}</sup>
      </mark>,
    );
    cursor = span.end;
  }

  if (cursor < text.length) {
    nodes.push(<span key={`t-${cursor}`}>{text.slice(cursor)}</span>);
  }
  return nodes;
}

export function WritingEvaluationReport({
  feedback,
  responseText,
  title = 'AI Writing Rubric',
  fallbackNote = null,
  compact = false,
  defaultExpanded = false,
}: WritingEvaluationReportProps) {
  const [expanded, setExpanded] = useState(!compact || defaultExpanded);

  const categoryCounts = useMemo(() => {
    const counts = new Map<WritingErrorCategory, number>();
    for (const c of feedback.corrections) {
      const cat = resolveCategory(c);
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }
    return CATEGORY_ORDER.filter((cat) => (counts.get(cat) ?? 0) > 0).map((cat) => ({
      category: cat,
      count: counts.get(cat) ?? 0,
    }));
  }, [feedback.corrections]);

  const errorCountSummary =
    categoryCounts.length === 0
      ? '0 Errors Found'
      : categoryCounts.map((c) => `${c.count} ${c.category}`).join(' · ');

  if (compact && !expanded) {
    return (
      <div className="ai-history-summary">
        <div className="row-between" style={{ gap: '8px', flexWrap: 'wrap' }}>
          <div className="row-wrap" style={{ gap: '6px', alignItems: 'center' }}>
            <span className="status-tag status-tag-passed">
              Evaluation: {feedback.overallScore}/100
            </span>
            {feedback.readinessBand && (
              <span className="status-tag status-tag-neutral">{feedback.readinessBand}</span>
            )}
            <span
              className={`status-tag ${
                feedback.corrections.length > 0 ? 'status-tag-blocked' : 'status-tag-passed'
              }`}
            >
              {errorCountSummary}
            </span>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setExpanded(true)}
          >
            View Full Evaluation
          </button>
        </div>
        <span className="muted-copy">{feedback.summary}</span>
      </div>
    );
  }

  return (
    <section className="ai-rubric-card" aria-label="AI writing feedback">
      {fallbackNote && (
        <p role="status" className="muted-copy" style={{ fontSize: '0.8rem', margin: 0 }}>
          {fallbackNote}
        </p>
      )}

      <div className="ai-rubric-head">
        <div>
          <div className="ai-rubric-badges">
            {feedback.providerLabel && (
              <span className="status-tag status-tag-neutral">
                {feedback.providerLabel}
              </span>
            )}
            {feedback.readinessBand && (
              <span
                className={`status-tag ${
                  feedback.readinessBand === 'Proficient'
                    ? 'status-tag-passed'
                    : 'status-tag-neutral'
                }`}
              >
                {feedback.readinessBand}
              </span>
            )}
            <span
              className={`status-tag ${
                feedback.corrections.length > 0 ? 'status-tag-blocked' : 'status-tag-passed'
              }`}
            >
              {feedback.corrections.length === 0
                ? 'No Errors Flagged'
                : `${feedback.corrections.length} Mistake${
                    feedback.corrections.length === 1 ? '' : 's'
                  } Found`}
            </span>
          </div>
          <h3 className="ai-rubric-title">{title}</h3>
          <p className="muted-copy" style={{ fontSize: '0.82rem', margin: '4px 0 0' }}>
            {feedback.summary}
          </p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' }}>
          <span className="ai-rubric-overall">{feedback.overallScore}/100</span>
          {compact && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setExpanded(false)}
            >
              Hide Details
            </button>
          )}
        </div>
      </div>

      {/* Category breakdown pills */}
      <div className="ai-error-summary-pills" aria-label="Error breakdown by type">
        {categoryCounts.length === 0 ? (
          <span className="status-tag status-tag-passed">Spelling, Grammar &amp; Tense Clean</span>
        ) : (
          categoryCounts.map((entry) => (
            <span key={entry.category} className="status-tag status-tag-blocked">
              {entry.count} {entry.category}
            </span>
          ))
        )}
      </div>

      <div className="ai-rubric-metrics">
        <div className="ai-rubric-metric">
          <strong>{feedback.grammarScore}</strong>
          <span>Grammar</span>
        </div>
        <div className="ai-rubric-metric">
          <strong>{feedback.vocabularyScore}</strong>
          <span>Vocabulary</span>
        </div>
        <div className="ai-rubric-metric">
          <strong>{feedback.coherenceScore}</strong>
          <span>Coherence</span>
        </div>
        <div className="ai-rubric-metric">
          <strong>{feedback.relevanceScore}</strong>
          <span>Relevance</span>
        </div>
      </div>

      {feedback.readability && (
        <div className="ai-rubric-readability" aria-label="Writing readability snapshot">
          <div className="ai-readability-stat">
            <strong>{feedback.readability.wordCount}</strong>
            <span>Words</span>
          </div>
          <div className="ai-readability-stat">
            <strong>{feedback.readability.sentenceCount}</strong>
            <span>Sentences</span>
          </div>
          <div className="ai-readability-stat">
            <strong>{feedback.readability.avgWordsPerSentence}</strong>
            <span>Avg / Sent</span>
          </div>
          <div className="ai-readability-stat">
            <strong>{feedback.readability.uniqueWordPercent}%</strong>
            <span>Unique</span>
          </div>
          <div className="ai-readability-stat">
            <strong>{feedback.readability.transitionCount}</strong>
            <span>Links</span>
          </div>
        </div>
      )}

      {/* Inline annotated essay highlighting exact mistake locations */}
      {responseText && feedback.corrections.length > 0 && (
        <div className="ai-rubric-corrections">
          <h4 className="ai-rubric-subhead is-orange">
            Exact Mistake Locations in Write-Up
          </h4>
          <p className="ai-annotated-essay" aria-label="Highlighted mistakes in response">
            {renderAnnotatedText(responseText, feedback.corrections)}
          </p>
        </div>
      )}

      {/* Numbered detailed correction cards with category, original -> fix, sentence context, and reason */}
      {feedback.corrections.length > 0 && (
        <div className="ai-rubric-corrections">
          <h4 className="ai-rubric-subhead">
            Detailed Mistakes &amp; Fixes ({feedback.corrections.length})
          </h4>
          {feedback.corrections.map((c, idx) => {
            const cat = resolveCategory(c);
            return (
              <div key={`c-${idx}-${c.original}`} className="ai-correction-row">
                <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                  <span className="ai-mistake-index">#{idx + 1}</span>
                  <span className="status-tag status-tag-blocked">{cat}</span>
                  <span className="ai-correction-pair">
                    <del>{c.original}</del>
                    {' -> '}
                    <strong>{c.suggestion}</strong>
                  </span>
                </div>
                {c.reason && (
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-primary)' }}>
                    {c.reason}
                  </span>
                )}
                {c.sentence && (
                  <span className="muted-copy" style={{ fontSize: '0.78rem' }}>
                    In sentence: &ldquo;{c.sentence}&rdquo;
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {(feedback.strengths.length > 0 || feedback.improvements.length > 0) && (
        <div className="ai-rubric-lists">
          {feedback.strengths.length > 0 && (
            <div>
              <h4 className="ai-rubric-subhead is-lime">Strengths</h4>
              <ul>
                {feedback.strengths.map((item, idx) => (
                  <li key={`s-${idx}`}>{item}</li>
                ))}
              </ul>
            </div>
          )}
          {feedback.improvements.length > 0 && (
            <div>
              <h4 className="ai-rubric-subhead is-orange">Next Improvements</h4>
              <ul>
                {feedback.improvements.map((item, idx) => (
                  <li key={`i-${idx}`}>{item}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {feedback.wordUpgrades && feedback.wordUpgrades.length > 0 && (
        <div className="ai-rubric-corrections">
          <h4 className="ai-rubric-subhead">Vocabulary Upgrades</h4>
          {feedback.wordUpgrades.map((u) => (
            <div key={`up-${u.word}`} className="ai-upgrade-row">
              <span>
                Repeated <strong>&ldquo;{u.word}&rdquo;</strong> ({u.count}x) {' -> '} try{' '}
                <strong>{u.alternatives.join(', ')}</strong>
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
