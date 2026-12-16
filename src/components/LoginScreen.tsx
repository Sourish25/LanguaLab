import { useState } from 'react';
import { normalizeAccessId, resolveAccessCredential } from '../domain/accessIds';
import type { LanguaLabState, UserSession } from '../types/domain';
import { BrandSealIcon } from './Icons';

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
        `Invalid or unrecognized ID "${normalizedId}". Enter a valid assigned Student ID (STU-...) or Teacher ID (TCH-...).`,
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
              Enter your assigned Student ID or Teacher ID to access your workspace.
            </p>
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
                placeholder="Enter your STU-... or TCH-... ID"
                autoComplete="username"
                required
              />
              <span className="field-hint">
                Access is granted only after entering an issued Student ID (STU-...) or Teacher ID (TCH-...).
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
      </main>
    </div>
  );
}
