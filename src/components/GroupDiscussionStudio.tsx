import { useEffect, useMemo, useRef, useState } from 'react';
import { playSound } from '../domain/soundFx';
import { formatDurationLabel, formatTimerClock } from '../domain/time';
import type { LiveArenaSessionRecord, UserSession } from '../types/domain';
import { ArrowLeftIcon, SpeakingIcon, TimerIcon } from './Icons';

type GroupFormat = '2v2' | '3v3';

interface GdTopic {
  id: string;
  title: string;
  context: string;
  teamALabel: string;
  teamBLabel: string;
}

const GD_TOPICS: readonly GdTopic[] = [
  {
    id: 'gd-ai-edu',
    title: 'Should AI writing assistants be allowed in university exams?',
    context: 'Weigh academic integrity, real-world workplace readiness, and fair evaluation.',
    teamALabel: 'Team A (Allow With Rules)',
    teamBLabel: 'Team B (Restrict in Exams)',
  },
  {
    id: 'gd-remote-work',
    title: 'Does hybrid work improve innovation or slow team mentoring?',
    context: 'Balance focus time and flexibility with spontaneous collaboration and onboarding.',
    teamALabel: 'Team A (Hybrid Boosts Results)',
    teamBLabel: 'Team B (In-Office Is Stronger)',
  },
  {
    id: 'gd-social-media',
    title: 'Should colleges limit smartphone use during lectures?',
    context: 'Discuss attention span, digital research tools, and student autonomy.',
    teamALabel: 'Team A (Limit in Class)',
    teamBLabel: 'Team B (Self-Regulation)',
  },
];

const GD_MARKERS = ['however', 'furthermore', 'building on', 'evidence', 'for example', 'therefore', 'while i agree', 'in conclusion'];

const AI_NAMES = ['Aarav (AI)', 'Riya (AI)', 'Kabir (AI)', 'Ananya (AI)', 'Vikram (AI)'];

interface GdTurn {
  id: string;
  speaker: string;
  team: 'A' | 'B';
  text: string;
  isAi: boolean;
  round: number;
}

function makeGdCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return `GD-${out}`;
}

export interface GroupDiscussionStudioProps {
  session: UserSession;
  onRecordSession?: (record: LiveArenaSessionRecord) => void;
  onBack?: () => void;
}

