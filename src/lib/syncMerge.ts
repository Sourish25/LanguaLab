import { normalizeAccessId } from '../domain/accessIds';
import { DIFFICULTY_WEIGHT } from '../domain/levels';
import type {
  AccessCredential,
  ActiveSkill,
  Assignment,
  InstituteRecord,
  LanguaLabState,
  LiveArenaSessionRecord,
  LiveBattleRecord,
  MistakeRecord,
  ProgressionDeadline,
  Question,
  ReminderSettings,
  SkillProgressRecord,
  SpeakingAttempt,
  SpeakingParagraph,
  StudentTeacherMessage,
  StudyLink,
  TestAttempt,
  TopicMaterial,
  WritingPrompt,
  WritingSubmission,
} from '../types/domain';

export type TombstoneCollection =
  | 'bank'
  | 'assignments'
  | 'accessIds'
  | 'writingPrompts'
  | 'speakingParagraphs'
  | 'teacherMessages'
  | 'progressionDeadlines';

export type WorkspaceTombstones = Partial<Record<TombstoneCollection, string[]>>;

export interface WorkspaceSnapshotMeta {
  version: number;
  tombstones?: WorkspaceTombstones;
  updatedAt?: string;
}

export interface WorkspaceSnapshotEnvelope {
  state: LanguaLabState;
  meta: WorkspaceSnapshotMeta;
}

export interface MergeWorkspaceOptions {
  deletedIds?: WorkspaceTombstones;
  base?: LanguaLabState;
}

export const TOMBSTONE_COLLECTIONS: readonly TombstoneCollection[] = [
  'bank',
  'assignments',
  'accessIds',
  'writingPrompts',
  'speakingParagraphs',
  'teacherMessages',
  'progressionDeadlines',
];

export const MAX_TOMBSTONES_PER_COLLECTION = 500;

function normalizeEntityId(collection: TombstoneCollection, id: string): string {
  const trimmed = id.trim();
  return collection === 'accessIds' ? normalizeAccessId(trimmed) : trimmed;
}

function parseIsoMs(value?: string): number {
  if (!value || typeof value !== 'string') return 0;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

function stableEquals(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return false;
  }
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

function uniqueStrings(lists: ReadonlyArray<ReadonlyArray<string> | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of lists) {
    if (!list) continue;
    for (const raw of list) {
      if (typeof raw !== 'string' || raw.length === 0) continue;
      if (seen.has(raw)) continue;
      seen.add(raw);
      out.push(raw);
    }
  }
  return out;
}

function capList(ids: string[]): string[] {
  if (ids.length <= MAX_TOMBSTONES_PER_COLLECTION) return ids;
  return ids.slice(ids.length - MAX_TOMBSTONES_PER_COLLECTION);
}

export function normalizeTombstones(tombstones?: WorkspaceTombstones): WorkspaceTombstones {
  const out: WorkspaceTombstones = {};
  if (!tombstones || typeof tombstones !== 'object') return out;
  for (const key of TOMBSTONE_COLLECTIONS) {
    const rawList = tombstones[key];
    if (!Array.isArray(rawList) || rawList.length === 0) continue;
    const seen = new Set<string>();
    const normalized: string[] = [];
    for (const raw of rawList) {
      if (typeof raw !== 'string') continue;
      const clean = normalizeEntityId(key, raw);
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      normalized.push(clean);
    }
    if (normalized.length > 0) {
      out[key] = capList(normalized);
    }
  }
  return out;
}

export function mergeTombstones(
  a?: WorkspaceTombstones,
  b?: WorkspaceTombstones,
): WorkspaceTombstones {
  const out: WorkspaceTombstones = {};
  for (const key of TOMBSTONE_COLLECTIONS) {
    const listA = Array.isArray(a?.[key]) ? a![key]! : [];
    const listB = Array.isArray(b?.[key]) ? b![key]! : [];
    if (listA.length === 0 && listB.length === 0) continue;
    const seen = new Set<string>();
    const merged: string[] = [];
    for (const raw of [...listA, ...listB]) {
      if (typeof raw !== 'string') continue;
      const clean = normalizeEntityId(key, raw);
      if (!clean) continue;
      if (seen.has(clean)) {
        // Move to tail so recent deletions stay inside the retention cap.
        const idx = merged.indexOf(clean);
        if (idx >= 0) merged.splice(idx, 1);
      }
      seen.add(clean);
      merged.push(clean);
    }
    if (merged.length > 0) {
      out[key] = capList(merged);
    }
  }
  return out;
}

export function subtractTombstones(
  source?: WorkspaceTombstones,
  remove?: WorkspaceTombstones,
): WorkspaceTombstones {
  const out: WorkspaceTombstones = {};
  if (!source) return out;
  for (const key of TOMBSTONE_COLLECTIONS) {
    const list = source[key];
    if (!Array.isArray(list) || list.length === 0) continue;
    const removedSet = new Set(
      (remove?.[key] ?? [])
        .filter((id): id is string => typeof id === 'string')
        .map((id) => normalizeEntityId(key, id))
        .filter(Boolean),
    );
    const kept = list
      .filter((id): id is string => typeof id === 'string')
      .map((id) => normalizeEntityId(key, id))
      .filter((id) => id.length > 0 && !removedSet.has(id));
    if (kept.length > 0) {
      out[key] = capList(uniqueStrings([kept]));
    }
  }
  return out;
}

export function stripWorkspaceSecrets(state: LanguaLabState): LanguaLabState {
  return {
    ...state,
    accessIds: state.accessIds.map((cred) => ({
      ...cred,
      passwordHash: '',
    })),
  };
}

