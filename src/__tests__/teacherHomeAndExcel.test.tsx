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

    // Teacher top bar buttons: Home, Assigned Students, Set Question, Set Assignment
    const teacherNav = screen.getByRole('navigation', { name: /Teacher workspace/i });
    expect(within(teacherNav).getByRole('button', { name: /^Home$/i })).toBeInTheDocument();
    expect(within(teacherNav).getByRole('button', { name: /Assigned Students/i })).toBeInTheDocument();
    expect(within(teacherNav).getByRole('button', { name: /^Set Question$/i })).toBeInTheDocument();
    expect(within(teacherNav).getByRole('button', { name: /^Set Assignment$/i })).toBeInTheDocument();

    // All 6 skills available separately under Set Questions
    for (const skillLabel of ['Grammar', 'Vocabulary', 'Listening', 'Reading', 'Writing', 'Speaking']) {
      expect(
        screen.getByRole('button', { name: new RegExp(`Add ${skillLabel} Question`, 'i') }),
      ).toBeInTheDocument();
    }

    // Add a Vocabulary question with Hard difficulty from Home
    await user.click(screen.getByRole('button', { name: /Add Vocabulary Question/i }));
    expect(screen.getByLabelText(/Skill Module/i)).toHaveValue('vocabulary');
    await user.selectOptions(screen.getByLabelText(/Difficulty & Target Section/i), 'hard');
    fireEvent.change(screen.getByLabelText(/Question Prompt/i), {
      target: { value: 'Choose the best synonym for "ubiquitous".' },
    });
    fireEvent.change(screen.getByLabelText(/Option A/i), { target: { value: 'Omnipresent' } });
    fireEvent.change(screen.getByLabelText(/Option B/i), { target: { value: 'Rare' } });
    fireEvent.change(screen.getByLabelText(/Option C/i), { target: { value: 'Fragile' } });
    fireEvent.change(screen.getByLabelText(/Option D/i), { target: { value: 'Silent' } });
    await user.click(screen.getByRole('button', { name: /Save Question to Bank/i }));
    expect(screen.getByText(/Added vocabulary \(hard\) question to the bank/i)).toBeInTheDocument();

    // Return to Teacher Home via brand click, open Writing, and set Difficulty Category = Hard
    await user.click(screen.getByRole('button', { name: /Return to LanguaLab home/i }));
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

    // Open Speaking from home and set Difficulty Category = Easy
    await user.click(screen.getByRole('tab', { name: /^Home$/i }));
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
    await user.click(screen.getByRole('tab', { name: /Question Bank/i }));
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

    // All 3 students assigned to TCH-00001-1 appear with 6-skill performance cards, and removed sections stay absent
    expect(screen.getByText('STU-00001-1-1')).toBeInTheDocument();
    expect(screen.getByText('STU-00001-1-2')).toBeInTheDocument();
    expect(screen.getByText('STU-00001-1-3')).toBeInTheDocument();
    expect(screen.getByLabelText('6-skill performance cards for STU-00001-1-1')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Share Report, Remark or Warning/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Sent Remarks & Warnings/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Assigned Student IDs/i })).not.toBeInTheDocument();

    // Filter on the basis of Student ID
    const idFilterInput = screen.getByLabelText(/Filter ID:/i);
    await user.type(idFilterInput, 'STU-00001-1-2');
    expect(screen.queryByLabelText('6-skill performance cards for STU-00001-1-1')).not.toBeInTheDocument();
    expect(screen.getByLabelText('6-skill performance cards for STU-00001-1-2')).toBeInTheDocument();
    await user.clear(idFilterInput);
    expect(screen.getByLabelText('6-skill performance cards for STU-00001-1-1')).toBeInTheDocument();

    // 1-click Excel download for a single student and for all students
    const stu1Card = screen
      .getByLabelText('6-skill performance cards for STU-00001-1-1')
      .closest('article') as HTMLElement;
    await user.click(within(stu1Card).getByRole('button', { name: /^Download Excel$/i }));
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    expect(screen.getByText(/Downloaded Excel report \(LanguaLab_Report_STU-00001-1-1\.xlsx\)/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Download All Reports \(Excel\)/i }));
    expect(clickSpy).toHaveBeenCalledTimes(2);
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
});
