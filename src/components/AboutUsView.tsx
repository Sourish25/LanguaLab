import { useEffect, useRef } from 'react';
import { playSound } from '../domain/soundFx';
import { BrandSealIcon, CloseIcon, SupportIcon } from './Icons';

export interface AboutUsDialogProps {
  open: boolean;
  onClose: () => void;
  onOpenSupport: () => void;
}

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Sign In With Your Assigned ID',
    body: 'Institutes issue role-based IDs for Admins, Teachers, and Students. Your ID opens the matching workspace automatically, and you can update your password anytime from your profile badge in the top bar.',
  },
  {
    step: '02',
    title: 'Master 7 Skills Including Life Skills',
    body: 'Practice Grammar (plus 6 editorial Study guides), Vocabulary, Listening (CLSL Echo Studio dictation, Echo Gap, Shadow Read, and inline YouTube lessons), Reading (The CLSL Chronicle digest with Margin Lens and MCQ passages), Writing (word-range prompts), Speaking (read-aloud evaluation), and Life Skills across Thinking (Critical Thinking and Metacognition, Problem Solving and Decision Making, Innovation and Creativity), Feeling (Emotional Intelligence, Compassion, Resilience), and Collaborating (Leadership, Teamwork, Ethicality). Start at Level 1 (Foundational), unlock Level 2 (Independent) once Foundational is cleared, and reach Level 3 (Proficient) after Independent.',
  },
  {
    step: '03',
    title: 'Review Mistakes & Blind Retries',
    body: 'Missed questions move into Mistakes (showing every wrong option you selected, the correct answer, logic, and study materials) and Practice Again (blind retries with no explanations until you answer correctly). Quiz summaries show what was correct and incorrect right after completion.',
  },
  {
    step: '04',
    title: 'Teacher Monitoring & Live Assignments',
    body: 'Teachers create questions by skill and difficulty, bulk upload CSV or JSON packs, schedule Live Assignments with a start time and duration, inspect per-question times by level, send remarks, warnings, or class announcements, and export Excel reports.',
  },
];

const HIGHLIGHT_PILLS = [
  { value: '7', label: 'Communication & Life Skills' },
  { value: '3', label: 'Progressive Levels' },
  { value: 'Live', label: 'Timed Assignments' },
  { value: 'Excel', label: 'One-Click Reports' },
];

export function AboutUsDialog({
  open,
  onClose,
  onOpenSupport,
}: AboutUsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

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

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog about-modal-dialog"
      aria-labelledby="about-us-heading"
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
      <div className="about-modal-inner">
        <div className="row-between" style={{ alignItems: 'flex-start', gap: '16px' }}>
          <div className="brand-lockup" style={{ pointerEvents: 'none' }}>
            <span className="brand-disc">
              <BrandSealIcon size={44} variant="disc" />
            </span>
            <span className="brand-text-group">
              <span className="status-tag status-tag-passed" style={{ width: 'fit-content', marginBottom: '4px' }}>
                About Us
              </span>
              <h2 id="about-us-heading" className="about-hero-title">
                CLSL
              </h2>
              <span className="brand-sub">Communication and Life Skills Lab</span>
            </span>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            aria-label="Close About Us"
            onClick={() => {
              playSound('click');
              onClose();
            }}
          >
            <CloseIcon size={15} />
            <span>Close</span>
          </button>
        </div>

        <p className="about-lead">
          CLSL (Communication and Life Skills Lab) is a focused English proficiency, life skills, and mistake-clearance workspace built for students, teachers, and institutes. Every attempt feeds clear progress levels, targeted revision material, and actionable teacher monitoring without distractions.
        </p>

        <div className="about-highlight-grid" role="list" aria-label="Platform highlights">
          {HIGHLIGHT_PILLS.map((item) => (
            <div key={item.label} className="about-highlight-card" role="listitem">
              <strong>{item.value}</strong>
              <span>{item.label}</span>
            </div>
          ))}
        </div>

        <section className="stack-md" aria-labelledby="how-it-works-heading">
          <h3 id="how-it-works-heading" style={{ fontSize: '1.18rem' }}>
            How CLSL Works
          </h3>
          <div className="about-steps-grid">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <article key={item.step} className="about-step-card">
                <span className="about-step-num">{item.step}</span>
                <h4>{item.title}</h4>
                <p className="muted-copy" style={{ fontSize: '0.88rem', lineHeight: 1.55 }}>
                  {item.body}
                </p>
              </article>
            ))}
          </div>
        </section>

        <div className="about-modal-footer">
          <span className="muted-copy" style={{ fontSize: '0.84rem' }}>
            Need help signing in, audio playback, or classroom setup?
          </span>
          <div className="row-wrap" style={{ gap: '8px' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playSound('click');
                onClose();
                onOpenSupport();
              }}
            >
              <SupportIcon size={15} />
              <span>Contact Us</span>
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                playSound('click');
                onClose();
              }}
            >
              Got It
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