function getCollectionIds(state: LanguaLabState, key: TombstoneCollection): string[] {
  switch (key) {
    case 'bank':
      return (state.bank ?? []).map((item) => item.id);
    case 'assignments':
      return (state.assignments ?? []).map((item) => item.id);
    case 'accessIds':
      return (state.accessIds ?? []).map((item) => normalizeAccessId(item.id));
    case 'writingPrompts':
      return (state.writingPrompts ?? []).map((item) => item.id);
    case 'speakingParagraphs':
      return (state.speakingParagraphs ?? []).map((item) => item.id);
    case 'teacherMessages':
      return (state.teacherMessages ?? []).map((item) => item.id);
    case 'progressionDeadlines':
      return (state.progressionDeadlines ?? []).map((item) => item.id);
  }
}

export function diffDeletedWorkspaceIds(
  prev: LanguaLabState,
  next: LanguaLabState,
): WorkspaceTombstones {
  const out: WorkspaceTombstones = {};
  for (const key of TOMBSTONE_COLLECTIONS) {
    const nextSet = new Set(getCollectionIds(next, key));
    const removed: string[] = [];
    const seen = new Set<string>();
    for (const id of getCollectionIds(prev, key)) {
      if (!id || nextSet.has(id) || seen.has(id)) continue;
      seen.add(id);
      removed.push(id);
    }
    if (removed.length > 0) {
      out[key] = capList(removed);
    }
  }
  return out;
}

export function diffAddedWorkspaceIds(
  prev: LanguaLabState,
  next: LanguaLabState,
): WorkspaceTombstones {
  const out: WorkspaceTombstones = {};
  for (const key of TOMBSTONE_COLLECTIONS) {
    const prevSet = new Set(getCollectionIds(prev, key));
    const added: string[] = [];
    const seen = new Set<string>();
    for (const id of getCollectionIds(next, key)) {
      if (!id || prevSet.has(id) || seen.has(id)) continue;
      seen.add(id);
      added.push(id);
    }
    if (added.length > 0) {
      out[key] = capList(added);
    }
  }
  return out;
}

export function unpackWorkspaceSnapshot(raw: unknown): {
  state: Partial<LanguaLabState> | null;
  meta: WorkspaceSnapshotMeta;
} {
  if (!raw || typeof raw !== 'object') {
    return { state: null, meta: { version: 0 } };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.state && typeof obj.state === 'object' && !Array.isArray(obj.state)) {
    const rawMeta =
      obj.meta && typeof obj.meta === 'object' ? (obj.meta as Record<string, unknown>) : {};
    const version =
      typeof rawMeta.version === 'number' && Number.isFinite(rawMeta.version) && rawMeta.version >= 0
        ? Math.floor(rawMeta.version)
        : 0;
    const tombstones = normalizeTombstones(rawMeta.tombstones as WorkspaceTombstones | undefined);
    const updatedAt = typeof rawMeta.updatedAt === 'string' ? rawMeta.updatedAt : undefined;
    return {
      state: obj.state as Partial<LanguaLabState>,
      meta: {
        version,
        ...(Object.keys(tombstones).length > 0 ? { tombstones } : {}),
        ...(updatedAt ? { updatedAt } : {}),
      },
    };
  }
  // Backward-compatible with raw LanguaLabState stored directly in state_json.
  return {
    state: raw as Partial<LanguaLabState>,
    meta: { version: 0 },
  };
}

export function packWorkspaceSnapshotEnvelope(
  state: LanguaLabState,
  meta: WorkspaceSnapshotMeta,
): WorkspaceSnapshotEnvelope {
  const tombstones = normalizeTombstones(meta.tombstones);
  return {
    state: stripWorkspaceSecrets(state),
    meta: {
      version:
        typeof meta.version === 'number' && Number.isFinite(meta.version) && meta.version >= 0
          ? Math.floor(meta.version)
          : 1,
      ...(Object.keys(tombstones).length > 0 ? { tombstones } : {}),
      ...(meta.updatedAt ? { updatedAt: meta.updatedAt } : {}),
    },
  };
}

function makeTombstoneSet(
  tombstones: WorkspaceTombstones | undefined,
  key: TombstoneCollection,
): Set<string> {
  const set = new Set<string>();
  const list = tombstones?.[key];
  if (!Array.isArray(list)) return set;
  for (const id of list) {
    if (typeof id !== 'string') continue;
    const norm = normalizeEntityId(key, id);
    if (norm) set.add(norm);
  }
  return set;
}

function pickByBaseTie<T>(local: T, remote: T, base?: T): T | null {
  if (!base) return null;
  const localChanged = !stableEquals(local, base);
  const remoteChanged = !stableEquals(remote, base);
  if (localChanged && !remoteChanged) return local;
  if (remoteChanged && !localChanged) return remote;
  return null;
}

function isPlaceholderCredentialLabel(label: string, id: string): boolean {
  const trimmed = label.trim();
  if (!trimmed) return true;
  const upper = trimmed.toUpperCase();
  if (upper === normalizeAccessId(id)) return true;
  if (/^Student\s+\d+(?:-\d+)+$/i.test(trimmed)) return true;
  if (/^Teacher\s+\d+(?:-\d+)+$/i.test(trimmed)) return true;
  return false;
}

function pickAccessLabel(
  local: AccessCredential,
  remote: AccessCredential,
  base?: AccessCredential,
): string {
  const localLabel = (local.label ?? '').trim();
  const remoteLabel = (remote.label ?? '').trim();

  if (!localLabel && remoteLabel) return remoteLabel;
  if (!remoteLabel && localLabel) return localLabel;
  if (!localLabel && !remoteLabel) return normalizeAccessId(remote.id || local.id);
  if (localLabel === remoteLabel) return remoteLabel;

  if (base) {
    const baseLabel = (base.label ?? '').trim();
    const localChanged = localLabel !== baseLabel;
    const remoteChanged = remoteLabel !== baseLabel;
    if (localChanged && !remoteChanged) return localLabel;
    if (remoteChanged && !localChanged) return remoteLabel;
  }

  const localIsPlaceholder = isPlaceholderCredentialLabel(localLabel, local.id);
  const remoteIsPlaceholder = isPlaceholderCredentialLabel(remoteLabel, remote.id);
  if (localIsPlaceholder && !remoteIsPlaceholder) return remoteLabel;
  if (remoteIsPlaceholder && !localIsPlaceholder) return localLabel;

  // Prefer remote on ambiguous conflict so a stale offline snapshot never clobbers a synced rename.
  return remoteLabel;
}

