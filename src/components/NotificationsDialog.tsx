import { useEffect, useMemo, useState } from 'react';
import { playSound } from '../domain/soundFx';
import type { StudentTeacherMessage } from '../types/domain';
import { BellIcon, CloseIcon, InboxIcon } from './Icons';

export interface NotificationsDialogProps {
  open: boolean;
  messages: StudentTeacherMessage[];
  isIndividualStudent?: boolean;
  onMarkRead: (messageId: string) => void;
  onMarkAllRead: () => void;
  onClose: () => void;
}

type NotificationTab = 'all' | 'announcements' | 'inbox';

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function NotificationsDialog({
  open,
  messages,
  isIndividualStudent = false,
  onMarkRead,
  onMarkAllRead,
  onClose,
}: NotificationsDialogProps) {
  const [tab, setTab] = useState<NotificationTab>('all');

  useEffect(() => {
    if (!open) return undefined;
    setTab('all');
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const { allSorted, announcements, inbox, unreadAll, unreadAnnouncements, unreadInbox } = useMemo(() => {
    const sorted = [...messages]
      .filter((msg) => (!isIndividualStudent ? true : msg.kind !== 'announcement'))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const ann: StudentTeacherMessage[] = [];
    const inb: StudentTeacherMessage[] = [];
    let uAll = 0;
    let uAnn = 0;
    let uInb = 0;
    for (const msg of sorted) {
      if (msg.kind === 'announcement') {
        ann.push(msg);
        if (!msg.readAt) {
          uAnn += 1;
          uAll += 1;
        }
      } else {
        inb.push(msg);
        if (!msg.readAt) {
          uInb += 1;
          uAll += 1;
        }
      }
    }
    return {
      allSorted: sorted,
      announcements: ann,
      inbox: inb,
      unreadAll: uAll,
      unreadAnnouncements: uAnn,
      unreadInbox: uInb,
    };
  }, [messages, isIndividualStudent]);

  if (!open) return null;

  const visibleMessages =
    tab === 'announcements'
      ? announcements
      : tab === 'inbox'
        ? inbox
        : allSorted;

  const showAnnouncementTab = !isIndividualStudent;

  return (
    <div
      className="modal-backdrop notif-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="notif-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="notifications-dialog-title"
      >
        <div className="notif-dialog-head">
          <h2 id="notifications-dialog-title" className="notif-dialog-title">
            Notifications
          </h2>
          <button
            type="button"
            className="notif-dialog-close"
            aria-label="Close notifications"
            onClick={() => {
              playSound('click');
              onClose();
            }}
          >
            <CloseIcon size={15} />
          </button>
        </div>

        <div className="notif-dialog-tabs" role="tablist" aria-label="Filter notifications">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'all'}
            className={`notif-dialog-tab${tab === 'all' ? ' is-active' : ''}`}
            onClick={() => {
              playSound('click');
              setTab('all');
            }}
          >
            <span>All</span>
            <span className="notif-dialog-tab-count">{unreadAll > 0 ? unreadAll : allSorted.length}</span>
          </button>
          {showAnnouncementTab && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'announcements'}
              className={`notif-dialog-tab${tab === 'announcements' ? ' is-active' : ''}`}
              onClick={() => {
                playSound('click');
                setTab('announcements');
              }}
            >
              <BellIcon size={13} />
              <span>Class Announcements</span>
              <span className="notif-dialog-tab-count">
                {unreadAnnouncements > 0 ? unreadAnnouncements : announcements.length}
              </span>
            </button>
          )}
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'inbox'}
            className={`notif-dialog-tab${tab === 'inbox' ? ' is-active' : ''}`}
            onClick={() => {
              playSound('click');
              setTab('inbox');
            }}
          >
            <InboxIcon size={13} />
            <span>Personal Inbox</span>
            <span className="notif-dialog-tab-count">
              {unreadInbox > 0 ? unreadInbox : inbox.length}
            </span>
          </button>
        </div>

        <div className="notif-dialog-body">
          {visibleMessages.length === 0 ? (
            <p className="notif-dialog-empty">
              {tab === 'announcements'
                ? 'No class announcements yet.'
                : tab === 'inbox'
                  ? 'No personal messages yet.'
                  : 'No notifications from your teacher yet. Remarks, warnings, and announcements will appear here.'}
            </p>
          ) : (
            <ul className="notif-dialog-list" aria-label="Teacher notifications">
              {visibleMessages.map((msg) => {
                const isWarning = msg.kind === 'warning';
                const isAnnouncement = msg.kind === 'announcement';
                const isUnread = !msg.readAt;
                return (
                  <li
                    key={msg.id}
                    className={`notif-item${isUnread ? (isWarning ? ' is-unread is-warning' : ' is-unread is-lime') : ' is-read'}`}
                  >
                    <div className="notif-item-meta">
                      <div className="notif-item-meta-left">
                        <span
                          className={`notif-item-kind${isWarning ? ' is-warning' : isAnnouncement ? ' is-announcement' : ''}`}
                        >
                          {isWarning
                            ? 'Teacher Warning'
                            : isAnnouncement
                              ? 'Teacher Announcement'
                              : 'Teacher Remark'}
                        </span>
                        <strong className="notif-item-author">{msg.teacherName}</strong>
                      </div>
                      <div className="notif-item-meta-right">
                        <span className="notif-item-time">{formatTimestamp(msg.createdAt)}</span>
                        {isUnread ? (
                          <button
                            type="button"
                            className="notif-item-ack"
                            onClick={() => {
                              playSound('click');
                              onMarkRead(msg.id);
                            }}
                          >
                            Acknowledge
                          </button>
                        ) : (
                          <span className="notif-item-read">Read</span>
                        )}
                      </div>
                    </div>
                    {msg.assignmentTitle && (
                      <span className="notif-item-tag">{msg.assignmentTitle}</span>
                    )}
                    <p className="notif-item-text">{msg.message}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {unreadAll > 0 && (
          <div className="notif-dialog-foot">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                playSound('success');
                onMarkAllRead();
                onClose();
              }}
            >
              Acknowledge All
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
