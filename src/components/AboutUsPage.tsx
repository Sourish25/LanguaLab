import { useMemo, useState } from 'react';
import { playSound } from '../domain/soundFx';
import type { ThemeMode } from '../domain/theme';
import {
  BrandSealIcon,
  CopyIcon,
  LifeSkillCategoryIcon,
  MoonIcon,
  SkillIcon,
  SunIcon,
  SupportIcon,
} from './Icons';

export interface AboutUsPageProps {
  isSignedIn: boolean;
  activeDisplayName?: string;
  activeAccessId?: string;
  theme?: ThemeMode;
  onToggleTheme?: (origin?: { x: number; y: number }) => void;
  onNavigateToLogin: () => void;
  onReturnToWorkspace: () => void;
  onOpenSupport: () => void;
}

type PlanId = 'individual' | 'classroom' | 'institute';
type BillingCycle = 'annual' | 'monthly';

interface SavedIdOrder {
  referenceId: string;
  planId: PlanId;
  billingCycle: BillingCycle;
  contactName: string;
  organizationName: string;
  emailOrPhone: string;
  individualCount: number;
  teacherCount: number;
  studentsPerTeacher: number;
  estimatedTotalInr: number;
  notes: string;
  submittedAt: string;
}

const ID_ORDERS_STORAGE_KEY = 'clsl:id-orders:v1';
const SALES_EMAIL = 'support@langualab.edu';

const PRICING = {
  individualMonthlyInr: 299,
  individualAnnualInr: 2499,
  classroomAnnualInr: 24999,
  classroomMonthlyInr: 2499,
  instituteSeatAnnualInr: 220,
  instituteSeatMonthlyInr: 25,
  instituteTeacherAnnualInr: 1500,
  instituteTeacherMonthlyInr: 150,
};

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Sign In With Your Assigned ID',
    body: 'Institutes issue role-based IDs for Admins, Teachers, and Students. Individual learners receive personal STU-00000-0-N IDs connected directly to CLSL Admin. Your ID opens the matching workspace automatically, and you can update your password anytime from your profile badge.',
  },
  {
    step: '02',
    title: 'Master 7 Skills Including Life Skills',
    body: 'Practice Grammar (plus 6 editorial Study guides), Vocabulary, Listening (CLSL Echo Studio dictation, Echo Gap, Shadow Read, and inline YouTube lessons), Reading (The CLSL Chronicle digest with Margin Lens and MCQ passages), Writing (word-range prompts), Speaking (read-aloud evaluation, phonetics, and British or American pronunciation checks), and Life Skills across Thinking, Feeling, and Collaborating. Start at Level 1 (Foundational), unlock Level 2 (Independent), and reach Level 3 (Proficient).',
  },
  {
    step: '03',
    title: 'Review Mistakes & Blind Retries',
    body: 'Missed questions move into Mistakes (showing wrong options selected, the correct answer, logic, and study references) and Practice Again (blind retries with no explanations until you answer correctly). Quiz summaries highlight strengths and gaps immediately after completion.',
  },
  {
    step: '04',
    title: 'Teacher Monitoring & Live Assignments',
    body: 'Teachers create questions by skill, sub-section, and difficulty, bulk upload CSV or JSON packs, schedule Live Assignments with controlled result publishing, inspect per-question times, review speaking recordings for 90 days, send remarks or announcements, and export Excel reports.',
  },
];

const ENGLISH_SKILLS_OVERVIEW = [
  {
    skill: 'vocabulary' as const,
    title: 'Vocabulary',
    desc: 'Affixes, synonyms, antonyms, words from other languages, abbreviations, acronyms, and technical terms.',
  },
  {
    skill: 'grammar' as const,
    title: 'Grammar',
    desc: 'Tenses, subject-verb agreement, parts of speech, articles, clauses, reporting, and punctuation with 6 study guides.',
  },
  {
    skill: 'listening' as const,
    title: 'Listening',
    desc: 'CLSL Echo Studio dictation, Echo Gap, Shadow Read, and inline YouTube lessons for real-world comprehension.',
  },
  {
    skill: 'speaking' as const,
    title: 'Speaking',
    desc: 'Read-aloud evaluation, phonetics practice, pronunciation games, debates, dialogues, and group discussions.',
  },
  {
    skill: 'reading' as const,
    title: 'Reading',
    desc: 'The CLSL Chronicle broadsheet digest plus case studies, news paragraphs, general passages, and essays.',
  },
  {
    skill: 'writing' as const,
    title: 'Writing',
    desc: 'Email, essay, article, paragraph, report, and application writing prompts with guided word counts.',
  },
];