function mergeAccessIds(
  localList: readonly AccessCredential[],
  remoteList: readonly AccessCredential[],
  deletedIds: Set<string>,
  baseList?: readonly AccessCredential[],
): AccessCredential[] {
  const baseById = new Map<string, AccessCredential>();
  for (const item of baseList ?? []) {
    baseById.set(normalizeAccessId(item.id), item);
  }
  const merged = new Map<string, AccessCredential>();
  const order: string[] = [];

  const register = (item: AccessCredential) => {
    const id = normalizeAccessId(item.id);
    if (!id || deletedIds.has(id)) return;
    if (!merged.has(id)) {
      order.push(id);
      merged.set(id, { ...item, id, passwordHash: '' });
      return;
    }
    const existing = merged.get(id)!;
    const base = baseById.get(id);
    const createdLocal = parseIsoMs(item.createdAt);
    const createdRemote = parseIsoMs(existing.createdAt);
    const seatLimit =
      item.studentSeatLimit !== undefined || existing.studentSeatLimit !== undefined
        ? Math.max(item.studentSeatLimit ?? 0, existing.studentSeatLimit ?? 0)
        : undefined;
    const studentCode = item.studentCode || existing.studentCode;
    const assignedTeacherId = item.assignedTeacherId || existing.assignedTeacherId;
    const defaultHandle = item.defaultHandle || existing.defaultHandle;

    merged.set(id, {
      id,
      role: existing.role || item.role,
      instituteId: existing.instituteId || item.instituteId,
      teacherCode: existing.teacherCode || item.teacherCode,
      ...(studentCode ? { studentCode } : {}),
      ...(assignedTeacherId ? { assignedTeacherId } : {}),
      ...(seatLimit !== undefined ? { studentSeatLimit: seatLimit } : {}),
      label: pickAccessLabel(item, existing, base),
      passwordHash: '',
      ...(defaultHandle ? { defaultHandle } : {}),
      ...(existing.isDemo || item.isDemo ? { isDemo: true } : {}),
      createdAt:
        createdLocal > createdRemote ? item.createdAt : existing.createdAt || item.createdAt,
    });
  };

  // Seed remote first so label tie-breaks favor remote while never losing local additions.
  for (const item of remoteList) register(item);
  for (const item of localList) register(item);

  return order.map((id) => merged.get(id)!);
}

function mergeInstitutes(
  localList: readonly InstituteRecord[] | undefined,
  remoteList: readonly InstituteRecord[] | undefined,
): InstituteRecord[] {
  const map = new Map<string, InstituteRecord>();
  const order: string[] = [];

  const register = (inst: InstituteRecord) => {
    const id = inst.id.trim().toUpperCase();
    if (!id) return;
    const prev = map.get(id);
    if (!prev) {
      order.push(id);
      map.set(id, { ...inst, id });
      return;
    }
    const prevName = prev.name.trim();
    const nextName = inst.name.trim();
    const pickName =
      prevName && !nextName
        ? prevName
        : nextName && !prevName
          ? nextName
          : parseIsoMs(inst.createdAt) > parseIsoMs(prev.createdAt)
            ? nextName
            : prevName;
    map.set(id, {
      id,
      name: pickName || id,
      purchasedTeacherSeats: Math.max(prev.purchasedTeacherSeats, inst.purchasedTeacherSeats),
      purchasedStudentSeats: Math.max(prev.purchasedStudentSeats, inst.purchasedStudentSeats),
      createdAt:
        parseIsoMs(prev.createdAt) <= parseIsoMs(inst.createdAt) && prev.createdAt
          ? prev.createdAt
          : inst.createdAt || prev.createdAt,
    });
  };

  for (const inst of remoteList ?? []) register(inst);
  for (const inst of localList ?? []) register(inst);
  return order.map((id) => map.get(id)!);
}

function mergeStudyLinks(
  a?: readonly StudyLink[],
  b?: readonly StudyLink[],
): StudyLink[] {
  const seen = new Set<string>();
  const out: StudyLink[] = [];
  for (const link of [...(a ?? []), ...(b ?? [])]) {
    const key = link.url.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(link);
  }
  return out;
}

function mergeTopicMaterials(
  localList: readonly TopicMaterial[],
  remoteList: readonly TopicMaterial[],
): TopicMaterial[] {
  const map = new Map<string, TopicMaterial>();
  const order: string[] = [];

  const register = (mat: TopicMaterial) => {
    const key = mat.topic.trim().toLowerCase();
    if (!key) return;
    const prev = map.get(key);
    if (!prev) {
      order.push(key);
      map.set(key, { ...mat, links: [...(mat.links ?? [])] });
      return;
    }
    const prevMs = parseIsoMs(prev.updatedAt);
    const nextMs = parseIsoMs(mat.updatedAt);
    if (nextMs > prevMs) {
      map.set(key, {
        ...mat,
        summary: mat.summary.trim() ? mat.summary : prev.summary,
        ...(mat.studyNotes?.trim() || prev.studyNotes?.trim()
          ? { studyNotes: mat.studyNotes?.trim() ? mat.studyNotes : prev.studyNotes }
          : {}),
        links: mat.links?.length ? [...mat.links] : [...(prev.links ?? [])],
      });
    } else if (nextMs === prevMs) {
      map.set(key, {
        ...prev,
        summary: prev.summary.trim() ? prev.summary : mat.summary,
        ...(prev.studyNotes?.trim() || mat.studyNotes?.trim()
          ? { studyNotes: prev.studyNotes?.trim() ? prev.studyNotes : mat.studyNotes }
          : {}),
        links: mergeStudyLinks(prev.links, mat.links),
      });
    }
  };

  for (const mat of remoteList) register(mat);
  for (const mat of localList) register(mat);
  return order.map((key) => map.get(key)!);
}

