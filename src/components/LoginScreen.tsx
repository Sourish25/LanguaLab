import { useState } from 'react';
import { ACTIVE_SKILLS, SKILL_META } from '../domain/levels';
import type { AppRole, LanguaLabState, UserSession } from '../types/domain';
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
  const [selectedRole, setSelectedRole] = useState<AppRole>('student');
  const [displayName, setDisplayName] = useState('');
  const [handleInput, setHandleInput] = useState('');
  const [classroomCode, setClassroomCode] = useState(state.classroomCode);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const easyCount = state.bank.filter((q) => q.difficulty === 'easy').length;
  const mediumCount = state.bank.filter((q) => q.difficulty === 'medium').length;
  const hardCount = state.bank.filter((q) => q.difficulty === 'hard').length;

  const handleQuickDemo = (role: AppRole) => {
    setErrorMsg(null);
    onSignIn({
      role,
      displayName: role === 'student' ? 'Demo Student' : 'Demo Teacher',
      handle: role === 'student' ? '@student' : '@teacher',
      classroomCode: state.classroomCode,
      signedInAt: new Date().toISOString(),
    });
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedName = displayName.trim();
    const normalizedHandle = normalizeHandle(handleInput);
    const trimmedCode = classroomCode.trim().toUpperCase();

    if (!trimmedName) {
      setErrorMsg('Enter a display name before signing in.');
      return;
    }
    if (!normalizedHandle) {
      setErrorMsg('Enter a handle (letters or numbers, such as @student).');
      return;
    }
    if (!trimmedCode) {
      setErrorMsg('Enter a classroom code to join your workspace.');
      return;
    }

    setErrorMsg(null);
    onSignIn({
      role: selectedRole,
      displayName: trimmedName,
      handle: normalizedHandle,
      classroomCode: trimmedCode,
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

        <span className="classroom-pill">
          <ClassroomIcon size={15} />
          <span>Classroom {state.classroomCode}</span>
        </span>
      </header>

      <main id="main-content" className="login-hero-grid" tabIndex={-1}>
        <section className="login-card" aria-labelledby="login-heading">
          <div>
            <h1 id="login-heading">Sign In to LanguaLab</h1>
            <p className="page-subtitle" style={{ marginTop: '6px' }}>
              Choose your workspace role. Student and Teacher sessions are strictly isolated.
            </p>
          </div>

          <div className="role-selector-grid" role="group" aria-label="Workspace role">
            <button
              type="button"
              className="role-choice-card"
              aria-pressed={selectedRole === 'student'}
              onClick={() => {
                setSelectedRole('student');
                setErrorMsg(null);
              }}
            >
              <span className="role-choice-title">
                <ShieldIcon size={18} />
                <span>Student</span>
              </span>
              <span className="role-choice-desc">
                4 active skills, 3-section assessments, Mistake Vault clearance, copy-paste protection.
              </span>
            </button>

            <button
              type="button"
              className="role-choice-card"
              aria-pressed={selectedRole === 'teacher'}
              onClick={() => {
                setSelectedRole('teacher');
                setErrorMsg(null);
              }}
            >
              <span className="role-choice-title">
                <ClassroomIcon size={18} />
                <span>Teacher</span>
              </span>
              <span className="role-choice-desc">
                Question authoring, editing, CSV/JSON upload, and 3-section classroom distribution.
              </span>
            </button>
          </div>

          <div>
            <p className="field-hint" style={{ marginBottom: '8px' }}>
              Quick demo sign-in:
            </p>
            <div className="demo-chips-row">
              <button
                type="button"
                className="demo-chip-btn"
                onClick={() => handleQuickDemo('student')}
              >
                <span>Demo Student</span>
                <span className="profile-handle">@student</span>
              </button>
              <button
                type="button"
                className="demo-chip-btn"
                onClick={() => handleQuickDemo('teacher')}
              >
                <span>Demo Teacher</span>
                <span className="profile-handle">@teacher</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="responsive-two-col">
              <div className="field-group">
                <label htmlFor="login-display-name">Display Name</label>
                <input
                  id="login-display-name"
                  type="text"
                  className="field-control"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={selectedRole === 'student' ? 'e.g., Maya Patel' : 'e.g., Prof. Alvarez'}
                  autoComplete="name"
                />
              </div>

              <div className="field-group">
                <label htmlFor="login-handle">Handle</label>
                <input
                  id="login-handle"
                  type="text"
                  className="field-control"
                  value={handleInput}
                  onChange={(e) => setHandleInput(e.target.value)}
                  placeholder={selectedRole === 'student' ? '@student' : '@teacher'}
                  autoComplete="username"
                />
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="login-classroom-code">Classroom Code</label>
              <input
                id="login-classroom-code"
                type="text"
                className="field-control"
                value={classroomCode}
                onChange={(e) => setClassroomCode(e.target.value)}
                placeholder="LL-ENG-204"
              />
            </div>

            {errorMsg && (
              <div role="alert" className="alert-inline-error">
                {errorMsg}
              </div>
            )}

            <button type="submit" className="btn btn-primary">
              Sign In as {selectedRole === 'student' ? 'Student' : 'Teacher'}
            </button>
          </form>
        </section>

        <aside className="login-card" aria-labelledby="readiness-heading">
          <div className="bento-card-head">
            <h2 id="readiness-heading" className="bento-card-title">
              Classroom Bank Readiness
            </h2>
            <span className="status-tag status-tag-passed">{state.classroomCode}</span>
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
