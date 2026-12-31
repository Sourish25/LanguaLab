import type { AllSkill } from '../types/domain';

export type StudySkillKey = AllSkill | 'life-skills';

export type ExternalResourceSource =
  | 'ELLLO'
  | 'MIT OCW'
  | 'OER Commons'
  | 'Purdue OWL'
  | 'British Council'
  | 'DailyDictation';

export interface CuratedStudyResource {
  id: string;
  source: ExternalResourceSource;
  title: string;
  url: string;
  focusTag: string;
  tierHint: 'All Levels' | 'Foundational' | 'Independent' | 'Proficient';
  note: string;
  skills: readonly StudySkillKey[];
  /** Optional subsection keywords (case-insensitive substring match) for targeted recommendations. */
  sections?: readonly string[];
}

export const EXTERNAL_RESOURCE_SOURCES: readonly ExternalResourceSource[] = [
  'Purdue OWL',
  'British Council',
  'ELLLO',
  'DailyDictation',
  'MIT OCW',
  'OER Commons',
] as const;

/**
 * Original study pointers curated from official free educational sites.
 * Zero third-party text is copied or embedded; every link opens in a new tab.
 */
export const CURATED_STUDY_RESOURCES: readonly CuratedStudyResource[] = [
  // ---- Purdue OWL (Grammar, Writing, Reading, Vocabulary) ----
  {
    id: 'owl-grammar-hub',
    source: 'Purdue OWL',
    title: 'Grammar Essentials Hub',
    url: 'https://owl.purdue.edu/owl/general_writing/grammar/index.html',
    focusTag: 'Reference',
    tierHint: 'All Levels',
    note: 'Clean explanations for verb agreement, articles, prepositions, and pronouns when you want a quick rule check.',
    skills: ['grammar', 'writing'],
    sections: ['Tenses', 'Subject-Verb Agreement', 'Parts of Speech', 'Articles & Determiners'],
  },
  {
    id: 'owl-mechanics',
    source: 'Purdue OWL',
    title: 'Sentence Clarity & Mechanics',
    url: 'https://owl.purdue.edu/owl/general_writing/mechanics/index.html',
    focusTag: 'Syntax',
    tierHint: 'Independent',
    note: 'Useful for tightening run-on sentences, fixing misplaced modifiers, and balancing punctuation in formal drafts.',
    skills: ['grammar', 'writing'],
    sections: ['Sentences, Clauses & Reporting', 'Punctuation', 'Paragraph Writing', 'Essay Writing'],
  },
  {
    id: 'owl-academic-writing',
    source: 'Purdue OWL',
    title: 'Academic & Professional Writing Guide',
    url: 'https://owl.purdue.edu/owl/general_writing/academic_writing/index.html',
    focusTag: 'Writing',
    tierHint: 'Proficient',
    note: 'Walks through argument flow, tone control, paragraph unity, and revising drafts for academic readers.',
    skills: ['writing', 'reading'],
    sections: ['Essay Writing', 'Article Writing', 'Report Writing', 'Email Writing', 'Application Writing', 'Essay'],
  },
  {
    id: 'owl-general-writing',
    source: 'Purdue OWL',
    title: 'General Writing Process Overview',
    url: 'https://owl.purdue.edu/owl/general_writing/index.html',
    focusTag: 'Process',
    tierHint: 'Foundational',
    note: 'A structured starting map from brainstorming and outlining through final proofreading.',
    skills: ['writing', 'vocabulary'],
    sections: ['Paragraph Writing', 'Technical Vocabulary', 'Abbreviations and Acronyms'],
  },

  // ---- British Council LearnEnglish (All 6 English Skills) ----
  {
    id: 'bc-vocabulary',
    source: 'British Council',
    title: 'Word Building & Usage Practice',
    url: 'https://learnenglish.britishcouncil.org/vocabulary',
    focusTag: 'Vocabulary',
    tierHint: 'All Levels',
    note: 'Organized word sets for everyday and workplace English that pair well with synonym and affix drills.',
    skills: ['vocabulary'],
    sections: ['Affixes', 'Synonyms', 'Antonyms', 'Words from Other Languages', 'Technical Vocabulary', 'Abbreviations and Acronyms'],
  },
  {
    id: 'bc-grammar',
    source: 'British Council',
    title: 'Interactive Grammar Reference',
    url: 'https://learnenglish.britishcouncil.org/grammar',
    focusTag: 'Grammar',
    tierHint: 'All Levels',
    note: 'Concise grammar explanations grouped by proficiency level to review right after clearing mistakes.',
    skills: ['grammar'],
    sections: ['Tenses', 'Subject-Verb Agreement', 'Parts of Speech', 'Articles & Determiners', 'Sentences, Clauses & Reporting', 'Punctuation'],
  },
  {
    id: 'bc-listening',
    source: 'British Council',
    title: 'Real-World Listening Tasks',
    url: 'https://learnenglish.britishcouncil.org/skills/listening',
    focusTag: 'Listening',
    tierHint: 'All Levels',
    note: 'Short workplace dialogues, briefings, and talks designed to sharpen detail recall without relying on subtitles.',
    skills: ['listening'],
    sections: ['Conversations', 'News & Global Briefs', 'Academic & IELTS', 'Audio-Video Lessons'],
  },
  {
    id: 'bc-speaking',
    source: 'British Council',
    title: 'Spoken Functions & Dialogues',
    url: 'https://learnenglish.britishcouncil.org/skills/speaking',
    focusTag: 'Speaking',
    tierHint: 'All Levels',
    note: 'Natural phrasing models for agreeing, interrupting politely, asking follow-ups, and presenting ideas aloud.',
    skills: ['speaking'],
    sections: ['Dialogues', 'Monologue', 'Group Discussions', 'Debates', 'Speaking Practice'],
  },
  {
    id: 'bc-reading',
    source: 'British Council',
    title: 'Structured Reading Comprehension',
    url: 'https://learnenglish.britishcouncil.org/skills/reading',
    focusTag: 'Reading',
    tierHint: 'All Levels',
    note: 'Articles, reports, and opinion pieces paired with strategy prompts for skimming, scanning, and inference.',
    skills: ['reading'],
    sections: ['Case Study', 'News-Based Paragraphs', 'General Paragraphs', 'Essay'],
  },
  {
    id: 'bc-writing',
    source: 'British Council',
    title: 'Format-Specific Writing Practice',
    url: 'https://learnenglish.britishcouncil.org/skills/writing',
    focusTag: 'Writing',
    tierHint: 'All Levels',
    note: 'Practical models for emails, essays, reports, and articles focused on clear register and audience fit.',
    skills: ['writing'],
    sections: ['Email Writing', 'Essay Writing', 'Article Writing', 'Paragraph Writing', 'Report Writing', 'Application Writing'],
  },

  // ---- ELLLO (World English Listening & Vocabulary) ----
  {
    id: 'elllo-main',
    source: 'ELLLO',
    title: 'World English Listening Library',
    url: 'https://www.elllo.org/',
    focusTag: 'World Accents',
    tierHint: 'All Levels',
    note: 'Natural unscripted conversations from speakers across 100+ countries to train your ear beyond one accent.',
    skills: ['listening', 'speaking', 'vocabulary'],
    sections: ['Conversations', 'News & Global Briefs', 'Short Stories', 'Audio-Video Lessons', 'Words from Other Languages', 'Dialogues', 'Group Discussions'],
  },

  // ---- DailyDictation (Short Repetitive Ear & Pronunciation Drills) ----
  {
    id: 'dd-home',
    source: 'DailyDictation',
    title: 'Listening & Dictation Drill Hub',
    url: 'https://dailydictation.com/',
    focusTag: 'Dictation',
    tierHint: 'Foundational',
    note: 'Short sentence-by-sentence dictation drills for fast daily recall of spelling and connected speech.',
    skills: ['listening'],
    sections: ['Academic & IELTS', 'Audio-Video Lessons', 'Movies'],
  },
  {
    id: 'dd-stories',
    source: 'DailyDictation',
    title: 'Short Stories Listening Drills',
    url: 'https://dailydictation.com/exercises',
    focusTag: 'Dictation',
    tierHint: 'Foundational',
    note: 'Open Short Stories in the exercise directory for bite-sized narrative clips that sharpen sentence accuracy by ear.',
    skills: ['listening'],
    sections: ['Short Stories'],
  },
  {
    id: 'dd-conversations',
    source: 'DailyDictation',
    title: 'Everyday Conversations Drills',
    url: 'https://dailydictation.com/exercises',
    focusTag: 'Dialogues',
    tierHint: 'Independent',
    note: 'Open Conversations in the exercise directory for turn-taking clips featuring contractions and casual stress patterns.',
    skills: ['listening', 'speaking'],
    sections: ['Conversations', 'Dialogues'],
  },
  {
    id: 'dd-news',
    source: 'DailyDictation',
    title: 'News Broadcast Dictation',
    url: 'https://dailydictation.com/exercises',
    focusTag: 'News',
    tierHint: 'Proficient',
    note: 'Open News in the exercise directory to practice transcribing formal spoken figures, names, and complex clauses.',
    skills: ['listening', 'reading'],
    sections: ['News & Global Briefs', 'News-Based Paragraphs'],
  },
  {
    id: 'dd-ipa',
    source: 'DailyDictation',
    title: 'IPA & Sound Recognition Drills',
    url: 'https://dailydictation.com/exercises',
    focusTag: 'Pronunciation',
    tierHint: 'Foundational',
    note: 'Open IPA in the exercise directory for minimal-pair drills separating confusing vowels and consonants.',
    skills: ['listening', 'speaking'],
    sections: ['Sounds & Minimal Pairs', 'Speaking Practice'],
  },

  // ---- MIT OpenCourseWare (Speaking, Technical Comm, Leadership, Critical Thinking) ----
  {
    id: 'mit-how-to-speak',
    source: 'MIT OCW',
    title: 'How to Speak (Presentation Craft)',
    url: 'https://ocw.mit.edu/courses/res-tll-005-how-to-speak-january-iap-2018/',
    focusTag: 'Course',
    tierHint: 'All Levels',
    note: 'Classic university lecture on opening strong, cycling ideas, structuring slides, and speaking with authority.',
    skills: ['speaking', 'life-skills'],
    sections: ['Monologue', 'Debates', 'Speaking Practice', 'Leadership and Cultural Intelligence', 'Innovation and Creativity'],
  },
  {
    id: 'mit-managers',
    source: 'MIT OCW',
    title: 'Communication for Managers',
    url: 'https://ocw.mit.edu/courses/15-280-communication-for-managers-fall-2016/',
    focusTag: 'Leadership',
    tierHint: 'Proficient',
    note: 'Open course covering executive memos, persuasive presentations, team dynamics, and stakeholder communication.',
    skills: ['writing', 'speaking', 'life-skills'],
    sections: ['Email Writing', 'Report Writing', 'Application Writing', 'Group Discussions', 'Leadership and Cultural Intelligence', 'Problem Solving and Decision Making', 'Ethicality'],
  },
  {
    id: 'mit-engineering-comm',
    source: 'MIT OCW',
    title: 'Effective Technical Communication',
    url: 'https://ocw.mit.edu/courses/res-16-9960-the-engineering-students-guide-to-effective-technical-communication-spring-2026/',
    focusTag: 'Technical',
    tierHint: 'Independent',
    note: 'Practical university guidance for turning technical ideas into crisp writing, visuals, and oral briefings.',
    skills: ['writing', 'reading', 'vocabulary', 'life-skills'],
    sections: ['Report Writing', 'Article Writing', 'Technical Vocabulary', 'Case Study', 'Critical Thinking and Metacognition', 'Human-AI Interaction'],
  },
  {
    id: 'mit-speech-comm',
    source: 'MIT OCW',
    title: 'Speech Communication Foundations',
    url: 'https://ocw.mit.edu/courses/6-541j-speech-communication-spring-2004/',
    focusTag: 'Phonetics',
    tierHint: 'Proficient',
    note: 'Deep background on how English speech sounds are produced, perceived, and distinguished.',
    skills: ['speaking', 'listening'],
    sections: ['Sounds & Minimal Pairs', 'Monologue', 'Speaking Practice'],
  },

  // ---- OER Commons (Reading, Writing, Communication, Ethics, Life Skills) ----
  {
    id: 'oer-pro-writing',
    source: 'OER Commons',
    title: 'Professional & Technical Writing Module',
    url: 'https://www.oercommons.org/authoring/54645-professional-and-technical-writing',
    focusTag: 'OER Module',
    tierHint: 'Independent',
    note: 'Open workplace-writing module covering drafting, revision habits, grammar refreshes, and ethical clarity.',
    skills: ['writing', 'reading', 'life-skills'],
    sections: ['Report Writing', 'Email Writing', 'Application Writing', 'Case Study', 'Ethicality', 'Human-AI Interaction'],
  },
  {
    id: 'oer-comm-skills',
    source: 'OER Commons',
    title: 'Introduction to Interpersonal Communication',
    url: 'https://www.oercommons.org/courses/introduction-to-interpersonal-communication-3',
    focusTag: 'OER Module',
    tierHint: 'Foundational',
    note: 'Open chapter set on active listening, perception, verbal and nonverbal cues, and constructive conflict management.',
    skills: ['life-skills', 'speaking', 'listening'],
    sections: ['Emotional Intelligence', 'Compassion', 'Resilience', 'Critical Thinking and Metacognition', 'Problem Solving and Decision Making', 'Innovation and Creativity', 'Leadership and Cultural Intelligence', 'Dialogues', 'Group Discussions'],
  },
  {
    id: 'oer-concise-speaking',
    source: 'OER Commons',
    title: 'Concise Public Speaking & Interviews',
    url: 'https://www.oercommons.org/authoring/60665-conveying-important-information-concisely-in-public-speaking-and-interviews',
    focusTag: 'Speaking',
    tierHint: 'Independent',
    note: 'Open lesson focused on delivering facts and viewpoints clearly in interviews, briefings, and group discussions.',
    skills: ['speaking', 'life-skills'],
    sections: ['Monologue', 'Debates', 'Speaking Practice', 'Group Discussions', 'Leadership and Cultural Intelligence'],
  },
  {
    id: 'oer-esl-reading',
    source: 'OER Commons',
    title: 'Reading Activities for Speed & Comprehension',
    url: 'https://www.oercommons.org/courses/reading-activities-for-speed-and-comprehension-esl-level-1',
    focusTag: 'Reader',
    tierHint: 'Foundational',
    note: 'Open reading module focused on skimming, scanning, tackling unfamiliar vocabulary, and steady reading speed.',
    skills: ['reading', 'vocabulary', 'writing'],
    sections: ['General Paragraphs', 'News-Based Paragraphs', 'Affixes', 'Synonyms', 'Antonyms', 'Paragraph Writing'],
  },
];

export function getStudyResourcesForSkill(skill: StudySkillKey): CuratedStudyResource[] {
  return CURATED_STUDY_RESOURCES.filter((item) => item.skills.includes(skill));
}

export function getStudyResourcesForSection(
  skill: StudySkillKey,
  sectionName: string,
): CuratedStudyResource[] {
  const norm = sectionName.trim().toLowerCase();
  const exact = CURATED_STUDY_RESOURCES.filter(
    (item) =>
      item.skills.includes(skill) &&
      item.sections?.some((s) => s.toLowerCase() === norm || norm.includes(s.toLowerCase())),
  );
  if (exact.length >= 2) return exact;
  // Supplement with general skill-level pointers so every section feels helpful and complete.
  const seen = new Set(exact.map((item) => item.id));
  const fallback = getStudyResourcesForSkill(skill).filter((item) => !seen.has(item.id));
  return [...exact, ...fallback].slice(0, Math.max(exact.length, 4));
}