const LIFE_SKILL_PILLARS = [
  {
    category: 'thinking' as const,
    title: 'Thinking',
    sections: ['Critical Thinking and Metacognition', 'Problem Solving and Decision Making', 'Innovation and Creativity'],
  },
  {
    category: 'feeling' as const,
    title: 'Feeling',
    sections: ['Emotional Intelligence', 'Compassion', 'Resilience'],
  },
  {
    category: 'collaboration' as const,
    title: 'Collaborating',
    sections: ['Leadership', 'Teamwork', 'Ethicality'],
  },
];

const FAQ_ITEMS = [
  {
    q: 'How do I receive my Access IDs after submitting a request?',
    a: 'Once you submit the order form on this page, you get a tracked reference ID immediately. Our onboarding team shares payment confirmation details by email or phone and provisions your official Access IDs (with temporary sign-in passwords you can change right after login).',
  },
  {
    q: 'What is the difference between Individual and Classroom or Institute IDs?',
    a: 'Individual learners receive STU-00000-0-N accounts with no teacher required; progress reports directly to CLSL Admin. Classroom and Institute IDs include Teacher IDs (TCH-XXXXX-Y) and cohort Student IDs (STU-XXXXX-Y-Z) with Teacher Studio monitoring, Live Assignments, CR roles, and Excel reports.',
  },
  {
    q: 'Already have a CLSL Access ID? Where do I sign in?',
    a: 'Click any Sign In button on this page to open the CLSL login screen. Enter your assigned Access ID and password, and the platform routes you directly to your Student, Teacher, or Admin workspace.',
  },
  {
    q: 'Are both British and American English accepted?',
    a: 'Yes. Across Listening dictation, Writing, and Speaking pronunciation checks, CLSL accepts both British and American spellings and pronunciations as correct.',
  },
  {
    q: 'Can institutes add more teachers or student seats later?',
    a: 'Yes. Institute packs scale smoothly from a single classroom (1 teacher, up to 100 students) to multi-department campuses. You can request additional seats anytime without resetting existing student progress.',
  },
  {
    q: 'Does CLSL require downloading desktop software?',
    a: 'No. CLSL runs directly in modern web browsers on laptops, tablets, and phones. Speaking recordings are retained securely for 90 days so teachers can review them with clear expiry timers.',
  },
];

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

