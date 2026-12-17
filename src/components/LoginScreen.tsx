import { useEffect, useRef, useState } from 'react';
import {
  authenticateAccessCredential,
  normalizeAccessId,
  normalizeInstituteCode,
  type ProvisionedAccountReceipt,
  type ProvisionInstituteInput,
} from '../domain/accessIds';
import { detectAutomationSignals } from '../domain/antiAi';
import { playSound } from '../domain/soundFx';
import type { LanguaLabState, UserSession } from '../types/domain';
import { BrandSealIcon, EyeIcon, EyeOffIcon, ShieldIcon } from './Icons';

export interface LoginScreenProps {
  state: LanguaLabState;
  onSignIn: (session: UserSession) => void;
  onProvisionInstitute: (
    input: ProvisionInstituteInput,
  ) => { receipts: ProvisionedAccountReceipt[] } | { error: string };
}

interface LoginErrorState {
  field: 'accessId' | 'password' | 'security';
  message: string;
}

const HOLD_REQUIRED_MS = 1200;

export function LoginScreen({ state, onSignIn, onProvisionInstitute }: LoginScreenProps) {
  const [authTab, setAuthTab] = useState<'signin' | 'provision'>('signin');
  const [accessIdInput, setAccessIdInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [trapField, setTrapField] = useState('');
  const [errorState, setErrorState] = useState<LoginErrorState | null>(null);

  const [instName, setInstName] = useState('');
  const [instCode, setInstCode] = useState('00002');
  const [teacherCountInput, setTeacherCountInput] = useState('1');
  const [studentsPerTeacherInput, setStudentsPerTeacherInput] = useState('3');
  const [provTeacherPassword, setProvTeacherPassword] = useState('');
  const [provStudentPassword, setProvStudentPassword] = useState('');
  const [provError, setProvError] = useState<string | null>(null);
  const [provReceipts, setProvReceipts] = useState<ProvisionedAccountReceipt[] | null>(null);
  const [copiedReceipt, setCopiedReceipt] = useState(false);

  const [automationReport] = useState(() => detectAutomationSignals());
  const [gateActive, setGateActive] = useState(() => automationReport.detected);
  const [humanVerified, setHumanVerified] = useState(() => !automationReport.detected);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [holdProgress, setHoldProgress] = useState(0);
  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);

  const stopHoldCheck = (resetProgress = true) => {
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (resetProgress) {
      setHoldProgress(0);
    }
  };

  useEffect(() => {
    return () => stopHoldCheck(false);
  }, []);

  const startHoldCheck = () => {
    if (humanVerified) return;
    stopHoldCheck(false);
    holdStartRef.current = Date.now();
    holdTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - holdStartRef.current;
      const pct = Math.min(100, Math.round((elapsed / HOLD_REQUIRED_MS) * 100));
      setHoldProgress(pct);
      if (elapsed >= HOLD_REQUIRED_MS) {
        stopHoldCheck(false);
        setHumanVerified(true);
        setFailedAttempts(0);
        setErrorState(null);
        playSound('success');
      }
    }, 40);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();

    if (trapField.trim().length > 0) {
      playSound('error');
      setErrorState({
        field: 'security',
        message: 'Automated form submission rejected. Reload and sign in manually.',
      });
      return;
    }

    if (gateActive && !humanVerified) {
      playSound('error');
      setErrorState({
        field: 'security',
        message:
          'Automated browser environment detected. Complete the human hold verification above before signing in.',
      });
      return;
    }

    const normalizedId = normalizeAccessId(accessIdInput);
    const trimmedName = displayName.trim();

    if (!normalizedId) {
      playSound('error');
      setErrorState({
        field: 'accessId',
        message: 'Enter your Student or Teacher ID before signing in.',
      });
      return;
    }

    if (!passwordInput) {
      playSound('error');
      setErrorState({
        field: 'password',
        message: 'Enter your password before signing in.',
      });
      return;
    }

    const authResult = authenticateAccessCredential(state.accessIds, normalizedId, passwordInput);
    if (!authResult.ok) {
      const nextFailures = failedAttempts + 1;
      setFailedAttempts(nextFailures);
      if (nextFailures >= 3) {
        setGateActive(true);
        setHumanVerified(false);
        setHoldProgress(0);
      }
      playSound('error');
      setErrorState({
        field: 'password',
        message: authResult.error,
      });
      return;
    }

    setErrorState(null);
    playSound('signin');
    onSignIn({
      role: authResult.credential.role,
      accessId: authResult.credential.id,
      instituteId: authResult.credential.instituteId,
      teacherCode: authResult.credential.teacherCode,
      displayName: trimmedName || authResult.credential.label,
      signedInAt: new Date().toISOString(),
    });
  };

  const handleProvisionSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setProvError(null);
    setProvReceipts(null);
    setCopiedReceipt(false);

    const parsedTeacherCount = Number(teacherCountInput);
    const parsedStudentCount = Number(studentsPerTeacherInput);
    if (!Number.isInteger(parsedTeacherCount) || parsedTeacherCount < 1 || parsedTeacherCount > 20) {
      playSound('error');
      setProvError('Enter a whole number between 1 and 20 for Teacher IDs to provision.');
      return;
    }
    if (!Number.isInteger(parsedStudentCount) || parsedStudentCount < 1 || parsedStudentCount > 50) {
      playSound('error');
      setProvError('Enter a whole number between 1 and 50 for Student IDs per teacher.');
      return;
    }

    const result = onProvisionInstitute({
      instituteId: normalizeInstituteCode(instCode),
      instituteName: instName,
      teacherCount: parsedTeacherCount,
      studentsPerTeacher: parsedStudentCount,
      teacherPassword: provTeacherPassword || undefined,
      studentPassword: provStudentPassword || undefined,
    });

    if ('error' in result) {
      playSound('error');
      setProvError(result.error);
      return;
    }

    playSound('success');
    setProvReceipts(result.receipts);
  };

  const handleCopyReceipts = async () => {
    if (!provReceipts) return;
    const text = provReceipts
      .map(
        (r) =>
          `${r.role.toUpperCase()} | ${r.id} | Password: ${r.password}${
            r.assignedTeacherId ? ` | Teacher: ${r.assignedTeacherId}` : ''
          }`,
      )
      .join('\n');
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedReceipt(true);
      window.setTimeout(() => setCopiedReceipt(false), 1800);
    } catch {
      setCopiedReceipt(false);
    }
  };

  const handleAuthTabKeyDown = (
    event: React.KeyboardEvent,
    current: 'signin' | 'provision',
  ) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const next = current === 'signin' ? 'provision' : 'signin';
      setAuthTab(next);
      playSound('click');
      document.getElementById(`auth-tab-${next}`)?.focus();
    }
  };

  return (
    <div className="login-shell">
      <header className="login-topbar">
        <div className="brand-lockup">
          <div className="brand-mark">
            <BrandSealIcon size={48} variant="tile" />
          </div>
          <div className="brand-text-group">
            <span className="brand-title">LanguaLab</span>
            <span className="brand-sub">Beyond Words, Towards Excellence.</span>
          </div>
        </div>
      </header>

      <main id="main-content" className="login-hero-grid" tabIndex={-1}>
        <section className="login-card" aria-labelledby="login-heading">
          <div className="tablist-bar" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              id="auth-tab-signin"
              aria-controls="auth-panel-signin"
              className="tab-btn"
              aria-selected={authTab === 'signin'}
              tabIndex={authTab === 'signin' ? 0 : -1}
              onKeyDown={(e) => handleAuthTabKeyDown(e, 'signin')}
              onClick={() => {
                playSound('click');
                setAuthTab('signin');
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              id="auth-tab-provision"
              aria-controls="auth-panel-provision"
              className="tab-btn"
              aria-selected={authTab === 'provision'}
              tabIndex={authTab === 'provision' ? 0 : -1}
              onKeyDown={(e) => handleAuthTabKeyDown(e, 'provision')}
              onClick={() => {
                playSound('click');
                setAuthTab('provision');
              }}
            >
              Provision Institute IDs
            </button>
          </div>

          {authTab === 'signin' ? (
            <div id="auth-panel-signin" role="tabpanel" aria-labelledby="auth-tab-signin" className="stack-md">
              <div>
                <h1 id="login-heading">Sign In to LanguaLab</h1>
                <p className="page-subtitle" style={{ marginTop: '6px' }}>
                  Enter your institution-assigned Teacher ID (TCH-INSTITUTE-TEACHER) or Student ID
                  (STU-INSTITUTE-TEACHER-STUDENT) and password.
                </p>
              </div>

              {gateActive && (
                <div className="human-gate-card" role="region" aria-label="Human presence verification">
                  <div className="row-between">
                    <strong
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        color: humanVerified
                          ? 'var(--accent-lime-text)'
                          : 'var(--accent-orange-text)',
                      }}
                    >
                      <ShieldIcon size={16} />
                      <span>
                        {humanVerified
                          ? 'Human Presence Confirmed'
                          : automationReport.detected
                            ? 'Automated Browser Detected'
                            : 'Human Verification Required'}
                      </span>
                    </strong>
                    <span
                      className={`status-tag ${
                        humanVerified ? 'status-tag-passed' : 'status-tag-blocked'
                      }`}
                    >
                      {humanVerified ? 'Verified' : 'Gate Active'}
                    </span>
                  </div>
                  {!humanVerified && (
                    <>
                      <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                        {automationReport.detected
                          ? `Autonomous navigation is restricted on LanguaLab (${automationReport.reasons[0]}). Press and hold the button until verification completes.`
                          : 'Repeated invalid sign-in attempts detected. Press and hold the button until verification completes.'}
                      </p>
                      <button
                        type="button"
                        className="hold-verify-btn"
                        onPointerDown={startHoldCheck}
                        onPointerUp={() => stopHoldCheck(true)}
                        onPointerLeave={() => stopHoldCheck(true)}
                        onPointerCancel={() => stopHoldCheck(true)}
                        onKeyDown={(e) => {
                          if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                            e.preventDefault();
                            startHoldCheck();
                          }
                        }}
                        onKeyUp={(e) => {
                          if (e.key === ' ' || e.key === 'Enter') {
                            stopHoldCheck(true);
                          }
                        }}
                      >
                        {holdProgress > 0 && (
                          <span
                            className="hold-verify-fill"
                            style={{ width: `${holdProgress}%` }}
                            aria-hidden="true"
                          />
                        )}
                        <span className="hold-verify-label">
                          {holdProgress > 0
                            ? `Verifying (${holdProgress}%)...`
                            : 'Hold to Verify Human Access'}
                        </span>
                      </button>
                    </>
                  )}
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="stack-md">
                <div className="sr-honeypot" aria-hidden="true">
                  <label htmlFor="login-org-website">Organization website</label>
                  <input
                    id="login-org-website"
                    name="organization_website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={trapField}
                    onChange={(e) => setTrapField(e.target.value)}
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="login-access-id">Student or Teacher ID</label>
                  <span id="login-access-id-hint" className="field-hint">
                    Format: TCH-00001-1 (Teacher) or STU-00001-1-1 (Student assigned to Teacher 1).
                  </span>
                  <input
                    id="login-access-id"
                    name="username"
                    type="text"
                    className="field-control"
                    value={accessIdInput}
                    onChange={(e) => {
                      setAccessIdInput(e.target.value);
                      if (errorState?.field === 'accessId') setErrorState(null);
                    }}
                    placeholder="e.g., STU-00001-1-1 or TCH-00001-1"
                    autoComplete="username"
                    spellCheck={false}
                    autoCapitalize="characters"
                    autoCorrect="off"
                    enterKeyHint="next"
                    aria-describedby={
                      errorState?.field === 'accessId'
                        ? 'login-access-id-hint login-form-error'
                        : 'login-access-id-hint'
                    }
                    aria-invalid={errorState?.field === 'accessId' ? true : undefined}
                    required
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="login-password">Password</label>
                  <div className="password-input-wrap">
                    <input
                      id="login-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      className="field-control"
                      value={passwordInput}
                      onChange={(e) => {
                        setPasswordInput(e.target.value);
                        if (errorState?.field === 'password') setErrorState(null);
                      }}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      enterKeyHint="done"
                      aria-describedby={
                        errorState?.field === 'password' ? 'login-form-error' : undefined
                      }
                      aria-invalid={errorState?.field === 'password' ? true : undefined}
                      required
                    />
                    <button
                      type="button"
                      className="password-toggle-btn"
                      aria-pressed={showPassword}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => {
                        playSound('click');
                        setShowPassword((prev) => !prev);
                      }}
                    >
                      {showPassword ? <EyeOffIcon size={17} /> : <EyeIcon size={17} />}
                      <span>{showPassword ? 'Hide' : 'Show'}</span>
                    </button>
                  </div>
                </div>

                <div className="field-group">
                  <label htmlFor="login-display-name">Display Name (Optional)</label>
                  <input
                    id="login-display-name"
                    name="fullname"
                    type="text"
                    className="field-control"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g., Maya Patel"
                    autoComplete="name"
                    enterKeyHint="done"
                  />
                </div>

                {errorState && (
                  <div id="login-form-error" role="alert" className="alert-inline-error">
                    {errorState.message}
                  </div>
                )}

                <button type="submit" className="btn btn-primary">
                  Sign In
                </button>

                <details className="forgot-password-note">
                  <summary>Forgot password?</summary>
                  <p className="muted-copy" style={{ marginTop: '8px', fontSize: '0.84rem' }}>
                    Students can ask their assigned teacher to reset their password inside Teacher
                    Studio. Teachers can re-provision credentials or change their password after
                    signing in.
                  </p>
                </details>
              </form>
            </div>
          ) : (
            <div
              id="auth-panel-provision"
              role="tabpanel"
              aria-labelledby="auth-tab-provision"
              className="stack-md"
            >
              <div>
                <h1 id="login-heading">Provision Institute IDs</h1>
                <p className="page-subtitle" style={{ marginTop: '6px' }}>
                  Register an institution code, create Teacher IDs (TCH-INST-TCH), and allocate
                  assigned Student IDs (STU-INST-TCH-STU) with passwords.
                </p>
              </div>

              <form onSubmit={handleProvisionSubmit} noValidate className="stack-md">
                <div className="responsive-two-col">
                  <div className="field-group">
                    <label htmlFor="prov-inst-name">Institution Name</label>
                    <input
                      id="prov-inst-name"
                      type="text"
                      className="field-control"
                      value={instName}
                      onChange={(e) => setInstName(e.target.value)}
                      placeholder="e.g., Oakridge Academy"
                      required
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="prov-inst-code">Institute Code</label>
                    <input
                      id="prov-inst-code"
                      type="text"
                      className="field-control"
                      value={instCode}
                      onChange={(e) => setInstCode(e.target.value)}
                      placeholder="e.g., 00002"
                      spellCheck={false}
                      required
                    />
                  </div>
                </div>

                <div className="responsive-two-col">
                  <div className="field-group">
                    <label htmlFor="prov-teacher-count">Teacher IDs to Provision</label>
                    <input
                      id="prov-teacher-count"
                      type="number"
                      min={1}
                      max={20}
                      className="field-control"
                      value={teacherCountInput}
                      onChange={(e) => setTeacherCountInput(e.target.value)}
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="prov-student-count">Student IDs per Teacher</label>
                    <input
                      id="prov-student-count"
                      type="number"
                      min={1}
                      max={50}
                      className="field-control"
                      value={studentsPerTeacherInput}
                      onChange={(e) => setStudentsPerTeacherInput(e.target.value)}
                    />
                  </div>
                </div>

                <div className="responsive-two-col">
                  <div className="field-group">
                    <label htmlFor="prov-teacher-password">Teacher Password (Optional)</label>
                    <input
                      id="prov-teacher-password"
                      type="password"
                      className="field-control"
                      value={provTeacherPassword}
                      onChange={(e) => setProvTeacherPassword(e.target.value)}
                      placeholder="Auto-generates if blank (min 6)"
                      autoComplete="new-password"
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="prov-student-password">Student Password (Optional)</label>
                    <input
                      id="prov-student-password"
                      type="password"
                      className="field-control"
                      value={provStudentPassword}
                      onChange={(e) => setProvStudentPassword(e.target.value)}
                      placeholder="Auto-generates if blank (min 6)"
                      autoComplete="new-password"
                    />
                  </div>
                </div>

                {provError && (
                  <div role="alert" className="alert-inline-error">
                    {provError}
                  </div>
                )}

                <button type="submit" className="btn btn-primary">
                  Provision Teacher &amp; Student IDs
                </button>
              </form>

              {provReceipts && (
                <div className="provisioning-receipt" role="status">
                  <div className="row-between">
                    <strong>Provisioned {provReceipts.length} Account(s)</strong>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleCopyReceipts}
                    >
                      {copiedReceipt ? 'Copied' : 'Copy Credentials'}
                    </button>
                  </div>
                  <ul className="section-breakdown-list">
                    {provReceipts.map((item) => (
                      <li key={item.id} className="section-pill-row">
                        <span style={{ fontFamily: 'var(--font-mono)' }}>
                          <strong>{item.id}</strong> ({item.role})
                        </span>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>
                          PW: {item.password}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {provReceipts[0] && (
                    <div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setAccessIdInput(provReceipts[0].id);
                          setPasswordInput(provReceipts[0].password);
                          setAuthTab('signin');
                        }}
                      >
                        Use {provReceipts[0].id} to Sign In
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
