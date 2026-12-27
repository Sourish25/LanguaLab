import {
  allocateIndividualStudents,
  allocateStudentsToTeacher,
  DEMO_TEACHER_ID,
  getIndividualStudents,
  getStudentsForTeacher,
  hashPassword,
  issueTeacherAccount,
  normalizeAccessId,
  parseAccessId,
  provisionInstituteAccounts,
  registerInstituteRecord,
  validatePasswordStrength,
  type AllocateIndividualStudentsInput,
  type AllocateStudentsInput,
  type IssueTeacherInput,
  type ProvisionInstituteInput,
  type ProvisionedAccountReceipt,
  type RegisterInstituteInput,
} from './accessIds';
import { DIFFICULTY_WEIGHT } from './levels';
import { getSpeakingSection, getWritingSection } from './skillSections';
import {
  buildTimeOnlyRecord,
  isTimeOnlyArenaRecord,
  makeTimeOnlyArenaId,
} from './liveBattleStorage';
import { dedupeStudyLinks, getQuestionTopic, normalizeTopicName, topicKey } from './topics';
import type {
  AccessCredential,
  ActiveSkill,
  AllSkill,
  Assignment,
  Difficulty,
  LanguaLabState,
  LiveArenaSessionRecord,
  LiveBattleRecord,
  MistakeRecord,
  ProgressionDeadline,
  Question,
  QuestionAttemptDetail,
  ReminderSettings,
  SectionNumber,
  SectionResultSummary,
  SkillProgressRecord,
  SpeakingAttempt,
  SpeakingParagraph,
  StudentTeacherMessage,
  TeacherMessageKind,
  TestAttempt,
  TopicMaterial,
  WritingAiFeedback,
  WritingPrompt,
  WritingSubmission,
} from '../types/domain';
import { countWords, evaluateSpeakingReadAloud } from './writingSpeaking';

export function getMistakeWrongSelections(
  mistake: Pick<MistakeRecord, 'lastWrongIndex' | 'wrongSelections'>,
): Array<-1 | 0 | 1 | 2 | 3> {
  const raw =
    Array.isArray(mistake.wrongSelections) && mistake.wrongSelections.length > 0
      ? mistake.wrongSelections
      : [mistake.lastWrongIndex];
  const valid = raw.filter(
    (idx): idx is -1 | 0 | 1 | 2 | 3 =>
      idx === -1 || idx === 0 || idx === 1 || idx === 2 || idx === 3,
  );
  return valid.length > 0 ? valid : [mistake.lastWrongIndex];
}

export function createEmptySkillStats(): Record<ActiveSkill, SkillProgressRecord> {
  return {
    grammar: { answeredIds: [], correctIds: [], weightedPointsEarned: 0, weightedPointsPossible: 0 },
    vocabulary: { answeredIds: [], correctIds: [], weightedPointsEarned: 0, weightedPointsPossible: 0 },
    listening: { answeredIds: [], correctIds: [], weightedPointsEarned: 0, weightedPointsPossible: 0 },
    reading: { answeredIds: [], correctIds: [], weightedPointsEarned: 0, weightedPointsPossible: 0 },
  };
}

function cloneSkillStats(
  stats: Record<ActiveSkill, SkillProgressRecord>,
): Record<ActiveSkill, SkillProgressRecord> {
  return {
    grammar: {
      answeredIds: [...stats.grammar.answeredIds],
      correctIds: [...stats.grammar.correctIds],
      weightedPointsEarned: stats.grammar.weightedPointsEarned,
      weightedPointsPossible: stats.grammar.weightedPointsPossible,
    },
    vocabulary: {
      answeredIds: [...stats.vocabulary.answeredIds],
      correctIds: [...stats.vocabulary.correctIds],
      weightedPointsEarned: stats.vocabulary.weightedPointsEarned,
      weightedPointsPossible: stats.vocabulary.weightedPointsPossible,
    },
    listening: {
      answeredIds: [...stats.listening.answeredIds],
      correctIds: [...stats.listening.correctIds],
      weightedPointsEarned: stats.listening.weightedPointsEarned,
      weightedPointsPossible: stats.listening.weightedPointsPossible,
    },
    reading: {
      answeredIds: [...stats.reading.answeredIds],
      correctIds: [...stats.reading.correctIds],
      weightedPointsEarned: stats.reading.weightedPointsEarned,
      weightedPointsPossible: stats.reading.weightedPointsPossible,
    },
  };
}

function applyQuestionToSkillStats(
  stats: Record<ActiveSkill, SkillProgressRecord>,
  question: Pick<Question, 'id' | 'skill' | 'difficulty'>,
  isCorrect: boolean,
): void {
  const stat = stats[question.skill];
  const weight = DIFFICULTY_WEIGHT[question.difficulty];
  if (!stat.answeredIds.includes(question.id)) {
    stat.answeredIds.push(question.id);
    stat.weightedPointsPossible += weight;
  }
  if (isCorrect && !stat.correctIds.includes(question.id)) {
    stat.correctIds.push(question.id);
    stat.weightedPointsEarned += weight;
  }
}

export interface SubmittedAssessmentPayload {
  assignmentId: string;
  assignmentTitle: string;
  startedAt: string;
  items: Array<{ sectionNumber: SectionNumber; question: Question }>;
  answers: Record<string, number>;
  questionTimingsMs?: Record<string, number>;
  totalDurationMs?: number;
  integrityFlags?: string[];
  student?: {
    accessId?: string;
    displayName: string;
    handle?: string;
  };
}

