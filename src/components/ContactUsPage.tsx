import { useState } from 'react';
import { playSound } from '../domain/soundFx';
import type { ThemeMode } from '../domain/theme';
import type { UserSession } from '../types/domain';
import { BrandSealIcon, CopyIcon, MoonIcon, SunIcon, SupportIcon } from './Icons';

export interface ContactUsPageProps {
  session: UserSession | null;
  theme?: ThemeMode;
  onToggleTheme?: (origin?: { x: number; y: number }) => void;
  onNavigateToLogin: () => void;
  onReturnToWorkspace: () => void;
  onOpenAbout: () => void;
}

const SUPPORT_EMAIL = 'support@langualab.edu';
const SALES_EMAIL = 'sales@langualab.edu';
const FEEDBACK_STORAGE_KEY = 'clsl:user-feedback:v1';
const SUPPORT_STORAGE_KEY = 'clsl:support-requests:v1';

type ContactMode = 'support' | 'feedback';
type SupportUrgency = 'standard' | 'urgent';

interface SavedFeedbackEntry {
  id: string;
  contact: string;
  category: string;
  rating: number;
  message: string;
  submittedAt: string;
}

interface SavedSupportEntry {
  referenceId: string;
  contact: string;
  category: string;
  urgency: SupportUrgency;
  message: string;
  submittedAt: string;
}

const QUICK_HELP_ITEMS = [
  {
    q: 'Forgot your password or locked out of your account?',
    a: 'Students can ask their assigned teacher to reset their password in Teacher Studio. Teachers and individual learners can request a reset from CLSL Admin or using the Support tab above.',
  },
  {
    q: 'Microphone or Listening video is not working?',
    a: 'Ensure your browser allows microphone access for Speaking exercises and is not blocking YouTube embeds for Listening lessons. Reloading the tab usually restores audio playback.',
  },
  {
    q: 'Want to purchase Access IDs for a school or yourself?',
    a: 'Visit the About & Buy IDs page to configure Individual, Classroom, or Institute packs and generate an instant order reference.',
  },
];

