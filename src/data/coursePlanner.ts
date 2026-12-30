export type PlannerLevel = 'Foundational' | 'Independent' | 'Proficient';

export type PlannerSkillTag =
  | 'Grammar'
  | 'Vocabulary'
  | 'Listening'
  | 'Speaking'
  | 'Reading'
  | 'Writing'
  | 'Life Skills'
  | 'Practice';

export interface PlannerTopicItem {
  skill: PlannerSkillTag;
  topic: string;
  detail: string;
}

export interface PlannerWeek {
  week: number;
  month: 1 | 2 | 3 | 4 | 5 | 6;
  level: PlannerLevel;
  title: string;
  objective: string;
  hoursEstimate: string;
  items: PlannerTopicItem[];
  checkpoint: string;
}

export interface PlannerMonthMeta {
  month: 1 | 2 | 3 | 4 | 5 | 6;
  title: string;
  level: PlannerLevel;
  focus: string;
  weeksLabel: string;
}

export interface PlannerCoverageRow {
  skill: Exclude<PlannerSkillTag, 'Practice'>;
  sections: { name: string; weeks: string }[];
}

export const PLANNER_MONTHS: readonly PlannerMonthMeta[] = [
  {
    month: 1,
    title: 'Month 1: Core Foundations',
    level: 'Foundational',
    focus: 'Sentence mechanics, everyday vocabulary, phonetics basics, short listening stories, and self-awareness.',
    weeksLabel: 'Weeks 1 to 4',
  },
  {
    month: 2,
    title: 'Month 2: Daily Fluency Habits',
    level: 'Foundational',
    focus: 'Punctuation, practical emails, dialogues, minimal pairs, news intros, and collaborative habits.',
    weeksLabel: 'Weeks 5 to 8',
  },
  {
    month: 3,
    title: 'Month 3: Structured Communication',
    level: 'Independent',
    focus: 'Complex tenses, apartment and campus audio, group discussions, case studies, and decision making.',
    weeksLabel: 'Weeks 9 to 12',
  },
  {
    month: 4,
    title: 'Month 4: Argument, Tone & Application',
    level: 'Independent',
    focus: 'Reported clauses, academic announcements, articles, debates, role play, and leadership.',
    weeksLabel: 'Weeks 13 to 16',
  },
  {
    month: 5,
    title: 'Month 5: Analytical & Workplace Mastery',
    level: 'Proficient',
    focus: 'Science podcasts, working memory lectures, formal reports, essays, rebuttals, and critical reasoning.',
    weeksLabel: 'Weeks 17 to 20',
  },
  {
    month: 6,
    title: 'Month 6: Synthesis & Capstone Readiness',
    level: 'Proficient',
    focus: 'Full-speed multi-accent listening, phonetics mastery, showcase debates, mocks, and error-free revision.',
    weeksLabel: 'Weeks 21 to 25',
  },
];

