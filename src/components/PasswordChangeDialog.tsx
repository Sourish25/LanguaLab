import { useEffect, useId, useRef, useState } from 'react';
import { verifyPassword } from '../domain/accessIds';
import { playSound } from '../domain/soundFx';
import type { AccessCredential } from '../types/domain';

export interface PasswordChangeDialogProps {
  open: boolean;
  credential: AccessCredential | null;
  onUpdatePassword: (newPassword: string) => { ok: boolean; error?: string };
  onClose: () => void;
}

export function PasswordChangeDialog({
  open,
  credential,
  onUpdatePassword,
  onClose,
}: PasswordChangeDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setErrorMsg(null);
      setSuccessMsg(null);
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

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!credential) {
      setErrorMsg('Active credential could not be located.');
      return;
    }

    if (!verifyPassword(currentPassword, credential.passwordHash)) {
      playSound('error');
      setErrorMsg('Current password does not match.');
      return;
    }

    if (newPassword !== confirmPassword) {
      playSound('error');
      setErrorMsg('New password and confirmation do not match.');
      return;
    }

    const res = onUpdatePassword(newPassword);
    if (!res.ok) {
      playSound('error');
      setErrorMsg(res.error ?? 'Could not update password.');
      return;
    }

    playSound('success');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setSuccessMsg(`Password updated for ${credential.id}.`);
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onCancel={(e) => {
        e.preventDefault();
        handleClose();
      }}
    >
      <h2 id={titleId} style={{ fontSize: '1.35rem', marginBottom: '0.65rem', textTransform: 'uppercase' }}>
        Change Password
      </h2>
      <p className="muted-copy" style={{ marginBottom: '14px', fontSize: '0.88rem' }}>
        Account: <strong style={{ fontFamily: 'var(--font-mono)' }}>{credential?.id ?? 'Active Account'}</strong>
      </p>

      <form onSubmit={handleSubmit} className="stack-sm">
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

        <div className="dialog-actions">
          <button type="button" className="btn btn-secondary" onClick={handleClose}>
            Close
          </button>
          <button type="submit" className="btn btn-primary">
            Update Password
          </button>
        </div>
      </form>
    </dialog>
  );
}
