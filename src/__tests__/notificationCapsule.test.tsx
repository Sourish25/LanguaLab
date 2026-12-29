import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NotificationCapsule } from '../components/NotificationCapsule';
import { NotificationsDialog } from '../components/NotificationsDialog';
import type { StudentTeacherMessage } from '../types/domain';

const SAMPLE_MESSAGES: StudentTeacherMessage[] = [
  {
    id: 'm1',
    studentId: 'STU-00001-1-1',
    studentName: 'Rohit',
    teacherId: 'TCH-00001-1',
    teacherName: 'Prof. Mehta',
    kind: 'announcement',
    message: 'Listening quiz opens tomorrow at 10 AM sharp.',
    createdAt: '2026-12-29T10:00:00.000Z',
  },
  {
    id: 'm2',
    studentId: 'STU-00001-1-1',
    studentName: 'Rohit',
    teacherId: 'TCH-00001-1',
    teacherName: 'Prof. Mehta',
    kind: 'warning',
    message: 'Please review your missed tense items before Friday.',
    createdAt: '2026-12-29T11:00:00.000Z',
  },
  {
    id: 'm3',
    studentId: 'STU-00001-1-1',
    studentName: 'Rohit',
    teacherId: 'TCH-00001-1',
    teacherName: 'Prof. Mehta',
    kind: 'remark',
    message: 'Strong clarity on your last writing paragraph.',
    createdAt: '2026-12-28T09:00:00.000Z',
    readAt: '2026-12-28T12:00:00.000Z',
  },
];

describe('NotificationCapsule and NotificationsDialog', () => {
  it('shows small matched Inbox pill when there are no unread messages', () => {
    const onOpen = vi.fn();
    render(<NotificationCapsule messages={[SAMPLE_MESSAGES[2]]} onOpen={onOpen} />);
    const capsule = screen.getByTestId('notification-capsule');
    expect(capsule).toHaveTextContent(/^Inbox$/i);
    expect(capsule).not.toHaveClass('is-ticker');
    expect(capsule).toHaveAttribute('title', expect.stringMatching(/All caught up/i));
    expect(capsule).toHaveAttribute('aria-label', 'Open notifications (0 unread)');
    fireEvent.click(capsule);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(capsule.textContent ?? '').not.toContain('\u2014');
  });

  it('expands into a continuous scrolling news ticker pill when unread notifications exist', () => {
    render(<NotificationCapsule messages={SAMPLE_MESSAGES} onOpen={vi.fn()} />);

    const capsule = screen.getByTestId('notification-capsule');
    expect(capsule).toHaveClass('is-ticker');
    expect(capsule).toHaveAttribute('aria-label', 'Open notifications (2 unread)');
    expect(capsule).toHaveTextContent(/Warning/i);
    expect(capsule).toHaveTextContent(/missed tense items/i);
    expect(capsule).toHaveTextContent(/Class/i);
    expect(capsule).toHaveTextContent(/Listening quiz opens tomorrow/i);
    expect(capsule).toHaveTextContent('2');
    // Hovering pauses the marquee cleanly
    fireEvent.mouseEnter(capsule);
    expect(capsule).toHaveClass('is-paused');
    fireEvent.mouseLeave(capsule);
    expect(capsule).not.toHaveClass('is-paused');
  });

  it('filters between All, Class Announcements, and Personal Inbox and supports Acknowledge actions', () => {
    const onMarkRead = vi.fn();
    const onMarkAllRead = vi.fn();
    const onClose = vi.fn();

    render(
      <NotificationsDialog
        open={true}
        messages={SAMPLE_MESSAGES}
        onMarkRead={onMarkRead}
        onMarkAllRead={onMarkAllRead}
        onClose={onClose}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: /Notifications/i });
    expect(dialog.textContent ?? '').not.toContain('\u2014');
    expect(screen.getAllByRole('listitem')).toHaveLength(3);

    fireEvent.click(screen.getByRole('tab', { name: /Class Announcements/i }));
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText(/Listening quiz opens tomorrow/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Acknowledge$/i }));
    expect(onMarkRead).toHaveBeenCalledWith('m1');

    fireEvent.click(screen.getByRole('tab', { name: /Personal Inbox/i }));
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText(/Strong clarity on your last writing paragraph/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Acknowledge All/i }));
    expect(onMarkAllRead).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
