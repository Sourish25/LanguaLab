import { DIFFICULTY_WEIGHT } from './levels';
import { dedupeStudyLinks, getQuestionTopic, normalizeTopicName, topicKey } from './topics';
import type {
  AccessCredential,
  ActiveSkill,
  Assignment,
  LanguaLabState,
  MistakeRecord,
  Question,
  ReminderSettings,
  SectionNumber,
  SectionResultSummary,
  TestAttempt,
  TopicMaterial,
} from '../types/domain';

export interface SubmittedAssessmentPayload {
  assignmentId: string;
  assignmentTitle: string;
  startedAt: string;
  items: Array<{ sectionNumber: SectionNumber; question: Question }>;
  answers: Record<string, number>;
}

export function recordAssessmentSubmission(
  state: LanguaLabState,
  payload: SubmittedAssessmentPayload,
): { nextState: LanguaLabState; attempt: TestAttempt; newMistakes: MistakeRecord[] } {
  const now = new Date().toISOString();
  const nextSeen = new Set(state.seenQuestionIds);
  const nextMistakes = state.mistakes.map((m) => ({ ...m }));

  const nextSkillStats: LanguaLabState['skillStats'] = {
    grammar: {
      answeredIds: [...state.skillStats.grammar.answeredIds],
      correctIds: [...state.skillStats.grammar.correctIds],
      weightedPointsEarned: state.skillStats.grammar.weightedPointsEarned,
      weightedPointsPossible: state.skillStats.grammar.weightedPointsPossible,
    },
    vocabulary: {
      answeredIds: [...state.skillStats.vocabulary.answeredIds],
      correctIds: [...state.skillStats.vocabulary.correctIds],
      weightedPointsEarned: state.skillStats.vocabulary.weightedPointsEarned,
      weightedPointsPossible: state.skillStats.vocabulary.weightedPointsPossible,
    },
    listening: {
      answeredIds: [...state.skillStats.listening.answeredIds],
      correctIds: [...state.skillStats.listening.correctIds],
      weightedPointsEarned: state.skillStats.listening.weightedPointsEarned,
      weightedPointsPossible: state.skillStats.listening.weightedPointsPossible,
    },
    reading: {
      answeredIds: [...state.skillStats.reading.answeredIds],
      correctIds: [...state.skillStats.reading.correctIds],
      weightedPointsEarned: state.skillStats.reading.weightedPointsEarned,
      weightedPointsPossible: state.skillStats.reading.weightedPointsPossible,
    },
  };

  let totalCorrect = 0;
  let totalWrong = 0;
  const wrongQuestionIds: string[] = [];
  const newMistakes: MistakeRecord[] = [];
  const sectionBuckets = new Map<
    SectionNumber,
    { difficulty: Question['difficulty']; total: number; correct: number; wrong: number }
  >();

  for (const { sectionNumber, question } of payload.items) {
    nextSeen.add(question.id);
    const chosen = payload.answers[question.id];
    const isCorrect = chosen === question.correctIndex;
    const normalizedWrong: -1 | 0 | 1 | 2 | 3 =
      chosen === 0 || chosen === 1 || chosen === 2 || chosen === 3 ? chosen : -1;

    const bucket = sectionBuckets.get(sectionNumber) ?? {
      difficulty: question.difficulty,
      total: 0,
      correct: 0,
      wrong: 0,
    };
    bucket.total += 1;

    const stat = nextSkillStats[question.skill];
    const weight = DIFFICULTY_WEIGHT[question.difficulty];
    if (!stat.answeredIds.includes(question.id)) {
      stat.answeredIds.push(question.id);
      stat.weightedPointsPossible += weight;
    }

    if (isCorrect) {
      totalCorrect += 1;
      bucket.correct += 1;
      if (!stat.correctIds.includes(question.id)) {
        stat.correctIds.push(question.id);
        stat.weightedPointsEarned += weight;
      }

      for (const existing of nextMistakes) {
        if (existing.questionId === question.id && existing.status === 'unresolved') {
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
          m.status === 'unresolved',
      );

      if (existing) {
        existing.attemptCount += 1;
        existing.lastWrongIndex = normalizedWrong;
        existing.topic = existing.topic || getQuestionTopic(question);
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
          prompt: question.prompt,
          options: [...question.options],
          correctIndex: question.correctIndex,
          lastWrongIndex: normalizedWrong,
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
          m.status === 'unresolved',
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

  const attempt: TestAttempt = {
    id: `attempt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    assignmentId: payload.assignmentId,
    assignmentTitle: payload.assignmentTitle,
    startedAt: payload.startedAt,
    completedAt: now,
    totalQuestions: payload.items.length,
    correctCount: totalCorrect,
    wrongCount: totalWrong,
    questionIds: payload.items.map((i) => i.question.id),
    wrongQuestionIds,
    sectionSummaries,
  };

  return {
    nextState: {
      ...state,
      seenQuestionIds: Array.from(nextSeen),
      mistakes: nextMistakes,
      attempts: [...state.attempts, attempt],
      skillStats: nextSkillStats,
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

export function removeAssignment(state: LanguaLabState, assignmentId: string): LanguaLabState {
  return {
    ...state,
    assignments: state.assignments.filter((a) => a.id !== assignmentId),
  };
}

export function resetSeenHistory(
  state: LanguaLabState,
  skills?: readonly ActiveSkill[],
): LanguaLabState {
  if (!skills || skills.length === 0) {
    return { ...state, seenQuestionIds: [] };
  }
  const skillSet = new Set(skills);
  const idsToClear = new Set(state.bank.filter((q) => skillSet.has(q.skill)).map((q) => q.id));
  return {
    ...state,
    seenQuestionIds: state.seenQuestionIds.filter((id) => !idsToClear.has(id)),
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
  const target = state.accessIds.find((c) => c.id === credentialId);
  if (!target || target.isDemo) return state;
  return {
    ...state,
    accessIds: state.accessIds.filter((c) => c.id !== credentialId),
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
