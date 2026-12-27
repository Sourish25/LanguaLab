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
const FEEDBACK_STORAGE_KEY = 'clsl:user-feedback:v1';

type ContactMode = 'support' | 'feedback';

interface SavedFeedbackEntry {
  id: string;
  contact: string;
  category: string;
  rating: number;
  message: string;
  submittedAt: string;
}

function saveFeedbackEntry(entry: SavedFeedbackEntry): void {
  try {
    const raw = window.localStorage.getItem(FEEDBACK_STORAGE_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    const existing = Array.isArray(list) ? (list as SavedFeedbackEntry[]) : [];
    window.localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify([entry, ...existing].slice(0, 100)));
  } catch {
    // Ignore storage quota errors.
  }
}

export function ContactSupportDialog({
  open,
  session,
  onClose,
}: ContactSupportDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<ContactMode>('support');
  const [contactIdOrEmail, setContactIdOrEmail] = useState(session?.accessId ?? '');
  const [category, setCategory] = useState('account');
  const [feedbackCategory, setFeedbackCategory] = useState('general');
  const [rating, setRating] = useState<number>(5);
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  useEffect(() => {
    if (open) {
      setMode('support');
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

    if (mode === 'feedback') {
      if (cleanMsg.length < 5) {
        playSound('error');
        setNotice({ ok: false, text: 'Please write a short feedback note (at least 5 characters).' });
        return;
      }
      saveFeedbackEntry({
        id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        contact: cleanContact || 'Anonymous',
        category: feedbackCategory,
        rating,
        message: cleanMsg,
        submittedAt: new Date().toISOString(),
      });
      playSound('success');
      setNotice({
        ok: true,
        text: `Thank you for your feedback (${rating}/5, ${feedbackCategory}). Your message has been recorded.`,
      });
      setMessage('');
      return;
    }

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
            <div className="skill-icon-box">
              <SupportIcon size={18} />
            </div>
            <div>
              <h2 id="support-dialog-heading" style={{ fontSize: '1.35rem' }}>
                Contact Us
              </h2>
              <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                Reach out for support or share feedback to help improve CLSL.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            aria-label="Close Contact Us"
            onClick={() => {
              playSound('click');
              onClose();
            }}
          >
            <CloseIcon size={15} />
            <span>Close</span>
          </button>
        </div>

        <div className="row-wrap" role="tablist" aria-label="Contact Us options" style={{ gap: '8px' }}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'support'}
            className={`btn btn-sm ${mode === 'support' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              playSound('select');
              setMode('support');
              setNotice(null);
            }}
          >
            Support
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'feedback'}
            className={`btn btn-sm ${mode === 'feedback' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              playSound('select');
              setMode('feedback');
              setNotice(null);
            }}
          >
            Feedback
          </button>
        </div>

        {mode === 'support' && (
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
        )}

        <form onSubmit={handleSubmit} className="stack-md" noValidate>
          <div className="responsive-two-col">
            <div className="field-group">
              <label htmlFor="support-contact">
                {mode === 'feedback' ? 'Access ID or Email (Optional)' : 'Access ID or Email'}
              </label>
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
                required={mode === 'support'}
              />
            </div>

            {mode === 'support' ? (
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
            ) : (
              <div className="field-group">
                <label htmlFor="feedback-category">Feedback Topic</label>
                <select
                  id="feedback-category"
                  className="field-control"
                  value={feedbackCategory}
                  onChange={(e) => setFeedbackCategory(e.target.value)}
                >
                  <option value="general">General Experience</option>
                  <option value="feature">Feature Suggestion</option>
                  <option value="content">Questions &amp; Content</option>
                  <option value="design">UI &amp; Design</option>
                  <option value="bug">Bug Report</option>
                </select>
              </div>
            )}
          </div>

          {mode === 'feedback' && (
            <div className="field-group">
              <label htmlFor="feedback-rating">Experience Rating</label>
              <div id="feedback-rating" className="row-wrap" role="radiogroup" aria-label="Experience rating" style={{ gap: '6px' }}>
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={rating === value}
                    className={`btn btn-sm ${rating === value ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => {
                      playSound('select');
                      setRating(value);
                    }}
                  >
                    {value}/5
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="field-group">
            <label htmlFor="support-message">
              {mode === 'feedback' ? 'Share your feedback' : 'How can we help?'}
            </label>
            <textarea
              id="support-message"
              className="field-control"
              style={{ minBlockSize: '96px' }}
              value={message}
              onChange={(e) => {
                setNotice(null);
                setMessage(e.target.value);
              }}
              placeholder={
                mode === 'feedback'
                  ? 'Tell us what you like or what we should improve...'
                  : 'Tell us what happened and which page or skill you were using...'
              }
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
              {mode === 'feedback' ? 'Send Feedback' : 'Send Support Request'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
