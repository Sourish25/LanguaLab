import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialState } from '../data/seedBank';
import {
  authenticateAccessCredential,
  buildAccessCredential,
  DEMO_ADMIN_ID,
  DEMO_ADMIN_PASSWORD,
  DEMO_STUDENT_ID,
  DEMO_STUDENT_PASSWORD,
  DEMO_TEACHER_ID,
  DEMO_TEACHER_PASSWORD,
  getStudentsForTeacher,
  hashPassword,
  resolveAccessCredential,
  sha256Hex,
  verifyPassword,
} from '../domain/accessIds';
import {
  addAccessCredential,
  addQuestionsToBank,
  allocateStudentsInState,
  issueTeacherInState,
  provisionInstituteInState,
  recordAssessmentSubmission,
  registerInstituteInState,
  removeAccessCredential,
  updateCredentialLabel,
  updateCredentialPassword,
  updateQuestionInBank,
} from '../domain/actions';
import { loadSession, saveSession, SESSION_STORAGE_KEY } from '../domain/storage';
import type { Question, UserSession } from '../types/domain';

describe('Question Bank Edit Action & Session Storage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('updates a seed question in place, preserves id/source/createdAt, and leaves MistakeRecord history intact', () => {
    const base = createInitialState();
    const targetIndex = base.bank.findIndex((q) => q.id === 'gram-e-01');
    expect(targetIndex).toBeGreaterThanOrEqual(0);
    const original = base.bank[targetIndex];

    const sub = recordAssessmentSubmission(base, {
      assignmentId: 'assign-core',
      assignmentTitle: 'Core Check',
      startedAt: '2026-03-01T10:00:00.000Z',
      items: [{ sectionNumber: 1, question: original }],
      answers: { [original.id]: ((original.correctIndex + 1) % 4) as 0 | 1 | 2 | 3 },
    });

    const edited: Question = {
      ...original,
      prompt: 'Updated grammar prompt for seed question.',
      options: ['Choice 1', 'Choice 2', 'Choice 3', 'Choice 4'],
      correctIndex: 2,
      explanation: 'Updated explanation for future attempts.',
      source: 'teacher',
      createdAt: '2099-01-01T00:00:00.000Z',
    };

    const next = updateQuestionInBank(sub.nextState, edited);
    expect(next.bank).toHaveLength(sub.nextState.bank.length);
    const updated = next.bank[targetIndex];
    expect(updated.id).toBe(original.id);
    expect(updated.source).toBe('seed');
    expect(updated.createdAt).toBe(original.createdAt);
    expect(updated.prompt).toBe('Updated grammar prompt for seed question.');
    expect(updated.correctIndex).toBe(2);

    expect(next.mistakes[0].prompt).toBe(original.prompt);
    expect(next.mistakes[0].correctIndex).toBe(original.correctIndex);
  });

  it('updates a teacher question and strips stale skill-specific media fields when skill changes', () => {
    const base = createInitialState();
    const teacherListening: Question = {
      id: 'teacher-q-custom-1',
      skill: 'listening',
      difficulty: 'medium',
      prompt: 'What was the speaker summarizing?',
      options: ['Option A', 'Option B', 'Option C', 'Option D'],
      correctIndex: 1,
      explanation: 'Listen to the opening thesis.',
      source: 'teacher',
      createdAt: '2026-03-01T09:00:00.000Z',
      youtube: {
        url: 'https://www.youtube.com/watch?v=XakoA2D0Okw',
        videoId: 'XakoA2D0Okw',
        title: 'Listening Clip',
        channel: 'TED-Ed',
      },
    };

    const withTeacher = addQuestionsToBank(base, [teacherListening]);
    const switchedToReading = updateQuestionInBank(withTeacher, {
      ...teacherListening,
      skill: 'reading',
      difficulty: 'hard',
      passageId: 'teacher-pass-1',
      passage: {
        id: 'teacher-pass-1',
        title: 'Printing History',
        topic: 'History',
        paragraphs: ['Movable type reshaped literacy across cities.'],
      },
    });

    const readingResult = switchedToReading.bank[0];
    expect(readingResult.skill).toBe('reading');
    expect(readingResult.difficulty).toBe('hard');
    expect(readingResult.youtube).toBeUndefined();
    expect(readingResult.passage?.title).toBe('Printing History');
    expect(readingResult.source).toBe('teacher');
    expect(readingResult.createdAt).toBe('2026-03-01T09:00:00.000Z');

    const switchedToGrammar = updateQuestionInBank(switchedToReading, {
      ...readingResult,
      skill: 'grammar',
    });

    const grammarResult = switchedToGrammar.bank[0];
    expect(grammarResult.skill).toBe('grammar');
    expect(grammarResult.passage).toBeUndefined();
    expect(grammarResult.passageId).toBeUndefined();
    expect(grammarResult.youtube).toBeUndefined();
  });

  it('returns state unchanged when updateQuestionInBank cannot find the question id', () => {
    const base = createInitialState();
    const missing: Question = {
      ...base.bank[0],
      id: 'non-existent-id',
      prompt: 'Should not be added.',
    };

    const next = updateQuestionInBank(base, missing);
    expect(next).toBe(base);
  });

  it('saves, loads, and clears UserSession cleanly', () => {
    expect(loadSession()).toBeNull();

    const studentSession: UserSession = {
      role: 'student',
      accessId: DEMO_STUDENT_ID,
      instituteId: '00001',
      teacherCode: '1',
      displayName: 'Demo Student',
      signedInAt: '2026-03-01T12:00:00.000Z',
    };
    expect(saveSession(studentSession)).toBeNull();
    expect(loadSession()).toEqual(studentSession);
    expect(window.sessionStorage.getItem(SESSION_STORAGE_KEY)).not.toBeNull();
    expect(window.localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();

    const teacherSession: UserSession = {
      role: 'teacher',
      accessId: DEMO_TEACHER_ID,
      instituteId: '00001',
      teacherCode: '1',
      displayName: 'Demo Teacher',
      signedInAt: '2026-03-01T12:05:00.000Z',
    };
    expect(saveSession(teacherSession)).toBeNull();
    expect(loadSession()).toEqual(teacherSession);

    expect(saveSession(null)).toBeNull();
    expect(loadSession()).toBeNull();
  });

  it('falls back to null when stored session data is malformed or invalid', () => {
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, '{not-valid-json');
    expect(loadSession()).toBeNull();

    window.sessionStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ role: 'admin', displayName: 'Invalid' }),
    );
    expect(loadSession()).toBeNull();

    window.sessionStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ role: 'student', displayName: '   ' }),
    );
    expect(loadSession()).toBeNull();

    window.sessionStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ role: 'student', accessId: 'STU-1001', displayName: 'Legacy User' }),
    );
    expect(loadSession()).toBeNull();

    const adminSession: UserSession = {
      role: 'admin',
      accessId: DEMO_ADMIN_ID,
      displayName: 'LanguaLab Startup Admin',
      signedInAt: '2026-04-01T12:00:00.000Z',
    };
    saveSession(adminSession);
    expect(loadSession()).toEqual({
      ...adminSession,
      instituteId: 'ECLSL',
      teacherCode: '1',
    });
  });

  it('returns an error message when saveSession encounters a storage failure', () => {
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    const err = saveSession({
      role: 'student',
      displayName: 'Demo Student',
      handle: '@student',
      signedInAt: '2026-03-01T12:00:00.000Z',
    });

    expect(err).toContain('Unable to persist sign-in session');
    setItemSpy.mockRestore();
  });

  it('authenticates hierarchical Teacher & Student IDs with SHA-256 salted passwords, supports provisioning, and protects demo IDs', () => {
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );

    const sampleHash = hashPassword('MyPass#123', 'TCH-00001-1');
    expect(verifyPassword('MyPass#123', sampleHash)).toBe(true);
    expect(verifyPassword('WrongPass', sampleHash)).toBe(false);

    const base = createInitialState();

    const demoStudentAuth = authenticateAccessCredential(
      base.accessIds,
      `  ${DEMO_STUDENT_ID.toLowerCase()}  `,
      DEMO_STUDENT_PASSWORD,
    );
    expect(demoStudentAuth.ok).toBe(true);

    const wrongPwAuth = authenticateAccessCredential(base.accessIds, DEMO_TEACHER_ID, 'bad-password');
    expect(wrongPwAuth.ok).toBe(false);

    const demoTeacherAuth = authenticateAccessCredential(
      base.accessIds,
      DEMO_TEACHER_ID,
      DEMO_TEACHER_PASSWORD,
    );
    expect(demoTeacherAuth.ok).toBe(true);

    // Teacher 1 should only manage STU-00001-1-* students (100 total), not STU-00001-2-1.
    const teacher1Students = getStudentsForTeacher(base.accessIds, 'TCH-00001-1');
    expect(teacher1Students).toHaveLength(100);
    expect(teacher1Students[0].id).toBe('STU-00001-1-1');
    expect(teacher1Students[99].id).toBe('STU-00001-1-100');
    expect(teacher1Students.every((s) => s.id.startsWith('STU-00001-1-'))).toBe(true);
    expect(teacher1Students.some((s) => s.id === 'STU-00001-2-1')).toBe(false);

    // Every default credential (admin, 10 teachers, 1000 class students, 100 individual students) authenticates with 123456.
    expect(base.accessIds).toHaveLength(1111);
    expect(authenticateAccessCredential(base.accessIds, 'TCH-00001-10', '123456').ok).toBe(true);
    expect(authenticateAccessCredential(base.accessIds, 'STU-00001-10-100', '123456').ok).toBe(true);
    expect(authenticateAccessCredential(base.accessIds, 'STU-00000-0-1', '123456').ok).toBe(true);
    expect(authenticateAccessCredential(base.accessIds, 'STU-00000-0-100', '123456').ok).toBe(true);

    const mismatchedStudent = buildAccessCredential(base.accessIds, 'student', {
      teacherId: 'TCH-00001-1',
      customId: 'STU-00001-2-9',
      password: 'ValidPass1',
    });
    expect('error' in mismatchedStudent).toBe(true);

    const weakPw = buildAccessCredential(base.accessIds, 'student', {
      teacherId: 'TCH-00001-1',
      password: '123',
    });
    expect('error' in weakPw).toBe(true);

    // TCH-00001-1 is pre-seeded at its 100/100 quota; freeing one seat lets us test provisioning + password reset cleanly.
    const withOpenSeat = base.accessIds.filter((c) => c.id !== 'STU-00001-1-100');
    const createdStudent = buildAccessCredential(withOpenSeat, 'student', {
      teacherId: 'TCH-00001-1',
      customId: 'STU-00001-1-101',
      label: 'Maya Patel',
      password: 'MayaPass99',
    });
    expect('credential' in createdStudent).toBe(true);
    if ('credential' in createdStudent) {
      const added = addAccessCredential({ ...base, accessIds: withOpenSeat }, createdStudent.credential);
      expect(
        authenticateAccessCredential(added.accessIds, 'stu-00001-1-101', 'MayaPass99').ok,
      ).toBe(true);

      const updatedPw = updateCredentialPassword(added, 'STU-00001-1-101', 'NewMaya#2026');
      expect('nextState' in updatedPw).toBe(true);
      if ('nextState' in updatedPw) {
        expect(
          authenticateAccessCredential(updatedPw.nextState.accessIds, 'STU-00001-1-101', 'MayaPass99').ok,
        ).toBe(false);
        expect(
          authenticateAccessCredential(updatedPw.nextState.accessIds, 'STU-00001-1-101', 'NewMaya#2026').ok,
        ).toBe(true);
      }

      const protectedDemo = removeAccessCredential(added, DEMO_TEACHER_ID);
      expect(protectedDemo.accessIds).toHaveLength(added.accessIds.length);

      const revoked = removeAccessCredential(added, 'STU-00001-1-101');
      expect(resolveAccessCredential(revoked.accessIds, 'STU-00001-1-101')).toBeNull();
    }

    const provisioned = provisionInstituteInState(base, {
      instituteId: '00002',
      instituteName: 'Beacon Institute',
      teacherCount: 2,
      studentsPerTeacher: 2,
      teacherPassword: 'BeaconTeach1',
      studentPassword: 'BeaconStudy1',
    });
    expect('nextState' in provisioned).toBe(true);
    if ('nextState' in provisioned) {
      expect(provisioned.receipts.map((r) => r.id)).toEqual([
        'TCH-00002-1',
        'STU-00002-1-1',
        'STU-00002-1-2',
        'TCH-00002-2',
        'STU-00002-2-1',
        'STU-00002-2-2',
      ]);
      expect(
        authenticateAccessCredential(provisioned.nextState.accessIds, 'TCH-00002-2', 'BeaconTeach1').ok,
      ).toBe(true);
      expect(
        authenticateAccessCredential(provisioned.nextState.accessIds, 'STU-00002-2-2', 'BeaconStudy1').ok,
      ).toBe(true);

      const overwriteMismatch = provisionInstituteInState(provisioned.nextState, {
        instituteId: '00002',
        instituteName: 'Wrong Name Academy',
        teacherCount: 1,
        studentsPerTeacher: 1,
      });
      expect('error' in overwriteMismatch).toBe(true);
    }

    // Authenticated Startup Admin provisioning workflow
    expect(DEMO_ADMIN_ID).toBe('ADM-ECLSL-1');
    expect(DEMO_ADMIN_PASSWORD).toBe('123456');
    const adminAuth = authenticateAccessCredential(
      base.accessIds,
      DEMO_ADMIN_ID,
      DEMO_ADMIN_PASSWORD,
    );
    expect(adminAuth.ok).toBe(true);
    if (adminAuth.ok) {
      expect(adminAuth.credential.role).toBe('admin');
    }

    const withNewInst = registerInstituteInState(base, {
      instituteId: '00003',
      instituteName: 'Meridian Prep',
      purchasedTeacherSeats: 2,
      purchasedStudentSeats: 5,
    });
    expect('nextState' in withNewInst).toBe(true);
    if ('nextState' in withNewInst) {
      const issuedTeacher = issueTeacherInState(withNewInst.nextState, {
        instituteId: '00003',
        label: 'Prof. Kabir Sen',
        password: 'MeridianTch1',
        studentSeatLimit: 2,
      });
      expect('nextState' in issuedTeacher).toBe(true);
      if ('nextState' in issuedTeacher) {
        expect(issuedTeacher.receipt.id).toBe('TCH-00003-1');
        expect(
          authenticateAccessCredential(issuedTeacher.nextState.accessIds, 'TCH-00003-1', 'MeridianTch1').ok,
        ).toBe(true);

        const allocated = allocateStudentsInState(issuedTeacher.nextState, {
          teacherId: 'TCH-00003-1',
          count: 2,
          studentPassword: 'MeridianStu1',
          labelPrefix: 'Cohort A',
        });
        expect('nextState' in allocated).toBe(true);
        if ('nextState' in allocated) {
          expect(allocated.receipts.map((r) => r.id)).toEqual(['STU-00003-1-1', 'STU-00003-1-2']);
          expect(
            authenticateAccessCredential(allocated.nextState.accessIds, 'STU-00003-1-2', 'MeridianStu1').ok,
          ).toBe(true);

          const teacherOverQuota = buildAccessCredential(allocated.nextState.accessIds, 'student', {
            teacherId: 'TCH-00003-1',
            password: 'OverQuotaPass1',
          });
          expect('error' in teacherOverQuota).toBe(true);

          const renamed = updateCredentialLabel(allocated.nextState, 'STU-00003-1-1', 'Aarav Rao');
          expect('nextState' in renamed).toBe(true);
          if ('nextState' in renamed) {
            expect(resolveAccessCredential(renamed.nextState.accessIds, 'STU-00003-1-1')?.label).toBe('Aarav Rao');
          }
          expect('error' in updateCredentialLabel(allocated.nextState, 'STU-00003-1-1', '   ')).toBe(true);
        }
      }
    }
  });
});