function saveFeedbackEntry(entry: SavedFeedbackEntry): void {
  try {
    const raw = window.localStorage.getItem(FEEDBACK_STORAGE_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    const existing = Array.isArray(list) ? (list as SavedFeedbackEntry[]) : [];
    window.localStorage.setItem(
      FEEDBACK_STORAGE_KEY,
      JSON.stringify([entry, ...existing].slice(0, 100)),
    );
  } catch {
    // Ignore storage quota errors.
  }
}

function saveSupportEntry(entry: SavedSupportEntry): void {
  try {
    const raw = window.localStorage.getItem(SUPPORT_STORAGE_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    const existing = Array.isArray(list) ? (list as SavedSupportEntry[]) : [];
    window.localStorage.setItem(
      SUPPORT_STORAGE_KEY,
      JSON.stringify([entry, ...existing].slice(0, 100)),
    );
  } catch {
    // Ignore storage quota errors.
  }
}

export function ContactUsPage({
  session,
  theme = 'dark',
  onToggleTheme,
  onNavigateToLogin,
  onReturnToWorkspace,
  onOpenAbout,
}: ContactUsPageProps) {
  const isLight = theme === 'light';
  const isSignedIn = session !== null;
  const [mode, setMode] = useState<ContactMode>('support');
  const [contactIdOrEmail, setContactIdOrEmail] = useState(session?.accessId ?? '');
  const [category, setCategory] = useState('account');
  const [urgency, setUrgency] = useState<SupportUrgency>('standard');
  const [feedbackCategory, setFeedbackCategory] = useState('general');
  const [rating, setRating] = useState<number>(5);
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState<{ ok: boolean; text: string; refId?: string } | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const handlePrimaryAuthClick = () => {
    playSound('click');
    if (isSignedIn) {
      onReturnToWorkspace();
    } else {
      onNavigateToLogin();
    }
  };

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

    const refSuffix = `${Date.now().toString(36).toUpperCase().slice(-4)}${Math.random().toString(36).toUpperCase().slice(2, 5)}`;
    const referenceId = `CLSL-SUP-${refSuffix}`;
    saveSupportEntry({
      referenceId,
      contact: cleanContact,
      category,
      urgency,
      message: cleanMsg,
      submittedAt: new Date().toISOString(),
    });
    playSound('success');
    setNotice({
      ok: true,
      text: `Support request prepared for ${cleanContact} (${category}). Reference: ${referenceId}. You can also email ${SUPPORT_EMAIL} directly.`,
      refId: referenceId,
    });
    setMessage('');
  };

  return (
    <div className="about-page-shell">
      <header className="about-page-header">
        <div className="about-page-header-inner">
          <button
            type="button"
            className="about-page-brand"
            aria-label="CLSL Contact Us home"
            onClick={() => {
              playSound('click');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <span className="about-page-brand-mark">
              <BrandSealIcon size={38} variant="tile" />
            </span>
            <span className="about-page-brand-text">
              <span className="about-page-brand-title">CLSL</span>
              <span className="about-page-brand-sub">Communication and Life Skills Lab</span>
            </span>
          </button>

          <div className="about-page-header-actions">
            {onToggleTheme && (
              <button
                type="button"
                className={`rail-icon-btn rail-theme-btn${isLight ? ' is-light' : ''}`}
                style={{ width: '36px', height: '36px' }}
                aria-pressed={isLight}
                aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
                title={isLight ? 'Theme: Light (switch to dark)' : 'Theme: Dark (switch to light)'}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  playSound('select');
                  onToggleTheme({
                    x: rect.left + rect.width / 2,
                    y: rect.top + rect.height / 2,
                  });
                }}
              >
                <span className="theme-icon-stack" aria-hidden="true">
                  <span className="theme-icon-layer theme-icon-sun">
                    <SunIcon size={17} />
                  </span>
                  <span className="theme-icon-layer theme-icon-moon">
                    <MoonIcon size={17} />
                  </span>
                </span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                onOpenAbout();
              }}
            >
              About &amp; Buy IDs
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handlePrimaryAuthClick}
            >
              {isSignedIn ? 'Back to Workspace' : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="about-page-main contact-page-main" tabIndex={-1}>
        <section className="about-page-section-head" aria-labelledby="contact-page-heading">
          <span className="about-page-eyebrow">Support &amp; Feedback</span>
          <h1 id="contact-page-heading" className="about-page-h1">
            Contact <span className="about-page-h1-accent">CLSL</span>
          </h1>
          <p className="about-page-hero-lead">
            Reach out for account help, classroom setup, technical issues, or share feedback to help us improve Communication and Life Skills Lab.
          </p>
        </section>

        <section className="contact-page-grid" aria-label="Contact channels and message form">
          <aside className="contact-page-sidebar">
            <div className="about-page-panel contact-channel-card">
              <div className="row-wrap" style={{ gap: '10px', alignItems: 'center' }}>
                <div className="skill-icon-box">
                  <SupportIcon size={18} />
                </div>
                <div>
                  <span className="meta-label">Direct Support Email</span>
                  <strong className="contact-email-mono">{SUPPORT_EMAIL}</strong>
                </div>
              </div>
              <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                Mon to Sat, 9:00 AM to 6:00 PM IST. Typical reply under 1 business day.
              </p>
              <div className="row-wrap" style={{ gap: '8px' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyEmail}>
                  <CopyIcon size={14} />
                  <span>{copiedEmail ? 'Copied Email' : 'Copy Email'}</span>
                </button>
                <a className="btn btn-secondary btn-sm" href={`mailto:${SUPPORT_EMAIL}`}>
                  Open Mail App
                </a>
              </div>
            </div>

            <div className="about-page-panel contact-channel-card">
              <span className="meta-label">Institutes &amp; ID Orders</span>
              <strong style={{ fontSize: '1rem' }}>Need Access IDs for a school or yourself?</strong>
              <p className="muted-copy" style={{ fontSize: '0.84rem', lineHeight: 1.55 }}>
                Configure Individual, Classroom (up to 100 seats), or multi-teacher Institute packs with live INR estimates. Sales: {SALES_EMAIL}
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ width: 'fit-content' }}
                onClick={() => {
                  playSound('click');
                  onOpenAbout();
                }}
              >
                Go to About &amp; Buy IDs
              </button>
            </div>
          </aside>

          <div className="about-page-panel contact-form-card">
            <div className="row-between" style={{ flexWrap: 'wrap', gap: '12px' }}>
              <div className="about-page-segment" role="tablist" aria-label="Contact Us options">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'support'}
                  className={`about-page-segment-btn${mode === 'support' ? ' is-active' : ''}`}
                  aria-pressed={mode === 'support'}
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
                  className={`about-page-segment-btn${mode === 'feedback' ? ' is-active' : ''}`}
                  aria-pressed={mode === 'feedback'}
                  onClick={() => {
                    playSound('select');
                    setMode('feedback');
                    setNotice(null);
                  }}
                >
                  Feedback
                </button>
              </div>
              {session?.accessId && (
                <span className="about-page-id-badge is-lime">{session.accessId}</span>
              )}
            </div>

            <form onSubmit={handleSubmit} className="stack-md" noValidate>
              <div className="about-page-order-grid">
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
                      <option value="billing">Purchasing IDs or Billing</option>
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

              {mode === 'support' ? (
                <div className="field-group">
                  <label htmlFor="support-urgency">Priority</label>
                  <div id="support-urgency" className="row-wrap" role="radiogroup" aria-label="Support priority" style={{ gap: '8px' }}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={urgency === 'standard'}
                      className={`btn btn-sm ${urgency === 'standard' ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => {
                        playSound('select');
                        setUrgency('standard');
                      }}
                    >
                      Standard
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={urgency === 'urgent'}
                      className={`btn btn-sm ${urgency === 'urgent' ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => {
                        playSound('select');
                        setUrgency('urgent');
                      }}
                    >
                      Urgent (Class / Exam Blocked)
                    </button>
                  </div>
                </div>
              ) : (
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
                  style={{ minBlockSize: '128px' }}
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
                <div
                  role="status"
                  className={notice.ok ? 'alert-inline-pass' : 'alert-inline-error'}
                >
                  {notice.text}
                </div>
              )}

              <div className="row-wrap" style={{ gap: '10px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handlePrimaryAuthClick}
                >
                  {isSignedIn ? 'Back to Workspace' : 'Back to Sign In'}
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  {mode === 'feedback' ? 'Send Feedback' : 'Send Support Request'}
                </button>
              </div>
            </form>
          </div>
        </section>

        <section className="about-page-section" aria-labelledby="contact-faq-heading">
          <div className="about-page-section-head">
            <span className="about-page-kicker">Quick Answers</span>
            <h2 id="contact-faq-heading" className="about-page-h2">
              Common Questions
            </h2>
          </div>
          <div className="about-page-faq-list">
            {QUICK_HELP_ITEMS.map((item) => (
              <details key={item.q} className="about-page-faq-item">
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="about-page-footer">
        <div className="about-page-footer-inner">
          <div className="about-page-brand" style={{ pointerEvents: 'none' }}>
            <span className="about-page-brand-mark">
              <BrandSealIcon size={34} variant="tile" />
            </span>
            <span className="about-page-brand-text">
              <span className="about-page-brand-title" style={{ fontSize: '1.15rem' }}>CLSL</span>
              <span className="about-page-brand-sub">Communication and Life Skills Lab</span>
            </span>
          </div>

          <div className="about-page-footer-links">
            <button
              type="button"
              className="about-page-footer-link"
              onClick={() => {
                playSound('click');
                onOpenAbout();
              }}
            >
              About &amp; Buy IDs
            </button>
            <button type="button" className="about-page-footer-link" onClick={handlePrimaryAuthClick}>
              {isSignedIn ? 'Workspace' : 'Sign In'}
            </button>
          </div>
        </div>
        <div className="about-page-footer-meta">
          <span>CLSL (Communication and Life Skills Lab)</span>
          <span>Support: {SUPPORT_EMAIL}</span>
        </div>
      </footer>
    </div>
  );
}
