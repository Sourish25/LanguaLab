import type { ActiveSkill, Difficulty, Question, StudyLink } from '../types/domain';
import { dedupeStudyLinks, normalizeTopicName, validateStudyUrl } from './topics';
import { parseYouTubeUrl } from './youtube';

export interface ImportRowError {
  rowNumber: number;
  reason: string;
}

export interface ImportParseResult {
  validQuestions: Question[];
  errors: ImportRowError[];
}

const VALID_SKILLS = new Set<ActiveSkill>(['grammar', 'vocabulary', 'listening', 'reading']);
const VALID_DIFFICULTIES = new Set<Difficulty>(['easy', 'medium', 'hard']);

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  const text = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentCell += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentCell += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (char === '\n') {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += char;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

function normalizeFieldKey(key: string): string {
  return key.trim().toLowerCase().replace(/[\s_-]+/g, '');
}

function buildNormalizedFieldMap(record: Record<string, unknown>): Map<string, unknown> {
  const map = new Map<string, unknown>();
  for (const [key, value] of Object.entries(record)) {
    const normalized = normalizeFieldKey(key);
    if (!normalized) continue;
    const existing = map.get(normalized);
    if (existing === undefined || existing === null || existing === '') {
      map.set(normalized, value);
    }
  }
  return map;
}

function getNormalizedField(map: Map<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    const val = map.get(normalizeFieldKey(key));
    if (val !== undefined && val !== null && val !== '') {
      return val;
    }
  }
  return undefined;
}

