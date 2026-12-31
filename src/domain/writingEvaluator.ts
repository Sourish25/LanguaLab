import { checkWritingWithAi } from '../lib/supabaseData';
import type {
  WritingAiCorrection,
  WritingAiFeedback,
  WritingAiReadability,
  WritingErrorCategory,
  WritingWordUpgrade,
} from '../types/domain';
import {
  areEnglishVariantsEquivalent,
  toCanonicalEnglishToken,
  UK_TO_US_SPELLING,
} from './ukUsVariants';
import {
  detectDetailedWritingIssues,
  extractContainingSentence,
} from './writingSpellAndGrammar';
import { countWords } from './writingSpeaking';

export type WritingEvalEngineMode = 'auto' | 'languagetool' | 'offline';

export interface WritingEvalInput {
  topic: string;
  instructions: string;
  responseText: string;
  minWords: number;
  maxWords: number;
  section?: string;
  submissionId?: string;
}

export interface WritingEvalOptions {
  engineMode?: WritingEvalEngineMode;
  timeoutMs?: number;
  /** Optional custom fetch implementation for testing without live network calls. */
  fetchImpl?: typeof fetch;
  /** Optional override for the existing CLSL Gemini server call. */
  serverAiFn?: typeof checkWritingWithAi;
}

export interface WritingEvalResult {
  feedback: WritingAiFeedback;
  fallbackNote?: string;
}

const LANGUAGETOOL_URL = 'https://api.languagetool.org/v2/check';
const DICTIONARY_API_BASE = 'https://api.dictionaryapi.dev/api/v2/entries/en';
const DEFAULT_TIMEOUT_MS = 9000;
const DICT_TIMEOUT_MS = 4000;
const MAX_LT_CHARS = 18000;

const IS_TEST_ENV =
  typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test';

const US_SPELLINGS = new Set(Object.values(UK_TO_US_SPELLING));
const UK_SPELLINGS = new Set(Object.keys(UK_TO_US_SPELLING));

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'else', 'when', 'at', 'by', 'for', 'with',
  'about', 'against', 'between', 'into', 'through', 'during', 'before', 'after', 'above', 'below',
  'to', 'from', 'up', 'down', 'in', 'out', 'on', 'off', 'over', 'under', 'again', 'further',
  'once', 'here', 'there', 'where', 'why', 'how', 'all', 'any', 'both', 'each', 'few', 'more',
  'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own', 'same', 'so', 'than',
  'too', 'very', 'can', 'will', 'just', 'should', 'now', 'is', 'am', 'are', 'was', 'were', 'be',
  'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'this', 'that', 'these', 'those',
  'it', 'its', 'they', 'them', 'their', 'we', 'us', 'our', 'you', 'your', 'he', 'him', 'his',
  'she', 'her', 'i', 'me', 'my', 'who', 'which', 'what', 'as', 'of', 'would', 'could', 'also',
  'write', 'essay', 'paragraph', 'email', 'report', 'article', 'application', 'describe', 'explain',
  'discuss', 'words', 'minimum', 'maximum', 'include', 'using', 'response', 'topic', 'prompt',
]);

const TRANSITION_MARKERS = [
  'however', 'therefore', 'moreover', 'furthermore', 'consequently', 'nevertheless',
  'nonetheless', 'additionally', 'meanwhile', 'otherwise', 'specifically', 'similarly',
  'likewise', 'finally', 'firstly', 'secondly', 'thirdly', 'overall', 'although', 'though',
  'because', 'since', 'whereas', 'unless', 'instead', 'in addition', 'for example',
  'for instance', 'in conclusion', 'as a result', 'on the other hand', 'in contrast',
  'in particular', 'to summarize', 'to summarise', 'for this reason', 'in fact', 'at first',
];

const FORMAL_SECTIONS = new Set(['Essay Writing', 'Report Writing', 'Application Writing']);
void FORMAL_SECTIONS;

