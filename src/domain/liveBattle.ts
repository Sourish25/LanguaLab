import {
  SPEAKING_BATTLE_QUESTIONS,
  WRITING_BATTLE_QUESTIONS,
} from '../data/liveBattleExtraQuestions';
import {
  LIFE_SKILL_SECTIONS,
  loadCustomLifeSkillsQuestions,
} from '../data/lifeSkills';
import { READING_BATTLE_PACKS } from '../data/liveBattlePassages';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ArenaFormat, BattleFeedEvent } from './battleGamification';
import type {
  AccessCredential,
  BattleSkill,
  Question,
  ReadingPassage,
} from '../types/domain';

export const BATTLE_SKILLS: readonly BattleSkill[] = [
  'vocabulary',
  'grammar',
  'reading',
  'listening',
  'writing',
  'speaking',
  'life-skills',
] as const;
export const BATTLE_QUESTION_COUNT = 5;
export const ONE_V_ONE_MAX_MS = 5 * 60 * 1000;
export const BLITZ_READING_PREVIEW_SEC = 15;

const BATTLE_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOMS_STORAGE_KEY = 'langualab:live-battle:rooms:v1';
const QUEUE_STORAGE_KEY = 'langualab:live-battle:queue:v1';
const BATTLE_CHANNEL_NAME = 'langualab:live-battle:v1';
const STALE_ROOM_MS = 20 * 60 * 1000;
const STALE_QUEUE_MS = 90 * 1000;

export interface BattlePlayerSnapshot {
  id: string;
  name: string;
  isBot?: boolean;
  answeredCount: number;
  correctCount: number;
  totalMs: number;
  answers: Array<-1 | 0 | 1 | 2 | 3>;
  finished: boolean;
  updatedAt: number;
}

export interface LiveBattleRematchState {
  hostReady?: boolean;
  guestReady?: boolean;
  hostSkill?: BattleSkill;
  guestSkill?: BattleSkill;
  requestedBy?: 'host' | 'guest';
  requestedAt?: number;
  declinedBy?: 'host' | 'guest';
  nextRoomCode?: string;
  nextSeed?: number;
  nextSkill?: BattleSkill;
}

export interface LiveBattleRoom {
  code: string;
  mode: 'code' | 'random';
  skill: BattleSkill;
  seed: number;
  status: 'waiting' | 'countdown' | 'active' | 'finished';
  createdAt: number;
  startedAt?: number;
  arenaFormat?: ArenaFormat;
  doubleStakes?: boolean;
  host: BattlePlayerSnapshot;
  guest?: BattlePlayerSnapshot;
  rematch?: LiveBattleRematchState;
  feed?: BattleFeedEvent[];
}

export interface RandomQueueEntry {
  roomCode: string;
  studentId: string;
  studentName: string;
  skill: BattleSkill;
  createdAt: number;
}

export interface BattlePacket {
  skill: BattleSkill;
  passage: ReadingPassage | null;
  questions: Question[];
}

export type BattleBroadcastEvent =
  | { type: 'room-updated'; room: LiveBattleRoom }
  | { type: 'queue-updated'; skill: BattleSkill };

export function battleSkillLabel(skill: BattleSkill): string {
  switch (skill) {
    case 'vocabulary': return 'Vocabulary';
    case 'grammar': return 'Grammar';
    case 'reading': return 'Reading';
    case 'listening': return 'Listening';
    case 'writing': return 'Writing';
    case 'speaking': return 'Speaking';
    case 'life-skills': return 'Life Skills';
  }
}

export function battleSkillBlurb(skill: BattleSkill): string {
  switch (skill) {
    case 'vocabulary': return '5 rapid-fire MCQ word precision duels.';
    case 'grammar': return '5 MCQ rounds on tense, syntax, and usage.';
    case 'reading': return '1 focused paragraph with 5 MCQ questions.';
    case 'listening': return '5 ear-training & comprehension MCQ rounds.';
    case 'writing': return '5 MCQs on email, essay, report & tone craft.';
    case 'speaking': return 'Speed Pronunciation game, Role Play, Debates & 2v2/3v3 GD.';
    case 'life-skills': return '5 scenario MCQs on leadership & decisions.';
  }
}