function mergeQuestions(
  localList: readonly Question[],
  remoteList: readonly Question[],
  deletedIds: Set<string>,
  baseList?: readonly Question[],
): Question[] {
  const baseById = new Map((baseList ?? []).map((q) => [q.id, q]));
  const map = new Map<string, Question>();
  const order: string[] = [];

  for (const q of [...localList, ...remoteList]) {
    if (!q.id || deletedIds.has(q.id)) continue;
    if (!map.has(q.id)) order.push(q.id);
    if (!map.has(q.id)) map.set(q.id, q);
  }

  const localById = new Map(localList.map((q) => [q.id, q]));
  const remoteById = new Map(remoteList.map((q) => [q.id, q]));

  return order.map((id) => {
    const local = localById.get(id);
    const remote = remoteById.get(id);
    if (!local) return remote!;
    if (!remote) return local;

    const localMs = parseIsoMs(local.createdAt);
    const remoteMs = parseIsoMs(remote.createdAt);
    let chosen: Question;
    if (localMs > remoteMs) {
      chosen = local;
    } else if (remoteMs > localMs) {
      chosen = remote;
    } else {
      chosen = pickByBaseTie(local, remote, baseById.get(id)) ?? local;
    }
    const other = chosen === local ? remote : local;
    return {
      ...chosen,
      ...(chosen.topic?.trim() || other.topic?.trim()
        ? { topic: chosen.topic?.trim() ? chosen.topic : other.topic }
        : {}),
      ...(chosen.studyNote?.trim() || other.studyNote?.trim()
        ? { studyNote: chosen.studyNote?.trim() ? chosen.studyNote : other.studyNote }
        : {}),
      ...(chosen.topicLinks?.length || other.topicLinks?.length
        ? { topicLinks: mergeStudyLinks(chosen.topicLinks, other.topicLinks) }
        : {}),
      ...(chosen.youtube || other.youtube ? { youtube: chosen.youtube ?? other.youtube } : {}),
      ...(chosen.passage || other.passage ? { passage: chosen.passage ?? other.passage } : {}),
    };
  });
}

function mergeAssignments(
  localList: readonly Assignment[],
  remoteList: readonly Assignment[],
  deletedIds: Set<string>,
  baseList?: readonly Assignment[],
): Assignment[] {
  const baseById = new Map((baseList ?? []).map((a) => [a.id, a]));
  const localById = new Map(localList.map((a) => [a.id, a]));
  const remoteById = new Map(remoteList.map((a) => [a.id, a]));
  const order: string[] = [];
  const seen = new Set<string>();

  for (const a of [...localList, ...remoteList]) {
    if (!a.id || deletedIds.has(a.id) || seen.has(a.id)) continue;
    seen.add(a.id);
    order.push(a.id);
  }

  return order
    .map((id) => {
      const local = localById.get(id);
      const remote = remoteById.get(id);
      if (!local) return remote!;
      if (!remote) return local;

      const localMs = parseIsoMs(local.createdAt);
      const remoteMs = parseIsoMs(remote.createdAt);
      if (localMs > remoteMs) return local;
      if (remoteMs > localMs) return remote;
      const baseWinner = pickByBaseTie(local, remote, baseById.get(id));
      if (baseWinner) return baseWinner;
      return local;
    })
    .sort((a, b) => parseIsoMs(b.createdAt) - parseIsoMs(a.createdAt));
}

function mergeMistakes(
  localList: readonly MistakeRecord[],
  remoteList: readonly MistakeRecord[],
): MistakeRecord[] {
  const localById = new Map(localList.map((m) => [m.id, m]));
  const remoteById = new Map(remoteList.map((m) => [m.id, m]));
  const order: string[] = [];
  const seen = new Set<string>();

  for (const m of [...localList, ...remoteList]) {
    if (!m.id || seen.has(m.id)) continue;
    seen.add(m.id);
    order.push(m.id);
  }

  return order.map((id) => {
    const local = localById.get(id);
    const remote = remoteById.get(id);
    if (!local) return remote!;
    if (!remote) return local;

    const localMs = parseIsoMs(local.updatedAt);
    const remoteMs = parseIsoMs(remote.updatedAt);
    let primary: MistakeRecord;
    let secondary: MistakeRecord;

    if (local.status === 'cleared' && remote.status !== 'cleared') {
      primary = local;
      secondary = remote;
    } else if (remote.status === 'cleared' && local.status !== 'cleared') {
      primary = remote;
      secondary = local;
    } else if (local.status === 'cleared' && remote.status === 'cleared') {
      const localClearMs = parseIsoMs(local.clearedAt) || localMs;
      const remoteClearMs = parseIsoMs(remote.clearedAt) || remoteMs;
      primary = localClearMs >= remoteClearMs ? local : remote;
      secondary = primary === local ? remote : local;
    } else {
      primary = localMs >= remoteMs ? local : remote;
      secondary = primary === local ? remote : local;
    }

    const wrongSelections = uniqueStrings([
      primary.wrongSelections?.map(String),
      secondary.wrongSelections?.map(String),
    ]).map((n) => Number(n) as -1 | 0 | 1 | 2 | 3);

    return {
      ...primary,
      attemptCount: Math.max(local.attemptCount, remote.attemptCount),
      ...(wrongSelections.length > 0 ? { wrongSelections } : {}),
      ...(primary.topic?.trim() || secondary.topic?.trim()
        ? { topic: primary.topic?.trim() ? primary.topic : secondary.topic }
        : {}),
      ...(primary.studyNote?.trim() || secondary.studyNote?.trim()
        ? { studyNote: primary.studyNote?.trim() ? primary.studyNote : secondary.studyNote }
        : {}),
      ...(primary.topicLinks?.length || secondary.topicLinks?.length
        ? { topicLinks: mergeStudyLinks(primary.topicLinks, secondary.topicLinks) }
        : {}),
      ...(primary.youtube || secondary.youtube ? { youtube: primary.youtube ?? secondary.youtube } : {}),
      ...(primary.passage || secondary.passage ? { passage: primary.passage ?? secondary.passage } : {}),
      ...(primary.status === 'cleared'
        ? { clearedAt: primary.clearedAt ?? secondary.clearedAt ?? primary.updatedAt }
        : {}),
    };
  });
}

