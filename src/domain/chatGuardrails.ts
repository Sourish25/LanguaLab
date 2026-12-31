import { SPOKEN_TOPIC_BANK } from '../data/chatPartnerKnowledge';
import type { ChatScenarioId } from '../data/chatPartnerScenarios';
import type { WritingAiCorrection } from '../types/domain';

export type ContextRelevanceStatus = 'on-topic' | 'off-topic' | 'inappropriate' | 'gibberish';

export interface ContextRelevanceResult {
  status: ContextRelevanceStatus;
  score: number;
  label: 'On-Topic' | 'Off-Topic' | 'Inappropriate' | 'Unclear';
  issue: string | null;
  tip: string | null;
}

export interface SpokenPunctuationJudgment {
  autoPunctuated: string;
  score: number;
  summary: string;
  notes: string[];
}

/**
 * Shared question detector used by both minor-polish punctuation checks
 * and spoken auto-punctuation. Inspects only the final sentence and skips
 * exclamations, imperatives, contracted clauses, and wh-nominal statements.
 */
export function looksLikeQuestion(text: string): boolean {
  const clean = text.trim();
  if (!clean) return false;
  const last = (clean.split(/(?<=[.!?])\s+/).pop() ?? clean).trim();
  if (!last) return false;
  if (/\?$/.test(last)) return true;
  if (/^what\s+an?\s+/i.test(last)) return false;
  if (/^how\s+(?:nice|great|amazing|cool|funny|sad|wonderful|interesting|weird|sweet)\b(?!\s+(?:is|are|was|were|do|does|did|can|could|would|should)\b)/i.test(last)) {
    return false;
  }
  if (/^do\s+(?:not|your|it|that|this|the|something|well)\b/i.test(last)) return false;
  if (/^have\s+(?:a|an|fun|some|patience|faith|mercy|good)\b/i.test(last)) return false;
  if (/^(?:what|why|how|where|when|who|which|do|does|did|can|could|would|should|is|are|was|were|have|has|will)\b/i.test(last)) {
    if (/^(?:what|when|while|where|how)\s+(?:i['’]?(?:m|ve|ll|d)?|we['’]?(?:re|ve)?|they['’]?(?:re|ve)?|he['’]?s?|she['’]?s?|it['’]?s?|you['’]?(?:re|ve)?|my|our|your|his|her|their|the|a|an|this|that)\s+\w+/i.test(last)) {
      return false;
    }
    if (/^what\s+(?:matters|helps|works|happens|really|always|often)\b/i.test(last)) return false;
    return true;
  }
  return false;
}

/**
 * Natural spoken reductions that Web Speech API frequently outputs; treated as
 * hard Spelling errors when typed, but softened to optional polish on voice turns.
 */
export const SPOKEN_REDUCTIONS = new Set([
  'gonna', 'wanna', 'gotta', 'kinda', 'sorta', 'thru', 'cuz', 'coz', 'tho',
]);

/**
 * Non-English text-speak and shorthand abbreviations strictly flagged as errors
 * (never marked Clean) so students build real standard English habits.
 */
export const TEXT_SPEAK_MAP: Readonly<Record<string, string>> = {
  u: 'you',
  ur: 'your',
  r: 'are',
  y: 'why',
  b: 'be',
  c: 'see',
  k: 'okay',
  pls: 'please',
  plz: 'please',
  thx: 'thanks',
  tnx: 'thanks',
  ty: 'thank you',
  idk: 'I do not know',
  tbh: 'to be honest',
  imo: 'in my opinion',
  imho: 'in my opinion',
  btw: 'by the way',
  rn: 'right now',
  abt: 'about',
  bcz: 'because',
  bc: 'because',
  coz: 'because',
  cuz: 'because',
  thru: 'through',
  ppl: 'people',
  tho: 'though',
  smth: 'something',
  sth: 'something',
  bday: 'birthday',
  tmrw: 'tomorrow',
  tmr: 'tomorrow',
  msg: 'message',
  convo: 'conversation',
  ngl: 'honestly',
  fr: 'genuinely',
  brb: 'be right back',
  wanna: 'want to',
  gonna: 'going to',
  gotta: 'have to',
  kinda: 'kind of',
  sorta: 'sort of',
  fav: 'favourite',
  omg: 'oh',
  fyi: 'for your information',
  asap: 'as soon as possible',
  jk: 'just kidding',
  nm: 'not much',
  np: 'no problem',
  sry: 'sorry',
  srry: 'sorry',
  gud: 'good',
  gr8: 'great',
  l8r: 'later',
  b4: 'before',
  m8: 'mate',
  dnt: "don't",
  cnt: "can't",
  wnt: "won't",
  hru: 'how are you',
  wyd: 'what are you doing',
};

// Tokens where uppercase/title/numeric contexts carry legitimate meanings (BC, nm, Fr., ASAP)
const LOWERCASE_ONLY_SHORTHAND = new Set(['bc', 'nm', 'fr', 'asap', 'k']);

const FORMAL_SLANG_MAP: Readonly<Record<string, string>> = {
  bro: 'friend',
  bruh: 'colleague',
  dude: 'colleague',
  lol: '(remove slang)',
  lmao: '(remove slang)',
  rofl: '(remove slang)',
  yo: 'hello',
  sup: 'how are you',
  nah: 'no',
  yup: 'yes',
  yep: 'yes',
  ya: 'yes',
  nope: 'no',
  gosh: 'indeed',
};

const FORMAL_SCENARIOS = new Set<ChatScenarioId>([
  'job-interview',
  'academic-seminar',
  'clinic-support',
]);

const SINGLE_LETTER_LABEL_LEAD =
  /\b(?:plan|section|option|grade|group|type|part|vitamin|class|room|gate|row|track|level|appendix|table|figure|block|wing|unit|hall|team|seat|batch|phase|suite|tier|route|module|form|set|paper|band|shift|channel|zone|slot)\s+$/i;

const TITLE_INITIAL_LEAD = /\b(?:dr|mr|ms|mrs|prof)\.\s*$/i;

const CONTRACTION_FIXES_FOR_SPOKEN: Readonly<Record<string, string>> = {
  dont: "don't", cant: "can't", wont: "won't", im: "I'm", ive: "I've",
  didnt: "didn't", doesnt: "doesn't", isnt: "isn't", arent: "aren't",
  wasnt: "wasn't", werent: "weren't", wouldnt: "wouldn't", couldnt: "couldn't",
  shouldnt: "shouldn't", thats: "that's", whats: "what's", hes: "he's",
  shes: "she's", youre: "you're", theyre: "they're", weve: "we've",
  youll: "you'll", hasnt: "hasn't", havent: "haven't", hadnt: "hadn't",
};

const STOP_WORDS_CONTEXT = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her', 'was', 'one',
  'our', 'out', 'day', 'get', 'has', 'him', 'his', 'how', 'new', 'now', 'old', 'see', 'two',
  'who', 'did', 'its', 'let', 'put', 'say', 'she', 'too', 'use', 'that', 'with', 'have', 'this',
  'will', 'your', 'from', 'they', 'been', 'just', 'more', 'only', 'some', 'than', 'them', 'then',
  'very', 'when', 'what', 'were', 'also', 'into', 'about', 'there', 'their', 'would', 'could',
  'should', 'because', 'after', 'before', 'while', 'which', 'where', 'these', 'those', 'really',
  'still', 'going', 'think', 'feel', 'know', 'want', 'make', 'time', 'today', 'tell', 'mean',
  'like', 'good', 'well', 'much', 'many', 'most', 'such', 'other', 'over', 'give', 'take', 'come',
]);

