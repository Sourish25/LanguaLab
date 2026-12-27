import { useEffect, useRef, useState } from 'react';
import {
  authenticateAccessCredential,
  normalizeAccessId,
} from '../domain/accessIds';
import {
  detectAutomationSignals,
  evaluateLoginInteractionSignals,
  isUntrustedBrowserEvent,
} from '../domain/antiAi';
import { playSound } from '../domain/soundFx';
import { isSupabaseConfigured } from '../lib/supabase';
import { signInSupabaseAccessIdWithBootstrap } from '../lib/supabaseData';
import type { LanguaLabState, UserSession } from '../types/domain';
import { BrandSealIcon, EyeIcon, EyeOffIcon, ShieldIcon } from './Icons';
import { LoginLettersBackdrop } from './LoginLettersBackdrop';

export interface LoginScreenProps {
  state: LanguaLabState;
  onSignIn: (session: UserSession) => void;
  onOpenAbout?: () => void;
}

interface LoginErrorState {
  field: 'accessId' | 'password' | 'security';
  message: string;
}

const HOLD_REQUIRED_MS = 1000;

export function LoginScreen({ state, onSignIn, onOpenAbout }: LoginScreenProps) {
  const [accessIdInput, setAccessIdInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [trapField, setTrapField] = useState('');
  const [errorState, setErrorState] = useState<LoginErrorState | null>(null);

  const [automationReport, setAutomationReport] = useState(() => detectAutomationSignals());
  const [gateActive, setGateActive] = useState(() => automationReport.detected);
  const [gateReason, setGateReason] = useState(
    () => automationReport.reasons[0] ?? 'Human presence verification required',
  );
  const [humanVerified, setHumanVerified] = useState(() => !automationReport.detected);
  const gateClearedInSessionRef = useRef<boolean>(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);

  const mountMsRef = useRef<number>(Date.now());
  const idKeystrokesRef = useRef<number>(0);
  const pwKeystrokesRef = useRef<number>(0);
  const idPastedRef = useRef<boolean>(false);
  const pwPastedRef = useRef<boolean>(false);
  const untrustedInputRef = useRef<boolean>(false);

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
        gateClearedInSessionRef.current = true;
        untrustedInputRef.current = false;
        setHumanVerified(true);
        setFailedAttempts(0);
        setErrorState(null);
        playSound('success');
      }
    }, 40);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSigningIn) return;

    if (trapField.trim().length > 0) {
      playSound('error');
      setErrorState({
        field: 'security',
        message: 'Automated form submission rejected. Reload and sign in manually.',
      });
      return;
    }

    const normalizedId = normalizeAccessId(accessIdInput);
    if (!normalizedId) {
      playSound('error');
      setErrorState({
        field: 'accessId',
        message: 'Enter your Access ID before signing in.',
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

    const liveAutomation = detectAutomationSignals();
    const submitIsUntrusted = isUntrustedBrowserEvent(event.nativeEvent);
    const interactionSignals = evaluateLoginInteractionSignals({
      accessIdValue: accessIdInput,
      passwordValue: passwordInput,
      idKeystrokes: idKeystrokesRef.current,
      pwKeystrokes: pwKeystrokesRef.current,
      idPasted: idPastedRef.current,
      pwPasted: pwPastedRef.current,
      submitTrusted: !submitIsUntrusted && !untrustedInputRef.current,
      elapsedSinceMountMs: Date.now() - mountMsRef.current,
    });

    if (gateActive && !humanVerified) {
      playSound('error');
      setErrorState({
        field: 'security',
        message:
          'Automated activity detected. Complete the human hold verification above before signing in.',
      });
      return;
    }

    if (submitIsUntrusted) {
      setGateReason('Untrusted programmatic form submission detected');
      setGateActive(true);
      setHumanVerified(false);
      gateClearedInSessionRef.current = false;
      setHoldProgress(0);
      playSound('error');
      setErrorState({
        field: 'security',
        message:
          'Automated form click rejected. Verify human presence and click Sign In manually.',
      });
      return;
    }

    const suspiciousTrigger =
      liveAutomation.detected || interactionSignals.detected || untrustedInputRef.current;

    if (!gateClearedInSessionRef.current && suspiciousTrigger) {
      const nextReason =
        liveAutomation.reasons[0] ??
        interactionSignals.reasons[0] ??
        'Untrusted scripted input detected';
      setAutomationReport(liveAutomation);
      setGateReason(nextReason);
      setGateActive(true);
      setHumanVerified(false);
      setHoldProgress(0);
      playSound('error');
      setErrorState({
        field: 'security',
        message:
          'Automated or zero-keystroke form fill detected. Complete the human hold verification above before signing in.',
      });
      return;
    }

    if (isSupabaseConfigured) {
      setIsSigningIn(true);
      try {
        const cloudRes = await signInSupabaseAccessIdWithBootstrap(normalizedId, passwordInput);
        if (!cloudRes.ok) {
          const isCredentialFailure = !cloudRes.revoked && !cloudRes.unreachable;
          if (isCredentialFailure) {
            const nextFailures = failedAttempts + 1;
            setFailedAttempts(nextFailures);
            if (nextFailures >= 3) {
              setGateActive(true);
              setGateReason('Repeated invalid sign-in attempts detected');
              setHumanVerified(false);
              setHoldProgress(0);
            }
          }
          playSound('error');
          setErrorState({
            field: cloudRes.unreachable ? 'security' : 'password',
            message: cloudRes.error,
          });
          return;
        }

        setErrorState(null);
        playSound('signin');
        onSignIn(cloudRes.session);
      } catch {
        playSound('error');
        setErrorState({
          field: 'security',
          message: 'Unable to reach the sign-in service right now. Check your connection and try again.',
        });
      } finally {
        setIsSigningIn(false);
      }
      return;
    }

    const authResult = authenticateAccessCredential(state.accessIds, normalizedId, passwordInput);
    if (!authResult.ok) {
      const nextFailures = failedAttempts + 1;
      setFailedAttempts(nextFailures);
      if (nextFailures >= 3) {
        setGateActive(true);
        setGateReason('Repeated invalid sign-in attempts detected');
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
      displayName: authResult.credential.label,
      signedInAt: new Date().toISOString(),
    });
  };

  return (
    <div className="login-shell">
      <LoginLettersBackdrop />
      <header className="login-topbar">
        <div className="brand-lockup">
          <div className="brand-mark">
            <BrandSealIcon size={54} variant="tile" />
          </div>
          <div className="brand-text-group">
            <span className="brand-title">CLSL</span>
            <span className="brand-sub">Communication and Life Skills Lab</span>
          </div>
        </div>
        {onOpenAbout && (
          <button
            type="button"
            className="btn btn-secondary btn-sm login-about-btn"
            onClick={() => {
              playSound('click');
              onOpenAbout();
            }}
          >
            About &amp; Buy IDs
          </button>
        )}
      </header>

      <main id="main-content" className="login-hero-grid" tabIndex={-1}>
        <section className="login-card" aria-labelledby="login-heading">
          <div>
            <h1 id="login-heading">Sign In</h1>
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
                    {`Autonomous navigation is restricted on CLSL (${gateReason}). Press and hold the button until verification completes.`}
                  </p>
                  <button
                    type="button"
                    className="hold-verify-btn"
                    onPointerDown={(e) => {
                      if (isUntrustedBrowserEvent(e.nativeEvent)) return;
                      startHoldCheck();
                    }}
                    onPointerUp={() => stopHoldCheck(true)}
                    onPointerLeave={() => stopHoldCheck(true)}
                    onPointerCancel={() => stopHoldCheck(true)}
                    onKeyDown={(e) => {
                      if (isUntrustedBrowserEvent(e.nativeEvent)) return;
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
              <label htmlFor="login-access-id">Access ID</label>
              <input
                id="login-access-id"
                name="username"
                type="text"
                className="field-control"
                value={accessIdInput}
                onKeyDown={(e) => {
                  if (isUntrustedBrowserEvent(e.nativeEvent)) {
                    untrustedInputRef.current = true;
                    return;
                  }
                  if (e.ctrlKey || e.metaKey || e.altKey) return;
                  if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Delete') {
                    idKeystrokesRef.current += 1;
                  }
                }}
                onPaste={(e) => {
                  if (isUntrustedBrowserEvent(e.nativeEvent)) {
                    untrustedInputRef.current = true;
                    return;
                  }
                  idPastedRef.current = true;
                }}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  if (nextVal.length === 0) {
                    idKeystrokesRef.current = 0;
                    idPastedRef.current = false;
                  }
                  setAccessIdInput(nextVal);
                  if (errorState?.field === 'accessId') setErrorState(null);
                }}
                placeholder="Enter your Access ID"
                autoComplete="username"
                spellCheck={false}
                autoCapitalize="characters"
                autoCorrect="off"
                enterKeyHint="next"
                aria-describedby={
                  errorState?.field === 'accessId' ? 'login-form-error' : undefined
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
                  onKeyDown={(e) => {
                    if (isUntrustedBrowserEvent(e.nativeEvent)) {
                      untrustedInputRef.current = true;
                      return;
                    }
                    if (e.ctrlKey || e.metaKey || e.altKey) return;
                    if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Delete') {
                      pwKeystrokesRef.current += 1;
                    }
                  }}
                  onPaste={(e) => {
                    if (isUntrustedBrowserEvent(e.nativeEvent)) {
                      untrustedInputRef.current = true;
                      return;
                    }
                    pwPastedRef.current = true;
                  }}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    if (nextVal.length === 0) {
                      pwKeystrokesRef.current = 0;
                      pwPastedRef.current = false;
                    }
                    setPasswordInput(nextVal);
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

            {errorState && (
              <div id="login-form-error" role="alert" className="alert-inline-error">
                {errorState.message}
              </div>
            )}

            <button type="submit" className="btn btn-primary" disabled={isSigningIn}>
              {isSigningIn ? 'Signing In...' : 'Sign In'}
            </button>

            <details className="forgot-password-note">
              <summary>Forgot password?</summary>
              <p className="muted-copy" style={{ marginTop: '8px', fontSize: '0.84rem' }}>
                Students can ask their assigned teacher to reset their password inside Teacher
                Studio. Teachers can request a reset from their CLSL Startup Administrator or
                update their password from the top bar once signed in.
              </p>
            </details>
          </form>
        </section>
      </main>
    </div>
  );
}