function mergeAttempts(
  localList: readonly TestAttempt[],
  remoteList: readonly TestAttempt[],
): TestAttempt[] {
  const localById = new Map(localList.map((a) => [a.id, a]));
  const remoteById = new Map(remoteList.map((a) => [a.id, a]));
  const order: string[] = [];
  const seen = new Set<string>();

  for (const a of [...remoteList, ...localList]) {
    if (!a.id || seen.has(a.id)) continue;
    seen.add(a.id);
    order.push(a.id);
  }

  return order
    .map((id) => {
      const local = localById.get(id);
      const remote = remoteById.get(id);
      if (!local) return remote!;
      if (!remote) return local;
      const localMs = parseIsoMs(local.completedAt);
      const remoteMs = parseIsoMs(remote.completedAt);
      const primary = localMs >= remoteMs ? local : remote;
      const secondary = primary === local ? remote : local;
      const flags = uniqueStrings([primary.integrityFlags, secondary.integrityFlags]);
      return {
        ...primary,
        ...(primary.questionDetails?.length
          ? { questionDetails: primary.questionDetails }
          : secondary.questionDetails?.length
            ? { questionDetails: secondary.questionDetails }
            : {}),
        ...(flags.length > 0 ? { integrityFlags: flags } : {}),
      };
    })
    .sort((a, b) => parseIsoMs(a.completedAt) - parseIsoMs(b.completedAt));
}

function mergeTeacherMessages(
  localList: readonly StudentTeacherMessage[],
  remoteList: readonly StudentTeacherMessage[],
  deletedIds: Set<string>,
): StudentTeacherMessage[] {
  const localById = new Map(localList.map((m) => [m.id, m]));
  const remoteById = new Map(remoteList.map((m) => [m.id, m]));
  const order: string[] = [];
  const seen = new Set<string>();

  for (const m of [...localList, ...remoteList]) {
    if (!m.id || deletedIds.has(m.id) || seen.has(m.id)) continue;
    seen.add(m.id);
    order.push(m.id);
  }

  return order
    .map((id) => {
      const local = localById.get(id);
      const remote = remoteById.get(id);
      if (!local) return remote!;
      if (!remote) return local;

      const localReadMs = parseIsoMs(local.readAt);
      const remoteReadMs = parseIsoMs(remote.readAt);
      let readAt: string | undefined;
      if (local.readAt && remote.readAt) {
        readAt = localReadMs <= remoteReadMs ? local.readAt : remote.readAt;
      } else {
        readAt = local.readAt ?? remote.readAt;
      }
      const primary = parseIsoMs(local.createdAt) >= parseIsoMs(remote.createdAt) ? local : remote;
      return {
        ...primary,
        ...(readAt ? { readAt } : {}),
      };
    })
    .sort((a, b) => parseIsoMs(b.createdAt) - parseIsoMs(a.createdAt));
}

function mergeByCreatedAtWithTombstones<T extends { id: string; createdAt: string }>(
  localList: readonly T[],
  remoteList: readonly T[],
  deletedIds: Set<string>,
  baseList?: readonly T[],
): T[] {
  const baseById = new Map((baseList ?? []).map((item) => [item.id, item]));
  const localById = new Map(localList.map((item) => [item.id, item]));
  const remoteById = new Map(remoteList.map((item) => [item.id, item]));
  const order: string[] = [];
  const seen = new Set<string>();

  for (const item of [...localList, ...remoteList]) {
    if (!item.id || deletedIds.has(item.id) || seen.has(item.id)) continue;
    seen.add(item.id);
    order.push(item.id);
  }

  return order
    .map((id) => {
      const local = localById.get(id);
      const remote = remoteById.get(id);
      if (!local) return remote!;
      if (!remote) return local;
      const localMs = parseIsoMs(local.createdAt);
      const remoteMs = parseIsoMs(remote.createdAt);
      if (localMs > remoteMs) return local;
      if (remoteMs > localMs) return remote;
      return pickByBaseTie(local, remote, baseById.get(id)) ?? local;
    })
    .sort((a, b) => parseIsoMs(b.createdAt) - parseIsoMs(a.createdAt));
}

