import { useEffect, useId, useRef, useState } from 'react';
import { playSound } from '../domain/soundFx';
import { BellIcon } from './Icons';

export interface QuickAnnouncementDialogProps {
  open: boolean;
  studentCount: number;
  onSend: (message: string) => number;
  onClose: () => void;
}

export function QuickAnnouncementDialog({
  open,
  studentCount,
  onSend,
  onClose,
}: QuickAnnouncementDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [message, setMessage] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      setFeedback(null);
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
    const handleNativeClose = () => onCloseRef.current();
    dialog.addEventListener('close', handleNativeClose);
    return () => dialog.removeEventListener('close', handleNativeClose);
  }, []);

  const handleClose = () => {
    playSound('click');
    onClose();
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const clean = message.trim();
    if (!clean) {
      playSound('error');
      setFeedback({ ok: false, text: 'Enter an announcement message before sending.' });
      return;
    }
    const sentCount = onSend(clean);
    if (sentCount === 0) {
      playSound('error');
      setFeedback({ ok: false, text: 'No assigned students available to receive this announcement.' });
      return;
    }
    playSound('success');
    setMessage('');
    setFeedback({
      ok: true,
      text: `Announcement sent to ${sentCount} assigned student${sentCount === 1 ? '' : 's'}.`,
    });
  };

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
          <span className="profile-avatar" aria-hidden="true">
            <BellIcon size={20} />
          </span>
          <div style={{ minWidth: 0 }}>
            <h2 id={titleId} className="profile-title">
              Broadcast Announcement
            </h2>
            <p className="profile-subtitle">
              Notify {studentCount} assigned student{studentCount === 1 ? '' : 's'} instantly.
            </p>
          </div>
        </div>
      </div>

      <div className="profile-body">
        <form onSubmit={handleSubmit} className="profile-security-card">
          <div className="field-group">
            <label htmlFor="quick-announce-text">Announcement Message</label>
            <textarea
              id="quick-announce-text"
              className="field-control"
              style={{ minBlockSize: '110px' }}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                if (feedback) setFeedback(null);
              }}
              placeholder="e.g., Reminder: Complete the Reading assignment before Friday 6 PM."
            />
          </div>

          {feedback && (
            <p role="status" className={feedback.ok ? 'alert-inline-pass' : 'alert-inline-error'}>
              {feedback.text}
            </p>
          )}

          <div className="profile-footer">
            <button type="button" className="btn btn-secondary" onClick={handleClose}>
              Close
            </button>
            <button type="submit" className="btn btn-primary" disabled={studentCount === 0}>
              Send Announcement
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