export function recordAssessmentSubmission(
  state: LanguaLabState,
  payload: SubmittedAssessmentPayload,
): { nextState: LanguaLabState; attempt: TestAttempt; newMistakes: MistakeRecord[] } {
  const now = new Date().toISOString();
  const nextSeen = new Set(state.seenQuestionIds);
  const nextMistakes = state.mistakes.map((m) => ({ ...m }));
  const nextSkillStats = cloneSkillStats(state.skillStats);

  let totalCorrect = 0;
  let totalWrong = 0;
  const wrongQuestionIds: string[] = [];
  const newMistakes: MistakeRecord[] = [];
  const questionDetails: QuestionAttemptDetail[] = [];
  let sumQuestionMs = 0;
  const studentIdNormalized = payload.student?.accessId
    ? normalizeAccessId(payload.student.accessId)
    : undefined;
  const studentNameClean = payload.student?.displayName.trim() || undefined;
  const studentHandleClean = payload.student?.handle?.trim() || undefined;
  const nextStudentSeen = studentIdNormalized
    ? new Set(state.seenQuestionIdsByStudent?.[studentIdNormalized] ?? [])
    : null;
  const nextStudentSkillStats = studentIdNormalized
    ? cloneSkillStats(state.skillStatsByStudent?.[studentIdNormalized] ?? createEmptySkillStats())
    : null;
  const sectionBuckets = new Map<
    SectionNumber,
    { difficulty: Question['difficulty']; total: number; correct: number; wrong: number }
  >();

  for (const { sectionNumber, question } of payload.items) {
    nextSeen.add(question.id);
    if (nextStudentSeen) nextStudentSeen.add(question.id);
    const chosen = payload.answers[question.id];
    const isCorrect = chosen === question.correctIndex;
    const normalizedChoice: -1 | 0 | 1 | 2 | 3 =
      chosen === 0 || chosen === 1 || chosen === 2 || chosen === 3 ? chosen : -1;
    const rawTimeMs = payload.questionTimingsMs?.[question.id] ?? 0;
    const timeSpentMs = Number.isFinite(rawTimeMs) && rawTimeMs > 0 ? Math.round(rawTimeMs) : 0;
    sumQuestionMs += timeSpentMs;

    questionDetails.push({
      questionId: question.id,
      sectionNumber,
      skill: question.skill,
      difficulty: question.difficulty,
      topic: getQuestionTopic(question),
      prompt: question.prompt,
      options: [...question.options],
      selectedIndex: normalizedChoice,
      correctIndex: question.correctIndex,
      isCorrect,
      timeSpentMs,
    });

    const bucket = sectionBuckets.get(sectionNumber) ?? {
      difficulty: question.difficulty,
      total: 0,
      correct: 0,
      wrong: 0,
    };
    bucket.total += 1;

    applyQuestionToSkillStats(nextSkillStats, question, isCorrect);
    if (nextStudentSkillStats) {
      applyQuestionToSkillStats(nextStudentSkillStats, question, isCorrect);
    }

    if (isCorrect) {
      totalCorrect += 1;
      bucket.correct += 1;

      for (const existing of nextMistakes) {
        const belongsToStudent =
          !studentIdNormalized ||
          !existing.studentId ||
          normalizeAccessId(existing.studentId) === studentIdNormalized;
        if (existing.questionId === question.id && existing.status === 'unresolved' && belongsToStudent) {
          existing.status = 'cleared';
          existing.clearedAt = now;
          existing.updatedAt = now;
        }
      }
    } else {
      totalWrong += 1;
      bucket.wrong += 1;
      wrongQuestionIds.push(question.id);

      const existing = nextMistakes.find(
        (m) =>
          m.questionId === question.id &&
          m.assignmentId === payload.assignmentId &&
          m.sectionNumber === sectionNumber &&
          m.status === 'unresolved' &&
          (!studentIdNormalized || !m.studentId || normalizeAccessId(m.studentId) === studentIdNormalized),
      );

      if (existing) {
        existing.attemptCount += 1;
        existing.lastWrongIndex = normalizedChoice;
        existing.wrongSelections = [...getMistakeWrongSelections(existing), normalizedChoice];
        existing.topic = existing.topic || getQuestionTopic(question);
        if (studentIdNormalized && !existing.studentId) existing.studentId = studentIdNormalized;
        if (studentNameClean && !existing.studentName) existing.studentName = studentNameClean;
        if (question.studyNote && !existing.studyNote) existing.studyNote = question.studyNote;
        if (question.topicLinks && question.topicLinks.length > 0 && !existing.topicLinks) {
          existing.topicLinks = question.topicLinks.map((l) => ({ ...l }));
        }
        existing.updatedAt = now;
      } else {
        const created: MistakeRecord = {
          id: `mistake-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          questionId: question.id,
          skill: question.skill,
          difficulty: question.difficulty,
          topic: getQuestionTopic(question),
          sectionNumber,
          assignmentId: payload.assignmentId,
          assignmentTitle: payload.assignmentTitle,
          ...(studentIdNormalized ? { studentId: studentIdNormalized } : {}),
          ...(studentNameClean ? { studentName: studentNameClean } : {}),
          prompt: question.prompt,
          options: [...question.options],
          correctIndex: question.correctIndex,
          lastWrongIndex: normalizedChoice,
          wrongSelections: [normalizedChoice],
          explanation: question.explanation,
          ...(question.studyNote ? { studyNote: question.studyNote } : {}),
          ...(question.topicLinks && question.topicLinks.length > 0
            ? { topicLinks: question.topicLinks.map((l) => ({ ...l })) }
            : {}),
          youtube: question.youtube,
          passage: question.passage,
          attemptCount: 1,
          status: 'unresolved',
          createdAt: now,
          updatedAt: now,
        };
        nextMistakes.unshift(created);
        newMistakes.push(created);
      }
    }

    sectionBuckets.set(sectionNumber, bucket);
  }

  const sectionSummaries: SectionResultSummary[] = ([1, 2, 3] as SectionNumber[])
    .filter((secNum) => sectionBuckets.has(secNum))
    .map((secNum) => {
      const b = sectionBuckets.get(secNum)!;
      const blocking = nextMistakes.filter(
        (m) =>
          m.assignmentId === payload.assignmentId &&
          m.sectionNumber === secNum &&
          m.status === 'unresolved' &&
          (!studentIdNormalized || !m.studentId || normalizeAccessId(m.studentId) === studentIdNormalized),
      ).length;
      return {
        sectionNumber: secNum,
        difficulty: b.difficulty,
        totalQuestions: b.total,
        correctCount: b.correct,
        wrongCount: b.wrong,
        blockingMistakeCount: blocking,
        passed: blocking === 0,
      };
    });

  const computedWallMs = Math.max(
    0,
    new Date(now).getTime() - new Date(payload.startedAt).getTime(),
  );
  const totalDurationMs =
    payload.totalDurationMs !== undefined && Number.isFinite(payload.totalDurationMs)
      ? Math.max(0, Math.round(payload.totalDurationMs))
      : sumQuestionMs > 0
        ? sumQuestionMs
        : Number.isFinite(computedWallMs)
          ? computedWallMs
          : 0;

  const attempt: TestAttempt = {
    id: `attempt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    assignmentId: payload.assignmentId,
    assignmentTitle: payload.assignmentTitle,
    ...(studentIdNormalized ? { studentId: studentIdNormalized } : {}),
    ...(studentNameClean ? { studentName: studentNameClean } : {}),
    ...(studentHandleClean ? { studentHandle: studentHandleClean } : {}),
    startedAt: payload.startedAt,
    completedAt: now,
    totalDurationMs,
    totalQuestions: payload.items.length,
    correctCount: totalCorrect,
    wrongCount: totalWrong,
    questionIds: payload.items.map((i) => i.question.id),
    wrongQuestionIds,
    questionDetails,
    sectionSummaries,
    ...(payload.integrityFlags && payload.integrityFlags.length > 0
      ? { integrityFlags: payload.integrityFlags }
      : {}),
  };

  const nextSeenByStudent =
    studentIdNormalized && nextStudentSeen
      ? {
          ...(state.seenQuestionIdsByStudent ?? {}),
          [studentIdNormalized]: Array.from(nextStudentSeen),
        }
      : state.seenQuestionIdsByStudent;
  const nextSkillStatsByStudent =
    studentIdNormalized && nextStudentSkillStats
      ? {
          ...(state.skillStatsByStudent ?? {}),
          [studentIdNormalized]: nextStudentSkillStats,
        }
      : state.skillStatsByStudent;

  return {
    nextState: {
      ...state,
      seenQuestionIds: Array.from(nextSeen),
      ...(nextSeenByStudent ? { seenQuestionIdsByStudent: nextSeenByStudent } : {}),
      mistakes: nextMistakes,
      attempts: [...state.attempts, attempt],
      skillStats: nextSkillStats,
      ...(nextSkillStatsByStudent ? { skillStatsByStudent: nextSkillStatsByStudent } : {}),
    },
    attempt,
    newMistakes,
  };
}

export function recordMistakeRetry(
  state: LanguaLabState,
  mistakeId: string,
  chosenIndex: 0 | 1 | 2 | 3,
): { nextState: LanguaLabState; cleared: boolean } {
  const now = new Date().toISOString();
  const target = state.mistakes.find((m) => m.id === mistakeId);
  if (!target) {
    return { nextState: state, cleared: false };
  }

  const isCorrect = chosenIndex === target.correctIndex;
  const nextMistakes = state.mistakes.map((m) => {
    if (m.id !== mistakeId) return m;
    if (isCorrect) {
      return {
        ...m,
        attemptCount: m.attemptCount + 1,
        status: 'cleared' as const,
        clearedAt: now,
        updatedAt: now,
      };
    }
    return {
      ...m,
      attemptCount: m.attemptCount + 1,
      lastWrongIndex: chosenIndex,
      wrongSelections: [...getMistakeWrongSelections(m), chosenIndex],
      updatedAt: now,
    };
  });

  if (!isCorrect) {
    return {
      nextState: {
        ...state,
        mistakes: nextMistakes,
      },
      cleared: false,
    };
  }

  const questionInBank = state.bank.find((q) => q.id === target.questionId);
  const weight = DIFFICULTY_WEIGHT[target.difficulty];
  const prevSkill = state.skillStats[target.skill];
  const nextAnswered = prevSkill.answeredIds.includes(target.questionId)
    ? prevSkill.answeredIds
    : [...prevSkill.answeredIds, target.questionId];
  const nextCorrect = prevSkill.correctIds.includes(target.questionId)
    ? prevSkill.correctIds
    : [...prevSkill.correctIds, target.questionId];

  const earnedBoost = prevSkill.correctIds.includes(target.questionId) ? 0 : weight;
  const possibleBoost = prevSkill.answeredIds.includes(target.questionId)
    ? 0
    : DIFFICULTY_WEIGHT[questionInBank?.difficulty ?? target.difficulty];

  const mistakeStudentId = target.studentId ? normalizeAccessId(target.studentId) : undefined;
  let nextSkillStatsByStudent = state.skillStatsByStudent;
  if (mistakeStudentId) {
    const studentStats = cloneSkillStats(
      state.skillStatsByStudent?.[mistakeStudentId] ?? createEmptySkillStats(),
    );
    applyQuestionToSkillStats(
      studentStats,
      {
        id: target.questionId,
        skill: target.skill,
        difficulty: questionInBank?.difficulty ?? target.difficulty,
      },
      true,
    );
    nextSkillStatsByStudent = {
      ...(state.skillStatsByStudent ?? {}),
      [mistakeStudentId]: studentStats,
    };
  }

  return {
    nextState: {
      ...state,
      mistakes: nextMistakes,
      skillStats: {
        ...state.skillStats,
        [target.skill]: {
          answeredIds: nextAnswered,
          correctIds: nextCorrect,
          weightedPointsEarned: prevSkill.weightedPointsEarned + earnedBoost,
          weightedPointsPossible: prevSkill.weightedPointsPossible + possibleBoost,
        },
      },
      ...(nextSkillStatsByStudent ? { skillStatsByStudent: nextSkillStatsByStudent } : {}),
    },
    cleared: true,
  };
}

export function addQuestionsToBank(
  state: LanguaLabState,
  newQuestions: readonly Question[],
): LanguaLabState {
  const existingIds = new Set(state.bank.map((q) => q.id));
  const uniqueAdditions = newQuestions.filter((q) => !existingIds.has(q.id));
  return {
    ...state,
    bank: [...uniqueAdditions, ...state.bank],
  };
}

export function removeQuestionFromBank(state: LanguaLabState, questionId: string): LanguaLabState {
  const target = state.bank.find((q) => q.id === questionId);
  if (!target || target.source !== 'teacher') return state;
  return {
    ...state,
    bank: state.bank.filter((q) => q.id !== questionId),
  };
}

export function updateQuestionInBank(
  state: LanguaLabState,
  updatedQuestion: Question,
): LanguaLabState {
  const targetIndex = state.bank.findIndex((q) => q.id === updatedQuestion.id);
  if (targetIndex === -1) return state;

  const existing = state.bank[targetIndex];
  const cleanTopic = normalizeTopicName(updatedQuestion.topic);
  const cleanStudyNote = normalizeTopicName(updatedQuestion.studyNote);
  const cleanTopicLinks = updatedQuestion.topicLinks
    ? dedupeStudyLinks(updatedQuestion.topicLinks)
    : [];
  const normalized: Question = {
    id: existing.id,
    skill: updatedQuestion.skill,
    difficulty: updatedQuestion.difficulty,
    ...(cleanTopic ? { topic: cleanTopic } : {}),
    prompt: updatedQuestion.prompt,
    options: [...updatedQuestion.options],
    correctIndex: updatedQuestion.correctIndex,
    explanation: updatedQuestion.explanation,
    ...(cleanStudyNote ? { studyNote: cleanStudyNote } : {}),
    ...(cleanTopicLinks.length > 0 ? { topicLinks: cleanTopicLinks } : {}),
    source: existing.source,
    createdAt: existing.createdAt,
    ...(updatedQuestion.skill === 'listening' && updatedQuestion.youtube
      ? { youtube: { ...updatedQuestion.youtube } }
      : {}),
    ...(updatedQuestion.skill === 'reading' && updatedQuestion.passageId
      ? { passageId: updatedQuestion.passageId }
      : {}),
    ...(updatedQuestion.skill === 'reading' && updatedQuestion.passage
      ? {
          passage: {
            ...updatedQuestion.passage,
            paragraphs: [...updatedQuestion.passage.paragraphs],
          },
        }
      : {}),
  };

  const nextBank = state.bank.map((q, idx) => (idx === targetIndex ? normalized : q));
  return {
    ...state,
    bank: nextBank,
  };
}

export function addAssignment(state: LanguaLabState, assignment: Assignment): LanguaLabState {
  return {
    ...state,
    assignments: [assignment, ...state.assignments],
  };
}

export function renameInstituteInState(
  state: LanguaLabState,
  instituteId: string,
  newName: string,
): LanguaLabState {
  const cleanName = newName.trim();
  if (!cleanName) return state;
  const targetId = instituteId.trim().toUpperCase();
  const list = state.institutes ?? [];
  if (!list.some((inst) => inst.id.toUpperCase() === targetId)) return state;
  return {
    ...state,
    institutes: list.map((inst) =>
      inst.id.toUpperCase() === targetId ? { ...inst, name: cleanName } : inst,
    ),
  };
}

export function updateTeacherClassName(
  state: LanguaLabState,
  teacherId: string,
  className: string,
): LanguaLabState {
  const normId = normalizeAccessId(teacherId);
  const cleanClass = className.trim();
  return {
    ...state,
    accessIds: state.accessIds.map((cred) => {
      if (normalizeAccessId(cred.id) !== normId) return cred;
      const copy = { ...cred };
      if (cleanClass) {
        copy.className = cleanClass;
      } else {
        delete copy.className;
      }
      return copy;
    }),
  };
}

export function removeAssignment(state: LanguaLabState, assignmentId: string): LanguaLabState {
  return {
    ...state,
    assignments: state.assignments.filter((a) => a.id !== assignmentId),
  };
}

export function updateAssignmentDueDate(
  state: LanguaLabState,
  assignmentId: string,
  dueDate?: string,
): LanguaLabState {
  const cleanDue = dueDate?.trim() || undefined;
  let changed = false;
  const nextAssignments = state.assignments.map((a) => {
    if (a.id !== assignmentId) return a;
    if ((a.dueDate ?? undefined) === cleanDue) return a;
    changed = true;
    const copy = { ...a };
    if (cleanDue) {
      copy.dueDate = cleanDue;
    } else {
      delete copy.dueDate;
    }
    return copy;
  });
  return changed ? { ...state, assignments: nextAssignments } : state;
}

export function publishAssignmentResults(
  state: LanguaLabState,
  assignmentId: string,
): LanguaLabState {
  const now = new Date().toISOString();
  let changed = false;
  const nextAssignments = state.assignments.map((a) => {
    if (a.id !== assignmentId) return a;
    if (a.resultsPublishedAt) return a;
    changed = true;
    return { ...a, resultsPublishedAt: now };
  });
  return changed ? { ...state, assignments: nextAssignments } : state;
}

export function upsertProgressionDeadline(
  state: LanguaLabState,
  payload: {
    teacherId: string;
    skill: AllSkill;
    difficulty?: Difficulty;
    dueDate?: string;
  },
): LanguaLabState {
  const normTeacher = normalizeAccessId(payload.teacherId) || 'TEACHER';
  const id = `${normTeacher}::${payload.skill}::${payload.difficulty ?? 'overall'}`;
  const cleanDue = payload.dueDate?.trim() || '';
  const prev = state.progressionDeadlines ?? [];
  if (!cleanDue) {
    const next = prev.filter((d) => d.id !== id);
    return next.length === prev.length ? state : { ...state, progressionDeadlines: next };
  }
  const record: ProgressionDeadline = {
    id,
    teacherId: normTeacher,
    skill: payload.skill,
    ...(payload.difficulty ? { difficulty: payload.difficulty } : {}),
    dueDate: cleanDue,
    updatedAt: new Date().toISOString(),
  };
  const existingIdx = prev.findIndex((d) => d.id === id);
  if (existingIdx === -1) {
    return { ...state, progressionDeadlines: [record, ...prev] };
  }
  const next = prev.map((d, idx) => (idx === existingIdx ? record : d));
  return { ...state, progressionDeadlines: next };
}

export function removeProgressionDeadline(
  state: LanguaLabState,
  deadlineId: string,
): LanguaLabState {
  const prev = state.progressionDeadlines ?? [];
  const next = prev.filter((d) => d.id !== deadlineId);
  if (next.length === prev.length) return state;
  return { ...state, progressionDeadlines: next };
}

export function resetSeenHistory(
  state: LanguaLabState,
  skills?: readonly ActiveSkill[],
  studentId?: string,
): LanguaLabState {
  const skillSet = skills && skills.length > 0 ? new Set(skills) : null;
  const idsToClear = skillSet
    ? new Set(state.bank.filter((q) => skillSet.has(q.skill)).map((q) => q.id))
    : null;
  const filterIds = (list: readonly string[]) =>
    idsToClear ? list.filter((id) => !idsToClear.has(id)) : [];

  const normalizedStudent = studentId ? normalizeAccessId(studentId) : undefined;
  if (normalizedStudent) {
    const hasOwnSeen = Boolean(state.seenQuestionIdsByStudent?.[normalizedStudent]);
    const baseList = hasOwnSeen
      ? state.seenQuestionIdsByStudent![normalizedStudent]
      : state.seenQuestionIds;
    const nextList = filterIds(baseList);
    const hasOtherStudents = Object.keys(state.seenQuestionIdsByStudent ?? {}).some(
      (k) => normalizeAccessId(k) !== normalizedStudent,
    );
    return {
      ...state,
      seenQuestionIds: hasOtherStudents ? state.seenQuestionIds : nextList,
      seenQuestionIdsByStudent: {
        ...(state.seenQuestionIdsByStudent ?? {}),
        [normalizedStudent]: nextList,
      },
    };
  }

  return {
    ...state,
    seenQuestionIds: filterIds(state.seenQuestionIds),
  };
}

export function isDefaultClslQuestion(q: Pick<Question, 'source' | 'teacherId'>): boolean {
  return q.source === 'seed' || !q.teacherId;
}

export function getQuestionAuthorLabel(
  q: Pick<Question, 'source' | 'teacherId' | 'teacherName'>,
): string {
  if (isDefaultClslQuestion(q)) return 'CLSL';
  return q.teacherName?.trim() || 'Teacher';
}

export function isDefaultClslPrompt(
  item: Pick<WritingPrompt | SpeakingParagraph, 'createdBy' | 'teacherId'>,
): boolean {
  return item.createdBy === 'curriculum' || !item.teacherId;
}

export function getPromptAuthorLabel(
  item: Pick<WritingPrompt | SpeakingParagraph, 'createdBy' | 'teacherId' | 'teacherName'>,
): string {
  if (isDefaultClslPrompt(item)) return 'CLSL';
  return item.teacherName?.trim() || 'Teacher';
}

export function scopeStateForStudent(
  state: LanguaLabState,
  studentAccessId?: string,
): LanguaLabState {
  if (!studentAccessId) return state;
  const normId = normalizeAccessId(studentAccessId);
  if (!normId) return state;

  const studentCred = state.accessIds.find(
    (c) => normalizeAccessId(c.id) === normId,
  );
  const assignedTeacherNorm = studentCred?.assignedTeacherId
    ? normalizeAccessId(studentCred.assignedTeacherId)
    : '';

  const bank = state.bank.filter((q) => {
    if (isDefaultClslQuestion(q)) return true;
    if (!assignedTeacherNorm) return false;
    return normalizeAccessId(q.teacherId ?? '') === assignedTeacherNorm;
  });

  const writingPrompts = (state.writingPrompts ?? []).filter((p) => {
    if (isDefaultClslPrompt(p)) return true;
    if (!assignedTeacherNorm) return false;
    return normalizeAccessId(p.teacherId ?? '') === assignedTeacherNorm;
  });

  const speakingParagraphs = (state.speakingParagraphs ?? []).filter((p) => {
    if (isDefaultClslPrompt(p)) return true;
    if (!assignedTeacherNorm) return false;
    return normalizeAccessId(p.teacherId ?? '') === assignedTeacherNorm;
  });

  const attempts = state.attempts.filter(
    (a) => !a.studentId || normalizeAccessId(a.studentId) === normId,
  );
  const mistakes = state.mistakes.filter(
    (m) => !m.studentId || normalizeAccessId(m.studentId) === normId,
  );
  const writingSubmissions = (state.writingSubmissions ?? []).filter(
    (w) => !w.studentId || normalizeAccessId(w.studentId) === normId,
  );
  const speakingAttempts = (state.speakingAttempts ?? []).filter(
    (s) => !s.studentId || normalizeAccessId(s.studentId) === normId,
  );

  const otherStudentActive =
    state.attempts.some((a) => a.studentId && normalizeAccessId(a.studentId) !== normId) ||
    state.mistakes.some((m) => m.studentId && normalizeAccessId(m.studentId) !== normId) ||
    (state.writingSubmissions ?? []).some(
      (w) => w.studentId && normalizeAccessId(w.studentId) !== normId,
    ) ||
    (state.speakingAttempts ?? []).some(
      (s) => s.studentId && normalizeAccessId(s.studentId) !== normId,
    ) ||
    Object.keys(state.skillStatsByStudent ?? {}).some((k) => normalizeAccessId(k) !== normId) ||
    Object.keys(state.seenQuestionIdsByStudent ?? {}).some((k) => normalizeAccessId(k) !== normId);

  const skillStats =
    state.skillStatsByStudent?.[normId] ??
    (otherStudentActive ? createEmptySkillStats() : state.skillStats);
  const seenQuestionIds =
    state.seenQuestionIdsByStudent?.[normId] ??
    (otherStudentActive ? [] : state.seenQuestionIds);

  return {
    ...state,
    bank,
    writingPrompts,
    speakingParagraphs,
    attempts,
    mistakes,
    writingSubmissions,
    speakingAttempts,
    skillStats,
    seenQuestionIds,
  };
}

export function updateReminderSettings(
  state: LanguaLabState,
  patch: Partial<ReminderSettings>,
): LanguaLabState {
  return {
    ...state,
    reminderSettings: {
      ...state.reminderSettings,
      ...patch,
    },
  };
}

export function addAccessCredential(
  state: LanguaLabState,
  credential: AccessCredential,
): LanguaLabState {
  if (state.accessIds.some((c) => c.id.toUpperCase() === credential.id.toUpperCase())) {
    return state;
  }
  return {
    ...state,
    accessIds: [...state.accessIds, credential],
  };
}

export function removeAccessCredential(state: LanguaLabState, credentialId: string): LanguaLabState {
  const normId = normalizeAccessId(credentialId);
  const target = state.accessIds.find((c) => normalizeAccessId(c.id) === normId);
  if (!target || target.isDemo || target.role === 'admin') return state;
  return {
    ...state,
    accessIds: state.accessIds.filter((c) => normalizeAccessId(c.id) !== normId),
  };
}

export function updateCredentialLabel(
  state: LanguaLabState,
  credentialId: string,
  newLabel: string,
): { nextState: LanguaLabState } | { error: string } {
  const normId = normalizeAccessId(credentialId);
  const cleanLabel = newLabel.trim();
  if (cleanLabel.length < 2) {
    return { error: 'Display name must be at least 2 characters.' };
  }
  const target = state.accessIds.find((c) => normalizeAccessId(c.id) === normId);
  if (!target) {
    return { error: `ID "${normId}" was not found.` };
  }
  return {
    nextState: {
      ...state,
      accessIds: state.accessIds.map((c) =>
        normalizeAccessId(c.id) === normId ? { ...c, label: cleanLabel } : c,
      ),
    },
  };
}

export function updateCredentialPassword(
  state: LanguaLabState,
  credentialId: string,
  newPassword: string,
): { nextState: LanguaLabState } | { error: string } {
  const normId = normalizeAccessId(credentialId);
  const strengthError = validatePasswordStrength(newPassword);
  if (strengthError) {
    return { error: strengthError };
  }
  const target = state.accessIds.find((c) => normalizeAccessId(c.id) === normId);
  if (!target) {
    return { error: `ID "${normId}" was not found.` };
  }
  const nextHash = hashPassword(newPassword, normId);
  return {
    nextState: {
      ...state,
      accessIds: state.accessIds.map((c) =>
        normalizeAccessId(c.id) === normId ? { ...c, passwordHash: nextHash } : c,
      ),
    },
  };
}

export function provisionInstituteInState(
  state: LanguaLabState,
  input: ProvisionInstituteInput,
):
  | {
      nextState: LanguaLabState;
      receipts: ProvisionedAccountReceipt[];
    }
  | { error: string } {
  const res = provisionInstituteAccounts(state.accessIds, state.institutes ?? [], input);
  if ('error' in res) return res;
  return {
    nextState: {
      ...state,
      accessIds: res.accessIds,
      institutes: res.institutes,
    },
    receipts: res.receipts,
  };
}

export function registerInstituteInState(
  state: LanguaLabState,
  input: RegisterInstituteInput,
): { nextState: LanguaLabState } | { error: string } {
  const res = registerInstituteRecord(state.institutes ?? [], input);
  if ('error' in res) return res;
  return {
    nextState: {
      ...state,
      institutes: res.institutes,
    },
  };
}

export function issueTeacherInState(
  state: LanguaLabState,
  input: IssueTeacherInput,
): { nextState: LanguaLabState; receipt: ProvisionedAccountReceipt } | { error: string } {
  const res = issueTeacherAccount(state.accessIds, state.institutes ?? [], input);
  if ('error' in res) return res;
  return {
    nextState: {
      ...state,
      accessIds: res.accessIds,
      institutes: res.institutes,
    },
    receipt: res.receipt,
  };
}

export function allocateStudentsInState(
  state: LanguaLabState,
  input: AllocateStudentsInput,
): { nextState: LanguaLabState; receipts: ProvisionedAccountReceipt[] } | { error: string } {
  const res = allocateStudentsToTeacher(state.accessIds, state.institutes ?? [], input);
  if ('error' in res) return res;
  return {
    nextState: {
      ...state,
      accessIds: res.accessIds,
      institutes: res.institutes,
    },
    receipts: res.receipts,
  };
}

export function allocateIndividualStudentsInState(
  state: LanguaLabState,
  input: AllocateIndividualStudentsInput,
): { nextState: LanguaLabState; receipts: ProvisionedAccountReceipt[] } | { error: string } {
  const res = allocateIndividualStudents(state.accessIds, input);
  if ('error' in res) return res;
  return {
    nextState: {
      ...state,
      accessIds: res.accessIds,
    },
    receipts: res.receipts,
  };
}

export function upsertTopicMaterial(
  state: LanguaLabState,
  material: TopicMaterial,
): LanguaLabState {
  const cleanTopic = normalizeTopicName(material.topic);
  if (!cleanTopic) return state;
  const key = topicKey(cleanTopic);
  const normalizedLinks = dedupeStudyLinks(material.links);
  const existingIdx = state.topicMaterials.findIndex((m) => topicKey(m.topic) === key);

  const normalizedMaterial: TopicMaterial = {
    topic: cleanTopic,
    summary: normalizeTopicName(material.summary),
    ...(normalizeTopicName(material.studyNotes) ? { studyNotes: normalizeTopicName(material.studyNotes) } : {}),
    links: normalizedLinks,
    updatedAt: material.updatedAt || new Date().toISOString(),
  };

  if (existingIdx === -1) {
    return {
      ...state,
      topicMaterials: [normalizedMaterial, ...state.topicMaterials],
    };
  }

  const nextMaterials = state.topicMaterials.map((m, idx) =>
    idx === existingIdx ? normalizedMaterial : m,
  );
  return {
    ...state,
    topicMaterials: nextMaterials,
  };
}

export function addTopicQuestionSet(
  state: LanguaLabState,
  payload: { material?: TopicMaterial; questions: readonly Question[] },
): LanguaLabState {
  let nextState = state;
  if (payload.material) {
    nextState = upsertTopicMaterial(nextState, payload.material);
  }
  if (payload.questions.length > 0) {
    nextState = addQuestionsToBank(nextState, payload.questions);
  }
  return nextState;
}

export interface SendTeacherMessagePayload {
  studentId: string;
  studentName: string;
  teacherId: string;
  teacherName: string;
  kind: TeacherMessageKind;
  message: string;
  assignmentId?: string;
  assignmentTitle?: string;
}

export function sendTeacherMessage(
  state: LanguaLabState,
  payload: SendTeacherMessagePayload,
): LanguaLabState {
  const normalizedStudentId = normalizeAccessId(payload.studentId);
  const cleanMessage = payload.message.trim();
  if (!normalizedStudentId || !cleanMessage) return state;

  const created: StudentTeacherMessage = {
    id: `tmsg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    studentId: normalizedStudentId,
    studentName: payload.studentName.trim() || normalizedStudentId,
    teacherId: normalizeAccessId(payload.teacherId) || 'TEACHER',
    teacherName: payload.teacherName.trim() || 'Teacher',
    kind: payload.kind,
    message: cleanMessage,
    ...(payload.assignmentId ? { assignmentId: payload.assignmentId } : {}),
    ...(payload.assignmentTitle ? { assignmentTitle: payload.assignmentTitle } : {}),
    createdAt: new Date().toISOString(),
  };

  return {
    ...state,
    teacherMessages: [created, ...(state.teacherMessages ?? [])],
  };
}

export function markTeacherMessageRead(
  state: LanguaLabState,
  messageId: string,
): LanguaLabState {
  const now = new Date().toISOString();
  let changed = false;
  const nextMessages = (state.teacherMessages ?? []).map((msg) => {
    if (msg.id !== messageId || msg.readAt) return msg;
    changed = true;
    return { ...msg, readAt: now };
  });
  return changed ? { ...state, teacherMessages: nextMessages } : state;
}

export function markAllTeacherMessagesRead(
  state: LanguaLabState,
  studentId: string,
): LanguaLabState {
  const normStudent = normalizeAccessId(studentId);
  if (!normStudent) return state;
  const now = new Date().toISOString();
  let changed = false;
  const nextMessages = (state.teacherMessages ?? []).map((msg) => {
    if (normalizeAccessId(msg.studentId) !== normStudent || msg.readAt) return msg;
    changed = true;
    return { ...msg, readAt: now };
  });
  return changed ? { ...state, teacherMessages: nextMessages } : state;
}

export interface SendTeacherAnnouncementPayload {
  teacherId: string;
  teacherName: string;
  message: string;
  assignmentId?: string;
  assignmentTitle?: string;
}

export function sendTeacherAnnouncement(
  state: LanguaLabState,
  payload: SendTeacherAnnouncementPayload,
): { nextState: LanguaLabState; sentCount: number } {
  const normalizedTeacherId = normalizeAccessId(payload.teacherId) || DEMO_TEACHER_ID;
  const cleanMessage = payload.message.trim();
  if (!cleanMessage) return { nextState: state, sentCount: 0 };

  const isAdminBroadcast = parseAccessId(normalizedTeacherId)?.role === 'admin';
  const students = isAdminBroadcast
    ? getIndividualStudents(state.accessIds)
    : getStudentsForTeacher(state.accessIds, normalizedTeacherId);
  if (students.length === 0) return { nextState: state, sentCount: 0 };

  const now = new Date().toISOString();
  const broadcastId = `tann-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const createdMessages: StudentTeacherMessage[] = students.map((student, idx) => {
    const sid = normalizeAccessId(student.id);
    return {
      id: `${broadcastId}-${idx}`,
      studentId: sid,
      studentName: student.label || sid,
      teacherId: normalizedTeacherId,
      teacherName: payload.teacherName.trim() || 'Teacher',
      kind: 'announcement',
      message: cleanMessage,
      ...(payload.assignmentId ? { assignmentId: payload.assignmentId } : {}),
      ...(payload.assignmentTitle ? { assignmentTitle: payload.assignmentTitle } : {}),
      createdAt: now,
    };
  });

  return {
    nextState: {
      ...state,
      teacherMessages: [...createdMessages, ...(state.teacherMessages ?? [])],
    },
    sentCount: createdMessages.length,
  };
}

export function removeTeacherMessage(
  state: LanguaLabState,
  messageId: string,
): LanguaLabState {
  const prev = state.teacherMessages ?? [];
  const next = prev.filter((m) => m.id !== messageId);
  if (next.length === prev.length) return state;
  return { ...state, teacherMessages: next };
}

export function addWritingPrompt(state: LanguaLabState, prompt: WritingPrompt): LanguaLabState {
  return {
    ...state,
    writingPrompts: [prompt, ...(state.writingPrompts ?? [])],
  };
}

export function removeWritingPrompt(state: LanguaLabState, promptId: string): LanguaLabState {
  const prev = state.writingPrompts ?? [];
  const next = prev.filter((p) => p.id !== promptId);
  if (next.length === prev.length) return state;
  return { ...state, writingPrompts: next };
}

export interface RecordWritingSubmissionPayload {
  prompt: WritingPrompt;
  responseText: string;
  timeSpentMs: number;
  authorship?: WritingSubmission['authorship'];
  aiFeedback?: WritingAiFeedback;
  student?: {
    accessId?: string;
    displayName: string;
    handle?: string;
  };
}

export function recordWritingSubmission(
  state: LanguaLabState,
  payload: RecordWritingSubmissionPayload,
): { nextState: LanguaLabState; submission: WritingSubmission } {
  const cleanText = payload.responseText.trim();
  const wordCount = countWords(cleanText);
  const studentIdNorm = payload.student?.accessId
    ? normalizeAccessId(payload.student.accessId)
    : undefined;
  const studentHandle = payload.student?.handle?.trim();
  const submission: WritingSubmission = {
    id: `wsub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    promptId: payload.prompt.id,
    section: getWritingSection(payload.prompt),
    topic: payload.prompt.topic,
    minWords: payload.prompt.minWords,
    maxWords: payload.prompt.maxWords,
    ...(studentIdNorm ? { studentId: studentIdNorm } : {}),
    studentName: payload.student?.displayName.trim() || 'Student',
    ...(studentHandle ? { studentHandle } : {}),
    responseText: cleanText,
    wordCount,
    timeSpentMs: Math.max(0, Math.round(payload.timeSpentMs)),
    submittedAt: new Date().toISOString(),
    ...(payload.authorship ? { authorship: payload.authorship } : {}),
    ...(payload.aiFeedback
      ? {
          aiFeedback: payload.aiFeedback,
          aiScore: payload.aiFeedback.overallScore,
        }
      : {}),
  };

  return {
    nextState: {
      ...state,
      writingSubmissions: [submission, ...(state.writingSubmissions ?? [])],
    },
    submission,
  };
}

export function reviewWritingSubmission(
  state: LanguaLabState,
  submissionId: string,
  feedback: string,
): LanguaLabState {
  const clean = feedback.trim();
  if (!clean) return state;
  const now = new Date().toISOString();
  let changed = false;
  const next = (state.writingSubmissions ?? []).map((sub) => {
    if (sub.id !== submissionId) return sub;
    changed = true;
    return { ...sub, teacherFeedback: clean, reviewedAt: now };
  });
  return changed ? { ...state, writingSubmissions: next } : state;
}

export function addSpeakingParagraph(
  state: LanguaLabState,
  paragraph: SpeakingParagraph,
): LanguaLabState {
  return {
    ...state,
    speakingParagraphs: [paragraph, ...(state.speakingParagraphs ?? [])],
  };
}

export function removeSpeakingParagraph(
  state: LanguaLabState,
  paragraphId: string,
): LanguaLabState {
  const prev = state.speakingParagraphs ?? [];
  const next = prev.filter((p) => p.id !== paragraphId);
  if (next.length === prev.length) return state;
  return { ...state, speakingParagraphs: next };
}

export interface RecordSpeakingAttemptPayload {
  paragraph: SpeakingParagraph;
  spokenTranscript: string;
  alternativeTranscripts?: string[];
  recognitionConfidence?: number | null;
  pauseCount?: number;
  longestPauseMs?: number;
  speechLang?: string;
  audioRecordingId?: string;
  audioExpiresAt?: string;
  audioMimeType?: string;
  durationMs: number;
  recognitionUsed: boolean;
  authorship?: SpeakingAttempt['authorship'];
  student?: {
    accessId?: string;
    displayName: string;
    handle?: string;
  };
}

export function recordSpeakingAttempt(
  state: LanguaLabState,
  payload: RecordSpeakingAttemptPayload,
): { nextState: LanguaLabState; attempt: SpeakingAttempt } {
  const cleanTranscript = payload.spokenTranscript.trim();
  const safeDuration = Math.max(0, Math.round(payload.durationMs));
  const evalResult = evaluateSpeakingReadAloud(
    payload.paragraph.paragraph,
    cleanTranscript,
    safeDuration,
    {
      alternativeTranscripts: payload.alternativeTranscripts,
      recognitionConfidence: payload.recognitionConfidence,
      pauseCount: payload.pauseCount,
      longestPauseMs: payload.longestPauseMs,
    },
  );
  const studentIdNorm = payload.student?.accessId
    ? normalizeAccessId(payload.student.accessId)
    : undefined;
  const studentHandle = payload.student?.handle?.trim();

  const attempt: SpeakingAttempt = {
    id: `spk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    paragraphId: payload.paragraph.id,
    section: getSpeakingSection(payload.paragraph),
    title: payload.paragraph.title,
    topic: payload.paragraph.topic,
    targetParagraph: payload.paragraph.paragraph,
    spokenTranscript: cleanTranscript,
    targetWordCount: evalResult.targetWords.length,
    matchedWordCount: evalResult.matchedWordCount,
    accuracyPercent: evalResult.accuracyPercent,
    pronunciationScore: evalResult.pronunciationScore,
    fluencyScore: evalResult.fluencyScore,
    clarityScore: evalResult.clarityScore,
    paceStatus: evalResult.paceStatus,
    approxWordCount: evalResult.approxWordCount,
    missedWordCount: evalResult.missedWordCount,
    fillerCount: evalResult.fillerWords.length,
    repeatCount: evalResult.repeatedWords.length,
    pauseCount: payload.pauseCount ?? 0,
    longestPauseMs: payload.longestPauseMs ?? 0,
    recognitionConfidence: payload.recognitionConfidence ?? null,
    ...(payload.speechLang ? { speechLang: payload.speechLang } : {}),
    ...(payload.audioRecordingId ? { audioRecordingId: payload.audioRecordingId } : {}),
    ...(payload.audioExpiresAt ? { audioExpiresAt: payload.audioExpiresAt } : {}),
    ...(payload.audioMimeType ? { audioMimeType: payload.audioMimeType } : {}),
    ...(evalResult.stuckWords.length > 0 ? { stuckWords: evalResult.stuckWords.slice(0, 12) } : {}),
    durationMs: safeDuration,
    wordsPerMinute: evalResult.wordsPerMinute,
    recognitionUsed: payload.recognitionUsed,
    ...(payload.authorship ? { authorship: payload.authorship } : {}),
    ...(studentIdNorm ? { studentId: studentIdNorm } : {}),
    studentName: payload.student?.displayName.trim() || 'Student',
    ...(studentHandle ? { studentHandle } : {}),
    submittedAt: new Date().toISOString(),
  };

  return {
    nextState: {
      ...state,
      speakingAttempts: [attempt, ...(state.speakingAttempts ?? [])],
    },
    attempt,
  };
}

export function reviewSpeakingAttempt(
  state: LanguaLabState,
  attemptId: string,
  feedback: string,
): LanguaLabState {
  const clean = feedback.trim();
  if (!clean) return state;
  const now = new Date().toISOString();
  let changed = false;
  const next = (state.speakingAttempts ?? []).map((att) => {
    if (att.id !== attemptId) return att;
    changed = true;
    return { ...att, teacherFeedback: clean, reviewedAt: now };
  });
  return changed ? { ...state, speakingAttempts: next } : state;
}

function upsertTimeOnlyArenaRecord(
  sessions: LiveArenaSessionRecord[],
  studentId: string | undefined,
  section: LiveArenaSessionRecord['section'],
  addedDurationMs: number,
  completedAt: string,
): LiveArenaSessionRecord[] {
  const sid = normalizeAccessId(studentId ?? '');
  if (!sid) return sessions;
  const timeId = makeTimeOnlyArenaId(sid, section);
  const prev = sessions.find((s) => s.id === timeId);
  const safeAdd = Math.max(0, Math.round(Number.isFinite(addedDurationMs) ? addedDurationMs : 0));
  const nextTotal = (prev?.durationMs ?? 0) + safeAdd;
  const nextRecord = buildTimeOnlyRecord(sid, section, nextTotal, completedAt);
  const rest = sessions.filter((s) => s.id !== timeId);
  return [nextRecord, ...rest];
}

export function recordLiveBattle(
  state: LanguaLabState,
  record: LiveBattleRecord,
): LanguaLabState {
  const existing = state.liveBattleHistory ?? [];
  if (existing.some((r) => r.id === record.id)) {
    return state;
  }
  const nextArena = upsertTimeOnlyArenaRecord(
    state.liveArenaSessions ?? [],
    record.studentId,
    'duel',
    record.playerTotalMs,
    record.completedAt,
  );
  return {
    ...state,
    liveBattleHistory: [record, ...existing].slice(0, 100),
    liveArenaSessions: nextArena,
  };
}

export function recordLiveArenaSession(
  state: LanguaLabState,
  record: LiveArenaSessionRecord,
): LanguaLabState {
  const existing = state.liveArenaSessions ?? [];
  if (existing.some((r) => r.id === record.id)) {
    return state;
  }
  const withRecord = [record, ...existing];
  const nextArena = isTimeOnlyArenaRecord(record)
    ? withRecord
    : upsertTimeOnlyArenaRecord(
        withRecord,
        record.studentId,
        record.section,
        record.durationMs,
        record.completedAt,
      );
  return {
    ...state,
    liveArenaSessions: nextArena.slice(0, 220),
  };
}