function mergeWritingSubmissions(
  localList: readonly WritingSubmission[],
  remoteList: readonly WritingSubmission[],
): WritingSubmission[] {
  const localById = new Map(localList.map((s) => [s.id, s]));
  const remoteById = new Map(remoteList.map((s) => [s.id, s]));
  const order: string[] = [];
  const seen = new Set<string>();

  for (const s of [...localList, ...remoteList]) {
    if (!s.id || seen.has(s.id)) continue;
    seen.add(s.id);
    order.push(s.id);
  }

  return order
    .map((id) => {
      const local = localById.get(id);
      const remote = remoteById.get(id);
      if (!local) return remote!;
      if (!remote) return local;

      const localRev = Boolean(local.reviewedAt);
      const remoteRev = Boolean(remote.reviewedAt);
      let primary: WritingSubmission;
      let secondary: WritingSubmission;

      if (localRev && !remoteRev) {
        primary = local;
        secondary = remote;
      } else if (remoteRev && !localRev) {
        primary = remote;
        secondary = local;
      } else if (localRev && remoteRev) {
        primary = parseIsoMs(local.reviewedAt) >= parseIsoMs(remote.reviewedAt) ? local : remote;
        secondary = primary === local ? remote : local;
      } else {
        primary = parseIsoMs(local.submittedAt) >= parseIsoMs(remote.submittedAt) ? local : remote;
        secondary = primary === local ? remote : local;
      }

      const localAi = local.aiFeedback;
      const remoteAi = remote.aiFeedback;
      const aiFeedback =
        localAi && remoteAi
          ? parseIsoMs(localAi.checkedAt) >= parseIsoMs(remoteAi.checkedAt)
            ? localAi
            : remoteAi
          : localAi ?? remoteAi;
      const aiScore =
        aiFeedback?.overallScore ?? primary.aiScore ?? secondary.aiScore;

      return {
        ...primary,
        ...(primary.teacherFeedback?.trim() || secondary.teacherFeedback?.trim()
          ? {
              teacherFeedback: primary.teacherFeedback?.trim()
                ? primary.teacherFeedback
                : secondary.teacherFeedback,
            }
          : {}),
        ...(aiFeedback ? { aiFeedback } : {}),
        ...(aiScore !== undefined ? { aiScore } : {}),
        ...(primary.authorship || secondary.authorship
          ? { authorship: primary.authorship ?? secondary.authorship }
          : {}),
      };
    })
    .sort((a, b) => parseIsoMs(b.submittedAt) - parseIsoMs(a.submittedAt));
}

function mergeSpeakingAttempts(
  localList: readonly SpeakingAttempt[],
  remoteList: readonly SpeakingAttempt[],
): SpeakingAttempt[] {
  const localById = new Map(localList.map((a) => [a.id, a]));
  const remoteById = new Map(remoteList.map((a) => [a.id, a]));
  const order: string[] = [];
  const seen = new Set<string>();

  for (const a of [...localList, ...remoteList]) {
    if (!a.id || seen.has(a.id)) continue;
    seen.add(a.id);
    order.push(a.id);
  }

  return order
    .map((id) => {
      const local = localById.get(id);
      const remote = remoteById.get(id);
      if (!local) return remote!;
      if (!remote) return local;

      const localRev = Boolean(local.reviewedAt);
      const remoteRev = Boolean(remote.reviewedAt);
      let primary: SpeakingAttempt;
      let secondary: SpeakingAttempt;

      if (localRev && !remoteRev) {
        primary = local;
        secondary = remote;
      } else if (remoteRev && !localRev) {
        primary = remote;
        secondary = local;
      } else if (localRev && remoteRev) {
        primary = parseIsoMs(local.reviewedAt) >= parseIsoMs(remote.reviewedAt) ? local : remote;
        secondary = primary === local ? remote : local;
      } else {
        primary = parseIsoMs(local.submittedAt) >= parseIsoMs(remote.submittedAt) ? local : remote;
        secondary = primary === local ? remote : local;
      }

      return {
        ...primary,
        ...(primary.teacherFeedback?.trim() || secondary.teacherFeedback?.trim()
          ? {
              teacherFeedback: primary.teacherFeedback?.trim()
                ? primary.teacherFeedback
                : secondary.teacherFeedback,
            }
          : {}),
        ...(primary.authorship || secondary.authorship
          ? { authorship: primary.authorship ?? secondary.authorship }
          : {}),
      };
    })
    .sort((a, b) => parseIsoMs(b.submittedAt) - parseIsoMs(a.submittedAt));
}

function mergeProgressionDeadlines(
  localList: readonly ProgressionDeadline[] | undefined,
  remoteList: readonly ProgressionDeadline[] | undefined,
  deletedIds: Set<string>,
): ProgressionDeadline[] {
  const localById = new Map((localList ?? []).map((d) => [d.id, d]));
  const remoteById = new Map((remoteList ?? []).map((d) => [d.id, d]));
  const order: string[] = [];
  const seen = new Set<string>();

  for (const d of [...(localList ?? []), ...(remoteList ?? [])]) {
    if (!d.id || deletedIds.has(d.id) || seen.has(d.id)) continue;
    seen.add(d.id);
    order.push(d.id);
  }

  return order.map((id) => {
    const local = localById.get(id);
    const remote = remoteById.get(id);
    if (!local) return remote!;
    if (!remote) return local;
    return parseIsoMs(local.updatedAt) >= parseIsoMs(remote.updatedAt) ? local : remote;
  });
}

function mergeByCompletedAt<T extends { id: string; completedAt: string }>(
  localList: readonly T[] | undefined,
  remoteList: readonly T[] | undefined,
): T[] {
  const map = new Map<string, T>();
  for (const item of [...(remoteList ?? []), ...(localList ?? [])]) {
    if (!item.id) continue;
    const prev = map.get(item.id);
    if (!prev || parseIsoMs(item.completedAt) >= parseIsoMs(prev.completedAt)) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => parseIsoMs(b.completedAt) - parseIsoMs(a.completedAt),
  );
}

function buildQuestionWeightMap(
  bank: readonly Question[],
  attempts: readonly TestAttempt[],
  mistakes: readonly MistakeRecord[],
): Map<string, number> {
  const weights = new Map<string, number>();
  for (const m of mistakes) {
    if (m.questionId && m.difficulty) {
      weights.set(m.questionId, DIFFICULTY_WEIGHT[m.difficulty] ?? 1);
    }
  }
  for (const a of attempts) {
    for (const d of a.questionDetails ?? []) {
      if (d.questionId && d.difficulty) {
        weights.set(d.questionId, DIFFICULTY_WEIGHT[d.difficulty] ?? 1);
      }
    }
  }
  // Bank is authoritative for active questions.
  for (const q of bank) {
    if (q.id && q.difficulty) {
      weights.set(q.id, DIFFICULTY_WEIGHT[q.difficulty] ?? 1);
    }
  }
  return weights;
}

