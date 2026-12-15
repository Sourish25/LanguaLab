import { useMemo, useState } from 'react';
import { buildMistakeReminders } from '../domain/levels';
import { getMistakeTopic, resolveTopicResources, topicKey } from '../domain/topics';
import { parseYouTubeUrl } from '../domain/youtube';
import type {
  ActiveSkill,
  MistakeRecord,
  Question,
  ReminderSettings,
  SectionNumber,
  TopicMaterial,
} from '../types/domain';
import { MistakeIcon } from './Icons';

interface MistakesViewProps {
  mistakes: MistakeRecord[];
  bank: Question[];
  topicMaterials: TopicMaterial[];
  reminderSettings: ReminderSettings;
  searchQuery?: string;
  onRetrySingleMistake: (mistakeId: string, chosenIndex: 0 | 1 | 2 | 3) => { cleared: boolean };
  onStartMistakeQuiz: (filteredMistakes: MistakeRecord[]) => void;
  onPracticeTopic: (topic: string) => void;
  onUpdateReminderSettings: (patch: Partial<ReminderSettings>) => void;
  onTriggerReminderNow: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function MistakesView({
  mistakes,
  bank,
  topicMaterials,
  reminderSettings,
  searchQuery = '',
  onRetrySingleMistake,
  onStartMistakeQuiz,
  onPracticeTopic,
  onUpdateReminderSettings,
  onTriggerReminderNow,
}: MistakesViewProps) {
  const [statusFilter, setStatusFilter] = useState<'unresolved' | 'cleared' | 'all'>('unresolved');
  const [skillFilter, setSkillFilter] = useState<'all' | ActiveSkill>('all');
  const [sectionFilter, setSectionFilter] = useState<'all' | SectionNumber>('all');
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [retryFeedback, setRetryFeedback] = useState<Record<string, { ok: boolean; message: string }>>({});
  const [attemptedIds, setAttemptedIds] = useState<Record<string, boolean>>({});
  const [lastClearBanner, setLastClearBanner] = useState<string | null>(null);
  const [notificationNote, setNotificationNote] = useState<string | null>(null);

  const isSnoozed = Boolean(
    reminderSettings.snoozedUntil && new Date(reminderSettings.snoozedUntil).getTime() > Date.now(),
  );

  const unresolvedCount = mistakes.filter((m) => m.status === 'unresolved').length;
  const clearedCount = mistakes.filter((m) => m.status === 'cleared').length;
  const reminders = useMemo(() => buildMistakeReminders(mistakes), [mistakes]);
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const availableTopics = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of mistakes) {
      const t = getMistakeTopic(m);
      const k = topicKey(t);
      if (k && !map.has(k)) map.set(k, t);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [mistakes]);