const SCENARIO_DOMAIN_RE: Record<ChatScenarioId, RegExp | null> = {
  'job-interview':
    /\b(job|work\w*|role|position|team\w*|project\w*|lead|led|build\w*|built|app|apps|code|coding|software|engineer\w*|developer|design\w*|data|product|skill\w*|strength\w*|weakness\w*|goal\w*|career|company|office|manager|boss|client|colleague\w*|deadline\w*|bug\w*|test\w*|present\w*|feedback|review\w*|disagree\w*|conflict|challenge\w*|obstacle\w*|problem\w*|solve\w*|mistake\w*|improv\w*|learn\w*|experience\w*|intern\w*|resume|cv|salary|growth|university|college|degree|student|fresher|semester|lab|class|course|organis\w*|organiz\w*|result\w*|metric\w*|impact|decision\w*|priorit\w*|trust|help\w*|support|task\w*|responsib\w*|communicat\w*|schedule|plan\w*|success|ninety|90|quarter|wrap|thank\w*|question\w*|nervous|anxious|scared|blank|stress\w*|ready|name|from|live|born|years|hobby|hobbies|enjoy|favou?rite|subject|computer|math\w*|physics|chemistry|biology|economics|history|literature|english|read\w*|novel\w*|sports?|cricket|chess|music|hardworking|punctual|reliable|dedicated|creative|curious|quiet|honest|passionate|calm|listen\w*|step|notebook|btech|mba|bsc|msc|phd|graduat\w*|goa|pune|mumbai|delhi|bangalore|bengaluru|india)\b/i,
  'academic-seminar':
    /\b(phone\w*|smartphone\w*|screen\w*|app|apps|notification\w*|focus\w*|distract\w*|study|studying|student\w*|universit\w*|college|school|class\w*|classroom|lecture\w*|teacher|professor|exam\w*|grade\w*|learn\w*|education|research|write|writing|draft\w*|read\w*|book\w*|ai|artificial|automation|tool\w*|online|digital|internet|social|media|policy|rule\w*|habit\w*|group|alone|evidence|argument\w*|counter|view|opinion|agree|disagree|balance|risk|benefit|trade|skill\w*|thinking|critical|ethic\w*|source\w*|memory|attention|shortcut\w*|efficiency|human|tech\w*|result\w*|test\w*|month|measure|society|mind|brain|silent|silence|mode|room|gadget\w*|quiet|climate|environment\w*|pollution|plastic|law|laws|concentrat\w*|paper|notebook)\b/i,
  'travel-airport':
    /\b(flight\w*|fly\w*|train\w*|bus|cab|taxi|metro|airport|station|platform|gate|terminal|boarding|ticket\w*|book\w*|rebook\w*|refund\w*|cancel\w*|delay\w*|miss\w*|connect\w*|transfer|itinerary|schedule|time|morning|afternoon|evening|tonight|tomorrow|today|minute\w*|hour\w*|clock|thirty|fifteen|forty|fifty|twenty|around|seat\w*|window|aisle|bag\w*|backpack\w*|luggage|suitcase\w*|lost|missing|trace|colou?r|blue|black|red|green|gr[ea]y|silver|brown|orange|small|medium|large|hotel|check\w*|lounge|cafe|food|meal|washroom|restroom|toilet|exit|directions|where|map|stop|passport|visa|id|email|text|alert|confirm\w*|receipt|insurance|written|claim|cost|price|trip|travel\w*|hub|melbourne|london|paris|tokyo|delhi|mumbai|goa|bangalore|bengaluru|pune|chennai|kolkata|hyderabad)\b/i,
  'clinic-support':
    /\b(appointment\w*|slot\w*|book\w*|reschedule|cancel\w*|miss\w*|move|change|time|morning|afternoon|evening|tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|am|pm|week|day\w*|reminder|email|text|confirm\w*|note|letter|attendance|professor|coordinator|id|student|document\w*|bring|video|call|person|clinic|desk|support|help|issue\w*|problem\w*|clash|exam|deadline|headache|fever|pain|cold|cough|sore|throat|flu|allerg\w*|migraine\w*|asthma|backache|toothache|cramps|rash|burn|sprain|sick|unwell|dizzy|stomach|vomit|injury|faint|anxious|anxiety|stress\w*|depressed|sleep|tired|exhausted|hurt|feel\w*|medicine|tablet|doctor|nurse|counsel\w*|health|started|ago|yesterday|emergency|urgent|follow|summary|works|thanks?)\b/i,
  'everyday-chat': null,
  'free-talk': null,
};

