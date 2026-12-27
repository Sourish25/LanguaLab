import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { createInitialState } from '../data/seedBank';
import {
  DEMO_STUDENT_ID,
  DEMO_STUDENT_PASSWORD,
  DEMO_TEACHER_ID,
  DEMO_TEACHER_PASSWORD,
} from '../domain/accessIds';
import { recordAssessmentSubmission, scopeStateForStudent } from '../domain/actions';
import { buildStudentPerformanceWorkbook } from '../domain/excelExport';
import { computeAllSkillCards } from '../domain/levels';

async function signInWithId(
  user: ReturnType<typeof userEvent.setup>,
  id: string,
  password = id.startsWith('TCH-') ? DEMO_TEACHER_PASSWORD : DEMO_STUDENT_PASSWORD,
) {
  const input = screen.getByLabelText(/^Access ID$/i);
  const pwInput = screen.getByLabelText(/^Password$/i);
  await user.clear(input);
  await user.type(input, id);
  await user.clear(pwInput);
  await user.type(pwInput, password);
  await user.click(screen.getByRole('button', { name: /^Sign In$/i }));
}

function readZipEntries(zipBytes: Uint8Array): Map<string, string> {
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  const decoder = new TextDecoder('utf-8');
  const files = new Map<string, string>();
  let offset = 0;

  while (offset + 30 <= zipBytes.length) {
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034b50) break;
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const name = decoder.decode(zipBytes.slice(offset + 30, offset + 30 + nameLen));
    const dataStart = offset + 30 + nameLen + extraLen;
    const content = decoder.decode(zipBytes.slice(dataStart, dataStart + compSize));
    files.set(name, content);
    offset = dataStart + compSize;
  }
  return files;
}

