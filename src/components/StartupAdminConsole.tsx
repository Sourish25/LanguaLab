import { useMemo, useState } from 'react';
import {
  generateNextIndividualStudentId,
  getIndividualStudents,
  getStudentsForTeacher,
  getTeacherSeatUsage,
  INDIVIDUAL_INSTITUTE_ID,
  isIndividualStudentCredential,
  normalizeAccessId,
  normalizeInstituteCode,
  type AllocateIndividualStudentsInput,
  type AllocateStudentsInput,
  type IssueTeacherInput,
  type ProvisionedAccountReceipt,
  type RegisterInstituteInput,
} from '../domain/accessIds';
import type {
  SendTeacherAnnouncementPayload,
  SendTeacherMessagePayload,
} from '../domain/actions';
import { playSound } from '../domain/soundFx';
import type {
  AllSkill,
  Assignment,
  Difficulty,
  LanguaLabState,
  Question,
  SpeakingParagraph,
  TeacherTab,
  TopicMaterial,
  UserSession,
  WritingPrompt,
} from '../types/domain';
import { ChevronDownIcon, ClassroomIcon, KeyIcon, StudentsIcon } from './Icons';
import { TeacherStudentReportsPanel } from './TeacherStudentReportsPanel';
import { TeacherStudio } from './TeacherStudio';

export type AdminTabId =
  | 'provisioning'
  | 'individual'
  | 'questions'
  | 'distribute'
  | 'author'
  | 'upload'
  | 'bank';