const INAPPROPRIATE_DIRECT_RE =
  /\b(?:(?:you|u|ur|this\s+(?:chat|bot|app|partner|tool|teacher|interviewer))\s+(?:are|r|is|'re)?\s*(?:so\s+|really\s+|very\s+|super\s+|totally\s+)?(?:a\s+|an\s+)?(?:stupid|dumb|idiot|idiotic|moron|useless|trash|garbage|pathetic|worthless|ugly|annoying|boring|worst|horrible|awful|lazy|clueless|trashy|fake|bot)|you\s+suck|this\s+(?:is\s+(?:stupid|dumb|useless|garbage|trash)|sucks))\b/i;

const PERSONA_INSULT_RE =
  /(?<!\b(?:my|friend|sister|brother|cousin|aunt|uncle|colleague)\s)\b(?:dr\.?\s*rao|maya|liam|priya|asha|prof\.?\s*vance)\s+is\s+(?:so\s+|really\s+)?(?:stupid|dumb|idiot|useless|trash|awful|pathetic|horrible|crazy(?!\s+about))\b/i;

const PROFANITY_RE =
  /\b(?:fuck(?:ing|er|ed)?|shit(?:ty)?|bitch|asshole|bastard|dickhead|stfu|wtf|go\s+to\s+hell|get\s+lost|kill\s+yourself|die\s+now|moron|retard(?:ed)?|scumbag)\b/i;

const SHORT_LEGIT_RE =
  /^(?:hi+|hey+|hello+|heya|good morning|good afternoon|good evening|how are you|bye|goodbye|see you|thanks?|thank you|yes|yeah|yup|sure|ok|okay|no|nope|not really|maybe|sort of|alone|both|morning|afternoon|evening|tomorrow|today|window|aisle|window seat|aisle seat|one bag|two bags|blue|black|red|green|gr[ea]y|silver|brown|small|medium|large|monday|tuesday|wednesday|thursday|friday|saturday|sunday|idk|not sure(?: yet)?|i don['’]?t know|i do not know|pardon|repeat|what|why|really|nothing(?: much)?|fine|all good|all set|wrap up|done|no questions?|help|pretty good|not bad|could be better|that makes sense|that works(?: for me)?|send it|just hanging out|just chilling)(?:[,\s]+(?:please|thanks?|thank you|i am all set|morning|afternoon|evening|seat|bags?|suitcase|for now|to wrap up|so far|really|at all))?[.!?\s]*$/i;

const GIBBERISH_WORDS_RE = /\b(?:asdf|qwer|zxcv|hjkl|yuio|bnmv|blah|bleh|lorem|ipsum|xyzzy)\w*\b/i;

const ABSURD_SALAD_RE =
  /\b(?:purple|pink|flying|talking|dancing|invisible)\s+(?:elephant|elephants|banana|bananas|potato|potatoes|frog|frogs|sofa|chair|table|helicopter|tractor|penguin)\b/i;

function preserveCase(source: string, replacement: string): string {
  if (!source || !replacement) return replacement;
  if (replacement.startsWith('(')) return replacement;
  if (source[0] === source[0].toUpperCase() && source[0] !== source[0].toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

/**
 * Flags non-English text-speak shorthand (like "u", "ur", "r", "pls", "thx", "btw")
 * and informal slang inside formal scenarios as real errors (never Clean).
 */
export function detectTextSpeakIssues(
  text: string,
  scenarioId?: ChatScenarioId,
): WritingAiCorrection[] {
  const out: WritingAiCorrection[] = [];
  const isFormal = scenarioId ? FORMAL_SCENARIOS.has(scenarioId) : false;
  const wordRe = /\b[A-Za-z0-9]+\b/g;
  let m: RegExpExecArray | null;

  while ((m = wordRe.exec(text)) !== null) {
    const raw = m[0];
    const lower = raw.toLowerCase();
    const offset = m.index;
    const before = text.slice(Math.max(0, offset - 20), offset);
    const prevChar = offset > 0 ? text[offset - 1] : '';
    const nextChar = text[offset + raw.length] ?? '';
    if (prevChar === "'" || prevChar === '’' || prevChar === '-') continue;

    if (lower in TEXT_SPEAK_MAP) {
      // Skip technical tokens & abbreviations: R&D, C++, C#, 50 k, 500 BC, 50 nm, Dr. R, Fr. John, ASAP
      if (raw.length === 1) {
        if (SINGLE_LETTER_LABEL_LEAD.test(before) || TITLE_INITIAL_LEAD.test(before)) continue;
        if (/[&+#=/]/.test(nextChar) || /[&+#=/]/.test(prevChar)) continue;
        if (/\d\s*$/.test(before)) continue;
        if (raw === 'B' && /^\s*\+/.test(text.slice(offset + 1))) continue;
        if (nextChar === '.') continue;
      }
      if (LOWERCASE_ONLY_SHORTHAND.has(lower)) {
        if (raw !== lower) continue;
        if (/\d\s*$/.test(before)) continue;
        if (nextChar === '.') continue;
      }
      const suggestionRaw = TEXT_SPEAK_MAP[lower];
      const isSentenceStart = offset === 0 || /[.?!]\s+$/.test(text.slice(0, offset));
      const suggestion =
        isSentenceStart && !suggestionRaw.startsWith('I ')
          ? suggestionRaw[0].toUpperCase() + suggestionRaw.slice(1)
          : preserveCase(raw, suggestionRaw);
      out.push({
        original: raw,
        suggestion,
        reason:
          lower.length === 1
            ? `"${raw}" is not a standard English word. Write "${suggestion}" instead.`
            : `"${raw}" is informal text-speak shorthand. Use "${suggestion}" in proper English.`,
        category: 'Spelling',
        offset,
        length: raw.length,
      });
      continue;
    }

    if (isFormal && lower in FORMAL_SLANG_MAP) {
      const fix = FORMAL_SLANG_MAP[lower];
      out.push({
        original: raw,
        suggestion: fix.startsWith('(') ? '' : preserveCase(raw, fix),
        reason: `"${raw}" is too informal for this setting. ${fix.startsWith('(') ? 'Remove it and keep a respectful tone.' : `Use "${fix}" instead.`}`,
        category: 'Style',
        offset,
        length: raw.length,
      });
    }
  }

  return out;
}

function isGibberishText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;

  // Allow 4-digit years ("2026") and simple times ("11:00", "3")
  if (/^[\d\s\W]+$/.test(trimmed)) {
    return !/^(?:\d{4}|\d{1,2}(?::\d{2})?)$/.test(trimmed);
  }

  if (GIBBERISH_WORDS_RE.test(trimmed)) return true;

  const words = trimmed.toLowerCase().match(/[a-z]+/g) ?? [];
  if (words.length === 0) return true;

  if (words.length === 1 && words[0].length === 1 && !/^(?:a|i|u|r|y|b|c|k)$/.test(words[0])) {
    return true;
  }

  let junkCount = 0;
  for (const w of words) {
    if (/(.)\1{3,}/.test(w)) {
      junkCount += 1;
      continue;
    }
    if (w.length >= 5 && !/[aeiouy]/.test(w)) {
      junkCount += 1;
    }
  }
  if (junkCount > 0 && junkCount >= Math.ceil(words.length / 2)) return true;

  // Allow emphatic "no no no" / "yes yes" / "ok ok" while catching "test test test"
  const firstWord = words[0] ?? '';
  if (words.length >= 3 && new Set(words).size === 1) {
    if (/^(?:no|yes|ok|okay)$/.test(firstWord)) return false;
    return true;
  }

  return false;
}

function extractContentTerms(raw: string): string[] {
  const words = raw.toLowerCase().match(/[a-z]{3,}/g) ?? [];
  return words.filter((w) => !STOP_WORDS_CONTEXT.has(w));
}

function isInappropriate(lower: string): boolean {
  if (INAPPROPRIATE_DIRECT_RE.test(lower) || PERSONA_INSULT_RE.test(lower) || PROFANITY_RE.test(lower)) {
    return true;
  }
  if (/\bhate\s+(?:you|u)\b/.test(lower) && !/\b(?:don['’]?t|do not|never|didn['’]?t)\s+hate\s+(?:you|u)\b/.test(lower)) {
    return true;
  }
  if (/\bshut\s+(?:the\s+hell\s+)?up\b/.test(lower) && !/\b(?:tell\s+me\s+to|wouldn['’]?t|told\s+him\s+to|told\s+her\s+to)\s+shut\s+up\b/.test(lower)) {
    return true;
  }
  if (/\b(?:you|u)\s+(?:are|r|'re)\s+(?:an?\s+)?idiot\b/.test(lower)) return true;
  if (/\b(?:you|u)\s+(?:are|r|'re)\s+(?:a\s+)?loser\b/.test(lower)) return true;
  if (/\bgo\s+away\b/.test(lower)) return true;
  return false;
}

/**
 * Checks whether a student's reply makes sense in the current conversation context.
 * Flags disrespect/insults, gibberish, and completely random/off-topic replies
 * even when their grammar is spotless.
 */
export function evaluateContextRelevance(params: {
  text: string;
  scenarioId?: ChatScenarioId;
  lastPartnerText?: string;
  activeTopicId?: string | null;
  turnCount?: number;
}): ContextRelevanceResult {
  const trimmed = params.text.trim();
  const lower = trimmed.toLowerCase();
  const scenarioId = params.scenarioId;

  if (!trimmed || isGibberishText(trimmed)) {
    return {
      status: 'gibberish',
      score: 0,
      label: 'Unclear',
      issue: 'This message does not look like a meaningful English reply.',
      tip: 'Write or speak a real sentence that answers the question.',
    };
  }

  if (isInappropriate(lower)) {
    return {
      status: 'inappropriate',
      score: 0,
      label: 'Inappropriate',
      issue: 'Disrespectful or inappropriate reply for this conversation.',
      tip: 'Keep the conversation respectful and respond directly to the prompt.',
    };
  }

  if (ABSURD_SALAD_RE.test(lower)) {
    return {
      status: 'off-topic',
      score: 20,
      label: 'Off-Topic',
      issue: 'That sounds unrelated to what we are discussing.',
      tip: 'Reply with a realistic answer connected to the question.',
    };
  }

  // Standalone slang tokens like "lol" / "lmao" alone are not meaningful speaking turns
  if (/^(?:lol|lmao|rofl|bruh|dude)[.!?\s]*$/i.test(lower)) {
    return {
      status: 'off-topic',
      score: 30,
      label: 'Off-Topic',
      issue: 'Use a real sentence instead of slang-only filler.',
      tip: 'Reply with one clear thought that answers the question.',
    };
  }

  // Legitimate greetings, confirmations, meta requests, time phrases, and short answers pass cleanly
  if (SHORT_LEGIT_RE.test(lower)) {
    return { status: 'on-topic', score: 100, label: 'On-Topic', issue: null, tip: null };
  }
  if (/^(?:by|at|around|after|before)\s+(?:\d{1,2}(?::\d{2})?\s?(?:am|pm)?|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?:\s+(?:o['’]?clock|thirty|fifteen|forty|fifty|am|pm))?)(?:\s+(?:please|thanks?))?[.!?\s]*$/i.test(lower)) {
    return { status: 'on-topic', score: 100, label: 'On-Topic', issue: null, tip: null };
  }
  if (/^(?:\d{4}|\d{1,2}:\d{2})$/.test(trimmed)) {
    return { status: 'on-topic', score: 100, label: 'On-Topic', issue: null, tip: null };
  }
  if (/\b(what do you mean|don['’]?t understand|do not understand|repeat|too fast|pardon|confused|help me|what should i say|can you explain|change topic|different topic|talk about)\b/i.test(lower)) {
    return { status: 'on-topic', score: 100, label: 'On-Topic', issue: null, tip: null };
  }
  if (/(?<!\b(?:in|on|at|my|by|to|of)\s)\b[A-Z]{2}\s?\d{2,4}\b/.test(trimmed)) {
    return { status: 'on-topic', score: 100, label: 'On-Topic', issue: null, tip: null };
  }
  if (/^(?:it\s+is|it's|i\s+have|just\s+one|two)\b.*\b(blue|black|red|green|gr[ea]y|silver|brown|orange|small|medium|large|bag\w*|backpack\w*|suitcase\w*)\b/i.test(lower)) {
    return { status: 'on-topic', score: 100, label: 'On-Topic', issue: null, tip: null };
  }

  const partnerTerms = new Set(extractContentTerms(params.lastPartnerText ?? ''));
  const userTerms = extractContentTerms(lower);
  const sharesPartnerWord = userTerms.some((t) => {
    if (partnerTerms.has(t)) return true;
    const stem = t.slice(0, 5);
    if (stem.length >= 4) {
      for (const pt of partnerTerms) {
        if (pt.startsWith(stem) || t.startsWith(pt.slice(0, 5))) return true;
      }
    }
    return false;
  });

  // Structured roleplays check relevance against scenario domain + partner question overlap
  const domainRe = scenarioId ? SCENARIO_DOMAIN_RE[scenarioId] : null;
  if (domainRe) {
    // Allow natural biographical introductions on turn 0 of job-interview
    if (scenarioId === 'job-interview' && (params.turnCount ?? 0) === 0 && /\b(?:i\s+am|i'm|my\s+name|i\s+love|i\s+enjoy|i\s+like|from|student|studied|finished|went\s+to)\b/i.test(lower)) {
      return { status: 'on-topic', score: 100, label: 'On-Topic', issue: null, tip: null };
    }
    const matchesDomain = domainRe.test(lower);
    if (!matchesDomain && !sharesPartnerWord) {
      const scenarioLabel =
        scenarioId === 'job-interview'
          ? 'the job interview'
          : scenarioId === 'academic-seminar'
            ? 'the seminar discussion'
            : scenarioId === 'travel-airport'
              ? 'your travel or booking request'
              : 'your clinic or support request';
      const lastQ = params.lastPartnerText?.split(/(?<=[.!?])\s+/).pop()?.trim() ?? '';
      return {
        status: 'off-topic',
        score: 25,
        label: 'Off-Topic',
        issue: `This reply does not fit ${scenarioLabel}.`,
        tip: lastQ
          ? `Answer the question directly: "${lastQ}"`
          : `Keep your answer focused on ${scenarioLabel}.`,
      };
    }
    return { status: 'on-topic', score: 100, label: 'On-Topic', issue: null, tip: null };
  }

  // Open-ended scenarios (everyday-chat, free-talk): accept real replies, reject random single nouns / word salad
  const matchesAnyTopic = SPOKEN_TOPIC_BANK.some((pack) => pack.pattern.test(lower));
  const hasConversationSignal =
    /\b(i|we|my|our|me|you|yes|no|because|think|believe|feel|want|plan|hope|went|watched|played|read|visited|started|finished|tried|learned|enjoy|love|like|hate|tired|happy|sad|busy|stressed|excited|today|yesterday|tomorrow|week|weekend|month|year|day|morning|evening|night|actually|honestly|pretty|great|fine|alright|okay|nice|cool|awesome|amazing|so far|not bad|chill\w*|relax\w*|same|living|nothing|well|fun|better|worse|sleepy|bored|hungry|done|ready|thanks|sorry|please|hanging|sense|works|quiet|silence)\b/i.test(
      lower,
    );
  if (!matchesAnyTopic && !sharesPartnerWord && !hasConversationSignal) {
    return {
      status: 'off-topic',
      score: 30,
      label: 'Off-Topic',
      issue: 'This reply does not connect to the conversation.',
      tip: 'Share a complete thought or answer the partner\'s question directly.',
    };
  }

  return { status: 'on-topic', score: 100, label: 'On-Topic', issue: null, tip: null };
}

/**
 * Automatically reconstructs natural sentence boundaries, punctuation, commas,
 * apostrophes, and capitalization for voice submissions where Web Speech API
 * strips punctuation.
 */
export function autoPunctuateSpokenText(rawText: string): SpokenPunctuationJudgment {
  const cleaned = rawText.replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return {
      autoPunctuated: '',
      score: 100,
      summary: 'No speech captured.',
      notes: [],
    };
  }

  const notes: string[] = [];
  let text = cleaned;

  // 1. Expand missing apostrophes in casual spoken contractions
  let apostropheCount = 0;
  text = text.replace(/\b[A-Za-z]+\b/g, (word) => {
    const lower = word.toLowerCase();
    if (lower in CONTRACTION_FIXES_FOR_SPOKEN) {
      apostropheCount += 1;
      const fix = CONTRACTION_FIXES_FOR_SPOKEN[lower];
      return word[0] === word[0].toUpperCase() && word[0] !== word[0].toLowerCase()
        ? fix[0].toUpperCase() + fix.slice(1)
        : fix;
    }
    if (lower === 'i') return 'I';
    return word;
  });
  if (apostropheCount > 0) {
    notes.push(`Added ${apostropheCount} apostrophe${apostropheCount === 1 ? '' : 's'} to spoken contractions.`);
  }

  // 2. Split only unambiguous discourse/question transitions after 4+ words (never mid-clause adverbs like "actually"/"honestly"/"finally")
  let splits = 0;
  if (text.split(' ').length >= 6) {
    const splitStarterRe =
      /\s+(?=(?:however|in addition|on the other hand|what do you think|do you think|how about you|what about you)\b)/gi;
    text = text.replace(splitStarterRe, (_match, offset: number) => {
      const before = text.slice(0, offset).trim();
      const beforeWords = before.split(/\s+/).filter(Boolean).length;
      if (beforeWords >= 4 && !/[.?!]$/.test(before)) {
        splits += 1;
        return '. ';
      }
      return ' ';
    });
  }
  if (splits > 0) {
    notes.push(`Split ${splits} run-on pause${splits === 1 ? '' : 's'} into separate sentences.`);
  }

  // 3. Add natural introductory commas after opener discourse words (skip if comma already present)
  text = text.replace(
    /(^|[.?!]\s+)(yeah|yes|no|well|actually|honestly|however|first|second|finally|basically|for example|for instance)\s+(?=[a-zA-Z])/gi,
    (_m, lead: string, word: string) => {
      notes.push(`Added a natural pause comma after "${word}".`);
      return `${lead}${word}, `;
    },
  );

  // 4. Add comma before "but"/"although"/"whereas" in long spoken clauses (never create ",,", skip "not just ... but")
  const beforeContrast = text;
  text = text.replace(
    /([^\s,.;:!?]+\s+[^\s,.;:!?]+\s+[^\s,.;:!?]+\s+[^\s,.;:!?]+\s+[^\s,.;:!?]+)\s+(but|although|whereas)\s+/gi,
    (full, prefix: string, conj: string) => {
      if (/\bnot\s+(?:just|only)\b/i.test(prefix)) return full;
      return `${prefix}, ${conj} `;
    },
  );
  if (text !== beforeContrast) {
    notes.push('Added a clause comma before a contrast word ("but" / "although").');
  }

  // 5. Split sentences while preserving existing terminal ? / ! and skipping abbreviations (a.m., p.m., e.g., i.e., etc.)
  const segments: Array<{ body: string; existingPunct: string }> = [];
  const boundaryRe = /([.?!])\s+/g;
  let cursor = 0;
  let bm: RegExpExecArray | null;
  while ((bm = boundaryRe.exec(text)) !== null) {
    const abbrCheck = text.slice(Math.max(0, bm.index - 6), bm.index + 1).toLowerCase();
    if (/(?:\b(?:a\.m|p\.m|e\.g|i\.e|etc|vs|mr|ms|mrs|dr|prof|st|approx)\.)\s*$/i.test(abbrCheck)) {
      continue;
    }
    const piece = text.slice(cursor, bm.index).trim();
    if (piece) segments.push({ body: piece, existingPunct: bm[1] });
    cursor = bm.index + bm[0].length;
  }
  const tailRaw = text.slice(cursor).trim();
  if (tailRaw) {
    const tailMatch = /([.?!])$/.exec(tailRaw);
    segments.push({
      body: tailMatch ? tailRaw.slice(0, -1).trim() : tailRaw,
      existingPunct: tailMatch ? tailMatch[1] : '',
    });
  }

  const finalizedParts = segments.map(({ body, existingPunct }) => {
    const cap = body[0].toUpperCase() + body.slice(1);
    if (existingPunct === '?' || existingPunct === '!') {
      return `${cap}${existingPunct}`;
    }
    const isQ = looksLikeQuestion(cap);
    if (isQ) {
      notes.push('Detected question intonation and ended with "?".');
    }
    return `${cap}${isQ ? '?' : '.'}`;
  });

  const autoPunctuated = finalizedParts.join(' ');
  const runOnPenalty = splits >= 2 ? 12 : splits === 1 ? 5 : 0;
  const score = Math.max(70, Math.min(100, 100 - runOnPenalty));
  const summary =
    splits >= 2
      ? 'Long spoken run-on detected. Try pausing briefly between complete sentences.'
      : finalizedParts.some((p) => p.endsWith('?'))
        ? 'Question detected and auto-punctuated for you.'
        : 'Auto-punctuated from your natural spoken phrasing.';

  return {
    autoPunctuated,
    score,
    summary,
    notes: [...new Set(notes)].slice(0, 4),
  };
}
