import {
  WORD_OF_THE_DAY_BANK,
  type WordOfTheDayEntry,
} from '../data/wordOfTheDay';
import { getWordOfTheDayUsage } from '../data/wordOfTheDayUsage';

export interface DictionaryBrowseItem {
  word: string;
  partOfSpeech: string;
  gloss: string;
  source: 'bank' | 'public';
}

export interface DictionarySense {
  definition: string;
  example?: string;
  synonyms: string[];
  antonyms: string[];
}

export interface DictionaryMeaningGroup {
  partOfSpeech: string;
  definitions: DictionarySense[];
  synonyms: string[];
  antonyms: string[];
}

export interface DictionaryEntry {
  word: string;
  phonetic?: string;
  audioUrl?: string;
  pronunciation?: string;
  syllables?: string;
  syllableCount?: number;
  meanings: DictionaryMeaningGroup[];
  synonyms: string[];
  antonyms: string[];
  source: 'merged' | 'public' | 'bank';
}

export type DictionaryLookupResult =
  | { status: 'found'; entry: DictionaryEntry }
  | { status: 'not_found'; suggestions: string[]; offline: boolean }
  | { status: 'error'; message: string };

const DICT_API_BASE = 'https://api.dictionaryapi.dev/api/v2/entries/en';
const DATAMUSE_API_BASE = 'https://api.datamuse.com/words';
const CACHE_STORAGE_KEY = 'clsl:dictionary-cache:v2';
const MAX_CACHED_ENTRIES = 80;
const REQUEST_TIMEOUT_MS = 6000;
const CLEAN_WORD_RE = /^[a-z]{2,24}$/i;
const VALID_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const BROWSE_FETCH_MAX = 1000;

export function getCambridgeDictionaryUrl(word: string): string {
  const slug = word.trim().toLowerCase().replace(/\s+/g, '-');
  return `https://dictionary.cambridge.org/dictionary/english/${encodeURIComponent(slug)}`;
}

export function getTwoLetterPrefixes(letter: string): string[] {
  const head = letter.trim().charAt(0).toUpperCase();
  if (!head || !/^[A-Z]$/.test(head)) return [];
  return VALID_LETTERS.map((second) => `${head}${second.toLowerCase()}`);
}

const IS_TEST_ENV =
  typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test';

// Pre-indexed local bank map for instant O(1) lookup and offline A-Z browsing.
const LOCAL_BANK_MAP = new Map<string, WordOfTheDayEntry>();
const LOCAL_BY_LETTER = new Map<string, DictionaryBrowseItem[]>();

for (const letter of VALID_LETTERS) {
  LOCAL_BY_LETTER.set(letter, []);
}

for (const item of WORD_OF_THE_DAY_BANK) {
  const key = item.word.trim().toLowerCase();
  LOCAL_BANK_MAP.set(key, item);
  const first = item.word.trim().charAt(0).toUpperCase();
  const bucket = LOCAL_BY_LETTER.get(first);
  if (bucket) {
    bucket.push({
      word: item.word,
      partOfSpeech: item.partOfSpeech,
      gloss: item.meaning,
      source: 'bank',
    });
  }
}

for (const letter of VALID_LETTERS) {
  const bucket = LOCAL_BY_LETTER.get(letter);
  if (bucket) {
    bucket.sort((a, b) => a.word.localeCompare(b.word));
  }
}

const entryCache = new Map<string, DictionaryEntry>();
const letterCache = new Map<string, DictionaryBrowseItem[]>();
const suggestionCache = new Map<string, DictionaryBrowseItem[]>();
let sessionCacheHydrated = false;

function hydrateSessionCache(): void {
  if (sessionCacheHydrated || typeof window === 'undefined') return;
  sessionCacheHydrated = true;
  try {
    const raw = window.sessionStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, DictionaryEntry>;
    if (!parsed || typeof parsed !== 'object') return;
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v.word === 'string' && Array.isArray(v.meanings)) {
        entryCache.set(k.toLowerCase(), v);
      }
    }
  } catch {
    // Ignore restricted storage or corrupt cache.
  }
}

function persistSessionCache(): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Array.from(entryCache.entries()).slice(-MAX_CACHED_ENTRIES);
    const obj: Record<string, DictionaryEntry> = {};
    for (const [k, v] of entries) {
      obj[k] = v;
    }
    window.sessionStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // Ignore quota or privacy restrictions.
  }
}

function sanitizeAudioUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'api.dictionaryapi.dev' &&
      parsed.pathname.endsWith('.mp3')
    ) {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function expandDatamusePos(tag: string): string {
  switch (tag) {
    case 'n':
      return 'noun';
    case 'v':
      return 'verb';
    case 'adj':
      return 'adjective';
    case 'adv':
      return 'adverb';
    default:
      return '';
  }
}

function parseDatamuseDef(rawDefs: unknown): { partOfSpeech: string; gloss: string } | null {
  if (!Array.isArray(rawDefs) || rawDefs.length === 0) return null;
  for (const raw of rawDefs) {
    if (typeof raw !== 'string') continue;
    const tabIdx = raw.indexOf('\t');
    const pos = tabIdx > 0 ? expandDatamusePos(raw.slice(0, tabIdx).trim()) : '';
    const text = (tabIdx > 0 ? raw.slice(tabIdx + 1) : raw)
      .replace(/^\([^)]*\)\s*/, '')
      .trim();
    if (text.length >= 6) {
      return { partOfSpeech: pos || 'word', gloss: text };
    }
  }
  return null;
}

function normalizeDisplayWord(word: string): string {
  const clean = word.trim();
  if (!clean) return '';
  return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
}

function uniqueStrings(items: string[], limit = 10): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const val = raw.trim().toLowerCase().replace(/_/g, '-').replace(/\s+/g, ' ');
    if (!val || seen.has(val)) continue;
    seen.add(val);
    out.push(val);
    if (out.length >= limit) break;
  }
  return out;
}

function buildEntryFromLocal(local: WordOfTheDayEntry): DictionaryEntry {
  const usage = getWordOfTheDayUsage(local);
  return {
    word: local.word,
    phonetic: local.phonetic,
    pronunciation: local.pronunciation,
    syllables: local.syllables,
    syllableCount: local.syllableCount,
    meanings: [
      {
        partOfSpeech: local.partOfSpeech,
        definitions: [
          {
            definition: local.meaning,
            example: local.example,
            synonyms: local.synonyms,
            antonyms: local.antonyms,
          },
          ...usage.usageExamples
            .filter((ex) => ex.sentence !== local.example)
            .slice(0, 2)
            .map((ex) => ({
              definition: `${ex.context} usage`,
              example: ex.sentence,
              synonyms: [],
              antonyms: [],
            })),
        ],
        synonyms: local.synonyms,
        antonyms: local.antonyms,
      },
    ],
    synonyms: uniqueStrings(local.synonyms, 10),
    antonyms: uniqueStrings(local.antonyms, 10),
    source: 'bank',
  };
}

interface RawDictPhonetic {
  text?: string;
  audio?: string;
}

interface RawDictDefinition {
  definition?: string;
  example?: string;
  synonyms?: string[];
  antonyms?: string[];
}

interface RawDictMeaning {
  partOfSpeech?: string;
  definitions?: RawDictDefinition[];
  synonyms?: string[];
  antonyms?: string[];
}

interface RawDictEntry {
  word?: string;
  phonetic?: string;
  phonetics?: RawDictPhonetic[];
  meanings?: RawDictMeaning[];
}

