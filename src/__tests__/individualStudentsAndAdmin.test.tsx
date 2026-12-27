import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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

    // Default Directory view shows compact Individual Students list & collapsible Institute card
    expect(screen.getByRole('heading', { name: /Individual Students \(1\)/i })).toBeInTheDocument();
    expect(screen.getByText('STU-00000-0-1')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Institutes & Teacher Rosters/i })).toBeInTheDocument();

    // Switch to + Create Accounts -> single focused Individual Student form shows
    await user.click(screen.getByRole('button', { name: /\+ Create Accounts/i }));
    expect(screen.getByRole('heading', { name: /Create Individual Student Accounts/i })).toBeInTheDocument();
    expect(screen.getByText(/Next: STU-00000-0-2/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Create Individual Student IDs/i }));
    expect(onAllocInd).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Newly Issued Credentials \(1\)/i)).toBeInTheDocument();

    // Switch to Individual Students full reports tab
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

    expect(screen.getByRole('heading', { name: /Individual Students Console/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /STU-00000-0-1/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Make CR/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/CRs:/i)).not.toBeInTheDocument();
  });
});
