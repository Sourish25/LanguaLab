import { useMemo, useState } from 'react';
import {
  getStudentsForTeacher,
  getTeacherSeatUsage,
  normalizeAccessId,
  normalizeInstituteCode,
  type AllocateStudentsInput,
  type IssueTeacherInput,
  type ProvisionedAccountReceipt,
  type RegisterInstituteInput,
} from '../domain/accessIds';
import { playSound } from '../domain/soundFx';
import type {
  LanguaLabState,
  Question,
  SpeakingParagraph,
  TeacherTab,
  TopicMaterial,
  UserSession,
  WritingPrompt,
} from '../types/domain';
import { ClassroomIcon, KeyIcon, StudentsIcon } from './Icons';
import { TeacherStudio } from './TeacherStudio';

export interface StartupAdminConsoleProps {
  state: LanguaLabState;
  session: UserSession;
  activeTab?: 'provisioning' | 'author' | 'bank';
  onChangeTab?: (tab: 'provisioning' | 'author' | 'bank') => void;
  searchQuery?: string;
  onAddQuestions?: (questions: Question[]) => void;
  onUpdateQuestion?: (question: Question) => void;
  onDeleteQuestion?: (questionId: string) => void;
  onUpsertTopicMaterial?: (material: TopicMaterial) => void;
  onAddTopicQuestionSet?: (payload: { material?: TopicMaterial; questions: Question[] }) => void;
  onAddWritingPrompt?: (prompt: WritingPrompt) => void;
  onRemoveWritingPrompt?: (promptId: string) => void;
  onAddSpeakingParagraph?: (paragraph: SpeakingParagraph) => void;
  onRemoveSpeakingParagraph?: (paragraphId: string) => void;
  onRegisterInstitute: (input: RegisterInstituteInput) => { ok: boolean; error?: string };
  onIssueTeacher: (
    input: IssueTeacherInput,
  ) =>
    | { ok: true; receipt: ProvisionedAccountReceipt }
    | { ok: false; error: string }
    | Promise<{ ok: true; receipt: ProvisionedAccountReceipt } | { ok: false; error: string }>;
  onAllocateStudents: (
    input: AllocateStudentsInput,
  ) =>
    | { ok: true; receipts: ProvisionedAccountReceipt[] }
    | { ok: false; error: string; partialReceipts?: ProvisionedAccountReceipt[] }
    | Promise<
        | { ok: true; receipts: ProvisionedAccountReceipt[] }
        | { ok: false; error: string; partialReceipts?: ProvisionedAccountReceipt[] }
      >;
  onResetPassword: (
    credentialId: string,
    newPassword: string,
  ) => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
  onUpdateLabel: (
    credentialId: string,
    newLabel: string,
  ) => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
  onRevokeCredential: (
    credentialId: string,
  ) => void | { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
}

export function StartupAdminConsole({
  state,
  session,
  activeTab,
  onChangeTab,
  searchQuery = '',
  onAddQuestions,
  onUpdateQuestion,
  onDeleteQuestion,
  onUpsertTopicMaterial,
  onAddTopicQuestionSet,
  onAddWritingPrompt,
  onRemoveWritingPrompt,
  onAddSpeakingParagraph,
  onRemoveSpeakingParagraph,
  onRegisterInstitute,
  onIssueTeacher,
  onAllocateStudents,
  onResetPassword,
  onUpdateLabel,
  onRevokeCredential,
}: StartupAdminConsoleProps) {
  const institutes = state.institutes ?? [];
  const teachers = useMemo(
    () => state.accessIds.filter((c) => c.role === 'teacher'),
    [state.accessIds],
  );
  const students = useMemo(
    () => state.accessIds.filter((c) => c.role === 'student'),
    [state.accessIds],
  );

  const [instCode, setInstCode] = useState('00002');
  const [instName, setInstName] = useState('');
  const [instTeacherSeats, setInstTeacherSeats] = useState('3');
  const [instStudentSeats, setInstStudentSeats] = useState('75');
  const [instFeedback, setInstFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [teacherInstCode, setTeacherInstCode] = useState<string>(
    () => institutes[0]?.id ?? '00001',
  );
  const [teacherLabel, setTeacherLabel] = useState('');
  const [teacherCustomId, setTeacherCustomId] = useState('');
  const [teacherPassword, setTeacherPassword] = useState('');
  const [teacherSeatQuota, setTeacherSeatQuota] = useState('25');
  const [teacherFeedback, setTeacherFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [allocTeacherId, setAllocTeacherId] = useState<string>(() => teachers[0]?.id ?? '');
  const [allocCount, setAllocCount] = useState('3');
  const [allocPrefix, setAllocPrefix] = useState('');
  const [allocPassword, setAllocPassword] = useState('');
  const [allocFeedback, setAllocFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [receipts, setReceipts] = useState<ProvisionedAccountReceipt[]>([]);
  const [copiedReceipts, setCopiedReceipts] = useState(false);
  const [directoryInstFilter, setDirectoryInstFilter] = useState<string>('all');
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPwDraft, setResetPwDraft] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [issueBusy, setIssueBusy] = useState(false);
  const [allocBusy, setAllocBusy] = useState(false);
  const [renameBusyId, setRenameBusyId] = useState<string | null>(null);
  const [revokeBusyId, setRevokeBusyId] = useState<string | null>(null);
  const [renameTargetId, setRenameTargetId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [localAdminTab, setLocalAdminTab] = useState<'provisioning' | 'author' | 'bank'>('provisioning');
  const adminTab = activeTab ?? localAdminTab;
  const setAdminTab = (next: 'provisioning' | 'author' | 'bank') => {
    setLocalAdminTab(next);
    onChangeTab?.(next);
  };
  const [directoryNotice, setDirectoryNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const normalizedSessionId = normalizeAccessId(session.accessId ?? '');

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const effectiveTeacherInst = institutes.some((i) => i.id === teacherInstCode)
    ? teacherInstCode
    : institutes[0]?.id ?? '';
  const effectiveAllocTeacher = teachers.some((t) => t.id === allocTeacherId)
    ? allocTeacherId
    : teachers[0]?.id ?? '';

  const handleRegisterInstituteSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setInstFeedback(null);

    const parsedTeachers = Number(instTeacherSeats);
    const parsedStudents = Number(instStudentSeats);
    if (!Number.isInteger(parsedTeachers) || !Number.isInteger(parsedStudents)) {
      playSound('error');
      setInstFeedback({ ok: false, text: 'Enter whole numbers for purchased teacher and student seats.' });
      return;
    }

    const cleanCode = normalizeInstituteCode(instCode);
    const res = onRegisterInstitute({
      instituteId: cleanCode,
      instituteName: instName,
      purchasedTeacherSeats: parsedTeachers,
      purchasedStudentSeats: parsedStudents,
    });
    if (!res.ok) {
      playSound('error');
      setInstFeedback({ ok: false, text: res.error ?? 'Could not register institute.' });
      return;
    }

    playSound('success');
    setTeacherInstCode(cleanCode);
    setInstFeedback({
      ok: true,
      text: `Registered institute "${instName.trim()}" (${cleanCode}) with ${parsedTeachers} teacher seat(s) and ${parsedStudents} student seat(s).`,
    });
    setInstName('');
  };

  const handleIssueTeacherSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (issueBusy) return;
    setTeacherFeedback(null);

    const quota = Number(teacherSeatQuota);
    if (!Number.isInteger(quota) || quota < 1 || quota > 500) {
      playSound('error');
      setTeacherFeedback({ ok: false, text: 'Student seat quota must be a whole number between 1 and 500.' });
      return;
    }

    setIssueBusy(true);
    try {
      const res = await onIssueTeacher({
        instituteId: effectiveTeacherInst,
        customId: teacherCustomId || undefined,
        label: teacherLabel || undefined,
        password: teacherPassword || undefined,
        studentSeatLimit: quota,
      });

      if (!res.ok) {
        playSound('error');
        setTeacherFeedback({ ok: false, text: res.error });
        return;
      }

      playSound('success');
      setReceipts((prev) => [res.receipt, ...prev]);
      setAllocTeacherId(res.receipt.id);
      setTeacherLabel('');
      setTeacherCustomId('');
      setTeacherPassword('');
      setTeacherFeedback({
        ok: true,
        text: `Issued Teacher ID "${res.receipt.id}" (${res.receipt.label}) with password "${res.receipt.password}".`,
      });
    } catch {
      playSound('error');
      setTeacherFeedback({ ok: false, text: 'Could not issue Teacher ID right now. Check your connection and retry.' });
    } finally {
      setIssueBusy(false);
    }
  };

  const handleAllocateStudentsSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (allocBusy) return;
    setAllocFeedback(null);

    const count = Number(allocCount);
    if (!Number.isInteger(count) || count < 1 || count > 50) {
      playSound('error');
      setAllocFeedback({ ok: false, text: 'Enter a whole number between 1 and 50 for student seats.' });
      return;
    }

    setAllocBusy(true);
    try {
      const res = await onAllocateStudents({
        teacherId: effectiveAllocTeacher,
        count,
        studentPassword: allocPassword || undefined,
        labelPrefix: allocPrefix || undefined,
      });
      if (!res.ok) {
        if (res.partialReceipts && res.partialReceipts.length > 0) {
          setReceipts((prev) => [...res.partialReceipts!, ...prev]);
        }
        playSound('error');
        setAllocFeedback({ ok: false, text: res.error });
        return;
      }

      playSound('success');
      setReceipts((prev) => [...res.receipts, ...prev]);
      setAllocPrefix('');
      setAllocPassword('');
      setAllocFeedback({
        ok: true,
        text: `Allocated ${res.receipts.length} Student ID(s) directly to ${effectiveAllocTeacher}.`,
      });
    } catch {
      playSound('error');
      setAllocFeedback({ ok: false, text: 'Could not allocate Student IDs right now. Check your connection and retry.' });
    } finally {
      setAllocBusy(false);
    }
  };

  const handleRevokeAction = async (credentialId: string) => {
    if (revokeBusyId) return;
    const normId = normalizeAccessId(credentialId);
    setRevokeBusyId(normId);
    try {
      const res = await onRevokeCredential(normId);
      if (res && !res.ok) {
        playSound('error');
        setDirectoryNotice({
          ok: false,
          text: res.error ?? `Could not revoke account ${normId}.`,
        });
        return;
      }
      playSound('success');
      if (resetTargetId === normId) {
        setResetTargetId(null);
        setResetPwDraft('');
      }
      if (renameTargetId === normId) {
        setRenameTargetId(null);
      }
      setDirectoryNotice({
        ok: true,
        text: `Revoked account ${normId}.`,
      });
    } catch {
      playSound('error');
      setDirectoryNotice({
        ok: false,
        text: `Could not revoke account ${normId}. Check your connection and retry.`,
      });
    } finally {
      setRevokeBusyId(null);
    }
  };

  const handleRenameAction = async (credentialId: string) => {
    if (renameBusyId) return;
    const normId = normalizeAccessId(credentialId);
    setRenameBusyId(normId);
    try {
      const res = await onUpdateLabel(normId, renameDraft);
      if (!res.ok) {
        playSound('error');
        setDirectoryNotice({ ok: false, text: res.error ?? 'Could not update name.' });
        return;
      }
      playSound('success');
      setRenameTargetId(null);
      setDirectoryNotice({
        ok: true,
        text: `Updated display name for ${normId}.`,
      });
    } catch {
      playSound('error');
      setDirectoryNotice({ ok: false, text: 'Could not update display name. Check your connection and retry.' });
    } finally {
      setRenameBusyId(null);
    }
  };

  const handleCopyReceipts = async () => {
    if (receipts.length === 0) return;
    const text = receipts
      .map(
        (r) =>
          `${r.role.toUpperCase()} | ${r.id} | Password: ${r.password}${
            r.assignedTeacherId ? ` | Teacher: ${r.assignedTeacherId}` : ''
          }`,
      )
      .join('\n');
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedReceipts(true);
      window.setTimeout(() => setCopiedReceipts(false), 1800);
    } catch {
      setCopiedReceipts(false);
    }
  };

  const visibleInstitutes = useMemo(() => {
    return institutes.filter((inst) => {
      if (directoryInstFilter !== 'all' && inst.id !== directoryInstFilter) return false;
      if (!normalizedQuery) return true;
      const instTeachers = teachers.filter((t) => t.instituteId === inst.id);
      const instStudents = students.filter((s) => s.instituteId === inst.id);
      const haystack = [
        inst.id,
        inst.name,
        ...instTeachers.map((t) => `${t.id} ${t.label}`),
        ...instStudents.map((s) => `${s.id} ${s.label} ${s.assignedTeacherId ?? ''}`),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [institutes, directoryInstFilter, normalizedQuery, teachers, students]);

  return (
    <div className="stack-lg">
      <div className="page-header-row">
        <div className="page-title-block">
          <h1>Startup Provisioning Console</h1>
          <p className="page-subtitle">
            Signed in as {session.displayName} ({session.accessId}) · Register purchasing institutes, issue Teacher IDs, and allocate Student IDs per teacher.
          </p>
        </div>
        <div className="row-wrap">
          <span className="status-tag status-tag-neutral">{institutes.length} Institute(s)</span>
          <span className="status-tag status-tag-passed">{teachers.length} Teacher(s)</span>
          <span className="status-tag status-tag-passed">{students.length} Student(s)</span>
        </div>
      </div>

      <nav className="nav-tabs" aria-label="Admin console sections" style={{ width: 'fit-content' }}>
        <button
          type="button"
          className={`nav-tab ${adminTab === 'provisioning' ? 'is-active' : ''}`}
          aria-current={adminTab === 'provisioning' ? 'page' : undefined}
          onClick={() => {
            playSound('click');
            setAdminTab('provisioning');
          }}
        >
          Provisioning
        </button>
        <button
          type="button"
          className={`nav-tab ${adminTab === 'author' ? 'is-active' : ''}`}
          aria-current={adminTab === 'author' ? 'page' : undefined}
          onClick={() => {
            playSound('click');
            setAdminTab('author');
          }}
        >
          Set Questions
        </button>
        <button
          type="button"
          className={`nav-tab ${adminTab === 'bank' ? 'is-active' : ''}`}
          aria-current={adminTab === 'bank' ? 'page' : undefined}
          onClick={() => {
            playSound('click');
            setAdminTab('bank');
          }}
        >
          Question Bank
        </button>
      </nav>

      {adminTab !== 'provisioning' ? (
        <TeacherStudio
          mode="admin"
          state={state}
          session={session}
          activeTab={adminTab}
          searchQuery={searchQuery}
          onChangeTab={(next: TeacherTab) => {
            if (next === 'author' || next === 'bank') {
              setAdminTab(next);
            }
          }}
          onAddQuestions={onAddQuestions ?? (() => undefined)}
          onUpdateQuestion={onUpdateQuestion ?? (() => undefined)}
          onDeleteQuestion={onDeleteQuestion ?? (() => undefined)}
          onUpsertTopicMaterial={onUpsertTopicMaterial ?? (() => undefined)}
          onAddTopicQuestionSet={onAddTopicQuestionSet ?? (() => undefined)}
          onPublishAssignment={() => undefined}
          onDeleteAssignment={() => undefined}
          onUpdateAssignmentDueDate={() => undefined}
          onUpsertProgressionDeadline={() => undefined}
          onRemoveProgressionDeadline={() => undefined}
          onAddWritingPrompt={onAddWritingPrompt ?? (() => undefined)}
          onRemoveWritingPrompt={onRemoveWritingPrompt ?? (() => undefined)}
          onReviewWritingSubmission={() => undefined}
          onAddSpeakingParagraph={onAddSpeakingParagraph ?? (() => undefined)}
          onRemoveSpeakingParagraph={onRemoveSpeakingParagraph ?? (() => undefined)}
          onReviewSpeakingAttempt={() => undefined}
          onSendTeacherMessage={() => undefined}
          onSendTeacherAnnouncement={() => 0}
          onRemoveTeacherMessage={() => undefined}
        />
      ) : (
        <>

      <section className="skill-analytics-strip" aria-label="Provisioning summary">
        <article className="bento-card scroll-reveal">
          <span className="kpi-label">Purchasing Institutes</span>
          <span className="kpi-value">{institutes.length}</span>
          <span className="muted-copy" style={{ fontSize: '0.82rem' }}>
            {institutes.reduce((acc, i) => acc + i.purchasedTeacherSeats, 0)} teacher seats purchased
          </span>
        </article>
        <article className="bento-card scroll-reveal">
          <span className="kpi-label">Issued Teacher IDs</span>
          <span className="kpi-value">{teachers.length}</span>
          <span className="muted-copy" style={{ fontSize: '0.82rem' }}>
            Formatted TCH-INSTITUTE-TEACHER
          </span>
        </article>
        <article className="bento-card scroll-reveal">
          <span className="kpi-label">Allocated Student IDs</span>
          <span className="kpi-value">{students.length}</span>
          <span className="muted-copy" style={{ fontSize: '0.82rem' }}>
            Assigned directly to Teacher IDs
          </span>
        </article>
      </section>

      <div className="teacher-grid">
        <section className="panel-card scroll-reveal" aria-labelledby="register-institute-heading">
          <form onSubmit={handleRegisterInstituteSubmit} className="stack-sm">
            <div className="row-wrap">
              <ClassroomIcon size={18} />
              <h2 id="register-institute-heading">1. Register Purchasing Institute</h2>
            </div>
            <p className="muted-copy" style={{ fontSize: '0.86rem' }}>
              Register an institute code and organization name before issuing Teacher IDs.
            </p>

            <div className="responsive-two-col">
              <div className="field-group">
                <label htmlFor="admin-inst-code">Institute Code</label>
                <input
                  id="admin-inst-code"
                  type="text"
                  className="field-control"
                  value={instCode}
                  onChange={(e) => setInstCode(e.target.value)}
                  placeholder="e.g., 00002"
                  spellCheck={false}
                  required
                />
              </div>
              <div className="field-group">
                <label htmlFor="admin-inst-name">Organization Name</label>
                <input
                  id="admin-inst-name"
                  type="text"
                  className="field-control"
                  value={instName}
                  onChange={(e) => setInstName(e.target.value)}
                  placeholder="e.g., Oakridge Academy"
                  required
                />
              </div>
            </div>

            <div className="responsive-two-col">
              <div className="field-group">
                <label htmlFor="admin-inst-tseats">Purchased Teacher Seats</label>
                <input
                  id="admin-inst-tseats"
                  type="number"
                  min={1}
                  max={200}
                  className="field-control"
                  value={instTeacherSeats}
                  onChange={(e) => setInstTeacherSeats(e.target.value)}
                  required
                />
              </div>
              <div className="field-group">
                <label htmlFor="admin-inst-sseats">Purchased Student Seats</label>
                <input
                  id="admin-inst-sseats"
                  type="number"
                  min={1}
                  max={5000}
                  className="field-control"
                  value={instStudentSeats}
                  onChange={(e) => setInstStudentSeats(e.target.value)}
                  required
                />
              </div>
            </div>

            {instFeedback && (
              <p role="status" className={instFeedback.ok ? 'alert-inline-pass' : 'alert-inline-error'}>
                {instFeedback.text}
              </p>
            )}

            <div>
              <button type="submit" className="btn btn-primary">
                Register Institute
              </button>
            </div>
          </form>
        </section>

        <section className="panel-card scroll-reveal" aria-labelledby="issue-teacher-heading">
          <form onSubmit={handleIssueTeacherSubmit} className="stack-sm">
            <div className="row-wrap">
              <KeyIcon size={18} />
              <h2 id="issue-teacher-heading">2. Issue Teacher ID</h2>
            </div>
            <p className="muted-copy" style={{ fontSize: '0.86rem' }}>
              Create TCH-INSTITUTE-TEACHER credentials with an initial password and student seat quota.
            </p>

            <div className="responsive-two-col">
              <div className="field-group">
                <label htmlFor="admin-teacher-inst">Target Institute</label>
                <select
                  id="admin-teacher-inst"
                  className="field-control"
                  value={effectiveTeacherInst}
                  onChange={(e) => setTeacherInstCode(e.target.value)}
                >
                  {institutes.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.id} ({inst.name})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field-group">
                <label htmlFor="admin-teacher-quota">Student Seat Quota</label>
                <input
                  id="admin-teacher-quota"
                  type="number"
                  min={1}
                  max={500}
                  className="field-control"
                  value={teacherSeatQuota}
                  onChange={(e) => setTeacherSeatQuota(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="responsive-two-col">
              <div className="field-group">
                <label htmlFor="admin-teacher-label">Teacher Display Name (Optional)</label>
                <input
                  id="admin-teacher-label"
                  type="text"
                  className="field-control"
                  value={teacherLabel}
                  onChange={(e) => setTeacherLabel(e.target.value)}
                  placeholder="e.g., Prof. Elena Vance"
                />
              </div>
              <div className="field-group">
                <label htmlFor="admin-teacher-custom-id">Custom Teacher ID (Optional)</label>
                <input
                  id="admin-teacher-custom-id"
                  type="text"
                  className="field-control"
                  value={teacherCustomId}
                  onChange={(e) => setTeacherCustomId(e.target.value)}
                  placeholder={`Auto-generates for ${effectiveTeacherInst} if blank`}
                  spellCheck={false}
                />
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="admin-teacher-password">Initial Teacher Password (Optional)</label>
              <input
                id="admin-teacher-password"
                type="password"
                className="field-control"
                value={teacherPassword}
                onChange={(e) => setTeacherPassword(e.target.value)}
                placeholder="Auto-generates secure password if blank (min 6 chars)"
                autoComplete="new-password"
              />
            </div>

            {teacherFeedback && (
              <p role="status" className={teacherFeedback.ok ? 'alert-inline-pass' : 'alert-inline-error'}>
                {teacherFeedback.text}
              </p>
            )}

            <div>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={institutes.length === 0 || issueBusy}
              >
                {issueBusy ? 'Issuing...' : 'Issue Teacher ID'}
              </button>
            </div>
          </form>
        </section>
      </div>

      <section className="panel-card scroll-reveal" aria-labelledby="allocate-students-heading">
        <form onSubmit={handleAllocateStudentsSubmit} className="stack-sm">
          <div className="row-wrap">
            <StudentsIcon size={18} />
            <h2 id="allocate-students-heading">3. Allocate Student IDs to Teacher</h2>
          </div>
          <p className="muted-copy" style={{ fontSize: '0.86rem' }}>
            Generate sets of STU-INSTITUTE-TEACHER-STUDENT accounts assigned directly to a specific Teacher ID.
          </p>

          <div className="responsive-two-col">
            <div className="field-group">
              <label htmlFor="admin-alloc-teacher">Assigned Teacher ID</label>
              <select
                id="admin-alloc-teacher"
                className="field-control"
                value={effectiveAllocTeacher}
                onChange={(e) => setAllocTeacherId(e.target.value)}
              >
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.id} ({t.label})
                  </option>
                ))}
              </select>
            </div>
            <div className="field-group">
              <label htmlFor="admin-alloc-count">Number of Student IDs</label>
              <input
                id="admin-alloc-count"
                type="number"
                min={1}
                max={50}
                className="field-control"
                value={allocCount}
                onChange={(e) => setAllocCount(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="responsive-two-col">
            <div className="field-group">
              <label htmlFor="admin-alloc-prefix">Student Label Prefix (Optional)</label>
              <input
                id="admin-alloc-prefix"
                type="text"
                className="field-control"
                value={allocPrefix}
                onChange={(e) => setAllocPrefix(e.target.value)}
                placeholder="e.g., Group B Learner"
              />
            </div>
            <div className="field-group">
              <label htmlFor="admin-alloc-password">Initial Student Password (Optional)</label>
              <input
                id="admin-alloc-password"
                type="password"
                className="field-control"
                value={allocPassword}
                onChange={(e) => setAllocPassword(e.target.value)}
                placeholder="Auto-generates per student if blank (min 6 chars)"
                autoComplete="new-password"
              />
            </div>
          </div>

          {allocFeedback && (
            <p role="status" className={allocFeedback.ok ? 'alert-inline-pass' : 'alert-inline-error'}>
              {allocFeedback.text}
            </p>
          )}

          <div>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={teachers.length === 0 || allocBusy}
            >
              {allocBusy ? 'Allocating...' : 'Allocate Student IDs'}
            </button>
          </div>
        </form>

        {receipts.length > 0 && (
          <div className="provisioning-receipt" role="status" style={{ marginTop: '16px' }}>
            <div className="row-between">
              <strong>Newly Issued Credentials ({receipts.length})</strong>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyReceipts}>
                {copiedReceipts ? 'Copied' : 'Copy Credentials'}
              </button>
            </div>
            <ul className="section-breakdown-list">
              {receipts.slice(0, 12).map((item) => (
                <li key={item.id} className="section-pill-row">
                  <span style={{ fontFamily: 'var(--font-mono)' }}>
                    <strong>{item.id}</strong> ({item.role})
                    {item.assignedTeacherId ? ` -> ${item.assignedTeacherId}` : ''}
                  </span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>
                    PW: {item.password}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="panel-card scroll-reveal" aria-labelledby="directory-heading">
        <div className="section-header-row" style={{ marginBottom: '12px' }}>
          <div>
            <h2 id="directory-heading">Institutes &amp; Teacher-to-Student Directory</h2>
            <p className="muted-copy">
              Inspect every institute, teacher seat allocation, and assigned student roster. Reset passwords or revoke accounts below.
            </p>
          </div>

          <label className="filter-pill-wrap" htmlFor="admin-dir-inst-filter">
            <span className="filter-pill-prefix">Institute:</span>
            <select
              id="admin-dir-inst-filter"
              className="filter-pill-select"
              value={directoryInstFilter}
              onChange={(e) => setDirectoryInstFilter(e.target.value)}
            >
              <option value="all">All ({institutes.length})</option>
              {institutes.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.id} · {inst.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {directoryNotice && (
          <p
            role="status"
            className={directoryNotice.ok ? 'alert-inline-pass' : 'alert-inline-error'}
            style={{ marginBottom: '14px' }}
          >
            {directoryNotice.text}
          </p>
        )}

        {visibleInstitutes.length === 0 ? (
          <div className="empty-state-box">
            <h3>No Institutes Match Current Filter</h3>
            <p className="muted-copy">
              Register an institute above or clear your search query.
            </p>
          </div>
        ) : (
          <div className="stack-md">
            {visibleInstitutes.map((inst) => {
              const instTeachers = teachers.filter((t) => t.instituteId === inst.id);
              const instStudents = students.filter((s) => s.instituteId === inst.id);
              return (
                <article
                  key={inst.id}
                  style={{
                    padding: '18px',
                    borderRadius: 'var(--radius-tile)',
                    border: '1px solid var(--border-control)',
                    background: 'var(--bg-card-hover)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px',
                  }}
                >
                  <div className="row-between">
                    <div>
                      <h3 style={{ fontSize: '1.14rem' }}>
                        {inst.name}{' '}
                        <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-lime-text)' }}>
                          ({inst.id})
                        </span>
                      </h3>
                      <p className="muted-copy" style={{ fontSize: '0.82rem' }}>
                        Teachers: {instTeachers.length} / {inst.purchasedTeacherSeats} · Students: {instStudents.length} / {inst.purchasedStudentSeats}
                      </p>
                    </div>
                  </div>

                  {instTeachers.length === 0 ? (
                    <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                      No teachers issued for this institute yet.
                    </p>
                  ) : (
                    <div className="stack-sm">
                      {instTeachers.map((teacher) => {
                        const assigned = getStudentsForTeacher(state.accessIds, teacher.id);
                        const usage = getTeacherSeatUsage(state.accessIds, teacher.id);
                        return (
                          <div
                            key={teacher.id}
                            style={{
                              padding: '14px',
                              borderRadius: 'var(--radius-control)',
                              border: '1px solid var(--border-subtle)',
                              background: 'var(--bg-card)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '10px',
                            }}
                          >
                            <div className="row-between">
                              <div className="row-wrap">
                                <strong style={{ fontFamily: 'var(--font-mono)' }}>{teacher.id}</strong>
                                <span className="status-tag status-tag-passed">Teacher</span>
                                <span>{teacher.label}</span>
                                <span className="meta-label" style={{ fontSize: '0.75rem' }}>
                                  Seats: {usage.used}/{usage.limit}
                                </span>
                              </div>
                              <div className="row-wrap">
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  disabled={resetBusy || renameBusyId !== null}
                                  onClick={() => {
                                    setRenameTargetId((prev) => (prev === teacher.id ? null : teacher.id));
                                    setRenameDraft(teacher.label);
                                    setResetTargetId(null);
                                  }}
                                >
                                  Edit Name
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  disabled={resetBusy || renameBusyId !== null}
                                  onClick={() => {
                                    setResetTargetId((prev) => (prev === teacher.id ? null : teacher.id));
                                    setResetPwDraft('');
                                    setRenameTargetId(null);
                                  }}
                                >
                                  Reset Password
                                </button>
                                {!teacher.isDemo &&
                                  teacher.role !== 'admin' &&
                                  normalizeAccessId(teacher.id) !== normalizedSessionId && (
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      disabled={revokeBusyId !== null || resetBusy}
                                      onClick={() => void handleRevokeAction(teacher.id)}
                                    >
                                      {revokeBusyId === normalizeAccessId(teacher.id)
                                        ? 'Revoking...'
                                        : 'Revoke'}
                                    </button>
                                  )}
                              </div>
                            </div>

                            {renameTargetId === teacher.id && (
                              <div className="row-wrap">
                                <label className="visually-hidden" htmlFor={`admin-rename-${teacher.id}`}>
                                  Display name for {teacher.id}
                                </label>
                                <input
                                  id={`admin-rename-${teacher.id}`}
                                  type="text"
                                  className="field-control"
                                  style={{ flex: '1 1 200px' }}
                                  value={renameDraft}
                                  onChange={(e) => setRenameDraft(e.target.value)}
                                />
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  disabled={renameBusyId !== null}
                                  onClick={() => void handleRenameAction(teacher.id)}
                                >
                                  {renameBusyId === normalizeAccessId(teacher.id)
                                    ? 'Saving...'
                                    : 'Save Name'}
                                </button>
                              </div>
                            )}

                            {resetTargetId === teacher.id && (
                              <div className="row-wrap">
                                <label className="visually-hidden" htmlFor={`admin-reset-${teacher.id}`}>
                                  New password for {teacher.id}
                                </label>
                                <input
                                  id={`admin-reset-${teacher.id}`}
                                  type="password"
                                  className="field-control"
                                  style={{ flex: '1 1 200px' }}
                                  value={resetPwDraft}
                                  onChange={(e) => setResetPwDraft(e.target.value)}
                                  placeholder="New password (min 6 chars)"
                                  autoComplete="new-password"
                                />
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  disabled={resetBusy}
                                  onClick={async () => {
                                    if (resetBusy) return;
                                    setResetBusy(true);
                                    try {
                                      const res = await onResetPassword(teacher.id, resetPwDraft);
                                      if (!res.ok) {
                                        playSound('error');
                                        setDirectoryNotice({ ok: false, text: res.error ?? 'Could not reset password.' });
                                        return;
                                      }
                                      playSound('success');
                                      setDirectoryNotice({
                                        ok: true,
                                        text: `Password updated for ${teacher.id} ("${resetPwDraft}").`,
                                      });
                                      setResetTargetId(null);
                                      setResetPwDraft('');
                                    } catch {
                                      playSound('error');
                                      setDirectoryNotice({ ok: false, text: 'Could not reset password right now. Check your connection and retry.' });
                                    } finally {
                                      setResetBusy(false);
                                    }
                                  }}
                                >
                                  {resetBusy ? 'Saving...' : 'Save Password'}
                                </button>
                              </div>
                            )}

                            {assigned.length > 0 && (
                              <ul
                                className="section-breakdown-list"
                                aria-label={`Students assigned to ${teacher.id}`}
                              >
                                {assigned.map((stu) => (
                                  <li
                                    key={stu.id}
                                    className="section-pill-row"
                                    style={{ flexDirection: 'column', alignItems: 'stretch' }}
                                  >
                                    <div className="row-between">
                                      <div className="row-wrap">
                                        <strong style={{ fontFamily: 'var(--font-mono)' }}>{stu.id}</strong>
                                        <span className="status-tag status-tag-neutral">Student</span>
                                        <span className="muted-copy" style={{ fontSize: '0.84rem' }}>
                                          {stu.label}
                                          {stu.isDemo ? ' (Demo)' : ''}
                                        </span>
                                      </div>
                                      <div className="row-wrap">
                                        <button
                                          type="button"
                                          className="btn btn-secondary btn-sm"
                                          disabled={resetBusy || renameBusyId !== null}
                                          onClick={() => {
                                            setRenameTargetId((prev) => (prev === stu.id ? null : stu.id));
                                            setRenameDraft(stu.label);
                                            setResetTargetId(null);
                                          }}
                                        >
                                          Edit Name
                                        </button>
                                        <button
                                          type="button"
                                          className="btn btn-secondary btn-sm"
                                          disabled={resetBusy || renameBusyId !== null}
                                          onClick={() => {
                                            setResetTargetId((prev) => (prev === stu.id ? null : stu.id));
                                            setResetPwDraft('');
                                            setRenameTargetId(null);
                                          }}
                                        >
                                          Reset Password
                                        </button>
                                        {!stu.isDemo &&
                                          stu.role !== 'admin' &&
                                          normalizeAccessId(stu.id) !== normalizedSessionId && (
                                            <button
                                              type="button"
                                              className="btn btn-secondary btn-sm"
                                              disabled={revokeBusyId !== null || resetBusy}
                                              onClick={() => void handleRevokeAction(stu.id)}
                                            >
                                              {revokeBusyId === normalizeAccessId(stu.id)
                                                ? 'Revoking...'
                                                : 'Revoke'}
                                            </button>
                                          )}
                                      </div>
                                    </div>

                                    {renameTargetId === stu.id && (
                                      <div className="row-wrap">
                                        <label className="visually-hidden" htmlFor={`admin-rename-${stu.id}`}>
                                          Display name for {stu.id}
                                        </label>
                                        <input
                                          id={`admin-rename-${stu.id}`}
                                          type="text"
                                          className="field-control"
                                          style={{ flex: '1 1 200px' }}
                                          value={renameDraft}
                                          onChange={(e) => setRenameDraft(e.target.value)}
                                        />
                                        <button
                                          type="button"
                                          className="btn btn-primary btn-sm"
                                          disabled={renameBusyId !== null}
                                          onClick={() => void handleRenameAction(stu.id)}
                                        >
                                          {renameBusyId === normalizeAccessId(stu.id)
                                            ? 'Saving...'
                                            : 'Save Name'}
                                        </button>
                                      </div>
                                    )}

                                    {resetTargetId === stu.id && (
                                      <div className="row-wrap">
                                        <label className="visually-hidden" htmlFor={`admin-reset-${stu.id}`}>
                                          New password for {stu.id}
                                        </label>
                                        <input
                                          id={`admin-reset-${stu.id}`}
                                          type="password"
                                          className="field-control"
                                          style={{ flex: '1 1 200px' }}
                                          value={resetPwDraft}
                                          onChange={(e) => setResetPwDraft(e.target.value)}
                                          placeholder="New password (min 6 chars)"
                                          autoComplete="new-password"
                                        />
                                        <button
                                          type="button"
                                          className="btn btn-primary btn-sm"
                                          disabled={resetBusy}
                                          onClick={async () => {
                                            if (resetBusy) return;
                                            setResetBusy(true);
                                            try {
                                              const res = await onResetPassword(stu.id, resetPwDraft);
                                              if (!res.ok) {
                                                playSound('error');
                                                setDirectoryNotice({ ok: false, text: res.error ?? 'Could not reset password.' });
                                                return;
                                              }
                                              playSound('success');
                                              setDirectoryNotice({
                                                ok: true,
                                                text: `Password updated for ${stu.id} ("${resetPwDraft}").`,
                                              });
                                              setResetTargetId(null);
                                              setResetPwDraft('');
                                            } catch {
                                              playSound('error');
                                              setDirectoryNotice({ ok: false, text: 'Could not reset password right now. Check your connection and retry.' });
                                            } finally {
                                              setResetBusy(false);
                                            }
                                          }}
                                        >
                                          {resetBusy ? 'Saving...' : 'Save Password'}
                                        </button>
                                      </div>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
        </>
      )}
    </div>
  );
}