const CURATED_WORD_UPGRADES: Record<string, readonly string[]> = {
  good: ['effective', 'valuable', 'beneficial', 'constructive'],
  bad: ['harmful', 'ineffective', 'adverse', 'negative'],
  very: ['significantly', 'remarkably', 'especially', 'notably'],
  really: ['strongly', 'genuinely', 'particularly', 'considerably'],
  big: ['significant', 'substantial', 'major', 'considerable'],
  small: ['modest', 'limited', 'minor', 'concise'],
  nice: ['pleasant', 'thoughtful', 'positive', 'welcoming'],
  thing: ['factor', 'aspect', 'element', 'issue'],
  things: ['factors', 'aspects', 'elements', 'details'],
  stuff: ['material', 'details', 'items', 'resources'],
  get: ['obtain', 'gain', 'achieve', 'receive'],
  got: ['obtained', 'gained', 'received', 'achieved'],
  make: ['create', 'build', 'develop', 'produce'],
  help: ['support', 'assist', 'enable', 'strengthen'],
  helps: ['supports', 'assists', 'enables', 'strengthens'],
  important: ['essential', 'crucial', 'vital', 'significant'],
  lot: ['considerable amount', 'wide range', 'substantial number'],
  lots: ['numerous', 'several', 'a wide range of'],
  hard: ['challenging', 'demanding', 'complex'],
  easy: ['accessible', 'straightforward', 'manageable'],
  show: ['demonstrate', 'illustrate', 'highlight', 'indicate'],
  shows: ['demonstrates', 'illustrates', 'highlights', 'indicates'],
  use: ['apply', 'utilize', 'adopt', 'employ'],
  better: ['stronger', 'improved', 'more effective'],
  problem: ['challenge', 'issue', 'concern', 'obstacle'],
};

export function extractGrammarIssuesFromText(
  text: string,
  section?: string,
): WritingAiCorrection[] {
  return detectDetailedWritingIssues(text, section);
}

function classifyErrorCategory(
  issueType: string,
  catId: string,
  message: string,
): WritingErrorCategory {
  const lowerMsg = message.toLowerCase();
  if (issueType === 'misspelling' || catId.includes('TYPOS') || /spell|misspell/.test(lowerMsg)) {
    return 'Spelling';
  }
  if (issueType === 'uppercase' || catId.includes('CASING') || /capital/.test(lowerMsg)) {
    return 'Capitalization';
  }
  if (catId.includes('PUNCTUATION') || catId.includes('TYPOGRAPHY') || /punctuat|comma|period/.test(lowerMsg)) {
    return 'Punctuation';
  }
  if (/tense/.test(lowerMsg)) return 'Tense';
  if (/adverb|adjective|word form|part of speech/.test(lowerMsg)) return 'Word Form';
  if (issueType === 'style' || catId.includes('STYLE') || catId.includes('REDUNDANCY')) {
    return 'Style';
  }
  return 'Grammar';
}

function enrichCorrectionLocation(
  text: string,
  c: WritingAiCorrection,
): WritingAiCorrection {
  const category =
    c.category ?? classifyErrorCategory('', '', `${c.reason} ${c.original}`);
  if (typeof c.offset === 'number' && typeof c.length === 'number' && c.sentence) {
    return {
      ...c,
      category,
      original: sanitizeText(c.original),
      suggestion: sanitizeText(c.suggestion),
      reason: sanitizeText(c.reason),
      sentence: sanitizeText(c.sentence),
    };
  }
  const idx = text.toLowerCase().indexOf(c.original.trim().toLowerCase());
  const offset = idx >= 0 ? idx : undefined;
  const length = idx >= 0 ? c.original.trim().length : undefined;
  return {
    ...c,
    category,
    original: sanitizeText(c.original),
    suggestion: sanitizeText(c.suggestion),
    reason: sanitizeText(c.reason),
    ...(offset !== undefined && length !== undefined
      ? {
          offset,
          length,
          sentence: extractContainingSentence(text, offset, length),
        }
      : {}),
  };
}

function errorPenalty(category: WritingErrorCategory | undefined): number {
  switch (category) {
    case 'Spelling':
      return 7;
    case 'Grammar':
    case 'Tense':
    case 'Word Form':
      return 8;
    case 'Punctuation':
    case 'Capitalization':
      return 4;
    case 'Style':
      return 3;
    default:
      return 6;
  }
}

function buildCategoryBreakdownText(corrections: readonly WritingAiCorrection[]): string {
  const order: readonly WritingErrorCategory[] = [
    'Spelling',
    'Grammar',
    'Tense',
    'Word Form',
    'Punctuation',
    'Capitalization',
    'Style',
  ];
  const counts = new Map<WritingErrorCategory, number>();
  for (const c of corrections) {
    const cat = c.category ?? 'Grammar';
    counts.set(cat, (counts.get(cat) ?? 0) + 1);
  }
  return order
    .filter((cat) => (counts.get(cat) ?? 0) > 0)
    .map((cat) => `${counts.get(cat)} ${cat}`)
    .join(', ');
}

const DICT_SYNONYM_CACHE = new Map<string, string[]>();