export function GroupDiscussionStudio({
  session,
  onRecordSession,
  onBack,
}: GroupDiscussionStudioProps) {
  const [format, setFormat] = useState<GroupFormat>('2v2');
  const [topicId, setTopicId] = useState<string>(GD_TOPICS[0].id);
  const [phase, setPhase] = useState<'setup' | 'lobby' | 'active' | 'summary'>('setup');
  const [roomCode, setRoomCode] = useState('');
  const [joinInput, setJoinInput] = useState('');
  const [teamAMembers, setTeamAMembers] = useState<string[]>([]);
  const [teamBMembers, setTeamBMembers] = useState<string[]>([]);
  const [turns, setTurns] = useState<GdTurn[]>([]);
  const [draft, setDraft] = useState('');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const startRef = useRef<number>(Date.now());
  const recordedRef = useRef(false);

  const teamSize = format === '2v2' ? 2 : 3;
  const totalSlots = teamSize * 2;
  const totalRounds = 3;

  const topic = useMemo(
    () => GD_TOPICS.find((t) => t.id === topicId) ?? GD_TOPICS[0],
    [topicId],
  );

  useEffect(() => {
    if (phase !== 'active') return undefined;
    const id = window.setInterval(() => setElapsedMs(Math.max(0, Date.now() - startRef.current)), 500);
    return () => window.clearInterval(id);
  }, [phase]);

  const handleCreateGroup = () => {
    playSound('click');
    const code = makeGdCode();
    setRoomCode(code);
    setTeamAMembers([session.displayName]);
    setTeamBMembers([]);
    setTurns([]);
    setErrorMsg(null);
    recordedRef.current = false;
    setPhase('lobby');
  };

  const handleJoinGroup = () => {
    const clean = joinInput.trim().toUpperCase();
    if (clean.length < 4) {
      playSound('error');
      setErrorMsg('Enter a valid group discussion code (e.g., GD-4K9M).');
      return;
    }
    playSound('click');
    setRoomCode(clean);
    setTeamAMembers(['Peer Host']);
    setTeamBMembers([session.displayName]);
    setTurns([]);
    setErrorMsg(null);
    recordedRef.current = false;
    setPhase('lobby');
  };

  const handleFillWithAi = () => {
    playSound('start');
    const neededA = Math.max(0, teamSize - teamAMembers.length);
    const neededB = Math.max(0, teamSize - teamBMembers.length);
    let idx = 0;
    const nextA = [...teamAMembers];
    const nextB = [...teamBMembers];
    for (let i = 0; i < neededA; i++) nextA.push(AI_NAMES[idx++ % AI_NAMES.length]);
    for (let i = 0; i < neededB; i++) nextB.push(AI_NAMES[idx++ % AI_NAMES.length]);
    setTeamAMembers(nextA);
    setTeamBMembers(nextB);
    startRef.current = Date.now();
    setElapsedMs(0);
    setPhase('active');
  };

  const myTeam: 'A' | 'B' = teamBMembers.includes(session.displayName) ? 'B' : 'A';
  const myTurns = turns.filter((t) => !t.isAi && t.speaker === session.displayName);
  const currentRound = Math.min(totalRounds, myTurns.length + 1);

  const handleSubmitTurn = (event: React.FormEvent) => {
    event.preventDefault();
    const clean = draft.trim();
    if (clean.length < 5) {
      playSound('error');
      setErrorMsg('Enter at least a short point before submitting your turn.');
      return;
    }
    setErrorMsg(null);
    playSound('success');

    const myEntry: GdTurn = {
      id: `gd-t-${Date.now()}`,
      speaker: session.displayName,
      team: myTeam,
      text: clean,
      isAi: false,
      round: currentRound,
    };

    const oppTeam: 'A' | 'B' = myTeam === 'A' ? 'B' : 'A';
    const oppMembers = oppTeam === 'A' ? teamAMembers : teamBMembers;
    const oppSpeaker = oppMembers[0] ?? 'Opposition (AI)';
    const aiReply: GdTurn = {
      id: `gd-ai-${Date.now() + 1}`,
      speaker: oppSpeaker,
      team: oppTeam,
      text:
        currentRound === 1
          ? `Building on that point, ${oppTeam === 'A' ? 'supporting' : 'limiting'} this policy requires clear evidence and balanced rules so every participant stays accountable.`
          : currentRound === 2
            ? 'While I agree that flexibility matters, we must weigh long-term skill growth and fairness across the whole group before concluding.'
            : 'In conclusion, both teams highlighted strong priorities; combining clear guidelines with thoughtful feedback gives the best outcome.',
      isAi: true,
      round: currentRound,
    };

    const nextTurns = [...turns, myEntry, aiReply];
    setTurns(nextTurns);
    setDraft('');

    if (myTurns.length + 1 >= totalRounds) {
      const durationMs = Math.max(1000, Date.now() - startRef.current);
      setElapsedMs(durationMs);
      setPhase('summary');
      if (!recordedRef.current && onRecordSession) {
        recordedRef.current = true;
        const wordsSpoken = nextTurns
          .filter((t) => !t.isAi)
          .reduce((sum, t) => sum + t.text.split(/\s+/).filter(Boolean).length, 0);
        const combined = nextTurns
          .filter((t) => !t.isAi)
          .map((t) => t.text.toLowerCase())
          .join(' ');
        const markers = GD_MARKERS.filter((m) => combined.includes(m)).length;
        onRecordSession({
          id: `gd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          section: 'debate',
          roomCode,
          title: `GD (${format}): ${topic.title}`,
          detailLabel: `Team ${myTeam} (${format})`,
          studentId: session.accessId,
          studentName: session.displayName,
          opponentName: `${format} Group`,
          opponentIsLivePeer: false,
          durationMs,
          turnsCompleted: totalRounds,
          wordsSpoken,
          discourseMarkersCount: markers,
          completed: true,
          completedAt: new Date().toISOString(),
        });
      }
    }
  };

  if (phase === 'setup') {
    return (
      <section className="panel-card stack-md" aria-label="Group Discussion studio setup">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <span className="status-tag status-tag-passed" style={{ marginBottom: '6px' }}>
              Group Discussion · 2v2 or 3v3
            </span>
            <h2 style={{ fontSize: '1.35rem', margin: 0 }}>Start a Group Discussion</h2>
            <p className="muted-copy" style={{ fontSize: '0.86rem', marginTop: '4px' }}>
              Choose a required 2v2 (4 students) or 3v3 (6 students) team format before starting.
            </p>
          </div>
          {onBack && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
              <ArrowLeftIcon size={16} />
              <span>Back to Speaking</span>
            </button>
          )}
        </div>

        <div className="responsive-two-col">
          <button
            type="button"
            className={`skill-card ${format === '2v2' ? 'is-selected' : ''}`}
            style={{
              textAlign: 'left',
              cursor: 'pointer',
              borderColor: format === '2v2' ? 'var(--accent-lime)' : undefined,
            }}
            onClick={() => {
              playSound('click');
              setFormat('2v2');
            }}
          >
            <div className="row-between">
              <strong style={{ fontSize: '1.1rem' }}>2v2 Group (4 Total)</strong>
              <span className={`status-tag ${format === '2v2' ? 'status-tag-passed' : 'status-tag-neutral'}`}>
                {format === '2v2' ? 'Selected' : '2 vs 2'}
              </span>
            </div>
            <span className="muted-copy" style={{ fontSize: '0.84rem' }}>
              Team A (2 speakers) vs Team B (2 speakers). Fast 3-round discussion.
            </span>
          </button>

          <button
            type="button"
            className={`skill-card ${format === '3v3' ? 'is-selected' : ''}`}
            style={{
              textAlign: 'left',
              cursor: 'pointer',
              borderColor: format === '3v3' ? 'var(--accent-lime)' : undefined,
            }}
            onClick={() => {
              playSound('click');
              setFormat('3v3');
            }}
          >
            <div className="row-between">
              <strong style={{ fontSize: '1.1rem' }}>3v3 Group (6 Total)</strong>
              <span className={`status-tag ${format === '3v3' ? 'status-tag-passed' : 'status-tag-neutral'}`}>
                {format === '3v3' ? 'Selected' : '3 vs 3'}
              </span>
            </div>
            <span className="muted-copy" style={{ fontSize: '0.84rem' }}>
              Team A (3 speakers) vs Team B (3 speakers). Full panel discussion.
            </span>
          </button>
        </div>

        <div className="field-group">
          <label htmlFor="gd-topic-select">Discussion Topic</label>
          <select
            id="gd-topic-select"
            className="field-control"
            value={topicId}
            onChange={(e) => setTopicId(e.target.value)}
          >
            {GD_TOPICS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
          <span className="muted-copy" style={{ fontSize: '0.82rem' }}>
            {topic.context}
          </span>
        </div>

        <div className="responsive-two-col">
          <button type="button" className="btn btn-primary" onClick={handleCreateGroup}>
            <SpeakingIcon size={16} />
            <span>Create {format} Group Room</span>
          </button>
          <div className="row-wrap" style={{ gap: '8px' }}>
            <input
              type="text"
              className="field-control"
              style={{ flex: 1, minWidth: '140px' }}
              value={joinInput}
              onChange={(e) => setJoinInput(e.target.value)}
              placeholder="Enter code (e.g., GD-4K9M)"
            />
            <button type="button" className="btn btn-secondary" onClick={handleJoinGroup}>
              Join Group
            </button>
          </div>
        </div>

        {errorMsg && <p role="alert" className="alert-inline-error">{errorMsg}</p>}
      </section>
    );
  }

  if (phase === 'lobby') {
    const filled = teamAMembers.length + teamBMembers.length;
    return (
      <section className="panel-card stack-md" aria-label="Group Discussion lobby">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <span className="status-tag status-tag-passed">
              {format} Group · Room {roomCode}
            </span>
            <h2 style={{ fontSize: '1.3rem', margin: '6px 0 0' }}>{topic.title}</h2>
            <p className="muted-copy" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
              Share code <strong>{roomCode}</strong> with classmates ({filled}/{totalSlots} seats filled).
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPhase('setup')}>
            Cancel Room
          </button>
        </div>

        <div className="responsive-two-col">
          <div className="skill-card">
            <strong>{topic.teamALabel} ({teamAMembers.length}/{teamSize})</strong>
            <ul style={{ margin: '6px 0 0', paddingLeft: '18px' }}>
              {Array.from({ length: teamSize }).map((_, idx) => (
                <li key={`a-${idx}`} className="muted-copy" style={{ fontSize: '0.86rem' }}>
                  {teamAMembers[idx] ?? 'Waiting for student...'}
                </li>
              ))}
            </ul>
          </div>
          <div className="skill-card">
            <strong>{topic.teamBLabel} ({teamBMembers.length}/{teamSize})</strong>
            <ul style={{ margin: '6px 0 0', paddingLeft: '18px' }}>
              {Array.from({ length: teamSize }).map((_, idx) => (
                <li key={`b-${idx}`} className="muted-copy" style={{ fontSize: '0.86rem' }}>
                  {teamBMembers[idx] ?? 'Waiting for student...'}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="row-wrap" style={{ gap: '8px' }}>
          <button type="button" className="btn btn-primary" onClick={handleFillWithAi}>
            Fill Empty Seats With AI &amp; Start ({format})
          </button>
        </div>
      </section>
    );
  }

  if (phase === 'active') {
    return (
      <section className="panel-card stack-md" aria-label="Active Group Discussion">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <span className="status-tag status-tag-passed">
              {format} · Round {currentRound} of {totalRounds} · Team {myTeam}
            </span>
            <h2 style={{ fontSize: '1.2rem', margin: '6px 0 0' }}>{topic.title}</h2>
          </div>
          <span className="question-timer-pill is-live">
            <TimerIcon size={15} />
            <span>{formatTimerClock(elapsedMs)}</span>
          </span>
        </div>

        <div className="stack-sm">
          {turns.map((t) => (
            <article
              key={t.id}
              style={{
                padding: '12px 14px',
                borderRadius: 'var(--radius-control)',
                background: t.team === 'A' ? 'var(--accent-lime-soft)' : 'var(--accent-orange-soft)',
                border: `1px solid ${t.team === 'A' ? 'var(--accent-lime)' : 'var(--accent-orange)'}`,
              }}
            >
              <div className="row-between" style={{ marginBottom: '4px' }}>
                <strong>{t.speaker} (Team {t.team})</strong>
                <span className="meta-label">Round {t.round}</span>
              </div>
              <p style={{ margin: 0, color: 'var(--text-primary)', fontSize: '0.9rem' }}>{t.text}</p>
            </article>
          ))}
        </div>

        <form onSubmit={handleSubmitTurn} className="stack-sm">
          <div className="field-group">
            <label htmlFor="gd-turn-input">Your Round {currentRound} Contribution</label>
            <textarea
              id="gd-turn-input"
              className="field-control"
              style={{ minBlockSize: '96px' }}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="State your point clearly using discourse markers like However, For example, Building on..."
              required
            />
          </div>
          {errorMsg && <p role="alert" className="alert-inline-error">{errorMsg}</p>}
          <div className="row-between">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPhase('setup')}>
              End Early
            </button>
            <button type="submit" className="btn btn-primary">
              {currentRound < totalRounds ? 'Submit Turn & Continue' : 'Submit Closing Point'}
            </button>
          </div>
        </form>
      </section>
    );
  }

  const wordsSpoken = turns
    .filter((t) => !t.isAi)
    .reduce((sum, t) => sum + t.text.split(/\s+/).filter(Boolean).length, 0);

  return (
    <section className="panel-card stack-md" aria-label="Group Discussion summary">
      <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span className="status-tag status-tag-passed">Group Discussion Complete ({format})</span>
          <h2 style={{ fontSize: '1.3rem', margin: '6px 0 0' }}>{topic.title}</h2>
          <p className="muted-copy" style={{ fontSize: '0.86rem', marginTop: '4px' }}>
            Time Taken: {formatDurationLabel(elapsedMs)} · Your words: {wordsSpoken} · {totalRounds} rounds completed
          </p>
        </div>
        <div className="row-wrap" style={{ gap: '8px' }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setPhase('setup')}>
            Start Another Group
          </button>
          {onBack && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
              Back to Speaking
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
