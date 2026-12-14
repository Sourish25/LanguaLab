import type { AppRole, StudentTab, ThemePreference } from '../types/domain';
import { BellIcon, BrandSealIcon, ClassroomIcon, MistakeIcon, ShieldIcon } from './Icons';

interface HeaderNavProps {
  role: AppRole;
  activeTab: StudentTab;
  unresolvedMistakeCount: number;
  reminderCount: number;
  isTesting: boolean;
  themePreference: ThemePreference;
  onChangeRole: (role: AppRole) => void;
  onSelectTab: (tab: StudentTab) => void;
  onOpenReminders: () => void;
  onChangeTheme: (next: ThemePreference) => void;
}

export function HeaderNav({
  role,
  activeTab,
  unresolvedMistakeCount,
  reminderCount,
  isTesting,
  themePreference,
  onChangeRole,
  onSelectTab,
  onOpenReminders,
  onChangeTheme,
}: HeaderNavProps) {
  return (
    <header className="top-header">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>
      <div className="header-inner">
        <div className="brand-lockup">
          <div className="brand-mark">
            <BrandSealIcon size={20} />
          </div>
          <div>
            <span className="brand-title">LanguaLab</span>
            <span className="brand-sub">Proficiency &amp; Mistake Clearance</span>
          </div>
        </div>

        {role === 'student' && !isTesting && (
          <nav className="nav-tabs" aria-label="Student workspace">
            <button
              type="button"
              className="nav-tab-btn"
              aria-current={activeTab === 'home' ? 'page' : undefined}
              onClick={() => onSelectTab('home')}
            >
              Home
            </button>
            <button
              type="button"
              className="nav-tab-btn"
              aria-current={activeTab === 'mistakes' ? 'page' : undefined}
              onClick={() => onSelectTab('mistakes')}
            >
              <MistakeIcon size={16} />
              <span>Mistakes</span>
              <span
                className={`count-chip ${unresolvedMistakeCount === 0 ? 'count-chip-clear' : ''}`}
                aria-label={`${unresolvedMistakeCount} pending mistakes`}
              >
                {unresolvedMistakeCount}
              </span>
            </button>
            <button
              type="button"
              className="nav-tab-btn"
              aria-current={activeTab === 'assessments' ? 'page' : undefined}
              onClick={() => onSelectTab('assessments')}
            >
              Assessments
            </button>
          </nav>
        )}

        <div className="header-controls">
          <span className="shield-note" title="Copy and paste actions are blocked during student sessions">
            <ShieldIcon size={15} />
            <span>{role === 'student' ? 'Copy-Paste Blocked' : 'Teacher Mode'}</span>
          </span>

          {role === 'student' && (
            <button
              type="button"
              className="icon-action-btn"
              onClick={onOpenReminders}
              aria-label={`Open mistake reminders (${reminderCount} active)`}
            >
              <BellIcon size={17} />
              <span>Reminders</span>
              {reminderCount > 0 && <span className="count-chip">{reminderCount}</span>}
            </button>
          )}

          {!isTesting && (
            <div className="role-switch" role="group" aria-label="Workspace mode">
              <button
                type="button"
                className="role-switch-btn"
                aria-pressed={role === 'student'}
                onClick={() => onChangeRole('student')}
              >
                Student
              </button>
              <button
                type="button"
                className="role-switch-btn"
                aria-pressed={role === 'teacher'}
                onClick={() => onChangeRole('teacher')}
              >
                <ClassroomIcon size={14} /> Teacher
              </button>
            </div>
          )}

          <label className="visually-hidden" htmlFor="theme-select">
            Color theme
          </label>
          <select
            id="theme-select"
            className="field-control"
            style={{ paddingBlock: '0.35rem', fontSize: '0.85rem' }}
            value={themePreference}
            onChange={(e) => onChangeTheme(e.target.value as ThemePreference)}
          >
            <option value="system">Theme: System</option>
            <option value="light">Theme: Light</option>
            <option value="dark">Theme: Dark</option>
          </select>
        </div>
      </div>
    </header>
  );
}