export function normalizeBattleCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

export function generateBattleCode(): string {
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    suffix += BATTLE_CODE_CHARS[Math.floor(Math.random() * BATTLE_CODE_CHARS.length)];
  }
  return `LL-${suffix}`;
}

export function createSeedNumber(): number {
  return Math.floor(Math.random() * 2_000_000_000) + 1;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(items: T[], seed: number): T[] {
  const copy = [...items];
  const rand = mulberry32(seed);
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Builds the exact 5-MCQ battle packet deterministically from `seed`
 * so two players sharing a room code always receive identical questions.
 */
export function buildLiveBattlePacket(
  skill: BattleSkill,
  bank: Question[],
  seed: number,
): BattlePacket {
  if (skill === 'reading') {
    // Prefer teacher/bank single-paragraph passages with >= 5 MCQs if present,
    // combined with our curated 1-paragraph / 5-MCQ Reading Battle packs.
    const bankByPassage = new Map<string, Question[]>();
    for (const q of bank) {
      if (q.skill !== 'reading' || !q.passageId || !q.passage) continue;
      if (q.passage.paragraphs.length !== 1) continue;
      const list = bankByPassage.get(q.passageId) ?? [];
      list.push(q);
      bankByPassage.set(q.passageId, list);
    }

    const candidates: Array<{ passage: ReadingPassage; questions: Question[] }> =
      READING_BATTLE_PACKS.map((pack) => ({
        passage: pack.passage,
        questions: [...pack.questions],
      }));

    for (const list of bankByPassage.values()) {
      if (list.length >= BATTLE_QUESTION_COUNT && list[0].passage) {
        candidates.push({
          passage: {
            ...list[0].passage,
            paragraphs: [list[0].passage.paragraphs[0]],
          },
          questions: list.slice(0, BATTLE_QUESTION_COUNT),
        });
      }
    }

    const chosen = candidates[Math.abs(seed) % candidates.length];
    return {
      skill: 'reading',
      passage: {
        ...chosen.passage,
        paragraphs: [chosen.passage.paragraphs[0]],
      },
      questions: chosen.questions.slice(0, BATTLE_QUESTION_COUNT),
    };
  }

  if (skill === 'writing') {
    const shuffled = seededShuffle(WRITING_BATTLE_QUESTIONS, seed);
    return {
      skill,
      passage: null,
      questions: shuffled.slice(0, BATTLE_QUESTION_COUNT),
    };
  }

  if (skill === 'speaking') {
    const shuffled = seededShuffle(SPEAKING_BATTLE_QUESTIONS, seed);
    return {
      skill,
      passage: null,
      questions: shuffled.slice(0, BATTLE_QUESTION_COUNT),
    };
  }

  if (skill === 'life-skills') {
    const converted: Question[] = [
      ...LIFE_SKILL_SECTIONS.flatMap((sec) =>
        sec.questions.map((q) => ({
          id: `ls-btl-${q.id}`,
          skill: 'grammar' as const,
          difficulty: 'medium' as const,
          topic: sec.label,
          prompt: `${q.scenario} ${q.prompt}`,
          options: q.options,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
          source: 'seed' as const,
          createdAt: '2026-01-01T00:00:00.000Z',
        })),
      ),
      ...loadCustomLifeSkillsQuestions()
        .filter((q) => q.source === 'clsl' || !q.teacherId)
        .map((q) => ({
          id: `ls-btl-${q.id}`,
          skill: 'grammar' as const,
          difficulty: q.difficulty,
          topic: LIFE_SKILL_SECTIONS.find((s) => s.id === q.sectionId)?.label ?? 'Life Skills',
          prompt: `${q.scenario} ${q.prompt}`,
          options: q.options,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
          source: 'seed' as const,
          createdAt: q.createdAt,
        })),
    ];
    const shuffled = seededShuffle(converted, seed);
    return {
      skill,
      passage: null,
      questions: shuffled.slice(0, BATTLE_QUESTION_COUNT),
    };
  }

  const eligible = bank.filter((q) => q.skill === skill);
  const shuffled = seededShuffle(eligible, seed);
  return {
    skill,
    passage: null,
    questions: shuffled.slice(0, BATTLE_QUESTION_COUNT),
  };
}

export function determineBattleOutcome(
  playerScore: number,
  opponentScore: number,
  _playerTotalMs: number,
  _opponentTotalMs: number,
): 'win' | 'loss' | 'draw' {
  if (playerScore > opponentScore) return 'win';
  if (playerScore < opponentScore) return 'loss';
  return 'draw';
}

const FALLBACK_RIVALS: Array<{ id: string; name: string }> = [
  { id: 'STU-00001-1-2', name: 'Riya Sharma' },
  { id: 'STU-00001-1-3', name: 'Aarav Patel' },
  { id: 'STU-00001-1-4', name: 'Kabir Mehta' },
  { id: 'STU-00001-1-5', name: 'Ananya Verma' },
];

export function pickRandomOpponent(
  accessIds: AccessCredential[],
  currentStudentId?: string,
): { id: string; name: string } {
  const pool = accessIds
    .filter((cred) => cred.role === 'student' && cred.id !== currentStudentId)
    .map((cred) => ({ id: cred.id, name: cred.label }));

  const source = pool.length > 0 ? pool : FALLBACK_RIVALS;
  return source[Math.floor(Math.random() * source.length)];
}

export interface SimulatedAnswerStep {
  delayMs: number;
  selectedIndex: 0 | 1 | 2 | 3;
  isCorrect: boolean;
}

/**
 * Generates realistic per-question timing & answer choices for a simulated
 * random student opponent when no second live browser tab is matched.
 */
export function buildSimulatedOpponentPlan(
  questions: Question[],
  seed: number,
): SimulatedAnswerStep[] {
  const rand = mulberry32(seed + 7919);
  const accuracyTarget = 0.52 + rand() * 0.34; // 52% - 86%
  return questions.map((q) => {
    const isCorrect = rand() < accuracyTarget;
    let selectedIndex: 0 | 1 | 2 | 3 = q.correctIndex;
    if (!isCorrect) {
      const wrongChoices = ([0, 1, 2, 3] as const).filter((i) => i !== q.correctIndex);
      selectedIndex = wrongChoices[Math.floor(rand() * wrongChoices.length)];
    }
    const baseMs = q.skill === 'reading' ? 6200 : 3800;
    const delayMs = Math.round(baseMs + rand() * 4800);
    return { delayMs, selectedIndex, isCorrect };
  });
}

function readJsonMap<T>(key: string): Record<string, T> {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, T>;
  } catch {
    return {};
  }
}

function writeJsonMap<T>(key: string, map: Record<string, T>): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors in restricted environments.
  }
}