function sumQuestionWeights(ids: readonly string[], weightById: Map<string, number>): number {
  let total = 0;
  for (const id of ids) {
    total += weightById.get(id) ?? 1;
  }
  return total;
}

function mergeSkillProgressRecord(
  a: SkillProgressRecord | undefined,
  b: SkillProgressRecord | undefined,
  weightById: Map<string, number>,
): SkillProgressRecord {
  const answeredIds = uniqueStrings([a?.answeredIds, b?.answeredIds]);
  const correctIds = uniqueStrings([a?.correctIds, b?.correctIds]);
  const aAnsweredLen = a?.answeredIds?.length ?? 0;
  const bAnsweredLen = b?.answeredIds?.length ?? 0;
  const aCorrectLen = a?.correctIds?.length ?? 0;
  const bCorrectLen = b?.correctIds?.length ?? 0;
  const maxPossible = Math.max(a?.weightedPointsPossible ?? 0, b?.weightedPointsPossible ?? 0);
  const maxEarned = Math.max(a?.weightedPointsEarned ?? 0, b?.weightedPointsEarned ?? 0);
  const answeredGrew = answeredIds.length > aAnsweredLen && answeredIds.length > bAnsweredLen;
  const correctGrew = correctIds.length > aCorrectLen && correctIds.length > bCorrectLen;

  return {
    answeredIds,
    correctIds,
    weightedPointsEarned: correctGrew
      ? Math.max(maxEarned, sumQuestionWeights(correctIds, weightById))
      : maxEarned,
    weightedPointsPossible: answeredGrew
      ? Math.max(maxPossible, sumQuestionWeights(answeredIds, weightById))
      : maxPossible,
  };
}

function mergeSkillStats(
  a: Partial<Record<ActiveSkill, SkillProgressRecord>> | undefined,
  b: Partial<Record<ActiveSkill, SkillProgressRecord>> | undefined,
  weightById: Map<string, number>,
): Record<ActiveSkill, SkillProgressRecord> {
  return {
    grammar: mergeSkillProgressRecord(a?.grammar, b?.grammar, weightById),
    vocabulary: mergeSkillProgressRecord(a?.vocabulary, b?.vocabulary, weightById),
    listening: mergeSkillProgressRecord(a?.listening, b?.listening, weightById),
    reading: mergeSkillProgressRecord(a?.reading, b?.reading, weightById),
  };
}

function mergeSkillStatsByStudent(
  a: Record<string, Record<ActiveSkill, SkillProgressRecord>> | undefined,
  b: Record<string, Record<ActiveSkill, SkillProgressRecord>> | undefined,
  weightById: Map<string, number>,
): Record<string, Record<ActiveSkill, SkillProgressRecord>> {
  const keys = new Set<string>();
  const out: Record<string, Record<ActiveSkill, SkillProgressRecord>> = {};
  for (const k of Object.keys(a ?? {})) keys.add(normalizeAccessId(k));
  for (const k of Object.keys(b ?? {})) keys.add(normalizeAccessId(k));

  const findEntry = (
    map: Record<string, Record<ActiveSkill, SkillProgressRecord>> | undefined,
    normKey: string,
  ): Partial<Record<ActiveSkill, SkillProgressRecord>> | undefined => {
    if (!map) return undefined;
    if (map[normKey]) return map[normKey];
    for (const [rawKey, val] of Object.entries(map)) {
      if (normalizeAccessId(rawKey) === normKey) return val;
    }
    return undefined;
  };

  for (const key of keys) {
    if (!key) continue;
    out[key] = mergeSkillStats(findEntry(a, key), findEntry(b, key), weightById);
  }
  return out;
}

function mergeSeenList(
  local: readonly string[] | undefined,
  remote: readonly string[] | undefined,
  base?: readonly string[],
): string[] {
  if (!base) return uniqueStrings([local, remote]);
  const localArr = local ?? [];
  const remoteArr = remote ?? [];
  const localSet = new Set(localArr);
  const remoteSet = new Set(remoteArr);
  const baseSet = new Set(base);
  // 3-way set merge: preserves concurrent seen additions while honoring cycle resets.
  const keptByBoth = base.filter((id) => localSet.has(id) && remoteSet.has(id));
  const addedByLocal = localArr.filter((id) => !baseSet.has(id));
  const addedByRemote = remoteArr.filter((id) => !baseSet.has(id));
  return uniqueStrings([keptByBoth, addedByLocal, addedByRemote]);
}

function mergeSeenByStudent(
  localMap?: Record<string, string[]>,
  remoteMap?: Record<string, string[]>,
  baseMap?: Record<string, string[]>,
): Record<string, string[]> {
  const keys = new Set<string>();
  const out: Record<string, string[]> = {};
  for (const k of Object.keys(localMap ?? {})) keys.add(normalizeAccessId(k));
  for (const k of Object.keys(remoteMap ?? {})) keys.add(normalizeAccessId(k));

  const findList = (
    map: Record<string, string[]> | undefined,
    normKey: string,
  ): string[] | undefined => {
    if (!map) return undefined;
    if (map[normKey]) return map[normKey];
    for (const [rawKey, val] of Object.entries(map)) {
      if (normalizeAccessId(rawKey) === normKey) return val;
    }
    return undefined;
  };

  for (const key of keys) {
    if (!key) continue;
    out[key] = mergeSeenList(
      findList(localMap, key),
      findList(remoteMap, key),
      findList(baseMap, key),
    );
  }
  return out;
}

function mergeNumericByStudent(
  a?: Record<string, number>,
  b?: Record<string, number>,
): Record<string, number> {
  const out: Record<string, number> = {};
  const addFrom = (map?: Record<string, number>) => {
    if (!map) return;
    for (const [rawKey, val] of Object.entries(map)) {
      const key = normalizeAccessId(rawKey);
      if (!key || typeof val !== 'number' || !Number.isFinite(val)) continue;
      out[key] = Math.max(out[key] ?? 0, val);
    }
  };
  addFrom(a);
  addFrom(b);
  return out;
}

