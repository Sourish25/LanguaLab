import { useEffect, useRef, useState } from 'react';
import { playSound } from '../domain/soundFx';
import type { StudentTab, TeacherTab, UserSession } from '../types/domain';
import {
  AssessmentsIcon,
  BankIcon,
  BattleIcon,
  BellIcon,
  BrandSealIcon,
  ClassroomIcon,
  CommentIcon,
  EditIcon,
  HomeIcon,
  MistakeIcon,
  PracticeAgainIcon,
  SearchIcon,
  SignOutIcon,
  StudentsIcon,
  StudyIcon,
  TrophyIcon,
} from './Icons';
import { RankCrown } from './LeaderboardView';

export interface HeaderNavProps {
  session: UserSession;
  studentTab: StudentTab;
  teacherTab?: TeacherTab;
  adminTab?: 'provisioning' | 'individual' | 'questions' | 'distribute' | 'author' | 'upload' | 'bank';
  unresolvedMistakeCount: number;
  reminderCount: number;
  teacherBankCount: number;
  adminBankCount?: number;
  adminIndividualCount?: number;
  teacherStudentCount?: number;
  adminInstituteCount?: number;
  studentLeaderboardRank?: 1 | 2 | 3 | null;
  isTesting: boolean;
  searchQuery: string;
  scrollProgress?: number;
  isScrolled?: boolean;
  onSearchChange: (query: string) => void;
  onSelectStudentTab: (tab: StudentTab) => void;
  onSelectTeacherTab: (tab: TeacherTab) => void;
  onSelectAdminTab?: (tab: 'provisioning' | 'individual' | 'questions' | 'distribute' | 'author' | 'upload' | 'bank') => void;
  onOpenReminders: () => void;
  onOpenProfile?: () => void;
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
  teacherTab = 'home',
  adminTab = 'provisioning',
  unresolvedMistakeCount,
  reminderCount,
  teacherBankCount,
  adminBankCount = 0,
  adminIndividualCount = 0,
  teacherStudentCount,
  studentLeaderboardRank = null,
  isTesting,
  searchQuery,
  scrollProgress = 0,
  isScrolled = false,
  onSearchChange,
  onSelectStudentTab,
  onSelectTeacherTab,
  onSelectAdminTab,
  onOpenReminders,
  onOpenProfile,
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
    playSound('click');
    if (isTesting) {
      onExitTest();
      return;
    }
    if (session.role === 'student') {
      onSelectStudentTab('home');
    } else if (session.role === 'teacher') {
      onSelectTeacherTab('home');
    } else {
      onSearchChange('');
    }
  };

  const initials = getInitials(session.displayName);

  return (
    <header className={`top-header ${isScrolled ? 'is-scrolled' : ''}`}>
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <div className="header-inner">
        <div className="header-left-cluster">
          <button
            type="button"
            className="brand-lockup"
            onClick={handleBrandClick}
            aria-label={isTesting ? 'Exit active session and return to workspace' : 'Return to CLSL home'}
          >
            <span className="brand-disc">
              <BrandSealIcon size={50} variant="disc" />
            </span>
            <span className="brand-text-group">
              <span className="brand-title">CLSL</span>
              <span className="brand-sub">Communication and Life Skills Lab</span>
            </span>
          </button>

          {isTesting ? (
            <div className="testing-session-pill" role="status">
              <span>Assessment Session Active</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  playSound('click');
                  onExitTest();
                }}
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
                    onClick={() => {
                      playSound('click');
                      onSelectStudentTab('home');
                    }}
                  >
                    <HomeIcon size={16} />
                    <span>Home</span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={studentTab === 'mistakes' ? 'page' : undefined}
                    onClick={() => {
                      playSound('click');
                      onSelectStudentTab('mistakes');
                    }}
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
                    aria-current={studentTab === 'practice-again' ? 'page' : undefined}
                    onClick={() => {
                      playSound('click');
                      onSelectStudentTab('practice-again');
                    }}
                  >
                    <PracticeAgainIcon size={16} />
                    <span>Practice Again</span>
                    <span
                      className={`count-chip ${unresolvedMistakeCount === 0 ? 'count-chip-clear' : ''}`}
                      aria-label={`${unresolvedMistakeCount} questions to practice again`}
                    >
                      {unresolvedMistakeCount}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={studentTab === 'assessments' ? 'page' : undefined}
                    onClick={() => {
                      playSound('click');
                      onSelectStudentTab('assessments');
                    }}
                  >
                    <AssessmentsIcon size={16} />
                    <span>Assignments</span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={studentTab === 'study' ? 'page' : undefined}
                    onClick={() => {
                      playSound('click');
                      onSelectStudentTab('study');
                    }}
                  >
                    <StudyIcon size={16} />
                    <span>Study</span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={studentTab === 'live-battle' ? 'page' : undefined}
                    onClick={() => {
                      playSound('click');
                      onSelectStudentTab('live-battle');
                    }}
                  >
                    <BattleIcon size={16} />
                    <span>Live Battle</span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={studentTab === 'leaderboard' ? 'page' : undefined}
                    onClick={() => {
                      playSound('click');
                      onSelectStudentTab('leaderboard');
                    }}
                  >
                    <TrophyIcon size={16} />
                    <span>Leaderboard</span>
                  </button>
                </nav>
              ) : session.role === 'teacher' ? (
                <nav className="nav-tabs" aria-label="Teacher workspace">
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={teacherTab === 'home' ? 'page' : undefined}
                    onClick={() => {
                      playSound('click');
                      onSelectTeacherTab('home');
                    }}
                  >
                    <HomeIcon size={16} />
                    <span>Home</span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={teacherTab === 'questions' || teacherTab === 'author' ? 'page' : undefined}
                    onClick={() => {
                      playSound('click');
                      onSelectTeacherTab('questions');
                    }}
                  >
                    <EditIcon size={16} />
                    <span>Set Questions</span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={teacherTab === 'students' ? 'page' : undefined}
                    onClick={() => {
                      playSound('click');
                      onSelectTeacherTab('students');
                    }}
                  >
                    <StudentsIcon size={16} />
                    <span>Assigned Students</span>
                    {typeof teacherStudentCount === 'number' && (
                      <span
                        className="count-chip count-chip-neutral"
                        aria-label={`${teacherStudentCount} assigned students`}
                      >
                        {teacherStudentCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={teacherTab === 'distribute' ? 'page' : undefined}
                    onClick={() => {
                      playSound('click');
                      onSelectTeacherTab('distribute');
                    }}
                  >
                    <AssessmentsIcon size={16} />
                    <span>Assignment</span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={teacherTab === 'bank' ? 'page' : undefined}
                    onClick={() => {
                      playSound('click');
                      onSelectTeacherTab('bank');
                    }}
                  >
                    <BankIcon size={16} />
                    <span>Question Bank</span>
                    <span
                      className="count-chip count-chip-neutral"
                      aria-label={`${teacherBankCount} questions in bank`}
                    >
                      {teacherBankCount}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={teacherTab === 'leaderboard' ? 'page' : undefined}
                    onClick={() => {
                      playSound('click');
                      onSelectTeacherTab('leaderboard');
                    }}
                  >
                    <TrophyIcon size={16} />
                    <span>Leaderboard</span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={teacherTab === 'community' ? 'page' : undefined}
                    onClick={() => {
                      playSound('click');
                      onSelectTeacherTab('community');
                    }}
                  >
                    <CommentIcon size={16} />
                    <span>Community</span>
                  </button>
                </nav>
              ) : (
                <nav className="nav-tabs" aria-label="Admin workspace">
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={adminTab === 'provisioning' ? 'page' : undefined}
                    onClick={() => {
                      playSound('click');
                      onSelectAdminTab?.('provisioning');
                    }}
                  >
                    <ClassroomIcon size={16} />
                    <span>Provisioning</span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={adminTab === 'individual' ? 'page' : undefined}
                    onClick={() => {
                      playSound('click');
                      onSelectAdminTab?.('individual');
                    }}
                  >
                    <StudentsIcon size={16} />
                    <span>Individual Students</span>
                    <span
                      className="count-chip count-chip-neutral"
                      aria-label={`${adminIndividualCount} individual students`}
                    >
                      {adminIndividualCount}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={adminTab === 'questions' || adminTab === 'author' || adminTab === 'upload' ? 'page' : undefined}
                    onClick={() => {
                      playSound('click');
                      onSelectAdminTab?.('questions');
                    }}
                  >
                    <EditIcon size={16} />
                    <span>Set Questions</span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={adminTab === 'distribute' ? 'page' : undefined}
                    onClick={() => {
                      playSound('click');
                      onSelectAdminTab?.('distribute');
                    }}
                  >
                    <AssessmentsIcon size={16} />
                    <span>Set Assignment</span>
                  </button>
                  <button
                    type="button"
                    className="nav-tab-btn"
                    aria-current={adminTab === 'bank' ? 'page' : undefined}
                    onClick={() => {
                      playSound('click');
                      onSelectAdminTab?.('bank');
                    }}
                  >
                    <BankIcon size={16} />
                    <span>Question Bank</span>
                    <span
                      className="count-chip count-chip-neutral"
                      aria-label={`${adminBankCount} default CLSL questions in bank`}
                    >
                      {adminBankCount}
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
                    playSound('click');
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
                        ? 'Filter assignments and mistakes'
                        : session.role === 'teacher'
                          ? 'Filter question bank and assignments'
                          : 'Filter institutes and accounts'}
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
                          : session.role === 'teacher'
                            ? 'Filter bank or assignments...'
                            : 'Filter institutes or IDs...'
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
          {session.role === 'student' && (
            <button
              type="button"
              className="avatar-badge-btn"
              onClick={() => {
                playSound('click');
                onOpenReminders();
              }}
              aria-label={`Open notifications (${reminderCount} unread)`}
              title={`Teacher notifications (${reminderCount} unread)`}
            >
              <BellIcon size={17} />
              <span className={`notif-badge ${reminderCount === 0 ? 'is-zero' : ''}`}>
                {reminderCount}
              </span>
            </button>
          )}

          <div className="profile-chip">
            <div className="profile-meta">
              <span className="profile-name">{session.displayName}</span>
              {session.accessId && (
                <span className="profile-handle">{session.accessId}</span>
              )}
            </div>

            <button
              type="button"
              className={`avatar-badge-btn${
                session.role === 'student' && studentLeaderboardRank
                  ? ` has-crown is-rank-${studentLeaderboardRank}`
                  : ''
              }`}
              onClick={() => {
                playSound('click');
                onOpenProfile?.();
              }}
              aria-label={
                session.role === 'student'
                  ? studentLeaderboardRank
                    ? `Open student profile (Rank #${studentLeaderboardRank})`
                    : 'Open student profile'
                  : session.role === 'teacher'
                    ? 'Open teacher profile'
                    : 'Open admin profile'
              }
              title={
                session.role === 'student'
                  ? studentLeaderboardRank
                    ? `Student Profile & Password · Rank #${studentLeaderboardRank}`
                    : 'Student Profile & Password'
                  : session.role === 'teacher'
                    ? 'Teacher Profile & Password'
                    : 'Admin Profile & Password'
              }
            >
              {session.role === 'student' && studentLeaderboardRank && (
                <span className="header-avatar-crown" data-testid="header-avatar-crown">
                  <RankCrown rank={studentLeaderboardRank} size="sm" />
                </span>
              )}
              {session.avatarUrl ? (
                <img
                  src={session.avatarUrl}
                  alt=""
                  className="header-avatar-img"
                />
              ) : (
                <span aria-hidden="true">{initials}</span>
              )}
            </button>
          </div>

          <button
            type="button"
            className="signout-btn"
            onClick={() => {
              playSound('signout');
              onSignOut();
            }}
          >
            <SignOutIcon size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      <div className="scroll-progress-track" aria-hidden="true">
        <div
          className="scroll-progress-fill"
          style={{ '--scroll-progress': scrollProgress } as React.CSSProperties}
        />
      </div>
    </header>
  );
}