export function loadLiveBattleRooms(): Record<string, LiveBattleRoom> {
  const now = Date.now();
  const raw = readJsonMap<LiveBattleRoom>(ROOMS_STORAGE_KEY);
  const clean: Record<string, LiveBattleRoom> = {};
  for (const [code, room] of Object.entries(raw)) {
    if (!room || typeof room.createdAt !== 'number') continue;
    if (now - room.createdAt > STALE_ROOM_MS) continue;
    clean[code] = room;
  }
  return clean;
}

const ROOM_STATUS_RANK: Record<LiveBattleRoom['status'], number> = {
  waiting: 0,
  countdown: 1,
  active: 2,
  finished: 3,
};

function mergePlayerSnapshot(
  a?: BattlePlayerSnapshot,
  b?: BattlePlayerSnapshot,
): BattlePlayerSnapshot | undefined {
  if (!a) return b;
  if (!b) return a;
  if (a.finished !== b.finished) {
    return a.finished ? a : b;
  }
  if (a.answeredCount !== b.answeredCount) {
    return a.answeredCount > b.answeredCount ? a : b;
  }
  return a.updatedAt >= b.updatedAt ? a : b;
}

function mergeRematchState(
  base?: LiveBattleRematchState,
  incoming?: LiveBattleRematchState,
): LiveBattleRematchState | undefined {
  if (!base && !incoming) return undefined;
  if (!base) return incoming;
  if (!incoming) return base;

  const baseReqAt = base.requestedAt ?? 0;
  const incReqAt = incoming.requestedAt ?? 0;

  // If one side explicitly declined or cancelled more recently, prefer the newer reset/decline state
  if (incoming.declinedBy && !base.declinedBy && incReqAt >= baseReqAt) {
    return incoming;
  }
  if (base.declinedBy && !incoming.declinedBy && baseReqAt > incReqAt) {
    return base;
  }

  // If one side cancelled (cleared both ready flags with a newer timestamp)
  const baseAnyReady = Boolean(base.hostReady || base.guestReady);
  const incAnyReady = Boolean(incoming.hostReady || incoming.guestReady);
  if (!incAnyReady && baseAnyReady && incReqAt > baseReqAt) {
    return incoming;
  }
  if (!baseAnyReady && incAnyReady && baseReqAt > incReqAt) {
    return base;
  }

  const hostReady = Boolean(base.hostReady || incoming.hostReady);
  const guestReady = Boolean(base.guestReady || incoming.guestReady);
  const hostSkill = incoming.hostSkill ?? base.hostSkill;
  const guestSkill = incoming.guestSkill ?? base.guestSkill;

  // Pick deterministic initiator (earliest requestedAt; host breaks ties)
  const pickBase =
    base.nextRoomCode && !incoming.nextRoomCode
      ? true
      : incoming.nextRoomCode && !base.nextRoomCode
        ? false
        : base.nextRoomCode && incoming.nextRoomCode
          ? base.requestedBy === 'host'
            ? true
            : incoming.requestedBy === 'host'
              ? false
              : base.nextRoomCode <= incoming.nextRoomCode
          : baseReqAt > 0 && (incReqAt === 0 || baseReqAt <= incReqAt);

  const primary = pickBase ? base : incoming;
  const secondary = pickBase ? incoming : base;

  return {
    ...(hostReady ? { hostReady: true } : {}),
    ...(guestReady ? { guestReady: true } : {}),
    ...(hostSkill ? { hostSkill } : {}),
    ...(guestSkill ? { guestSkill } : {}),
    ...(primary.requestedBy ?? secondary.requestedBy
      ? { requestedBy: primary.requestedBy ?? secondary.requestedBy }
      : {}),
    ...(primary.requestedAt ?? secondary.requestedAt
      ? { requestedAt: Math.max(baseReqAt, incReqAt) }
      : {}),
    ...(primary.nextRoomCode ?? secondary.nextRoomCode
      ? { nextRoomCode: primary.nextRoomCode ?? secondary.nextRoomCode }
      : {}),
    ...(primary.nextSeed ?? secondary.nextSeed
      ? { nextSeed: primary.nextSeed ?? secondary.nextSeed }
      : {}),
    ...(primary.nextSkill ?? secondary.nextSkill
      ? { nextSkill: primary.nextSkill ?? secondary.nextSkill }
      : {}),
  };
}

