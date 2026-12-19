import { useEffect, useRef, useState } from 'react';
import { playSound } from '../domain/soundFx';
import type { UserSession } from '../types/domain';
import { CloseIcon, SupportIcon } from './Icons';

export interface ContactSupportDialogProps {
  open: boolean;
  session: UserSession | null;
  onClose: () => void;
}

const SUPPORT_EMAIL = 'support@langualab.edu';

export function ContactSupportDialog({
  open,
  session,
  onClose,
}: ContactSupportDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [contactIdOrEmail, setContactIdOrEmail] = useState(session?.accessId ?? '');
  const [category, setCategory] = useState('account');
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  useEffect(() => {
    if (open) {
      setContactIdOrEmail(session?.accessId ?? '');
      setNotice(null);
      setCopiedEmail(false);
    }
  }, [open, session?.accessId]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      }
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [open]);

  if (!open) return null;

  const handleCopyEmail = async () => {
    playSound('click');
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(SUPPORT_EMAIL);
      }
      setCopiedEmail(true);
    } catch {
      setCopiedEmail(false);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanContact = contactIdOrEmail.trim();
    const cleanMsg = message.trim();
    if (!cleanContact) {
      playSound('error');
      setNotice({ ok: false, text: 'Enter your Access ID or email so support can reach you.' });
      return;
    }
    if (cleanMsg.length < 10) {
      playSound('error');
      setNotice({ ok: false, text: 'Describe your issue briefly (at least 10 characters).' });
      return;
    }
    playSound('success');
    setNotice({
      ok: true,
      text: `Support request prepared for ${cleanContact} (${category}). You can also email ${SUPPORT_EMAIL} directly.`,
    });
    setMessage('');
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog support-modal-dialog"
      aria-labelledby="support-dialog-heading"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (open) onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="stack-md">
        <div className="row-between" style={{ alignItems: 'flex-start', gap: '12px' }}>
          <div className="row-wrap" style={{ gap: '10px', alignItems: 'center' }}>
            <div className="skill-icon-box" style={{ color: 'var(--accent-lime)' }}>
              <SupportIcon size={18} />
            </div>
            <div>
              <h2 id="support-dialog-heading" style={{ fontSize: '1.35rem' }}>
                Contact Support
              </h2>
              <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                Get help with sign-in, assignments, audio playback, or classroom IDs.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            aria-label="Close Contact Support"
            onClick={() => {
              playSound('click');
              onClose();
            }}
          >
            <CloseIcon size={15} />
            <span>Close</span>
          </button>
        </div>

        <div className="support-direct-box">
          <div>
            <span className="meta-label">Support Email</span>
            <strong style={{ display: 'block', fontFamily: 'var(--font-mono)', fontSize: '0.92rem' }}>
              {SUPPORT_EMAIL}
            </strong>
            <span className="muted-copy" style={{ fontSize: '0.8rem' }}>
              Mon to Sat, 9:00 AM to 6:00 PM IST
            </span>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyEmail}>
            {copiedEmail ? 'Copied Email' : 'Copy Email'}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="stack-md" noValidate>
          <div className="responsive-two-col">
            <div className="field-group">
              <label htmlFor="support-contact">Access ID or Email</label>
              <input
                id="support-contact"
                type="text"
                className="field-control"
                value={contactIdOrEmail}
                onChange={(e) => {
                  setNotice(null);
                  setContactIdOrEmail(e.target.value);
                }}
                placeholder="e.g., STU-00001-1-1 or you@school.edu"
                required
              />
            </div>

            <div className="field-group">
              <label htmlFor="support-category">Issue Type</label>
              <select
                id="support-category"
                className="field-control"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="account">Account or Password Reset</option>
                <option value="assignment">Assignments or Live Timer</option>
                <option value="media">Listening Video or Microphone</option>
                <option value="reports">Teacher Studio or Excel Export</option>
                <option value="other">Other Question</option>
              </select>
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="support-message">How can we help?</label>
            <textarea
              id="support-message"
              className="field-control"
              style={{ minBlockSize: '96px' }}
              value={message}
              onChange={(e) => {
                setNotice(null);
                setMessage(e.target.value);
              }}
              placeholder="Tell us what happened and which page or skill you were using..."
              required
            />
          </div>

          {notice && (
            <p
              role="status"
              className={notice.ok ? 'alert-inline-pass' : 'alert-inline-error'}
            >
              {notice.text}
            </p>
          )}

          <div className="dialog-actions" style={{ marginTop: 0 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                onClose();
              }}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              Send Support Request
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