function saveIdOrder(order: SavedIdOrder): void {
  try {
    const raw = window.localStorage.getItem(ID_ORDERS_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    const list = Array.isArray(parsed) ? (parsed as SavedIdOrder[]) : [];
    window.localStorage.setItem(ID_ORDERS_STORAGE_KEY, JSON.stringify([order, ...list].slice(0, 50)));
  } catch {
    // Ignore storage quota errors in restricted browsers.
  }
}

export function AboutUsPage({
  isSignedIn,
  activeDisplayName,
  activeAccessId,
  theme = 'dark',
  onToggleTheme,
  onNavigateToLogin,
  onReturnToWorkspace,
  onOpenSupport,
}: AboutUsPageProps) {
  const isLight = theme === 'light';
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('annual');
  const [selectedPlan, setSelectedPlan] = useState<PlanId>('classroom');

  const [contactName, setContactName] = useState(activeDisplayName ?? '');
  const [organizationName, setOrganizationName] = useState('');
  const [emailOrPhone, setEmailOrPhone] = useState('');
  const [individualCountInput, setIndividualCountInput] = useState('1');
  const [teacherCountInput, setTeacherCountInput] = useState('3');
  const [studentsPerTeacherInput, setStudentsPerTeacherInput] = useState('60');

  const individualCount = Math.max(1, Math.min(20, Number.parseInt(individualCountInput, 10) || 1));
  const teacherCount = Math.max(2, Math.min(50, Number.parseInt(teacherCountInput, 10) || 2));
  const studentsPerTeacher = Math.max(
    10,
    Math.min(100, Number.parseInt(studentsPerTeacherInput, 10) || 10),
  );
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedOrder, setSubmittedOrder] = useState<SavedIdOrder | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const totalSeats = useMemo(() => {
    if (selectedPlan === 'individual') return individualCount;
    if (selectedPlan === 'classroom') return Math.min(100, Math.max(10, studentsPerTeacher));
    return teacherCount * studentsPerTeacher;
  }, [selectedPlan, individualCount, teacherCount, studentsPerTeacher]);

  const estimatedTotalInr = useMemo(() => {
    if (selectedPlan === 'individual') {
      const unit = billingCycle === 'annual' ? PRICING.individualAnnualInr : PRICING.individualMonthlyInr;
      return unit * individualCount;
    }
    if (selectedPlan === 'classroom') {
      return billingCycle === 'annual' ? PRICING.classroomAnnualInr : PRICING.classroomMonthlyInr;
    }
    const perSeat = billingCycle === 'annual' ? PRICING.instituteSeatAnnualInr : PRICING.instituteSeatMonthlyInr;
    const perTeacher = billingCycle === 'annual' ? PRICING.instituteTeacherAnnualInr : PRICING.instituteTeacherMonthlyInr;
    return teacherCount * perTeacher + teacherCount * studentsPerTeacher * perSeat;
  }, [selectedPlan, billingCycle, individualCount, teacherCount, studentsPerTeacher]);

  const handlePrimaryAuthClick = () => {
    playSound('click');
    if (isSignedIn) {
      onReturnToWorkspace();
    } else {
      onNavigateToLogin();
    }
  };

  const scrollToSection = (id: string) => {
    playSound('click');
    const target = document.getElementById(id);
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const selectPlanAndScroll = (planId: PlanId) => {
    playSound('select');
    setSelectedPlan(planId);
    setSubmittedOrder(null);
    setFormError(null);
    setCopiedSummary(false);
    if (planId === 'classroom' && studentsPerTeacher > 100) {
      setStudentsPerTeacherInput('100');
    }
    const el = document.getElementById('order-ids-panel');
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const buildOrderSummaryText = (order: SavedIdOrder) => {
    const planLabel =
      order.planId === 'individual'
        ? 'Individual Learner ID(s)'
        : order.planId === 'classroom'
          ? 'Classroom Pack (1 Teacher + Student Cohort)'
          : 'Institute / Campus Pack';
    const seatLine =
      order.planId === 'individual'
        ? `Quantity: ${order.individualCount} Individual ID(s) (STU-00000-0-N)`
        : order.planId === 'classroom'
          ? `Seats: 1 Teacher ID + up to ${order.studentsPerTeacher} Student IDs`
          : `Seats: 1 Admin ID + ${order.teacherCount} Teacher IDs + ${order.teacherCount * order.studentsPerTeacher} Student IDs (${order.studentsPerTeacher}/teacher)`;
    return [
      `CLSL ID Purchase Request`,
      `Reference: ${order.referenceId}`,
      `Plan: ${planLabel} (${order.billingCycle})`,
      seatLine,
      `Name: ${order.contactName}`,
      ...(order.organizationName ? [`Institute: ${order.organizationName}`] : []),
      `Contact: ${order.emailOrPhone}`,
      `Estimated Total: ${formatInr(order.estimatedTotalInr)} / ${order.billingCycle === 'annual' ? 'year' : 'month'}`,
      ...(order.notes ? [`Notes: ${order.notes}`] : []),
    ].join('\n');
  };

  const handleSubmitOrder = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = contactName.trim();
    const cleanOrg = organizationName.trim();
    const cleanContact = emailOrPhone.trim();

    if (cleanName.length < 2) {
      playSound('error');
      setFormError('Enter your full name so we can address your ID request.');
      return;
    }
    if (selectedPlan !== 'individual' && cleanOrg.length < 2) {
      playSound('error');
      setFormError('Enter your school, college, or institute name.');
      return;
    }
    if (cleanContact.length < 5) {
      playSound('error');
      setFormError('Enter a valid email address or phone number so we can send your Access IDs.');
      return;
    }

    const refSuffix = `${Date.now().toString(36).toUpperCase().slice(-4)}${Math.random().toString(36).toUpperCase().slice(2, 5)}`;
    const order: SavedIdOrder = {
      referenceId: `CLSL-ORD-${refSuffix}`,
      planId: selectedPlan,
      billingCycle,
      contactName: cleanName,
      organizationName: selectedPlan === 'individual' ? '' : cleanOrg,
      emailOrPhone: cleanContact,
      individualCount: selectedPlan === 'individual' ? individualCount : 0,
      teacherCount: selectedPlan === 'individual' ? 0 : selectedPlan === 'classroom' ? 1 : teacherCount,
      studentsPerTeacher: selectedPlan === 'individual' ? 0 : studentsPerTeacher,
      estimatedTotalInr,
      notes: notes.trim(),
      submittedAt: new Date().toISOString(),
    };

    saveIdOrder(order);
    setFormError(null);
    setCopiedSummary(false);
    setSubmittedOrder(order);
    playSound('success');
  };

  const handleCopySummary = async () => {
    if (!submittedOrder) return;
    playSound('click');
    try {
      const text = buildOrderSummaryText(submittedOrder);
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
      }
      setCopiedSummary(true);
    } catch {
      setCopiedSummary(false);
    }
  };

  return (
    <div className="about-page-shell">
      <header className="about-page-header">
        <div className="about-page-header-inner">
          <button
            type="button"
            className="about-page-brand"
            aria-label="CLSL About Us home"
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

          <nav className="about-page-nav" aria-label="About Us sections">
            <button type="button" className="about-page-nav-link" onClick={() => scrollToSection('curriculum')}>
              Curriculum
            </button>
            <button type="button" className="about-page-nav-link" onClick={() => scrollToSection('buy-ids')}>
              Buy IDs
            </button>
            <button type="button" className="about-page-nav-link" onClick={() => scrollToSection('how-it-works')}>
              How It Works
            </button>
            <button type="button" className="about-page-nav-link" onClick={() => scrollToSection('faq')}>
              FAQ
            </button>
          </nav>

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
                onOpenSupport();
              }}
            >
              <SupportIcon size={15} />
              <span>Contact Us</span>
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

      <main id="main-content" className="about-page-main" tabIndex={-1}>
        {/* Hero */}
        <section className="about-page-hero" aria-labelledby="about-page-heading">
          <div className="about-page-hero-copy">
            <span className="about-page-eyebrow">About CLSL · Institutions &amp; Individual Learners</span>
            <h1 id="about-page-heading" className="about-page-h1">
              Build Stronger <span className="about-page-h1-accent">Communication</span> &amp; Life Skills.
            </h1>
            <p className="about-page-hero-lead">
              CLSL (Communication and Life Skills Lab) is a distraction-free learning and assessment platform for schools, colleges, coaching institutes, and independent learners. Purchase role-based Access IDs below, or sign in right away if your account is already active.
            </p>
            <div className="about-page-hero-cta">
              <button
                type="button"
                className="btn btn-primary about-page-cta-lg"
                onClick={() => scrollToSection('buy-ids')}
              >
                Buy Access IDs
              </button>
              <button
                type="button"
                className="btn btn-secondary about-page-cta-lg"
                onClick={handlePrimaryAuthClick}
              >
                {isSignedIn ? 'Return to Workspace' : 'Sign In to Your Account'}
              </button>
            </div>
            <div className="about-page-trust-line" aria-label="Platform assurances">
              <span className="about-page-trust-item">
                <span className="about-page-trust-dot" aria-hidden="true" />
                Role-based Access IDs
              </span>
              <span className="about-page-trust-item">
                <span className="about-page-trust-dot" aria-hidden="true" />
                UK &amp; US English accepted
              </span>
              <span className="about-page-trust-item">
                <span className="about-page-trust-dot" aria-hidden="true" />
                Works on desktop, tablet, and phone
              </span>
            </div>
          </div>

          <aside className="about-page-preview-card" aria-label="CLSL Access ID structure">
            <div className="about-page-preview-head">
              <span className="about-page-preview-title">Access ID Architecture</span>
              <span className="about-page-id-badge is-lime">Instant Role Routing</span>
            </div>
            <div className="about-page-id-list">
              <div className="about-page-id-row">
                <div className="about-page-id-meta">
                  <strong>ADM-ECLSL-1</strong>
                  <span>Institute oversight, cohorts &amp; default bank</span>
                </div>
                <span className="about-page-id-badge is-orange">Admin</span>
              </div>
              <div className="about-page-id-row">
                <div className="about-page-id-meta">
                  <strong>TCH-00001-1</strong>
                  <span>Up to 100 students, Live Assignments &amp; Excel</span>
                </div>
                <span className="about-page-id-badge is-lime">Teacher</span>
              </div>
              <div className="about-page-id-row">
                <div className="about-page-id-meta">
                  <strong>STU-00001-1-1</strong>
                  <span>Assigned classroom learner workspace</span>
                </div>
                <span className="about-page-id-badge">Student</span>
              </div>
              <div className="about-page-id-row">
                <div className="about-page-id-meta">
                  <strong>STU-00000-0-1</strong>
                  <span>Independent learner, reports to CLSL Admin</span>
                </div>
                <span className="about-page-id-badge">Individual</span>
              </div>
            </div>
            <div className="about-page-preview-foot">
              <span>
                {isSignedIn && activeAccessId
                  ? `Signed in as ${activeAccessId}`
                  : 'Already have an Access ID?'}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handlePrimaryAuthClick}
              >
                {isSignedIn ? 'Open Workspace' : 'Sign In'}
              </button>
            </div>
          </aside>
        </section>

        {/* Metrics */}
        <section className="about-page-metrics" aria-label="Platform highlights">
          <div className="about-page-metric-card">
            <strong>9</strong>
            <span>Structured Skill Tracks</span>
            <small>6 English Communication skills plus 3 Life Skills pillars.</small>
          </div>
          <div className="about-page-metric-card">
            <strong>3</strong>
            <span>Progressive Mastery Levels</span>
            <small>Foundational, Independent, and Proficient unlock in sequence.</small>
          </div>
          <div className="about-page-metric-card">
            <strong>100</strong>
            <span>Seats per Teacher Cohort</span>
            <small>Manage large classrooms with CR roles and live monitoring.</small>
          </div>
          <div className="about-page-metric-card">
            <strong>90 Days</strong>
            <span>Speaking Audio Archive</span>
            <small>Teacher playback with expiry timers for every recording.</small>
          </div>
        </section>

        {/* Curriculum Split */}
        <section id="curriculum" className="about-page-section" aria-labelledby="curriculum-heading">
          <div className="about-page-section-head">
            <span className="about-page-kicker">Inside CLSL</span>
            <h2 id="curriculum-heading" className="about-page-h2">
              One Unified Curriculum for Language &amp; Life Skills
            </h2>
            <p className="about-page-section-copy">
              Students practice through focused drills, real-world audio and reading studios, mistake clearance loops, and peer Live Battles without noisy distractions.
            </p>
          </div>

          <div className="about-page-curriculum-grid">
            <article className="about-page-panel">
              <div className="about-page-panel-head">
                <h3>English Communication Skills</h3>
                <span className="about-page-id-badge is-lime">6 Skills</span>
              </div>
              <div className="about-page-skill-pairs">
                {ENGLISH_SKILLS_OVERVIEW.map((item) => (
                  <div key={item.skill} className="about-page-skill-item">
                    <div className="about-page-skill-item-top">
                      <SkillIcon skill={item.skill} size={16} />
                      <h4>{item.title}</h4>
                    </div>
                    <p>{item.desc}</p>
                  </div>
                ))}
              </div>
            </article>

            <article className="about-page-panel">
              <div className="about-page-panel-head">
                <h3>Life Skills</h3>
                <span className="about-page-id-badge is-orange">3 Categories · 9 Sections</span>
              </div>
              <div className="about-page-life-stack">
                {LIFE_SKILL_PILLARS.map((pillar) => (
                  <div key={pillar.category} className="about-page-life-card">
                    <div className="about-page-life-card-head">
                      <LifeSkillCategoryIcon category={pillar.category} size={17} />
                      <h4>{pillar.title}</h4>
                    </div>
                    <div className="about-page-chip-row">
                      {pillar.sections.map((section) => (
                        <span key={section} className="about-page-mini-chip">
                          {section}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </article>
          </div>
        </section>

        {/* Buy Access IDs */}
        <section id="buy-ids" className="about-page-section" aria-labelledby="buy-ids-heading">
          <div className="about-page-billing-bar">
            <div className="about-page-section-head">
              <span className="about-page-kicker">Pricing &amp; Access IDs</span>
              <h2 id="buy-ids-heading" className="about-page-h2">
                Buy IDs for Individuals or Institutes
              </h2>
              <p className="about-page-section-copy">
                Choose the plan that fits your classroom or personal goal. Submit an ID order below to generate an instant reference and receive onboarding credentials.
              </p>
            </div>

            <div className="about-page-segment" role="group" aria-label="Billing cycle">
              <button
                type="button"
                className="about-page-segment-btn"
                aria-pressed={billingCycle === 'annual'}
                onClick={() => {
                  playSound('select');
                  setBillingCycle('annual');
                }}
              >
                Annual (Best Value)
              </button>
              <button
                type="button"
                className="about-page-segment-btn"
                aria-pressed={billingCycle === 'monthly'}
                onClick={() => {
                  playSound('select');
                  setBillingCycle('monthly');
                }}
              >
                Monthly
              </button>
            </div>
          </div>

          <div className="about-page-plans-grid">
            {/* Individual Plan */}
            <article className={`about-page-plan-card ${selectedPlan === 'individual' ? 'is-selected' : ''}`}>
              <div className="about-page-plan-top">
                <h3>Individual Learner</h3>
                <span className="about-page-id-badge">STU-00000-0-N</span>
              </div>
              <div className="about-page-plan-price">
                <strong>
                  {formatInr(
                    billingCycle === 'annual' ? PRICING.individualAnnualInr : PRICING.individualMonthlyInr,
                  )}
                </strong>
                <span>/ {billingCycle === 'annual' ? 'year per ID' : 'month per ID'}</span>
              </div>
              <p className="about-page-plan-desc">
                Self-paced learners with no teacher required. Progress and support report directly to CLSL Admin.
              </p>
              <ul className="about-page-plan-features">
                <li><span className="about-page-check" aria-hidden="true">✓</span>Full access to all 9 skills &amp; Study Hub</li>
                <li><span className="about-page-check" aria-hidden="true">✓</span>Echo Studio Listening &amp; Chronicle Reading</li>
                <li><span className="about-page-check" aria-hidden="true">✓</span>Mistakes log, Blind Retries &amp; Daily Drilling</li>
                <li><span className="about-page-check" aria-hidden="true">✓</span>Pronunciation coach (UK &amp; US accepted)</li>
              </ul>
              <button
                type="button"
                className={`btn ${selectedPlan === 'individual' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => selectPlanAndScroll('individual')}
              >
                Buy Individual ID
              </button>
            </article>

            {/* Classroom Pack */}
            <article
              className={`about-page-plan-card is-featured ${selectedPlan === 'classroom' ? 'is-selected' : ''}`}
            >
              <div className="about-page-plan-top">
                <h3>Classroom Pack</h3>
                <span className="about-page-id-badge is-lime">Most Popular</span>
              </div>
              <div className="about-page-plan-price">
                <strong>
                  {formatInr(
                    billingCycle === 'annual' ? PRICING.classroomAnnualInr : PRICING.classroomMonthlyInr,
                  )}
                </strong>
                <span>/ {billingCycle === 'annual' ? 'year' : 'month'}</span>
              </div>
              <p className="about-page-plan-desc">
                Everything a teacher needs to run a structured English &amp; Life Skills cohort of up to 100 students.
              </p>
              <ul className="about-page-plan-features">
                <li><span className="about-page-check" aria-hidden="true">✓</span>1 Teacher ID (TCH-XXXXX-1) + up to 100 Student IDs</li>
                <li><span className="about-page-check" aria-hidden="true">✓</span>Custom Set Questions &amp; private Question Bank</li>
                <li><span className="about-page-check" aria-hidden="true">✓</span>Live Assignments with publish-results control</li>
                <li><span className="about-page-check" aria-hidden="true">✓</span>Excel reports, CR roles &amp; 90-day audio review</li>
              </ul>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => selectPlanAndScroll('classroom')}
              >
                Buy Classroom Pack
              </button>
            </article>

            {/* Institute / Campus */}
            <article className={`about-page-plan-card ${selectedPlan === 'institute' ? 'is-selected' : ''}`}>
              <div className="about-page-plan-top">
                <h3>Institute / Campus</h3>
                <span className="about-page-id-badge is-orange">Custom Scale</span>
              </div>
              <div className="about-page-plan-price">
                <strong>
                  {formatInr(
                    billingCycle === 'annual' ? PRICING.instituteSeatAnnualInr : PRICING.instituteSeatMonthlyInr,
                  )}
                </strong>
                <span>/ {billingCycle === 'annual' ? 'student / year' : 'student / month'}</span>
              </div>
              <p className="about-page-plan-desc">
                Multi-teacher schools, colleges, and training institutes needing a dedicated institute code and admin dashboard.
              </p>
              <ul className="about-page-plan-features">
                <li><span className="about-page-check" aria-hidden="true">✓</span>Dedicated Institute Code &amp; Admin ID</li>
                <li><span className="about-page-check" aria-hidden="true">✓</span>2 to 50+ Teacher IDs with 100 seats each</li>
                <li><span className="about-page-check" aria-hidden="true">✓</span>Bulk onboarding, password resets &amp; revocation</li>
                <li><span className="about-page-check" aria-hidden="true">✓</span>Priority support &amp; faculty setup call</li>
              </ul>
              <button
                type="button"
                className={`btn ${selectedPlan === 'institute' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => selectPlanAndScroll('institute')}
              >
                Request Institute IDs
              </button>
            </article>
          </div>

          {/* Interactive Purchase Request Form */}
          <div id="order-ids-panel" className="about-page-order-card" role="region" aria-label="Order CLSL Access IDs">
            {submittedOrder ? (
              <div className="about-page-order-success" role="status">
                <span className="about-page-kicker">Order Request Recorded</span>
                <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.65rem', textTransform: 'uppercase' }}>
                  We have prepared your ID order
                </h3>
                <span className="about-page-order-ref">{submittedOrder.referenceId}</span>
                <p className="muted-copy" style={{ fontSize: '0.9rem', lineHeight: 1.6 }}>
                  No online payment has been charged. Our team will verify your order for{' '}
                  <strong>{submittedOrder.contactName}</strong>
                  {submittedOrder.organizationName ? ` (${submittedOrder.organizationName})` : ''} and send invoice &amp; Access ID provisioning details to{' '}
                  <strong>{submittedOrder.emailOrPhone}</strong>.
                </p>
                <div className="row-wrap" style={{ gap: '10px' }}>
                  <button type="button" className="btn btn-primary btn-sm" onClick={handleCopySummary}>
                    <CopyIcon size={14} />
                    <span>{copiedSummary ? 'Copied Summary' : 'Copy Order Summary'}</span>
                  </button>
                  <a
                    className="btn btn-secondary btn-sm"
                    href={`mailto:${SALES_EMAIL}?subject=${encodeURIComponent(
                      `CLSL ID Request ${submittedOrder.referenceId}`,
                    )}&body=${encodeURIComponent(buildOrderSummaryText(submittedOrder))}`}
                  >
                    Email Sales Team
                  </a>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      playSound('click');
                      setSubmittedOrder(null);
                      setNotes('');
                    }}
                  >
                    New Request
                  </button>
                </div>
                <div className="about-page-preview-foot" style={{ marginTop: '6px' }}>
                  <span>Already have an active Access ID?</span>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handlePrimaryAuthClick}>
                    {isSignedIn ? 'Back to Workspace' : 'Sign In'}
                  </button>
                </div>
              </div>
            ) : (
              <form className="about-page-order-form" onSubmit={handleSubmitOrder} noValidate>
                <div className="about-page-order-head">
                  <span className="about-page-kicker">
                    {selectedPlan === 'individual'
                      ? 'Individual ID Checkout Request'
                      : selectedPlan === 'classroom'
                        ? 'Classroom Cohort Request'
                        : 'Institute Provisioning Request'}
                  </span>
                  <h3>
                    {selectedPlan === 'individual'
                      ? 'Reserve Individual Access ID(s)'
                      : selectedPlan === 'classroom'
                        ? 'Reserve a Classroom Pack'
                        : 'Configure Your Institute Pack'}
                  </h3>
                </div>

                <div className="about-page-order-grid">
                  <div className="field-group">
                    <label htmlFor="order-contact-name">Full Name</label>
                    <input
                      id="order-contact-name"
                      type="text"
                      className="field-control"
                      value={contactName}
                      onChange={(e) => {
                        setFormError(null);
                        setContactName(e.target.value);
                      }}
                      placeholder="e.g., Ananya Sharma"
                      required
                    />
                  </div>

                  {selectedPlan !== 'individual' ? (
                    <div className="field-group">
                      <label htmlFor="order-org-name">Institute / School Name</label>
                      <input
                        id="order-org-name"
                        type="text"
                        className="field-control"
                        value={organizationName}
                        onChange={(e) => {
                          setFormError(null);
                          setOrganizationName(e.target.value);
                        }}
                        placeholder="e.g., St. Xavier's Academy"
                        required
                      />
                    </div>
                  ) : (
                    <div className="field-group">
                      <label htmlFor="order-individual-qty">Number of Individual IDs</label>
                      <input
                        id="order-individual-qty"
                        type="number"
                        min={1}
                        max={20}
                        className="field-control"
                        value={individualCountInput}
                        onChange={(e) => setIndividualCountInput(e.target.value)}
                        onBlur={() => setIndividualCountInput(String(individualCount))}
                      />
                    </div>
                  )}

                  <div className="field-group">
                    <label htmlFor="order-email-phone">Email or WhatsApp Number</label>
                    <input
                      id="order-email-phone"
                      type="text"
                      className="field-control"
                      value={emailOrPhone}
                      onChange={(e) => {
                        setFormError(null);
                        setEmailOrPhone(e.target.value);
                      }}
                      placeholder="you@institute.edu or +91 98XXXXXXXX"
                      required
                    />
                  </div>

                  {selectedPlan === 'institute' && (
                    <div className="field-group">
                      <label htmlFor="order-teacher-count">Number of Teachers</label>
                      <input
                        id="order-teacher-count"
                        type="number"
                        min={2}
                        max={50}
                        className="field-control"
                        value={teacherCountInput}
                        onChange={(e) => setTeacherCountInput(e.target.value)}
                        onBlur={() => setTeacherCountInput(String(teacherCount))}
                      />
                    </div>
                  )}

                  {selectedPlan !== 'individual' && (
                    <div className="field-group">
                      <label htmlFor="order-students-per-teacher">Students per Teacher (max 100)</label>
                      <input
                        id="order-students-per-teacher"
                        type="number"
                        min={10}
                        max={100}
                        className="field-control"
                        value={studentsPerTeacherInput}
                        onChange={(e) => setStudentsPerTeacherInput(e.target.value)}
                        onBlur={() => setStudentsPerTeacherInput(String(studentsPerTeacher))}
                      />
                    </div>
                  )}
                </div>

                <div className="field-group">
                  <label htmlFor="order-notes">Notes or Custom Requirements (Optional)</label>
                  <textarea
                    id="order-notes"
                    className="field-control"
                    style={{ minBlockSize: '78px' }}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Preferred launch date, grade levels, custom cohort naming, or billing details..."
                  />
                </div>

                {formError && (
                  <p role="alert" className="alert-inline-error">
                    {formError}
                  </p>
                )}

                <div className="row-wrap" style={{ gap: '10px', alignItems: 'center' }}>
                  <button type="submit" className="btn btn-primary">
                    Submit ID Purchase Request
                  </button>
                  <span className="muted-copy" style={{ fontSize: '0.8rem' }}>
                    No card charged now. Invoice sent after review.
                  </span>
                </div>
              </form>
            )}

            <aside className="about-page-summary-box" aria-label="Order summary">
              <h4>Estimated Order Summary</h4>
              <div className="about-page-summary-row">
                <span>Selected Plan</span>
                <strong>
                  {selectedPlan === 'individual'
                    ? 'Individual'
                    : selectedPlan === 'classroom'
                      ? 'Classroom Pack'
                      : 'Institute Pack'}
                </strong>
              </div>
              <div className="about-page-summary-row">
                <span>Billing Cycle</span>
                <strong style={{ textTransform: 'capitalize' }}>{billingCycle}</strong>
              </div>
              <div className="about-page-summary-row">
                <span>ID Format</span>
                <strong>
                  {selectedPlan === 'individual'
                    ? 'STU-00000-0-N'
                    : selectedPlan === 'classroom'
                      ? 'TCH + STU Cohort'
                      : 'ADM + TCH + STU'}
                </strong>
              </div>
              <div className="about-page-summary-row">
                <span>Included Accounts</span>
                <strong>
                  {selectedPlan === 'individual'
                    ? `${individualCount} Student ID${individualCount === 1 ? '' : 's'}`
                    : selectedPlan === 'classroom'
                      ? `1 Teacher + ${totalSeats} Students`
                      : `1 Admin + ${teacherCount} Teachers + ${totalSeats} Students`}
                </strong>
              </div>
              <div className="about-page-summary-total">
                <span>Estimated Total</span>
                <strong>{formatInr(estimatedTotalInr)}</strong>
              </div>
              <p className="about-page-summary-note">
                Prices are indicative INR estimates for {billingCycle === 'annual' ? '12 months' : '1 month'}. Final GST invoice and activation link are confirmed by the CLSL onboarding team before payment.
              </p>
            </aside>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="about-page-section" aria-labelledby="how-it-works-heading">
          <div className="about-page-section-head">
            <span className="about-page-kicker">Workflow</span>
            <h2 id="how-it-works-heading" className="about-page-h2">
              How CLSL Works
            </h2>
            <p className="about-page-section-copy">
              Built so students focus on measurable practice while teachers and institutes stay in full control of questions, pacing, and outcomes.
            </p>
          </div>

          <div className="about-page-steps-grid">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <article key={item.step} className="about-page-step-card">
                <span className="about-page-step-num">{item.step}</span>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="about-page-section" aria-labelledby="faq-heading">
          <div className="about-page-section-head">
            <span className="about-page-kicker">Questions</span>
            <h2 id="faq-heading" className="about-page-h2">
              Frequently Asked Questions
            </h2>
          </div>

          <div className="about-page-faq-list">
            {FAQ_ITEMS.map((item) => (
              <details key={item.q} className="about-page-faq-item">
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="about-page-banner" aria-label="Sign in or buy IDs">
          <div className="about-page-banner-copy">
            <h2>{isSignedIn ? 'Ready to continue practicing?' : 'Already have a CLSL Access ID?'}</h2>
            <p>
              {isSignedIn
                ? 'Jump straight back into your active CLSL workspace without losing your place.'
                : 'Enter your assigned Student, Teacher, or Admin ID on the login screen to start right away.'}
            </p>
          </div>
          <div className="row-wrap" style={{ gap: '10px' }}>
            <button type="button" className="btn btn-primary about-page-cta-lg" onClick={handlePrimaryAuthClick}>
              {isSignedIn ? 'Back to Workspace' : 'Sign In'}
            </button>
            <button
              type="button"
              className="btn btn-secondary about-page-cta-lg"
              onClick={() => scrollToSection('buy-ids')}
            >
              Buy IDs
            </button>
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
            <button type="button" className="about-page-footer-link" onClick={() => scrollToSection('curriculum')}>
              Curriculum
            </button>
            <button type="button" className="about-page-footer-link" onClick={() => scrollToSection('buy-ids')}>
              Buy IDs
            </button>
            <button type="button" className="about-page-footer-link" onClick={() => scrollToSection('how-it-works')}>
              How It Works
            </button>
            <button type="button" className="about-page-footer-link" onClick={() => scrollToSection('faq')}>
              FAQ
            </button>
            <button
              type="button"
              className="about-page-footer-link"
              onClick={() => {
                playSound('click');
                onOpenSupport();
              }}
            >
              Contact Us
            </button>
            <button type="button" className="about-page-footer-link" onClick={handlePrimaryAuthClick}>
              {isSignedIn ? 'Workspace' : 'Sign In'}
            </button>
          </div>
        </div>
        <div className="about-page-footer-meta">
          <span>CLSL (Communication and Life Skills Lab)</span>
          <span>Support &amp; ID Inquiries: {SALES_EMAIL}</span>
        </div>
      </footer>
    </div>
  );
}
