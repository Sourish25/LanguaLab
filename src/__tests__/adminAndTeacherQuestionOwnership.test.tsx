import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { AssessmentsView } from '../components/AssessmentsView';
import { SkillDetailView } from '../components/SkillDetailView';
import { StartupAdminConsole } from '../components/StartupAdminConsole';
import { TeacherStudio } from '../components/TeacherStudio';
import { TestRunner } from '../components/TestRunner';
import { createInitialState } from '../data/seedBank';
import {
  DEMO_ADMIN_ID,
  DEMO_STUDENT_ID,
  DEMO_TEACHER_ID,
  hashPassword,
} from '../domain/accessIds';
import {
  getQuestionAuthorLabel,
  isDefaultClslQuestion,
  scopeStateForStudent,
} from '../domain/actions';
import type { Question } from '../types/domain';

const OTHER_TEACHER_ID = 'TCH-00001-9';
const OTHER_STUDENT_ID = 'STU-00001-9-1';

describe('Admin Set Questions / Question Bank, Teacher ownership scoping, and CLSL/Teacher badges', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  function buildMultiTeacherState() {
    const base = createInitialState();
    base.accessIds.push(
      {
        id: OTHER_TEACHER_ID,
        role: 'teacher',
        instituteId: '00001',
        teacherCode: '2',
        label: 'Prof. Rohan Mehta',
        passwordHash: hashPassword('Teacher#00002', OTHER_TEACHER_ID),
        createdAt: '2026-01-10T09:00:00.000Z',
      },
      {
        id: OTHER_STUDENT_ID,
        role: 'student',
        instituteId: '00001',
        teacherCode: '2',
        studentCode: '1',
        assignedTeacherId: OTHER_TEACHER_ID,
        label: 'Rohan Student',
        passwordHash: hashPassword('Student#00002', OTHER_STUDENT_ID),
        createdAt: '2026-01-10T09:05:00.000Z',
      },
    );

    const teacher1Q: Question = {
      id: 't1-q-1',
      skill: 'grammar',
      difficulty: 'easy',
      topic: 'Tenses',
      prompt: 'Teacher 1 exclusive grammar question prompt?',
      options: ['A', 'B', 'C', 'D'],
      correctIndex: 0,
      explanation: 'T1 explanation',
      source: 'teacher',
      teacherId: DEMO_TEACHER_ID,
      teacherName: 'Demo Teacher',
      createdAt: '2026-12-20T10:00:00.000Z',
    };
    const teacher2Q: Question = {
      id: 't2-q-1',
      skill: 'grammar',
      difficulty: 'easy',
      topic: 'Punctuation',
      prompt: 'Teacher 2 exclusive grammar question prompt?',
      options: ['A', 'B', 'C', 'D'],
      correctIndex: 1,
      explanation: 'T2 explanation',
      source: 'teacher',
      teacherId: OTHER_TEACHER_ID,
      teacherName: 'Prof. Rohan Mehta',
      createdAt: '2026-12-20T11:00:00.000Z',
    };
    base.bank = [...base.bank, teacher1Q, teacher2Q];
    return { base, teacher1Q, teacher2Q };
  }

  it('scopes teacher questions strictly to their own students while keeping CLSL defaults visible to all', () => {
    const { base, teacher1Q, teacher2Q } = buildMultiTeacherState();

    expect(isDefaultClslQuestion(base.bank[0])).toBe(true);
    expect(getQuestionAuthorLabel(base.bank[0])).toBe('CLSL');
    expect(isDefaultClslQuestion(teacher1Q)).toBe(false);
    expect(getQuestionAuthorLabel(teacher1Q)).toBe('Demo Teacher');
    expect(getQuestionAuthorLabel(teacher2Q)).toBe('Prof. Rohan Mehta');

    const stu1Scoped = scopeStateForStudent(base, DEMO_STUDENT_ID);
    expect(stu1Scoped.bank.some((q) => q.id === teacher1Q.id)).toBe(true);
    expect(stu1Scoped.bank.some((q) => q.id === teacher2Q.id)).toBe(false);
    expect(stu1Scoped.bank.some((q) => isDefaultClslQuestion(q))).toBe(true);

    const stu2Scoped = scopeStateForStudent(base, OTHER_STUDENT_ID);
    expect(stu2Scoped.bank.some((q) => q.id === teacher2Q.id)).toBe(true);
    expect(stu2Scoped.bank.some((q) => q.id === teacher1Q.id)).toBe(false);
    expect(stu2Scoped.bank.some((q) => isDefaultClslQuestion(q))).toBe(true);
  });

  it('shows Admin Set Questions and Question Bank with ONLY default CLSL questions (no teacher questions)', () => {
    const { base } = buildMultiTeacherState();
    const adminSession = {
      role: 'admin' as const,
      accessId: DEMO_ADMIN_ID,
      displayName: 'CLSL Admin',
      signedInAt: new Date().toISOString(),
    };

    const { rerender } = render(
      <StartupAdminConsole
        state={base}
        session={adminSession}
        activeTab="bank"
        onRegisterInstitute={() => ({ ok: true })}
        onIssueTeacher={() => ({ ok: false, error: 'noop' })}
        onAllocateStudents={() => ({ ok: false, error: 'noop' })}
        onResetPassword={() => ({ ok: true })}
        onUpdateLabel={() => ({ ok: true })}
        onRevokeCredential={() => ({ ok: true })}
      />,
    );

    expect(screen.queryByRole('navigation', { name: /Admin console sections/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /CLSL Default Question Bank/i })).toBeInTheDocument();
    expect(screen.queryByText(/Teacher 1 exclusive grammar question prompt/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Teacher 2 exclusive grammar question prompt/i)).not.toBeInTheDocument();
    expect(screen.getAllByText('CLSL').length).toBeGreaterThan(0);

    rerender(
      <StartupAdminConsole
        state={base}
        session={adminSession}
        activeTab="questions"
        onRegisterInstitute={() => ({ ok: true })}
        onIssueTeacher={() => ({ ok: false, error: 'noop' })}
        onAllocateStudents={() => ({ ok: false, error: 'noop' })}
        onResetPassword={() => ({ ok: true })}
        onUpdateLabel={() => ({ ok: true })}
        onRevokeCredential={() => ({ ok: true })}
      />,
    );
    expect(screen.getByRole('heading', { name: /Add Questions by Skill & Difficulty/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /English Communication Skills/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^Life Skills$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add Grammar Question/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add Vocabulary Question/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add Listening Question/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add Reading Question/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add Writing Question/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add Speaking Question/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add Thinking Question/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add Feeling Question/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add Collaborating Question/i })).toBeInTheDocument();

    rerender(
      <StartupAdminConsole
        state={base}
        session={adminSession}
        activeTab="author"
        onRegisterInstitute={() => ({ ok: true })}
        onIssueTeacher={() => ({ ok: false, error: 'noop' })}
        onAllocateStudents={() => ({ ok: false, error: 'noop' })}
        onResetPassword={() => ({ ok: true })}
        onUpdateLabel={() => ({ ok: true })}
        onRevokeCredential={() => ({ ok: true })}
      />,
    );
    expect(screen.getByRole('heading', { name: /Set Default CLSL Questions/i })).toBeInTheDocument();
  });

  it('shows Teacher Question Bank with ONLY their own questions (no CLSL defaults or other teachers)', () => {
    const { base } = buildMultiTeacherState();

    render(
      <TeacherStudio
        state={base}
        session={{
          role: 'teacher',
          accessId: DEMO_TEACHER_ID,
          displayName: 'Demo Teacher',
          signedInAt: new Date().toISOString(),
        }}
        activeTab="bank"
        searchQuery=""
        onChangeTab={() => undefined}
        onAddQuestions={() => undefined}
        onUpdateQuestion={() => undefined}
        onDeleteQuestion={() => undefined}
        onUpsertTopicMaterial={() => undefined}
        onAddTopicQuestionSet={() => undefined}
        onPublishAssignment={() => undefined}
        onDeleteAssignment={() => undefined}
        onUpdateAssignmentDueDate={() => undefined}
        onUpsertProgressionDeadline={() => undefined}
        onRemoveProgressionDeadline={() => undefined}
        onAddWritingPrompt={() => undefined}
        onRemoveWritingPrompt={() => undefined}
        onReviewWritingSubmission={() => undefined}
        onAddSpeakingParagraph={() => undefined}
        onRemoveSpeakingParagraph={() => undefined}
        onReviewSpeakingAttempt={() => undefined}
        onSendTeacherMessage={() => undefined}
        onSendTeacherAnnouncement={() => 0}
        onRemoveTeacherMessage={() => undefined}
      />,
    );

    expect(screen.getByRole('heading', { name: /My Question Bank/i })).toBeInTheDocument();
    expect(screen.getByText(/Teacher 1 exclusive grammar question prompt/i)).toBeInTheDocument();
    expect(screen.queryByText(/Teacher 2 exclusive grammar question prompt/i)).not.toBeInTheDocument();
    expect(screen.getByText('Demo Teacher')).toBeInTheDocument();
  });

  it('shows a separate button for Teacher questions on SkillDetailView and renders CLSL vs Teacher badge in TestRunner', async () => {
    const user = userEvent.setup();
    const { base, teacher1Q } = buildMultiTeacherState();
    const stu1Scoped = scopeStateForStudent(base, DEMO_STUDENT_ID);
    let calledSkill = '';

    const { unmount } = render(
      <SkillDetailView
        state={stu1Scoped}
        skill="grammar"
        onBackToHome={() => undefined}
        onStartProgressivePractice={() => undefined}
        onStartSkillMistakeClearance={() => undefined}
        onPracticeTopic={() => undefined}
        onPracticeTeacherQuestions={(sk) => {
          calledSkill = sk;
        }}
      />,
    );

    expect(screen.getByRole('heading', { name: /Questions Set by Demo Teacher/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Practice Demo Teacher's Questions/i }));
    expect(calledSkill).toBe('grammar');
    unmount();

    const defaultQ = base.bank[0];
    render(
      <TestRunner
        mode="assessment"
        assessment={{
          assignmentId: 'badge-check',
          assignmentTitle: 'Badge Check',
          totalRequested: 2,
          totalSelected: 2,
          shortages: [],
          sections: [
            {
              sectionNumber: 1,
              label: 'Section 1',
              difficulty: 'easy',
              requestedCount: 2,
              questions: [defaultQ, teacher1Q],
            },
          ],
          allQuestions: [
            { sectionNumber: 1, question: defaultQ },
            { sectionNumber: 1, question: teacher1Q },
          ],
        }}
        bank={base.bank}
        topicMaterials={base.topicMaterials}
        onSubmitAssessment={() => ({
          attempt: {
            id: 'a1',
            assignmentId: 'badge-check',
            assignmentTitle: 'Badge Check',
            startedAt: new Date().toISOString(),
            completedAt: new Date().toISOString(),
            totalQuestions: 2,
            correctCount: 0,
            wrongCount: 2,
            questionIds: [defaultQ.id, teacher1Q.id],
            wrongQuestionIds: [defaultQ.id, teacher1Q.id],
            sectionSummaries: [],
            questionDetails: [],
          },
          newMistakes: [],
        })}
        onExit={() => undefined}
        onGoToClearMistakes={() => undefined}
      />,
    );

    expect(screen.getByTestId('question-author-badge')).toHaveTextContent('CLSL');
    await user.click(screen.getByRole('button', { name: /Next/i }));
    expect(screen.getByTestId('question-author-badge')).toHaveTextContent('Demo Teacher');
  });

  it('shows teachers only the counts of questions they created on Set Questions (no CLSL defaults)', () => {
    const base = createInitialState();
    const teacherOnlyQ: Question = {
      id: 'tch1-own-vocab',
      skill: 'vocabulary',
      difficulty: 'medium',
      topic: 'Synonyms',
      prompt: 'Own vocabulary item',
      options: ['A', 'B', 'C', 'D'],
      correctIndex: 0,
      explanation: 'Mine',
      source: 'teacher',
      teacherId: DEMO_TEACHER_ID,
      teacherName: 'Demo Teacher',
      createdAt: new Date().toISOString(),
    };
    const stateWithTeacherQ = { ...base, bank: [...base.bank, teacherOnlyQ] };

    render(
      <TeacherStudio
        state={stateWithTeacherQ}
        session={{
          role: 'teacher',
          accessId: DEMO_TEACHER_ID,
          displayName: 'Demo Teacher',
          signedInAt: new Date().toISOString(),
        }}
        activeTab="questions"
        searchQuery=""
        onChangeTab={() => undefined}
        onAddQuestions={() => undefined}
        onUpdateQuestion={() => undefined}
        onDeleteQuestion={() => undefined}
        onUpsertTopicMaterial={() => undefined}
        onAddTopicQuestionSet={() => undefined}
        onPublishAssignment={() => undefined}
        onDeleteAssignment={() => undefined}
        onUpdateAssignmentDueDate={() => undefined}
        onUpsertProgressionDeadline={() => undefined}
        onRemoveProgressionDeadline={() => undefined}
        onAddWritingPrompt={() => undefined}
        onRemoveWritingPrompt={() => undefined}
        onReviewWritingSubmission={() => undefined}
        onAddSpeakingParagraph={() => undefined}
        onRemoveSpeakingParagraph={() => undefined}
        onReviewSpeakingAttempt={() => undefined}
        onSendTeacherMessage={() => undefined}
        onSendTeacherAnnouncement={() => 0}
        onRemoveTeacherMessage={() => undefined}
      />,
    );

    expect(screen.getByRole('button', { name: /View Bank \(1\)/i })).toBeInTheDocument();
    expect(screen.queryByText(/Your Question Distribution/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Default CLSL Bank Distribution/i)).not.toBeInTheDocument();
    expect(screen.getByText(/0 scenario questions across Thinking, Feeling, and Collaborating/i)).toBeInTheDocument();
  });

  it('shows all 9 skills including built-in Life Skills and a sub-section filter in Admin Question Bank', async () => {
    const user = userEvent.setup();
    const base = createInitialState();
    const adminSession = {
      role: 'admin' as const,
      accessId: DEMO_ADMIN_ID,
      displayName: 'CLSL Admin',
      signedInAt: new Date().toISOString(),
    };

    render(
      <StartupAdminConsole
        state={base}
        session={adminSession}
        activeTab="bank"
        onRegisterInstitute={() => ({ ok: true })}
        onIssueTeacher={() => ({ ok: false, error: 'noop' })}
        onAllocateStudents={() => ({ ok: false, error: 'noop' })}
        onResetPassword={() => ({ ok: true })}
        onUpdateLabel={() => ({ ok: true })}
        onRevokeCredential={() => ({ ok: true })}
      />,
    );

    const skillSelect = screen.getByLabelText(/Skill:/i);
    const sectionSelect = screen.getByLabelText(/Sub-Section:/i);
    expect(skillSelect).toBeInTheDocument();
    expect(sectionSelect).toBeDisabled();

    // Built-in Life Skills questions are now visible in Admin Question Bank!
    expect(screen.getAllByText(/Critical Thinking/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Built-in/i).length).toBeGreaterThan(0);

    // Selecting Thinking enables sub-sections right next to Skill
    await user.selectOptions(skillSelect, 'life:thinking');
    expect(sectionSelect).not.toBeDisabled();
    await user.selectOptions(sectionSelect, 'Innovation and Creativity');
    expect(screen.getByText(/4/)).toBeInTheDocument();
    expect(screen.getAllByText(/Innovation and Creativity/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/A viral post claims/i)).not.toBeInTheDocument();
  });

  it('gives Admin a Set Assignment section and shows Admin assignments to both classroom and individual students', async () => {
    const user = userEvent.setup();
    const base = createInitialState();
    const adminSession = {
      role: 'admin' as const,
      accessId: DEMO_ADMIN_ID,
      displayName: 'CLSL Admin',
      signedInAt: new Date().toISOString(),
    };
    const published: Array<Parameters<typeof AssessmentsView>[0]['state']['assignments'][number]> = [];

    render(
      <StartupAdminConsole
        state={base}
        session={adminSession}
        activeTab="distribute"
        onPublishAssignment={(a) => published.push(a)}
        onRegisterInstitute={() => ({ ok: true })}
        onIssueTeacher={() => ({ ok: false, error: 'noop' })}
        onAllocateStudents={() => ({ ok: false, error: 'noop' })}
        onResetPassword={() => ({ ok: true })}
        onUpdateLabel={() => ({ ok: true })}
        onRevokeCredential={() => ({ ok: true })}
      />,
    );

    expect(screen.getByRole('heading', { name: /Set CLSL Assignment/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Set Assignment$/i }));
    await user.type(screen.getByLabelText(/Assignment Title/i), 'National Grammar Challenge');

    // All 9 skills checkboxes exist (including Thinking, Feeling, Collaborating)
    expect(screen.getByRole('checkbox', { name: /^Thinking$/i })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /^Feeling$/i })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /^Collaborating$/i })).toBeInTheDocument();

    // Uncheck other defaults, keep Grammar + check Thinking
    await user.click(screen.getByRole('checkbox', { name: /^Vocabulary$/i }));
    await user.click(screen.getByRole('checkbox', { name: /^Listening$/i }));
    await user.click(screen.getByRole('checkbox', { name: /^Reading$/i }));
    await user.click(screen.getByRole('checkbox', { name: /^Thinking$/i }));

    // Mandatory sub-sections are required so publishing without them is blocked
    expect(screen.getByLabelText(/Grammar Sub-Section/i)).toBeRequired();
    expect(screen.getByLabelText(/Thinking Sub-Section/i)).toBeRequired();
    await user.click(screen.getByRole('button', { name: /Publish Assignment/i }));
    expect(published).toHaveLength(0);

    // Choose mandatory sub-sections for Grammar and Thinking
    await user.selectOptions(screen.getByLabelText(/Grammar Sub-Section/i), 'Tenses');
    await user.selectOptions(screen.getByLabelText(/Thinking Sub-Section/i), 'Critical Thinking');
    await user.click(screen.getByRole('button', { name: /Publish Assignment/i }));

    expect(published).toHaveLength(1);
    expect(published[0].title).toBe('National Grammar Challenge');
    expect(published[0].teacherId).toBe(DEMO_ADMIN_ID);
    expect(published[0].teacherName).toBe('CLSL Admin');
    expect(published[0].topic).toContain('Grammar: Tenses');
    expect(published[0].topic).toContain('Thinking: Critical Thinking');

    // Verify both a classroom student (has teacher) and an individual student (no teacher) see it
    const stateWithAdminAssignment = {
      ...base,
      assignments: [published[0], ...base.assignments],
    };
    const classroomView = render(
      <AssessmentsView
        state={stateWithAdminAssignment}
        assignmentStatuses={new Map()}
        studentTeacherId="TCH-00001-1"
        onStartAssignment={() => undefined}
        onOpenSkill={() => undefined}
        onStartMistakeClearance={() => undefined}
      />,
    );
    expect(
      classroomView.getByRole('heading', { name: /National Grammar Challenge/i }),
    ).toBeInTheDocument();

    classroomView.rerender(
      <AssessmentsView
        state={stateWithAdminAssignment}
        assignmentStatuses={new Map()}
        studentTeacherId={undefined}
        onStartAssignment={() => undefined}
        onOpenSkill={() => undefined}
        onStartMistakeClearance={() => undefined}
      />,
    );
    expect(
      classroomView.getByRole('heading', { name: /National Grammar Challenge/i }),
    ).toBeInTheDocument();
  });
});