describe('Teacher Home, 6-Skill Difficulty Authoring, ID Filter, Remarks & Excel Export', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete (URL as unknown as { createObjectURL?: unknown }).createObjectURL;
    delete (URL as unknown as { revokeObjectURL?: unknown }).revokeObjectURL;
  });

  it('shows Teacher Home with Set Questions (6 skills + difficulty), Set Assignment, See Assigned Students, and omits removed cards', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    await signInWithId(user, DEMO_TEACHER_ID);

    // Header & removed cards from last 2 screenshots
    expect(screen.queryByText(/Instructor Workspace/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Bank Skill Distribution/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/3-Section Pool Capacity/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/bank questions/i)).not.toBeInTheDocument();

    // Teacher top bar buttons: Home, Assigned Students, Set Assignment, Question Bank (no redundant Set Question or Bulk Upload tabs)
    const teacherNav = screen.getByRole('navigation', { name: /Teacher workspace/i });
    expect(within(teacherNav).getByRole('button', { name: /^Home$/i })).toBeInTheDocument();
    expect(within(teacherNav).getByRole('button', { name: /Assigned Students/i })).toBeInTheDocument();
    expect(within(teacherNav).queryByRole('button', { name: /^Set Question$/i })).not.toBeInTheDocument();
    expect(within(teacherNav).getByRole('button', { name: /^Assignment$/i })).toBeInTheDocument();
    expect(within(teacherNav).queryByRole('button', { name: /^Bulk Upload$/i })).not.toBeInTheDocument();
    expect(within(teacherNav).getByRole('button', { name: /Question Bank/i })).toBeInTheDocument();

    // Teacher Home shows Class Overview widgets; Set Questions tab holds all 6 skill editors
    expect(screen.getByRole('heading', { name: /Class Overview/i })).toBeInTheDocument();
    await user.click(within(teacherNav).getByRole('button', { name: /^Set Questions$/i }));
    for (const skillLabel of ['Grammar', 'Vocabulary', 'Listening', 'Reading', 'Writing', 'Speaking']) {
      expect(
        screen.getByRole('button', { name: new RegExp(`Add ${skillLabel} Question`, 'i') }),
      ).toBeInTheDocument();
    }

    // Add a Vocabulary question with Hard difficulty from Home (locked to Vocabulary, no skill switcher)
    await user.click(screen.getByRole('button', { name: /Add Vocabulary Question/i }));
    expect(screen.getByRole('heading', { name: /Add Vocabulary Question/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/Skill Module/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/YouTube/i)).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/Difficulty & Target Section/i), 'hard');
    fireEvent.change(screen.getByLabelText(/Word \/ Question Prompt/i), {
      target: { value: 'Choose the best synonym for "ubiquitous".' },
    });
    fireEvent.change(screen.getByLabelText(/Option A/i), { target: { value: 'Omnipresent' } });
    fireEvent.change(screen.getByLabelText(/Option B/i), { target: { value: 'Rare' } });
    fireEvent.change(screen.getByLabelText(/Option C/i), { target: { value: 'Fragile' } });
    fireEvent.change(screen.getByLabelText(/Option D/i), { target: { value: 'Silent' } });
    await user.click(screen.getByRole('button', { name: /Save Question to Bank/i }));
    expect(screen.getByText(/Added vocabulary \(hard\) question to the bank/i)).toBeInTheDocument();

    // Return to Teacher Home via brand click, open Set Questions -> Writing, and set Difficulty Category = Hard
    await user.click(screen.getByRole('button', { name: /Return to CLSL home/i }));
    expect(screen.getByRole('heading', { name: /Class Overview/i })).toBeInTheDocument();
    await user.click(within(teacherNav).getByRole('button', { name: /^Set Questions$/i }));
    await user.click(screen.getByRole('button', { name: /Add Writing Question/i }));
    await user.selectOptions(screen.getByLabelText(/Difficulty Category/i), 'hard');
    fireEvent.change(screen.getByLabelText(/^Writing Topic$/i), {
      target: { value: 'AI Ethics in Education' },
    });
    fireEvent.change(screen.getByLabelText(/Writing Instructions \/ Prompt/i), {
      target: { value: 'Evaluate benefits and risks of automated tutoring.' },
    });
    await user.click(screen.getByRole('button', { name: /Publish Writing Topic/i }));
    expect(screen.getByText(/Published writing topic "AI Ethics in Education"/i)).toBeInTheDocument();

    // Open Speaking from Set Questions and set Difficulty Category = Easy
    await user.click(within(teacherNav).getByRole('button', { name: /^Set Questions$/i }));
    await user.click(screen.getByRole('button', { name: /Add Speaking Question/i }));
    await user.selectOptions(screen.getByLabelText(/Difficulty Category/i), 'easy');
    fireEvent.change(screen.getByLabelText(/Paragraph Title/i), {
      target: { value: 'Morning Routines' },
    });
    fireEvent.change(screen.getByLabelText(/Paragraph to Read Out Loud/i), {
      target: { value: 'Students build steady focus when they organize their study space every morning.' },
    });
    await user.click(screen.getByRole('button', { name: /Publish Speaking Paragraph/i }));
    expect(screen.getByText(/Published speaking paragraph "Morning Routines"/i)).toBeInTheDocument();

    // Both Writing and Speaking prompts appear unified with other skills in Question Bank
    await user.click(within(teacherNav).getByRole('button', { name: /Question Bank/i }));
    await user.selectOptions(screen.getByLabelText(/^Skill:/i), 'writing');
    expect(screen.getByText('AI Ethics in Education')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/^Skill:/i), 'speaking');
    expect(screen.getByText('Morning Routines')).toBeInTheDocument();
  });

  it('filters assigned students by ID, sends 6-skill reports next to each ID, and downloads single/all Excel workbooks', async () => {
    const user = userEvent.setup({ delay: null });

    // Seed an assessment attempt for STU-00001-1-1
    const base = createInitialState();
    const q1 = base.bank[0];
    const sub = recordAssessmentSubmission(base, {
      assignmentId: 'assign-1',
      assignmentTitle: 'Weekly Grammar Check',
      startedAt: '2026-05-01T10:00:00.000Z',
      items: [{ sectionNumber: 1, question: q1 }],
      answers: { [q1.id]: q1.correctIndex },
      questionTimingsMs: { [q1.id]: 4000 },
      totalDurationMs: 4000,
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    });
    window.localStorage.setItem('langualab:workspace:v1', JSON.stringify(sub.nextState));

    // Stub URL.createObjectURL & anchor click for Excel download verification (jsdom omits createObjectURL)
    const capturedBlobs: Blob[] = [];
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn((obj: Blob | MediaSource) => {
        if (obj instanceof Blob) capturedBlobs.push(obj);
        return 'blob:mock-xlsx';
      }),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    render(<App />);
    await signInWithId(user, DEMO_TEACHER_ID);
    await user.click(
      within(screen.getByRole('navigation', { name: /Teacher workspace/i })).getByRole('button', {
        name: /Assigned Students/i,
      }),
    );

    // Roster shows ONLY the 3 assigned students (name & ID) without dumping stats, 6-skill cards, or submissions yet
    expect(screen.getByText('STU-00001-1-1')).toBeInTheDocument();
    expect(screen.getByText('STU-00001-1-2')).toBeInTheDocument();
    expect(screen.getByText('STU-00001-1-3')).toBeInTheDocument();
    expect(screen.queryByText(/Final Result \(Accuracy\)/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Student Submissions & Time Taken Per Question/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Send Remark \/ Warning/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Share Report, Remark or Warning/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Sent Remarks & Warnings/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Assigned Student IDs/i })).not.toBeInTheDocument();

    // Filter on the basis of Student ID
    const idFilterInput = screen.getByLabelText(/Filter ID:/i);
    await user.type(idFilterInput, 'STU-00001-1-2');
    expect(screen.queryByRole('button', { name: /STU-00001-1-1(?!\d)/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /STU-00001-1-2(?!\d)/i })).toBeInTheDocument();
    await user.clear(idFilterInput);
    expect(screen.getByRole('button', { name: /STU-00001-1-1(?!\d)/i })).toBeInTheDocument();

    // Download All Excel from roster
    await user.click(screen.getByRole('button', { name: /Download All Reports \(Excel\)/i }));
    expect(clickSpy).toHaveBeenCalledTimes(1);

    // Click STU-00001-1-1 to access progress, performance, time taken, 6 skill buttons & 7th Assignments button
    await user.click(screen.getByRole('button', { name: /Demo Student.*STU-00001-1-1/i }));
    expect(screen.getByText(/Final Result \(Accuracy\)/i)).toBeInTheDocument();
    expect(screen.getAllByText(/100% \(1\/1\)/i).length).toBeGreaterThanOrEqual(1);

    const detailNav = screen.getByRole('group', { name: /Skill and assignment views for STU-00001-1-1/i });
    const navButtons = within(detailNav).getAllByRole('button');
    expect(navButtons).toHaveLength(7);
    expect(within(detailNav).getByRole('button', { name: /^Grammar/i })).toBeInTheDocument();
    expect(within(detailNav).getByRole('button', { name: /^Vocabulary/i })).toBeInTheDocument();
    expect(within(detailNav).getByRole('button', { name: /^Listening/i })).toBeInTheDocument();
    expect(within(detailNav).getByRole('button', { name: /^Reading/i })).toBeInTheDocument();
    expect(within(detailNav).getByRole('button', { name: /^Writing/i })).toBeInTheDocument();
    expect(within(detailNav).getByRole('button', { name: /^Speaking/i })).toBeInTheDocument();
    expect(within(detailNav).getByRole('button', { name: /^Assignments/i })).toBeInTheDocument();

    // Switch to Assignments (7th button) and inspect the submitted assessment & timing table
    await user.click(within(detailNav).getByRole('button', { name: /^Assignments/i }));
    expect(screen.getByText('Weekly Grammar Check')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /Per-question timing for Weekly Grammar Check/i })).toBeInTheDocument();

    // 1-click Excel download for this single student
    await user.click(screen.getByRole('button', { name: /^Download Excel$/i }));
    expect(clickSpy).toHaveBeenCalledTimes(2);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    expect(screen.getByText(/Downloaded Excel report \(CLSL_Report_STU-00001-1-1\.xlsx\)/i)).toBeInTheDocument();
    expect(capturedBlobs).toHaveLength(2);

    // Verify generated .xlsx binary ZIP structure & XML content directly (including special XML chars & 0-attempt student)
    const stu1Scoped = scopeStateForStudent(sub.nextState, DEMO_STUDENT_ID);
    const workbookBytes = buildStudentPerformanceWorkbook([
      {
        studentId: DEMO_STUDENT_ID,
        displayName: 'Demo & <Student>',
        attempts: stu1Scoped.attempts,
        totalQuestions: 1,
        totalCorrect: 1,
        accuracyPercent: 100,
        totalDurationMs: 4000,
        avgQuestionMs: 4000,
        unresolvedMistakes: 0,
        clearedMistakes: 0,
        integrityBlockedCount: 0,
        focusLossCount: 0,
        flaggedExpressiveCount: 0,
        skillLevels: computeAllSkillCards(stu1Scoped),
        messages: [],
      },
      {
        studentId: 'STU-00001-1-2',
        displayName: 'Student 1-2',
        attempts: [],
        totalQuestions: 0,
        totalCorrect: 0,
        accuracyPercent: null,
        totalDurationMs: 0,
        avgQuestionMs: null,
        unresolvedMistakes: 0,
        clearedMistakes: 0,
        integrityBlockedCount: 0,
        focusLossCount: 0,
        flaggedExpressiveCount: 0,
        skillLevels: computeAllSkillCards(scopeStateForStudent(sub.nextState, 'STU-00001-1-2')),
        messages: [],
      },
    ]);

    // Valid ZIP header magic bytes PK\x03\x04
    expect(workbookBytes[0]).toBe(0x50);
    expect(workbookBytes[1]).toBe(0x4b);
    expect(workbookBytes[2]).toBe(0x03);
    expect(workbookBytes[3]).toBe(0x04);

    const zipEntries = readZipEntries(workbookBytes);
    expect(zipEntries.has('[Content_Types].xml')).toBe(true);
    expect(zipEntries.has('xl/workbook.xml')).toBe(true);
    expect(zipEntries.has('xl/styles.xml')).toBe(true);
    expect(zipEntries.get('xl/styles.xml')).toContain('<cellStyle name="Normal"');
    expect(zipEntries.has('xl/worksheets/sheet1.xml')).toBe(true);
    expect(zipEntries.has('xl/worksheets/sheet2.xml')).toBe(true);
    expect(zipEntries.has('xl/worksheets/sheet3.xml')).toBe(true);

    const sheet1 = zipEntries.get('xl/worksheets/sheet1.xml')!;
    expect(sheet1).toContain('Demo &amp; &lt;Student&gt;');
    expect(sheet1).toContain('100% (1/1)');
    expect(sheet1).toContain('No assessments yet');

    const sheet2 = zipEntries.get('xl/worksheets/sheet2.xml')!;
    for (const sk of ['Grammar', 'Vocabulary', 'Listening', 'Reading', 'Writing', 'Speaking']) {
      expect(sheet2).toContain(sk);
    }

    const sheet3 = zipEntries.get('xl/worksheets/sheet3.xml')!;
    expect(sheet3).toContain('Weekly Grammar Check');
  });

  it('lets teachers click a student, inspect all 6 skill buttons + 7th Assignments button, and send remarks/warnings', async () => {
    const user = userEvent.setup({ delay: null });
    const base = createInitialState();
    const grammarQ = base.bank.find((q) => q.skill === 'grammar')!;
    const vocabQ = base.bank.find((q) => q.skill === 'vocabulary')!;
    const sub = recordAssessmentSubmission(base, {
      assignmentId: 'teacher-assign-demo',
      assignmentTitle: 'Unit 1 Checkpoint',
      startedAt: '2026-05-01T10:00:00.000Z',
      items: [
        { sectionNumber: 1, question: grammarQ },
        { sectionNumber: 1, question: vocabQ },
      ],
      answers: {
        [grammarQ.id]: grammarQ.correctIndex,
        [vocabQ.id]: (vocabQ.correctIndex + 1) % 4,
      },
      questionTimingsMs: { [grammarQ.id]: 5000, [vocabQ.id]: 8000 },
      totalDurationMs: 13000,
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    });
    const seededWithAssignment = {
      ...sub.nextState,
      assignments: [
        {
          id: 'teacher-assign-demo',
          title: 'Unit 1 Checkpoint',
          description: 'Grammar and vocabulary check.',
          skills: ['grammar', 'vocabulary'] as ('grammar' | 'vocabulary')[],
          sections: [
            { sectionNumber: 1 as const, label: 'Section 1', difficulty: 'easy' as const, questionCount: 2 },
            { sectionNumber: 2 as const, label: 'Section 2', difficulty: 'medium' as const, questionCount: 0 },
            { sectionNumber: 3 as const, label: 'Section 3', difficulty: 'hard' as const, questionCount: 0 },
          ],
          createdBy: 'teacher' as const,
          teacherId: DEMO_TEACHER_ID,
          teacherName: 'Demo Teacher',
          createdAt: '2026-05-01T09:00:00.000Z',
          preventRepeat: true,
        },
        ...sub.nextState.assignments,
      ],
      writingSubmissions: [
        {
          id: 'ws-1',
          promptId: base.writingPrompts[0].id,
          topic: base.writingPrompts[0].topic,
          minWords: base.writingPrompts[0].minWords,
          maxWords: base.writingPrompts[0].maxWords,
          studentId: DEMO_STUDENT_ID,
          studentName: 'Demo Student',
          responseText: 'Clear analytical paragraph written carefully for practice.',
          wordCount: 7,
          timeSpentMs: 42000,
          submittedAt: '2026-05-01T10:15:00.000Z',
        },
      ],
      speakingAttempts: [
        {
          id: 'sp-1',
          paragraphId: base.speakingParagraphs[0].id,
          title: base.speakingParagraphs[0].title,
          topic: base.speakingParagraphs[0].topic,
          targetParagraph: base.speakingParagraphs[0].paragraph,
          spokenTranscript: 'Students build steady focus every day.',
          targetWordCount: 10,
          matchedWordCount: 6,
          accuracyPercent: 60,
          durationMs: 15000,
          wordsPerMinute: 120,
          recognitionUsed: true,
          studentId: DEMO_STUDENT_ID,
          studentName: 'Demo Student',
          submittedAt: '2026-05-01T10:20:00.000Z',
        },
      ],
    };
    window.localStorage.setItem('langualab:workspace:v1', JSON.stringify(seededWithAssignment));

    render(<App />);

    await signInWithId(user, DEMO_TEACHER_ID);
    await user.click(
      within(screen.getByRole('navigation', { name: /Teacher workspace/i })).getByRole('button', {
        name: /Assigned Students/i,
      }),
    );

    // Click Demo Student (STU-00001-1-1)
    await user.click(screen.getByRole('button', { name: /Demo Student.*STU-00001-1-1/i }));

    // Verify all 6 skill buttons + separate 7th Assignments button switch detail views
    const detailNav = screen.getByRole('group', { name: /Skill and assignment views for STU-00001-1-1/i });
    expect(screen.getByRole('region', { name: /Grammar details for STU-00001-1-1/i })).toBeInTheDocument();
    expect(screen.getByText(grammarQ.prompt)).toBeInTheDocument();

    await user.click(within(detailNav).getByRole('button', { name: /^Vocabulary/i }));
    const vocabSection = screen.getByRole('region', { name: /Vocabulary details for STU-00001-1-1/i });
    expect(vocabSection).toBeInTheDocument();
    expect(within(vocabSection).getAllByText(vocabQ.prompt).length).toBeGreaterThanOrEqual(2);

    await user.click(within(detailNav).getByRole('button', { name: /^Listening/i }));
    expect(screen.getByRole('region', { name: /Listening details for STU-00001-1-1/i })).toBeInTheDocument();
    expect(screen.getByText(/No Listening Questions Attempted Yet/i)).toBeInTheDocument();

    await user.click(within(detailNav).getByRole('button', { name: /^Reading/i }));
    expect(screen.getByRole('region', { name: /Reading details for STU-00001-1-1/i })).toBeInTheDocument();
    expect(screen.getByText(/No Reading Questions Attempted Yet/i)).toBeInTheDocument();

    await user.click(within(detailNav).getByRole('button', { name: /^Writing/i }));
    expect(screen.getByRole('region', { name: /Writing details for STU-00001-1-1/i })).toBeInTheDocument();
    expect(screen.getByText(/Clear analytical paragraph written carefully for practice\./i)).toBeInTheDocument();

    await user.click(within(detailNav).getByRole('button', { name: /^Speaking/i }));
    expect(screen.getByRole('region', { name: /Speaking details for STU-00001-1-1/i })).toBeInTheDocument();
    expect(screen.getByText(/Students build steady focus every day\./i)).toBeInTheDocument();

    await user.click(within(detailNav).getByRole('button', { name: /^Assignments/i }));
    const assignmentsSection = screen.getByRole('region', { name: /Assignments details for STU-00001-1-1/i });
    expect(within(assignmentsSection).getAllByText('Unit 1 Checkpoint').length).toBeGreaterThanOrEqual(2);
    expect(within(assignmentsSection).getByText(/Pending \(1\)/i)).toBeInTheDocument();

    // Send Remark and Warning for STU-00001-1-1
    await user.click(screen.getByRole('button', { name: /Send Remark \/ Warning/i }));
    await user.click(screen.getByRole('button', { name: /Insert 6-Skill Summary/i }));
    expect(
      (screen.getByLabelText(/Message for Demo Student/i) as HTMLTextAreaElement).value,
    ).toContain('Demo Student (STU-00001-1-1)');
    await user.click(screen.getByRole('button', { name: /^Send Remark$/i }));
    expect(screen.getByText(/Remark sent to Demo Student \(STU-00001-1-1\)/i)).toBeInTheDocument();

    // Send a warning as well
    await user.click(screen.getByRole('button', { name: /Send Remark \/ Warning/i }));
    await user.selectOptions(
      screen.getByLabelText(/Message type for STU-00001-1-1/i),
      'warning',
    );
    await user.type(
      screen.getByLabelText(/Message for Demo Student/i),
      'Please avoid rushing through Reading passages.',
    );
    await user.click(screen.getByRole('button', { name: /^Send Warning$/i }));
    expect(screen.getByText(/Warning sent to Demo Student \(STU-00001-1-1\)/i)).toBeInTheDocument();

    const sentList = screen.getByRole('list', { name: /Messages for STU-00001-1-1/i });
    expect(within(sentList).getByText(/Please avoid rushing through Reading passages\./i)).toBeInTheDocument();

    // Back to Assigned Students returns to clean name/ID roster, and 0-attempt student shows empty states cleanly
    await user.click(screen.getByRole('button', { name: /Back to Assigned Students/i }));
    expect(screen.getByRole('heading', { name: /^Assigned Students$/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Student 1-2(?:\s|$).*STU-00001-1-2(?!\d)/i }));
    expect(screen.getByText('No attempts')).toBeInTheDocument();

    // Sign in as STU-00001-1-1 and verify both messages appear on Home
    await user.click(screen.getByRole('button', { name: /^Sign Out$/i }));
    await signInWithId(user, DEMO_STUDENT_ID);
    const messagesSection = await screen.findByRole('region', {
      name: /Teacher remarks and warnings/i,
    });
    expect(within(messagesSection).getByText(/^Teacher Remark$/i)).toBeInTheDocument();
    expect(within(messagesSection).getByText(/^Teacher Warning$/i)).toBeInTheDocument();
    expect(
      within(messagesSection).getByText(/Please avoid rushing through Reading passages\./i),
    ).toBeInTheDocument();
  });

  it('uses latest assignment attempt (not oldest), isolates unattributed records, and keeps skill timings intact under search filtering', async () => {
    const user = userEvent.setup({ delay: null });
    const base = createInitialState();
    const grammarQ1 = base.bank.find((q) => q.skill === 'grammar' && q.difficulty === 'easy')!;
    const grammarQ2 = base.bank.find(
      (q) => q.skill === 'grammar' && q.difficulty === 'easy' && q.id !== grammarQ1.id,
    )!;

    // Attempt 1 (oldest): 1/2 wrong, 4s
    const attempt1 = recordAssessmentSubmission(base, {
      assignmentId: 'teacher-assign-retry',
      assignmentTitle: 'Retry Checkpoint',
      startedAt: '2026-05-01T09:00:00.000Z',
      items: [
        { sectionNumber: 1, question: grammarQ1 },
        { sectionNumber: 1, question: grammarQ2 },
      ],
      answers: {
        [grammarQ1.id]: grammarQ1.correctIndex,
        [grammarQ2.id]: (grammarQ2.correctIndex + 1) % 4,
      },
      questionTimingsMs: { [grammarQ1.id]: 2000, [grammarQ2.id]: 2000 },
      totalDurationMs: 4000,
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    });

    // Attempt 2 (latest): 2/2 correct, 11s; also clear the mistake from Attempt 1
    const attempt2 = recordAssessmentSubmission(attempt1.nextState, {
      assignmentId: 'teacher-assign-retry',
      assignmentTitle: 'Retry Checkpoint',
      startedAt: '2026-05-01T10:00:00.000Z',
      items: [
        { sectionNumber: 1, question: grammarQ1 },
        { sectionNumber: 1, question: grammarQ2 },
      ],
      answers: {
        [grammarQ1.id]: grammarQ1.correctIndex,
        [grammarQ2.id]: grammarQ2.correctIndex,
      },
      questionTimingsMs: { [grammarQ1.id]: 5000, [grammarQ2.id]: 6000 },
      totalDurationMs: 11000,
      student: { accessId: DEMO_STUDENT_ID, displayName: 'Demo Student' },
    });

    const seededState = {
      ...attempt2.nextState,
      // Clear Attempt 1's mistake so assignment status becomes Passed
      mistakes: [
        ...attempt2.nextState.mistakes.map((m) => ({
          ...m,
          status: 'cleared' as const,
          clearedAt: '2026-05-01T10:05:00.000Z',
        })),
        // Inject an unattributed legacy mistake that must NOT bleed into STU-00001-1-2
        {
          id: 'unattributed-mistake',
          questionId: grammarQ1.id,
          skill: 'grammar' as const,
          difficulty: 'easy' as const,
          topic: 'Legacy Topic',
          prompt: 'Legacy unattributed prompt',
          options: grammarQ1.options,
          selectedIndex: 0,
          correctIndex: grammarQ1.correctIndex,
          explanation: 'Legacy explanation',
          assignmentId: 'legacy-assign',
          assignmentTitle: 'Legacy Assign',
          sectionNumber: 1 as const,
          attemptCount: 1,
          lastAttemptAt: '2026-05-01T08:00:00.000Z',
          status: 'unresolved' as const,
        },
      ],
      assignments: [
        {
          id: 'teacher-assign-retry',
          title: 'Retry Checkpoint',
          description: 'Two grammar items.',
          skills: ['grammar'] as ('grammar')[],
          sections: [
            { sectionNumber: 1 as const, label: 'Section 1', difficulty: 'easy' as const, questionCount: 2 },
            { sectionNumber: 2 as const, label: 'Section 2', difficulty: 'medium' as const, questionCount: 0 },
            { sectionNumber: 3 as const, label: 'Section 3', difficulty: 'hard' as const, questionCount: 0 },
          ],
          createdBy: 'teacher' as const,
          teacherId: DEMO_TEACHER_ID,
          teacherName: 'Demo Teacher',
          createdAt: '2026-05-01T08:00:00.000Z',
          preventRepeat: false,
        },
        ...attempt2.nextState.assignments,
      ],
      writingSubmissions: [
        {
          id: 'ws-search-1',
          promptId: base.writingPrompts[0].id,
          topic: 'Solar Microgrids',
          minWords: 50,
          maxWords: 150,
          studentId: DEMO_STUDENT_ID,
          studentName: 'Demo Student',
          responseText: 'Community solar microgrids improve reliability.',
          wordCount: 5,
          timeSpentMs: 12000,
          submittedAt: '2026-05-01T10:30:00.000Z',
        },
      ],
    };
    window.localStorage.setItem('langualab:workspace:v1', JSON.stringify(seededState));

    render(<App />);
    await signInWithId(user, DEMO_TEACHER_ID);
    await user.click(
      within(screen.getByRole('navigation', { name: /Teacher workspace/i })).getByRole('button', {
        name: /Assigned Students/i,
      }),
    );

    // Top-bar search matches student via Writing submission topic on Roster
    await user.click(screen.getByRole('button', { name: /Search workspace/i }));
    const searchInput = screen.getByRole('searchbox', {
      name: /Filter question bank and assignments/i,
    });
    await user.type(searchInput, 'Solar Microgrids');
    expect(screen.getByRole('button', { name: /Demo Student.*STU-00001-1-1/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /STU-00001-1-2/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Clear search filter/i }));

    // Open STU-00001-1-1 and check Grammar total time remains 15s (4s + 11s) even when searching a non-matching term
    await user.click(screen.getByRole('button', { name: /Demo Student.*STU-00001-1-1/i }));
    expect(screen.getByText(/15s \(4s\/Q\)/i)).toBeInTheDocument();

    const detailSearch = screen.getByRole('searchbox', {
      name: /Filter question bank and assignments/i,
    });
    await user.type(detailSearch, 'zzzznonexistent');
    expect(screen.getByText(/15s \(4s\/Q\)/i)).toBeInTheDocument();
    expect(screen.getByText(/No Grammar Attempts Match Current Search/i)).toBeInTheDocument();
    expect(screen.queryByText(/No Grammar Questions Attempted Yet/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Clear search filter/i }));

    // Switch to Assignments (7th button): must show LATEST attempt (2/2, 100%, 11s), NOT Attempt 1 (1/2, 50%, 4s)
    const detailNav = screen.getByRole('group', { name: /Skill and assignment views for STU-00001-1-1/i });
    await user.click(within(detailNav).getByRole('button', { name: /^Assignments/i }));
    expect(screen.getByText(/Latest Score: 2\/2 \(100%\) · Time Taken: 11s/i)).toBeInTheDocument();
    expect(screen.queryByText(/Latest Score: 1\/2 \(50%\)/i)).not.toBeInTheDocument();

    // Unattributed legacy mistake must NOT bleed into STU-00001-1-2 (both overview & Grammar skill show 0 pending · 0 cleared)
    await user.click(screen.getByRole('button', { name: /Back to Assigned Students/i }));
    await user.click(screen.getByRole('button', { name: /Student 1-2(?:\s|$).*STU-00001-1-2(?!\d)/i }));
    expect(screen.getAllByText(/0 pending · 0 cleared/i)).toHaveLength(2);
    expect(screen.queryByText(/Legacy unattributed prompt/i)).not.toBeInTheDocument();
  });
});