function mergeReminderSettings(
  local?: ReminderSettings,
  remote?: ReminderSettings,
): ReminderSettings {
  return {
    enabled: local?.enabled ?? remote?.enabled ?? true,
    cadenceMinutes: local?.cadenceMinutes ?? remote?.cadenceMinutes ?? 30,
    browserNotifications: local?.browserNotifications ?? remote?.browserNotifications ?? false,
    ...(local?.snoozedUntil ?? remote?.snoozedUntil
      ? { snoozedUntil: local?.snoozedUntil ?? remote?.snoozedUntil }
      : {}),
  };
}

export function mergeWorkspaceStates(
  local: LanguaLabState,
  remote: LanguaLabState,
  options?: MergeWorkspaceOptions,
): LanguaLabState {
  const tombstones = options?.deletedIds;
  const base = options?.base;

  const delBank = makeTombstoneSet(tombstones, 'bank');
  const delAssignments = makeTombstoneSet(tombstones, 'assignments');
  const delAccessIds = makeTombstoneSet(tombstones, 'accessIds');
  const delWritingPrompts = makeTombstoneSet(tombstones, 'writingPrompts');
  const delSpeakingParagraphs = makeTombstoneSet(tombstones, 'speakingParagraphs');
  const delTeacherMessages = makeTombstoneSet(tombstones, 'teacherMessages');
  const delProgressionDeadlines = makeTombstoneSet(tombstones, 'progressionDeadlines');

  const mergedBank = mergeQuestions(local.bank, remote.bank, delBank, base?.bank);
  const mergedMistakes = mergeMistakes(local.mistakes, remote.mistakes);
  const mergedAttempts = mergeAttempts(local.attempts, remote.attempts);
  const questionWeightById = buildQuestionWeightMap(mergedBank, mergedAttempts, mergedMistakes);

  const mergedSkillStatsByStudent = mergeSkillStatsByStudent(
    local.skillStatsByStudent,
    remote.skillStatsByStudent,
    questionWeightById,
  );
  const mergedSeenByStudent = mergeSeenByStudent(
    local.seenQuestionIdsByStudent,
    remote.seenQuestionIdsByStudent,
    base?.seenQuestionIdsByStudent,
  );
  const mergedIntegrityByStudent = mergeNumericByStudent(
    local.integrityBlockedByStudent,
    remote.integrityBlockedByStudent,
  );
  const mergedFocusLossByStudent = mergeNumericByStudent(
    local.focusLossByStudent,
    remote.focusLossByStudent,
  );

  // Guard against accidental blank classroomName wiping a real name.
  const classroomName = local.classroomName?.trim()
    ? local.classroomName
    : remote.classroomName || local.classroomName;

  const merged: LanguaLabState = {
    schemaVersion: Math.max(local.schemaVersion || 1, remote.schemaVersion || 1, 1),
    classroomName,
    institutes: mergeInstitutes(local.institutes, remote.institutes),
    accessIds: mergeAccessIds(local.accessIds, remote.accessIds, delAccessIds, base?.accessIds),
    bank: mergedBank,
    topicMaterials: mergeTopicMaterials(local.topicMaterials, remote.topicMaterials),
    assignments: mergeAssignments(
      local.assignments,
      remote.assignments,
      delAssignments,
      base?.assignments,
    ),
    mistakes: mergedMistakes,
    attempts: mergedAttempts,
    seenQuestionIds: mergeSeenList(
      local.seenQuestionIds,
      remote.seenQuestionIds,
      base?.seenQuestionIds,
    ),
    skillStats: mergeSkillStats(local.skillStats, remote.skillStats, questionWeightById),
    skillStatsByStudent: mergedSkillStatsByStudent,
    seenQuestionIdsByStudent: mergedSeenByStudent,
    reminderSettings: mergeReminderSettings(local.reminderSettings, remote.reminderSettings),
    integrityBlockedCount: Math.max(
      local.integrityBlockedCount || 0,
      remote.integrityBlockedCount || 0,
    ),
    integrityBlockedByStudent: mergedIntegrityByStudent,
    focusLossByStudent: mergedFocusLossByStudent,
    teacherMessages: mergeTeacherMessages(
      local.teacherMessages,
      remote.teacherMessages,
      delTeacherMessages,
    ),
    writingPrompts: mergeByCreatedAtWithTombstones<WritingPrompt>(
      local.writingPrompts,
      remote.writingPrompts,
      delWritingPrompts,
      base?.writingPrompts,
    ),
    writingSubmissions: mergeWritingSubmissions(
      local.writingSubmissions,
      remote.writingSubmissions,
    ),
    speakingParagraphs: mergeByCreatedAtWithTombstones<SpeakingParagraph>(
      local.speakingParagraphs,
      remote.speakingParagraphs,
      delSpeakingParagraphs,
      base?.speakingParagraphs,
    ),
    speakingAttempts: mergeSpeakingAttempts(local.speakingAttempts, remote.speakingAttempts),
    progressionDeadlines: mergeProgressionDeadlines(
      local.progressionDeadlines,
      remote.progressionDeadlines,
      delProgressionDeadlines,
    ),
    rewardedLeaderboardCycles: uniqueStrings([
      local.rewardedLeaderboardCycles,
      remote.rewardedLeaderboardCycles,
    ]),
    liveBattleHistory: mergeByCompletedAt<LiveBattleRecord>(
      local.liveBattleHistory,
      remote.liveBattleHistory,
    ),
    liveArenaSessions: mergeByCompletedAt<LiveArenaSessionRecord>(
      local.liveArenaSessions,
      remote.liveArenaSessions,
    ),
  };

  return stripWorkspaceSecrets(merged);
}