export const PLANNER_WEEKS: readonly PlannerWeek[] = [
  // MONTH 1 (Foundational)
  {
    week: 1,
    month: 1,
    level: 'Foundational',
    title: 'Building Blocks & Sound Awareness',
    objective: 'Identify core parts of speech, decode word roots, follow a slow daily commute clip, and map basic IPA vowel sounds.',
    hoursEstimate: '5 to 6 hrs',
    items: [
      { skill: 'Grammar', topic: 'Parts of Speech', detail: 'Study Guide + Foundational quiz questions' },
      { skill: 'Vocabulary', topic: 'Affixes', detail: 'Common prefixes and suffixes at Foundational level' },
      { skill: 'Listening', topic: 'Short Stories: The Early Bus', detail: 'Full audio + Key Phrases + Comprehension + Transcript' },
      { skill: 'Speaking', topic: 'Learn Phonetics', detail: 'Vowel sound cards, silent letters spotlight, and UK/US audio' },
      { skill: 'Reading', topic: 'General Paragraphs', detail: 'Foundational short paragraph scan for main idea' },
    ],
    checkpoint: 'Complete 1 Grammar + 1 Vocabulary Foundational set and score 70%+ on The Early Bus.',
  },
  {
    week: 2,
    month: 1,
    level: 'Foundational',
    title: 'Everyday Actions & Clear Sentences',
    objective: 'Use present and past tenses accurately, swap basic synonyms, follow a cafe study-plan dialogue, and write unified paragraphs.',
    hoursEstimate: '5 to 6 hrs',
    items: [
      { skill: 'Grammar', topic: 'Tenses', detail: 'Study Guide: present, past, and simple future basics' },
      { skill: 'Vocabulary', topic: 'Synonyms', detail: 'Context clues and everyday synonym pairs' },
      { skill: 'Listening', topic: 'Conversations: Coffee Order & Study Plan', detail: 'Multi-speaker audio + Comprehension + Echo Gap' },
      { skill: 'Speaking', topic: 'Speaking Practice', detail: 'Read-aloud warm-up and falling-word pronunciation tiles' },
      { skill: 'Writing', topic: 'Paragraph Writing', detail: 'Topic sentence, supporting detail, and closing line' },
    ],
    checkpoint: 'Write 1 clear paragraph and complete 1 round of falling-word pronunciation tiles.',
  },
  {
    week: 3,
    month: 1,
    level: 'Foundational',
    title: 'Agreement, Vowel Pairs & Empathy',
    objective: 'Match subjects with singular/plural verbs, distinguish short vs long vowels in speech, and practise everyday emotional awareness.',
    hoursEstimate: '5 to 6 hrs',
    items: [
      { skill: 'Grammar', topic: 'Subject-Verb Agreement', detail: 'Study Guide + core singular/plural rules' },
      { skill: 'Vocabulary', topic: 'Antonyms', detail: 'Opposite-meaning pairs in everyday sentences' },
      { skill: 'Listening', topic: 'Sounds & Minimal Pairs: At the Ferry Terminal', detail: 'Full clip focusing on /i:/ vs /ɪ/ and /u:/ vs /ʊ/' },
      { skill: 'Speaking', topic: 'Dialogues', detail: 'Short turn-taking practice for daily campus situations' },
      { skill: 'Life Skills', topic: 'Emotional Intelligence', detail: 'Feeling category scenarios and reflection takeaways' },
    ],
    checkpoint: 'Clear any open mistakes in Grammar/Vocab and finish Emotional Intelligence scenarios.',
  },
  {
    week: 4,
    month: 1,
    level: 'Foundational',
    title: 'Articles, Video Audio & Month 1 Review',
    objective: 'Choose a/an/the correctly, apply Word of the Day vocabulary in sentences, analyse short video clips, and question assumptions.',
    hoursEstimate: '5 to 6 hrs',
    items: [
      { skill: 'Grammar', topic: 'Articles & Determiners', detail: 'Study Guide: a, an, the, and zero article basics' },
      { skill: 'Vocabulary', topic: 'Word of the Day', detail: 'Daily meanings, example sentences, and applications' },
      { skill: 'Listening', topic: 'Video MCQ Lessons', detail: 'Starter YouTube comprehension checks (Foundational)' },
      { skill: 'Life Skills', topic: 'Critical Thinking and Metacognition', detail: 'Thinking category: separating facts from assumptions' },
      { skill: 'Practice', topic: 'Mistakes & Practice Again', detail: 'Month 1 revision sweep across all missed items' },
    ],
    checkpoint: 'Clear pending Week 1 to 3 mistakes and build a 5-day Daily Drilling streak.',
  },

  // MONTH 2 (Foundational)
  {
    week: 5,
    month: 2,
    level: 'Foundational',
    title: 'Punctuation, Loanwords & Short Talks',
    objective: 'Apply commas, apostrophes, and end marks cleanly, recognise borrowed words, and deliver structured 45-second monologues.',
    hoursEstimate: '5 to 6 hrs',
    items: [
      { skill: 'Grammar', topic: 'Punctuation', detail: 'Study Guide: commas, periods, apostrophes, and colons' },
      { skill: 'Vocabulary', topic: 'Words from Other Languages', detail: 'Common loanwords used in daily English' },
      { skill: 'Listening', topic: 'Short Stories: Echo Gap Review', detail: 'Replay The Early Bus using Echo Gap at 0.9x or 1x' },
      { skill: 'Speaking', topic: 'Monologue', detail: 'Brief personal talk with clear opening and closing' },
      { skill: 'Reading', topic: 'General Paragraphs (Broadsheet)', detail: 'Articles of Note short reading passages' },
    ],
    checkpoint: 'Score 75%+ on Punctuation and submit 1 Monologue recording.',
  },
  {
    week: 6,
    month: 2,
    level: 'Foundational',
    title: 'Acronyms, Stress Patterns & Emails',
    objective: 'Interpret common abbreviations and acronyms, track word stress and diphthongs, and draft polite everyday emails.',
    hoursEstimate: '5 to 6 hrs',
    items: [
      { skill: 'Grammar', topic: 'Tenses', detail: 'Past simple vs present perfect Foundational practice' },
      { skill: 'Vocabulary', topic: 'Abbreviations and Acronyms', detail: 'Campus, email, and workplace short forms' },
      { skill: 'Listening', topic: 'Conversations: Dictation Type', detail: 'Listen to natural contractions and type key lines' },
      { skill: 'Speaking', topic: 'Learn Phonetics', detail: 'Diphthongs, syllable stress, and Learn Phonetics quiz' },
      { skill: 'Writing', topic: 'Email Writing', detail: 'Subject line, greeting, clear request, and sign-off' },
    ],
    checkpoint: 'Complete 1 polite Email Writing prompt and pass 1 Learn Phonetics quiz.',
  },
  {
    week: 7,
    month: 2,
    level: 'Foundational',
    title: 'Clauses, Homophones & Compassion',
    objective: 'Combine simple ideas into clear clauses, introduce core technical terms, separate homophones by context, and read news briefs.',
    hoursEstimate: '5 to 6 hrs',
    items: [
      { skill: 'Grammar', topic: 'Sentences, Clauses & Reporting', detail: 'Study Guide: simple, compound, and complex starters' },
      { skill: 'Vocabulary', topic: 'Technical Vocabulary', detail: 'Foundational science, tech, and lab terms' },
      { skill: 'Listening', topic: 'Sounds & Minimal Pairs: School Parcel Delivery', detail: 'Homophones (their/there, weather/whether) in dialogue' },
      { skill: 'Reading', topic: 'News-Based Paragraphs', detail: 'Foundational factual news reading check' },
      { skill: 'Life Skills', topic: 'Compassion', detail: 'Feeling category: empathetic listening and responses' },
    ],
    checkpoint: 'Finish School Parcel Delivery comprehension and review connected-speech Ear Notes.',
  },
  {
    week: 8,
    month: 2,
    level: 'Foundational',
    title: 'Foundational Tier Consolidation',
    objective: 'Solidify all 6 Grammar and 6 Vocabulary sections at Foundational tier, build teamwork skills, and prepare for Independent tasks.',
    hoursEstimate: '6 hrs',
    items: [
      { skill: 'Grammar', topic: 'All 6 Grammar Sections', detail: 'Mixed Foundational sweep using Study Guides' },
      { skill: 'Vocabulary', topic: 'All 6 Vocabulary Sections', detail: 'Daily Drilling and Word of the Day review' },
      { skill: 'Speaking', topic: 'Speaking Practice', detail: 'Timed pronunciation check with UK/US variants' },
      { skill: 'Life Skills', topic: 'Teamwork', detail: 'Collaborating category: clear roles and feedback' },
      { skill: 'Practice', topic: 'Live Battle & Mistakes', detail: 'Friendly Live Battle review + clear remaining errors' },
    ],
    checkpoint: 'Reach Foundational mastery readiness across core skills before starting Month 3.',
  },

  // MONTH 3 (Independent)
  {
    week: 9,
    month: 3,
    level: 'Independent',
    title: 'Narrative Flow, Case Studies & Discussions',
    objective: 'Control multi-clause tense shifts, follow longer campus narratives, take turns smoothly in group discussions, and unpack case studies.',
    hoursEstimate: '6 hrs',
    items: [
      { skill: 'Grammar', topic: 'Tenses', detail: 'Independent sequence of tenses and aspect precision' },
      { skill: 'Vocabulary', topic: 'Affixes', detail: 'Intermediate roots and academic word families' },
      { skill: 'Listening', topic: 'Short Stories: The Quiet Corner', detail: 'Full 45-second audio + Comprehension + Transcript' },
      { skill: 'Speaking', topic: 'Group Discussions', detail: 'Adding points, interrupting politely, and summarizing' },
      { skill: 'Reading', topic: 'Case Study', detail: 'Case Studies & Reviews: identifying problem and solution' },
    ],
    checkpoint: 'Complete The Quiet Corner with 70%+ and finish 1 Case Study reading set.',
  },
  {
    week: 10,
    month: 3,
    level: 'Independent',
    title: 'Tricky Agreement, Calls & Decisions',
    objective: 'Solve collective-noun agreement cases, follow fast phone enquiries, write professional emails, and weigh structured trade-offs.',
    hoursEstimate: '6 hrs',
    items: [
      { skill: 'Grammar', topic: 'Subject-Verb Agreement', detail: 'Independent indefinite pronouns and intervening phrases' },
      { skill: 'Vocabulary', topic: 'Synonyms', detail: 'Formal vs neutral register nuance' },
      { skill: 'Listening', topic: 'Conversations: Checking an Apartment Listing', detail: 'Two-speaker phone call across UK/US accents' },
      { skill: 'Writing', topic: 'Email Writing', detail: 'Workplace follow-ups, clarifications, and polite tone' },
      { skill: 'Life Skills', topic: 'Problem Solving and Decision Making', detail: 'Thinking category: root-cause analysis and criteria' },
    ],
    checkpoint: 'Submit 1 Independent Email Writing response and complete Apartment Listing Echo Gap.',
  },
  {
    week: 11,
    month: 3,
    level: 'Independent',
    title: 'Radio Bulletins, UK/US Phonetics & News',
    objective: 'Track determiners in factual reports, decode radio news pacing, contrast UK vs US pronunciation, and analyse reported dispatches.',
    hoursEstimate: '6 hrs',
    items: [
      { skill: 'Grammar', topic: 'Articles & Determiners', detail: 'Independent quantifiers and specific reference rules' },
      { skill: 'Vocabulary', topic: 'Antonyms', detail: 'Subtle contrast adjectives for balanced writing' },
      { skill: 'Listening', topic: 'News & Global Briefs: Cooling Cities With Shade', detail: 'Local radio bulletin + Comprehension + Ear Notes' },
      { skill: 'Speaking', topic: 'Learn Phonetics', detail: 'UK vs US IPA quiz focus and word stress drill' },
      { skill: 'Reading', topic: 'News-Based Paragraphs', detail: 'Broadsheet reported dispatches and inference checks' },
    ],
    checkpoint: 'Pass Cooling Cities With Shade at 1x speed and score 80%+ on UK/US Phonetics quiz.',
  },
  {
    week: 12,
    month: 3,
    level: 'Independent',
    title: 'Applications, Technical Terms & Resilience',
    objective: 'Punctuate complex lists and parenthetical phrases, apply formal application structures, and practise calm recovery under setbacks.',
    hoursEstimate: '6 hrs',
    items: [
      { skill: 'Grammar', topic: 'Punctuation', detail: 'Semicolons, dashes in quotes, and complex commas' },
      { skill: 'Vocabulary', topic: 'Technical Vocabulary', detail: 'Independent domain terminology in context' },
      { skill: 'Listening', topic: 'Video MCQ Lessons', detail: 'Independent YouTube comprehension tracks' },
      { skill: 'Writing', topic: 'Application Writing', detail: 'Formal purpose, credentials, dates, and polite close' },
      { skill: 'Life Skills', topic: 'Resilience', detail: 'Feeling category: staying steady through pressure' },
    ],
    checkpoint: 'Submit 1 Application Writing draft and review Month 3 Correctness Prizing stats.',
  },

  // MONTH 4 (Independent)
  {
    week: 13,
    month: 4,
    level: 'Independent',
    title: 'Announcements, Essays & First Debates',
    objective: 'Transform direct speech into reported clauses, catch dates/numbers in public announcements, read persuasive essays, and structure debate claims.',
    hoursEstimate: '6 to 7 hrs',
    items: [
      { skill: 'Grammar', topic: 'Sentences, Clauses & Reporting', detail: 'Independent relative clauses and indirect speech' },
      { skill: 'Vocabulary', topic: 'Words from Other Languages', detail: 'Academic and civic loanwords in context' },
      { skill: 'Listening', topic: 'Academic & Lectures: Welcome Week Announcement', detail: 'Capturing rooms, times, and instructions on one listen' },
      { skill: 'Speaking', topic: 'Debates', detail: 'Opening stance, supporting evidence, and respectful framing' },
      { skill: 'Reading', topic: 'Essay', detail: 'Essays & Opinions: identifying thesis and counterclaims' },
    ],
    checkpoint: 'Complete Welcome Week Announcement and practice 1 Debate prompt.',
  },
  {
    week: 14,
    month: 4,
    level: 'Independent',
    title: 'Modifiers, Articles & Leadership',
    objective: 'Avoid misplaced modifiers, interpret domain acronyms, decode silent letters quickly, write engaging articles, and practise leadership habits.',
    hoursEstimate: '6 to 7 hrs',
    items: [
      { skill: 'Grammar', topic: 'Parts of Speech', detail: 'Independent modifiers, gerunds, and pronoun case' },
      { skill: 'Vocabulary', topic: 'Abbreviations and Acronyms', detail: 'Formal institutional and technical acronyms' },
      { skill: 'Listening', topic: 'Sounds & Minimal Pairs: Silent Letters Focus', detail: 'Replay School Parcel Delivery in Dictation Type mode' },
      { skill: 'Writing', topic: 'Article Writing', detail: 'Headline, hook, structured subpoints, and takeaway' },
      { skill: 'Life Skills', topic: 'Leadership', detail: 'Collaborating category: ownership, clarity, and delegation' },
    ],
    checkpoint: 'Submit 1 Article Writing piece and complete Leadership scenario questions.',
  },
  {
    week: 15,
    month: 4,
    level: 'Independent',
    title: 'Role Play, Dictation & Creative Thinking',
    objective: 'Transcribe full continuous passages with fewer hints, adapt tone across workplace role play, and reframe constraints creatively.',
    hoursEstimate: '6 to 7 hrs',
    items: [
      { skill: 'Grammar', topic: 'Grammar Study Guides', detail: 'Targeted review of weak Independent rules' },
      { skill: 'Vocabulary', topic: 'Word of the Day', detail: 'Apply 7 new words inside written sentences' },
      { skill: 'Listening', topic: 'Full-Audio Dictation Type', detail: 'Practice The Quiet Corner or Cooling Cities without hints' },
      { skill: 'Speaking', topic: 'Role Play', detail: 'Realistic workplace and campus problem scenarios' },
      { skill: 'Life Skills', topic: 'Innovation and Creativity', detail: 'Thinking category: prototyping ideas under constraints' },
    ],
    checkpoint: 'Complete 1 full-passage Dictation Type clip and 1 Role Play exchange.',
  },
  {
    week: 16,
    month: 4,
    level: 'Independent',
    title: 'Independent Tier Checkpoint & Ethics',
    objective: 'Synthesize Reading case studies and news reports under timed conditions, assess everyday ethical choices, and clear pending mistakes.',
    hoursEstimate: '6 to 7 hrs',
    items: [
      { skill: 'Practice', topic: 'Assignments & Mixed Practice', detail: 'Timed Independent checkpoint across core skills' },
      { skill: 'Speaking', topic: 'Speaking Practice', detail: 'Read-aloud fluency check and Shadow Read comparison' },
      { skill: 'Reading', topic: 'Case Study & News-Based Paragraphs', detail: 'Cross-text summary and detail verification' },
      { skill: 'Life Skills', topic: 'Ethicality', detail: 'Collaborating category: integrity and fair judgment' },
      { skill: 'Practice', topic: 'Mistakes Clearance', detail: 'Clear unresolved Independent errors to zero' },
    ],
    checkpoint: 'Complete Month 4 checkpoint before stepping up to Proficient modules.',
  },

  // MONTH 5 (Proficient)
  {
    week: 17,
    month: 5,
    level: 'Proficient',
    title: 'Science Podcasts, Rebuttals & Arguments',
    objective: 'Handle nuanced verb aspect, unpack technical science interviews, craft pointed debate rebuttals, and read dense opinion essays.',
    hoursEstimate: '7 hrs',
    items: [
      { skill: 'Grammar', topic: 'Tenses', detail: 'Proficient conditionals, aspect, and subtle shifts' },
      { skill: 'Vocabulary', topic: 'Technical Vocabulary', detail: 'High-register engineering, policy, and research terms' },
      { skill: 'Listening', topic: 'News & Global Briefs: Storing Noon Sunlight', detail: 'Host/analyst podcast at 1x and 1.15x speed' },
      { skill: 'Speaking', topic: 'Debates', detail: 'Counter-arguments, evidence probing, and concise framing' },
      { skill: 'Reading', topic: 'Essay', detail: 'Proficient Essays & Opinions inference questions' },
    ],
    checkpoint: 'Score 75%+ on Storing Noon Sunlight and finish 1 Proficient Essay reading set.',
  },
  {
    week: 18,
    month: 5,
    level: 'Proficient',
    title: 'Academic Lectures & Formal Reports',
    objective: 'Parse embedded clauses smoothly, take structured notes from mini-lectures, write objective reports, and audit reasoning flaws.',
    hoursEstimate: '7 hrs',
    items: [
      { skill: 'Grammar', topic: 'Sentences, Clauses & Reporting', detail: 'Proficient inversion, conditionals, and academic reporting' },
      { skill: 'Vocabulary', topic: 'Synonyms', detail: 'Exact academic register and connotation control' },
      { skill: 'Listening', topic: 'Academic & Lectures: Mini-Lecture: Working Memory', detail: 'Full 55-second lecture + Comprehension + Ear Notes' },
      { skill: 'Writing', topic: 'Report Writing', detail: 'Executive summary, findings, data cues, and recommendations' },
      { skill: 'Life Skills', topic: 'Critical Thinking and Metacognition', detail: 'Advanced bias spotting and evidence evaluation' },
    ],
    checkpoint: 'Submit 1 structured Report Writing draft and pass Mini-Lecture: Working Memory.',
  },
  {
    week: 19,
    month: 5,
    level: 'Proficient',
    title: 'Shadowing, Moderation & Field Analyses',
    objective: 'Refine punctuation and agreement in dense prose, shadow full audio passages aloud, guide group discussions, and critique field studies.',
    hoursEstimate: '7 hrs',
    items: [
      { skill: 'Grammar', topic: 'Subject-Verb Agreement & Punctuation', detail: 'Proficient editing drills for long sentences' },
      { skill: 'Vocabulary', topic: 'Affixes', detail: 'Greek/Latin stems for decoding unfamiliar terms' },
      { skill: 'Listening', topic: 'Shadow Read (Full Passages)', detail: 'Echo multi-speaker audio closely for rhythm and intonation' },
      { skill: 'Speaking', topic: 'Group Discussions', detail: 'Moderating peers, balancing voices, and closing cleanly' },
      { skill: 'Reading', topic: 'Case Study', detail: 'Proficient field analyses and risk-trade-off synthesis' },
    ],
    checkpoint: 'Score 75%+ on Shadow Read accuracy and complete 1 Proficient Case Study.',
  },
  {
    week: 20,
    month: 5,
    level: 'Proficient',
    title: 'Persuasive Essays & Precision Editing',
    objective: 'Audit determiners and word choice cleanly, decode fast video commentary, compose structured persuasive essays, and apply decision matrices.',
    hoursEstimate: '7 hrs',
    items: [
      { skill: 'Grammar', topic: 'Articles & Determiners', detail: 'Proficient zero-article and abstract noun usage' },
      { skill: 'Vocabulary', topic: 'Antonyms', detail: 'Academic polarity and nuanced contrast pairs' },
      { skill: 'Listening', topic: 'Video MCQ Lessons', detail: 'Proficient TED-Ed and BBC style comprehension sets' },
      { skill: 'Writing', topic: 'Essay Writing', detail: 'Thesis, evidence paragraphs, counter-view, and synthesis' },
      { skill: 'Life Skills', topic: 'Problem Solving and Decision Making', detail: 'Multi-factor trade-off decisions under uncertainty' },
    ],
    checkpoint: 'Submit 1 Proficient Essay Writing piece and review teacher feedback notes.',
  },

  // MONTH 6 (Proficient)
  {
    week: 21,
    month: 6,
    level: 'Proficient',
    title: 'Multi-Accent Mastery & Phonetics Quiz',
    objective: 'Switch effortlessly across US, UK, IN, and AU voices at 1.15x speed, master IPA/silent-letter quizzes, and polish publication-style articles.',
    hoursEstimate: '7 hrs',
    items: [
      { skill: 'Grammar', topic: 'All 6 Grammar Sections', detail: 'Proficient rapid-fire review via mixed practice' },
      { skill: 'Vocabulary', topic: 'Words from Other Languages & Acronyms', detail: 'Cross-disciplinary fluency sweep' },
      { skill: 'Listening', topic: 'Accent & Speed Switch Lab', detail: 'Re-listen to Proficient clips across UK/US/IN/AU at 1.15x' },
      { skill: 'Speaking', topic: 'Learn Phonetics', detail: 'Full mixed quiz: silent letters, UK/US, IPA match, stress' },
      { skill: 'Writing', topic: 'Article Writing', detail: 'Analytical commentary with clear audience voice' },
    ],
    checkpoint: 'Complete Proficient clips across at least 2 accents and pass Learn Phonetics mixed quiz.',
  },
  {
    week: 22,
    month: 6,
    level: 'Proficient',
    title: 'Workplace Writing & Emotional Steadiness',
    objective: 'Produce crisp reports and applications together, stay composed across realistic role plays, and connect all 3 Feeling skills.',
    hoursEstimate: '7 hrs',
    items: [
      { skill: 'Reading', topic: 'News-Based Paragraphs', detail: 'Rapid fact/inference check across current dispatches' },
      { skill: 'Writing', topic: 'Report Writing & Application Writing', detail: 'Workplace packet combining formal report and cover note' },
      { skill: 'Speaking', topic: 'Dialogues & Role Play', detail: 'High-stakes negotiation, apology, and client call scenarios' },
      { skill: 'Life Skills', topic: 'Feeling Category Review', detail: 'Emotional Intelligence, Compassion, and Resilience together' },
    ],
    checkpoint: 'Finish 2 polished workplace writing drafts and complete the Feeling review.',
  },
  {
    week: 23,
    month: 6,
    level: 'Proficient',
    title: 'Mock Assessments, Arena & Collaborating',
    objective: 'Perform consistently under timed assignments, compete across non-Speaking Live Battle modes, and sharpen ethical leadership habits.',
    hoursEstimate: '7 hrs',
    items: [
      { skill: 'Practice', topic: 'Assignments', detail: 'Full timed mixed mock assessment across all skills' },
      { skill: 'Practice', topic: 'Live Battle Arena', detail: 'Multi-skill review challenges for speed and accuracy' },
      { skill: 'Life Skills', topic: 'Collaborating Category Review', detail: 'Leadership, Teamwork, and Ethicality scenarios' },
      { skill: 'Practice', topic: 'Mistakes & Practice Again', detail: 'Bring pending Mistakes count down to zero' },
    ],
    checkpoint: 'Finish timed mock assessment and clear all pending Mistakes.',
  },
  {
    week: 24,
    month: 6,
    level: 'Proficient',
    title: 'Capstone Showcase & Ongoing Drilling Plan',
    objective: 'Deliver a polished monologue or debate showcase, complete a final capstone essay, and lock in a sustainable post-course routine.',
    hoursEstimate: '6 to 7 hrs',
    items: [
      { skill: 'Speaking', topic: 'Monologue & Debates Showcase', detail: 'Final recorded presentation with fluency/clarity check' },
      { skill: 'Writing', topic: 'Essay Writing Capstone', detail: 'Final edited essay integrating grammar and register control' },
      { skill: 'Listening', topic: 'Full Listening Check', detail: '1 Foundational, 1 Independent, and 1 Proficient clip recap' },
      { skill: 'Reading', topic: 'Broadsheet Synthesis', detail: 'Compare 1 Case Study with 1 Essays & Opinions piece' },
      { skill: 'Practice', topic: 'Daily Drilling & Correctness Prizing', detail: 'Maintain streak and plan ongoing review schedule' },
    ],
    checkpoint: 'Complete Capstone showcase and review progress summary across all 9 skill areas.',
  },
  {
    week: 25,
    month: 6,
    level: 'Proficient',
    title: 'Final Review, Feedback & Next-Step Plan',
    objective: 'Close out all teacher remarks, confirm zero unresolved mistakes across every skill, and build a lasting self-study rhythm.',
    hoursEstimate: '5 to 6 hrs',
    items: [
      { skill: 'Listening', topic: 'Custom & Proficient Replay Check', detail: 'Revisit 1 teacher audio lesson or Proficient clip without transcript' },
      { skill: 'Speaking', topic: 'Learn Phonetics & Pronunciation Recap', detail: 'Quick final check on tricky stress, silent letters, and UK/US contrasts' },
      { skill: 'Writing', topic: 'Feedback Revision Pass', detail: 'Revise your strongest Essay, Report, or Email using teacher comments' },
      { skill: 'Reading', topic: 'Personal Broadsheet Pick', detail: 'Read 1 Essay or Case Study of choice and summarize 3 key takeaways' },
      { skill: 'Practice', topic: 'Final Zero-Mistake Sweep', detail: 'Confirm Mistakes cleared, review Leaderboard & Correctness Prizing, and set post-course goals' },
    ],
    checkpoint: 'Finish Week 25 reflection checklist and archive your completed 25-week study plan.',
  },
];

