import {
  CHAT_LEVEL_CONFIG,
  CHAT_LEVELS,
  getChatScenario,
  SPOKEN_VOCAB_UPGRADES,
  type ChatProficiencyLevel,
  type ChatScenarioId,
} from '../data/chatPartnerScenarios';
import type { WritingAiCorrection, WritingErrorCategory } from '../types/domain';
import { checkWithLanguageTool, detectPreferredEnglishVariant } from './writingEvaluator';
import { detectDetailedWritingIssues } from './writingSpellAndGrammar';
import { breakIntoSyllables, countWords, evaluateSpeakingReadAloud } from './writingSpeaking';

const PROFILE_PREFIX = 'clsl:chat-partner-profile:v1:';
const IS_TEST_ENV =
  typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test';

const FILLER_WORDS = new Set(['um', 'uh', 'umm', 'uhh', 'er', 'erm', 'ah', 'ahh', 'hmm', 'like', 'basically', 'literally']);
const STOP_WORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her', 'was', 'one', 'our',
  'out', 'day', 'get', 'has', 'him', 'his', 'how', 'man', 'new', 'now', 'old', 'see', 'two', 'who',
  'did', 'its', 'let', 'put', 'say', 'she', 'too', 'use', 'that', 'with', 'have', 'this', 'will',
  'your', 'from', 'they', 'been', 'good', 'just', 'like', 'more', 'only', 'some', 'than', 'them',
  'then', 'very', 'when', 'what', 'were', 'also', 'into', 'about', 'there', 'their', 'would', 'could',
  'should', 'because', 'after', 'before', 'while', 'which', 'where', 'these', 'those', 'really',
  'still', 'going', 'think', 'feel', 'know', 'want', 'make', 'time', 'today', 'week',
]);

export interface ChatWordUpgradeTip {
  basic: string;
  stronger: string;
}

export interface ChatPronunciationTip {
  score: number;
  confidenceLabel: 'Clear' | 'Moderate' | 'Needs Repetition';
  wpm: number | null;
  paceLabel: 'Ideal Pace' | 'Slightly Slow' | 'Slightly Fast' | 'Text Turn';
  fillerCount: number;
  fillerWords: string[];
  trickyWords: Array<{ word: string; syllables: string }>;
}

export interface ChatTurnFeedback {
  grammarScore: number;
  correctedText: string;
  corrections: WritingAiCorrection[];
  pronunciation: ChatPronunciationTip;
  vocabUpgrade: ChatWordUpgradeTip | null;
  recastHint: string | null;
  usedLiveGrammarApi: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'partner';
  text: string;
  timestamp: string;
  viaVoice?: boolean;
  durationMs?: number;
  feedback?: ChatTurnFeedback;
}

export interface ChatPartnerProfile {
  studentKey: string;
  sessionsCompleted: number;
  totalTurns: number;
  totalWords: number;
  totalFillers: number;
  avgGrammarScore: number | null;
  avgClarityScore: number | null;
  cleanTurnStreak: number;
  bestCleanStreak: number;
  errorCountsByCategory: Partial<Record<WritingErrorCategory, number>>;
  recentMistakes: Array<{ original: string; suggestion: string; category: WritingErrorCategory; reason: string }>;
  learnedUpgrades: string[];
  lastScenarioId?: ChatScenarioId;
  lastLevel?: ChatProficiencyLevel;
  updatedAt: string;
}

export interface ChatSessionSummary {
  turnCount: number;
  totalWords: number;
  overallScore: number;
  grammarAvg: number;
  clarityAvg: number;
  avgWpm: number | null;
  totalFillers: number;
  topErrors: Array<{ category: WritingErrorCategory; count: number }>;
  keyCorrections: WritingAiCorrection[];
  vocabUpgrades: ChatWordUpgradeTip[];
  recommendedStudyTopic: { label: string; reason: string };
}

function sanitize(raw: string): string {
  return raw.replace(/\u2014/g, '-').replace(/\s+/g, ' ').trim();
}

