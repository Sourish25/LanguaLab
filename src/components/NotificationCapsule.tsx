import { useEffect, useMemo, useState } from 'react';
import { playSound } from '../domain/soundFx';
import type { StudentTeacherMessage } from '../types/domain';
import { BellIcon, InboxIcon } from './Icons';

export interface NotificationCapsuleProps {
  messages: StudentTeacherMessage[];
  isIndividualStudent?: boolean;
  onOpen: () => void;
}

const ROTATE_INTERVAL_MS = 4500;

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

  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (unreadItems.length === 0) {
      setActiveIndex(0);
      return;
    }
    setActiveIndex((prev) => prev % unreadItems.length);
  }, [unreadItems.length]);

  useEffect(() => {
    if (paused || unreadItems.length <= 1) return undefined;
    const id = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % unreadItems.length);
    }, ROTATE_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [paused, unreadItems.length]);

  const active = unreadItems.length > 0 ? unreadItems[activeIndex % unreadItems.length] : null;
  const isWarning = active?.kind === 'warning';
  const isAnnouncement = active?.kind === 'announcement';
  const hasUnread = unreadItems.length > 0;

  const badgeLabel = active
    ? isWarning
      ? 'Warning'
      : isAnnouncement
        ? 'Class'
        : 'Remark'
    : 'Inbox';

  const counterLabel =
    unreadItems.length > 1
      ? `${(activeIndex % unreadItems.length) + 1}/${unreadItems.length}`
      : hasUnread
        ? '1'
        : '';

  const fullTitle = active
    ? `${badgeLabel}: ${active.message}`
    : isIndividualStudent
      ? 'No unread messages in your inbox'
      : 'All caught up. No unread updates';

  return (
    <button
      type="button"
      className={`site-corner-btn notif-capsule${hasUnread ? ' has-unread' : ''}${isWarning ? ' is-warning' : isAnnouncement ? ' is-announcement' : ''}`}
      data-testid="notification-capsule"
      title={fullTitle}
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
        className={`notif-capsule-dot${isWarning ? ' is-orange' : hasUnread ? ' is-lime' : ''}`}
        aria-hidden="true"
      />
      <span className="notif-capsule-icon" aria-hidden="true">
        {isAnnouncement ? <BellIcon size={15} /> : <InboxIcon size={15} />}
      </span>

      <span className="notif-capsule-track" aria-live="polite">
        <span className="notif-capsule-slide" key={active ? active.id : 'idle'}>
          <span className={`notif-capsule-label${isWarning ? ' is-warning' : hasUnread ? ' is-unread' : ''}`}>
            {badgeLabel}
          </span>
          {counterLabel && (
            <span className={`notif-capsule-count${isWarning ? ' is-warning' : ''}`}>
              {counterLabel}
            </span>
          )}
        </span>
      </span>
    </button>
  );
}