function mergePublicAndLocal(
  rawEntries: RawDictEntry[],
  local?: WordOfTheDayEntry,
): DictionaryEntry | null {
  const first = rawEntries[0];
  if (!first || typeof first.word !== 'string') return null;

  const phonetics = rawEntries.flatMap((e) => (Array.isArray(e.phonetics) ? e.phonetics : []));
  const ipa =
    rawEntries.find((e) => typeof e.phonetic === 'string' && e.phonetic.trim())?.phonetic?.trim() ??
    phonetics.find((p) => typeof p.text === 'string' && p.text.trim())?.text?.trim() ??
    local?.phonetic;

  // Prefer US pronunciation MP3 when multiple audio tracks are provided.
  const validAudios = phonetics
    .map((p) => sanitizeAudioUrl(p.audio))
    .filter((u): u is string => Boolean(u));
  const audioUrl =
    validAudios.find((u) => u.includes('-us.mp3')) ?? validAudios[0];

  const groupedByPos = new Map<string, DictionaryMeaningGroup>();
  const allSyns: string[] = [];
  const allAnts: string[] = [];

  for (const entry of rawEntries) {
    if (!Array.isArray(entry.meanings)) continue;
    for (const m of entry.meanings) {
      const pos = (m.partOfSpeech ?? 'word').trim().toLowerCase() || 'word';
      let group = groupedByPos.get(pos);
      if (!group) {
        group = { partOfSpeech: pos, definitions: [], synonyms: [], antonyms: [] };
        groupedByPos.set(pos, group);
      }

      const defs = Array.isArray(m.definitions) ? m.definitions : [];
      for (const d of defs) {
        const defText = typeof d.definition === 'string' ? d.definition.trim() : '';
        if (!defText) continue;
        if (group.definitions.some((existing) => existing.definition === defText)) continue;
        if (group.definitions.length >= 4) continue;
        const example = typeof d.example === 'string' && d.example.trim() ? d.example.trim() : undefined;
        const dSyns = Array.isArray(d.synonyms) ? d.synonyms : [];
        const dAnts = Array.isArray(d.antonyms) ? d.antonyms : [];
        group.definitions.push({
          definition: defText,
          ...(example ? { example } : {}),
          synonyms: uniqueStrings(dSyns, 6),
          antonyms: uniqueStrings(dAnts, 6),
        });
        allSyns.push(...dSyns);
        allAnts.push(...dAnts);
      }

      const mSyns = Array.isArray(m.synonyms) ? m.synonyms : [];
      const mAnts = Array.isArray(m.antonyms) ? m.antonyms : [];
      group.synonyms = uniqueStrings([...group.synonyms, ...mSyns], 8);
      group.antonyms = uniqueStrings([...group.antonyms, ...mAnts], 8);
      allSyns.push(...mSyns);
      allAnts.push(...mAnts);
    }
  }

  // Enrich matching part of speech with curated examples and prioritize familiar local synonyms/antonyms.
  const localPos = local?.partOfSpeech.trim().toLowerCase();
  if (local && localPos) {
    const targetGroup =
      groupedByPos.get(localPos) ??
      Array.from(groupedByPos.values()).find((g) => g.partOfSpeech.startsWith(localPos));
    if (targetGroup && targetGroup.definitions.length > 0) {
      const hasExample = targetGroup.definitions.some((d) => Boolean(d.example));
      if (!hasExample) {
        const usage = getWordOfTheDayUsage(local);
        const examplesPool = [
          local.example,
          ...usage.usageExamples.map((u) => u.sentence).filter((s) => s !== local.example),
        ];
        targetGroup.definitions = targetGroup.definitions.map((def, idx) =>
          !def.example && examplesPool[idx]
            ? { ...def, example: examplesPool[idx] }
            : def,
        );
      }
    }
  }

  const orderedGroups = Array.from(groupedByPos.values())
    .filter((g) => g.definitions.length > 0)
    .sort((a, b) => {
      if (localPos) {
        const aMatch = a.partOfSpeech === localPos || a.partOfSpeech.startsWith(localPos);
        const bMatch = b.partOfSpeech === localPos || b.partOfSpeech.startsWith(localPos);
        if (aMatch && !bMatch) return -1;
        if (!aMatch && bMatch) return 1;
      }
      return b.definitions.length - a.definitions.length;
    });

  if (orderedGroups.length === 0) return null;

  const mergedSyns = local
    ? uniqueStrings([...local.synonyms, ...allSyns], 10)
    : uniqueStrings(allSyns, 10);
  const mergedAnts = local
    ? uniqueStrings([...local.antonyms, ...allAnts], 10)
    : uniqueStrings(allAnts, 10);

  return {
    word: local?.word ?? normalizeDisplayWord(first.word),
    ...(ipa ? { phonetic: ipa } : {}),
    ...(audioUrl ? { audioUrl } : {}),
    ...(local?.pronunciation ? { pronunciation: local.pronunciation } : {}),
    ...(local?.syllables ? { syllables: local.syllables } : {}),
    ...(local?.syllableCount ? { syllableCount: local.syllableCount } : {}),
    meanings: orderedGroups,
    synonyms: mergedSyns,
    antonyms: mergedAnts,
    source: local ? 'merged' : 'public',
  };
}

async function fetchJsonWithTimeout<T>(url: string, outerSignal?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const forwardAbort = () => controller.abort();
  outerSignal?.addEventListener('abort', forwardAbort, { once: true });
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
    outerSignal?.removeEventListener('abort', forwardAbort);
  }
}

export function getLocalDictionaryLetters(): readonly string[] {
  return VALID_LETTERS;
}

export function getLocalWordsByLetter(letterOrPrefix: string): DictionaryBrowseItem[] {
  const trimmed = letterOrPrefix.trim();
  if (!trimmed) return [];
  const head = trimmed.charAt(0).toUpperCase();
  const bucket = LOCAL_BY_LETTER.get(head) ?? [];
  if (trimmed.length === 1) return [...bucket];
  const normPrefix = trimmed.toLowerCase();
  return bucket.filter((item) => item.word.toLowerCase().startsWith(normPrefix));
}