function clamp(n: number, min = 0, max = 100): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function extractSpokenGrammarIssues(text: string): WritingAiCorrection[] {
  const out: WritingAiCorrection[] = [];
  const rules: Array<{
    re: RegExp;
    category: WritingErrorCategory;
    build: (m: RegExpExecArray) => { suggestion: string; reason: string } | null;
  }> = [
    {
      re: /\b(yesterday|last\s+(?:week|month|year|night|monday|tuesday|wednesday|thursday|friday|saturday|sunday))\s+i\s+(go|come|eat|see|take|make|do|have|get|write|read|buy)\b/gi,
      category: 'Tense',
      build: (m) => {
        const past: Record<string, string> = {
          go: 'went', come: 'came', eat: 'ate', see: 'saw', take: 'took',
          make: 'made', do: 'did', have: 'had', get: 'got', write: 'wrote',
          read: 'read', buy: 'bought',
        };
        const verb = past[m[2].toLowerCase()];
        if (!verb || verb === m[2].toLowerCase()) return null;
        return {
          suggestion: `${m[1]} I ${verb}`,
          reason: `Use past tense "${verb}" after time marker "${m[1]}".`,
        };
      },
    },
    {
      re: /\bi\s+am\s+agree\b/gi,
      category: 'Grammar',
      build: () => ({
        suggestion: 'I agree',
        reason: '"Agree" is a verb, so say "I agree" rather than "I am agree".',
      }),
    },
    {
      re: /\b(informations|advices|furnitures|equipments|childrens|peoples|homeworks)\b/gi,
      category: 'Grammar',
      build: (m) => {
        const fixMap: Record<string, string> = {
          informations: 'information',
          advices: 'advice',
          furnitures: 'furniture',
          equipments: 'equipment',
          childrens: 'children',
          peoples: 'people',
          homeworks: 'homework',
        };
        const fix = fixMap[m[1].toLowerCase()];
        if (!fix) return null;
        return {
          suggestion: fix,
          reason: `"${fix}" is uncountable or already plural, so drop the extra "s".`,
        };
      },
    },
    {
      re: /\bdiscuss\s+about\b/gi,
      category: 'Grammar',
      build: () => ({
        suggestion: 'discuss',
        reason: '"Discuss" already means "talk about", so omit "about".',
      }),
    },
    {
      re: /\breturn\s+back\b/gi,
      category: 'Style',
      build: () => ({
        suggestion: 'return',
        reason: '"Return" already includes the meaning of "back".',
      }),
    },
    {
      re: /\b(didn['’]?t|did\s+not)\s+(went|ate|saw|took|made|bought|came|wrote)\b/gi,
      category: 'Tense',
      build: (m) => {
        const base: Record<string, string> = {
          went: 'go', ate: 'eat', saw: 'see', took: 'take',
          made: 'make', bought: 'buy', came: 'come', wrote: 'write',
        };
        const fix = base[m[2].toLowerCase()];
        if (!fix) return null;
        return {
          suggestion: `${m[1]} ${fix}`,
          reason: `After "${m[1]}", use the base verb "${fix}".`,
        };
      },
    },
  ];

  for (const rule of rules) {
    let m: RegExpExecArray | null;
    rule.re.lastIndex = 0;
    while ((m = rule.re.exec(text)) !== null) {
      const built = rule.build(m);
      if (!built) continue;
      out.push({
        original: sanitize(m[0]),
        suggestion: sanitize(built.suggestion),
        reason: sanitize(built.reason),
        category: rule.category,
        offset: m.index,
        length: m[0].length,
      });
    }
  }
  return out;
}

function applyCorrectionsToText(text: string, corrections: readonly WritingAiCorrection[]): string {
  if (corrections.length === 0) return text.trim();
  let updated = text.trim();
  const withOffsets = corrections
    .filter((c) => typeof c.offset === 'number' && typeof c.length === 'number')
    .sort((a, b) => (b.offset ?? 0) - (a.offset ?? 0));

  for (const c of withOffsets) {
    const start = c.offset!;
    const end = start + c.length!;
    if (start >= 0 && end <= updated.length && end > start) {
      updated = updated.slice(0, start) + c.suggestion + updated.slice(end);
    }
  }
  return updated;
}

function detectFillerWords(text: string): string[] {
  const tokens = text.toLowerCase().match(/\b[a-z]+\b/g) ?? [];
  const found: string[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok === 'like') {
      // Only flag conversational filler uses ("was like", "is like", "um like") rather than "I like reading"
      const prev = tokens[i - 1] ?? '';
      if (i === 0 || /^(?:i|we|they|you|would|really|also|always|still|dont|do|did)$/.test(prev)) {
        continue;
      }
      found.push(tok);
      continue;
    }
    if (FILLER_WORDS.has(tok)) found.push(tok);
  }
  if (/\byou know\b/i.test(text)) found.push('you know');
  return found;
}

function pickTrickyWords(text: string): Array<{ word: string; syllables: string }> {
  const words = text.match(/\b[A-Za-z]{8,}\b/g) ?? [];
  const seen = new Set<string>();
  const picked: Array<{ word: string; syllables: string }> = [];
  for (const raw of words) {
    const lower = raw.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    const syl = breakIntoSyllables(lower);
    if (syl.includes('·')) {
      picked.push({ word: lower, syllables: syl });
    }
    if (picked.length >= 3) break;
  }
  return picked;
}

function findSpokenVocabUpgrade(text: string): ChatWordUpgradeTip | null {
  const tokens = text.toLowerCase().match(/\b[a-z]+\b/g) ?? [];
  for (const tok of tokens) {
    if (tok in SPOKEN_VOCAB_UPGRADES) {
      return { basic: tok, stronger: SPOKEN_VOCAB_UPGRADES[tok] };
    }
  }
  return null;
}

export async function analyzeChatTurn(
  userText: string,
  level: ChatProficiencyLevel,
  options?: {
    viaVoice?: boolean;
    durationMs?: number;
    recognitionConfidence?: number | null;
    fetchImpl?: typeof fetch;
  },
): Promise<ChatTurnFeedback> {
  const trimmed = userText.trim();
  const cfg = CHAT_LEVEL_CONFIG[level];

  const spokenIssues = extractSpokenGrammarIssues(trimmed);
  const localIssues = detectDetailedWritingIssues(trimmed);

  // Best-effort live LanguageTool enrichment when outside tests (or when mock fetchImpl is passed)
  let liveIssues: WritingAiCorrection[] = [];
  let usedLiveGrammarApi = false;
  if (trimmed.length >= 12 && (!IS_TEST_ENV || Boolean(options?.fetchImpl))) {
    try {
      const variant = detectPreferredEnglishVariant(trimmed);
      const lt = await checkWithLanguageTool(trimmed, variant, {
        fetchImpl: options?.fetchImpl,
        timeoutMs: 6500,
      });
      liveIssues = lt.corrections;
      usedLiveGrammarApi = true;
    } catch {
      // Offline / rate limited: rely cleanly on local CLSL spoken + written analyzers.
    }
  }

  // Merge without overlapping spans or duplicate rules
  const merged: WritingAiCorrection[] = [];
  const seen = new Set<string>();
  const overlaps = (item: WritingAiCorrection) => {
    if (item.offset === undefined || item.length === undefined) return false;
    const end = item.offset + item.length;
    return merged.some(
      (m) => m.offset !== undefined && m.length !== undefined && item.offset! < m.offset + m.length && end > m.offset,
    );
  };

  for (const item of [...spokenIssues, ...liveIssues, ...localIssues]) {
    // For short casual voice transcripts, skip trailing-period nagging.
    if (options?.viaVoice && item.category === 'Punctuation' && /end your final sentence/i.test(item.reason)) {
      continue;
    }
    const key = `${item.original.toLowerCase()}->${item.suggestion.toLowerCase()}`;
    if (seen.has(key) || overlaps(item)) continue;
    seen.add(key);
    merged.push({
      ...item,
      original: sanitize(item.original),
      suggestion: sanitize(item.suggestion),
      reason: sanitize(item.reason),
      category: item.category ?? 'Grammar',
    });
    if (merged.length >= 6) break;
  }

  merged.sort((a, b) => (a.offset ?? 0) - (b.offset ?? 0));

  const penalty = merged.reduce((sum, c) => {
    if (c.category === 'Spelling' || c.category === 'Tense' || c.category === 'Grammar' || c.category === 'Word Form') {
      return sum + 11;
    }
    return sum + 5;
  }, 0);
  const wordCount = countWords(trimmed);
  const grammarScore = clamp(100 - penalty);

  // Pronunciation & Fluency analysis
  const fillers = detectFillerWords(trimmed);
  const wpm =
    options?.viaVoice && options.durationMs && options.durationMs > 900 && wordCount > 0
      ? Math.round((wordCount / options.durationMs) * 60000)
      : null;

  let paceLabel: ChatPronunciationTip['paceLabel'] = 'Text Turn';
  if (wpm !== null) {
    if (wpm < cfg.targetWpm[0]) paceLabel = 'Slightly Slow';
    else if (wpm > cfg.targetWpm[1]) paceLabel = 'Slightly Fast';
    else paceLabel = 'Ideal Pace';
  }

  const baseConf =
    typeof options?.recognitionConfidence === 'number' && options.recognitionConfidence > 0
      ? Math.round(options.recognitionConfidence * 100)
      : options?.viaVoice
        ? 84
        : 90;
  const pronScore = clamp(
    baseConf -
      fillers.length * 6 -
      (paceLabel === 'Slightly Fast' || paceLabel === 'Slightly Slow' ? 6 : 0),
  );
  const confidenceLabel: ChatPronunciationTip['confidenceLabel'] =
    pronScore >= 82 ? 'Clear' : pronScore >= 64 ? 'Moderate' : 'Needs Repetition';

  const vocabUpgrade = findSpokenVocabUpgrade(trimmed);
  const correctedText = applyCorrectionsToText(trimmed, merged);
  const recastHint =
    merged.length > 0 ? `Natural recast: "${correctedText}"` : null;

  return {
    grammarScore,
    correctedText,
    corrections: merged,
    pronunciation: {
      score: pronScore,
      confidenceLabel,
      wpm,
      paceLabel,
      fillerCount: fillers.length,
      fillerWords: fillers.slice(0, 4),
      trickyWords: pickTrickyWords(correctedText),
    },
    vocabUpgrade,
    recastHint,
    usedLiveGrammarApi,
  };
}

function extractFocusKeyword(text: string): string | null {
  const words = text.toLowerCase().match(/\b[a-z]{4,14}\b/g) ?? [];
  const filtered = words.filter((w) => !STOP_WORDS.has(w));
  if (filtered.length === 0) return null;
  return filtered.sort((a, b) => b.length - a.length)[0];
}

export function generatePartnerReply(params: {
  scenarioId: ChatScenarioId;
  level: ChatProficiencyLevel;
  userText: string;
  feedback: ChatTurnFeedback;
  turnIndex: number;
  usedFollowUpIndices: readonly number[];
}): { text: string; followUpIndex: number } {
  const scenario = getChatScenario(params.scenarioId);
  const pool = scenario.followUps[params.level];
  const usedSet = new Set(params.usedFollowUpIndices);
  let chosenIdx = params.turnIndex % pool.length;
  for (let i = 0; i < pool.length; i += 1) {
    const candidate = (params.turnIndex + i) % pool.length;
    if (!usedSet.has(candidate)) {
      chosenIdx = candidate;
      break;
    }
  }
  const followUp = pool[chosenIdx];
  const keyword = extractFocusKeyword(params.userText);
  const wc = countWords(params.userText);
  const isQuestion = /\?\s*$/.test(params.userText.trim());

  let lead = '';
  if (params.feedback.corrections.length > 0 && params.feedback.correctedText !== params.userText.trim()) {
    const firstFix = params.feedback.corrections[0];
    // Implicit recast mirrors natural human tutoring without lecturing.
    lead = `Got it, you mean "${firstFix.suggestion}". `;
  } else if (isQuestion) {
    lead =
      params.level === 'Foundational'
        ? 'That is a good question! '
        : params.level === 'Independent'
          ? 'Good question. Looking at it practically, I would start with the simplest step first. '
          : 'Sharp question. The answer really hinges on your priority and timeframe. ';
  } else if (keyword) {
    if (params.level === 'Foundational') {
      lead = `Nice mention of ${keyword}! `;
    } else if (params.level === 'Independent') {
      lead = `I appreciate what you said about ${keyword}. `;
    } else {
      lead = `Your point about ${keyword} frames the tension clearly. `;
    }
  } else if (wc < CHAT_LEVEL_CONFIG[params.level].minIdealWords) {
    lead =
      params.level === 'Foundational'
        ? 'Good start! Try adding one more detail. '
        : 'Concise answer. Let us stretch that idea a step further. ';
  } else {
    lead =
      params.level === 'Foundational'
        ? 'Well said! '
        : params.level === 'Independent'
          ? 'That makes a lot of sense. '
          : 'Strong reasoning. ';
  }

  return {
    text: sanitize(`${lead}${followUp}`),
    followUpIndex: chosenIdx,
  };
}

export function evaluateEchoPronunciation(target: string, spoken: string, durationMs: number) {
  return evaluateSpeakingReadAloud(target, spoken, Math.max(1000, durationMs));
}

export function getAdaptiveLevelSuggestion(
  currentLevel: ChatProficiencyLevel,
  userMessages: readonly ChatMessage[],
): { suggestedLevel: ChatProficiencyLevel; direction: 'up' | 'down'; reason: string } | null {
  const scored = userMessages.filter((m) => m.role === 'user' && m.feedback);
  if (scored.length < 3) return null;
  const recent = scored.slice(-3);
  const avg =
    recent.reduce((sum, m) => sum + ((m.feedback!.grammarScore + m.feedback!.pronunciation.score) / 2), 0) /
    recent.length;
  const avgWords =
    recent.reduce((sum, m) => sum + countWords(m.text), 0) / recent.length;
  const idx = CHAT_LEVELS.indexOf(currentLevel);

  if (avg >= 86 && avgWords >= CHAT_LEVEL_CONFIG[currentLevel].minIdealWords && idx < CHAT_LEVELS.length - 1) {
    const next = CHAT_LEVELS[idx + 1];
    return {
      suggestedLevel: next,
      direction: 'up',
      reason: `Your last 3 turns averaged ${Math.round(avg)}%. Ready to step up to ${next}?`,
    };
  }
  if (avg < 58 && idx > 0) {
    const prev = CHAT_LEVELS[idx - 1];
    return {
      suggestedLevel: prev,
      direction: 'down',
      reason: `Switching down to ${prev} gives slower pacing and extra sentence hints while you build accuracy.`,
    };
  }
  return null;
}

export function createEmptyChatProfile(studentKey: string): ChatPartnerProfile {
  return {
    studentKey,
    sessionsCompleted: 0,
    totalTurns: 0,
    totalWords: 0,
    totalFillers: 0,
    avgGrammarScore: null,
    avgClarityScore: null,
    cleanTurnStreak: 0,
    bestCleanStreak: 0,
    errorCountsByCategory: {},
    recentMistakes: [],
    learnedUpgrades: [],
    updatedAt: new Date().toISOString(),
  };
}

export function loadChatPartnerProfile(studentKey: string): ChatPartnerProfile {
  try {
    const raw = window.localStorage.getItem(`${PROFILE_PREFIX}${studentKey}`);
    if (!raw) return createEmptyChatProfile(studentKey);
    const parsed = JSON.parse(raw) as Partial<ChatPartnerProfile>;
    return {
      ...createEmptyChatProfile(studentKey),
      ...parsed,
      studentKey,
      errorCountsByCategory: parsed.errorCountsByCategory ?? {},
      recentMistakes: Array.isArray(parsed.recentMistakes) ? parsed.recentMistakes : [],
      learnedUpgrades: Array.isArray(parsed.learnedUpgrades) ? parsed.learnedUpgrades : [],
    };
  } catch {
    return createEmptyChatProfile(studentKey);
  }
}

export function saveChatPartnerProfile(profile: ChatPartnerProfile): void {
  try {
    window.localStorage.setItem(`${PROFILE_PREFIX}${profile.studentKey}`, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors.
  }
}

export function recordChatTurnToProfile(
  profile: ChatPartnerProfile,
  params: {
    text: string;
    feedback: ChatTurnFeedback;
    scenarioId: ChatScenarioId;
    level: ChatProficiencyLevel;
  },
): ChatPartnerProfile {
  const wc = countWords(params.text);
  const prevTurns = profile.totalTurns;
  const totalTurns = prevTurns + 1;
  const avgGrammarScore = Math.round(
    (((profile.avgGrammarScore ?? 0) * prevTurns) + params.feedback.grammarScore) / totalTurns,
  );
  const avgClarityScore = Math.round(
    (((profile.avgClarityScore ?? 0) * prevTurns) + params.feedback.pronunciation.score) / totalTurns,
  );
  const isClean = params.feedback.corrections.length === 0;
  const cleanTurnStreak = isClean ? profile.cleanTurnStreak + 1 : 0;
  const errorCounts = { ...profile.errorCountsByCategory };
  for (const c of params.feedback.corrections) {
    const cat = c.category ?? 'Grammar';
    errorCounts[cat] = (errorCounts[cat] ?? 0) + 1;
  }

  const nextMistakes = [
    ...params.feedback.corrections.map((c) => ({
      original: c.original,
      suggestion: c.suggestion,
      category: c.category ?? 'Grammar',
      reason: c.reason,
    })),
    ...profile.recentMistakes,
  ].slice(0, 12);

  const learnedUpgrades = [...profile.learnedUpgrades];
  if (params.feedback.vocabUpgrade) {
    const entry = `${params.feedback.vocabUpgrade.basic} -> ${params.feedback.vocabUpgrade.stronger}`;
    if (!learnedUpgrades.includes(entry)) learnedUpgrades.unshift(entry);
  }

  const next: ChatPartnerProfile = {
    ...profile,
    totalTurns,
    totalWords: profile.totalWords + wc,
    totalFillers: profile.totalFillers + params.feedback.pronunciation.fillerCount,
    avgGrammarScore,
    avgClarityScore,
    cleanTurnStreak,
    bestCleanStreak: Math.max(profile.bestCleanStreak, cleanTurnStreak),
    errorCountsByCategory: errorCounts,
    recentMistakes: nextMistakes,
    learnedUpgrades: learnedUpgrades.slice(0, 10),
    lastScenarioId: params.scenarioId,
    lastLevel: params.level,
    updatedAt: new Date().toISOString(),
  };
  saveChatPartnerProfile(next);
  return next;
}

export function getPersonalizedFocusTip(profile: ChatPartnerProfile): {
  headline: string;
  detail: string;
} {
  if (profile.totalTurns === 0) {
    return {
      headline: 'Personal Focus: Build Your First Baseline',
      detail: 'Speak or type 3 turns so Chat Partner can detect your grammar habits, pace, and next practice goal.',
    };
  }
  const topCat = Object.entries(profile.errorCountsByCategory).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0];
  if (topCat && (topCat[1] ?? 0) >= 2) {
    const cat = topCat[0] as WritingErrorCategory;
    const count = topCat[1] ?? 0;
    const tipMap: Record<WritingErrorCategory, string> = {
      Tense: 'Keep past and present verb tenses steady inside each answer.',
      Spelling: 'Slow down slightly when typing tricky words and review highlighted edits.',
      Grammar: 'Double-check subject-verb agreement and articles (a / an) before speaking.',
      'Word Form': 'Choose adverbs (-ly) when describing how an action is performed.',
      Punctuation: 'Use crisp pauses and clean sentence endings between ideas.',
      Capitalization: 'Remember to capitalize the pronoun "I" and opening words.',
      Style: 'Replace casual fillers with sharp, direct phrasing.',
    };
    return {
      headline: `Personal Focus: ${cat} (${count} past slip${count === 1 ? '' : 's'})`,
      detail: tipMap[cat],
    };
  }
  if (profile.totalFillers >= 3) {
    return {
      headline: `Personal Focus: Reduce Filler Words (${profile.totalFillers} logged)`,
      detail: 'Pause quietly for one breath instead of saying "um", "uh", or "like".',
    };
  }
  return {
    headline: 'Personal Focus: Expand Fluency & Precision',
    detail: `Great streak (${profile.bestCleanStreak} clean turn${profile.bestCleanStreak === 1 ? '' : 's'})! Try stretching answers with examples and linking words.`,
  };
}

export function computeSessionSummary(messages: readonly ChatMessage[]): ChatSessionSummary {
  const userMsgs = messages.filter((m) => m.role === 'user' && m.feedback);
  if (userMsgs.length === 0) {
    return {
      turnCount: 0,
      totalWords: 0,
      overallScore: 0,
      grammarAvg: 0,
      clarityAvg: 0,
      avgWpm: null,
      totalFillers: 0,
      topErrors: [],
      keyCorrections: [],
      vocabUpgrades: [],
      recommendedStudyTopic: {
        label: 'Speaking Practice',
        reason: 'Complete at least one voice turn to unlock a tailored recommendation.',
      },
    };
  }

  const totalWords = userMsgs.reduce((s, m) => s + countWords(m.text), 0);
  const grammarAvg = Math.round(userMsgs.reduce((s, m) => s + m.feedback!.grammarScore, 0) / userMsgs.length);
  const clarityAvg = Math.round(
    userMsgs.reduce((s, m) => s + m.feedback!.pronunciation.score, 0) / userMsgs.length,
  );
  const wpmTurns = userMsgs
    .map((m) => m.feedback!.pronunciation.wpm)
    .filter((v): v is number => typeof v === 'number');
  const avgWpm =
    wpmTurns.length > 0 ? Math.round(wpmTurns.reduce((s, v) => s + v, 0) / wpmTurns.length) : null;
  const totalFillers = userMsgs.reduce((s, m) => s + m.feedback!.pronunciation.fillerCount, 0);

  const errorMap = new Map<WritingErrorCategory, number>();
  const keyCorrections: WritingAiCorrection[] = [];
  const vocabUpgrades: ChatWordUpgradeTip[] = [];
  const seenUpgrade = new Set<string>();

  for (const m of userMsgs) {
    for (const c of m.feedback!.corrections) {
      const cat = c.category ?? 'Grammar';
      errorMap.set(cat, (errorMap.get(cat) ?? 0) + 1);
      if (keyCorrections.length < 8) keyCorrections.push(c);
    }
    const up = m.feedback!.vocabUpgrade;
    if (up && !seenUpgrade.has(up.basic)) {
      seenUpgrade.add(up.basic);
      vocabUpgrades.push(up);
    }
  }

  const topErrors = [...errorMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([category, count]) => ({ category, count }));

  const overallScore = clamp(grammarAvg * 0.55 + clarityAvg * 0.45);
  const topCat = topErrors[0]?.category;
  const recommendedStudyTopic =
    topCat === 'Tense'
      ? { label: 'Grammar -> Tenses', reason: 'Targeted practice to lock in past/present verb consistency.' }
      : topCat === 'Word Form'
        ? { label: 'Grammar -> Parts of Speech', reason: 'Practice distinguishing adjectives and adverbs cleanly.' }
        : topCat === 'Grammar'
          ? { label: 'Grammar -> Subject-Verb Agreement', reason: 'Quick drills for accurate real-time sentence agreement.' }
          : totalFillers >= 2
            ? { label: 'Speaking -> Learn Phonetics', reason: 'Build confident breath pauses to replace filler words.' }
            : { label: 'Vocabulary -> Synonyms', reason: 'Upgrade everyday words into precise, fluent expressions.' };

  return {
    turnCount: userMsgs.length,
    totalWords,
    overallScore,
    grammarAvg,
    clarityAvg,
    avgWpm,
    totalFillers,
    topErrors,
    keyCorrections,
    vocabUpgrades,
    recommendedStudyTopic,
  };
}
