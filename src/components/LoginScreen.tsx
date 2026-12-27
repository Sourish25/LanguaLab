import { useState } from 'react';
import {
  authenticateAccessCredential,
  normalizeAccessId,
} from '../domain/accessIds';
import { playSound } from '../domain/soundFx';
import { isSupabaseConfigured } from '../lib/supabase';
import { signInSupabaseAccessIdWithBootstrap } from '../lib/supabaseData';
import type { LanguaLabState, UserSession } from '../types/domain';
import { BrandSealIcon, EyeIcon, EyeOffIcon } from './Icons';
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

export function LoginScreen({ state, onSignIn, onOpenAbout }: LoginScreenProps) {
  const [accessIdInput, setAccessIdInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorState, setErrorState] = useState<LoginErrorState | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSigningIn) return;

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

    if (isSupabaseConfigured) {
      setIsSigningIn(true);
      try {
        const cloudRes = await signInSupabaseAccessIdWithBootstrap(normalizedId, passwordInput);
        if (!cloudRes.ok) {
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

          <form onSubmit={handleSubmit} noValidate className="stack-md">
            <div className="field-group">
              <label htmlFor="login-access-id">Access ID</label>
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
