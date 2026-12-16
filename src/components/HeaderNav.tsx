import { useEffect, useRef, useState } from 'react';
import type { StudentTab, TeacherTab, UserSession } from '../types/domain';
import {
  AssessmentsIcon,
  BankIcon,
  BrandSealIcon,
  DistributeIcon,
  EditIcon,
  HomeIcon,
  MistakeIcon,
  SearchIcon,
  SignOutIcon,
  SpeakingIcon,
  StudentsIcon,
  UploadIcon,
  WritingIcon,
} from './Icons';

export interface HeaderNavProps {
  session: UserSession;
  studentTab: StudentTab;
  teacherTab: TeacherTab;
  unresolvedMistakeCount: number;
  reminderCount: number;
  teacherBankCount: number;
  studentAttemptCount?: number;
  writingPromptCount?: number;
  speakingParagraphCount?: number;
  isTesting: boolean;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onSelectStudentTab: (tab: StudentTab) => void;
  onSelectTeacherTab: (tab: TeacherTab) => void;
  onOpenReminders: () => void;
  onExitTest: () => void;
  onSignOut: () => void;
}

function getInitials(displayName: string): string {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'LL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function HeaderNav({
  session,
  studentTab,
  teacherTab,
  unresolvedMistakeCount,
  reminderCount,
  teacherBankCount,
  studentAttemptCount = 0,
  writingPromptCount = 0,
  speakingParagraphCount = 0,
  isTesting,
  searchQuery,
  onSearchChange,
  onSelectStudentTab,
  onSelectTeacherTab,
  onOpenReminders,
  onExitTest,
  onSignOut,
}: HeaderNavProps) {
  const [searchOpen, setSearchOpen] = useState(Boolean(searchQuery));
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchToggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (searchOpen && !isTesting) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen, isTesting]);

  const handleBrandClick = () => {
    if (isTesting) {
      onExitTest();
      return;
    }
    if (session.role === 'student') {
      onSelectStudentTab('home');
    } else {
      onSelectTeacherTab('distribute');
    }
  };

  const initials = getInitials(session.displayName);

  return (
    <header className="top-header">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <div className="header-inner">
        <div className="header-left-cluster">
          <button
            type="button"
            className="brand-disc"
            onClick={handleBrandClick}
            aria-label={isTesting ? 'Exit active session and return to workspace' : 'Return to LanguaLab home'}
          >
            <BrandSealIcon size={22} />
          </button>

          {isTesting ? (
            <div className="testing-session-pill" role="status">
              <span>Assessment Session Active</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onExitTest}
              >
                Exit Test
              </button>
            </div>
          ) : (
            <>
              {session.role === 'student' ? (
                <nav className="nav-tabs" aria-label="Student workspace">
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={studentTab === 'home' ? 'page' : undefined}
                    onClick={() => onSelectStudentTab('home')}
                  >
                    <HomeIcon size={16} />
                    <span>Home</span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={studentTab === 'mistakes' ? 'page' : undefined}
                    onClick={() => onSelectStudentTab('mistakes')}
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
                    aria-current={studentTab === 'assessments' ? 'page' : undefined}
                    onClick={() => onSelectStudentTab('assessments')}
                  >
                    <AssessmentsIcon size={16} />
                    <span>Assessments</span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={studentTab === 'writing' ? 'page' : undefined}
                    onClick={() => onSelectStudentTab('writing')}
                  >
                    <WritingIcon size={16} />
                    <span>Writing</span>
                    <span
                      className="count-chip count-chip-neutral"
                      aria-label={`${writingPromptCount} writing topics`}
                    >
                      {writingPromptCount}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={studentTab === 'speaking' ? 'page' : undefined}
                    onClick={() => onSelectStudentTab('speaking')}
                  >
                    <SpeakingIcon size={16} />
                    <span>Speaking</span>
                    <span
                      className="count-chip count-chip-neutral"
                      aria-label={`${speakingParagraphCount} speaking paragraphs`}
                    >
                      {speakingParagraphCount}
                    </span>
                  </button>
                </nav>
              ) : (
                <nav className="nav-tabs" aria-label="Teacher workspace">
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={teacherTab === 'distribute' ? 'page' : undefined}
                    onClick={() => onSelectTeacherTab('distribute')}
                  >
                    <DistributeIcon size={16} />
                    <span>Distribute</span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={teacherTab === 'author' ? 'page' : undefined}
                    onClick={() => onSelectTeacherTab('author')}
                  >
                    <EditIcon size={16} />
                    <span>Set Question</span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={teacherTab === 'upload' ? 'page' : undefined}
                    onClick={() => onSelectTeacherTab('upload')}
                  >
                    <UploadIcon size={16} />
                    <span>Bulk Upload</span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={teacherTab === 'bank' ? 'page' : undefined}
                    onClick={() => onSelectTeacherTab('bank')}
                  >
                    <BankIcon size={16} />
                    <span>Bank</span>
                    <span
                      className="count-chip count-chip-neutral"
                      aria-label={`${teacherBankCount} bank questions`}
                    >
                      {teacherBankCount}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={teacherTab === 'writing' ? 'page' : undefined}
                    onClick={() => onSelectTeacherTab('writing')}
                  >
                    <WritingIcon size={16} />
                    <span>Writing</span>
                    <span
                      className="count-chip count-chip-neutral"
                      aria-label={`${writingPromptCount} writing topics`}
                    >
                      {writingPromptCount}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={teacherTab === 'speaking' ? 'page' : undefined}
                    onClick={() => onSelectTeacherTab('speaking')}
                  >
                    <SpeakingIcon size={16} />
                    <span>Speaking</span>
                    <span
                      className="count-chip count-chip-neutral"
                      aria-label={`${speakingParagraphCount} speaking paragraphs`}
                    >
                      {speakingParagraphCount}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={teacherTab === 'students' ? 'page' : undefined}
                    onClick={() => onSelectTeacherTab('students')}
                  >
                    <StudentsIcon size={16} />
                    <span>Students</span>
                    <span
                      className="count-chip count-chip-neutral"
                      aria-label={`${studentAttemptCount} student submissions`}
                    >
                      {studentAttemptCount}
                    </span>
                  </button>
                </nav>
              )}

              <div className={`search-pill-wrap ${searchOpen ? 'is-open' : ''}`}>
                <button
                  ref={searchToggleRef}
                  type="button"
                  className="search-pill-btn"
                  aria-expanded={searchOpen}
                  aria-label={searchOpen ? 'Close workspace search' : 'Search workspace'}
                  onClick={() => {
                    if (searchOpen && !searchQuery) {
                      setSearchOpen(false);
                    } else if (searchOpen) {
                      searchInputRef.current?.focus();
                    } else {
                      setSearchOpen(true);
                    }
                  }}
                >
                  <SearchIcon size={17} />
                </button>
                {searchOpen && (
                  <>
                    <label className="visually-hidden" htmlFor="workspace-search-input">
                      {session.role === 'student'
                        ? 'Filter assessments and mistakes'
                        : 'Filter question bank and assignments'}
                    </label>
                    <input
                      ref={searchInputRef}
                      id="workspace-search-input"
                      type="search"
                      className="search-pill-input"
                      value={searchQuery}
                      placeholder={
                        session.role === 'student'
                          ? 'Filter tests or mistakes...'
                          : 'Filter bank or assignments...'
                      }
                      onChange={(e) => onSearchChange(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.preventDefault();
                          if (searchQuery) {
                            onSearchChange('');
                          } else {
                            setSearchOpen(false);
                            searchToggleRef.current?.focus();
                          }
                        }
                      }}
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        className="search-clear-btn"
                        aria-label="Clear search filter"
                        onClick={() => {
                          onSearchChange('');
                          searchInputRef.current?.focus();
                        }}
                      >
                        Clear
                      </button>
                    )}
                  </>
                )}
              </div>
            </>
          )}
        </div>

        <div className="header-controls">
          <div className="profile-chip">
            <div className="profile-meta">
              <span className="profile-name">{session.displayName}</span>
              <span className="profile-handle">{session.handle}</span>
              {session.accessId && (
                <span className="profile-handle" style={{ fontSize: '0.68rem', opacity: 0.85 }}>
                  {session.accessId}
                </span>
              )}
            </div>

            {session.role === 'student' ? (
              <button
                type="button"
                className="avatar-badge-btn"
                onClick={onOpenReminders}
                aria-label={`Open mistake reminders (${reminderCount} active)`}
              >
                <span aria-hidden="true">{initials}</span>
                <span className={`notif-badge ${reminderCount === 0 ? 'is-zero' : ''}`}>
                  {reminderCount}
                </span>
              </button>
            ) : (
              <button
                type="button"
                className="avatar-badge-btn"
                onClick={() => onSelectTeacherTab('bank')}
                aria-label={`Open question bank (${teacherBankCount} questions)`}
              >
                <span aria-hidden="true">{initials}</span>
                <span className={`notif-badge ${teacherBankCount === 0 ? 'is-zero' : ''}`}>
                  {teacherBankCount}
                </span>
              </button>
            )}
          </div>

          <button type="button" className="signout-btn" onClick={onSignOut}>
            <SignOutIcon size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
