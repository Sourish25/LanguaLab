import {
  COLLOCATION_UPGRADES,
  TRICKY_PRONUNCIATION_MAP,
  type TrickyPronunciationEntry,
} from '../data/chatPartnerKnowledge';
import {
  CHAT_LEVEL_CONFIG,
  CHAT_LEVELS,
  type ChatProficiencyLevel,
  type ChatScenarioId,
} from '../data/chatPartnerScenarios';
import type { WritingAiCorrection, WritingErrorCategory } from '../types/domain';
import {
  buildPartnerTurn,
  createInitialConversationMemory,
  type ConversationMemory,
} from './chatConversationEngine';
import {
  autoPunctuateSpokenText,
  detectTextSpeakIssues,
  evaluateContextRelevance,
  looksLikeQuestion,
  SPOKEN_REDUCTIONS,
  type ContextRelevanceResult,
  type SpokenPunctuationJudgment,
} from './chatGuardrails';
import { checkWithLanguageTool, detectPreferredEnglishVariant } from './writingEvaluator';
import { detectDetailedWritingIssues } from './writingSpellAndGrammar';
import { countWords, evaluateSpeakingReadAloud } from './writingSpeaking';

const PROFILE_PREFIX = 'clsl:chat-partner-profile:v1:';
const IS_TEST_ENV =
  typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test';

const FILLER_WORDS = new Set(['um', 'uh', 'umm', 'uhh', 'er', 'erm', 'ah', 'ahh', 'hmm']);

export interface ChatWordUpgradeTip {
  basic: string;
  stronger: string;
  reason: string;
}

export interface ChatPronunciationTip {
  /** Null on typed turns so typing never inflates pronunciation or adaptive level scoring. */
  score: number | null;
  confidenceLabel: 'Clear' | 'Moderate' | 'Needs Repetition' | 'Typed';
  wpm: number | null;
  paceLabel: 'Ideal Pace' | 'Slightly Slow' | 'Slightly Fast' | 'Text Turn';
  fillerCount: number;
  fillerWords: string[];
  trickyWords: TrickyPronunciationEntry[];
}

export interface ChatTurnFeedback {
  grammarScore: number;
  correctedText: string;
  /** Major edits (Grammar, Tense, Word Form, Spelling, text-speak, error-level Style) that affect Clean status & score. */
  corrections: WritingAiCorrection[];
  /** Minor polish tips (Capitalization, Punctuation, missing apostrophes) — turn stays marked Clean. */
  minorTips: WritingAiCorrection[];
  /** Full text with both major fixes and minor polish applied cleanly. */
  polishedText: string;
  /** Context check verifying the reply makes sense in the current conversation/scenario. */
  contextCheck: ContextRelevanceResult;
  /** Automatic punctuation reconstruction & pause judgment for voice turns (null on typed turns). */
  spokenPunctuation: SpokenPunctuationJudgment | null;
  pronunciation: ChatPronunciationTip;
  vocabUpgrade: ChatWordUpgradeTip | null;
  recastHint: string | null;
  coachingNote: string | null;
  usedLiveGrammarApi: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'partner';
  text: string;
  timestamp: string;
  simplerText?: string;
  exampleReply?: string;
  viaVoice?: boolean;
  durationMs?: number;
  feedback?: ChatTurnFeedback;
}

export interface ChatPartnerProfile {
  studentKey: string;
  sessionsCompleted: number;
  totalTurns: number;
  voicedTurns?: number;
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
  clarityAvg: number | null;
  avgWpm: number | null;
  totalFillers: number;
  topErrors: Array<{ category: WritingErrorCategory; count: number }>;
  keyCorrections: WritingAiCorrection[];
  vocabUpgrades: ChatWordUpgradeTip[];
  beforeAfterPairs: Array<{ original: string; improved: string; focus: string }>;
  nextDrill: { title: string; instruction: string };
  recommendedStudyTopic: { label: string; reason: string };
}

function sanitize(raw: string): string {
  return raw.replace(/\u2014/g, '-').replace(/\s+/g, ' ').trim();
}