export interface StartupAdminConsoleProps {
  state: LanguaLabState;
  session: UserSession;
  avatarsByAccessId?: Record<string, string>;
  activeTab?: AdminTabId;
  onChangeTab?: (tab: AdminTabId) => void;
  searchQuery?: string;
  onAddQuestions?: (questions: Question[]) => void;
  onUpdateQuestion?: (question: Question) => void;
  onDeleteQuestion?: (questionId: string) => void;
  onUpsertTopicMaterial?: (material: TopicMaterial) => void;
  onAddTopicQuestionSet?: (payload: { material?: TopicMaterial; questions: Question[] }) => void;
  onPublishAssignment?: (assignment: Assignment) => void;
  onPublishAssignmentResults?: (assignmentId: string) => void;
  onDeleteAssignment?: (assignmentId: string) => void;
  onUpdateAssignmentDueDate?: (assignmentId: string, dueDate?: string) => void;
  onUpsertProgressionDeadline?: (payload: {
    teacherId: string;
    skill: AllSkill;
    difficulty?: Difficulty;
    dueDate?: string;
  }) => void;
  onRemoveProgressionDeadline?: (deadlineId: string) => void;
  onAddWritingPrompt?: (prompt: WritingPrompt) => void;
  onRemoveWritingPrompt?: (promptId: string) => void;
  onAddSpeakingParagraph?: (paragraph: SpeakingParagraph) => void;
  onRemoveSpeakingParagraph?: (paragraphId: string) => void;
  onSendTeacherMessage?: (payload: SendTeacherMessagePayload) => void;
  onSendTeacherAnnouncement?: (payload: SendTeacherAnnouncementPayload) => number;
  onRemoveTeacherMessage?: (messageId: string) => void;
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
  onAllocateIndividualStudents?: (
    input: AllocateIndividualStudentsInput,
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
  onRenameInstitute?: (instituteId: string, newName: string) => void;
}

type ProvisionSubView = 'directory' | 'create';
type CreateFormKind = 'institute' | 'teacher' | 'class-students';
type DirectorySortOption = 'id-asc' | 'id-desc' | 'name-asc';
type DirectoryAccountFilter = 'all' | 'standard' | 'demo';

const PAGE_SIZE_OPTIONS = [15, 25, 50, 100] as const;

function compareByOption(
  a: { id: string; label: string },
  b: { id: string; label: string },
  sortBy: DirectorySortOption,
): number {
  if (sortBy === 'name-asc') {
    const byName = a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' });
    if (byName !== 0) return byName;
  }
  const byId = a.id.localeCompare(b.id, undefined, { numeric: true, sensitivity: 'base' });
  return sortBy === 'id-desc' ? -byId : byId;
}

export function StartupAdminConsole({
  state,
  session,
  avatarsByAccessId,
  activeTab,
  onChangeTab,
  searchQuery = '',
  onAddQuestions,
  onUpdateQuestion,
  onDeleteQuestion,
  onUpsertTopicMaterial,
  onAddTopicQuestionSet,
  onPublishAssignment,
  onPublishAssignmentResults,
  onDeleteAssignment,
  onUpdateAssignmentDueDate,
  onUpsertProgressionDeadline,
  onRemoveProgressionDeadline,
  onAddWritingPrompt,
  onRemoveWritingPrompt,
  onAddSpeakingParagraph,
  onRemoveSpeakingParagraph,
  onSendTeacherMessage,
  onSendTeacherAnnouncement,
  onRemoveTeacherMessage,
  onRegisterInstitute,
  onIssueTeacher,
  onAllocateStudents,
  onAllocateIndividualStudents,
  onResetPassword,
  onUpdateLabel,
  onRevokeCredential,
  onRenameInstitute,
}: StartupAdminConsoleProps) {
  const institutes = useMemo(
    () => (state.institutes ?? []).filter((inst) => inst.id !== INDIVIDUAL_INSTITUTE_ID),
    [state.institutes],
  );
  const teachers = useMemo(
    () => state.accessIds.filter((c) => c.role === 'teacher'),
    [state.accessIds],
  );
  const classStudents = useMemo(
    () => state.accessIds.filter((c) => c.role === 'student' && !isIndividualStudentCredential(c)),
    [state.accessIds],
  );
  const individualStudents = useMemo(
    () => getIndividualStudents(state.accessIds),
    [state.accessIds],
  );
  const nextIndividualIdPreview = useMemo(
    () => generateNextIndividualStudentId(state.accessIds),
    [state.accessIds],
  );

  // Organized Provisioning sub-view state (keeps screen uncluttered)
  const [provisionView, setProvisionView] = useState<ProvisionSubView>('directory');
  const [createForm, setCreateForm] = useState<CreateFormKind>('teacher');
  const [expandedInstIds, setExpandedInstIds] = useState<Record<string, boolean>>({});
  const [expandedTeacherIds, setExpandedTeacherIds] = useState<Record<string, boolean>>({});
  const [allInstitutesOpen, setAllInstitutesOpen] = useState<boolean | null>(null);
  const [indCreateOpen, setIndCreateOpen] = useState(false);
  const [directorySearch, setDirectorySearch] = useState('');
  const [directoryTeacherFilter, setDirectoryTeacherFilter] = useState<string>('all');
  const [directoryAccountFilter, setDirectoryAccountFilter] = useState<DirectoryAccountFilter>('all');
  const [directorySort, setDirectorySort] = useState<DirectorySortOption>('id-asc');
  const [pageSize, setPageSize] = useState<number>(15);
  const [teacherPageById, setTeacherPageById] = useState<Record<string, number>>({});

  // Register Institute form
  const [instCode, setInstCode] = useState('00002');
  const [instName, setInstName] = useState('');
  const [instTeacherSeats, setInstTeacherSeats] = useState('3');
  const [instStudentSeats, setInstStudentSeats] = useState('75');
  const [instFeedback, setInstFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Issue Teacher form
  const [teacherInstCode, setTeacherInstCode] = useState<string>(
    () => institutes[0]?.id ?? '00001',
  );
  const [teacherLabel, setTeacherLabel] = useState('');
  const [teacherCustomId, setTeacherCustomId] = useState('');
  const [teacherPassword, setTeacherPassword] = useState('');
  const [teacherSeatQuota, setTeacherSeatQuota] = useState('25');
  const [teacherFeedback, setTeacherFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Allocate Class Students form
  const [allocTeacherId, setAllocTeacherId] = useState<string>(() => teachers[0]?.id ?? '');
  const [allocCount, setAllocCount] = useState('3');
  const [allocPrefix, setAllocPrefix] = useState('');
  const [allocPassword, setAllocPassword] = useState('');
  const [allocFeedback, setAllocFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Create Individual Students (STU-00000-0-N) form
  const [indCount, setIndCount] = useState('1');
  const [indPrefix, setIndPrefix] = useState('');
  const [indPassword, setIndPassword] = useState('');
  const [indBusy, setIndBusy] = useState(false);
  const [indFeedback, setIndFeedback] = useState<{ ok: boolean; text: string } | null>(null);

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
  const [renamingInstId, setRenamingInstId] = useState<string | null>(null);
  const [instRenameDraft, setInstRenameDraft] = useState('');
  const [localAdminTab, setLocalAdminTab] = useState<AdminTabId>('provisioning');
  const adminTab = activeTab ?? localAdminTab;
  const setAdminTab = (next: AdminTabId) => {
    setLocalAdminTab(next);
    onChangeTab?.(next);
  };
  const [directoryNotice, setDirectoryNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const normalizedSessionId = normalizeAccessId(session.accessId ?? '');
  const normalizedQuery = `${searchQuery} ${directorySearch}`.trim().toLowerCase();

  const matchesAccountFilter = (isDemo?: boolean) => {
    if (directoryAccountFilter === 'standard') return !isDemo;
    if (directoryAccountFilter === 'demo') return Boolean(isDemo);
    return true;
  };

  const effectiveTeacherInst = institutes.some((i) => i.id === teacherInstCode)
    ? teacherInstCode
    : institutes[0]?.id ?? '';
  const effectiveAllocTeacher = teachers.some((t) => t.id === allocTeacherId)
    ? allocTeacherId
    : teachers[0]?.id ?? '';

  const isAllInstitutesOpen =
    allInstitutesOpen ?? (Boolean(normalizedQuery) || directoryInstFilter !== 'all' || directoryTeacherFilter !== 'all');

  const isInstExpanded = (instId: string) =>
    expandedInstIds[instId] ?? (Boolean(normalizedQuery) || directoryTeacherFilter !== 'all');

  const toggleInstExpanded = (instId: string) => {
    setExpandedInstIds((prev) => ({
      ...prev,
      [instId]: !isInstExpanded(instId),
    }));
  };

  const isTeacherExpanded = (teacherId: string) =>
    expandedTeacherIds[teacherId] ?? (directoryTeacherFilter === teacherId || Boolean(normalizedQuery));

  const toggleTeacherExpanded = (teacherId: string) => {
    setExpandedTeacherIds((prev) => ({
      ...prev,
      [teacherId]: !isTeacherExpanded(teacherId),
    }));
  };

  const setAllTeachersExpanded = (open: boolean) => {
    const next: Record<string, boolean> = {};
    for (const t of teachers) {
      next[t.id] = open;
    }
    setExpandedTeacherIds(next);
  };

  const hasActiveDirectoryFilters =
    directoryInstFilter !== 'all' ||
    directoryTeacherFilter !== 'all' ||
    directoryAccountFilter !== 'all' ||
    directorySearch.trim().length > 0 ||
    directorySort !== 'id-asc';

  const clearDirectoryFilters = () => {
    setDirectoryInstFilter('all');
    setDirectoryTeacherFilter('all');
    setDirectoryAccountFilter('all');
    setDirectorySearch('');
    setDirectorySort('id-asc');
    setTeacherPageById({});
  };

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

  const handleCreateIndividualSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (indBusy || !onAllocateIndividualStudents) return;
    setIndFeedback(null);

    const count = Number(indCount);
    if (!Number.isInteger(count) || count < 1 || count > 50) {
      playSound('error');
      setIndFeedback({ ok: false, text: 'Enter a whole number between 1 and 50 for individual students.' });
      return;
    }

    setIndBusy(true);
    try {
      const res = await onAllocateIndividualStudents({
        count,
        studentPassword: indPassword || undefined,
        labelPrefix: indPrefix || undefined,
      });
      if (!res.ok) {
        if (res.partialReceipts && res.partialReceipts.length > 0) {
          setReceipts((prev) => [...res.partialReceipts!, ...prev]);
        }
        playSound('error');
        setIndFeedback({ ok: false, text: res.error });
        return;
      }

      playSound('success');
      setReceipts((prev) => [...res.receipts, ...prev]);
      setIndPrefix('');
      setIndPassword('');
      setIndFeedback({
        ok: true,
        text: `Created ${res.receipts.length} individual student account(s): ${res.receipts
          .map((r) => r.id)
          .join(', ')}. Their progress reports directly to CLSL Admin.`,
      });
    } catch {
      playSound('error');
      setIndFeedback({
        ok: false,
        text: 'Could not create individual student accounts right now. Check your connection and retry.',
      });
    } finally {
      setIndBusy(false);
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
            r.assignedTeacherId ? ` | Teacher: ${r.assignedTeacherId}` : ' | Direct to CLSL Admin'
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

  const teacherOptions = useMemo(() => {
    return teachers
      .filter((t) => directoryInstFilter === 'all' || t.instituteId === directoryInstFilter)
      .slice()
      .sort((a, b) => compareByOption(a, b, 'id-asc'));
  }, [teachers, directoryInstFilter]);

  const effectiveTeacherFilter =
    directoryTeacherFilter === 'all' || teacherOptions.some((t) => t.id === directoryTeacherFilter)
      ? directoryTeacherFilter
      : 'all';

  const visibleInstitutes = useMemo(() => {
    return institutes.filter((inst) => {
      if (directoryInstFilter !== 'all' && inst.id !== directoryInstFilter) return false;
      const instTeachers = teachers.filter(
        (t) =>
          t.instituteId === inst.id &&
          (effectiveTeacherFilter === 'all' || t.id === effectiveTeacherFilter),
      );
      if (effectiveTeacherFilter !== 'all' && instTeachers.length === 0) return false;
      if (!normalizedQuery) return true;
      const instStudents = classStudents.filter((s) => s.instituteId === inst.id);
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
  }, [institutes, directoryInstFilter, effectiveTeacherFilter, normalizedQuery, teachers, classStudents]);

  const renderPaginationBar = (opts: {
    idPrefix: string;
    total: number;
    page: number;
    onChangePage: (next: number) => void;
  }) => {
    const totalPages = Math.max(1, Math.ceil(opts.total / pageSize));
    if (opts.total <= pageSize && totalPages <= 1) return null;
    const safePage = Math.min(Math.max(1, opts.page), totalPages);
    const start = opts.total === 0 ? 0 : (safePage - 1) * pageSize + 1;
    const end = Math.min(opts.total, safePage * pageSize);

    return (
      <div className="admin-pagination" aria-label="Pagination controls">
        <span className="admin-pagination-summary">
          Showing {start}-{end} of {opts.total}
        </span>
        <div className="admin-pagination-controls">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={safePage <= 1}
            onClick={() => opts.onChangePage(Math.max(1, safePage - 1))}
          >
            Prev
          </button>
          <label className="filter-pill-wrap admin-page-jump" htmlFor={`${opts.idPrefix}-page`}>
            <span className="filter-pill-prefix">Page</span>
            <select
              id={`${opts.idPrefix}-page`}
              className="filter-pill-select"
              value={safePage}
              onChange={(e) => opts.onChangePage(Number(e.target.value))}
            >
              {Array.from({ length: totalPages }, (_, idx) => (
                <option key={idx + 1} value={idx + 1}>
                  {idx + 1} / {totalPages}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={safePage >= totalPages}
            onClick={() => opts.onChangePage(Math.min(totalPages, safePage + 1))}
          >
            Next
          </button>
        </div>
      </div>
    );
  };

  const renderInlineAccountEditors = (credId: string) => (
    <>
      {renameTargetId === credId && (
        <div className="row-wrap">
          <label className="visually-hidden" htmlFor={`admin-rename-${credId}`}>
            Display name for {credId}
          </label>
          <input
            id={`admin-rename-${credId}`}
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
            onClick={() => void handleRenameAction(credId)}
          >
            {renameBusyId === normalizeAccessId(credId) ? 'Saving...' : 'Save Name'}
          </button>
        </div>
      )}

      {resetTargetId === credId && (
        <div className="row-wrap">
          <label className="visually-hidden" htmlFor={`admin-reset-${credId}`}>
            New password for {credId}
          </label>
          <input
            id={`admin-reset-${credId}`}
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
                const res = await onResetPassword(credId, resetPwDraft);
                if (!res.ok) {
                  playSound('error');
                  setDirectoryNotice({ ok: false, text: res.error ?? 'Could not reset password.' });
                  return;
                }
                playSound('success');
                setDirectoryNotice({
                  ok: true,
                  text: `Password updated for ${credId} ("${resetPwDraft}").`,
                });
                setResetTargetId(null);
                setResetPwDraft('');
              } catch {
                playSound('error');
                setDirectoryNotice({
                  ok: false,
                  text: 'Could not reset password right now. Check your connection and retry.',
                });
              } finally {
                setResetBusy(false);
              }
            }}
          >
            {resetBusy ? 'Saving...' : 'Save Password'}
          </button>
        </div>
      )}
    </>
  );

  // ---- INDIVIDUAL STUDENTS REPORTS TAB ----
  if (adminTab === 'individual') {
    return (
      <div className="stack-lg">
        <div className="page-header-row">
          <div className="page-title-block">
            <h1>Individual Students</h1>
            <p className="page-subtitle">
              Independent learners (STU-00000-0-N) with direct progress, timings, writing, speaking audio, and live battle reports.
            </p>
          </div>
          <div className="row-wrap">
            <button
              type="button"
              className={`btn btn-sm ${indCreateOpen ? 'btn-secondary' : 'btn-primary'}`}
              aria-expanded={indCreateOpen}
              onClick={() => {
                playSound('click');
                setIndFeedback(null);
                setIndCreateOpen((prev) => !prev);
              }}
            >
              {indCreateOpen ? 'Close Create Form' : '+ Create Individual Student'}
            </button>
          </div>
        </div>

        {indCreateOpen && (
          <section className="panel-card stack-sm" aria-label="Create individual student accounts">
            <form onSubmit={handleCreateIndividualSubmit} className="stack-sm">
              <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                <StudentsIcon size={18} />
                <h2 style={{ margin: 0 }}>Create Individual Student Accounts</h2>
                <span className="status-tag status-tag-passed">Next: {nextIndividualIdPreview}</span>
              </div>
              <p className="muted-copy" style={{ fontSize: '0.84rem', margin: 0 }}>
                No teacher required. IDs increment sequentially (STU-00000-0-1, STU-00000-0-2, ...) and appear directly in the list below.
              </p>

              <div className="responsive-two-col">
                <div className="field-group">
                  <label htmlFor="admin-ind-count">Number of Individual Student IDs</label>
                  <input
                    id="admin-ind-count"
                    type="number"
                    min={1}
                    max={50}
                    className="field-control"
                    value={indCount}
                    onChange={(e) => setIndCount(e.target.value)}
                    required
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="admin-ind-prefix">Name Prefix (Optional)</label>
                  <input
                    id="admin-ind-prefix"
                    type="text"
                    className="field-control"
                    value={indPrefix}
                    onChange={(e) => setIndPrefix(e.target.value)}
                    placeholder="e.g., Independent Learner"
                  />
                </div>
              </div>

              <div className="field-group">
                <label htmlFor="admin-ind-password">Initial Password (Optional)</label>
                <input
                  id="admin-ind-password"
                  type="password"
                  className="field-control"
                  value={indPassword}
                  onChange={(e) => setIndPassword(e.target.value)}
                  placeholder="Auto-generates per student if blank (min 6 chars)"
                  autoComplete="new-password"
                />
              </div>

              {indFeedback && (
                <p role="status" className={indFeedback.ok ? 'alert-inline-pass' : 'alert-inline-error'}>
                  {indFeedback.text}
                </p>
              )}

              <div className="row-wrap" style={{ gap: '8px' }}>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={indBusy || !onAllocateIndividualStudents}
                >
                  {indBusy ? 'Creating...' : 'Create Individual Student IDs'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    playSound('click');
                    setIndCreateOpen(false);
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>

            {receipts.length > 0 && (
              <div className="provisioning-receipt" role="status">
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
                        {item.assignedTeacherId ? ` -> ${item.assignedTeacherId}` : ' · Direct to Admin'}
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
        )}

        <TeacherStudentReportsPanel
          state={state}
          session={session}
          scope="individual"
          hideHeaderTitle
          avatarsByAccessId={avatarsByAccessId}
          searchQuery={searchQuery}
          onSendTeacherMessage={onSendTeacherMessage ?? (() => undefined)}
          onSendTeacherAnnouncement={onSendTeacherAnnouncement ?? (() => 0)}
          onRemoveTeacherMessage={onRemoveTeacherMessage ?? (() => undefined)}
          onResetStudentPassword={onResetPassword}
          onUpdateStudentLabel={onUpdateLabel}
          onRevokeStudent={onRevokeCredential}
        />
      </div>
    );
  }

  // ---- QUESTION AUTHORING / BANK TABS ----
  if (adminTab !== 'provisioning') {
    return (
      <div className="stack-lg">
        <TeacherStudio
          mode="admin"
          state={state}
          session={session}
          activeTab={adminTab}
          searchQuery={searchQuery}
          onChangeTab={(next: TeacherTab) => {
            if (
              next === 'questions' ||
              next === 'distribute' ||
              next === 'author' ||
              next === 'upload' ||
              next === 'bank'
            ) {
              setAdminTab(next);
            }
          }}
          onAddQuestions={onAddQuestions ?? (() => undefined)}
          onUpdateQuestion={onUpdateQuestion ?? (() => undefined)}
          onDeleteQuestion={onDeleteQuestion ?? (() => undefined)}
          onUpsertTopicMaterial={onUpsertTopicMaterial ?? (() => undefined)}
          onAddTopicQuestionSet={onAddTopicQuestionSet ?? (() => undefined)}
          onPublishAssignment={onPublishAssignment ?? (() => undefined)}
          onPublishAssignmentResults={onPublishAssignmentResults}
          onDeleteAssignment={onDeleteAssignment ?? (() => undefined)}
          onUpdateAssignmentDueDate={onUpdateAssignmentDueDate ?? (() => undefined)}
          onUpsertProgressionDeadline={onUpsertProgressionDeadline ?? (() => undefined)}
          onRemoveProgressionDeadline={onRemoveProgressionDeadline ?? (() => undefined)}
          onAddWritingPrompt={onAddWritingPrompt ?? (() => undefined)}
          onRemoveWritingPrompt={onRemoveWritingPrompt ?? (() => undefined)}
          onReviewWritingSubmission={() => undefined}
          onAddSpeakingParagraph={onAddSpeakingParagraph ?? (() => undefined)}
          onRemoveSpeakingParagraph={onRemoveSpeakingParagraph ?? (() => undefined)}
          onReviewSpeakingAttempt={() => undefined}
          onSendTeacherMessage={onSendTeacherMessage ?? (() => undefined)}
          onSendTeacherAnnouncement={onSendTeacherAnnouncement ?? (() => 0)}
          onRemoveTeacherMessage={onRemoveTeacherMessage ?? (() => undefined)}
        />
      </div>
    );
  }

  // ---- ORGANIZED PROVISIONING CONSOLE ----
  return (
    <div className="stack-lg">
      <div className="page-header-row">
        <div className="page-title-block">
          <h1>Admin Provisioning Console</h1>
        </div>
        <div className="row-wrap" style={{ gap: '8px' }}>
          <button
            type="button"
            className={`btn btn-sm ${provisionView === 'directory' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              playSound('select');
              setProvisionView('directory');
            }}
          >
            Directory ({institutes.length})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${provisionView === 'create' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              playSound('select');
              setProvisionView('create');
            }}
          >
            + Create Accounts
          </button>
        </div>
      </div>

      {/* Compact 4-card KPI strip (click to jump cleanly between Provisioning & Individual Students) */}
      <section className="skill-analytics-strip" aria-label="Provisioning summary">
        <button
          type="button"
          className="bento-card admin-kpi-btn"
          onClick={() => {
            playSound('select');
            setProvisionView('directory');
            setDirectoryInstFilter('all');
          }}
        >
          <span className="kpi-label">Institutes</span>
          <span className="kpi-value">{institutes.length}</span>
          <span className="muted-copy" style={{ fontSize: '0.82rem' }}>
            {institutes.reduce((acc, i) => acc + i.purchasedTeacherSeats, 0)} teacher seats purchased
          </span>
        </button>
        <button
          type="button"
          className="bento-card admin-kpi-btn"
          onClick={() => {
            playSound('select');
            setProvisionView('directory');
          }}
        >
          <span className="kpi-label">Teachers</span>
          <span className="kpi-value">{teachers.length}</span>
          <span className="muted-copy" style={{ fontSize: '0.82rem' }}>
            TCH-INSTITUTE-TEACHER
          </span>
        </button>
        <button
          type="button"
          className="bento-card admin-kpi-btn"
          onClick={() => {
            playSound('select');
            setProvisionView('directory');
          }}
        >
          <span className="kpi-label">Class Students</span>
          <span className="kpi-value">{classStudents.length}</span>
          <span className="muted-copy" style={{ fontSize: '0.82rem' }}>
            Assigned to Teacher IDs
          </span>
        </button>
        <button
          type="button"
          className="bento-card admin-kpi-btn"
          onClick={() => {
            playSound('click');
            setAdminTab('individual');
          }}
        >
          <span className="kpi-label">Individual Students</span>
          <span className="kpi-value">{individualStudents.length}</span>
          <span className="muted-copy" style={{ fontSize: '0.82rem' }}>
            Open Individual Students tab
          </span>
        </button>
      </section>

      {provisionView === 'create' ? (
        <section className="panel-card stack-md" aria-label="Create accounts workspace">
          {/* Focused account creation picker for institutes, teachers & assigned class students */}
          <div className="row-wrap" style={{ gap: '8px' }} role="tablist" aria-label="Account creation workflows">
            {([
              { id: 'teacher', label: 'Issue Teacher ID' },
              { id: 'class-students', label: 'Class Students' },
              { id: 'institute', label: 'Register Institute' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={createForm === tab.id}
                className={`btn btn-sm ${createForm === tab.id ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  playSound('select');
                  setCreateForm(tab.id);
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {createForm === 'institute' && (
            <form onSubmit={handleRegisterInstituteSubmit} className="stack-sm">
              <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                <ClassroomIcon size={18} />
                <h2 id="register-institute-heading" style={{ margin: 0 }}>Register Purchasing Institute</h2>
              </div>
              <p className="muted-copy" style={{ fontSize: '0.86rem', margin: 0 }}>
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
          )}

          {createForm === 'teacher' && (
            <form onSubmit={handleIssueTeacherSubmit} className="stack-sm">
              <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                <KeyIcon size={18} />
                <h2 id="issue-teacher-heading" style={{ margin: 0 }}>Issue Teacher ID</h2>
              </div>
              <p className="muted-copy" style={{ fontSize: '0.86rem', margin: 0 }}>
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
          )}

          {createForm === 'class-students' && (
            <form onSubmit={handleAllocateStudentsSubmit} className="stack-sm">
              <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                <StudentsIcon size={18} />
                <h2 id="allocate-students-heading" style={{ margin: 0 }}>Allocate Class Student IDs</h2>
              </div>
              <p className="muted-copy" style={{ fontSize: '0.86rem', margin: 0 }}>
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
          )}

          {receipts.length > 0 && (
            <div className="provisioning-receipt" role="status">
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
                      {item.assignedTeacherId ? ` -> ${item.assignedTeacherId}` : ' · Direct to Admin'}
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
      ) : (
        <div className="stack-md">
          {directoryNotice && (
            <p role="status" className={directoryNotice.ok ? 'alert-inline-pass' : 'alert-inline-error'}>
              {directoryNotice.text}
            </p>
          )}

          {/* Unified filter, navigation, sort & pagination toolbar (Institutes, Teachers & Assigned Students only) */}
          <section className="panel-card admin-toolbar-card" aria-label="Directory navigation and filters">
            <div className="admin-toolbar-row">
              <label className="visually-hidden" htmlFor="admin-dir-search">
                Search teachers and assigned students by ID or name
              </label>
              <input
                id="admin-dir-search"
                type="search"
                className="field-control admin-search-input"
                value={directorySearch}
                onChange={(e) => {
                  setDirectorySearch(e.target.value);
                  setTeacherPageById({});
                }}
                placeholder="Search teacher or class student ID / name..."
                autoComplete="off"
              />

              <label className="filter-pill-wrap" htmlFor="admin-dir-inst-filter">
                <span className="filter-pill-prefix">Institute:</span>
                <select
                  id="admin-dir-inst-filter"
                  className="filter-pill-select"
                  value={directoryInstFilter}
                  onChange={(e) => {
                    setDirectoryInstFilter(e.target.value);
                    setDirectoryTeacherFilter('all');
                    setTeacherPageById({});
                  }}
                >
                  <option value="all">All ({institutes.length})</option>
                  {institutes.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.id} · {inst.name}
                    </option>
                  ))}
                </select>
              </label>

              {teacherOptions.length > 0 && (
                <label className="filter-pill-wrap" htmlFor="admin-dir-teacher-filter">
                  <span className="filter-pill-prefix">Teacher:</span>
                  <select
                    id="admin-dir-teacher-filter"
                    className="filter-pill-select"
                    value={effectiveTeacherFilter}
                    onChange={(e) => {
                      setDirectoryTeacherFilter(e.target.value);
                      setTeacherPageById({});
                    }}
                  >
                    <option value="all">All ({teacherOptions.length})</option>
                    {teacherOptions.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.id} · {t.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="filter-pill-wrap" htmlFor="admin-dir-account-filter">
                <span className="filter-pill-prefix">Type:</span>
                <select
                  id="admin-dir-account-filter"
                  className="filter-pill-select"
                  value={directoryAccountFilter}
                  onChange={(e) => {
                    setDirectoryAccountFilter(e.target.value as DirectoryAccountFilter);
                    setTeacherPageById({});
                  }}
                >
                  <option value="all">All Accounts</option>
                  <option value="standard">Standard</option>
                  <option value="demo">Demo Only</option>
                </select>
              </label>

              <label className="filter-pill-wrap" htmlFor="admin-dir-sort">
                <span className="filter-pill-prefix">Sort:</span>
                <select
                  id="admin-dir-sort"
                  className="filter-pill-select"
                  value={directorySort}
                  onChange={(e) => {
                    setDirectorySort(e.target.value as DirectorySortOption);
                    setTeacherPageById({});
                  }}
                >
                  <option value="id-asc">ID (Low to High)</option>
                  <option value="id-desc">ID (High to Low)</option>
                  <option value="name-asc">Name (A-Z)</option>
                </select>
              </label>

              <label className="filter-pill-wrap" htmlFor="admin-dir-pagesize">
                <span className="filter-pill-prefix">Show:</span>
                <select
                  id="admin-dir-pagesize"
                  className="filter-pill-select"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setTeacherPageById({});
                  }}
                >
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <option key={size} value={size}>
                      {size} / page
                    </option>
                  ))}
                </select>
              </label>

              {hasActiveDirectoryFilters && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    playSound('click');
                    clearDirectoryFilters();
                  }}
                >
                  Reset
                </button>
              )}
            </div>
          </section>

          {/* Institutes & Teacher-to-Student Directory (nested dropdowns: Institutes -> Teachers -> Students) */}
          <section className="panel-card stack-sm" aria-labelledby="directory-heading">
              <div className="section-header-row" style={{ marginBottom: '4px' }}>
                <div>
                  <h2 id="directory-heading">Institutes &amp; Teacher Rosters</h2>
                  <p className="muted-copy" style={{ fontSize: '0.84rem' }}>
                    Open All Institutes, expand Teachers inside an institute, then open Students next to any teacher.
                  </p>
                </div>
                {teacherOptions.length > 0 && (
                  <div className="row-wrap" style={{ gap: '6px' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        playSound('click');
                        setAllInstitutesOpen(true);
                        const nextInsts: Record<string, boolean> = {};
                        for (const inst of visibleInstitutes) nextInsts[inst.id] = true;
                        setExpandedInstIds(nextInsts);
                        setAllTeachersExpanded(true);
                      }}
                    >
                      Expand All Teachers
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        playSound('click');
                        setAllTeachersExpanded(false);
                        setExpandedInstIds({});
                        setAllInstitutesOpen(false);
                      }}
                    >
                      Collapse All
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                aria-expanded={isAllInstitutesOpen}
                aria-label={`All Institutes (${visibleInstitutes.length})`}
                onClick={() => {
                  playSound('click');
                  setAllInstitutesOpen(!isAllInstitutesOpen);
                }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  padding: '14px 16px',
                  borderRadius: 'var(--radius-tile)',
                  border: `1px solid ${isAllInstitutesOpen ? 'var(--accent-lime)' : 'var(--border-control)'}`,
                  background: 'var(--bg-card-hover)',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <div className="row-wrap" style={{ gap: '10px', alignItems: 'center' }}>
                  <span className={`admin-chevron ${isAllInstitutesOpen ? 'is-open' : ''}`} aria-hidden="true">
                    <ChevronDownIcon size={16} />
                  </span>
                  <strong style={{ fontSize: '1.05rem' }}>
                    All Institutes ({visibleInstitutes.length})
                  </strong>
                  <span className="status-tag status-tag-neutral">
                    {teachers.length} Teachers · {classStudents.length} Students
                  </span>
                </div>
                <span className="admin-collapse-btn">
                  <span>{isAllInstitutesOpen ? 'Hide Institutes' : 'Show Institutes'}</span>
                </span>
              </button>

              {isAllInstitutesOpen && (visibleInstitutes.length === 0 ? (
                <div className="empty-state-box">
                  <h3>No Institutes Match Current Filter</h3>
                  <p className="muted-copy">Register an institute or clear your search query.</p>
                </div>
              ) : (
                <div className="stack-md">
                  {visibleInstitutes.map((inst) => {
                    const instTeachers = teachers
                      .filter((t) => {
                        if (t.instituteId !== inst.id) return false;
                        if (effectiveTeacherFilter !== 'all' && t.id !== effectiveTeacherFilter) {
                          return false;
                        }
                        if (!normalizedQuery) return true;
                        if (`${t.id} ${t.label}`.toLowerCase().includes(normalizedQuery)) return true;
                        return getStudentsForTeacher(state.accessIds, t.id).some((s) =>
                          `${s.id} ${s.label}`.toLowerCase().includes(normalizedQuery),
                        );
                      })
                      .sort((a, b) => compareByOption(a, b, directorySort));
                    const instStudents = classStudents.filter((s) => s.instituteId === inst.id);
                    const totalInstTeachers = teachers.filter((t) => t.instituteId === inst.id).length;
                    const expanded = isInstExpanded(inst.id);
                    return (
                      <article key={inst.id} className="admin-inst-card">
                        <div
                          className="admin-inst-head"
                          style={{ cursor: 'default' }}
                        >
                          <div>
                            {renamingInstId === inst.id ? (
                              <form
                                className="row-wrap"
                                style={{ gap: '6px', alignItems: 'center' }}
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  const clean = instRenameDraft.trim();
                                  if (!clean) return;
                                  onRenameInstitute?.(inst.id, clean);
                                  setRenamingInstId(null);
                                  setInstRenameDraft('');
                                  playSound('success');
                                }}
                              >
                                <input
                                  type="text"
                                  className="field-control"
                                  aria-label={`Rename institute ${inst.id}`}
                                  value={instRenameDraft}
                                  onChange={(e) => setInstRenameDraft(e.target.value)}
                                  style={{ minBlockSize: '34px', maxWidth: '280px' }}
                                  autoFocus
                                />
                                <button type="submit" className="btn btn-primary btn-sm">
                                  Save Name
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => {
                                    setRenamingInstId(null);
                                    setInstRenameDraft('');
                                  }}
                                >
                                  Cancel
                                </button>
                              </form>
                            ) : (
                              <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                                <h3 style={{ fontSize: '1.08rem', margin: 0 }}>
                                  {inst.name}{' '}
                                  <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-lime-text)' }}>
                                    ({inst.id})
                                  </span>
                                </h3>
                                {onRenameInstitute && (
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => {
                                      playSound('click');
                                      setRenamingInstId(inst.id);
                                      setInstRenameDraft(inst.name);
                                    }}
                                  >
                                    Edit Name
                                  </button>
                                )}
                              </div>
                            )}
                            <p className="muted-copy" style={{ fontSize: '0.82rem', margin: '2px 0 0' }}>
                              Teachers: {totalInstTeachers}/{inst.purchasedTeacherSeats} · Students: {instStudents.length}/{inst.purchasedStudentSeats}
                            </p>
                          </div>
                          <button
                            type="button"
                            className={`btn btn-sm ${expanded ? 'btn-primary' : 'btn-secondary'}`}
                            aria-expanded={expanded}
                            onClick={() => {
                              playSound('click');
                              toggleInstExpanded(inst.id);
                            }}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}
                          >
                            <span>Teachers ({instTeachers.length})</span>
                            <span className={`admin-chevron ${expanded ? 'is-open' : ''}`} aria-hidden="true">
                              <ChevronDownIcon size={13} />
                            </span>
                          </button>
                        </div>

                        {expanded && (
                          instTeachers.length === 0 ? (
                            <p className="muted-copy" style={{ fontSize: '0.84rem', margin: 0 }}>
                              No teachers match the current filter in this institute.
                            </p>
                          ) : (
                            <div className="stack-sm">
                              {instTeachers.map((teacher) => {
                                const allAssigned = getStudentsForTeacher(state.accessIds, teacher.id);
                                const teacherMatchesQuery =
                                  !normalizedQuery ||
                                  `${teacher.id} ${teacher.label}`.toLowerCase().includes(normalizedQuery);
                                const filteredAssigned = allAssigned
                                  .filter((stu) => {
                                    if (!matchesAccountFilter(stu.isDemo)) return false;
                                    if (!normalizedQuery || teacherMatchesQuery) return true;
                                    return `${stu.id} ${stu.label}`.toLowerCase().includes(normalizedQuery);
                                  })
                                  .sort((a, b) => compareByOption(a, b, directorySort));
                                const usage = getTeacherSeatUsage(state.accessIds, teacher.id);
                                const tExpanded = isTeacherExpanded(teacher.id);
                                const tTotalPages = Math.max(1, Math.ceil(filteredAssigned.length / pageSize));
                                const tPage = Math.min(Math.max(1, teacherPageById[teacher.id] ?? 1), tTotalPages);
                                const tPagedStudents = filteredAssigned.slice(
                                  (tPage - 1) * pageSize,
                                  tPage * pageSize,
                                );

                                return (
                                  <div key={teacher.id} className="admin-teacher-card">
                                    <div className="admin-teacher-head">
                                      <div className="row-wrap" style={{ gap: '8px', alignItems: 'center', minWidth: 0 }}>
                                        <strong className="admin-dir-id">{teacher.id}</strong>
                                        <span className="status-tag status-tag-passed">Teacher</span>
                                        <span className="admin-teacher-label">{teacher.label}</span>
                                        <span className="meta-label" style={{ fontSize: '0.75rem' }}>
                                          {filteredAssigned.length === allAssigned.length
                                            ? `Seats: ${usage.used}/${usage.limit}`
                                            : `${filteredAssigned.length} shown (${usage.used}/${usage.limit})`}
                                        </span>
                                      </div>
                                      <div className="admin-dir-actions">
                                        <button
                                          type="button"
                                          className={`btn btn-sm ${tExpanded ? 'btn-primary' : 'btn-secondary'}`}
                                          aria-expanded={tExpanded}
                                          onClick={() => {
                                            playSound('click');
                                            toggleTeacherExpanded(teacher.id);
                                          }}
                                          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}
                                        >
                                          <span>Students ({filteredAssigned.length})</span>
                                          <span className={`admin-chevron ${tExpanded ? 'is-open' : ''}`} aria-hidden="true">
                                            <ChevronDownIcon size={13} />
                                          </span>
                                        </button>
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

                                    {renderInlineAccountEditors(teacher.id)}

                                    {tExpanded && (
                                      filteredAssigned.length === 0 ? (
                                        <p className="muted-copy" style={{ fontSize: '0.82rem', margin: 0 }}>
                                          No assigned students match the current filter.
                                        </p>
                                      ) : (
                                        <>
                                          <ul
                                            className="admin-dir-list"
                                            aria-label={`Students assigned to ${teacher.id}`}
                                          >
                                            {tPagedStudents.map((stu) => (
                                              <li key={stu.id} className="admin-dir-row">
                                                <div className="admin-dir-row-main">
                                                  <div className="admin-dir-identity">
                                                    <strong className="admin-dir-id">{stu.id}</strong>
                                                    <span className="status-tag status-tag-neutral">Student</span>
                                                    <span className="admin-dir-name">
                                                      {stu.label}
                                                      {stu.isDemo ? ' (Demo)' : ''}
                                                    </span>
                                                  </div>
                                                  <div className="admin-dir-actions">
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
                                                {renderInlineAccountEditors(stu.id)}
                                              </li>
                                            ))}
                                          </ul>
                                          {renderPaginationBar({
                                            idPrefix: `admin-tch-${teacher.id}`,
                                            total: filteredAssigned.length,
                                            page: tPage,
                                            onChangePage: (next) =>
                                              setTeacherPageById((prev) => ({
                                                ...prev,
                                                [teacher.id]: next,
                                              })),
                                          })}
                                        </>
                                      )
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )
                        )}
                      </article>
                    );
                  })}
                </div>
              ))}
            </section>
        </div>
      )}
    </div>
  );
}