function mergeBattleFeed(
  base?: BattleFeedEvent[],
  incoming?: BattleFeedEvent[],
): BattleFeedEvent[] | undefined {
  if ((!base || base.length === 0) && (!incoming || incoming.length === 0)) return undefined;
  const map = new Map<string, BattleFeedEvent>();
  for (const item of base ?? []) {
    if (item?.id) map.set(item.id, item);
  }
  for (const item of incoming ?? []) {
    if (item?.id) map.set(item.id, item);
  }
  return Array.from(map.values())
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(-16);
}

/** Merges two snapshots of the same battle room monotonically so concurrent answers never clobber each other. */
export function mergeLiveBattleRooms(
  base: LiveBattleRoom | null | undefined,
  incoming: LiveBattleRoom,
): LiveBattleRoom {
  if (!base || base.code !== incoming.code) return incoming;
  const host = mergePlayerSnapshot(base.host, incoming.host) ?? incoming.host;
  const guest = mergePlayerSnapshot(base.guest, incoming.guest);
  const bothFinished = Boolean(host.finished && guest?.finished);
  const status: LiveBattleRoom['status'] = bothFinished
    ? 'finished'
    : ROOM_STATUS_RANK[incoming.status] >= ROOM_STATUS_RANK[base.status]
      ? incoming.status
      : base.status;
  const startedAt =
    typeof base.startedAt === 'number' && typeof incoming.startedAt === 'number'
      ? Math.min(base.startedAt, incoming.startedAt)
      : (incoming.startedAt ?? base.startedAt);
  const rematch = mergeRematchState(base.rematch, incoming.rematch);
  const arenaFormat = incoming.arenaFormat ?? base.arenaFormat;
  const doubleStakes =
    typeof incoming.doubleStakes === 'boolean' || typeof base.doubleStakes === 'boolean'
      ? Boolean(incoming.doubleStakes || base.doubleStakes)
      : undefined;
  const feed = mergeBattleFeed(base.feed, incoming.feed);
  return {
    ...incoming,
    status,
    ...(typeof startedAt === 'number' ? { startedAt } : {}),
    ...(arenaFormat ? { arenaFormat } : {}),
    ...(typeof doubleStakes === 'boolean' ? { doubleStakes } : {}),
    host,
    ...(guest ? { guest } : {}),
    ...(rematch ? { rematch } : {}),
    ...(feed ? { feed } : {}),
  };
}