function clamp(n: number, min = 0, max = 100): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function preserveInitialCase(source: string, replacement: string): string {
  if (!source || !replacement) return replacement;
  if (source[0] === source[0].toUpperCase() && source[0] !== source[0].toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

function extractSpokenGrammarIssues(text: string): WritingAiCorrection[] {
  const out: WritingAiCorrection[] = [];
  const rules: Array<{
    re: RegExp;
    category: WritingErrorCategory;
    build: (m: RegExpExecArray) => { suggestion: string; reason: string } | null;
  }> = [
    {
      re: /\b(yesterday|last\s+(?:week|month|year|night|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday))\s+(i|he|she|it|we|they|you)\s+(go|come|eat|see|take|make|do|have|get|write|buy|meet|win|lose|sleep|run|feel|speak|tell|give|drink|begin|break|drive|fall|fly|forget|grow|leave|pay|say|send|spend|teach|think|wear|wake)\b/gi,
      category: 'Tense',
      build: (m) => {
        const before = text.slice(Math.max(0, m.index - 12), m.index).toLowerCase();
        // Skip present perfect ("Since last week I have been studying") and valid present result ("After last night I feel exhausted")
        if (/\bsince\s+$/.test(before)) return null;
        if (/\bafter\s+$/.test(before) && /^(?:feel|have)$/.test(m[3].toLowerCase())) return null;
        const past: Record<string, string> = {
          go: 'went', come: 'came', eat: 'ate', see: 'saw', take: 'took',
          make: 'made', do: 'did', have: 'had', get: 'got', write: 'wrote',
          buy: 'bought', meet: 'met', win: 'won', lose: 'lost', sleep: 'slept',
          run: 'ran', feel: 'felt', speak: 'spoke', tell: 'told', give: 'gave',
          drink: 'drank', begin: 'began', break: 'broke', drive: 'drove', fall: 'fell',
          fly: 'flew', forget: 'forgot', grow: 'grew', leave: 'left', pay: 'paid',
          say: 'said', send: 'sent', spend: 'spent', teach: 'taught', think: 'thought',
          wear: 'wore', wake: 'woke',
        };
        const verb = past[m[3].toLowerCase()];
        if (!verb) return null;
        return {
          suggestion: `${m[1]} ${m[2]} ${verb}`,
          reason: `Use past tense "${verb}" after "${m[1]}".`,
        };
      },
    },
    {
      re: /\b(i|he|she|we|they|you)\s+(go|come|eat|see|take|make|buy|meet|win|lose|sleep|speak|give)\s+([^.?!,;:]{1,36}?)\s+(yesterday|last\s+(?:week|month|year|night|weekend))\b/gi,
      category: 'Tense',
      build: (m) => {
        const before = text.slice(Math.max(0, m.index - 18), m.index).toLowerCase();
        // Skip questions, auxiliaries, and habitual clauses ("Did I go...?", "Every time I see her she talks about yesterday")
        if (/\b(?:did|didn['’]?t|do|don['’]?t|does|doesn['’]?t|will|would|can|could|should|to|every\s+time)\s+$/.test(before)) {
          return null;
        }
        // Skip relative/comparison clauses referencing a past event ("I go to the gym that opened last week", "I sleep better now than last night")
        if (/\b(?:that|which|who|where|than|as|unlike|about|since|opened|visited|called|met|saw|bought|took|did)\b/i.test(m[3])) {
          return null;
        }
        const past: Record<string, string> = {
          go: 'went', come: 'came', eat: 'ate', see: 'saw', take: 'took',
          make: 'made', buy: 'bought', meet: 'met', win: 'won', lose: 'lost',
          sleep: 'slept', speak: 'spoke', give: 'gave',
        };
        const verb = past[m[2].toLowerCase()];
        if (!verb) return null;
        return {
          suggestion: `${m[1]} ${verb} ${m[3]} ${m[4]}`,
          reason: `Use past tense "${verb}" because it happened "${m[4]}".`,
        };
      },
    },
    {
      re: /\b(didn['’]?t|did\s+not)\s+(went|ate|saw|took|made|bought|came|wrote|met|slept|spoke|told|gave|won|lost|knew|ran|felt|had|did|began|broke|drove|fell|flew|forgot|grew|left|paid|said|sent|spent|taught|thought|wore|woke|drank|found|heard|kept|sat|sold)\b/gi,
      category: 'Tense',
      build: (m) => {
        const base: Record<string, string> = {
          went: 'go', ate: 'eat', saw: 'see', took: 'take', made: 'make',
          bought: 'buy', came: 'come', wrote: 'write', met: 'meet', slept: 'sleep',
          spoke: 'speak', told: 'tell', gave: 'give', won: 'win', lost: 'lose',
          knew: 'know', ran: 'run', felt: 'feel', had: 'have', did: 'do',
          began: 'begin', broke: 'break', drove: 'drive', fell: 'fall', flew: 'fly',
          forgot: 'forget', grew: 'grow', left: 'leave', paid: 'pay', said: 'say',
          sent: 'send', spent: 'spend', taught: 'teach', thought: 'think', wore: 'wear',
          woke: 'wake', drank: 'drink', found: 'find', heard: 'hear', kept: 'keep',
          sat: 'sit', sold: 'sell',
        };
        const fix = base[m[2].toLowerCase()];
        if (!fix) return null;
        return {
          suggestion: `${m[1]} ${fix}`,
          reason: `After "${m[1]}", use the base verb "${fix}".`,
        };
      },
    },
    {
      re: /\b(have|has|had)\s+(went|came|ate|saw|wrote|spoke|ran|took|gave|did|broke|began|drank|forgot|chose|drove|fell|flew|grew|knew|sang|swam|wore|woke)\b/gi,
      category: 'Tense',
      build: (m) => {
        const pp: Record<string, string> = {
          went: 'gone', came: 'come', ate: 'eaten', saw: 'seen', wrote: 'written',
          spoke: 'spoken', ran: 'run', took: 'taken', gave: 'given', did: 'done',
          broke: 'broken', began: 'begun', drank: 'drunk', forgot: 'forgotten',
          chose: 'chosen', drove: 'driven', fell: 'fallen', flew: 'flown',
          grew: 'grown', knew: 'known', sang: 'sung', swam: 'swum',
          wore: 'worn', woke: 'woken',
        };
        const fix = pp[m[2].toLowerCase()];
        if (!fix) return null;
        return {
          suggestion: `${m[1]} ${fix}`,
          reason: `Use the past participle "${fix}" after "${m[1]}".`,
        };
      },
    },
    {
      re: /\b(he|she|it)\s+(don['’]?t|have|go|work|like|need|want|make|know)\b/gi,
      category: 'Grammar',
      build: (m) => {
        const before = text.slice(Math.max(0, m.index - 22), m.index).toLowerCase();
        // Skip questions & auxiliaries/causatives/perception verbs ("Does she have time?", "That makes it work", "I saw it work")
        if (/\b(?:does|doesn['’]?t|did|didn['’]?t|do|can|could|will|would|shall|should|may|might|must|let|lets|letting|make|makes|making|made|help|helps|helped|saw|see|watch|watched|hear|heard|feel|felt)\s+$/.test(before)) {
          return null;
        }
        const third: Record<string, string> = {
          "don't": "doesn't", 'don’t': "doesn't", have: 'has', go: 'goes',
          work: 'works', like: 'likes', need: 'needs', want: 'wants', make: 'makes', know: 'knows',
        };
        const fix = third[m[2].toLowerCase()];
        if (!fix) return null;
        return {
          suggestion: `${m[1]} ${fix}`,
          reason: `Pair "${m[1]}" with the third-person form "${fix}".`,
        };
      },
    },
    {
      re: /\b(they|we|you)\s+is\b/gi,
      category: 'Grammar',
      build: (m) => {
        const before = text.slice(0, m.index);
        if (m.index > 0 && !/(?:^|[.!?,\n;:]|\b(?:and|but|so|or|because|if|when|while|though|although|that|since|whether))\s+$/i.test(before)) {
          return null;
        }
        return {
          suggestion: `${m[1]} are`,
          reason: `Use "are" (not "is") with "${m[1]}".`,
        };
      },
    },
    {
      re: /\b(everyone|everybody|someone|somebody|nobody|each\s+student)\s+are\b/gi,
      category: 'Grammar',
      build: (m) => ({
        suggestion: `${m[1]} is`,
        reason: `"${m[1]}" takes the singular verb "is".`,
      }),
    },
    {
      re: /\b(people)\s+is\b/gi,
      category: 'Grammar',
      build: (m) => {
        const before = text.slice(0, m.index);
        // Skip gerunds & prepositions ("Working with people is my strength", "Meeting people is fun")
        if (m.index > 0 && !/(?:^|[.!?,\n;:]|\b(?:and|but|so|or|because|if|when|while|though|although|that|since|whether|many|most|some|few|these|those|the))\s+$/i.test(before)) {
          return null;
        }
        return {
          suggestion: `${m[1]} are`,
          reason: '"People" is plural, so use "people are".',
        };
      },
    },
    {
      re: /\bmuch\s+(people|friends|books|ideas|questions|students|problems|mistakes)\b/gi,
      category: 'Grammar',
      build: (m) => ({
        suggestion: `many ${m[1]}`,
        reason: `Use "many" (not "much") with countable plural noun "${m[1]}".`,
      }),
    },
    {
      re: /\bmany\s+(information|advice|luggage|furniture|equipment|homework|news|time|money|water)\b(?!\s+(?:[a-z]+s|management|saving|consuming|based)\b)/gi,
      category: 'Grammar',
      build: (m) => ({
        suggestion: `much ${m[1]}`,
        reason: `Use "much" (or "a lot of") with uncountable noun "${m[1]}".`,
      }),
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
      re: /\bi\s+am\s+having\s+a\s+doubt\b/gi,
      category: 'Grammar',
      build: () => ({
        suggestion: 'I have a question',
        reason: 'In international English, say "I have a question" instead of "I am having a doubt".',
      }),
    },
    {
      re: /\bgoing\s+to\s+home\b/gi,
      category: 'Grammar',
      build: () => ({
        suggestion: 'going home',
        reason: 'Drop "to" before "home" when describing direction.',
      }),
    },
    {
      re: /\b(explain|listen|say|reply)\s+me\b/gi,
      category: 'Grammar',
      build: (m) => {
        const v = m[1].toLowerCase();
        if (v === 'say') return { suggestion: 'tell me', reason: 'Use "tell me" (or "say to me").' };
        return { suggestion: `${m[1]} to me`, reason: `Add "to" after "${m[1]}": "${m[1]} to me".` };
      },
    },
    {
      re: /\blisten\s+music\b/gi,
      category: 'Grammar',
      build: () => ({
        suggestion: 'listen to music',
        reason: 'Add "to" after "listen" before an object.',
      }),
    },
    {
      re: /\bwait\s+you\b/gi,
      category: 'Grammar',
      build: () => ({
        suggestion: 'wait for you',
        reason: 'Add "for" after "wait" before a person or event.',
      }),
    },
    {
      re: /\bdepends?\s+of\b/gi,
      category: 'Grammar',
      build: (m) => ({
        suggestion: m[0].replace(/\bof\b/i, 'on'),
        reason: 'Use "depend on", not "depend of".',
      }),
    },
    {
      re: /\binterested\s+on\b/gi,
      category: 'Grammar',
      build: () => ({
        suggestion: 'interested in',
        reason: 'Use "interested in", not "interested on".',
      }),
    },
    {
      re: /\bgood\s+in\s+(english|maths|math|science|coding|speaking|writing|sports)\b/gi,
      category: 'Grammar',
      build: (m) => {
        const before = text.slice(Math.max(0, m.index - 22), m.index).toLowerCase();
        if (/\b(?:sound|sounds|sounded|look|looks|looked|read|reads|written|translated|say|said)\s+$/.test(before)) {
          return null;
        }
        return {
          suggestion: `good at ${m[1]}`,
          reason: `Use "good at ${m[1]}" for skills and subjects.`,
        };
      },
    },
    {
      re: /\btell\s+to\s+me\b|\btold\s+to\s+me\b/gi,
      category: 'Grammar',
      build: (m) => ({
        suggestion: m[0].replace(/\bto\s+/i, ''),
        reason: '"Tell/told" connects directly to the listener without "to".',
      }),
    },
    {
      re: /\breach\s+to\s+(?:the\s+)?(station|airport|college|school|office|hotel|city|home|class|campus)\b/gi,
      category: 'Grammar',
      build: (m) => ({
        suggestion: m[0].replace(/\bto\s+/i, ''),
        reason: 'Drop "to" after "reach" before a destination.',
      }),
    },
    {
      re: /\border\s+for\s+(food|coffee|tea|pizza|lunch|dinner|breakfast|tickets?)\b/gi,
      category: 'Grammar',
      build: (m) => {
        const before = text.slice(Math.max(0, m.index - 24), m.index).toLowerCase();
        // Skip noun uses ("place an order for pizza", "in order for food to stay fresh", "his first order for coffee")
        if (/\b(?:in|an?|the|my|our|your|his|her|their|this|that)(?:\s+(?:first|last|next|new|big|small|online|another|some|any|no))?\s+$/.test(before)) {
          return null;
        }
        return {
          suggestion: `order ${m[1]}`,
          reason: 'Drop "for" after the verb "order".',
        };
      },
    },
    {
      re: /\bmarried\s+with\b(?!\s+(?:\d+|one|two|three|four|five|six|several|many|a\s+(?:\w+\s+)?(?:family|son|daughter|kid|child|baby|boy|girl|toddler)|kids?|children|sons?|daughters?))/gi,
      category: 'Grammar',
      build: () => ({
        suggestion: 'married to',
        reason: 'Use "married to someone" for a spouse (keep "with" only when meaning "with children").',
      }),
    },
    {
      re: /\bsince\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten|a\s+few|many)\s+(second|minute|hour|day|week|month|year)s?(?!\s+ago\b)\b/gi,
      category: 'Grammar',
      build: (m) => {
        const isOne = m[1].toLowerCase() === 'one' || m[1] === '1';
        return {
          suggestion: `for ${m[1]} ${m[2]}${isOne ? '' : 's'}`,
          reason: 'Use "for" with durations (e.g. "for two years") and "since" with a starting point.',
        };
      },
    },
    {
      re: /\b(informations|advices|furnitures|equipments|childrens|homeworks|luggages|evidences|feedbacks)\b/gi,
      category: 'Grammar',
      build: (m) => {
        const fixMap: Record<string, string> = {
          informations: 'information', advices: 'advice', furnitures: 'furniture',
          equipments: 'equipment', childrens: 'children', homeworks: 'homework',
          luggages: 'luggage', evidences: 'evidence', feedbacks: 'feedback',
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
      re: /\b(a)\s+([aeiou][a-zA-Z]*)\b/gi,
      category: 'Grammar',
      build: (m) => {
        const art = m[1];
        const raw = m[2];
        const next = raw.toLowerCase();
        // Skip single uppercase letters (e.g. "Plan A") or verbs/prepositions following a letter label ("Plan A is", "Option A or")
        if (raw.length === 1 && raw === raw.toUpperCase()) return null;
        if (art === 'A' && m.index > 0 && !/[.!?\n]\s*$/.test(text.slice(0, m.index))) return null;
        if (/^(?:is|are|was|were|be|or|and|on|in|at|to|of)$/.test(next)) return null;
        // Skip /j/ and /w/ consonant-sound openings & initialisms (US, USA, UK, UAE, UN, URL, uni-, use-, one, once)
        if (/^(?:US|USA|UK|UAE|UN|EU|UI|UX|URL|USB|UFO)$/.test(raw)) return null;
        if (/^(?:uni(?:form|t|on|q|ver|lat|fy)|use|usu|ute|uti|utop|uku|eul|eup|ewe|eur|one|once|ubi|uro)/.test(next)) {
          return null;
        }
        return {
          suggestion: `${art === 'A' ? 'An' : 'an'} ${raw}`,
          reason: `Use "an" before the vowel sound in "${raw}".`,
        };
      },
    },
    {
      re: /\b([Aa]n)\s+([bcdfghjklmnpqrstvwxyz][a-zA-Z0-9]*)\b/g,
      category: 'Grammar',
      build: (m) => {
        const art = m[1];
        const raw = m[2];
        const next = raw.toLowerCase();
        if (raw.length === 1 && raw === raw.toUpperCase()) return null;
        if (/^(?:MBA|MRI|MP|MP3|MSc|ML|MBBS|MNC|MCQ|NGO|NHS|SMS|SQL|SSC|SUV|HTML|HR|LLM|LCD|FAQ|FBI|FM|LED|X)$/i.test(raw) || /^[FHLMNRSX]-[a-z]+/i.test(raw)) {
          return null;
        }
        if (/^(?:hour|honest|honour|honor|heir|herb)/.test(next)) return null;
        return {
          suggestion: `${art[0] === 'A' ? 'A' : 'a'} ${raw}`,
          reason: `Use "a" before the consonant sound in "${raw}".`,
        };
      },
    },
  ];

  for (const col of COLLOCATION_UPGRADES) {
    if (!col.isError) continue;
    const globalRe = new RegExp(col.pattern.source, 'gi');
    let m: RegExpExecArray | null;
    while ((m = globalRe.exec(text)) !== null) {
      const replacement = col.buildReplacement ? col.buildReplacement(m) : col.stronger;
      out.push({
        original: sanitize(m[0]),
        suggestion: preserveInitialCase(m[0], sanitize(replacement)),
        reason: sanitize(col.reason),
        category: 'Style',
        offset: m.index,
        length: m[0].length,
      });
    }
  }

  for (const rule of rules) {
    let m: RegExpExecArray | null;
    rule.re.lastIndex = 0;
    while ((m = rule.re.exec(text)) !== null) {
      const built = rule.build(m);
      if (!built) continue;
      out.push({
        original: sanitize(m[0]),
        suggestion: preserveInitialCase(m[0], sanitize(built.suggestion)),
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
    if (start >= 0 && end <= updated.length && end >= start) {
      updated = updated.slice(0, start) + c.suggestion + updated.slice(end);
    }
  }
  return updated.replace(/\s+([,.?!;:])/g, '$1').replace(/\s{2,}/g, ' ').trim();
}

function detectFillerWords(text: string): string[] {
  const lower = text.toLowerCase();
  const tokens = lower.match(/\b[a-z]+\b/g) ?? [];
  const found: string[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok === 'like') {
      const prev = tokens[i - 1] ?? '';
      const next = tokens[i + 1] ?? '';
      // Skip "I like X", "is like a sister", "so like that"
      if (
        /^(?:was|were|um|uh|basically|literally)$/.test(prev) &&
        !/^(?:a|an|the|my|his|her|this|that|saying|being)$/.test(next)
      ) {
        found.push(tok);
      }
      continue;
    }
    if (FILLER_WORDS.has(tok)) found.push(tok);
  }
  // Only flag parenthetical "you know" / "i mean" fillers, NOT "Do you know where...?" or "I mean to finish"
  if (/(?:,\s*you know\s*[,.;!?]|^\s*you know,|you know\s+(?:um|uh|like)\b)/i.test(lower)) {
    found.push('you know');
  }
  if (/(?:,\s*i mean\s*,|^\s*i mean,)/i.test(lower)) {
    found.push('I mean');
  }
  return found;
}

function pickTrickyWords(text: string): TrickyPronunciationEntry[] {
  const words = text.toLowerCase().match(/\b[a-z]+\b/g) ?? [];
  const seen = new Set<string>();
  const picked: TrickyPronunciationEntry[] = [];
  for (const w of words) {
    if (seen.has(w)) continue;
    const entry = TRICKY_PRONUNCIATION_MAP.get(w);
    if (!entry) continue;
    seen.add(w);
    picked.push(entry);
    if (picked.length >= 3) break;
  }
  return picked;
}

function findContextVocabUpgrade(text: string): ChatWordUpgradeTip | null {
  for (const rule of COLLOCATION_UPGRADES) {
    if (rule.isError) continue;
    const match = rule.pattern.exec(text);
    if (match) {
      return {
        basic: match[0],
        stronger: rule.stronger,
        reason: rule.reason,
      };
    }
  }
  return null;
}

function severityRank(category?: WritingErrorCategory): number {
  if (category === 'Tense' || category === 'Grammar') return 0;
  if (category === 'Word Form' || category === 'Spelling') return 1;
  if (category === 'Style') return 2;
  return 3;
}

const PROPER_NOUN_FIXES: Readonly<Record<string, string>> = {
  monday: 'Monday', tuesday: 'Tuesday', wednesday: 'Wednesday', thursday: 'Thursday',
  friday: 'Friday', saturday: 'Saturday', sunday: 'Sunday',
  january: 'January', february: 'February', march: 'March', april: 'April',
  june: 'June', july: 'July', august: 'August', september: 'September',
  october: 'October', november: 'November', december: 'December',
  english: 'English', hindi: 'Hindi', french: 'French', spanish: 'Spanish',
  german: 'German', japanese: 'Japanese', chinese: 'Chinese', arabic: 'Arabic',
  india: 'India', indian: 'Indian', london: 'London', paris: 'Paris',
  tokyo: 'Tokyo', japan: 'Japan', europe: 'Europe', america: 'America',
  american: 'American', british: 'British', australia: 'Australia', australian: 'Australian',
  delhi: 'Delhi', mumbai: 'Mumbai', bangalore: 'Bangalore', bengaluru: 'Bengaluru',
  pune: 'Pune', chennai: 'Chennai', kolkata: 'Kolkata', hyderabad: 'Hyderabad', goa: 'Goa',
  netflix: 'Netflix', youtube: 'YouTube', instagram: 'Instagram', whatsapp: 'WhatsApp',
  spotify: 'Spotify', chatgpt: 'ChatGPT', gemini: 'Gemini', ielts: 'IELTS', toefl: 'TOEFL',
};

const CONTRACTION_APOSTROPHES: Readonly<Record<string, string>> = {
  dont: "don't", cant: "can't", wont: "won't", im: "I'm", ive: "I've",
  didnt: "didn't", doesnt: "doesn't", isnt: "isn't", arent: "aren't",
  wasnt: "wasn't", werent: "weren't", wouldnt: "wouldn't", couldnt: "couldn't",
  shouldnt: "shouldn't", thats: "that's", whats: "what's", hes: "he's",
  shes: "she's", youre: "you're", theyre: "they're", weve: "we've",
  youll: "you'll", hasnt: "hasn't", havent: "haven't", hadnt: "hadn't",
  aint: "ain't",
};

function extractMinorPolishTips(
  text: string,
  extraMinorCandidates: readonly WritingAiCorrection[],
  majorCorrections: readonly WritingAiCorrection[],
): WritingAiCorrection[] {
  const out: WritingAiCorrection[] = [];
  const seen = new Set<string>();
  const overlapsAny = (offset: number, length: number, list: readonly WritingAiCorrection[]) => {
    const end = offset + length;
    return list.some(
      (m) => m.offset !== undefined && m.length !== undefined && offset < m.offset + m.length && end > m.offset,
    );
  };
  const pushTip = (tip: WritingAiCorrection) => {
    if (tip.offset === undefined || tip.length === undefined) return;
    if (tip.original === tip.suggestion) return;
    if (overlapsAny(tip.offset, tip.length, majorCorrections)) return;
    if (overlapsAny(tip.offset, tip.length, out)) return;
    const key = `${tip.offset}:${tip.length}:${tip.suggestion}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({
      ...tip,
      original: sanitize(tip.original),
      suggestion: sanitize(tip.suggestion),
      reason: sanitize(tip.reason),
    });
  };

  // 1. Standalone lowercase pronoun "i" / "i'm" / "i've" / "i'll" / "i'd"
  const iRe = /(?:^|[\s("'])(i(?:'m|'ve|'ll|'d)?)(?=$|[\s.,!?;:"')])/g;
  let im: RegExpExecArray | null;
  while ((im = iRe.exec(text)) !== null) {
    const offset = im.index + (im[0].length - im[1].length);
    pushTip({
      original: im[1],
      suggestion: `I${im[1].slice(1)}`,
      reason: 'Always capitalize the pronoun "I".',
      category: 'Capitalization',
      offset,
      length: im[1].length,
    });
  }

  // 2. Missing apostrophes (handles BOTH lower & capitalized like "Cant sleep", "Dont go") & lowercase proper nouns
  const wordRe = /\b[A-Za-z]+\b/g;
  let wm: RegExpExecArray | null;
  while ((wm = wordRe.exec(text)) !== null) {
    const raw = wm[0];
    const lower = raw.toLowerCase();
    const offset = wm.index;
    const prev = offset > 0 ? text[offset - 1] : '';
    const after = text.slice(offset + raw.length);
    if (prev === "'" || prev === '’') continue;

    if (lower in CONTRACTION_APOSTROPHES) {
      const fix = CONTRACTION_APOSTROPHES[lower];
      const isSentenceStart = offset === 0 || /[.?!]\s+$/.test(text.slice(0, offset));
      const startsUpper = raw[0] === raw[0].toUpperCase() && raw[0] !== raw[0].toLowerCase();
      const suggestion = isSentenceStart || startsUpper ? fix[0].toUpperCase() + fix.slice(1) : fix;
      pushTip({
        original: raw,
        suggestion,
        reason: `Add an apostrophe${isSentenceStart && !startsUpper ? ' and capitalize' : ''} in "${suggestion}".`,
        category: 'Punctuation',
        offset,
        length: raw.length,
      });
      continue;
    }

    if (raw === lower && raw in PROPER_NOUN_FIXES) {
      // Skip domains like "youtube.com"
      if (/^\.[a-z]{2,}/i.test(after)) continue;
      // Only capitalize "march" when used as a month ("in march", "march 5")
      if (raw === 'march') {
        const before = text.slice(Math.max(0, offset - 12), offset);
        const monthLead = /\b(?:in|of|this|last|next|early|mid|late|by|until|till|since|before|after|on|during)\s+$/i.test(before);
        const monthDay = /^\s+\d{1,2}\b/.test(after);
        if (!monthLead && !monthDay) continue;
      }
      const proper = PROPER_NOUN_FIXES[raw];
      pushTip({
        original: raw,
        suggestion: proper,
        reason: `Capitalize the proper noun "${proper}".`,
        category: 'Capitalization',
        offset,
        length: raw.length,
      });
    }
  }

  // 3. Opening capitalization
  const firstLetterIdx = text.search(/[a-zA-Z]/);
  if (firstLetterIdx >= 0 && text[firstLetterIdx] === text[firstLetterIdx].toLowerCase()) {
    const wordMatch = /^[a-z]+/i.exec(text.slice(firstLetterIdx));
    const orig = wordMatch ? wordMatch[0] : text[firstLetterIdx];
    pushTip({
      original: orig,
      suggestion: orig[0].toUpperCase() + orig.slice(1),
      reason: 'Capitalize the first word of your sentence.',
      category: 'Capitalization',
      offset: firstLetterIdx,
      length: orig.length,
    });
  }

  // 4. Capitalize first letter after sentence-ending punctuation (skip abbreviations like a.m., p.m., e.g., i.e., etc., Mr., Dr.)
  const afterEndRe = /([.?!]\s+)([a-z]+)/g;
  let aem: RegExpExecArray | null;
  while ((aem = afterEndRe.exec(text)) !== null) {
    const abbrCheck = text.slice(Math.max(0, aem.index - 6), aem.index + 1).toLowerCase();
    if (/(?:\b(?:a\.m|p\.m|e\.g|i\.e|etc|vs|mr|ms|mrs|dr|prof|st|approx)\.)\s*$/i.test(abbrCheck)) {
      continue;
    }
    const word = aem[2];
    const offset = aem.index + aem[1].length;
    pushTip({
      original: word,
      suggestion: word[0].toUpperCase() + word.slice(1),
      reason: 'Capitalize the first word after a sentence ends.',
      category: 'Capitalization',
      offset,
      length: word.length,
    });
  }

  // 5. Spacing & repeated punctuation
  const missingSpaceRe = /([,;:])([A-Za-z])/g;
  let msm: RegExpExecArray | null;
  while ((msm = missingSpaceRe.exec(text)) !== null) {
    pushTip({
      original: msm[0],
      suggestion: `${msm[1]} ${msm[2]}`,
      reason: `Add a space after "${msm[1]}".`,
      category: 'Punctuation',
      offset: msm.index,
      length: msm[0].length,
    });
  }

  const spaceBeforePunctRe = /\s+([,.?!;:])/g;
  let sbpm: RegExpExecArray | null;
  while ((sbpm = spaceBeforePunctRe.exec(text)) !== null) {
    pushTip({
      original: sbpm[0],
      suggestion: sbpm[1],
      reason: `Remove the extra space before "${sbpm[1]}".`,
      category: 'Punctuation',
      offset: sbpm.index,
      length: sbpm[0].length,
    });
  }

  const repeatPunctRe = /([!?]){2,}/g;
  let rpm: RegExpExecArray | null;
  while ((rpm = repeatPunctRe.exec(text)) !== null) {
    pushTip({
      original: rpm[0],
      suggestion: rpm[1],
      reason: `Use a single "${rpm[1]}" instead of repeating it.`,
      category: 'Punctuation',
      offset: rpm.index,
      length: rpm[0].length,
    });
  }

  // 6. Missing ending punctuation (. or ?) — zero-length insert fallback when the last word is inside a major fix!
  const trimmedEnd = text.trimEnd();
  if (countWords(trimmedEnd) >= 2 && !/[.!?]["'”’)]*$/.test(trimmedEnd)) {
    const isQ = looksLikeQuestion(trimmedEnd);
    const punct = isQ ? '?' : '.';
    const tailWordMatch = /([A-Za-z0-9'’]+)$/.exec(trimmedEnd);
    if (tailWordMatch) {
      const tail = tailWordMatch[1];
      const tailOffset = trimmedEnd.length - tail.length;
      const alreadyOnTail = out.find((m) => m.offset === tailOffset && m.length === tail.length);
      if (alreadyOnTail) {
        alreadyOnTail.suggestion = `${alreadyOnTail.suggestion}${punct}`;
        alreadyOnTail.reason = `${alreadyOnTail.reason} Also add "${punct}" at the end.`;
      } else if (overlapsAny(tailOffset, tail.length, majorCorrections)) {
        out.push({
          original: '(end)',
          suggestion: punct,
          reason: isQ
            ? 'End a question with a question mark ("?").'
            : 'End your sentence with a period (".").',
          category: 'Punctuation',
          offset: trimmedEnd.length,
          length: 0,
        });
      } else {
        pushTip({
          original: tail,
          suggestion: `${tail}${punct}`,
          reason: isQ
            ? 'End a question with a question mark ("?").'
            : 'End your sentence with a period (".").',
          category: 'Punctuation',
          offset: tailOffset,
          length: tail.length,
        });
      }
    }
  }

  // 7. Merge any extra minor Capitalization/Punctuation tips from LanguageTool / local analyzer
  for (const extra of extraMinorCandidates) {
    pushTip(extra);
    if (out.length >= 8) break;
  }

  out.sort((a, b) => (a.offset ?? 0) - (b.offset ?? 0));
  return out.slice(0, 8);
}

function buildCoachingNote(params: {
  corrections: readonly WritingAiCorrection[];
  minorTips: readonly WritingAiCorrection[];
  fillers: readonly string[];
  paceLabel: ChatPronunciationTip['paceLabel'];
  wordCount: number;
  level: ChatProficiencyLevel;
}): string | null {
  if (params.corrections.length > 0) {
    const primary = [...params.corrections].sort(
      (a, b) => severityRank(a.category) - severityRank(b.category),
    )[0].category ?? 'Grammar';
    const fillerSuffix =
      params.fillers.length >= 2 ? ` Also caught ${params.fillers.length} filler words.` : '';
    if (primary === 'Tense') {
      return `Focus on verb tense consistency above, then tap "Say Corrected" once aloud.${fillerSuffix}`;
    }
    if (primary === 'Spelling') {
      return `Quick spelling note above. Double-check the word when typing fast.${fillerSuffix}`;
    }
    if (primary === 'Grammar') {
      return `Key agreement/article/preposition fix above. Try speaking the clean version once.${fillerSuffix}`;
    }
    return `Phrasing polish above to sound more natural across global English.${fillerSuffix}`;
  }
  const deliveryNote =
    params.fillers.length >= 2
      ? `Caught ${params.fillers.length} filler words. Try pausing silently for one breath instead.`
      : params.paceLabel === 'Slightly Fast'
        ? 'Delivery ran fast. Slow down slightly at commas and key ideas.'
        : params.paceLabel === 'Slightly Slow' && params.wordCount >= 6
          ? 'Clear wording. Try linking phrases smoothly without stopping mid-idea.'
          : params.level !== 'Foundational' && params.wordCount > 0 && params.wordCount < 6
            ? 'Brief turn. Next reply, stretch it with a reason ("because...") or one example.'
            : null;
  if (deliveryNote) return deliveryNote;
  if (params.minorTips.length > 0) {
    return 'Counted as Clean. Review the small capitalization or punctuation tips above when you want extra polish.';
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
    scenarioId?: ChatScenarioId;
    lastPartnerText?: string;
    activeTopicId?: string | null;
    turnCount?: number;
  },
): Promise<ChatTurnFeedback> {
  const trimmed = userText.trim();
  const cfg = CHAT_LEVEL_CONFIG[level];
  const isVoice = Boolean(options?.viaVoice);

  const textSpeakIssues = detectTextSpeakIssues(trimmed, options?.scenarioId);
  const spokenIssues = extractSpokenGrammarIssues(trimmed);
  const localIssues = detectDetailedWritingIssues(trimmed, undefined, { mode: 'chat' });
  const contextCheck = evaluateContextRelevance({
    text: trimmed,
    scenarioId: options?.scenarioId,
    lastPartnerText: options?.lastPartnerText,
    activeTopicId: options?.activeTopicId,
    turnCount: options?.turnCount,
  });
  const spokenPunctuation = isVoice ? autoPunctuateSpokenText(trimmed) : null;

  // Best-effort live LanguageTool enrichment with picky mode OFF for natural spoken chat
  let liveIssues: WritingAiCorrection[] = [];
  let usedLiveGrammarApi = false;
  if (trimmed.length >= 12 && (!IS_TEST_ENV || Boolean(options?.fetchImpl))) {
    try {
      const variant = detectPreferredEnglishVariant(trimmed);
      const lt = await checkWithLanguageTool(trimmed, variant, {
        fetchImpl: options?.fetchImpl,
        timeoutMs: 6500,
        picky: false,
      });
      liveIssues = lt.corrections;
      usedLiveGrammarApi = true;
    } catch {
      // Offline / rate limited: rely cleanly on local CLSL spoken + chat analyzers.
    }
  }

  // Split candidates into major language edits vs minor polish (capitalization/punctuation).
  // Minor polish NEVER penalizes score or removes Clean status!
  const allCandidates = [...textSpeakIssues, ...spokenIssues, ...liveIssues, ...localIssues];
  // Demote natural voice ASR reductions ("gonna", "wanna", "kinda") to optional polish instead of -11 Spelling penalties
  const minorCandidates = allCandidates.filter(
    (item) =>
      item.category === 'Capitalization' ||
      item.category === 'Punctuation' ||
      (isVoice && SPOKEN_REDUCTIONS.has(item.original.toLowerCase())),
  ).map((item) =>
    isVoice && SPOKEN_REDUCTIONS.has(item.original.toLowerCase())
      ? { ...item, category: 'Style' as const, reason: `Spoken reduction noted: "${item.suggestion}" is clearer in formal English.` }
      : item,
  );
  const candidates = allCandidates.filter((item) => {
    if (item.category === 'Punctuation' || item.category === 'Capitalization') return false;
    if (item.original.toLowerCase() in CONTRACTION_APOSTROPHES) return false;
    if (isVoice && SPOKEN_REDUCTIONS.has(item.original.toLowerCase())) return false;
    // Skip minor distance-1 spelling guesses on voice ASR transcripts (except explicit text-speak shorthand!)
    if (isVoice && item.category === 'Spelling' && !textSpeakIssues.includes(item)) return false;
    return true;
  });

  candidates.sort((a, b) => severityRank(a.category) - severityRank(b.category));

  const merged: WritingAiCorrection[] = [];
  const seenSpan = new Set<string>();
  const overlaps = (item: WritingAiCorrection) => {
    if (item.offset === undefined || item.length === undefined) return false;
    const end = item.offset + item.length;
    return merged.some(
      (m) => m.offset !== undefined && m.length !== undefined && item.offset! < m.offset + m.length && end > m.offset,
    );
  };

  for (const item of candidates) {
    const spanKey = `${item.offset ?? -1}:${item.length ?? -1}:${item.original.toLowerCase()}`;
    if (seenSpan.has(spanKey) || overlaps(item)) continue;
    seenSpan.add(spanKey);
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

  // Normalize grammar penalty by word count so longer rich answers are rewarded, not punished
  const wordCount = Math.max(1, countWords(trimmed));
  const rawPenalty = merged.reduce((sum, c) => {
    if (c.category === 'Spelling' || c.category === 'Tense' || c.category === 'Grammar' || c.category === 'Word Form') {
      return sum + 11;
    }
    return sum + 5;
  }, 0);
  const lengthFactor = Math.min(1, 10 / Math.max(10, wordCount));
  const rawGrammarScore = clamp(100 - rawPenalty * lengthFactor);
  // Context penalties ensure random, rude, or gibberish messages never score 100% / Clean!
  const grammarScore =
    contextCheck.status === 'inappropriate' || contextCheck.status === 'gibberish'
      ? Math.min(rawGrammarScore, 20)
      : contextCheck.status === 'off-topic'
        ? Math.min(rawGrammarScore, 45)
        : rawGrammarScore;

  // Pronunciation & Fluency analysis (honest null score on typed turns!)
  const fillers = detectFillerWords(trimmed);
  const wpm =
    isVoice && options?.durationMs && options.durationMs > 900 && countWords(trimmed) > 0
      ? Math.round((countWords(trimmed) / options.durationMs) * 60000)
      : null;

  const minWpm = level === 'Foundational' ? 75 : cfg.targetWpm[0];
  let paceLabel: ChatPronunciationTip['paceLabel'] = 'Text Turn';
  if (wpm !== null) {
    if (wpm < minWpm) paceLabel = 'Slightly Slow';
    else if (wpm > cfg.targetWpm[1]) paceLabel = 'Slightly Fast';
    else paceLabel = 'Ideal Pace';
  }

  let pronScore: number | null = null;
  let confidenceLabel: ChatPronunciationTip['confidenceLabel'] = 'Typed';
  if (isVoice) {
    // Clamp ASR confidence softly (70-100) so accented English recognition noise never destroys scores
    const baseConf =
      typeof options?.recognitionConfidence === 'number' && options.recognitionConfidence > 0
        ? Math.max(70, Math.min(100, Math.round(options.recognitionConfidence * 100)))
        : 90;
    pronScore = clamp(
      baseConf -
        fillers.length * 6 -
        (paceLabel === 'Slightly Fast' || paceLabel === 'Slightly Slow' ? 5 : 0),
    );
    confidenceLabel = pronScore >= 82 ? 'Clear' : pronScore >= 64 ? 'Moderate' : 'Needs Repetition';
  }

  const vocabUpgrade =
    contextCheck.status === 'on-topic' ? findContextVocabUpgrade(trimmed) : null;
  const minorTips =
    contextCheck.status === 'gibberish' || contextCheck.status === 'inappropriate'
      ? []
      : extractMinorPolishTips(trimmed, minorCandidates, merged);
  const correctedText = applyCorrectionsToText(trimmed, merged);
  // On voice turns, base polishedText on our auto-punctuated spoken text when no conflicting edits exist
  const polishedText =
    isVoice && spokenPunctuation && merged.length === 0
      ? spokenPunctuation.autoPunctuated
      : applyCorrectionsToText(trimmed, [...merged, ...minorTips]);
  const hasRealLanguageFix = merged.some(
    (c) => c.category === 'Tense' || c.category === 'Grammar' || c.category === 'Word Form' || c.category === 'Style',
  );
  const recastHint =
    merged.length > 0 && correctedText !== trimmed
      ? `${hasRealLanguageFix ? 'Natural recast' : 'Quick edit'}: "${correctedText}"`
      : null;
  const coachingNote =
    contextCheck.status !== 'on-topic'
      ? contextCheck.tip
      : buildCoachingNote({
          corrections: merged,
          minorTips,
          fillers: isVoice ? fillers : [],
          paceLabel,
          wordCount: countWords(trimmed),
          level,
        });

  return {
    grammarScore,
    correctedText,
    corrections: merged,
    minorTips,
    polishedText,
    contextCheck,
    spokenPunctuation,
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
    coachingNote,
    usedLiveGrammarApi,
  };
}

export function generatePartnerReply(params: {
  scenarioId: ChatScenarioId;
  level: ChatProficiencyLevel;
  userText: string;
  feedback: ChatTurnFeedback;
  turnIndex: number;
  usedFollowUpIndices: readonly number[];
  memory?: ConversationMemory;
}): { text: string; followUpIndex: number } {
  const memory =
    params.memory ??
    {
      ...createInitialConversationMemory('', params.level, params.scenarioId),
      turnCount: params.turnIndex,
      usedReplyKeys: params.usedFollowUpIndices.map((idx) => `scenario:${params.scenarioId}:${params.level}:${idx}`),
    };
  const turn = buildPartnerTurn({
    scenarioId: params.scenarioId,
    level: params.level,
    userText: params.userText,
    memory,
  });
  return {
    text: turn.text,
    followUpIndex: params.turnIndex + 1,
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
    recent.reduce((sum, m) => {
      const g = m.feedback!.grammarScore;
      const p = m.feedback!.pronunciation.score;
      return sum + (p !== null ? g * 0.6 + p * 0.4 : g);
    }, 0) / recent.length;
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
      reason: `Switching down to ${prev} gives slower pacing and simpler prompts while you build accuracy.`,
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
  const voicedTurnsPrev = profile.voicedTurns ?? (profile.avgClarityScore !== null ? 1 : 0);
  const nextVoicedTurns =
    params.feedback.pronunciation.score !== null ? voicedTurnsPrev + 1 : voicedTurnsPrev;
  const avgClarityScore =
    params.feedback.pronunciation.score !== null
      ? Math.round((((profile.avgClarityScore ?? 0) * voicedTurnsPrev) + params.feedback.pronunciation.score) / nextVoicedTurns)
      : profile.avgClarityScore;
  const isClean =
    params.feedback.corrections.length === 0 && params.feedback.contextCheck.status === 'on-topic';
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
    const entry = `${params.feedback.vocabUpgrade.basic} → ${params.feedback.vocabUpgrade.stronger}`;
    if (!learnedUpgrades.includes(entry)) learnedUpgrades.unshift(entry);
  }

  const next: ChatPartnerProfile = {
    ...profile,
    totalTurns,
    voicedTurns: nextVoicedTurns,
    totalWords: profile.totalWords + wc,
    totalFillers:
      profile.totalFillers +
      (params.feedback.pronunciation.score !== null ? params.feedback.pronunciation.fillerCount : 0),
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
      headline: 'Personal Focus: Build Your Baseline',
      detail: 'Speak or type 3 turns so Chat Partner can spot your recurring grammar habits, pace, and next practice goal.',
    };
  }
  const topCat = Object.entries(profile.errorCountsByCategory).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0];
  if (topCat && (topCat[1] ?? 0) >= 2) {
    const cat = topCat[0] as WritingErrorCategory;
    const count = topCat[1] ?? 0;
    const tipMap: Record<WritingErrorCategory, string> = {
      Tense: 'Keep past and present verb tenses steady inside each answer.',
      Spelling: 'Slow down slightly when typing tricky words and review highlighted edits.',
      Grammar: 'Double-check subject-verb agreement, prepositions, and articles (a / an) before answering.',
      'Word Form': 'Choose adverbs (-ly) when describing how an action is performed.',
      Punctuation: 'Use crisp pauses and clean sentence breaks between ideas.',
      Capitalization: 'Keep proper nouns and "I" capitalized.',
      Style: 'Replace repeated wordy habits with sharper collocations.',
    };
    return {
      headline: `Personal Focus: ${cat} (${count} past slip${count === 1 ? '' : 's'})`,
      detail: tipMap[cat],
    };
  }
  if (profile.totalFillers >= 3) {
    return {
      headline: `Personal Focus: Cut Filler Words (${profile.totalFillers} logged)`,
      detail: 'Pause quietly for one breath instead of saying "um", "uh", or filler "like".',
    };
  }
  return {
    headline: 'Personal Focus: Depth & Natural Flow',
    detail: `Solid run (${profile.bestCleanStreak} clean turn${profile.bestCleanStreak === 1 ? '' : 's'}). Try answering with one concrete example and a linking phrase.`,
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
      clarityAvg: null,
      avgWpm: null,
      totalFillers: 0,
      topErrors: [],
      keyCorrections: [],
      vocabUpgrades: [],
      beforeAfterPairs: [],
      nextDrill: {
        title: 'Quick 60-Second Warm-Up',
        instruction: 'Speak 3 sentences about what you did today, why it mattered, and what comes next.',
      },
      recommendedStudyTopic: {
        label: 'Speaking Practice',
        reason: 'Complete at least one turn to unlock a tailored recommendation.',
      },
    };
  }

  const totalWords = userMsgs.reduce((s, m) => s + countWords(m.text), 0);
  const grammarAvg = Math.round(userMsgs.reduce((s, m) => s + m.feedback!.grammarScore, 0) / userMsgs.length);
  const voicedScores = userMsgs
    .map((m) => m.feedback!.pronunciation.score)
    .filter((v): v is number => typeof v === 'number');
  const clarityAvg =
    voicedScores.length > 0
      ? Math.round(voicedScores.reduce((s, v) => s + v, 0) / voicedScores.length)
      : null;
  const wpmTurns = userMsgs
    .map((m) => m.feedback!.pronunciation.wpm)
    .filter((v): v is number => typeof v === 'number');
  const avgWpm =
    wpmTurns.length > 0 ? Math.round(wpmTurns.reduce((s, v) => s + v, 0) / wpmTurns.length) : null;
  const totalFillers = userMsgs.reduce(
    (s, m) => s + (m.feedback!.pronunciation.score !== null ? m.feedback!.pronunciation.fillerCount : 0),
    0,
  );

  const errorMap = new Map<WritingErrorCategory, number>();
  const correctionFreq = new Map<string, { item: WritingAiCorrection; count: number }>();
  const vocabUpgrades: ChatWordUpgradeTip[] = [];
  const beforeAfterPairs: Array<{ original: string; improved: string; focus: string }> = [];
  const seenUpgrade = new Set<string>();

  for (const m of userMsgs) {
    for (const c of m.feedback!.corrections) {
      const cat = c.category ?? 'Grammar';
      errorMap.set(cat, (errorMap.get(cat) ?? 0) + 1);
      const ck = `${c.original.toLowerCase()}->${c.suggestion.toLowerCase()}`;
      const existing = correctionFreq.get(ck);
      if (existing) existing.count += 1;
      else correctionFreq.set(ck, { item: c, count: 1 });
    }
    if (
      m.feedback!.contextCheck.status === 'on-topic' &&
      m.feedback!.corrections.length > 0 &&
      m.feedback!.correctedText !== m.text.trim() &&
      beforeAfterPairs.length < 5
    ) {
      beforeAfterPairs.push({
        original: m.text.trim(),
        improved: m.feedback!.correctedText,
        focus: m.feedback!.corrections[0].category ?? 'Grammar',
      });
    }
    const up = m.feedback!.vocabUpgrade;
    if (up && !seenUpgrade.has(up.basic.toLowerCase())) {
      seenUpgrade.add(up.basic.toLowerCase());
      vocabUpgrades.push(up);
    }
  }

  const keyCorrections = [...correctionFreq.values()]
    .sort((a, b) => b.count - a.count)
    .map((entry) => entry.item)
    .slice(0, 8);

  const topErrors = [...errorMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([category, count]) => ({ category, count }));

  const overallScore =
    clarityAvg !== null ? clamp(grammarAvg * 0.6 + clarityAvg * 0.4) : clamp(grammarAvg);
  const topCat = topErrors[0]?.category;
  const topCount = topErrors[0]?.count ?? 0;
  const fillerPriority = totalFillers >= 3 && totalFillers >= topCount;

  const recommendedStudyTopic = fillerPriority
    ? { label: 'Speaking → Learn Phonetics', reason: 'Build calm breath pauses to replace repeated filler words.' }
    : topCat === 'Tense'
      ? { label: 'Grammar → Tenses', reason: 'Targeted drills to lock in past and present verb consistency.' }
      : topCat === 'Word Form'
        ? { label: 'Grammar → Parts of Speech', reason: 'Practice distinguishing adjectives and adverbs cleanly.' }
        : topCat === 'Spelling'
          ? { label: 'Vocabulary → Spelling Practice', reason: 'Review commonly mistyped words highlighted in your turns.' }
          : topCat === 'Grammar'
            ? { label: 'Grammar → Core Rules & Prepositions', reason: 'Sharpen agreement, prepositions, and articles in live speech.' }
            : topCat === 'Style'
              ? { label: 'Vocabulary → Collocations & Idioms', reason: 'Replace wordy habits with natural international English phrasing.' }
              : { label: 'Speaking → Fluency Practice', reason: 'Keep stretching answers with concrete examples and linking words.' };

  const nextDrill = fillerPriority
    ? {
        title: 'Silent-Pause Drill',
        instruction: 'Answer any Free Talk question for 45 seconds using a silent breath instead of "um" or "uh".',
      }
    : topCat === 'Tense'
      ? {
          title: '60-Second Past-Tense Retell',
          instruction: 'Tell a short story about yesterday in 4 sentences without switching back to present verbs.',
        }
      : topCat === 'Spelling'
        ? {
            title: 'Tricky-Word Recall',
            instruction: 'Type your 3 corrected words from this session once each in fresh sentences.',
          }
        : topCat === 'Word Form'
          ? {
              title: 'Adjective vs Adverb Switch',
              instruction: 'Say 3 pairs describing an action and a quality ("quick runner" / "runs quickly").',
            }
          : topCat === 'Grammar'
            ? {
                title: '3-Line Agreement & Preposition Check',
                instruction: 'Say 3 sentences using "he/she", "for/since", and "a/an", then listen back to verify.',
              }
            : {
                title: 'Example-Expansion Drill',
                instruction: 'Pick one opinion and explain it with Claim + Real Example + Trade-Off in 3 clean sentences.',
              };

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
    beforeAfterPairs,
    nextDrill,
    recommendedStudyTopic,
  };
}