export const PLANNER_COVERAGE_MATRIX: readonly PlannerCoverageRow[] = [
  {
    skill: 'Grammar',
    sections: [
      { name: 'Parts of Speech', weeks: 'W1, W8, W14, W21' },
      { name: 'Tenses', weeks: 'W2, W6, W8, W9, W17, W21' },
      { name: 'Subject-Verb Agreement', weeks: 'W3, W8, W10, W19, W21' },
      { name: 'Articles & Determiners', weeks: 'W4, W8, W11, W20, W21' },
      { name: 'Sentences, Clauses & Reporting', weeks: 'W7, W8, W13, W18, W21' },
      { name: 'Punctuation', weeks: 'W5, W8, W12, W19, W21' },
    ],
  },
  {
    skill: 'Vocabulary',
    sections: [
      { name: 'Affixes', weeks: 'W1, W8, W9, W19' },
      { name: 'Synonyms', weeks: 'W2, W8, W10, W18' },
      { name: 'Antonyms', weeks: 'W3, W8, W11, W20' },
      { name: 'Words from Other Languages', weeks: 'W5, W8, W13, W21' },
      { name: 'Abbreviations and Acronyms', weeks: 'W6, W8, W14, W21' },
      { name: 'Technical Vocabulary', weeks: 'W7, W8, W12, W17' },
      { name: 'Word of the Day', weeks: 'W4, W8, W15' },
    ],
  },
  {
    skill: 'Listening',
    sections: [
      { name: 'Short Stories', weeks: 'W1, W5, W9, W24' },
      { name: 'Conversations', weeks: 'W2, W6, W10, W21' },
      { name: 'Sounds & Minimal Pairs', weeks: 'W3, W7, W14' },
      { name: 'News & Global Briefs', weeks: 'W11, W15, W17, W21' },
      { name: 'Academic & Lectures', weeks: 'W13, W18, W19, W24, W25' },
      { name: 'Video MCQ Lessons', weeks: 'W4, W12, W20' },
    ],
  },
  {
    skill: 'Speaking',
    sections: [
      { name: 'Learn Phonetics', weeks: 'W1, W6, W11, W21, W25' },
      { name: 'Speaking Practice & Tiles', weeks: 'W2, W8, W16' },
      { name: 'Dialogues', weeks: 'W3, W22' },
      { name: 'Monologue', weeks: 'W5, W24' },
      { name: 'Group Discussions', weeks: 'W9, W19' },
      { name: 'Debates', weeks: 'W13, W17, W24' },
      { name: 'Role Play', weeks: 'W15, W22' },
    ],
  },
  {
    skill: 'Reading',
    sections: [
      { name: 'General Paragraphs', weeks: 'W1, W5' },
      { name: 'News-Based Paragraphs', weeks: 'W7, W11, W16, W22' },
      { name: 'Case Study', weeks: 'W9, W16, W19, W24' },
      { name: 'Essay', weeks: 'W13, W17, W24, W25' },
    ],
  },
  {
    skill: 'Writing',
    sections: [
      { name: 'Paragraph Writing', weeks: 'W2' },
      { name: 'Email Writing', weeks: 'W6, W10' },
      { name: 'Application Writing', weeks: 'W12, W22' },
      { name: 'Article Writing', weeks: 'W14, W21' },
      { name: 'Report Writing', weeks: 'W18, W22' },
      { name: 'Essay Writing', weeks: 'W20, W24, W25' },
    ],
  },
  {
    skill: 'Life Skills',
    sections: [
      { name: 'Critical Thinking and Metacognition', weeks: 'W4, W18' },
      { name: 'Problem Solving and Decision Making', weeks: 'W10, W20' },
      { name: 'Innovation and Creativity', weeks: 'W15' },
      { name: 'Emotional Intelligence', weeks: 'W3, W22' },
      { name: 'Compassion', weeks: 'W7, W22' },
      { name: 'Resilience', weeks: 'W12, W22' },
      { name: 'Leadership', weeks: 'W14, W23' },
      { name: 'Teamwork', weeks: 'W8, W23' },
      { name: 'Ethicality', weeks: 'W16, W23' },
    ],
  },
];
