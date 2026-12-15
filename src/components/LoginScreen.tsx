import { useState } from 'react';
import {
  DEMO_STUDENT_ID,
  DEMO_TEACHER_ID,
  normalizeAccessId,
  resolveAccessCredential,
} from '../domain/accessIds';
import { ACTIVE_SKILLS, SKILL_META } from '../domain/levels';
import type { LanguaLabState, UserSession } from '../types/domain';
import { BrandSealIcon, ClassroomIcon, ShieldIcon, SkillIcon } from './Icons';

export interface LoginScreenProps {
  state: LanguaLabState;
  onSignIn: (session: UserSession) => void;
}

export function normalizeHandle(raw: string): string {
  const cleaned = raw.replace(/\s+/g, '').replace(/^@+/, '').replace(/@+/g, '');
  return cleaned ? `@${cleaned}` : '';
}

export function LoginScreen({ state, onSignIn }: LoginScreenProps) {
  const [accessIdInput, setAccessIdInput] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [handleInput, setHandleInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const easyCount = state.bank.filter((q) => q.difficulty === 'easy').length;
  const mediumCount = state.bank.filter((q) => q.difficulty === 'medium').length;
  const hardCount = state.bank.filter((q) => q.difficulty === 'hard').length;

  const studentIdCount = state.accessIds.filter((c) => c.role === 'student').length;
  const teacherIdCount = state.accessIds.filter((c) => c.role === 'teacher').length;

  const handleQuickDemo = (demoId: string) => {
    const credential = resolveAccessCredential(state.accessIds, demoId);
    if (!credential) {
      setErrorMsg(`Demo ID "${demoId}" is unavailable right now.`);
      return;
    }
    setErrorMsg(null);
    onSignIn({
      role: credential.role,
      accessId: credential.id,
      displayName: credential.label,
      handle: credential.defaultHandle,
      signedInAt: new Date().toISOString(),
    });
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const normalizedId = normalizeAccessId(accessIdInput);
    const trimmedName = displayName.trim();
    const rawHandle = handleInput.trim();
    const normalizedHandle = normalizeHandle(handleInput);

    if (!normalizedId) {
      setErrorMsg('Enter your Student or Teacher ID before signing in.');
      return;
    }

    const credential = resolveAccessCredential(state.accessIds, normalizedId);
    if (!credential) {
      setErrorMsg(
        `Invalid or unrecognized ID "${normalizedId}". Enter an assigned Student ID (e.g., ${DEMO_STUDENT_ID}) or Teacher ID (e.g., ${DEMO_TEACHER_ID}).`,
      );
      return;
    }

    if (rawHandle && !normalizedHandle) {
      setErrorMsg('Enter a valid handle (letters or numbers, such as @student).');
      return;
    }

    setErrorMsg(null);
    onSignIn({
      role: credential.role,
      accessId: credential.id,
      displayName: trimmedName || credential.label,
      handle: normalizedHandle || credential.defaultHandle,
      signedInAt: new Date().toISOString(),
    });
  };

  return (
    <div className="login-shell">
      <header className="login-topbar">
        <div className="brand-lockup">
          <div className="brand-mark">
            <BrandSealIcon size={22} />
          </div>
          <div>
            <span className="brand-title">LanguaLab</span>
            <span className="brand-sub">English Proficiency &amp; Mistake Clearance Studio</span>
          </div>
        </div>
      </header>

      <main id="main-content" className="login-hero-grid" tabIndex={-1}>
        <section className="login-card" aria-labelledby="login-heading">
          <div>
            <h1 id="login-heading">Sign In to LanguaLab</h1>
            <p className="page-subtitle" style={{ marginTop: '6px' }}>
              Enter your assigned Student ID or Teacher ID. Your workspace opens automatically from your ID.
            </p>
          </div>

          <div
            style={{
              padding: '14px 16px',
              borderRadius: 'var(--radius-tile)',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-card-hover)',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span className="field-hint" style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                Demo Working IDs (Click to sign in or type below):
              </span>
              <span className="field-hint">
                {studentIdCount} Student IDs · {teacherIdCount} Teacher IDs active
              </span>
            </div>

            <div className="demo-chips-row">
              <button
                type="button"
                className="demo-chip-btn"
                onClick={() => handleQuickDemo(DEMO_STUDENT_ID)}
              >
                <ShieldIcon size={15} />
                <span>Demo Student</span>
                <span className="profile-handle">{DEMO_STUDENT_ID}</span>
              </button>
              <button
                type="button"
                className="demo-chip-btn"
                onClick={() => handleQuickDemo(DEMO_TEACHER_ID)}
              >
                <ClassroomIcon size={15} />
                <span>Demo Teacher</span>
                <span className="profile-handle">{DEMO_TEACHER_ID}</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="field-group">
              <label htmlFor="login-access-id">Student or Teacher ID</label>
              <input
                id="login-access-id"
                type="text"
                className="field-control"
                value={accessIdInput}
                onChange={(e) => setAccessIdInput(e.target.value)}
                placeholder={`e.g., ${DEMO_STUDENT_ID} or ${DEMO_TEACHER_ID}`}
                autoComplete="username"
              />
              <span className="field-hint">
                Use a Student ID (STU-...) or Teacher ID (TCH-...). Teachers can issue and manage IDs inside Teacher Studio.
              </span>
            </div>

            <div className="responsive-two-col">
              <div className="field-group">
                <label htmlFor="login-display-name">Display Name (Optional)</label>
                <input
                  id="login-display-name"
                  type="text"
                  className="field-control"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g., Maya Patel"
                  autoComplete="name"
                />
              </div>

              <div className="field-group">
                <label htmlFor="login-handle">Handle (Optional)</label>
                <input
                  id="login-handle"
                  type="text"
                  className="field-control"
                  value={handleInput}
                  onChange={(e) => setHandleInput(e.target.value)}
                  placeholder="e.g., @maya"
                  autoComplete="off"
                />
              </div>
            </div>

            {errorMsg && (
              <div role="alert" className="alert-inline-error">
                {errorMsg}
              </div>
            )}

            <button type="submit" className="btn btn-primary">
              Sign In
            </button>
          </form>
        </section>

        <aside className="login-card" aria-labelledby="readiness-heading">
          <div className="bento-card-head">
            <h2 id="readiness-heading" className="bento-card-title">
              Classroom Bank Readiness
            </h2>
          </div>

          <p className="muted-copy">
            {state.classroomName} live workspace inventory synchronized across student and teacher sessions.
          </p>

          <div className="kpi-pair">
            <div className="kpi-item">
              <span className="kpi-triangle-up" aria-hidden="true">▲</span>
              <span className="kpi-value">{state.bank.length}</span>
              <span className="kpi-label">Bank Questions</span>
            </div>
            <div className="kpi-item">
              <span className="kpi-triangle-up" aria-hidden="true">▲</span>
              <span className="kpi-value">{state.assignments.length}</span>
              <span className="kpi-label">Published Tests</span>
            </div>
          </div>

          <ul className="section-breakdown-list" aria-label="Difficulty distribution in bank">
            <li className="section-pill-row">
              <span>Section 1 Pool (Easy)</span>
              <strong>{easyCount} Qs</strong>
            </li>
            <li className="section-pill-row">
              <span>Section 2 Pool (Medium)</span>
              <strong>{mediumCount} Qs</strong>
            </li>
            <li className="section-pill-row">
              <span>Section 3 Pool (Hard)</span>
              <strong>{hardCount} Qs</strong>
            </li>
          </ul>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span className="field-hint">Active skill coverage (Speaking and Writing excluded for now):</span>
            <div className="responsive-two-col">
              {ACTIVE_SKILLS.map((skill) => {
                const count = state.bank.filter((q) => q.skill === skill).length;
                return (
                  <div key={skill} className="section-pill-row">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <SkillIcon skill={skill} size={15} />
                      <span>{SKILL_META[skill].label}</span>
                    </span>
                    <strong>{count}</strong>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
