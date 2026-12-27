import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import '../styles/app.css';
import App from '../App';
import { createInitialState, SEED_QUESTIONS } from '../data/seedBank';
import {
  DEMO_STUDENT_ID,
  DEMO_STUDENT_PASSWORD,
  DEMO_TEACHER_ID,
  DEMO_TEACHER_PASSWORD,
} from '../domain/accessIds';
import { addTopicQuestionSet, recordAssessmentSubmission } from '../domain/actions';
import { parseTeacherUpload, SAMPLE_CSV_TEMPLATE } from '../domain/importer';
import { buildTopicPracticeAssessment } from '../domain/picker';
import { loadSession, loadWorkspaceState, SESSION_STORAGE_KEY } from '../domain/storage';
import { getQuestionTopic, resolveTopicResources, validateStudyUrl } from '../domain/topics';

function expectNoEmDashesInUi() {
  expect(document.body.textContent ?? '').not.toContain('\u2014');
}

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

describe('Topics, YouTube Question Sets, Classroom Code Removal & 3-Section Progress', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('assigns topics to all 100 seed questions and validates study URLs cleanly', () => {
    for (const q of SEED_QUESTIONS) {
      expect(getQuestionTopic(q).length).toBeGreaterThan(0);
      expect(q.topic).toBeDefined();
    }

    expect(validateStudyUrl('https://youtu.be/XakoA2D0Okw')).toEqual({
      valid: true,
      kind: 'youtube',
      normalizedUrl: 'https://www.youtube.com/watch?v=XakoA2D0Okw',
      videoId: 'XakoA2D0Okw',
    });
    expect(validateStudyUrl('https://learnenglish.britishcouncil.org/grammar')).toEqual({
      valid: true,
      kind: 'article',
      normalizedUrl: 'https://learnenglish.britishcouncil.org/grammar',
    });
    expect(validateStudyUrl('javascript:alert(1)').valid).toBe(false);
    expect(validateStudyUrl('not-a-url').valid).toBe(false);
  });

  it('builds progressive topic practice assessments from the lowest incomplete tier as one continuous set', () => {
    const state = createInitialState();
    const built = buildTopicPracticeAssessment(
      state.bank,
      'Subject-Verb Agreement',
      ['gram-e-01'],
      { skillStats: state.skillStats, mistakes: state.mistakes },
    );

    expect(built.assignmentTitle).toBe('Topic Practice: Subject-Verb Agreement');
    expect(built.sections).toHaveLength(1);
    expect(built.totalSelected).toBeGreaterThan(0);
    expect(built.allQuestions.every((item) => item.question.difficulty === 'easy')).toBe(true);
    expect(built.sections[0].questions.map((q) => q.id)).toContain('gram-e-01');
  });

  it('imports topic, studyNote, and studyLink fields via CSV and JSON', () => {
    const csv = [
      'skill,difficulty,topic,prompt,optionA,optionB,optionC,optionD,correctOption,explanation,studyNote,studyLink,studyLinkTitle',
      'grammar,medium,"Modal Verbs","You ___ verify the link before submitting.","should","shoulds","musted","canning",A,"Should expresses advice.","Use base verb after modal auxiliaries.",https://www.youtube.com/watch?v=XakoA2D0Okw,"Modal Clip"',
    ].join('\n');

    const res = parseTeacherUpload('topics.csv', csv);
    expect(res.errors).toHaveLength(0);
    expect(res.validQuestions).toHaveLength(1);
    expect(res.validQuestions[0].topic).toBe('Modal Verbs');
    expect(res.validQuestions[0].studyNote).toBe('Use base verb after modal auxiliaries.');
    expect(res.validQuestions[0].topicLinks?.[0]).toEqual({
      title: 'Modal Clip',
      url: 'https://www.youtube.com/watch?v=XakoA2D0Okw',
      kind: 'youtube',
    });
  });

  it('removes classroom code and Home analytics clutter, shows 6 skill completion %, and puts deeper analytics inside each skill view', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    expect(screen.queryByLabelText(/Classroom Code/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Handle/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/LL-ENG-204/i)).not.toBeInTheDocument();
    expectNoEmDashesInUi();

    await signInWithId(user, DEMO_STUDENT_ID);
    expect(screen.queryByText(/LL-ENG-204/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Skill Accuracy/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Mistake Matrix/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Question Bank Mix/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Difficulty:/i)).not.toBeInTheDocument();

    const progressHeading = screen.getByRole('heading', { name: /Skill Progression/i });
    const progressCard = progressHeading.closest('section') as HTMLElement;
    expect(within(progressCard).queryByText(/Sec 1 · Easy/i)).not.toBeInTheDocument();
    expect(within(progressCard).queryByText(/Sec 2 · Med/i)).not.toBeInTheDocument();
    expect(within(progressCard).queryByText(/Sec 3 · Hard/i)).not.toBeInTheDocument();

    for (const skillName of ['Grammar', 'Vocabulary', 'Listening', 'Reading', 'Writing', 'Speaking']) {
      expect(within(progressCard).getByText(skillName)).toBeInTheDocument();
      expect(
        within(progressCard).getByLabelText(new RegExp(`${skillName} completion 0%`, 'i')),
      ).toBeInTheDocument();
    }
    expectNoEmDashesInUi();

    await user.click(screen.getByRole('button', { name: /Open Grammar/i }));
    expect(screen.getByRole('heading', { name: /^Grammar$/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Skill Accuracy/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Pace & Focus/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Mistake Matrix/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Practice Summary/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Question Bank Mix/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^Skill Progression$/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Progressive Mastery Path/i })).not.toBeInTheDocument();
    expect(document.querySelectorAll('.stage-progress-card')).toHaveLength(0);
    expect(screen.queryByText(/STG 1/i)).not.toBeInTheDocument();
    const tickBar = document.querySelector('.continuous-tick-bar') as HTMLElement;
    expect(tickBar).not.toBeNull();
    expect(within(tickBar).getByText('Level 1')).toBeInTheDocument();
    expect(within(tickBar).getByText('Level 2')).toBeInTheDocument();
    expect(within(tickBar).getByText('Level 3')).toBeInTheDocument();
    expect(within(tickBar).queryByText(/Foundation|Core|Mastery/i)).not.toBeInTheDocument();
    expectNoEmDashesInUi();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));
    await signInWithId(user, DEMO_TEACHER_ID);
    expect(screen.queryByText(/LL-ENG-204/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Classroom LL-/i)).not.toBeInTheDocument();
  });

  it('allows teachers to attach topics & YouTube links, insert a question set, and lets students practice from Mistake tab links', async () => {
    const user = userEvent.setup({ delay: null });
    const firstRender = render(<App />);

    await signInWithId(user, DEMO_TEACHER_ID);
    await user.click(
      within(screen.getByRole('navigation', { name: /Teacher workspace/i })).getByRole('button', {
        name: /^Set Questions$/i,
      }),
    );
    await user.click(screen.getByRole('button', { name: /Add Listening Question/i }));
    expect(screen.queryByRole('button', { name: /YouTube & Topic Question Set/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Skill$/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Topic Name/i), {
      target: { value: 'Modal Verbs Mastery' },
    });
    fireEvent.change(screen.getByLabelText(/Study Material & Notes/i), {
      target: { value: 'Modals always pair with a bare infinitive without -s.' },
    });
    fireEvent.change(screen.getByLabelText(/YouTube Video Link/i), {
      target: { value: 'https://www.youtube.com/watch?v=XakoA2D0Okw' },
    });
    fireEvent.change(screen.getByLabelText(/Video Title/i), {
      target: { value: 'Modal Verbs Video Lesson' },
    });
    fireEvent.change(screen.getByLabelText(/Channel Name/i), {
      target: { value: 'TED-Ed' },
    });
    await user.click(screen.getByRole('button', { name: /\+ Add YouTube Link/i }));

    fireEvent.change(screen.getByLabelText(/Study Material \/ Reference Link/i), {
      target: { value: 'https://learnenglish.britishcouncil.org/grammar' },
    });
    fireEvent.change(screen.getByLabelText(/Material Link Title/i), {
      target: { value: 'British Council Modals Reference' },
    });
    await user.click(screen.getByRole('button', { name: /\+ Add Material Link/i }));

    // Fill first question (listening)
    fireEvent.change(screen.getByLabelText(/Question Prompt/i), {
      target: { value: 'Which modal verb form follows "she" without adding -s?' },
    });
    fireEvent.change(screen.getByLabelText(/Option A/i), { target: { value: 'can' } });
    fireEvent.change(screen.getByLabelText(/Option B/i), { target: { value: 'cans' } });
    fireEvent.change(screen.getByLabelText(/Option C/i), { target: { value: 'canning' } });
    fireEvent.change(screen.getByLabelText(/Option D/i), { target: { value: 'to can' } });
    fireEvent.change(screen.getByLabelText(/Answer Explanation/i), {
      target: { value: 'Modal auxiliaries never take third-person -s.' },
    });

    await user.click(screen.getByRole('button', { name: /\+ Add Question to Set/i }));
    const promptInputs = screen.getAllByLabelText(/Question Prompt/i);
    const optAInputs = screen.getAllByLabelText(/Option A/i);
    const optBInputs = screen.getAllByLabelText(/Option B/i);
    const optCInputs = screen.getAllByLabelText(/Option C/i);
    const optDInputs = screen.getAllByLabelText(/Option D/i);

    fireEvent.change(promptInputs[1], {
      target: { value: 'Choose the polite modal request for borrowing a dictionary.' },
    });
    fireEvent.change(optAInputs[1], { target: { value: 'May I borrow your dictionary?' } });
    fireEvent.change(optBInputs[1], { target: { value: 'Musted I borrow your dictionary?' } });
    fireEvent.change(optCInputs[1], { target: { value: 'Canning I borrow your dictionary?' } });
    fireEvent.change(optDInputs[1], { target: { value: 'Shoulds I borrow your dictionary?' } });

    await user.click(screen.getByRole('button', { name: /Insert Question Set to Bank \(2 Qs\)/i }));
    expect(screen.getByText(/Inserted 2 question\(s\) for topic "Modal Verbs Mastery"/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Question Bank 106/i }));
    expect(screen.getAllByText('Modal Verbs Mastery').length).toBeGreaterThanOrEqual(2);
    expectNoEmDashesInUi();

    await user.click(screen.getByRole('button', { name: /Sign Out/i }));

    // Record a mistake on the newly inserted topic question and mount fresh student session
    const savedState = JSON.parse(window.localStorage.getItem('langualab:workspace:v1')!);
    const modalQuestion = savedState.bank.find(
      (q: { topic?: string }) => q.topic === 'Modal Verbs Mastery',
    );
    const sub = recordAssessmentSubmission(savedState, {
      assignmentId: 'assign-modal-check',
      assignmentTitle: 'Modal Check',
      startedAt: '2026-04-01T10:00:00.000Z',
      items: [{ sectionNumber: 2, question: modalQuestion }],
      answers: { [modalQuestion.id]: 1 },
    });
    window.localStorage.setItem('langualab:workspace:v1', JSON.stringify(sub.nextState));
    firstRender.unmount();

    render(<App />);
    await signInWithId(user, DEMO_STUDENT_ID);

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Mistakes/i }));

    // Mistakes tab shows all 6 skills with current level & % completion, wrong questions ABOVE, and study material AT THE BOTTOM
    const mistakesSkillsSection = screen.getByRole('region', { name: /All 6 skills in Mistakes/i });
    for (const skName of ['Grammar', 'Vocabulary', 'Listening', 'Reading', 'Writing', 'Speaking']) {
      expect(within(mistakesSkillsSection).getByText(skName)).toBeInTheDocument();
    }
    expect(within(mistakesSkillsSection).getAllByText(/Level 1\/3/i)).toHaveLength(6);

    const studyHubHeading = screen.getByRole('heading', { name: /Practice & Study Material by Mistake Topic/i });
    expect(studyHubHeading).toBeInTheDocument();
    expect(screen.getByText(/Topic: Modal Verbs Mastery/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Modals always pair with a bare infinitive without -s\./i).length).toBeGreaterThan(0);

    // YouTube video plays on our site via iframe without redirecting to youtube.com; non-YouTube study material link stays available
    expect(screen.queryByRole('link', { name: /Watch Video/i })).not.toBeInTheDocument();
    const topicIframe = screen.getByTitle(/Topic lesson: Modal Verbs Video Lesson/i);
    expect(topicIframe.tagName).toBe('IFRAME');
    expect(topicIframe.getAttribute('src')).toContain('https://www.youtube-nocookie.com/embed/XakoA2D0Okw');
    expect(screen.getByRole('link', { name: /Open Material/i })).toHaveAttribute(
      'href',
      'https://learnenglish.britishcouncil.org/grammar',
    );

    // Wrong question card appears ABOVE the study material section
    const firstCard = document.querySelector('.mistake-card') as HTMLElement;
    expect(
      firstCard.compareDocumentPosition(studyHubHeading) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(firstCard.textContent).toContain('Your Answer (Incorrect): B. cans');
    expect(firstCard.textContent).toContain('Correct Answer: A. can');
    expect(firstCard.textContent).toContain('Modal auxiliaries never take third-person -s.');
    expect(firstCard.textContent).toContain('Material to Improve (Modal Verbs Mastery)');
    expect(screen.queryByText(/Active Clearance Reminders/i)).not.toBeInTheDocument();
    expectNoEmDashesInUi();

    await user.click(screen.getByRole('button', { name: /Practice Topic \(2 Qs\)/i }));
    expect(screen.getByRole('heading', { name: /Topic Practice: Modal Verbs Mastery/i })).toBeInTheDocument();
    expect(screen.getByText(/Topic Study Material \(Modal Verbs Mastery\)/i)).toBeInTheDocument();
    expectNoEmDashesInUi();
  });

  it('merges state topicMaterials with question-level links via resolveTopicResources', () => {
    const base = createInitialState();
    const next = addTopicQuestionSet(base, {
      material: {
        topic: 'Subject-Verb Agreement',
        summary: 'Custom summary',
        studyNotes: 'Custom note from teacher.',
        links: [
          {
            title: 'Extra Grammar Clip',
            url: 'https://www.youtube.com/watch?v=yHNOHXFbP78',
            kind: 'youtube',
          },
        ],
        updatedAt: '2026-04-01T10:00:00.000Z',
      },
      questions: [],
    });

    const resolved = resolveTopicResources('subject-verb agreement', next);
    expect(resolved.bankQuestions).toHaveLength(4);
    expect(resolved.studyNotes).toContain('Custom note from teacher.');
    expect(resolved.links.some((l) => l.url === 'https://www.youtube.com/watch?v=yHNOHXFbP78')).toBe(
      true,
    );
  });

  it('hydrates legacy localStorage snapshots missing topics, topicMaterials, and accessIds', () => {
    const base = createInitialState();
    const legacyBank = base.bank.slice(0, 4).map((q) => {
      const clone = { ...q };
      delete clone.topic;
      return clone;
    });
    const legacyMistake = {
      id: 'm-legacy-1',
      questionId: 'gram-e-01',
      skill: 'grammar',
      difficulty: 'easy',
      sectionNumber: 1,
      assignmentId: 'assign-1',
      assignmentTitle: 'Legacy Test',
      prompt: legacyBank[0].prompt,
      options: legacyBank[0].options,
      correctIndex: legacyBank[0].correctIndex,
      lastWrongIndex: 0,
      explanation: legacyBank[0].explanation,
      attemptCount: 1,
      status: 'unresolved',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    window.localStorage.setItem(
      'langualab:workspace:v1',
      JSON.stringify({
        schemaVersion: 1,
        classroomName: 'English Proficiency Lab',
        classroomCode: 'LL-ENG-204',
        bank: legacyBank,
        assignments: base.assignments,
        mistakes: [legacyMistake],
        attempts: [],
        seenQuestionIds: [],
        skillStats: base.skillStats,
      }),
    );
    window.sessionStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({
        role: 'student',
        classroomCode: 'LL-ENG-204',
        displayName: 'Legacy Student',
        handle: '@legacy',
        signedInAt: '2026-01-01T00:00:00.000Z',
      }),
    );

    const { state, storageWarning } = loadWorkspaceState();
    expect(storageWarning).toBeNull();
    expect(state.bank[0].topic).toBe('Subject-Verb Agreement');
    expect(state.mistakes[0].topic).toBe('Subject-Verb Agreement');
    expect(state.topicMaterials.length).toBeGreaterThan(0);
    expect(state.accessIds.some((c) => c.id === DEMO_TEACHER_ID && Boolean(c.passwordHash))).toBe(true);
    expect(state.accessIds.some((c) => c.id === DEMO_STUDENT_ID && Boolean(c.passwordHash))).toBe(true);
    expect((state.institutes ?? []).length).toBeGreaterThan(0);

    const session = loadSession();
    expect(session).toEqual({
      role: 'student',
      displayName: 'Legacy Student',
      handle: '@legacy',
      signedInAt: '2026-01-01T00:00:00.000Z',
    });
    expect('classroomCode' in (session as unknown as Record<string, unknown>)).toBe(false);
  });

  it('rejects invalid studyLink or non-listening youtubeUrl in bulk upload and includes topic columns in template', () => {
    const templateRes = parseTeacherUpload('template.csv', SAMPLE_CSV_TEMPLATE);
    expect(templateRes.errors).toHaveLength(0);
    expect(templateRes.validQuestions[0].topic).toBe('Subject-Verb Agreement');
    expect(templateRes.validQuestions[0].topicLinks?.[0]?.kind).toBe('article');

    const badStudyLinkCsv = [
      'skill,difficulty,topic,prompt,optionA,optionB,optionC,optionD,correctOption,studyLink',
      'grammar,easy,Verbs,"She ___ every day.",run,runs,running,ran,B,not-a-valid-url',
      'vocabulary,easy,Synonyms,"Pick synonym for quick.",fast,slow,heavy,cold,A,https://example.com/study',
    ].join('\n');

    const res = parseTeacherUpload('bad-links.csv', badStudyLinkCsv);
    expect(res.validQuestions).toHaveLength(1);
    expect(res.errors).toHaveLength(1);
    expect(res.errors[0].reason).toMatch(/Invalid studyLink/i);
  });

  it('allows removing links from a topic material without resurrecting them and preserves extra links on Single Question edit', async () => {
    const user = userEvent.setup({ delay: null });
    render(<App />);

    await signInWithId(user, DEMO_TEACHER_ID);
    await user.click(
      within(screen.getByRole('navigation', { name: /Teacher workspace/i })).getByRole('button', {
        name: /^Set Questions$/i,
      }),
    );
    await user.click(screen.getByRole('button', { name: /Add Listening Question/i }));
    expect(screen.queryByRole('button', { name: /YouTube & Topic Question Set/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Skill$/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Topic Name/i), {
      target: { value: 'Subject-Verb Agreement' },
    });
    await user.click(screen.getByRole('button', { name: /Load Existing Links & Notes/i }));

    const attachedList = screen.getByRole('list', { name: /Attached topic links/i });
    const removeButtons = within(attachedList).getAllByRole('button', { name: /^Remove$/i });
    expect(removeButtons).toHaveLength(2);
    await user.click(removeButtons[0]);
    await user.click(screen.getByRole('button', { name: /Save Topic Material & Links Only/i }));

    const afterDeleteState = JSON.parse(window.localStorage.getItem('langualab:workspace:v1')!);
    const svaMat = afterDeleteState.topicMaterials.find(
      (m: { topic: string }) => m.topic === 'Subject-Verb Agreement',
    );
    expect(svaMat.links).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: /Clear \/ New Topic/i }));

    // Insert a question with 3 links, then edit it in Single Question mode and confirm all 3 survive.
    fireEvent.change(screen.getByLabelText(/Topic Name/i), {
      target: { value: 'Multi-Link Topic' },
    });
    fireEvent.change(screen.getByLabelText(/YouTube Video Link/i), {
      target: { value: 'https://www.youtube.com/watch?v=XakoA2D0Okw' },
    });
    fireEvent.change(screen.getByLabelText(/Video Title/i), { target: { value: 'YT One' } });
    await user.click(screen.getByRole('button', { name: /\+ Add YouTube Link/i }));

    fireEvent.change(screen.getByLabelText(/YouTube Video Link/i), {
      target: { value: 'https://www.youtube.com/watch?v=54prMaPn5Ls' },
    });
    fireEvent.change(screen.getByLabelText(/Video Title/i), { target: { value: 'YT Two' } });
    await user.click(screen.getByRole('button', { name: /\+ Add YouTube Link/i }));

    fireEvent.change(screen.getByLabelText(/Study Material \/ Reference Link/i), {
      target: { value: 'https://learnenglish.britishcouncil.org/grammar' },
    });
    fireEvent.change(screen.getByLabelText(/Material Link Title/i), { target: { value: 'Ref One' } });
    await user.click(screen.getByRole('button', { name: /\+ Add Material Link/i }));

    fireEvent.change(screen.getByLabelText(/Question Prompt/i), {
      target: { value: 'Multi-link question prompt check?' },
    });
    fireEvent.change(screen.getByLabelText(/Option A/i), { target: { value: 'Alpha' } });
    fireEvent.change(screen.getByLabelText(/Option B/i), { target: { value: 'Beta' } });
    fireEvent.change(screen.getByLabelText(/Option C/i), { target: { value: 'Gamma' } });
    fireEvent.change(screen.getByLabelText(/Option D/i), { target: { value: 'Delta' } });
    await user.click(screen.getByRole('button', { name: /Insert Question Set to Bank/i }));

    await user.click(screen.getByRole('button', { name: /Question Bank/i }));
    const row = screen.getByText(/Multi-link question prompt check\?/i).closest('tr') as HTMLElement;
    await user.click(within(row).getByRole('button', { name: /^Edit$/i }));

    expect(screen.getByRole('list', { name: /Additional attached topic links/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Save Question Changes/i }));

    const afterSingleEdit = JSON.parse(window.localStorage.getItem('langualab:workspace:v1')!);
    const editedQ = afterSingleEdit.bank.find(
      (q: { prompt: string }) => q.prompt === 'Multi-link question prompt check?',
    );
    expect(editedQ.topicLinks).toHaveLength(3);
  });

  it('keeps MistakesView topic study hub synchronized with active filters and pins top bar and sidebar outside scroll containers across views', async () => {
    const user = userEvent.setup({ delay: null });
    const base = createInitialState();
    const gramQ = base.bank.find((q) => q.id === 'gram-e-01')!;
    const sub = recordAssessmentSubmission(base, {
      assignmentId: 'assign-filter-test',
      assignmentTitle: 'Filter Check',
      startedAt: '2026-04-01T10:00:00.000Z',
      items: [{ sectionNumber: 1, question: gramQ }],
      answers: { [gramQ.id]: (gramQ.correctIndex + 1) % 4 },
    });
    window.localStorage.setItem('langualab:workspace:v1', JSON.stringify(sub.nextState));

    render(<App />);

    // Login screen: top bar is outside the scrollable .login-hero-grid
    const loginShell = document.querySelector('.login-shell')!;
    const loginTopbar = loginShell.querySelector('.login-topbar')!;
    const loginGrid = loginShell.querySelector('.login-hero-grid')!;
    expect(loginGrid.contains(loginTopbar)).toBe(false);

    await signInWithId(user, DEMO_STUDENT_ID);

    const assertFixedChrome = () => {
      const appShell = document.querySelector('.app-shell')!;
      const topHeader = appShell.querySelector('.top-header')!;
      const rail = appShell.querySelector('.workspace-rail')!;
      const main = appShell.querySelector('.main-container')!;
      expect(main.contains(topHeader)).toBe(false);
      expect(main.contains(rail)).toBe(false);
    };

    assertFixedChrome();

    const nav = screen.getByRole('navigation', { name: /Student workspace/i });
    await user.click(within(nav).getByRole('button', { name: /Mistakes/i }));
    assertFixedChrome();

    expect(screen.getByRole('heading', { name: /Practice & Study Material by Mistake Topic/i })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/^Skill$/i), 'listening');
    expect(screen.queryByRole('heading', { name: /Practice & Study Material by Mistake Topic/i })).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/^Skill$/i), 'all');
    await user.click(within(nav).getByRole('button', { name: /Assignments/i }));
    assertFixedChrome();

    await user.click(within(nav).getByRole('button', { name: /^Home$/i }));
    await user.click(screen.getByRole('button', { name: /Open Grammar/i }));
    await user.click(screen.getByRole('button', { name: /Practice Grammar/i }));
    assertFixedChrome();

    const appShell = document.querySelector('.app-shell') as HTMLElement;
    const mainEl = appShell.querySelector('.main-container') as HTMLElement;
    const shellStyle = window.getComputedStyle(appShell);
    const mainStyle = window.getComputedStyle(mainEl);
    expect(shellStyle.height).toBe('100dvh');
    expect(shellStyle.overflow).toBe('hidden');
    expect(mainStyle.overflowY).toBe('auto');
  });
});
