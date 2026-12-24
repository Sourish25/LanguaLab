import type { AllSkill } from '../types/domain';

export type StructuredSkill = Exclude<AllSkill, 'listening'>;

export const SKILL_SECTIONS: Record<StructuredSkill, readonly string[]> = {
  grammar: [
    'Tenses',
    'Subject-Verb Agreement',
    'Parts of Speech',
    'Articles & Determiners',
    'Sentences, Clauses & Reporting',
    'Punctuation',
  ],
  vocabulary: [
    'Affixes',
    'Synonyms',
    'Antonyms',
    'Words from Other Languages',
    'Abbreviations and Acronyms',
    'Technical Vocabulary',
  ],
  reading: [
    'Case Study',
    'News-Based Paragraphs',
    'General Paragraphs',
    'Essay',
  ],
  writing: [
    'Email Writing',
    'Essay Writing',
    'Article Writing',
    'Paragraph Writing',
    'Report Writing',
    'Application Writing',
  ],
  speaking: [
    'Dialogues',
    'Monologue',
    'Group Discussions',
    'Debates',
    'Speaking Practice',
  ],
};

export function hasStructuredSections(skill: AllSkill): skill is StructuredSkill {
  return skill !== 'listening';
}

export function getSkillSections(skill: AllSkill): readonly string[] {
  if (!hasStructuredSections(skill)) return [];
  return SKILL_SECTIONS[skill];
}

const LEGACY_SECTION_MAP: Record<StructuredSkill, Record<string, string>> = {
  grammar: {
    'tenses': 'Tenses',
    'verb tenses & aspect': 'Tenses',
    'verb tenses': 'Tenses',
    'subject-verb agreement': 'Subject-Verb Agreement',
    'parts of speech': 'Parts of Speech',
    'prepositions, quantifiers & gerunds': 'Parts of Speech',
    'pronouns & case': 'Parts of Speech',
    'articles & determiners': 'Articles & Determiners',
    'articles and determiners': 'Articles & Determiners',
    'sentences, clauses & reporting': 'Sentences, Clauses & Reporting',
    'clauses, modifiers & inversion': 'Sentences, Clauses & Reporting',
    'conditionals & subjunctive': 'Sentences, Clauses & Reporting',
    'punctuation': 'Punctuation',
  },
  vocabulary: {
    'affixes': 'Affixes',
    'synonyms': 'Synonyms',
    'context clues & synonyms': 'Synonyms',
    'antonyms': 'Antonyms',
    'words from other languages': 'Words from Other Languages',
    'collocations & idioms': 'Words from Other Languages',
    'abbreviations and acronyms': 'Abbreviations and Acronyms',
    'abbreviations & acronyms': 'Abbreviations and Acronyms',
    'technical vocabulary': 'Technical Vocabulary',
    'precision & academic register': 'Technical Vocabulary',
  },
  reading: {
    'case study': 'Case Study',
    'civic history': 'Case Study',
    'historical linguistics': 'Case Study',
    'news-based paragraphs': 'News-Based Paragraphs',
    'news based paragraphs': 'News-Based Paragraphs',
    'global logistics': 'News-Based Paragraphs',
    'urban ecology': 'News-Based Paragraphs',
    'general paragraphs': 'General Paragraphs',
    'natural science': 'General Paragraphs',
    'study skills': 'General Paragraphs',
    'essay': 'Essay',
    'cognitive psychology': 'Essay',
    'applied linguistics': 'Essay',
  },
  writing: {
    'email writing': 'Email Writing',
    'email': 'Email Writing',
    'essay writing': 'Essay Writing',
    'essay': 'Essay Writing',
    'article writing': 'Article Writing',
    'article': 'Article Writing',
    'paragraph writing': 'Paragraph Writing',
    'paragraph': 'Paragraph Writing',
    'report writing': 'Report Writing',
    'report': 'Report Writing',
    'application writing': 'Application Writing',
    'application': 'Application Writing',
    'technology and deep focus in study': 'Essay Writing',
    'benefits of daily reading habits': 'Paragraph Writing',
  },
  speaking: {
    'dialogues': 'Dialogues',
    'dialogue': 'Dialogues',
    'monologue': 'Monologue',
    'group discussions': 'Group Discussions',
    'group discussion': 'Group Discussions',
    'debates': 'Debates',
    'debate': 'Debates',
    'speaking practice': 'Speaking Practice',
    'read-aloud practice': 'Speaking Practice',
    'health & science': 'Speaking Practice',
    'communication skills': 'Speaking Practice',
  },
};

export function resolveCanonicalSection(skill: AllSkill, rawTopicOrSection?: string): string {
  const clean = (rawTopicOrSection ?? '').trim().replace(/\s+/g, ' ');
  if (!hasStructuredSections(skill)) return clean;

  const sections = SKILL_SECTIONS[skill];
  const lower = clean.toLowerCase();

  if (lower) {
    const exact = sections.find((s) => s.toLowerCase() === lower);
    if (exact) return exact;
    const mapped = LEGACY_SECTION_MAP[skill][lower];
    if (mapped) return mapped;
  }

  return clean;
}

export function getWritingSection(promptOrSub: { section?: string; topic?: string }): string {
  const explicit = resolveCanonicalSection('writing', promptOrSub.section);
  if (explicit && SKILL_SECTIONS.writing.includes(explicit)) return explicit;
  const inferred = resolveCanonicalSection('writing', promptOrSub.topic);
  if (inferred && SKILL_SECTIONS.writing.includes(inferred)) return inferred;
  return 'Essay Writing';
}

export function getSpeakingSection(paragraphOrAttempt: { section?: string; topic?: string }): string {
  const explicit = resolveCanonicalSection('speaking', paragraphOrAttempt.section);
  if (explicit && SKILL_SECTIONS.speaking.includes(explicit)) return explicit;
  const inferred = resolveCanonicalSection('speaking', paragraphOrAttempt.topic);
  if (inferred && SKILL_SECTIONS.speaking.includes(inferred)) return inferred;
  return 'Speaking Practice';
}