export function getLocalDictionaryEntry(word: string): DictionaryEntry | null {
  const local = LOCAL_BANK_MAP.get(word.trim().toLowerCase());
  return local ? buildEntryFromLocal(local) : null;
}

export function getLocalSuggestions(query: string, limit = 8): DictionaryBrowseItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const prefix: DictionaryBrowseItem[] = [];
  const contains: DictionaryBrowseItem[] = [];

  for (const item of WORD_OF_THE_DAY_BANK) {
    const wl = item.word.toLowerCase();
    if (wl.startsWith(q)) {
      prefix.push({
        word: item.word,
        partOfSpeech: item.partOfSpeech,
        gloss: item.meaning,
        source: 'bank',
      });
    } else if (wl.includes(q)) {
      contains.push({
        word: item.word,
        partOfSpeech: item.partOfSpeech,
        gloss: item.meaning,
        source: 'bank',
      });
    }
  }
  return [...prefix, ...contains].slice(0, limit);
}

function getLocalSpellingSuggestions(word: string, limit = 5): string[] {
  const q = word.trim().toLowerCase();
  if (!q) return [];
  const prefix = WORD_OF_THE_DAY_BANK.filter((w) =>
    w.word.toLowerCase().startsWith(q.slice(0, 2)),
  ).map((w) => w.word);
  return prefix.slice(0, limit);
}

export async function fetchLetterWords(
  letterOrPrefix: string,
  signal?: AbortSignal,
): Promise<DictionaryBrowseItem[]> {
  const raw = letterOrPrefix.trim();
  if (!raw) return [];
  const key =
    raw.length === 1
      ? raw.toUpperCase()
      : `${raw.charAt(0).toUpperCase()}${raw.slice(1).toLowerCase()}`;
  const cached = letterCache.get(key);
  if (cached) return cached;

  const localItems = getLocalWordsByLetter(key);
  if (IS_TEST_ENV || typeof fetch !== 'function') {
    return localItems;
  }

  try {
    const data = await fetchJsonWithTimeout<Array<{ word?: string; defs?: string[] }>>(
      `${DATAMUSE_API_BASE}?sp=${encodeURIComponent(key.toLowerCase())}*&md=dp&max=${BROWSE_FETCH_MAX}`,
      signal,
    );
    const mergedMap = new Map<string, DictionaryBrowseItem>();
    for (const item of localItems) {
      mergedMap.set(item.word.toLowerCase(), item);
    }
    for (const row of data) {
      if (typeof row.word !== 'string' || !CLEAN_WORD_RE.test(row.word)) continue;
      const lower = row.word.toLowerCase();
      if (mergedMap.has(lower)) continue;
      const parsed = parseDatamuseDef(row.defs);
      if (!parsed) continue;
      mergedMap.set(lower, {
        word: normalizeDisplayWord(row.word),
        partOfSpeech: parsed.partOfSpeech,
        gloss: parsed.gloss,
        source: 'public',
      });
    }
    const merged = Array.from(mergedMap.values()).sort((a, b) =>
      a.word.localeCompare(b.word),
    );
    letterCache.set(key, merged);
    return merged;
  } catch {
    return localItems;
  }
}

export async function searchDictionarySuggestions(
  query: string,
  signal?: AbortSignal,
): Promise<DictionaryBrowseItem[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const cached = suggestionCache.get(q);
  if (cached) return cached;

  const localMatches = getLocalSuggestions(q, 6);
  if (q.length < 2 || IS_TEST_ENV || typeof fetch !== 'function') {
    return localMatches;
  }

  try {
    const data = await fetchJsonWithTimeout<Array<{ word?: string; defs?: string[] }>>(
      `${DATAMUSE_API_BASE}?sp=${encodeURIComponent(q)}*&md=dp&max=14`,
      signal,
    );
    const seen = new Set<string>(localMatches.map((m) => m.word.toLowerCase()));
    const combined: DictionaryBrowseItem[] = [...localMatches];
    for (const row of data) {
      if (typeof row.word !== 'string' || !CLEAN_WORD_RE.test(row.word)) continue;
      const lower = row.word.toLowerCase();
      if (seen.has(lower)) continue;
      const parsed = parseDatamuseDef(row.defs);
      if (!parsed) continue;
      seen.add(lower);
      combined.push({
        word: normalizeDisplayWord(row.word),
        partOfSpeech: parsed.partOfSpeech,
        gloss: parsed.gloss,
        source: 'public',
      });
      if (combined.length >= 10) break;
    }
    suggestionCache.set(q, combined);
    return combined;
  } catch {
    return localMatches;
  }
}

