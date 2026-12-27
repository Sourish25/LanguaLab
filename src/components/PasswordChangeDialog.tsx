import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { verifyPassword } from '../domain/accessIds';
import { playSound } from '../domain/soundFx';
import { isSupabaseConfigured } from '../lib/supabase';
import { uploadProfileAvatar, verifyCurrentPasswordViaSupabase } from '../lib/supabaseData';
import type { AccessCredential, ActiveSkill, UserSession } from '../types/domain';

export interface StudentTopicOverviewItem {
  skill: ActiveSkill;
  topic: string;
  correctCount: number;
  answeredCount: number;
  mistakeCount: number;
  status: 'mastered' | 'needs-attention';
}

const OVERVIEW_SKILL_LABELS: Record<ActiveSkill, string> = {
  grammar: 'Grammar',
  vocabulary: 'Vocabulary',
  listening: 'Listening',
  reading: 'Reading',
};

const ALLOWED_LOCAL_AVATAR_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);
const ALLOWED_LOCAL_AVATAR_EXT = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

function readValidatedLocalAvatar(file: File): Promise<{ url: string | null; error: string | null }> {
  const mime = file.type.trim().toLowerCase();
  const ext = (file.name.split('.').pop() ?? '').trim().toLowerCase();
  if (!ALLOWED_LOCAL_AVATAR_MIME.has(mime) || (ext && !ALLOWED_LOCAL_AVATAR_EXT.has(ext))) {
    return Promise.resolve({
      url: null,
      error: 'Select a valid image file (PNG, JPG, WebP, or GIF). SVG files are not allowed.',
    });
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return Promise.resolve({
      url: null,
      error: 'Profile picture must be 2 MB or smaller.',
    });
  }
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result.startsWith('data:image/') || result.startsWith('data:image/svg')) {
        resolve({ url: null, error: 'Selected file could not be read as a safe image.' });
        return;
      }
      resolve({ url: result, error: null });
    };
    reader.onerror = () => {
      resolve({ url: null, error: 'Could not read the selected image file.' });
    };
    reader.readAsDataURL(file);
  });
}

export interface PasswordChangeDialogProps {
  open: boolean;
  session: UserSession | null;
  credential: AccessCredential | null;
  instituteName?: string;
  allowPasswordChange?: boolean;
  studentOverview?: StudentTopicOverviewItem[];
  onUpdatePassword: (
    newPassword: string,
  ) => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
  onUpdateDisplayName?: (
    newDisplayName: string,
  ) => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
  onUpdateAvatar?: (avatarUrl: string) => void;
  onRemoveAvatar?: () => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
}

