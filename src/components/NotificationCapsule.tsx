import { useMemo, useState } from 'react';
import { playSound } from '../domain/soundFx';
import type { StudentTeacherMessage } from '../types/domain';
import { BellIcon, InboxIcon } from './Icons';

export interface NotificationCapsuleProps {
  messages: StudentTeacherMessage[];
  isIndividualStudent?: boolean;
  onOpen: () => void;
}

function getKindLabel(kind: StudentTeacherMessage['kind']): string {
  if (kind === 'warning') return 'Warning';
  if (kind === 'announcement') return 'Class';
  return 'Inbox';
}

export function NotificationCapsule({
  messages,
  isIndividualStudent = false,
  onOpen,
}: NotificationCapsuleProps) {
  const unreadItems = useMemo(() => {
    return [...messages]
      .filter((msg) => !msg.readAt)
      .filter((msg) => (!isIndividualStudent ? true : msg.kind !== 'announcement'))
      .sort((a, b) => {
        if (a.kind === 'warning' && b.kind !== 'warning') return -1;
        if (b.kind === 'warning' && a.kind !== 'warning') return 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [messages, isIndividualStudent]);

  const [paused, setPaused] = useState(false);

  const hasUnread = unreadItems.length > 0;
  const hasWarning = unreadItems.some((item) => item.kind === 'warning');
  const firstUnread = unreadItems[0] ?? null;

  // Scale loop duration smoothly to total message length (~12s minimum, calm reading pace).
  const durationSec = useMemo(() => {
    if (!hasUnread) return 14;
    const totalChars = unreadItems.reduce(
      (sum, item) => sum + item.message.length + item.teacherName.length + 14,
      0,
    );
    return Math.max(12, Math.min(48, Math.round(totalChars * 0.24)));
  }, [hasUnread, unreadItems]);

  const tooltip = hasUnread
    ? unreadItems.map((item) => `${getKindLabel(item.kind)}: ${item.message}`).join(' | ')
    : isIndividualStudent
      ? 'No unread messages in your inbox'
      : 'All caught up. No unread updates';

  const renderSequence = (copyKey: string, ariaHidden?: boolean) => (
    <span className="notif-marquee-group" key={copyKey} aria-hidden={ariaHidden}>
      {unreadItems.map((item) => {
        const isWarning = item.kind === 'warning';
        return (
          <span className="notif-marquee-entry" key={`${copyKey}-${item.id}`}>
            <span
              className={`notif-marquee-tag${isWarning ? ' is-warning' : ' is-lime'}`}
            >
              {getKindLabel(item.kind)}
            </span>
            <span className="notif-marquee-text">{item.message}</span>
            <span className="notif-marquee-sep" aria-hidden="true">
              •
            </span>
          </span>
        );
      })}
    </span>
  );

  if (!hasUnread) {
    return (
      <button
        type="button"
        className="site-corner-btn notif-capsule"
        data-testid="notification-capsule"
        title={tooltip}
        aria-label="Open notifications (0 unread)"
        onClick={() => {
          playSound('click');
          onOpen();
        }}
      >
        <span className="notif-capsule-dot" aria-hidden="true" />
        <span className="notif-capsule-icon" aria-hidden="true">
          <InboxIcon size={15} />
        </span>
        <span className="notif-capsule-label">Inbox</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      className={`site-corner-btn notif-capsule has-unread is-ticker${hasWarning ? ' is-warning' : ' is-announcement'}${paused ? ' is-paused' : ''}`}
      data-testid="notification-capsule"
      title={tooltip}
      aria-label={`Open notifications (${unreadItems.length} unread)`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onClick={() => {
        playSound('click');
        onOpen();
      }}
    >
      <span
        className={`notif-capsule-dot${hasWarning ? ' is-orange' : ' is-lime'}`}
        aria-hidden="true"
      />
      <span className="notif-capsule-icon" aria-hidden="true">
        {firstUnread?.kind === 'announcement' ? <BellIcon size={14} /> : <InboxIcon size={14} />}
      </span>

      <span className="notif-marquee-viewport">
        <span
          className="notif-marquee-track"
          style={{ animationDuration: `${durationSec}s` }}
        >
          {renderSequence('a')}
          {renderSequence('b', true)}
        </span>
      </span>

      <span className={`notif-capsule-count${hasWarning ? ' is-warning' : ''}`}>
        {unreadItems.length}
      </span>
    </button>
  );
}