const IGNORED_LT_RULES = new Set([
  'EN_QUOTES',
  'SMART_QUOTES',
  'DASH_RULE',
  'UPPERCASE_SENTENCE_START',
  'UPPERCASE_SENTENCE_START_IGNORE',
  'WHITESPACE_RULE',
]);

function sanitizeText(raw: string): string {
  return raw.replace(/\u2014/g, '-').replace(/\s+/g, ' ').trim();
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function computeReadinessBand(score: number): 'Foundational' | 'Independent' | 'Proficient' {
  if (score >= 82) return 'Proficient';
  if (score >= 62) return 'Independent';
  return 'Foundational';
}

export function detectPreferredEnglishVariant(text: string): 'en-GB' | 'en-US' {
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  let ukHits = 0;
  let usHits = 0;
  for (const w of words) {
    if (UK_SPELLINGS.has(w) && UK_TO_US_SPELLING[w] !== w) ukHits += 1;
    else if (US_SPELLINGS.has(w) && !UK_SPELLINGS.has(w)) usHits += 1;
  }
  return ukHits > usHits ? 'en-GB' : 'en-US';
}

function splitSentences(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const protectedText = trimmed.replace(/\b(Mr|Ms|Mrs|Dr|Prof|vs|etc|e\.g|i\.e)\./gi, '$1<DOT>');
  return protectedText
    .split(/(?<=[.!?])\s+|\n{2,}/)
    .map((s) => s.replace(/<DOT>/g, '.').trim())
    .filter((s) => /[a-zA-Z0-9]/.test(s));
}

function computeReadability(text: string): WritingAiReadability {
  const words = text.match(/[A-Za-z0-9'’-]+/g) ?? [];
  const wordCount = countWords(text);
  const sentences = splitSentences(text);
  const sentenceCount = Math.max(1, sentences.length);
  const avgWordsPerSentence = Number((wordCount / sentenceCount).toFixed(1));
  const canonical = words
    .map((w) => toCanonicalEnglishToken(w.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '')))
    .filter((w) => w.length > 0);
  const uniqueCount = new Set(canonical).size;
  const uniqueWordPercent = canonical.length > 0 ? Math.round((uniqueCount / canonical.length) * 100) : 0;
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const lower = text.toLowerCase();
  let transitionCount = 0;
  for (const marker of TRANSITION_MARKERS) {
    const escaped = marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matches = lower.match(new RegExp(`\\b${escaped}\\b`, 'g'));
    if (matches) transitionCount += matches.length;
  }

  return {
    wordCount,
    sentenceCount: sentences.length,
    avgWordsPerSentence,
    uniqueWordPercent,
    paragraphCount: Math.max(1, paragraphs.length),
    transitionCount,
  };
}

function findOverusedBasicWords(text: string): Array<{ word: string; count: number }> {
  const tokens = text.toLowerCase().match(/\b[a-z]+\b/g) ?? [];
  const counts = new Map<string, number>();
  for (const tok of tokens) {
    if (tok in CURATED_WORD_UPGRADES) {
      counts.set(tok, (counts.get(tok) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .filter(([word, count]) => count >= 2 || (word === 'stuff' || word === 'alot' || word === 'very'))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([word, count]) => ({ word, count }));
}

function extractPromptKeywords(topic: string, instructions: string): string[] {
  const combined = `${topic} ${instructions}`.toLowerCase();
  const tokens = combined.match(/[a-z]{4,}/g) ?? [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tok of tokens) {
    if (STOP_WORDS.has(tok)) continue;
    const stem = toCanonicalEnglishToken(tok).slice(0, 6);
    if (!seen.has(stem)) {
      seen.add(stem);
      out.push(tok);
    }
  }
  return out.slice(0, 12);
}

function evaluateSectionStructure(
  text: string,
  section: string | undefined,
  readability: WritingAiReadability,
): { tips: string[]; strengths: string[]; bonus: number } {
  const lower = text.toLowerCase();
  const tips: string[] = [];
  const strengths: string[] = [];
  let bonus = 0;

  switch (section) {
    case 'Email Writing': {
      const hasGreeting = /\b(dear|hello|hi|greetings)\b/i.test(lower);
      const hasClosing = /\b(regards|sincerely|best|thank you|thanks|kind regards|warm regards)\b/i.test(lower);
      const hasSubject = /\bsubject:/i.test(lower);
      if (hasSubject) {
        strengths.push('Includes an explicit email Subject line.');
        bonus += 4;
      } else {
        tips.push('Consider opening with a concise "Subject:" line stating the email purpose.');
      }
      if (hasGreeting) bonus += 4;
      else tips.push('Add a polite greeting (for example, "Dear Sir/Madam," or "Hello Maya,").');
      if (hasClosing) {
        strengths.push('Uses a polite email sign-off.');
        bonus += 4;
      } else {
        tips.push('End with a clear sign-off such as "Best regards," or "Kind regards,".');
      }
      break;
    }
    case 'Application Writing': {
      const hasSalutation = /\b(dear|respected|to the)\b/i.test(lower);
      const hasPurpose = /\b(applying|application|request|requesting|position|leave|permission|scholarship|role)\b/i.test(
        lower,
      );
      const hasSignOff = /\b(yours sincerely|yours faithfully|respectfully|regards|thank you for considering)\b/i.test(
        lower,
      );
      if (hasSalutation) bonus += 4;
      else tips.push('Open with a formal salutation such as "Dear Hiring Manager," or "Respected Principal,".');
      if (hasPurpose) {
        strengths.push('States the purpose of the application clearly.');
        bonus += 4;
      } else {
        tips.push('State your exact request or role in the opening two sentences.');
      }
      if (hasSignOff) bonus += 4;
      else tips.push('Close formally with "Yours sincerely," or "Respectfully," followed by your name.');
      break;
    }
    case 'Report Writing': {
      const hasReportTerms = /\b(finding|findings|recommendation|recommendations|summary|observed|data|result|results|conclusion|overview|survey)\b/i.test(
        lower,
      );
      if (readability.paragraphCount >= 2) {
        strengths.push('Separates report ideas across multiple paragraphs.');
        bonus += 4;
      } else {
        tips.push('Divide the report into clear blocks: overview, key findings, and recommendations.');
      }
      if (hasReportTerms) bonus += 6;
      else tips.push('Include objective reporting terms such as "findings", "evidence", or "recommendations".');
      break;
    }
    case 'Article Writing': {
      const hasHook = /[?!]/.test(text.slice(0, 120)) || readability.avgWordsPerSentence >= 10;
      if (hasHook) bonus += 3;
      if (readability.paragraphCount >= 2) {
        strengths.push('Uses paragraph breaks for easy article readability.');
        bonus += 4;
      } else {
        tips.push('Break your article into short, engaging paragraphs to hold reader attention.');
      }
      if (!/\b(readers|you|we|our|today|community)\b/i.test(lower)) {
        tips.push('Connect directly to your audience with real-world examples or takeaway questions.');
      }
      break;
    }
    case 'Essay Writing': {
      if (readability.paragraphCount >= 3) {
        strengths.push('Follows a multi-paragraph essay layout (intro, body, conclusion).');
        bonus += 6;
      } else if (readability.wordCount >= 80) {
        tips.push('Split your essay into Introduction, Body, and Conclusion paragraphs.');
      }
      if (/\b(in conclusion|to conclude|overall|ultimately|therefore)\b/i.test(lower)) {
        strengths.push('Closes with a clear concluding signal.');
        bonus += 4;
      } else {
        tips.push('Add a concluding sentence introduced with "Overall," or "In conclusion,".');
      }
      break;
    }
    case 'Paragraph Writing': {
      if (readability.sentenceCount >= 3) {
        strengths.push('Develops the single paragraph with multiple supporting sentences.');
        bonus += 5;
      } else {
        tips.push('Expand your paragraph with a topic sentence, 2 to 3 supporting lines, and a wrap-up.');
      }
      break;
    }
    default: {
      if (readability.paragraphCount >= 2) bonus += 4;
      break;
    }
  }

  return { tips, strengths, bonus };
}

function buildCoreRubric(
  input: WritingEvalInput,
  externalCorrections: WritingAiCorrection[],
  wordUpgrades: WritingWordUpgrade[],
  meta: { model: string; providerLabel: string; ltPenalty?: number },
): WritingAiFeedback {
  const text = input.responseText.trim();
  const readability = computeReadability(text);
  const localCorrections = detectDetailedWritingIssues(text, input.section);

  const mergedCorrections: WritingAiCorrection[] = [];
  const overlapsMerged = (candidate: WritingAiCorrection) => {
    if (candidate.offset === undefined || candidate.length === undefined) return false;
    const cEnd = candidate.offset + candidate.length;
    return mergedCorrections.some((m) => {
      if (m.offset === undefined || m.length === undefined) return false;
      return candidate.offset! < m.offset + m.length && cEnd > m.offset;
    });
  };
  const seenKey = new Set<string>();
  for (const rawItem of [...externalCorrections, ...localCorrections]) {
    const c = enrichCorrectionLocation(text, rawItem);
    const key = `${c.original.toLowerCase()}->${c.suggestion.toLowerCase()}`;
    if (seenKey.has(key) || overlapsMerged(c)) continue;
    seenKey.add(key);
    mergedCorrections.push(c);
    if (mergedCorrections.length >= 12) break;
  }
  mergedCorrections.sort((a, b) => (a.offset ?? 999999) - (b.offset ?? 999999));

  // Grammar & mechanics score reflecting exact detected error categories
  const computedPenalty = mergedCorrections.reduce((sum, c) => sum + errorPenalty(c.category), 0);
  const penalty = Math.max(computedPenalty, meta.ltPenalty ?? 0);
  const runOnCount = splitSentences(text).filter((s) => countWords(s) > 36).length;
  const grammarScore = clampScore(96 - penalty - runOnCount * 6);

  // Vocabulary score
  const tokens = text.toLowerCase().match(/[a-z]+/g) ?? [];
  const avgLen =
    tokens.length > 0 ? tokens.reduce((sum, w) => sum + w.length, 0) / tokens.length : 0;
  const rootTtr =
    tokens.length > 0 ? new Set(tokens.map(toCanonicalEnglishToken)).size / Math.sqrt(tokens.length) : 0;
  const lengthBonus = avgLen >= 5.1 ? 18 : avgLen >= 4.5 ? 12 : avgLen >= 4.0 ? 6 : 0;
  const repetitionPenalty = wordUpgrades.reduce((sum, u) => sum + Math.min(8, u.count * 2), 0);
  const vocabularyScore = clampScore(52 + rootTtr * 8 + lengthBonus - repetitionPenalty);

  // Coherence score
  const sectionCheck = evaluateSectionStructure(text, input.section, readability);
  const transitionScore = Math.min(20, readability.transitionCount * 5);
  const sentenceCountBonus = readability.sentenceCount >= 4 ? 14 : readability.sentenceCount >= 2 ? 8 : 0;
  const pacePenalty =
    readability.avgWordsPerSentence > 30
      ? 10
      : readability.avgWordsPerSentence > 0 && readability.avgWordsPerSentence < 6
        ? 8
        : 0;
  const coherenceScore = clampScore(
    56 + transitionScore + sentenceCountBonus + sectionCheck.bonus - pacePenalty,
  );

  // Relevance score (prompt keyword coverage + word target)
  const keywords = extractPromptKeywords(input.topic, input.instructions);
  const essayStems = new Set(
    (text.toLowerCase().match(/[a-z]{4,}/g) ?? []).map((w) => toCanonicalEnglishToken(w).slice(0, 6)),
  );
  const matchedKeywords = keywords.filter((kw) =>
    essayStems.has(toCanonicalEnglishToken(kw).slice(0, 6)),
  ).length;
  const kwRatio = keywords.length > 0 ? matchedKeywords / Math.min(5, keywords.length) : 0.75;
  let targetScore = 25;
  if (input.minWords > 0 && readability.wordCount < input.minWords) {
    targetScore = Math.round((readability.wordCount / input.minWords) * 25);
  } else if (input.maxWords > 0 && readability.wordCount > input.maxWords) {
    const overRatio = (readability.wordCount - input.maxWords) / Math.max(10, input.maxWords);
    targetScore = Math.max(8, Math.round(25 - overRatio * 20));
  }
  const relevanceScore = clampScore(35 + Math.min(1, kwRatio) * 40 + targetScore);

  const overallScore = clampScore(
    grammarScore * 0.3 + vocabularyScore * 0.25 + coherenceScore * 0.25 + relevanceScore * 0.2,
  );

  // Strengths
  const strengths: string[] = [];
  if (mergedCorrections.length === 0) {
    strengths.push('Clean grammar, spelling, and sentence mechanics with zero flagged errors.');
  } else if (grammarScore >= 82) {
    strengths.push('Strong overall sentence control with only minor mechanics edits.');
  }
  if (readability.uniqueWordPercent >= 68 && readability.wordCount >= 20) {
    strengths.push(`Good lexical variety (${readability.uniqueWordPercent}% unique words).`);
  }
  if (readability.transitionCount >= 2) {
    strengths.push(
      `Effective use of ${readability.transitionCount} linking phrases to guide the reader.`,
    );
  }
  if (input.minWords > 0 && readability.wordCount >= input.minWords && readability.wordCount <= input.maxWords) {
    strengths.push(`Hits the target word range (${readability.wordCount} of ${input.minWords}-${input.maxWords} words).`);
  }
  for (const s of sectionCheck.strengths) {
    if (strengths.length < 4) strengths.push(s);
  }
  if (strengths.length === 0) {
    strengths.push('Clear initial draft ready for revision and expansion.');
  }

  // Next Improvements
  const improvements: string[] = [];
  if (input.minWords > 0 && readability.wordCount < input.minWords) {
    const missing = input.minWords - readability.wordCount;
    improvements.push(`Add about ${missing} more word${missing === 1 ? '' : 's'} to develop your ideas and meet the minimum target.`);
  } else if (input.maxWords > 0 && readability.wordCount > input.maxWords) {
    const extra = readability.wordCount - input.maxWords;
    improvements.push(`Trim around ${extra} word${extra === 1 ? '' : 's'} by tightening repeated clauses.`);
  }
  if (mergedCorrections.length > 0) {
    improvements.push(
      `Fix the ${mergedCorrections.length} highlighted edit${mergedCorrections.length === 1 ? '' : 's'} below before submitting.`,
    );
  }
  if (wordUpgrades.length > 0) {
    const first = wordUpgrades[0];
    improvements.push(
      `Upgrade repeated "${first.word}" with stronger options such as ${first.alternatives.slice(0, 3).join(', ')}.`,
    );
  }
  if (readability.transitionCount < 2 && readability.sentenceCount >= 3) {
    improvements.push('Add linking words like "however", "for example", "therefore", or "in addition" to smooth flow.');
  }
  if (runOnCount > 0) {
    improvements.push('Split very long sentences (36+ words) into two crisp sentences for stronger clarity.');
  }
  if (keywords.length >= 2 && kwRatio < 0.4) {
    improvements.push(
      `Tie your draft more tightly to the prompt by referencing ideas like "${keywords.slice(0, 3).join('", "')}".`,
    );
  }
  for (const tip of sectionCheck.tips) {
    if (improvements.length < 5) improvements.push(tip);
  }

  const band = computeReadinessBand(overallScore);
  const breakdownText = buildCategoryBreakdownText(mergedCorrections);
  const summary =
    mergedCorrections.length === 0
      ? `${band} level draft (${overallScore}/100). Strong clarity and mechanics; focus on the refinement tips below.`
      : `${band} level draft (${overallScore}/100). Found ${breakdownText}. Review the highlighted locations and exact fixes below.`;

  return {
    overallScore,
    grammarScore,
    vocabularyScore,
    coherenceScore,
    relevanceScore,
    summary: sanitizeText(summary),
    strengths: strengths.slice(0, 4).map(sanitizeText),
    improvements: improvements.slice(0, 5).map(sanitizeText),
    corrections: mergedCorrections,
    model: meta.model,
    providerLabel: meta.providerLabel,
    readinessBand: band,
    readability,
    ...(wordUpgrades.length > 0 ? { wordUpgrades } : {}),
    ...(sectionCheck.tips.length > 0 ? { sectionTips: sectionCheck.tips.map(sanitizeText) } : {}),
    checkedAt: new Date().toISOString(),
  };
}

export function evaluateWritingLocally(input: WritingEvalInput): WritingAiFeedback {
  const overused = findOverusedBasicWords(input.responseText);
  const upgrades: WritingWordUpgrade[] = overused.map(({ word, count }) => ({
    word,
    count,
    alternatives: [...(CURATED_WORD_UPGRADES[word] ?? [])].slice(0, 4),
  }));
  return buildCoreRubric(input, [], upgrades, {
    model: 'clsl-offline-rubric-v2',
    providerLabel: 'CLSL Offline Rubric',
  });
}

interface LanguageToolMatch {
  message?: string;
  offset?: number;
  length?: number;
  replacements?: Array<{ value?: string }>;
  rule?: {
    id?: string;
    issueType?: string;
    category?: { id?: string; name?: string };
  };
}

interface LanguageToolResponse {
  matches?: LanguageToolMatch[];
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function checkWithLanguageTool(
  text: string,
  variant: 'en-GB' | 'en-US',
  options?: { fetchImpl?: typeof fetch; timeoutMs?: number; picky?: boolean },
): Promise<{ corrections: WritingAiCorrection[]; weightedPenalty: number; matchCount: number }> {
  const fetchFn = options?.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetchFn) {
    throw new Error('Fetch API is unavailable.');
  }

  const clipped = text.slice(0, MAX_LT_CHARS);
  const usePicky = options?.picky !== false;
  const makeBody = (includePicky: boolean) => {
    const params = new URLSearchParams();
    params.append('text', clipped);
    params.append('language', variant);
    if (includePicky) params.append('level', 'picky');
    return params;
  };

  let res = await fetchWithTimeout(
    fetchFn,
    LANGUAGETOOL_URL,
    {
      method: 'POST',
      body: makeBody(usePicky),
    },
    options?.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  );

  // Retry once without "picky" if public endpoint rejects the parameter.
  if (usePicky && res.status === 400) {
    res = await fetchWithTimeout(
      fetchFn,
      LANGUAGETOOL_URL,
      {
        method: 'POST',
        body: makeBody(false),
      },
      options?.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    );
  }

  if (!res.ok) {
    throw new Error(`LanguageTool HTTP ${res.status}`);
  }

  const data = (await res.json()) as LanguageToolResponse;
  const rawMatches = Array.isArray(data.matches) ? data.matches : [];
  const corrections: WritingAiCorrection[] = [];
  let weightedPenalty = 0;
  let matchCount = 0;

  for (const m of rawMatches) {
    const ruleId = m.rule?.id ?? '';
    if (IGNORED_LT_RULES.has(ruleId)) continue;
    const offset = Number(m.offset);
    const length = Number(m.length);
    if (!Number.isFinite(offset) || !Number.isFinite(length) || offset < 0 || length <= 0) {
      continue;
    }
    const original = clipped.slice(offset, offset + length);
    const replacement = m.replacements?.[0]?.value ?? '';
    if (!original.trim() || !replacement.trim()) continue;

    // Accept both British and American spellings seamlessly.
    if (areEnglishVariantsEquivalent(original.trim(), replacement.trim())) {
      continue;
    }

    matchCount += 1;
    const issueType = (m.rule?.issueType ?? '').toLowerCase();
    const catId = (m.rule?.category?.id ?? '').toUpperCase();
    const reasonText = sanitizeText(m.message ?? m.rule?.category?.name ?? 'Suggested improvement.');
    const category = classifyErrorCategory(issueType, catId, reasonText);
    weightedPenalty += errorPenalty(category);

    if (corrections.length < 12) {
      corrections.push({
        original: sanitizeText(original),
        suggestion: sanitizeText(replacement),
        reason: reasonText,
        category,
        offset,
        length,
        sentence: extractContainingSentence(clipped, offset, length),
      });
    }
  }

  return { corrections, weightedPenalty: Math.min(55, weightedPenalty), matchCount };
}

interface DictApiMeaning {
  synonyms?: string[];
  definitions?: Array<{ synonyms?: string[] }>;
}

interface DictApiEntry {
  meanings?: DictApiMeaning[];
}

export async function fetchVocabularyUpgrades(
  text: string,
  options?: { fetchImpl?: typeof fetch; timeoutMs?: number },
): Promise<{ upgrades: WritingWordUpgrade[]; usedDictionaryApi: boolean }> {
  const overused = findOverusedBasicWords(text);
  if (overused.length === 0) {
    return { upgrades: [], usedDictionaryApi: false };
  }

  const fetchFn = options?.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  let usedDictionaryApi = false;

  const upgrades = await Promise.all(
    overused.map(async ({ word, count }) => {
      const curated = [...(CURATED_WORD_UPGRADES[word] ?? [])];
      let liveSyns = DICT_SYNONYM_CACHE.get(word);

      if (!liveSyns && fetchFn && (!IS_TEST_ENV || options?.fetchImpl)) {
        try {
          const res = await fetchWithTimeout(
            fetchFn,
            `${DICTIONARY_API_BASE}/${encodeURIComponent(word)}`,
            { method: 'GET' },
            options?.timeoutMs ?? DICT_TIMEOUT_MS,
          );
          if (res.ok) {
            const payload = (await res.json()) as DictApiEntry[];
            const found = new Set<string>();
            if (Array.isArray(payload)) {
              for (const entry of payload) {
                for (const meaning of entry.meanings ?? []) {
                  for (const syn of meaning.synonyms ?? []) {
                    if (/^[a-z]{4,18}$/i.test(syn) && syn.toLowerCase() !== word) {
                      found.add(syn.toLowerCase());
                    }
                  }
                  for (const def of meaning.definitions ?? []) {
                    for (const syn of def.synonyms ?? []) {
                      if (/^[a-z]{4,18}$/i.test(syn) && syn.toLowerCase() !== word) {
                        found.add(syn.toLowerCase());
                      }
                    }
                  }
                }
              }
            }
            liveSyns = [...found].slice(0, 4);
            DICT_SYNONYM_CACHE.set(word, liveSyns);
            if (liveSyns.length > 0) usedDictionaryApi = true;
          }
        } catch {
          // Dictionary lookup is best-effort enrichment; keep curated alternatives.
        }
      } else if (liveSyns && liveSyns.length > 0) {
        usedDictionaryApi = true;
      }

      const merged: string[] = [];
      for (const alt of [...curated, ...(liveSyns ?? [])]) {
        if (!merged.includes(alt)) merged.push(alt);
        if (merged.length >= 4) break;
      }
      return { word, count, alternatives: merged };
    }),
  );

  return { upgrades, usedDictionaryApi };
}

export async function evaluateWritingWithFreeApis(
  input: WritingEvalInput,
  options: WritingEvalOptions = {},
): Promise<WritingEvalResult> {
  const mode: WritingEvalEngineMode = options.engineMode ?? 'auto';
  const allowExternalNetwork = !IS_TEST_ENV || Boolean(options.fetchImpl);

  // Explicit offline mode: 100% private in-browser evaluation.
  if (mode === 'offline') {
    return {
      feedback: evaluateWritingLocally(input),
    };
  }

  // Tier 1: Existing CLSL Gemini/Gemma endpoint when in Auto mode.
  let serverFallbackReason: string | null = null;
  if (mode === 'auto' && (!IS_TEST_ENV || Boolean(options.serverAiFn))) {
    const serverFn = options.serverAiFn ?? checkWritingWithAi;
    try {
      const { feedback, error } = await serverFn({
        topic: input.topic,
        instructions: input.instructions,
        responseText: input.responseText,
        minWords: input.minWords,
        maxWords: input.maxWords,
        ...(input.submissionId ? { submissionId: input.submissionId } : {}),
      });
      if (feedback) {
        const readability = computeReadability(input.responseText);
        return {
          feedback: {
            ...feedback,
            summary: sanitizeText(feedback.summary),
            strengths: feedback.strengths.map(sanitizeText),
            improvements: feedback.improvements.map(sanitizeText),
            corrections: feedback.corrections.map((c) =>
              enrichCorrectionLocation(input.responseText, c),
            ),
            providerLabel: feedback.providerLabel ?? 'CLSL Gemini AI',
            readinessBand: feedback.readinessBand ?? computeReadinessBand(feedback.overallScore),
            readability: feedback.readability ?? readability,
          },
        };
      }
      serverFallbackReason = error;
    } catch {
      serverFallbackReason = 'Server AI unavailable.';
    }
  }

  // Tier 2 + Tier 3: Free keyless LanguageTool Open API + Free Dictionary API synonyms.
  if (allowExternalNetwork) {
    const variant = detectPreferredEnglishVariant(input.responseText);
    const [ltSettled, dictSettled] = await Promise.allSettled([
      checkWithLanguageTool(input.responseText, variant, {
        fetchImpl: options.fetchImpl,
        timeoutMs: options.timeoutMs,
      }),
      fetchVocabularyUpgrades(input.responseText, {
        fetchImpl: options.fetchImpl,
      }),
    ]);

    const overusedFallback = findOverusedBasicWords(input.responseText).map(({ word, count }) => ({
      word,
      count,
      alternatives: [...(CURATED_WORD_UPGRADES[word] ?? [])].slice(0, 4),
    }));
    const dictResult =
      dictSettled.status === 'fulfilled'
        ? dictSettled.value
        : { upgrades: overusedFallback, usedDictionaryApi: false };

    if (ltSettled.status === 'fulfilled') {
      const lt = ltSettled.value;
      const providerLabel = dictResult.usedDictionaryApi
        ? 'LanguageTool + Dictionary API + CLSL Rubric'
        : 'LanguageTool Open API + CLSL Rubric';
      return {
        feedback: buildCoreRubric(input, lt.corrections, dictResult.upgrades, {
          model: `languagetool-v2-${variant}`,
          providerLabel,
          ltPenalty: lt.weightedPenalty,
        }),
        ...(serverFallbackReason && mode === 'auto'
          ? {
              fallbackNote:
                'Used free LanguageTool Open API + CLSL Rubric (no cloud API key required).',
            }
          : {}),
      };
    }

    // LanguageTool unreachable (rate-limited or offline): fall back gracefully to local rubric + any dictionary hits.
    return {
      feedback: buildCoreRubric(input, [], dictResult.upgrades, {
        model: 'clsl-offline-rubric-v2',
        providerLabel: dictResult.usedDictionaryApi
          ? 'CLSL Rubric + Dictionary API'
          : 'CLSL Offline Rubric',
      }),
      fallbackNote:
        'External grammar API could not be reached right now, so CLSL evaluated your draft using its built-in writing rubric.',
    };
  }

  // Deterministic offline fallback (used in Vitest without mocked fetchImpl).
  return {
    feedback: evaluateWritingLocally(input),
  };
}