function normalizeRecordToQuestion(
  raw: Record<string, unknown>,
  rowNumber: number,
): { question?: Question; error?: ImportRowError } {
  const fields = buildNormalizedFieldMap(raw);
  const rawSkillVal = getNormalizedField(fields, 'skill');
  const rawDiffVal = getNormalizedField(fields, 'difficulty');
  const skillRaw = String(rawSkillVal ?? '').trim().toLowerCase() as ActiveSkill;
  const difficultyRaw = String(rawDiffVal ?? '').trim().toLowerCase() as Difficulty;
  const prompt = String(getNormalizedField(fields, 'prompt') ?? '').trim();
  const topic = normalizeTopicName(
    String(getNormalizedField(fields, 'topic', 'questionTopic') ?? ''),
  );
  const studyNote = normalizeTopicName(
    String(getNormalizedField(fields, 'studyNote', 'studyMaterial', 'materialNote', 'notes') ?? ''),
  );
  const explanation =
    String(getNormalizedField(fields, 'explanation') ?? '').trim() ||
    'Review the highlighted rule in this module.';

  if (!VALID_SKILLS.has(skillRaw)) {
    return { error: { rowNumber, reason: `Invalid skill "${String(rawSkillVal ?? '')}". Use grammar, vocabulary, listening, or reading.` } };
  }
  if (!VALID_DIFFICULTIES.has(difficultyRaw)) {
    return { error: { rowNumber, reason: `Invalid difficulty "${String(rawDiffVal ?? '')}". Use easy, medium, or hard.` } };
  }
  if (prompt.length < 5) {
    return { error: { rowNumber, reason: 'Question prompt must be at least 5 characters.' } };
  }

  const rawOptionsField = getNormalizedField(fields, 'options');
  let optionsRaw: string[] = [];
  if (Array.isArray(rawOptionsField)) {
    optionsRaw = rawOptionsField.map((v) => String(v ?? '').trim());
  } else {
    optionsRaw = [
      String(getNormalizedField(fields, 'optionA', 'option1') ?? '').trim(),
      String(getNormalizedField(fields, 'optionB', 'option2') ?? '').trim(),
      String(getNormalizedField(fields, 'optionC', 'option3') ?? '').trim(),
      String(getNormalizedField(fields, 'optionD', 'option4') ?? '').trim(),
    ];
  }

  if (optionsRaw.length !== 4 || optionsRaw.some((o) => o.length === 0)) {
    return { error: { rowNumber, reason: 'Exactly 4 non-empty answer options (A, B, C, D) are required.' } };
  }

  let correctIndex = Number.NaN;
  const rawIndexVal = getNormalizedField(fields, 'correctIndex');
  const rawIndexStr = rawIndexVal === undefined ? '' : String(rawIndexVal).trim();
  if (rawIndexStr !== '') {
    correctIndex = Number(rawIndexStr);
  }
  if (Number.isNaN(correctIndex)) {
    const letter = String(getNormalizedField(fields, 'correctOption', 'correct') ?? '')
      .trim()
      .toUpperCase();
    const letterMap: Record<string, number> = { A: 0, B: 1, C: 2, D: 3, '1': 0, '2': 1, '3': 2, '4': 3 };
    correctIndex = letterMap[letter] ?? -1;
  }

  if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
    return { error: { rowNumber, reason: 'correctIndex must be 0-3 (or correctOption A-D).' } };
  }

  const baseQuestion: Question = {
    id: `teacher-${Date.now()}-${rowNumber}-${Math.random().toString(36).slice(2, 7)}`,
    skill: skillRaw,
    difficulty: difficultyRaw,
    ...(topic ? { topic } : {}),
    prompt,
    options: [optionsRaw[0], optionsRaw[1], optionsRaw[2], optionsRaw[3]],
    correctIndex: correctIndex as 0 | 1 | 2 | 3,
    explanation,
    ...(studyNote ? { studyNote } : {}),
    source: 'teacher',
    createdAt: new Date().toISOString(),
  };

  const rawTopicLinks = getNormalizedField(fields, 'topicLinks', 'studyLinks', 'links');
  const parsedTopicLinks: StudyLink[] = [];
  if (Array.isArray(rawTopicLinks)) {
    for (const item of rawTopicLinks) {
      if (typeof item === 'object' && item !== null) {
        const lm = buildNormalizedFieldMap(item as Record<string, unknown>);
        const url = String(getNormalizedField(lm, 'url', 'link') ?? '').trim();
        const checked = validateStudyUrl(url);
        if (checked.valid) {
          parsedTopicLinks.push({
            title: String(getNormalizedField(lm, 'title', 'label') ?? '').trim() || (checked.kind === 'youtube' ? 'YouTube Video' : 'Study Material'),
            url: checked.normalizedUrl,
            kind: checked.kind,
            ...(String(getNormalizedField(lm, 'channelOrSource', 'channel', 'source') ?? '').trim()
              ? { channelOrSource: String(getNormalizedField(lm, 'channelOrSource', 'channel', 'source') ?? '').trim() }
              : {}),
          });
        }
      } else if (typeof item === 'string') {
        const checked = validateStudyUrl(item);
        if (checked.valid) {
          parsedTopicLinks.push({
            title: checked.kind === 'youtube' ? 'YouTube Video' : 'Study Material',
            url: checked.normalizedUrl,
            kind: checked.kind,
          });
        }
      }
    }
  }
  const singleStudyLink = String(
    getNormalizedField(fields, 'studyLink', 'materialUrl', 'referenceUrl', 'topicYoutubeUrl', 'studyYoutubeUrl') ?? '',
  ).trim();
  if (singleStudyLink) {
    const checked = validateStudyUrl(singleStudyLink);
    if (!checked.valid) {
      return { error: { rowNumber, reason: `Invalid studyLink "${singleStudyLink}": ${checked.reason}` } };
    }
    parsedTopicLinks.push({
      title:
        String(getNormalizedField(fields, 'studyLinkTitle', 'materialTitle', 'videoTitle') ?? '').trim() ||
        (checked.kind === 'youtube' ? 'Topic YouTube Lesson' : 'Topic Study Material'),
      url: checked.normalizedUrl,
      kind: checked.kind,
    });
  }
  if (skillRaw !== 'listening') {
    const extraYt = String(getNormalizedField(fields, 'youtubeUrl', 'videoUrl') ?? '').trim();
    if (extraYt) {
      const ytCheck = parseYouTubeUrl(extraYt);
      if (!ytCheck) {
        return { error: { rowNumber, reason: `Invalid YouTube URL "${extraYt}" in youtubeUrl/videoUrl.` } };
      }
      parsedTopicLinks.push({
        title:
          String(getNormalizedField(fields, 'videoTitle', 'youtubeTitle', 'title') ?? '').trim() ||
          'Related YouTube Lesson',
        url: ytCheck.watchUrl,
        kind: 'youtube',
        ...(String(getNormalizedField(fields, 'videoChannel', 'youtubeChannel', 'channel') ?? '').trim()
          ? { channelOrSource: String(getNormalizedField(fields, 'videoChannel', 'youtubeChannel', 'channel') ?? '').trim() }
          : {}),
      });
    }
  }
  const dedupedLinks = dedupeStudyLinks(parsedTopicLinks);
  if (dedupedLinks.length > 0) {
    baseQuestion.topicLinks = dedupedLinks;
  }

  if (skillRaw === 'listening') {
    const ytRaw = getNormalizedField(fields, 'youtube');
    const rawYtObj =
      typeof ytRaw === 'object' && ytRaw !== null && !Array.isArray(ytRaw)
        ? buildNormalizedFieldMap(ytRaw as Record<string, unknown>)
        : null;
    const rawYoutube = String(
      (rawYtObj && getNormalizedField(rawYtObj, 'url', 'youtubeUrl', 'videoUrl')) ??
        getNormalizedField(fields, 'youtubeUrl', 'videoUrl', 'youtube') ??
        '',
    );
    const parsedYt = parseYouTubeUrl(rawYoutube);
    if (!parsedYt) {
      return { error: { rowNumber, reason: 'Listening questions require a valid YouTube video URL.' } };
    }
    const ytTitle = String(
      (rawYtObj && getNormalizedField(rawYtObj, 'title', 'videoTitle', 'youtubeTitle')) ??
        getNormalizedField(fields, 'videoTitle', 'youtubeTitle', 'title') ??
        '',
    );
    const ytChannel = String(
      (rawYtObj && getNormalizedField(rawYtObj, 'channel', 'videoChannel', 'youtubeChannel', 'channelName')) ??
        getNormalizedField(fields, 'videoChannel', 'youtubeChannel', 'channel', 'channelName') ??
        '',
    );
    const ytCueNote = String(
      (rawYtObj &&
        getNormalizedField(rawYtObj, 'cueNote', 'youtubeCueNote', 'videoCueNote', 'listeningFocus', 'cue')) ??
        getNormalizedField(fields, 'cueNote', 'youtubeCueNote', 'videoCueNote', 'listeningFocus', 'cue') ??
        '',
    ).trim();
    baseQuestion.youtube = {
      url: parsedYt.watchUrl,
      videoId: parsedYt.videoId,
      title: ytTitle.trim() || 'Teacher Listening Lesson',
      channel: ytChannel.trim() || 'YouTube Lesson',
      ...(ytCueNote ? { cueNote: ytCueNote } : {}),
    };
  }

  if (skillRaw === 'reading') {
    const passageRaw = getNormalizedField(fields, 'passage');
    const rawPassageObj =
      typeof passageRaw === 'object' && passageRaw !== null && !Array.isArray(passageRaw)
        ? buildNormalizedFieldMap(passageRaw as Record<string, unknown>)
        : null;
    const rawParagraphsField =
      (rawPassageObj && getNormalizedField(rawPassageObj, 'paragraphs', 'text', 'passageText')) ??
      getNormalizedField(fields, 'passageText', 'paragraphs', 'text') ??
      (rawPassageObj ? undefined : passageRaw);
    const rawParagraphs = Array.isArray(rawParagraphsField)
      ? rawParagraphsField.map((p) => String(p ?? '').trim()).filter(Boolean)
      : String(rawParagraphsField ?? '')
          .split(/\n\s*\n|\|\|/)
          .map((p) => p.trim())
          .filter(Boolean);

    if (rawParagraphs.length === 0) {
      return { error: { rowNumber, reason: 'Reading questions require at least one paragraph in passageText/paragraphs.' } };
    }

    const passageTitle =
      String(
        (rawPassageObj && getNormalizedField(rawPassageObj, 'title', 'passageTitle')) ??
          getNormalizedField(fields, 'passageTitle') ??
          'Reading Passage',
      ).trim() || 'Reading Passage';
    const passageTopic =
      String(
        (rawPassageObj && getNormalizedField(rawPassageObj, 'topic', 'passageTopic')) ??
          getNormalizedField(fields, 'passageTopic') ??
          'Academic Reading',
      ).trim() || 'Academic Reading';

    baseQuestion.passage = {
      id: `passage-${rowNumber}-${Math.random().toString(36).slice(2, 7)}`,
      title: passageTitle,
      topic: topic || passageTopic,
      paragraphs: rawParagraphs,
    };
    if (!baseQuestion.topic) {
      baseQuestion.topic = baseQuestion.passage.topic;
    }
    baseQuestion.passageId = baseQuestion.passage.id;
  }

  return { question: baseQuestion };
}