function getInitials(displayName: string): string {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'LL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function PasswordChangeDialog({
  open,
  session,
  credential,
  instituteName,
  allowPasswordChange = true,
  studentOverview = [],
  onUpdatePassword,
  onUpdateDisplayName,
  onUpdateAvatar,
  onRemoveAvatar,
  onClose,
}: PasswordChangeDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const [profileTab, setProfileTab] = useState<'profile' | 'overview'>('profile');
  const [overviewSkill, setOverviewSkill] = useState<'all' | ActiveSkill>('all');
  const [overviewStatus, setOverviewStatus] = useState<'all' | 'mastered' | 'needs-attention'>('all');
  const [nameDraft, setNameDraft] = useState('');
  const [nameBusy, setNameBusy] = useState(false);
  const [nameStatus, setNameStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarStatus, setAvatarStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const openSeqRef = useRef(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      openSeqRef.current += 1;
      setNameDraft(session?.displayName ?? credential?.label ?? '');
      setNameBusy(false);
      setNameStatus(null);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setErrorMsg(null);
      setSuccessMsg(null);
      setAvatarStatus(null);
      setPwBusy(false);
      setAvatarBusy(false);
      setProfileTab('profile');
      setOverviewSkill('all');
      setOverviewStatus('all');
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      }
    } else if (dialog.open || dialog.hasAttribute('open')) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
    // Reset only when opening/closing or switching accounts, not when saving a new display name in place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, session?.accessId]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    // Sync React state when closedby="any" light-dismisses the native dialog directly.
    const handleNativeClose = () => {
      onCloseRef.current();
    };
    dialog.addEventListener('close', handleNativeClose);

    // Fallback light-dismiss for browsers without HTMLDialogElement.prototype.closedBy (e.g., Safari).
    const handleBackdropClick = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const insideContent =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!insideContent) {
        if (typeof dialog.close === 'function' && dialog.open) {
          dialog.close();
        } else {
          dialog.removeAttribute('open');
          onCloseRef.current();
        }
      }
    };
    const needsClosedByFallback =
      typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype);
    if (needsClosedByFallback) {
      dialog.addEventListener('click', handleBackdropClick);
    }

    return () => {
      dialog.removeEventListener('close', handleNativeClose);
      if (needsClosedByFallback) {
        dialog.removeEventListener('click', handleBackdropClick);
      }
    };
  }, []);

  const handleClose = () => {
    playSound('click');
    onClose();
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pwBusy) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!credential) {
      setErrorMsg('Active credential could not be located.');
      return;
    }

    if (newPassword !== confirmPassword) {
      playSound('error');
      setErrorMsg('New password and confirmation do not match.');
      return;
    }

    const activeSeq = openSeqRef.current;
    const targetId = credential.id;
    setPwBusy(true);
    try {
      const currentValid = isSupabaseConfigured
        ? await verifyCurrentPasswordViaSupabase(targetId, currentPassword)
        : verifyPassword(currentPassword, credential.passwordHash);

      if (activeSeq !== openSeqRef.current) return;

      if (!currentValid) {
        playSound('error');
        setErrorMsg('Current password does not match.');
        return;
      }

      const res = await onUpdatePassword(newPassword);
      if (activeSeq !== openSeqRef.current) return;
      if (!res.ok) {
        playSound('error');
        setErrorMsg(res.error ?? 'Could not update password.');
        return;
      }

      playSound('success');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccessMsg(`Password updated for ${targetId}.`);
    } catch {
      if (activeSeq !== openSeqRef.current) return;
      playSound('error');
      setErrorMsg('Could not reach the password service right now. Check your connection and retry.');
    } finally {
      if (activeSeq === openSeqRef.current) {
        setPwBusy(false);
      }
    }
  };

  const handleDisplayNameSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!onUpdateDisplayName || nameBusy) return;
    const clean = nameDraft.trim();
    if (clean.length < 2) {
      playSound('error');
      setNameStatus({ ok: false, text: 'Display name must be at least 2 characters.' });
      return;
    }
    const activeSeq = openSeqRef.current;
    setNameBusy(true);
    setNameStatus(null);
    try {
      const res = await onUpdateDisplayName(clean);
      if (activeSeq !== openSeqRef.current) return;
      if (!res.ok) {
        playSound('error');
        setNameStatus({ ok: false, text: res.error ?? 'Could not update display name.' });
        return;
      }
      playSound('success');
      setNameDraft(clean);
      setNameStatus({ ok: true, text: 'Display name updated.' });
    } catch {
      if (activeSeq !== openSeqRef.current) return;
      playSound('error');
      setNameStatus({ ok: false, text: 'Could not update display name. Check your connection and retry.' });
    } finally {
      if (activeSeq === openSeqRef.current) {
        setNameBusy(false);
      }
    }
  };

  const handleAvatarSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || avatarBusy) return;
    const activeSeq = openSeqRef.current;
    setAvatarBusy(true);
    setAvatarStatus(null);
    try {
      const { url, error } = isSupabaseConfigured
        ? await uploadProfileAvatar(file)
        : await readValidatedLocalAvatar(file);
      if (error || !url) {
        if (activeSeq !== openSeqRef.current) return;
        playSound('error');
        setAvatarStatus({ ok: false, text: error ?? 'Could not upload avatar.' });
        return;
      }
      onUpdateAvatar?.(url);
      if (activeSeq !== openSeqRef.current) return;
      playSound('success');
      setAvatarStatus({ ok: true, text: 'Profile photo updated.' });
    } catch {
      if (activeSeq !== openSeqRef.current) return;
      playSound('error');
      setAvatarStatus({ ok: false, text: 'Could not upload profile photo. Check your connection and retry.' });
    } finally {
      if (activeSeq === openSeqRef.current) {
        setAvatarBusy(false);
      }
    }
  };

  const handleRemoveAvatarClick = async () => {
    if (!onRemoveAvatar || avatarBusy) return;
    const activeSeq = openSeqRef.current;
    setAvatarBusy(true);
    setAvatarStatus(null);
    try {
      const res = await onRemoveAvatar();
      if (activeSeq !== openSeqRef.current) return;
      if (!res.ok) {
        playSound('error');
        setAvatarStatus({ ok: false, text: res.error ?? 'Could not remove profile photo.' });
        return;
      }
      playSound('click');
      setAvatarStatus({ ok: true, text: 'Profile photo removed.' });
    } catch {
      if (activeSeq !== openSeqRef.current) return;
      playSound('error');
      setAvatarStatus({ ok: false, text: 'Could not remove profile photo. Check your connection and retry.' });
    } finally {
      if (activeSeq === openSeqRef.current) {
        setAvatarBusy(false);
      }
    }
  };

  const roleLabel =
    session?.role === 'teacher'
      ? 'Teacher'
      : session?.role === 'admin'
        ? 'Startup Admin'
        : 'Student';
  const profileHeading =
    session?.role === 'teacher'
      ? 'Teacher Profile'
      : session?.role === 'admin'
        ? 'Admin Profile'
        : 'Student Profile';
  const displayName = session?.displayName ?? credential?.label ?? 'CLSL User';
  const accessId = credential?.id ?? session?.accessId ?? 'Active Account';
  const initials = getInitials(displayName);
  const isStudent = session?.role === 'student';
  const cleanInstituteName = instituteName?.trim() || '';
  const showInstituteTile = session?.role !== 'admin' && Boolean(cleanInstituteName);
  const showAssignedTeacherTile =
    session?.role === 'student' && Boolean(credential?.assignedTeacherId);

  const masteredTotal = useMemo(
    () => studentOverview.filter((item) => item.status === 'mastered').length,
    [studentOverview],
  );
  const needsAttentionTotal = useMemo(
    () => studentOverview.filter((item) => item.status === 'needs-attention').length,
    [studentOverview],
  );
  const filteredOverview = useMemo(
    () =>
      studentOverview.filter((item) => {
        if (overviewSkill !== 'all' && item.skill !== overviewSkill) return false;
        if (overviewStatus !== 'all' && item.status !== overviewStatus) return false;
        return true;
      }),
    [studentOverview, overviewSkill, overviewStatus],
  );

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog profile-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onCancel={(e) => {
        e.preventDefault();
        handleClose();
      }}
    >
      <div className="profile-hero">
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: 0 }}>
          <button
            type="button"
            className="profile-avatar-btn"
            disabled={avatarBusy}
            title="Upload profile picture (PNG, JPG, WebP, max 2 MB)"
            aria-label="Upload profile picture"
            onClick={() => avatarInputRef.current?.click()}
          >
            {session?.avatarUrl ? (
              <img src={session.avatarUrl} alt="" className="profile-avatar-img" />
            ) : (
              <span className="profile-avatar" aria-hidden="true">
                {initials}
              </span>
            )}
          </button>
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            hidden
            onChange={(e) => void handleAvatarSelected(e)}
          />
          <div style={{ minWidth: 0 }}>
            <h2 id={titleId} className="profile-title">
              {profileHeading}
            </h2>
            <p className="profile-subtitle">
              {displayName} · <span style={{ fontFamily: 'var(--font-mono)' }}>{accessId}</span>
            </p>
            <div className="row-wrap" style={{ gap: '6px', marginTop: '8px' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={avatarBusy}
                onClick={() => avatarInputRef.current?.click()}
              >
                {avatarBusy
                  ? 'Saving...'
                  : session?.avatarUrl
                    ? 'Change Photo'
                    : 'Upload Photo'}
              </button>
              {session?.avatarUrl && onRemoveAvatar && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={avatarBusy}
                  onClick={() => void handleRemoveAvatarClick()}
                >
                  Remove Photo
                </button>
              )}
            </div>
            {avatarStatus && (
              <p
                role="status"
                style={{
                  fontSize: '0.74rem',
                  marginTop: '4px',
                  color: avatarStatus.ok ? 'var(--accent-lime-text)' : 'var(--accent-orange-text)',
                }}
              >
                {avatarStatus.text}
              </p>
            )}
          </div>
        </div>
        <span className="status-tag status-tag-passed">{roleLabel}</span>
      </div>

      <div className="profile-body">
        {isStudent && (
          <div className="profile-tab-row" role="tablist" aria-label="Student profile sections">
            <button
              type="button"
              role="tab"
              aria-selected={profileTab === 'profile'}
              className={`btn btn-sm ${profileTab === 'profile' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                playSound('click');
                setProfileTab('profile');
              }}
            >
              Profile
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={profileTab === 'overview'}
              className={`btn btn-sm ${profileTab === 'overview' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                playSound('click');
                setProfileTab('overview');
              }}
            >
              Overview
            </button>
          </div>
        )}

        {isStudent && profileTab === 'overview' ? (
          <section className="profile-overview-card" aria-label="Student topic overview">
            <div className="profile-overview-summary">
              <span className="status-tag status-tag-passed">
                Mastered: {masteredTotal}
              </span>
              <span className="status-tag status-tag-blocked">
                Needs Attention: {needsAttentionTotal}
              </span>
            </div>

            <div className="profile-filter-group">
              <span className="profile-meta-label">Filter by Skill</span>
              <div className="row-wrap" role="group" aria-label="Filter overview by skill">
                {(['all', 'grammar', 'vocabulary', 'listening', 'reading'] as const).map((sk) => (
                  <button
                    key={sk}
                    type="button"
                    className={`btn btn-sm ${overviewSkill === sk ? 'btn-primary' : 'btn-secondary'}`}
                    aria-pressed={overviewSkill === sk}
                    onClick={() => {
                      playSound('select');
                      setOverviewSkill(sk);
                    }}
                  >
                    {sk === 'all' ? 'All Skills' : OVERVIEW_SKILL_LABELS[sk]}
                  </button>
                ))}
              </div>
            </div>

            <div className="profile-filter-group">
              <span className="profile-meta-label">Filter by Status</span>
              <div className="row-wrap" role="group" aria-label="Filter overview by topic status">
                <button
                  type="button"
                  className={`btn btn-sm ${overviewStatus === 'all' ? 'btn-primary' : 'btn-secondary'}`}
                  aria-pressed={overviewStatus === 'all'}
                  onClick={() => {
                    playSound('select');
                    setOverviewStatus('all');
                  }}
                >
                  All Topics
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${overviewStatus === 'mastered' ? 'btn-primary' : 'btn-secondary'}`}
                  aria-pressed={overviewStatus === 'mastered'}
                  onClick={() => {
                    playSound('select');
                    setOverviewStatus('mastered');
                  }}
                >
                  Mastered
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${overviewStatus === 'needs-attention' ? 'btn-primary' : 'btn-secondary'}`}
                  aria-pressed={overviewStatus === 'needs-attention'}
                  onClick={() => {
                    playSound('select');
                    setOverviewStatus('needs-attention');
                  }}
                >
                  Needs Attention
                </button>
              </div>
            </div>

            {filteredOverview.length === 0 ? (
              <div className="profile-overview-empty">
                <p className="muted-copy" style={{ fontSize: '0.86rem' }}>
                  {studentOverview.length === 0
                    ? 'Practice any skill to see your mastered and weak topics here.'
                    : 'No topics match the selected skill and status filters.'}
                </p>
              </div>
            ) : (
              <ul className="profile-overview-list" aria-label="Filtered topics">
                {filteredOverview.map((item) => (
                  <li key={`${item.skill}::${item.topic}`} className="profile-overview-row">
                    <div className="profile-overview-row-main">
                      <span className="profile-overview-skill">
                        {OVERVIEW_SKILL_LABELS[item.skill]}
                      </span>
                      <strong>{item.topic}</strong>
                    </div>
                    <div className="profile-overview-row-meta">
                      <span className="muted-copy" style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem' }}>
                        {item.status === 'needs-attention' && item.mistakeCount > 0
                          ? `${item.mistakeCount} mistake${item.mistakeCount === 1 ? '' : 's'}`
                          : `${item.correctCount}/${item.answeredCount} correct`}
                      </span>
                      <span
                        className={`status-tag ${
                          item.status === 'mastered' ? 'status-tag-passed' : 'status-tag-blocked'
                        }`}
                      >
                        {item.status === 'mastered' ? 'Mastered' : 'Needs Attention'}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="profile-footer">
              <button type="button" className="btn btn-secondary" onClick={handleClose}>
                Close
              </button>
            </div>
          </section>
        ) : (
          <>
        <ul className="profile-meta-grid" aria-label="Profile details">
          <li className="profile-meta-tile">
            <span className="profile-meta-label">Display Name</span>
            <strong className="profile-meta-value">{displayName}</strong>
          </li>
          <li className="profile-meta-tile">
            <span className="profile-meta-label">Access ID</span>
            <strong className="profile-meta-value is-mono">{accessId}</strong>
          </li>
          {showInstituteTile && (
            <li className="profile-meta-tile">
              <span className="profile-meta-label">Institute</span>
              <strong className="profile-meta-value">{cleanInstituteName}</strong>
            </li>
          )}
          {showAssignedTeacherTile && (
            <li className="profile-meta-tile">
              <span className="profile-meta-label">Assigned Teacher</span>
              <strong className="profile-meta-value is-mono">
                {credential?.assignedTeacherId}
              </strong>
            </li>
          )}
          {session?.signedInAt && (
            <li
              className={`profile-meta-tile${!showInstituteTile && !showAssignedTeacherTile ? ' is-full' : ''}`}
            >
              <span className="profile-meta-label">Signed In</span>
              <strong className="profile-meta-value is-mono">
                {new Date(session.signedInAt).toLocaleString()}
              </strong>
            </li>
          )}
        </ul>

        {onUpdateDisplayName && (
          <form onSubmit={(e) => void handleDisplayNameSubmit(e)} className="profile-security-card">
            <div className="profile-security-head">
              <h3>Display Name</h3>
              <p className="muted-copy" style={{ fontSize: '0.8rem' }}>
                Update the name shown on your profile, header, and reports.
              </p>
            </div>
            <div className="field-group">
              <label htmlFor="profile-display-name">Display Name</label>
              <div className="row-wrap" style={{ gap: '8px', alignItems: 'center' }}>
                <input
                  id="profile-display-name"
                  type="text"
                  className="field-control"
                  style={{ flex: '1 1 200px' }}
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  maxLength={60}
                  disabled={nameBusy}
                  required
                />
                <button type="submit" className="btn btn-primary btn-sm" disabled={nameBusy}>
                  {nameBusy ? 'Saving...' : 'Save Name'}
                </button>
              </div>
            </div>
            {nameStatus && (
              <p
                role="status"
                className={nameStatus.ok ? 'alert-inline-pass' : 'alert-inline-error'}
              >
                {nameStatus.text}
              </p>
            )}
          </form>
        )}

        {allowPasswordChange ? (
          <form onSubmit={handleSubmit} className="profile-security-card">
            <div className="profile-security-head">
              <h3>Change Password</h3>
              <p className="muted-copy" style={{ fontSize: '0.8rem' }}>
                Verify your current password to set a new one.
              </p>
            </div>

            <div className="field-group">
              <label htmlFor="cp-current-pw">Current Password</label>
              <input
                id="cp-current-pw"
                type="password"
                className="field-control"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>

            <div className="responsive-two-col">
              <div className="field-group">
                <label htmlFor="cp-new-pw">New Password</label>
                <input
                  id="cp-new-pw"
                  type="password"
                  className="field-control"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  autoComplete="new-password"
                  required
                />
              </div>

              <div className="field-group">
                <label htmlFor="cp-confirm-pw">Confirm New Password</label>
                <input
                  id="cp-confirm-pw"
                  type="password"
                  className="field-control"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                />
              </div>
            </div>

            {errorMsg && (
              <p role="alert" className="alert-inline-error">
                {errorMsg}
              </p>
            )}
            {successMsg && (
              <p role="status" className="alert-inline-pass">
                {successMsg}
              </p>
            )}

            <div className="profile-footer">
              <button type="button" className="btn btn-secondary" onClick={handleClose}>
                Close
              </button>
              <button type="submit" className="btn btn-primary" disabled={pwBusy}>
                {pwBusy ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        ) : (
          <div className="profile-security-card">
            <p className="muted-copy" style={{ fontSize: '0.86rem' }}>
              Password updates are locked while an assessment is in progress. Submit or exit the active test first to change your password.
            </p>
            <div className="profile-footer">
              <button type="button" className="btn btn-secondary" onClick={handleClose}>
                Close
              </button>
            </div>
          </div>
        )}
          </>
        )}
      </div>
    </dialog>
  );
}
