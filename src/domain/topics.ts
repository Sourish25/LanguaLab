import { SKILL_META } from './levels';
import { hasStructuredSections, resolveCanonicalSection } from './skillSections';
import { parseYouTubeUrl } from './youtube';
import type {
  ActiveSkill,
  LanguaLabState,
  MistakeRecord,
  Question,
  ReadingPassage,
  StudyLink,
  TopicMaterial,
} from '../types/domain';

export function normalizeTopicName(raw?: string): string {
  return (raw ?? '').trim().replace(/\s+/g, ' ');
}

export function topicKey(raw?: string): string {
  return normalizeTopicName(raw).toLowerCase();
}

export function getQuestionTopic(item: {
  topic?: string;
  passage?: ReadingPassage;
  skill: ActiveSkill;
}): string {
  const raw =
    normalizeTopicName(item.topic) ||
    normalizeTopicName(item.passage?.topic) ||
    SKILL_META[item.skill].label;
  if (hasStructuredSections(item.skill)) {
    const resolved = resolveCanonicalSection(item.skill, raw);
    if (resolved) return resolved;
  }
  return raw;
}

export function getMistakeTopic(mistake: {
  topic?: string;
  passage?: ReadingPassage;
  skill: ActiveSkill;
}): string {
  return getQuestionTopic(mistake);
}

export function validateStudyUrl(
  rawUrl: string,
):
  | { valid: true; kind: 'youtube'; normalizedUrl: string; videoId: string }
  | { valid: true; kind: 'article'; normalizedUrl: string }
  | { valid: false; reason: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, reason: 'Enter a non-empty URL.' };
  }

  const parsedYt = parseYouTubeUrl(trimmed);
  if (parsedYt) {
    return {
      valid: true,
      kind: 'youtube',
      normalizedUrl: parsedYt.watchUrl,
      videoId: parsedYt.videoId,
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, reason: 'URL must start with https:// or http://.' };
    }
    return { valid: true, kind: 'article', normalizedUrl: parsed.toString() };
  } catch {
    return { valid: false, reason: 'Enter a valid YouTube or web study URL (https://...).' };
  }
}

export function dedupeStudyLinks(links: readonly StudyLink[]): StudyLink[] {
  const seen = new Set<string>();
  const out: StudyLink[] = [];
  for (const link of links) {
    const cleanUrl = link.url.trim();
    if (!cleanUrl) continue;
    const yt = parseYouTubeUrl(cleanUrl);
    const dedupeKey = yt ? `yt:${yt.videoId}` : cleanUrl.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    out.push({
      title: link.title.trim() || (yt ? 'YouTube Lesson' : 'Study Material'),
      url: yt ? yt.watchUrl : cleanUrl,
      kind: yt ? 'youtube' : link.kind,
      ...(link.channelOrSource?.trim() ? { channelOrSource: link.channelOrSource.trim() } : {}),
    });
  }
  return out;
}

export function listKnownTopics(
  state: Pick<LanguaLabState, 'topicMaterials' | 'bank'>,
): string[] {
  const map = new Map<string, string>();
  for (const mat of state.topicMaterials) {
    const clean = normalizeTopicName(mat.topic);
    if (clean && !map.has(clean.toLowerCase())) {
      map.set(clean.toLowerCase(), clean);
    }
  }
  for (const q of state.bank) {
    const clean = getQuestionTopic(q);
    if (clean && !map.has(clean.toLowerCase())) {
      map.set(clean.toLowerCase(), clean);
    }
  }
  return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
}

export interface ResolvedTopicResources {
  topic: string;
  summary: string;
  studyNotes: string[];
  links: StudyLink[];
  bankQuestions: Question[];
}

export function resolveTopicResources(
  topicName: string,
  state: Pick<LanguaLabState, 'topicMaterials' | 'bank'>,
  extraMistakes: readonly MistakeRecord[] = [],
): ResolvedTopicResources {
  const cleanTopic = normalizeTopicName(topicName);
  const key = cleanTopic.toLowerCase();

  const material: TopicMaterial | undefined = state.topicMaterials.find(
    (m) => topicKey(m.topic) === key,
  );

  const bankQuestions = state.bank.filter((q) => topicKey(getQuestionTopic(q)) === key);

  const notesSet = new Set<string>();
  const studyNotes: string[] = [];
  const pushNote = (raw?: string) => {
    const trimmed = normalizeTopicName(raw);
    if (!trimmed) return;
    const nKey = trimmed.toLowerCase();
    if (notesSet.has(nKey)) return;
    notesSet.add(nKey);
    studyNotes.push(trimmed);
  };

  if (material?.studyNotes) pushNote(material.studyNotes);

  const collectedLinks: StudyLink[] = [...(material?.links ?? [])];

  for (const q of bankQuestions) {
    if (q.studyNote) pushNote(q.studyNote);
    if (q.topicLinks) collectedLinks.push(...q.topicLinks);
    if (q.youtube) {
      collectedLinks.push({
        title: q.youtube.title,
        url: q.youtube.url,
        kind: 'youtube',
        channelOrSource: q.youtube.channel,
      });
    }
  }

  for (const m of extraMistakes) {
    if (topicKey(getMistakeTopic(m)) !== key) continue;
    if (m.studyNote) pushNote(m.studyNote);
    if (m.topicLinks) collectedLinks.push(...m.topicLinks);
    if (m.youtube) {
      collectedLinks.push({
        title: m.youtube.title,
        url: m.youtube.url,
        kind: 'youtube',
        channelOrSource: m.youtube.channel,
      });
    }
  }

  const links = dedupeStudyLinks(collectedLinks);
  const summary =
    normalizeTopicName(material?.summary) ||
    (studyNotes[0] ??
      `Review the attached study links and practice ${bankQuestions.length} bank question(s) for ${cleanTopic || 'this topic'}.`);

  return {
    topic: material?.topic ?? cleanTopic,
    summary,
    studyNotes,
    links,
    bankQuestions,
  };
}
