export type DictationCefr = 'A1-A2' | 'B1-B2' | 'C1-C2';

export type DictationTrackId =
  | 'short-stories'
  | 'conversations'
  | 'news-briefs'
  | 'academic-ielts'
  | 'minimal-pairs';

export interface DictationSentence {
  id: string;
  text: string;
  speaker?: string;
  /** Key focus words hidden in CLSL's Echo Gap mode. */
  focusWords: string[];
  /** Key pronunciation / connected speech badge shown after checking. */
  ipaFocus: string;
  /** Short coaching tip explaining what makes this sentence tricky to hear. */
  earNote: string;
}

export interface DictationLesson {
  id: string;
  trackId: DictationTrackId;
  title: string;
  cefr: DictationCefr;
  summary: string;
  durationLabel: string;
  sentences: DictationSentence[];
}

export interface DictationTrackMeta {
  id: DictationTrackId;
  label: string;
  tagline: string;
  badge: string;
  levels: DictationCefr[];
}

export const DICTATION_TRACKS: readonly DictationTrackMeta[] = [
  {
    id: 'short-stories',
    label: 'Short Stories',
    tagline: 'Everyday narratives to train pacing, past forms, and natural phrasing.',
    badge: 'Narrative Flow',
    levels: ['A1-A2', 'B1-B2'],
  },
  {
    id: 'conversations',
    label: 'Conversations',
    tagline: 'Real-life campus and workplace dialogues with natural contractions.',
    badge: 'Daily Speech',
    levels: ['A1-A2', 'B1-B2'],
  },
  {
    id: 'news-briefs',
    label: 'News & Global Briefs',
    tagline: 'Crisp factual reports covering science, cities, and technology.',
    badge: 'Report Cadence',
    levels: ['B1-B2', 'C1-C2'],
  },
  {
    id: 'academic-ielts',
    label: 'Academic & IELTS',
    tagline: 'Seminar explanations, dates, quantities, and structured arguments.',
    badge: 'Exam Ready',
    levels: ['B1-B2', 'C1-C2'],
  },
  {
    id: 'minimal-pairs',
    label: 'Sounds & Minimal Pairs',
    tagline: 'Spot tricky vowel contrasts, silent letters, and linked words.',
    badge: 'Ear Precision',
    levels: ['A1-A2', 'B1-B2'],
  },
];

