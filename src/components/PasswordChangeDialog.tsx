import { useEffect, useId, useRef, useState } from 'react';
import { verifyPassword } from '../domain/accessIds';
import { playSound } from '../domain/soundFx';
import { isSupabaseConfigured } from '../lib/supabase';
import { uploadProfileAvatar, verifyCurrentPasswordViaSupabase } from '../lib/supabaseData';
import type { AccessCredential, UserSession } from '../types/domain';

export interface PasswordChangeDialogProps {
  open: boolean;
  session: UserSession | null;
  credential: AccessCredential | null;
  instituteName?: string;
  allowPasswordChange?: boolean;
  onUpdatePassword: (
    newPassword: string,
  ) => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
  onUpdateAvatar?: (avatarUrl: string) => void;
  onClose: () => void;
}

function getInitials(displayName: string): string {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'LL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function PasswordChangeDialog({
  open,
  session,
  credential,
  instituteName,
  allowPasswordChange = true,
  onUpdatePassword,
  onUpdateAvatar,
  onClose,
}: PasswordChangeDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarStatus, setAvatarStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const openSeqRef = useRef(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      openSeqRef.current += 1;
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setErrorMsg(null);
      setSuccessMsg(null);
      setAvatarStatus(null);
      setPwBusy(false);
      setAvatarBusy(false);
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      }
    } else if (dialog.open || dialog.hasAttribute('open')) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    // Sync React state when closedby="any" light-dismisses the native dialog directly.
    const handleNativeClose = () => {
      onCloseRef.current();
    };
    dialog.addEventListener('close', handleNativeClose);

    // Fallback light-dismiss for browsers without HTMLDialogElement.prototype.closedBy (e.g., Safari).
    const handleBackdropClick = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const insideContent =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!insideContent) {
        if (typeof dialog.close === 'function' && dialog.open) {
          dialog.close();
        } else {
          dialog.removeAttribute('open');
          onCloseRef.current();
        }
      }
    };
    const needsClosedByFallback =
      typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype);
    if (needsClosedByFallback) {
      dialog.addEventListener('click', handleBackdropClick);
    }

    return () => {
      dialog.removeEventListener('close', handleNativeClose);
      if (needsClosedByFallback) {
        dialog.removeEventListener('click', handleBackdropClick);
      }
    };
  }, []);

  const handleClose = () => {
    playSound('click');
    onClose();
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pwBusy) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!credential) {
      setErrorMsg('Active credential could not be located.');
      return;
    }

    if (newPassword !== confirmPassword) {
      playSound('error');
      setErrorMsg('New password and confirmation do not match.');
      return;
    }

    const activeSeq = openSeqRef.current;
    const targetId = credential.id;
    setPwBusy(true);
    try {
      const currentValid = isSupabaseConfigured
        ? await verifyCurrentPasswordViaSupabase(targetId, currentPassword)
        : verifyPassword(currentPassword, credential.passwordHash);

      if (activeSeq !== openSeqRef.current) return;

      if (!currentValid) {
        playSound('error');
        setErrorMsg('Current password does not match.');
        return;
      }

      const res = await onUpdatePassword(newPassword);
      if (activeSeq !== openSeqRef.current) return;
      if (!res.ok) {
        playSound('error');
        setErrorMsg(res.error ?? 'Could not update password.');
        return;
      }

      playSound('success');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccessMsg(`Password updated for ${targetId}.`);
    } catch {
      if (activeSeq !== openSeqRef.current) return;
      playSound('error');
      setErrorMsg('Could not reach the password service right now. Check your connection and retry.');
    } finally {
      if (activeSeq === openSeqRef.current) {
        setPwBusy(false);
      }
    }
  };

  const handleAvatarSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || avatarBusy) return;
    const activeSeq = openSeqRef.current;
    setAvatarBusy(true);
    setAvatarStatus(null);
    try {
      const { url, error } = await uploadProfileAvatar(file);
      if (error || !url) {
        if (activeSeq !== openSeqRef.current) return;
        playSound('error');
        setAvatarStatus({ ok: false, text: error ?? 'Could not upload avatar.' });
        return;
      }
      onUpdateAvatar?.(url);
      if (activeSeq !== openSeqRef.current) return;
      playSound('success');
      setAvatarStatus({ ok: true, text: 'Profile photo updated.' });
    } catch {
      if (activeSeq !== openSeqRef.current) return;
      playSound('error');
      setAvatarStatus({ ok: false, text: 'Could not upload profile photo. Check your connection and retry.' });
    } finally {
      if (activeSeq === openSeqRef.current) {
        setAvatarBusy(false);
      }
    }
  };

  const roleLabel =
    session?.role === 'teacher'
      ? 'Teacher'
      : session?.role === 'admin'
        ? 'Startup Admin'
        : 'Student';
  const profileHeading =
    session?.role === 'teacher'
      ? 'Teacher Profile'
      : session?.role === 'admin'
        ? 'Admin Profile'
        : 'Student Profile';
  const displayName = session?.displayName ?? credential?.label ?? 'LanguaLab User';
  const accessId = credential?.id ?? session?.accessId ?? 'Active Account';
  const initials = getInitials(displayName);

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog profile-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onCancel={(e) => {
        e.preventDefault();
        handleClose();
      }}
    >
      <div className="profile-hero">
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: 0 }}>
          <button
            type="button"
            className="profile-avatar-btn"
            disabled={avatarBusy}
            title="Upload profile picture (PNG, JPG, WebP, max 2 MB)"
            aria-label="Upload profile picture"
            onClick={() => avatarInputRef.current?.click()}
          >
            {session?.avatarUrl ? (
              <img src={session.avatarUrl} alt="" className="profile-avatar-img" />
            ) : (
              <span className="profile-avatar" aria-hidden="true">
                {initials}
              </span>
            )}
          </button>
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            hidden
            onChange={(e) => void handleAvatarSelected(e)}
          />
          <div style={{ minWidth: 0 }}>
            <h2 id={titleId} className="profile-title">
              {profileHeading}
            </h2>
            <p className="profile-subtitle">
              {displayName} · <span style={{ fontFamily: 'var(--font-mono)' }}>{accessId}</span>
            </p>
            {avatarStatus && (
              <p
                role="status"
                style={{
                  fontSize: '0.74rem',
                  marginTop: '4px',
                  color: avatarStatus.ok ? 'var(--accent-lime-text)' : 'var(--accent-orange-text)',
                }}
              >
                {avatarStatus.text}
              </p>
            )}
          </div>
        </div>
        <span className="status-tag status-tag-passed">{roleLabel}</span>
      </div>

      <div className="profile-body">
        <ul className="profile-meta-grid" aria-label="Profile details">
          <li className="profile-meta-tile">
            <span className="profile-meta-label">Display Name</span>
            <strong className="profile-meta-value">{displayName}</strong>
          </li>
          <li className="profile-meta-tile">
            <span className="profile-meta-label">Access ID</span>
            <strong className="profile-meta-value is-mono">{accessId}</strong>
          </li>
          {credential?.instituteId && (
            <li className="profile-meta-tile">
              <span className="profile-meta-label">Institute</span>
              <strong className="profile-meta-value">
                {instituteName
                  ? `${instituteName} (${credential.instituteId})`
                  : credential.instituteId}
              </strong>
            </li>
          )}
          {session?.role === 'student' && credential?.assignedTeacherId && (
            <li className="profile-meta-tile">
              <span className="profile-meta-label">Assigned Teacher</span>
              <strong className="profile-meta-value is-mono">
                {credential.assignedTeacherId}
              </strong>
            </li>
          )}
          {session?.signedInAt && (
            <li className="profile-meta-tile">
              <span className="profile-meta-label">Signed In</span>
              <strong className="profile-meta-value is-mono">
                {new Date(session.signedInAt).toLocaleString()}
              </strong>
            </li>
          )}
        </ul>

        {allowPasswordChange ? (
          <form onSubmit={handleSubmit} className="profile-security-card">
            <div className="profile-security-head">
              <h3>Change Password</h3>
              <p className="muted-copy" style={{ fontSize: '0.8rem' }}>
                Verify your current password to set a new one.
              </p>
            </div>

            <div className="field-group">
              <label htmlFor="cp-current-pw">Current Password</label>
              <input
                id="cp-current-pw"
                type="password"
                className="field-control"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>

            <div className="responsive-two-col">
              <div className="field-group">
                <label htmlFor="cp-new-pw">New Password</label>
                <input
                  id="cp-new-pw"
                  type="password"
                  className="field-control"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  autoComplete="new-password"
                  required
                />
              </div>

              <div className="field-group">
                <label htmlFor="cp-confirm-pw">Confirm New Password</label>
                <input
                  id="cp-confirm-pw"
                  type="password"
                  className="field-control"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                />
              </div>
            </div>

            {errorMsg && (
              <p role="alert" className="alert-inline-error">
                {errorMsg}
              </p>
            )}
            {successMsg && (
              <p role="status" className="alert-inline-pass">
                {successMsg}
              </p>
            )}

            <div className="profile-footer">
              <button type="button" className="btn btn-secondary" onClick={handleClose}>
                Close
              </button>
              <button type="submit" className="btn btn-primary" disabled={pwBusy}>
                {pwBusy ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        ) : (
          <div className="profile-security-card">
            <p className="muted-copy" style={{ fontSize: '0.86rem' }}>
              Password updates are locked while an assessment is in progress. Submit or exit the active test first to change your password.
            </p>
            <div className="profile-footer">
              <button type="button" className="btn btn-secondary" onClick={handleClose}>
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
