import type { AppRole, StudentTab, TeacherTab } from '../types/domain';
import {
  AssessmentsIcon,
  BankIcon,
  BellIcon,
  DistributeIcon,
  EditIcon,
  HomeIcon,
  MistakeIcon,
  PlusIcon,
  SpeakingIcon,
  StudentsIcon,
  UploadIcon,
  WritingIcon,
} from './Icons';

export interface WorkspaceRailProps {
  role: AppRole;
  studentTab: StudentTab;
  teacherTab: TeacherTab;
  isTesting: boolean;
  onSelectStudentTab: (tab: StudentTab) => void;
  onSelectTeacherTab: (tab: TeacherTab) => void;
  onOpenReminders: () => void;
  onQuickAction: () => void;
}

export function WorkspaceRail({
  role,
  studentTab,
  teacherTab,
  isTesting,
  onSelectStudentTab,
  onSelectTeacherTab,
  onOpenReminders,
  onQuickAction,
}: WorkspaceRailProps) {
  return (
    <aside className="workspace-rail" aria-label="Workspace quick navigation">
      <div className="rail-stack">
        {role === 'student' ? (
          <>
            <button
              type="button"
              className="rail-icon-btn"
              disabled={isTesting}
              aria-pressed={!isTesting && studentTab === 'home'}
              aria-label="Skill Lab"
              title="Skill Lab"
              onClick={() => onSelectStudentTab('home')}
            >
              <HomeIcon size={18} />
            </button>
            <button
              type="button"
              className="rail-icon-btn"
              disabled={isTesting}
              aria-pressed={!isTesting && studentTab === 'assessments'}
              aria-label="3-Section Tests"
              title="3-Section Tests"
              onClick={() => onSelectStudentTab('assessments')}
            >
              <AssessmentsIcon size={18} />
            </button>
            <button
              type="button"
              className="rail-icon-btn"
              disabled={isTesting}
              aria-pressed={!isTesting && studentTab === 'mistakes'}
              aria-label="Mistake Vault"
              title="Mistake Vault"
              onClick={() => onSelectStudentTab('mistakes')}
            >
              <MistakeIcon size={18} />
            </button>
            <button
              type="button"
              className="rail-icon-btn"
              disabled={isTesting}
              aria-pressed={!isTesting && studentTab === 'writing'}
              aria-label="Writing Practice"
              title="Writing Practice"
              onClick={() => onSelectStudentTab('writing')}
            >
              <WritingIcon size={18} />
            </button>
            <button
              type="button"
              className="rail-icon-btn"
              disabled={isTesting}
              aria-pressed={!isTesting && studentTab === 'speaking'}
              aria-label="Speaking Practice"
              title="Speaking Practice"
              onClick={() => onSelectStudentTab('speaking')}
            >
              <SpeakingIcon size={18} />
            </button>
            <button
              type="button"
              className="rail-icon-btn"
              disabled={isTesting}
              aria-pressed={false}
              aria-label="Open Reminders"
              title="Open Reminders"
              onClick={onOpenReminders}
            >
              <BellIcon size={18} />
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="rail-icon-btn"
              disabled={isTesting}
              aria-pressed={!isTesting && teacherTab === 'distribute'}
              aria-label="3-Section Distribution"
              title="3-Section Distribution"
              onClick={() => onSelectTeacherTab('distribute')}
            >
              <DistributeIcon size={18} />
            </button>
            <button
              type="button"
              className="rail-icon-btn"
              disabled={isTesting}
              aria-pressed={!isTesting && teacherTab === 'author'}
              aria-label="Set Question"
              title="Set Question"
              onClick={() => onSelectTeacherTab('author')}
            >
              <EditIcon size={18} />
            </button>
            <button
              type="button"
              className="rail-icon-btn"
              disabled={isTesting}
              aria-pressed={!isTesting && teacherTab === 'upload'}
              aria-label="Bulk Upload"
              title="Bulk Upload"
              onClick={() => onSelectTeacherTab('upload')}
            >
              <UploadIcon size={18} />
            </button>
            <button
              type="button"
              className="rail-icon-btn"
              disabled={isTesting}
              aria-pressed={!isTesting && teacherTab === 'bank'}
              aria-label="Question Bank"
              title="Question Bank"
              onClick={() => onSelectTeacherTab('bank')}
            >
              <BankIcon size={18} />
            </button>
            <button
              type="button"
              className="rail-icon-btn"
              disabled={isTesting}
              aria-pressed={!isTesting && teacherTab === 'writing'}
              aria-label="Writing Topics"
              title="Writing Topics"
              onClick={() => onSelectTeacherTab('writing')}
            >
              <WritingIcon size={18} />
            </button>
            <button
              type="button"
              className="rail-icon-btn"
              disabled={isTesting}
              aria-pressed={!isTesting && teacherTab === 'speaking'}
              aria-label="Speaking Paragraphs"
              title="Speaking Paragraphs"
              onClick={() => onSelectTeacherTab('speaking')}
            >
              <SpeakingIcon size={18} />
            </button>
            <button
              type="button"
              className="rail-icon-btn"
              disabled={isTesting}
              aria-pressed={!isTesting && teacherTab === 'students'}
              aria-label="Student Reports & Remarks"
              title="Student Reports & Remarks"
              onClick={() => onSelectTeacherTab('students')}
            >
              <StudentsIcon size={18} />
            </button>
          </>
        )}
      </div>

      <button
        type="button"
        className="rail-plus-btn"
        disabled={isTesting}
        aria-label={role === 'student' ? 'Build Custom 3-Section Test' : 'Add New Question'}
        title={role === 'student' ? 'Build Custom 3-Section Test' : 'Add New Question'}
        onClick={onQuickAction}
      >
        <PlusIcon size={19} />
      </button>
    </aside>
  );
}