export const DICTATION_LESSONS: readonly DictationLesson[] = [
  // Short Stories
  {
    id: 'ss-morning-bus',
    trackId: 'short-stories',
    title: 'The Early Bus',
    cefr: 'A1-A2',
    summary: 'Follow a student who catches an earlier bus and discovers a calmer morning.',
    durationLabel: '3 min',
    sentences: [
      {
        id: 'ss-mb-1',
        text: 'Last Monday I woke up twenty minutes earlier than usual.',
        focusWords: ['twenty', 'earlier', 'usual'],
        ipaFocus: '/ˈɜː.li.ər/ linked to "than"',
        earNote: 'Notice how "than" shrinks to a quick weak /ðən/ right after "earlier".',
      },
      {
        id: 'ss-mb-2',
        text: 'The streets were quiet and the bakery doors had just opened.',
        focusWords: ['quiet', 'bakery', 'opened'],
        ipaFocus: '/ˈkwaɪ.ət/ vs "quite"',
        earNote: 'Listen for two syllables in "quiet" and the soft final /d/ on "opened".',
      },
      {
        id: 'ss-mb-3',
        text: 'I bought a warm cup of tea and sat by the window.',
        focusWords: ['bought', 'warm', 'window'],
        ipaFocus: 'Silent "gh" in "bought"',
        earNote: '"Cup of" often blends together as "cuppa" in fast connected speech.',
      },
      {
        id: 'ss-mb-4',
        text: 'Arriving early gave me time to review my notes without rushing.',
        focusWords: ['arriving', 'review', 'rushing'],
        ipaFocus: 'Weak "to" -> /tə/',
        earNote: 'Speakers compress "time to review" so "to" sounds short and unstressed.',
      },
    ],
  },
  {
    id: 'ss-library-key',
    trackId: 'short-stories',
    title: 'The Quiet Corner',
    cefr: 'B1-B2',
    summary: 'A short reflection on building focus in a busy university library.',
    durationLabel: '4 min',
    sentences: [
      {
        id: 'ss-lk-1',
        text: 'Every afternoon she climbed to the third floor where nobody answered phone calls.',
        focusWords: ['afternoon', 'third', 'nobody'],
        ipaFocus: 'Initial /θ/ in "third"',
        earNote: 'Watch the weak ending of "where" linking smoothly into "nobody".',
      },
      {
        id: 'ss-lk-2',
        text: 'Although the chairs were old, the wide wooden tables kept her organized.',
        focusWords: ['although', 'wooden', 'organized'],
        ipaFocus: 'Voiced /ð/ in "although"',
        earNote: 'The final /z/ sound in "organized" carries softly before the final /d/.',
      },
      {
        id: 'ss-lk-3',
        text: 'Whenever she felt distracted, she wrote the next small task on paper.',
        focusWords: ['whenever', 'distracted', 'wrote'],
        ipaFocus: 'Silent "w" in "wrote"',
        earNote: '"Wrote" sounds identical to "rote", so context signals the past tense verb.',
      },
      {
        id: 'ss-lk-4',
        text: 'By the end of the semester, that simple habit had doubled her confidence.',
        focusWords: ['semester', 'habit', 'doubled'],
        ipaFocus: 'Reduced "of the" -> /əv ðə/',
        earNote: 'Function words "of the" rarely receive full stress; anchor on "end" and "semester".',
      },
    ],
  },

  // Conversations
  {
    id: 'cv-study-group',
    trackId: 'conversations',
    title: 'Planning a Study Group',
    cefr: 'A1-A2',
    summary: 'Two classmates agree on a time, room, and agenda for exam prep.',
    durationLabel: '3 min',
    sentences: [
      {
        id: 'cv-sg-1',
        speaker: 'Maya',
        text: 'Are you free after class on Thursday to practice our presentation?',
        focusWords: ['free', 'Thursday', 'presentation'],
        ipaFocus: 'Linking "after class"',
        earNote: '"Are you" often reduces to /ər jə/ at the start of casual questions.',
      },
      {
        id: 'cv-sg-2',
        speaker: 'Devon',
        text: 'I can meet at four thirty, as long as we finish before six.',
        focusWords: ['thirty', 'finish', 'before'],
        ipaFocus: 'Flapped /t/ in "thirty"',
        earNote: 'In American accents, the middle "t" in "thirty" and "meet at" taps lightly.',
      },
      {
        id: 'cv-sg-3',
        speaker: 'Maya',
        text: 'Perfect, I will book the small room near the stairs and bring the slides.',
        focusWords: ['perfect', 'stairs', 'slides'],
        ipaFocus: 'Cluster /sl/ in "slides"',
        earNote: 'Listen for the quick contraction style of "I will" linking directly into "book".',
      },
      {
        id: 'cv-sg-4',
        speaker: 'Devon',
        text: 'Thanks a lot, I will also write down two questions for our feedback round.',
        focusWords: ['write', 'questions', 'feedback'],
        ipaFocus: 'Silent "w" in "write"',
        earNote: '"Thanks a lot" runs together with smooth consonant-to-vowel linking.',
      },
    ],
  },
  {
    id: 'cv-project-check',
    trackId: 'conversations',
    title: 'Project Check-In',
    cefr: 'B1-B2',
    summary: 'A team lead and teammate coordinate deadlines without last-minute panic.',
    durationLabel: '4 min',
    sentences: [
      {
        id: 'cv-pc-1',
        speaker: 'Nadia',
        text: 'Could you walk me through the updated budget before tomorrow morning?',
        focusWords: ['through', 'updated', 'budget'],
        ipaFocus: 'Silent "d" feel in "budget"',
        earNote: '"Could you" often blends into a soft /kʊdʒə/ sound in everyday meetings.',
      },
      {
        id: 'cv-pc-2',
        speaker: 'Arjun',
        text: 'Sure, I have already flagged two costs that might exceed our original estimate.',
        focusWords: ['already', 'exceed', 'estimate'],
        ipaFocus: 'Noun stress: ES-ti-mate',
        earNote: 'As a noun, "estimate" ends with a weak /mət/, unlike the verb ending /meɪt/.',
      },
      {
        id: 'cv-pc-3',
        speaker: 'Nadia',
        text: 'Great catch, let us review those numbers together so we avoid surprises later.',
        focusWords: ['review', 'numbers', 'avoid'],
        ipaFocus: 'Weak "so we" glide',
        earNote: 'The /s/ at the end of "surprises" is easy to miss right before "later".',
      },
      {
        id: 'cv-pc-4',
        speaker: 'Arjun',
        text: 'I will share the revised sheet right after lunch and highlight each change.',
        focusWords: ['revised', 'highlight', 'change'],
        ipaFocus: 'Silent "gh" in "right" and "highlight"',
        earNote: 'Listen for the /d/ ending on "revised" before the "sh" in "sheet".',
      },
    ],
  },

  // News & Global Briefs
  {
    id: 'nb-urban-trees',
    trackId: 'news-briefs',
    title: 'Cooling Cities With Trees',
    cefr: 'B1-B2',
    summary: 'How city planners lower street temperatures using shaded corridors.',
    durationLabel: '4 min',
    sentences: [
      {
        id: 'nb-ut-1',
        text: 'Several growing cities are planting native trees along crowded bus routes.',
        focusWords: ['several', 'native', 'crowded'],
        ipaFocus: 'Reduced middle syllable "sev-ral"',
        earNote: 'Newsreaders often say "several" almost as two syllables during brisk headlines.',
      },
      {
        id: 'nb-ut-2',
        text: 'Researchers found that continuous shade can lower pavement heat by four degrees.',
        focusWords: ['continuous', 'pavement', 'degrees'],
        ipaFocus: 'Stress: con-TIN-u-ous',
        earNote: 'Anchor on stressed content words: "shade", "lower", "pavement", "four degrees".',
      },
      {
        id: 'nb-ut-3',
        text: 'Residents also report calmer sidewalks and cleaner air near local schools.',
        focusWords: ['residents', 'sidewalks', 'cleaner'],
        ipaFocus: 'Silent "l" in "calmer"',
        earNote: 'Watch the final "s" in "residents" and "sidewalks" to preserve plural grammar.',
      },
      {
        id: 'nb-ut-4',
        text: 'Funding for the next phase will depend on water storage and long term care.',
        focusWords: ['funding', 'phase', 'storage'],
        ipaFocus: '"ph" sounds like /f/ in "phase"',
        earNote: '"Long term" functions as a clear compound modifier right before "care".',
      },
    ],
  },
  {
    id: 'nb-battery-grid',
    trackId: 'news-briefs',
    title: 'Grid Storage Breakthrough',
    cefr: 'C1-C2',
    summary: 'A concise report on storing solar energy for peak evening demand.',
    durationLabel: '5 min',
    sentences: [
      {
        id: 'nb-bg-1',
        text: 'Engineers have deployed modular batteries capable of stabilizing regional power grids.',
        focusWords: ['deployed', 'modular', 'stabilizing'],
        ipaFocus: 'Stress: MOD-u-lar',
        earNote: 'Notice the fast unstressed "have" and "of" wrapping the technical nouns.',
      },
      {
        id: 'nb-bg-2',
        text: 'Surplus electricity generated at noon is stored and released after sunset.',
        focusWords: ['surplus', 'generated', 'released'],
        ipaFocus: 'Ending /t/ in "released"',
        earNote: '"Generated" uses a soft /dʒ/ start and /ɪd/ past suffix before "at".',
      },
      {
        id: 'nb-bg-3',
        text: 'Analysts caution that infrastructure upgrades remain essential despite falling hardware costs.',
        focusWords: ['analysts', 'infrastructure', 'essential'],
        ipaFocus: 'Cluster /sts/ in "analysts"',
        earNote: 'Rapid consonants in "analysts" often merge slightly; listen for plural cues.',
      },
      {
        id: 'nb-bg-4',
        text: 'Independent audits will evaluate safety, efficiency, and recyclability over three years.',
        focusWords: ['independent', 'efficiency', 'recyclability'],
        ipaFocus: 'Stress: ef-FI-cien-cy',
        earNote: 'Break long words by primary stress syllable to decode them quickly on one listen.',
      },
    ],
  },

  // Academic & IELTS
  {
    id: 'ai-campus-tour',
    trackId: 'academic-ielts',
    title: 'Campus Orientation Notice',
    cefr: 'B1-B2',
    summary: 'Essential dates, rooms, and registration reminders for first-year students.',
    durationLabel: '4 min',
    sentences: [
      {
        id: 'ai-ct-1',
        text: 'All new students must collect their identity cards from Building B before Friday.',
        focusWords: ['collect', 'identity', 'building'],
        ipaFocus: 'Schwa /ə/ in "collect"',
        earNote: 'Capitalized room letters like "Building B" are stressed clearly in announcements.',
      },
      {
        id: 'ai-ct-2',
        text: 'The morning workshop begins at nine fifteen in the ground floor auditorium.',
        focusWords: ['workshop', 'fifteen', 'auditorium'],
        ipaFocus: 'Stress: fif-TEEN vs FIF-ty',
        earNote: 'Distinguish "-teen" (second-syllable stress) from "-ty" (first-syllable stress).',
      },
      {
        id: 'ai-ct-3',
        text: 'Please bring a laptop and a valid email address for laboratory access.',
        focusWords: ['valid', 'address', 'laboratory'],
        ipaFocus: 'Stress: lab-o-RA-to-ry / LAB-ra-to-ry',
        earNote: 'UK and US speakers stress "laboratory" differently; listen for the vowel shape.',
      },
      {
        id: 'ai-ct-4',
        text: 'If you need to reschedule your session, contact the student office by noon.',
        focusWords: ['reschedule', 'session', 'contact'],
        ipaFocus: 'US /sk/ vs UK /ʃ/ in "schedule"',
        earNote: '"If you" glides together quickly while "noon" receives crisp final stress.',
      },
    ],
  },
  {
    id: 'ai-cognitive-load',
    trackId: 'academic-ielts',
    title: 'Lecture: Working Memory',
    cefr: 'C1-C2',
    summary: 'How chunking information reduces cognitive overload during complex study.',
    durationLabel: '5 min',
    sentences: [
      {
        id: 'ai-cl-1',
        text: 'Working memory holds only a limited number of unfamiliar items at once.',
        focusWords: ['limited', 'unfamiliar', 'items'],
        ipaFocus: 'Linked "at once" /ətwʌns/',
        earNote: 'The /t/ of "at" connects directly onto "once" with an unexpected /w/ sound.',
      },
      {
        id: 'ai-cl-2',
        text: 'When learners group related ideas into chunks, retrieval becomes far more reliable.',
        focusWords: ['learners', 'chunks', 'retrieval'],
        ipaFocus: 'Stress: re-TRIE-val',
        earNote: 'Notice how the contrast word "far" lengthens to emphasize the academic claim.',
      },
      {
        id: 'ai-cl-3',
        text: 'Consequently, concise diagrams often outperform dense paragraphs during initial instruction.',
        focusWords: ['consequently', 'concise', 'outperform'],
        ipaFocus: 'Transition stress: CON-se-quent-ly',
        earNote: 'Signposting adverbs like "consequently" cue listeners that a conclusion follows.',
      },
      {
        id: 'ai-cl-4',
        text: 'Empirical studies confirm that spaced practice strengthens long term retention substantially.',
        focusWords: ['empirical', 'retention', 'substantially'],
        ipaFocus: 'Stress: em-PIR-i-cal',
        earNote: 'Watch the final "-ly" and "-tion" endings to keep academic word forms accurate.',
      },
    ],
  },

  // Minimal Pairs & Connected Speech
  {
    id: 'mp-vowels',
    trackId: 'minimal-pairs',
    title: 'Short vs Long Vowels',
    cefr: 'A1-A2',
    summary: 'Train your ear to distinguish close vowel sounds inside complete sentences.',
    durationLabel: '3 min',
    sentences: [
      {
        id: 'mp-vw-1',
        text: 'Please leave the heavy bag near the seat while you check the list.',
        focusWords: ['leave', 'seat', 'list'],
        ipaFocus: '/iː/ in "leave, seat" vs /ɪ/ in "list"',
        earNote: 'Do not confuse "leave/live" or "seat/sit"; vowel length changes the meaning.',
      },
      {
        id: 'mp-vw-2',
        text: 'The green ship crossed the deep water before reaching the slip.',
        focusWords: ['ship', 'deep', 'slip'],
        ipaFocus: '/ɪ/ "ship, slip" vs /iː/ "deep"',
        earNote: 'Short /ɪ/ drops quickly while long /iː/ stays bright and steady.',
      },
      {
        id: 'mp-vw-3',
        text: 'She packed a warm hat and checked every map inside her lap desk.',
        focusWords: ['hat', 'map', 'lap'],
        ipaFocus: 'Front /æ/ vs central /ʌ/',
        earNote: 'Listen for the open jaw vowel /æ/ separating "hat" from "hut" and "cap" from "cup".',
      },
      {
        id: 'mp-vw-4',
        text: 'He knew the full pool schedule would pull extra swimmers on Sunday.',
        focusWords: ['full', 'pool', 'pull'],
        ipaFocus: '/ʊ/ "full, pull" vs /uː/ "pool"',
        earNote: 'Pair "pool" (long tense) carefully against "pull" (short relaxed) inside context.',
      },
    ],
  },
  {
    id: 'mp-silent-homophones',
    trackId: 'minimal-pairs',
    title: 'Homophones & Silent Letters',
    cefr: 'B1-B2',
    summary: 'Use meaning and grammar to spell identical-sounding words accurately.',
    durationLabel: '4 min',
    sentences: [
      {
        id: 'mp-sh-1',
        text: 'Their team left the tools over there beside the open gate.',
        focusWords: ['their', 'there', 'beside'],
        ipaFocus: 'Homophones: their / there',
        earNote: 'Both sound like /ðeər/, so grammar decides possessive "their" vs place "there".',
      },
      {
        id: 'mp-sh-2',
        text: 'We heard a loud knock right after we wrapped the final parcel.',
        focusWords: ['knock', 'right', 'wrapped'],
        ipaFocus: 'Silent "k" and "w"',
        earNote: 'Silent opening letters never change sound: "knock" (/nɒk/), "wrapped" (/ræpt/).',
      },
      {
        id: 'mp-sh-3',
        text: 'The principal explained the core principle behind fair grading rules.',
        focusWords: ['principal', 'principle', 'fair'],
        ipaFocus: 'principal vs principle',
        earNote: '"Principal" names a school leader; "principle" names a guiding rule or standard.',
      },
      {
        id: 'mp-sh-4',
        text: 'Although the weather was cold, we still discussed whether to cancel.',
        focusWords: ['weather', 'whether', 'cancel'],
        ipaFocus: 'weather vs whether',
        earNote: 'Most speakers pronounce both words identically, so meaning tells you which spelling fits.',
      },
    ],
  },
];

export function getLessonsForTrack(trackId: DictationTrackId): DictationLesson[] {
  return DICTATION_LESSONS.filter((lesson) => lesson.trackId === trackId);
}

export function getTrackMeta(trackId: DictationTrackId): DictationTrackMeta {
  return DICTATION_TRACKS.find((t) => t.id === trackId) ?? DICTATION_TRACKS[0];
}