export function parseTeacherUpload(filename: string, content: string): ImportParseResult {
  const lower = filename.toLowerCase().trim();
  const trimmed = content.replace(/^\uFEFF/, '').trim();

  if (!trimmed) {
    return { validQuestions: [], errors: [{ rowNumber: 1, reason: 'Uploaded file is empty.' }] };
  }

  if (lower.endsWith('.json') || (!lower.endsWith('.csv') && (trimmed.startsWith('[') || trimmed.startsWith('{')))) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      let list: unknown[] | null = null;
      if (Array.isArray(parsed)) {
        list = parsed;
      } else if (typeof parsed === 'object' && parsed !== null) {
        const rootMap = buildNormalizedFieldMap(parsed as Record<string, unknown>);
        const questionsField = getNormalizedField(rootMap, 'questions');
        if (Array.isArray(questionsField)) {
          list = questionsField;
        }
      }

      if (!list) {
        return {
          validQuestions: [],
          errors: [{ rowNumber: 1, reason: 'JSON must be an array of questions or an object with a "questions" array.' }],
        };
      }

      if (list.length === 0) {
        return {
          validQuestions: [],
          errors: [{ rowNumber: 1, reason: 'JSON contains 0 questions.' }],
        };
      }

      const validQuestions: Question[] = [];
      const errors: ImportRowError[] = [];

      list.forEach((item, index) => {
        if (typeof item !== 'object' || item === null) {
          errors.push({ rowNumber: index + 1, reason: 'Row must be a JSON object.' });
          return;
        }
        const result = normalizeRecordToQuestion(item as Record<string, unknown>, index + 1);
        if (result.question) validQuestions.push(result.question);
        if (result.error) errors.push(result.error);
      });

      return { validQuestions, errors };
    } catch {
      return { validQuestions: [], errors: [{ rowNumber: 1, reason: 'Invalid JSON syntax.' }] };
    }
  }

  const rows = parseCsvRows(trimmed);
  if (rows.length < 2) {
    return {
      validQuestions: [],
      errors: [{ rowNumber: 1, reason: 'CSV must include a header row and at least one question row.' }],
    };
  }

  const headers = rows[0].map((h) => h.trim());
  const validQuestions: Question[] = [];
  const errors: ImportRowError[] = [];

  for (let r = 1; r < rows.length; r++) {
    const rowValues = rows[r];
    const obj: Record<string, unknown> = {};
    headers.forEach((header, idx) => {
      obj[header] = rowValues[idx] ?? '';
    });
    const result = normalizeRecordToQuestion(obj, r + 1);
    if (result.question) validQuestions.push(result.question);
    if (result.error) errors.push(result.error);
  }

  return { validQuestions, errors };
}