export function saveLiveBattleRoom(
  room: LiveBattleRoom,
  options?: { isCreate?: boolean },
): void {
  const rooms = loadLiveBattleRooms();
  const merged = mergeLiveBattleRooms(rooms[room.code], room);
  rooms[merged.code] = merged;
  writeJsonMap(ROOMS_STORAGE_KEY, rooms);
  broadcastBattleEvent({ type: 'room-updated', room: merged });
  if (isSupabaseConfigured && supabase) {
    const nowIso = new Date().toISOString();
    const client = supabase;
    const writePromise = options?.isCreate
      ? client.from('live_battle_rooms').upsert(
          {
            code: merged.code,
            mode: merged.mode,
            skill: merged.skill,
            status: merged.status,
            host_access_id: merged.host.id,
            room_json: merged,
            updated_at: nowIso,
          },
          { onConflict: 'code' },
        )
      : client
          .from('live_battle_rooms')
          .update({
            status: merged.status,
            room_json: merged,
            updated_at: nowIso,
          })
          .eq('code', merged.code);
    void writePromise.then(
      ({ error }) => {
        if (error) {
          console.warn('[LiveBattle] Cloud room sync error:', error.message);
        }
      },
      (err: unknown) => {
        console.warn('[LiveBattle] Cloud room sync failed:', err);
      },
    );
  }
}

export function getLiveBattleRoom(rawCode: string): LiveBattleRoom | null {
  const code = normalizeBattleCode(rawCode);
  if (!code) return null;
  const rooms = loadLiveBattleRooms();
  return rooms[code] ?? null;
}

export async function fetchLiveBattleRoomFromCloud(
  rawCode: string,
  preferCloud = false,
): Promise<LiveBattleRoom | null> {
  const local = getLiveBattleRoom(rawCode);
  if (local && !preferCloud) return local;
  if (!isSupabaseConfigured || !supabase) return local;
  const code = normalizeBattleCode(rawCode);
  if (!code) return local;
  try {
    const { data, error } = await supabase
      .from('live_battle_rooms')
      .select('room_json, updated_at')
      .eq('code', code)
      .maybeSingle();
    if (error || !data?.room_json) return local;
    const remote = data.room_json as LiveBattleRoom;
    if (!remote || typeof remote.createdAt !== 'number') return local;
    if (Date.now() - remote.createdAt > STALE_ROOM_MS) return null;
    const merged = mergeLiveBattleRooms(local, remote);
    const rooms = loadLiveBattleRooms();
    rooms[merged.code] = merged;
    writeJsonMap(ROOMS_STORAGE_KEY, rooms);
    return merged;
  } catch {
    return local;
  }
}

