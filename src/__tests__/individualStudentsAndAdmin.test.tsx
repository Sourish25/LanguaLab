import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PasswordChangeDialog } from '../components/PasswordChangeDialog';
import { StartupAdminConsole } from '../components/StartupAdminConsole';
import { createInitialState } from '../data/seedBank';
import {
  allocateIndividualStudents,
  DEMO_ADMIN_ID,
  DEMO_TEACHER_ID,
  generateNextIndividualStudentId,
  getIndividualStudents,
  getStudentsForTeacher,
  isIndividualStudentId,
  parseAccessId,
} from '../domain/accessIds';
import {
  allocateIndividualStudentsInState,
  scopeStateForStudent,
  sendTeacherAnnouncement,
} from '../domain/actions';
import type { Question } from '../types/domain';

describe('Individual Student Accounts (STU-00000-0-N) & Organized Admin Console', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('generates sequential STU-00000-0-101, STU-00000-0-102 IDs after the 100 default individual students and 1000 class students', () => {
    const state = createInitialState();
    const defaultTeachers = state.accessIds.filter((c) => c.role === 'teacher');
    const defaultClassStudents = state.accessIds.filter(
      (c) => c.role === 'student' && !isIndividualStudentId(c.id),
    );
    const defaultIndividuals = getIndividualStudents(state.accessIds);
    expect(defaultTeachers).toHaveLength(10);
    expect(defaultClassStudents).toHaveLength(1000);
    expect(defaultIndividuals).toHaveLength(100);
    for (const teacher of defaultTeachers) {
      expect(getStudentsForTeacher(state.accessIds, teacher.id)).toHaveLength(100);
    }

    expect(generateNextIndividualStudentId(state.accessIds)).toBe('STU-00000-0-101');

    const res = allocateIndividualStudents(state.accessIds, {
      count: 3,
      labelPrefix: 'Solo Learner',
      studentPassword: 'Password#123',
    });
    expect('error' in res).toBe(false);
    if ('error' in res) return;

    expect(res.receipts.map((r) => r.id)).toEqual([
      'STU-00000-0-101',
      'STU-00000-0-102',
      'STU-00000-0-103',
    ]);
    for (const r of res.receipts) {
      expect(r.assignedTeacherId).toBeUndefined();
      expect(isIndividualStudentId(r.id)).toBe(true);
      const parsed = parseAccessId(r.id);
      expect(parsed?.role).toBe('student');
      expect(parsed?.assignedTeacherId).toBeUndefined();
    }

    // Individual students stay separate from class teachers' rosters
    expect(getIndividualStudents(res.accessIds)).toHaveLength(103);
    expect(getStudentsForTeacher(res.accessIds, DEMO_TEACHER_ID).some((s) => isIndividualStudentId(s.id))).toBe(false);

    // Next generated ID continues sequentially
    expect(generateNextIndividualStudentId(res.accessIds)).toBe('STU-00000-0-104');
  });

  it('scopes individual students to CLSL defaults only and delivers Admin announcements directly', () => {
    let state = createInitialState();
    const privateQ: Question = {
      id: 'tch-only-q',
      skill: 'grammar',
      difficulty: 'easy',
      topic: 'Tenses',
      prompt: 'Private teacher question should stay hidden from individual students',
      options: ['A', 'B', 'C', 'D'],
      correctIndex: 0,
      explanation: 'Hidden',
      source: 'teacher',
      teacherId: DEMO_TEACHER_ID,
      teacherName: 'Demo Teacher',
      createdAt: new Date().toISOString(),
    };
    state = {
      ...state,
      accessIds: state.accessIds.filter((c) => !isIndividualStudentId(c.id)),
      bank: [...state.bank, privateQ],
    };

    const created = allocateIndividualStudentsInState(state, { count: 2 });
    expect('error' in created).toBe(false);
    if ('error' in created) return;
    state = created.nextState;

    const scoped = scopeStateForStudent(state, 'STU-00000-0-1');
    expect(scoped.bank.some((q) => q.id === 'tch-only-q')).toBe(false);
    expect(scoped.bank.length).toBeGreaterThan(0);

    // Admin announcement targets ONLY individual students
    const announced = sendTeacherAnnouncement(state, {
      teacherId: DEMO_ADMIN_ID,
      teacherName: 'CLSL Admin',
      message: 'Welcome independent learners!',
    });
    expect(announced.sentCount).toBe(2);
    expect(announced.nextState.teacherMessages.map((m) => m.studentId).sort()).toEqual([
      'STU-00000-0-1',
      'STU-00000-0-2',
    ]);
  });

  it('renders organized Provisioning sub-views and full teacher-equivalent Individual Students reports without CR buttons', async () => {
    const user = userEvent.setup();
    let state = createInitialState();
    state = {
      ...state,
      accessIds: state.accessIds.filter((c) => !isIndividualStudentId(c.id)),
    };
    const created = allocateIndividualStudentsInState(state, {
      count: 1,
      labelPrefix: 'Aarav Solo',
    });
    if ('error' in created) throw new Error(created.error);
    state = created.nextState;

    const onAllocInd = vi.fn(() => ({
      ok: true as const,
      receipts: [
        {
          id: 'STU-00000-0-2',
          role: 'student' as const,
          label: 'Individual Learner 2',
          password: 'TempPassword1',
        },
      ],
    }));

    const adminSession = {
      role: 'admin' as const,
      accessId: DEMO_ADMIN_ID,
      displayName: 'CLSL Admin',
      signedInAt: new Date().toISOString(),
    };

    const { rerender } = render(
      <StartupAdminConsole
        state={state}
        session={adminSession}
        activeTab="provisioning"
        onRegisterInstitute={() => ({ ok: true })}
        onIssueTeacher={() => ({ ok: false, error: 'noop' })}
        onAllocateStudents={() => ({ ok: false, error: 'noop' })}
        onAllocateIndividualStudents={onAllocInd}
        onResetPassword={() => ({ ok: true })}
        onUpdateLabel={() => ({ ok: true })}
        onRevokeCredential={() => ({ ok: true })}
      />,
    );

    // Provisioning strictly hosts Institutes & Teacher Rosters (no duplicate Individual Students list)
    expect(screen.getByRole('heading', { name: /Institutes & Teacher Rosters/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Individual Students \(1\)/i })).not.toBeInTheDocument();

    // Switch to Individual Students tab -> single clean console hosting creation + reports without CR buttons
    rerender(
      <StartupAdminConsole
        state={state}
        session={adminSession}
        activeTab="individual"
        onRegisterInstitute={() => ({ ok: true })}
        onIssueTeacher={() => ({ ok: false, error: 'noop' })}
        onAllocateStudents={() => ({ ok: false, error: 'noop' })}
        onAllocateIndividualStudents={onAllocInd}
        onResetPassword={() => ({ ok: true })}
        onUpdateLabel={() => ({ ok: true })}
        onRevokeCredential={() => ({ ok: true })}
      />,
    );

    expect(screen.getByRole('heading', { name: /^Individual Students$/i })).toBeInTheDocument();
    expect(screen.getByText('STU-00000-0-1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Make CR/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/CRs:/i)).not.toBeInTheDocument();

    // Inline Create Individual Student form opens directly inside the Individual Students tab
    await user.click(screen.getByRole('button', { name: /\+ Create Individual Student/i }));
    expect(screen.getByRole('heading', { name: /Create Individual Student Accounts/i })).toBeInTheDocument();
    expect(screen.getByText(/Next: STU-00000-0-2/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Create Individual Student IDs/i }));
    expect(onAllocInd).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Newly Issued Credentials \(1\)/i)).toBeInTheDocument();
  });

  it('hides institute 00000 and nests All Institutes -> Teachers -> Students dropdowns cleanly', async () => {
    const user = userEvent.setup();
    const base = createInitialState();
    const stateWith00000 = {
      ...base,
      institutes: [
        ...(base.institutes ?? []),
        {
          id: '00000',
          name: 'CLSL Individual Learners',
          purchasedTeacherSeats: 0,
          purchasedStudentSeats: 100,
          createdAt: '2026-12-27T08:00:00.000Z',
        },
      ],
    };

    render(
      <StartupAdminConsole
        state={stateWith00000}
        session={{
          role: 'admin',
          accessId: DEMO_ADMIN_ID,
          displayName: 'CLSL Admin',
          signedInAt: new Date().toISOString(),
        }}
        activeTab="provisioning"
        onRegisterInstitute={() => ({ ok: true })}
        onIssueTeacher={() => ({ ok: false, error: 'noop' })}
        onAllocateStudents={() => ({ ok: false, error: 'noop' })}
        onAllocateIndividualStudents={() => ({ ok: false, error: 'noop' })}
        onResetPassword={() => ({ ok: true })}
        onUpdateLabel={() => ({ ok: true })}
        onRevokeCredential={() => ({ ok: true })}
      />,
    );

    // Big outer dropdown lists ONLY real classroom institute (00000 hidden!)
    const allInstBtn = screen.getByRole('button', { name: /All Institutes \(1\)/i });
    expect(allInstBtn).toBeInTheDocument();
    await user.click(allInstBtn);
    expect(screen.queryByText(/CLSL Individual Learners/i)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /National Institute of Technology Srinagar/i })).toBeInTheDocument();

    // 1st inner dropdown: Teachers (10)
    await user.click(screen.getByRole('button', { name: /Teachers \(10\)/i }));
    expect(screen.getByText('TCH-00001-1')).toBeInTheDocument();

    // 2nd inner dropdown next to each teacher: Students (100)
    const studentDropdowns = screen.getAllByRole('button', { name: /Students \(100\)/i });
    expect(studentDropdowns).toHaveLength(10);
    await user.click(studentDropdowns[0]);
    expect(screen.getByText('STU-00001-1-1')).toBeInTheDocument();
  });

  it('hides the Institute tile in the Admin Profile modal even if the admin credential has an instituteId', () => {
    render(
      <PasswordChangeDialog
        open
        session={{
          role: 'admin',
          accessId: DEMO_ADMIN_ID,
          instituteId: '00001',
          displayName: 'Startup Admin',
          signedInAt: '2026-12-27T12:51:10.000Z',
        }}
        credential={{
          id: DEMO_ADMIN_ID,
          role: 'admin',
          instituteId: '00001',
          teacherCode: '1',
          label: 'Startup Admin',
          passwordHash: '',
          createdAt: '2026-01-15T08:55:00.000Z',
        }}
        instituteName="National Institute of Technology Srinagar"
        onUpdatePassword={() => ({ ok: true })}
        onClose={() => {}}
      />,
    );

    const details = screen.getByRole('list', { name: /Profile details/i });
    expect(within(details).queryByText(/^Institute$/i)).not.toBeInTheDocument();
    expect(
      within(details).queryByText(/National Institute of Technology Srinagar/i),
    ).not.toBeInTheDocument();
    expect(within(details).getByText('Startup Admin')).toBeInTheDocument();
    expect(within(details).getByText(DEMO_ADMIN_ID)).toBeInTheDocument();
    expect(within(details).getByText(/^Signed In$/i)).toBeInTheDocument();
  });

  it('shows only the institute name without the numeric ID for students, individual students, and teachers', () => {
    const cases: Array<{
      role: 'student' | 'teacher';
      id: string;
      instituteId: string;
      teacherCode: string;
      instituteName: string;
      assignedTeacherId?: string;
    }> = [
      {
        role: 'student',
        id: 'STU-00001-1-1',
        instituteId: '00001',
        teacherCode: '1',
        instituteName: 'National Institute of Technology Srinagar',
        assignedTeacherId: DEMO_TEACHER_ID,
      },
      {
        role: 'student',
        id: 'STU-00000-0-1',
        instituteId: '00000',
        teacherCode: '0',
        instituteName: 'CLSL Individual Learners',
      },
      {
        role: 'teacher',
        id: DEMO_TEACHER_ID,
        instituteId: '00001',
        teacherCode: '1',
        instituteName: 'National Institute of Technology Srinagar',
      },
    ];

    for (const item of cases) {
      const { unmount } = render(
        <PasswordChangeDialog
          open
          session={{
            role: item.role,
            accessId: item.id,
            instituteId: item.instituteId,
            displayName: 'Test User',
            signedInAt: '2026-12-27T13:00:38.000Z',
          }}
          credential={{
            id: item.id,
            role: item.role,
            instituteId: item.instituteId,
            teacherCode: item.teacherCode,
            ...(item.assignedTeacherId ? { assignedTeacherId: item.assignedTeacherId } : {}),
            label: 'Test User',
            passwordHash: '',
            createdAt: '2026-01-15T08:55:00.000Z',
          }}
          instituteName={item.instituteName}
          onUpdatePassword={() => ({ ok: true })}
          onClose={() => {}}
        />,
      );

      const details = screen.getByRole('list', { name: /Profile details/i });
      expect(within(details).getByText(item.instituteName)).toBeInTheDocument();
      expect(details.textContent ?? '').not.toContain(`(${item.instituteId})`);
      unmount();
    }

    render(
      <PasswordChangeDialog
        open
        session={{
          role: 'student',
          accessId: 'STU-00000-0-1',
          instituteId: '00000',
          displayName: 'Test User',
          signedInAt: '2026-12-27T13:00:38.000Z',
        }}
        credential={{
          id: 'STU-00000-0-1',
          role: 'student',
          instituteId: '00000',
          teacherCode: '0',
          label: 'Test User',
          passwordHash: '',
          createdAt: '2026-01-15T08:55:00.000Z',
        }}
        onUpdatePassword={() => ({ ok: true })}
        onClose={() => {}}
      />,
    );
    const fallbackDetails = screen.getByRole('list', { name: /Profile details/i });
    expect(within(fallbackDetails).queryByText(/^Institute$/i)).not.toBeInTheDocument();
    expect(within(fallbackDetails).queryByText('00000')).not.toBeInTheDocument();
  });
});