export async function fetchDictionaryEntry(
  rawWord: string,
  signal?: AbortSignal,
): Promise<DictionaryLookupResult> {
  hydrateSessionCache();
  const clean = rawWord.trim().toLowerCase();
  if (!clean || !/^[a-z][a-z\s'-]{0,40}$/i.test(clean)) {
    return {
      status: 'not_found',
      suggestions: getLocalSpellingSuggestions(clean),
      offline: false,
    };
  }

  const cached = entryCache.get(clean);
  if (cached) return { status: 'found', entry: cached };

  const local = LOCAL_BANK_MAP.get(clean);
  if (IS_TEST_ENV || typeof fetch !== 'function') {
    if (local) return { status: 'found', entry: buildEntryFromLocal(local) };
    return {
      status: 'not_found',
      suggestions: getLocalSpellingSuggestions(clean),
      offline: true,
    };
  }

  try {
    const raw = await fetchJsonWithTimeout<RawDictEntry[]>(
      `${DICT_API_BASE}/${encodeURIComponent(clean)}`,
      signal,
    );
    if (Array.isArray(raw) && raw.length > 0) {
      const merged = mergePublicAndLocal(raw, local);
      if (merged) {
        entryCache.set(clean, merged);
        persistSessionCache();
        return { status: 'found', entry: merged };
      }
    }
  } catch (err) {
    if (signal?.aborted) {
      throw err;
    }
    const status = (err as { status?: number })?.status;
    if (local) {
      return { status: 'found', entry: buildEntryFromLocal(local) };
    }
    if (status === 404) {
      const suggestions = await fetchSpellingSuggestions(clean, signal);
      return { status: 'not_found', suggestions, offline: false };
    }
    return {
      status: 'not_found',
      suggestions: getLocalSpellingSuggestions(clean),
      offline: true,
    };
  }

  if (local) return { status: 'found', entry: buildEntryFromLocal(local) };
  const suggestions = await fetchSpellingSuggestions(clean, signal);
  return { status: 'not_found', suggestions, offline: false };
}

async function fetchSpellingSuggestions(
  word: string,
  signal?: AbortSignal,
): Promise<string[]> {
  const localSuggestions = getLocalSpellingSuggestions(word, 4);
  if (IS_TEST_ENV || typeof fetch !== 'function') return localSuggestions;
  try {
    const data = await fetchJsonWithTimeout<Array<{ word?: string }>>(
      `${DATAMUSE_API_BASE}?sp=${encodeURIComponent(word)}&max=6`,
      signal,
    );
    const seen = new Set<string>([word.toLowerCase()]);
    const out: string[] = [];
    for (const row of data) {
      if (typeof row.word !== 'string' || !CLEAN_WORD_RE.test(row.word)) continue;
      const lower = row.word.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      out.push(normalizeDisplayWord(row.word));
      if (out.length >= 5) break;
    }
    return out.length > 0 ? out : localSuggestions;
  } catch {
    return localSuggestions;
  }
}

export function playWordPronunciation(
  word: string,
  audioUrl: string | undefined,
  callbacks: {
    onStart: () => void;
    onEnd: () => void;
  },
): () => void {
  let cancelled = false;
  let activeAudio: HTMLAudioElement | null = null;

  const fallbackSpeech = () => {
    if (cancelled) return;
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(word);
        utter.lang = 'en-US';
        utter.rate = 0.88;
        utter.onstart = () => {
          if (!cancelled) callbacks.onStart();
        };
        utter.onend = () => {
          if (!cancelled) callbacks.onEnd();
        };
        utter.onerror = () => {
          if (!cancelled) callbacks.onEnd();
        };
        window.speechSynthesis.speak(utter);
        return;
      }
    } catch {
      // Ignore synthesis errors.
    }
    callbacks.onEnd();
  };

  if (audioUrl && typeof Audio !== 'undefined') {
    try {
      const audio = new Audio(audioUrl);
      activeAudio = audio;
      callbacks.onStart();
      audio.onended = () => {
        if (!cancelled) callbacks.onEnd();
      };
      audio.onerror = () => {
        fallbackSpeech();
      };
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          fallbackSpeech();
        });
      }
    } catch {
      fallbackSpeech();
    }
  } else {
    fallbackSpeech();
  }

  return () => {
    cancelled = true;
    if (activeAudio) {
      try {
        activeAudio.pause();
        activeAudio.currentTime = 0;
      } catch {
        // Ignore audio cleanup errors.
      }
    }
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore synthesis cleanup errors.
    }
  };
}