export async function findRandomBattleRoomInCloud(
  skill: BattleSkill,
  excludePlayerId: string,
): Promise<LiveBattleRoom | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  const normalizedSelf = excludePlayerId.trim().toUpperCase().replace(/\s+/g, '');
  try {
    const cutoffIso = new Date(Date.now() - STALE_QUEUE_MS).toISOString();
    const { data, error } = await supabase
      .from('live_battle_rooms')
      .select('room_json, host_access_id')
      .eq('mode', 'random')
      .eq('skill', skill)
      .eq('status', 'waiting')
      .neq('host_access_id', normalizedSelf)
      .gte('updated_at', cutoffIso)
      .order('updated_at', { ascending: false })
      .limit(5);
    if (error || !Array.isArray(data)) return null;
    for (const row of data) {
      const candidate = row.room_json as (LiveBattleRoom & { kind?: string }) | undefined;
      if (!candidate || candidate.status !== 'waiting' || candidate.guest) continue;
      if (candidate.kind || candidate.code.startsWith('RP-') || candidate.code.startsWith('DB-')) continue;
      const hostNorm = candidate.host.id.trim().toUpperCase().replace(/\s+/g, '');
      if (hostNorm === normalizedSelf) continue;
      return candidate;
    }
    return null;
  } catch {
    return null;
  }
}

export function deleteLiveBattleRoom(rawCode: string): void {
  const code = normalizeBattleCode(rawCode);
  if (!code) return;
  const rooms = loadLiveBattleRooms();
  if (code in rooms) {
    delete rooms[code];
    writeJsonMap(ROOMS_STORAGE_KEY, rooms);
  }
  if (isSupabaseConfigured && supabase) {
    void supabase
      .from('live_battle_rooms')
      .delete()
      .eq('code', code)
      .then(() => undefined, () => undefined);
  }
}

export function loadRandomQueue(): RandomQueueEntry[] {
  const now = Date.now();
  try {
    const raw = window.localStorage.getItem(QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is RandomQueueEntry =>
        Boolean(entry) &&
        typeof entry.roomCode === 'string' &&
        typeof entry.createdAt === 'number' &&
        now - entry.createdAt <= STALE_QUEUE_MS,
    );
  } catch {
    return [];
  }
}

export function saveRandomQueue(entries: RandomQueueEntry[]): void {
  try {
    window.localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage errors.
  }
}

export function dequeueRandomEntry(roomCode: string): void {
  const next = loadRandomQueue().filter((entry) => entry.roomCode !== roomCode);
  saveRandomQueue(next);
}

export function broadcastBattleEvent(event: BattleBroadcastEvent): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(BATTLE_CHANNEL_NAME);
      ch.postMessage(event);
      ch.close();
    }
  } catch {
    // Ignore broadcast failures.
  }
}

export function subscribeToBattleEvents(
  onEvent: (event: BattleBroadcastEvent) => void,
): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === ROOMS_STORAGE_KEY && event.newValue) {
      const rooms = loadLiveBattleRooms();
      for (const room of Object.values(rooms)) {
        onEvent({ type: 'room-updated', room });
      }
    }
  };
  window.addEventListener('storage', handleStorage);

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(BATTLE_CHANNEL_NAME);
      channel.onmessage = (msg: MessageEvent<BattleBroadcastEvent>) => {
        if (msg.data && typeof msg.data.type === 'string') {
          onEvent(msg.data);
        }
      };
    } catch {
      channel = null;
    }
  }

  let realtimeChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  if (isSupabaseConfigured && supabase) {
    try {
      const client = supabase;
      realtimeChannel = client
        .channel(`langualab-battle-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'live_battle_rooms' },
          (payload) => {
            if (payload.eventType === 'DELETE') return;
            const row = payload.new as { room_json?: LiveBattleRoom } | null;
            const incoming = row?.room_json;
            if (incoming && typeof incoming.code === 'string') {
              const rooms = loadLiveBattleRooms();
              const merged = mergeLiveBattleRooms(rooms[incoming.code], incoming);
              rooms[merged.code] = merged;
              writeJsonMap(ROOMS_STORAGE_KEY, rooms);
              onEvent({ type: 'room-updated', room: merged });
            }
          },
        )
        .subscribe();
    } catch {
      realtimeChannel = null;
    }
  }

  return () => {
    window.removeEventListener('storage', handleStorage);
    channel?.close();
    if (realtimeChannel && supabase) {
      void supabase.removeChannel(realtimeChannel);
    }
  };
}