export const SAMPLE_CSV_TEMPLATE = [
  'skill,difficulty,topic,prompt,optionA,optionB,optionC,optionD,correctOption,explanation,studyNote,studyLink,studyLinkTitle,youtubeUrl,videoTitle,passageTitle,passageText',
  'grammar,easy,"Subject-Verb Agreement","Neither the coach nor the players ___ ready for the rain.","was","were","is","has been",B,"With neither/nor, the verb agrees with the closer subject (players).","Match neither/nor verbs to the nearer noun.",https://owl.purdue.edu/owl/general_writing/grammar/subject_verb_agreement.html,"Purdue OWL: Subject-Verb Agreement",,,,',
  'vocabulary,medium,"Context Clues & Synonyms","Choose the best synonym for ""pragmatic"" in project planning.","idealistic","practical","indifferent","hesitant",B,"Pragmatic means focused on practical, realistic outcomes.",,,,,',
  'listening,medium,"Pronouns & Case","According to the TED-Ed pronoun lesson, when is ""myself"" grammatically appropriate?","Whenever you want to sound polite","Only as a reflexive or intensive pronoun paired with I","At the end of any email greeting","Whenever two speakers are mentioned",B,"Myself acts reflexively or intensively only when I is the subject.",,,,https://www.youtube.com/watch?v=XakoA2D0Okw,"When to use me, myself and I (TED-Ed)",,' ,
  'reading,hard,"Urban Ecology","What central point do the paragraphs make about urban tree canopies?","They reduce street parking","They lower peak neighborhood heat and storm runoff","They replace public transit","They require zero maintenance",B,"Both paragraphs emphasize cooling shade and stormwater absorption.",,,,,,Urban Canopy Cooling,"Neighborhoods with dense street trees stay measurably cooler during summer afternoons because leaves provide shade and release moisture.||In addition, tree roots slow down heavy rainwater before it overwhelms city drains."',
].join('\n');

export function exportQuestionsToJson(questions: readonly Question[]): string {
  return JSON.stringify({ exportedAt: new Date().toISOString(), questions }, null, 2);
}