  const filteredMistakes = useMemo(() => {
    return mistakes.filter((m) => {
      const mTopic = getMistakeTopic(m);
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (skillFilter !== 'all' && m.skill !== skillFilter) return false;
      if (sectionFilter !== 'all' && m.sectionNumber !== sectionFilter) return false;
      if (topicFilter !== 'all' && topicKey(mTopic) !== topicKey(topicFilter)) return false;
      if (normalizedQuery) {
        const haystack = `${m.prompt} ${m.assignmentTitle} ${m.skill} ${m.difficulty} ${mTopic} ${m.studyNote ?? ''} ${m.explanation}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [mistakes, statusFilter, skillFilter, sectionFilter, topicFilter, normalizedQuery]);

  const topicStudyGroups = useMemo(() => {
    const groups = new Map<
      string,
      { topic: string; pending: MistakeRecord[]; cleared: MistakeRecord[] }
    >();
    const hasNarrowingFilter =
      skillFilter !== 'all' ||
      sectionFilter !== 'all' ||
      topicFilter !== 'all' ||
      normalizedQuery.length > 0;
    const sourceList =
      filteredMistakes.length > 0
        ? filteredMistakes
        : statusFilter === 'unresolved' && unresolvedCount === 0 && !hasNarrowingFilter
          ? mistakes
          : [];
    for (const m of sourceList) {
      const t = getMistakeTopic(m);
      const k = topicKey(t);
      const bucket = groups.get(k) ?? { topic: t, pending: [], cleared: [] };
      if (m.status === 'unresolved') bucket.pending.push(m);
      else bucket.cleared.push(m);
      groups.set(k, bucket);
    }
    return Array.from(groups.values())
      .map((g) => ({
        ...g,
        resources: resolveTopicResources(g.topic, { bank, topicMaterials }, mistakes),
      }))
      .sort((a, b) => b.pending.length - a.pending.length || a.topic.localeCompare(b.topic));
  }, [
    filteredMistakes,
    mistakes,
    bank,
    topicMaterials,
    statusFilter,
    unresolvedCount,
    skillFilter,
    sectionFilter,
    topicFilter,
    normalizedQuery,
  ]);

  const pendingFiltered = filteredMistakes.filter((m) => m.status === 'unresolved');

  const handleToggleBrowserAlerts = async (enabled: boolean) => {
    if (!enabled) {
      onUpdateReminderSettings({ browserNotifications: false });
      setNotificationNote('Browser push alerts disabled. In-app section reminders remain active.');
      return;
    }

    if (typeof Notification === 'undefined') {
      onUpdateReminderSettings({ browserNotifications: false });
      setNotificationNote('Browser notifications are unavailable in this environment; in-app reminders stay active.');
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        onUpdateReminderSettings({ browserNotifications: true });
        setNotificationNote('Browser notifications enabled for unresolved section mistakes.');
      } else {
        onUpdateReminderSettings({ browserNotifications: false });
        setNotificationNote('Notification permission was not granted. In-app reminders remain active.');
      }
    } catch {
      onUpdateReminderSettings({ browserNotifications: false });
      setNotificationNote('Could not request notification permission; using in-app reminders.');
    }
  };

  const handleInlineSubmit = (mistake: MistakeRecord) => {
    const chosen = selectedAnswers[mistake.id];
    if (chosen !== 0 && chosen !== 1 && chosen !== 2 && chosen !== 3) {
      setRetryFeedback((prev) => ({
        ...prev,
        [mistake.id]: { ok: false, message: 'Select an answer option before submitting.' },
      }));
      return;
    }

    const { cleared } = onRetrySingleMistake(mistake.id, chosen);
    setAttemptedIds((prev) => ({ ...prev, [mistake.id]: true }));
    if (cleared) {
      const remainingInSection = mistakes.filter(
        (m) =>
          m.id !== mistake.id &&
          m.status === 'unresolved' &&
          m.assignmentId === mistake.assignmentId &&
          m.sectionNumber === mistake.sectionNumber,
      ).length;
      setLastClearBanner(
        remainingInSection === 0
          ? `Cleared. Section ${mistake.sectionNumber} (${mistake.difficulty}) of "${mistake.assignmentTitle}" now has 0 blockers and is Passed.`
          : `Cleared. Section ${mistake.sectionNumber} of "${mistake.assignmentTitle}" progress updated (${remainingInSection} blocker(s) remaining).`,
      );
      setRetryFeedback((prev) => ({
        ...prev,
        [mistake.id]: {
          ok: true,
          message: `Cleared. Section ${mistake.sectionNumber} progress has been updated.`,
        },
      }));
    } else {
      setRetryFeedback((prev) => ({
        ...prev,
        [mistake.id]: {
          ok: false,
          message: 'Still incorrect. Review the study explanation below and try again to clear this blocker.',
        },
      }));
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="panel-card">
        <div className="section-header-row">
          <div>
            <h1>Mistake Vault &amp; Section Clearance</h1>
            <p className="muted-copy">
              Every missed problem is stored here. Clear all mistakes for a section or test to unlock its Passed status.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            {pendingFiltered.length > 0 && (
              <button
                type="button"
                className="btn btn-mistake"
                onClick={() => onStartMistakeQuiz(pendingFiltered)}
              >
                Start Clearance Quiz ({pendingFiltered.length})
              </button>
            )}
          </div>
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
            <span>Pending to Clear</span>
            <strong style={{ color: unresolvedCount > 0 ? 'var(--accent-orange-text)' : 'var(--accent-lime-text)' }}>
              {unresolvedCount}
            </strong>
          </div>
          <div className="section-pill-row">
            <span>Cleared History</span>
            <strong style={{ color: 'var(--accent-lime-text)' }}>{clearedCount}</strong>
          </div>
          <div className="section-pill-row">
            <span>Blocked Sections</span>
            <strong>{reminders.length}</strong>
          </div>
        </div>
      </div>

      {lastClearBanner && (
        <div
          role="status"
          className="alert-inline-pass"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
            flexWrap: 'wrap',
          }}
        >
          <span>{lastClearBanner}</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setLastClearBanner(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {reminders.length > 0 && (
        <section className="panel-card panel-card-emphasis" aria-labelledby="active-reminders-heading">
          <div className="section-header-row" style={{ marginBottom: '0.75rem' }}>
            <div>
              <h2 id="active-reminders-heading" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <MistakeIcon size={19} />
                <span>Active Clearance Reminders</span>
              </h2>
              <p className="muted-copy">
                {reminderSettings.enabled
                  ? isSnoozed
                    ? 'Timed reminders are snoozed temporarily; blocked section alerts remain listed below.'
                    : `In-app and optional browser reminders fire every ${reminderSettings.cadenceMinutes} minutes until cleared.`
                  : 'Timed reminders are paused; blocked section alerts remain listed below.'}
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <label htmlFor="cadence-select" style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                Remind every:
              </label>
              <select
                id="cadence-select"
                className="field-control"
                style={{ minBlockSize: '44px', paddingBlock: '0.25rem', fontSize: '0.86rem' }}
                value={reminderSettings.cadenceMinutes}
                onChange={(e) =>
                  onUpdateReminderSettings({
                    cadenceMinutes: Number(e.target.value) as 15 | 30 | 60,
                  })
                }
              >
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={60}>60 minutes</option>
              </select>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  onUpdateReminderSettings({
                    enabled: !reminderSettings.enabled,
                    snoozedUntil: undefined,
                  })
                }
              >
                {reminderSettings.enabled ? 'Pause Timed Reminders' : 'Resume Reminders'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  onUpdateReminderSettings({
                    snoozedUntil: isSnoozed
                      ? undefined
                      : new Date(Date.now() + 60 * 60 * 1000).toISOString(),
                  })
                }
              >
                {isSnoozed ? 'Cancel Snooze' : 'Snooze 1 Hour'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleToggleBrowserAlerts(!reminderSettings.browserNotifications)}
              >
                {reminderSettings.browserNotifications ? 'Disable Browser Alerts' : 'Enable Browser Alerts'}
              </button>
              <button
                type="button"
                className="btn btn-navy btn-sm"
                onClick={onTriggerReminderNow}
              >
                Send Reminder Now
              </button>
            </div>
          </div>

          {notificationNote && (
            <p role="status" className="muted-copy" style={{ marginBottom: '0.75rem', fontWeight: 600 }}>
              {notificationNote}
            </p>
          )}

          <ul className="section-breakdown-list">
            {reminders.map((rem) => (
              <li
                key={rem.key}
                className="section-pill-row"
                style={{
                  background: 'var(--accent-orange-soft)',
                  border: '1px solid var(--accent-orange)',
                  padding: '0.65rem 0.85rem',
                }}
              >
                <span>{rem.message}</span>
                <button
                  type="button"
                  className="btn btn-mistake btn-sm"
                  onClick={() => {
                    const subset = mistakes.filter(
                      (m) =>
                        m.status === 'unresolved' &&
                        m.assignmentId === rem.assignmentId &&
                        m.sectionNumber === rem.sectionNumber,
                    );
                    if (subset.length > 0) onStartMistakeQuiz(subset);
                  }}
                >
                  Clear Section {rem.sectionNumber}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div role="search">
        <div className="filter-toolbar" aria-label="Filter mistakes">
          <div className="field-group">
            <label htmlFor="filter-mistake-status">Status</label>
            <select
              id="filter-mistake-status"
              className="field-control"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'unresolved' | 'cleared' | 'all')}
            >
              <option value="unresolved">Pending to Clear ({unresolvedCount})</option>
              <option value="cleared">Cleared History ({clearedCount})</option>
              <option value="all">All Stored ({mistakes.length})</option>
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="filter-mistake-skill">Skill</label>
            <select
              id="filter-mistake-skill"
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
            <label htmlFor="filter-mistake-section">Difficulty Section</label>
            <select
              id="filter-mistake-section"
              className="field-control"
              value={String(sectionFilter)}
              onChange={(e) => {
                const v = e.target.value;
                setSectionFilter(v === 'all' ? 'all' : (Number(v) as SectionNumber));
              }}
            >
              <option value="all">All 3 Sections</option>
              <option value="1">Section 1 (Easy)</option>
              <option value="2">Section 2 (Medium)</option>
              <option value="3">Section 3 (Hard)</option>
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="filter-mistake-topic">Topic</label>
            <select
              id="filter-mistake-topic"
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

      {mistakes.length > 0 && topicStudyGroups.length > 0 && (
        <section className="panel-card" aria-labelledby="topic-study-hub-heading">
          <div className="section-header-row" style={{ marginBottom: '12px' }}>
            <div>
              <h2 id="topic-study-hub-heading">Practice &amp; Study Material by Mistake Topic</h2>
              <p className="muted-copy">
                Review attached YouTube videos, study links, and notes for the topics where you made mistakes, then launch targeted practice questions.
              </p>
            </div>
          </div>

          <div className="topic-hub-grid">
            {topicStudyGroups.map((group) => (
              <article key={group.topic} className="topic-study-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', flexWrap: 'wrap' }}>
                  <h3>{group.topic}</h3>
                  <span
                    className={`status-tag ${group.pending.length > 0 ? 'status-tag-blocked' : 'status-tag-passed'}`}
                  >
                    {group.pending.length > 0
                      ? `${group.pending.length} pending`
                      : `${group.cleared.length} cleared`}
                  </span>
                </div>

                {group.resources.summary && (
                  <p className="muted-copy" style={{ fontSize: '0.86rem' }}>
                    {group.resources.summary}
                  </p>
                )}

                {group.resources.studyNotes.length > 0 && (
                  <div className="topic-notes-box">
                    <strong>Study Notes:</strong>{' '}
                    <span>{group.resources.studyNotes.join(' ')}</span>
                  </div>
                )}

                {group.resources.links.length > 0 && (
                  <div className="study-links-list">
                    {group.resources.links.map((link) => {
                      const yt = link.kind === 'youtube' ? parseYouTubeUrl(link.url) : null;
                      return (
                        <div key={link.url} className="study-link-item">
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '0.85rem' }}>
                              <strong>{link.kind === 'youtube' ? 'YouTube:' : 'Material:'}</strong>{' '}
                              {link.title}
                              {link.channelOrSource ? ` (${link.channelOrSource})` : ''}
                            </span>
                            <a
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-secondary btn-sm"
                            >
                              {link.kind === 'youtube' ? 'Watch Video' : 'Open Material'}
                            </a>
                          </div>
                          {yt && (
                            <details style={{ marginTop: '6px' }}>
                              <summary style={{ cursor: 'pointer', fontSize: '0.82rem', color: 'var(--accent-lime-text)', fontWeight: 600 }}>
                                Play Video Lesson Inline
                              </summary>
                              <div className="youtube-frame-wrap" style={{ marginTop: '8px' }}>
                                <iframe
                                  src={yt.embedUrl}
                                  title={`Topic lesson: ${link.title}`}
                                  loading="lazy"
                                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                  allowFullScreen
                                />
                              </div>
                            </details>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: 'auto' }}>
                  {group.resources.bankQuestions.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onPracticeTopic(group.topic)}
                    >
                      Practice Topic ({group.resources.bankQuestions.length} Qs)
                    </button>
                  )}
                  {group.pending.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-mistake btn-sm"
                      onClick={() => onStartMistakeQuiz(group.pending)}
                    >
                      Clear Topic Mistakes ({group.pending.length})
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {filteredMistakes.length === 0 ? (
        <div className="empty-state-box">
          <h3>No Mistakes Match Current Filters</h3>
          <p className="muted-copy">
            {mistakes.length === 0
              ? 'You have zero recorded mistakes so far. Complete an assessment to test your skills across all three sections.'
              : 'Try switching the status, skill filter, or search query to inspect other items.'}
          </p>
        </div>
      ) : (
        <div className="mistake-list">
          {filteredMistakes.map((mistake) => {
            const parsedYt = mistake.youtube ? parseYouTubeUrl(mistake.youtube.url) : null;
            const feedback = retryFeedback[mistake.id];
            const selected = selectedAnswers[mistake.id];
            const mistakeTopic = getMistakeTopic(mistake);
            const topicRes = resolveTopicResources(mistakeTopic, { bank, topicMaterials }, [mistake]);
            const extraCardLinks = parsedYt
              ? topicRes.links.filter((link) => {
                  const linkYt = link.kind === 'youtube' ? parseYouTubeUrl(link.url) : null;
                  return !linkYt || linkYt.videoId !== parsedYt.videoId;
                })
              : topicRes.links;

            return (
              <article
                key={mistake.id}
                className={`mistake-card ${mistake.status === 'unresolved' ? 'mistake-card-pending' : ''}`}
              >
                <div className="mistake-meta-strip">
                  <span
                    className={`status-tag ${
                      mistake.status === 'unresolved' ? 'status-tag-blocked' : 'status-tag-passed'
                    }`}
                  >
                    {mistake.status === 'unresolved' ? 'Pending Clearance' : 'Cleared'}
                  </span>
                  <span className="meta-label">Topic: {mistakeTopic}</span>
                  <span className="meta-label">Skill: {mistake.skill}</span>
                  <span className="meta-label">
                    Section {mistake.sectionNumber} ({mistake.difficulty})
                  </span>
                  <span className="meta-label">{mistake.assignmentTitle}</span>
                  <span className="meta-label">Attempts: {mistake.attemptCount}</span>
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
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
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

                <div
                  style={{
                    padding: '0.75rem 0.95rem',
                    borderRadius: 'var(--radius-control)',
                    background: 'var(--bg-pill)',
                    fontSize: '0.88rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.3rem',
                  }}
                >
                  <span>
                    <strong>Your previous answer:</strong>{' '}
                    {mistake.lastWrongIndex === -1
                      ? 'Skipped (no option selected)'
                      : `${OPTION_LETTERS[mistake.lastWrongIndex]}. ${mistake.options[mistake.lastWrongIndex]}`}
                  </span>
                  {mistake.status === 'cleared' && (
                    <span>
                      <strong>Verified correct answer:</strong>{' '}
                      {OPTION_LETTERS[mistake.correctIndex]}. {mistake.options[mistake.correctIndex]}
                    </span>
                  )}
                  {(mistake.status === 'cleared' || attemptedIds[mistake.id]) ? (
                    <span>
                      <strong>Study explanation:</strong> {mistake.explanation}
                    </span>
                  ) : (
                    <span className="muted-copy">
                      <strong>Study explanation:</strong> Reveals after your retry attempt so you can verify recall without spoilers.
                    </span>
                  )}
                </div>

                {(topicRes.studyNotes.length > 0 || extraCardLinks.length > 0) && (
                  <div className="topic-notes-box" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <strong>Study Material for {mistakeTopic}</strong>
                      {topicRes.bankQuestions.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onPracticeTopic(mistakeTopic)}
                        >
                          Practice {mistakeTopic} ({topicRes.bankQuestions.length} Qs)
                        </button>
                      )}
                    </div>
                    {topicRes.studyNotes.length > 0 && (
                      <p style={{ fontSize: '0.86rem', color: 'var(--text-primary)' }}>
                        {topicRes.studyNotes.join(' ')}
                      </p>
                    )}
                    {extraCardLinks.length > 0 && (
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        {extraCardLinks.map((link) => (
                          <a
                            key={link.url}
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-secondary btn-sm"
                          >
                            {link.kind === 'youtube' ? `YouTube: ${link.title}` : link.title}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {mistake.status === 'unresolved' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                    <fieldset className="mcq-fieldset">
                      <legend style={{ fontWeight: 700, fontSize: '0.9rem', marginBottom: '0.4rem' }}>
                        Retry to clear this mistake:
                      </legend>
                      {mistake.options.map((opt, optIdx) => (
                        <label key={optIdx} className="mcq-option-label">
                          <input
                            type="radio"
                            name={`retry-${mistake.id}`}
                            value={optIdx}
                            checked={selected === optIdx}
                            onChange={() =>
                              setSelectedAnswers((prev) => ({ ...prev, [mistake.id]: optIdx }))
                            }
                          />
                          <span>
                            <strong>{OPTION_LETTERS[optIdx]}.</strong> {opt}
                          </span>
                        </label>
                      ))}
                    </fieldset>

                    {feedback && (
                      <p
                        role="status"
                        style={{
                          fontWeight: 700,
                          fontSize: '0.88rem',
                          color: feedback.ok ? 'var(--accent-lime-text)' : 'var(--accent-orange-text)',
                        }}
                      >
                        {feedback.message}
                      </p>
                    )}

                    <div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => handleInlineSubmit(mistake)}
                      >
                        Verify &amp; Clear Mistake
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
