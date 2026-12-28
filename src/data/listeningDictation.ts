export type DictationLevel = 'Foundational' | 'Independent' | 'Proficient';

export type DictationTrackId =
  | 'short-stories'
  | 'conversations'
  | 'news-briefs'
  | 'academic-ielts'
  | 'minimal-pairs';

export interface ListeningKeyPhrase {
  phrase: string;
  meaning: string;
}

export interface ListeningComprehensionQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export interface DictationSentence {
  id: string;
  text: string;
  speaker?: string;
  /** Key focus words hidden in CLSL's Echo Gap mode. */
  focusWords: string[];
  /** Key pronunciation / connected speech badge shown after checking. */
  ipaFocus: string;
  /** Short coaching tip explaining what makes this line tricky to hear. */
  earNote: string;
}

export interface DictationLesson {
  id: string;
  trackId: DictationTrackId;
  title: string;
  level: DictationLevel;
  scenario: string;
  summary: string;
  durationLabel: string;
  keyPhrases: ListeningKeyPhrase[];
  sentences: DictationSentence[];
  comprehension: ListeningComprehensionQuestion[];
}

export interface DictationTrackMeta {
  id: DictationTrackId;
  label: string;
  tagline: string;
  badge: string;
  levels: DictationLevel[];
}

export const DICTATION_LEVELS: readonly DictationLevel[] = [
  'Foundational',
  'Independent',
  'Proficient',
];

export const DICTATION_TRACKS: readonly DictationTrackMeta[] = [
  {
    id: 'short-stories',
    label: 'Short Stories',
    tagline: 'Everyday life moments to train natural pacing, past tenses, and connected speech.',
    badge: 'Narrative Flow',
    levels: ['Foundational', 'Independent'],
  },
  {
    id: 'conversations',
    label: 'Conversations',
    tagline: 'Realistic cafe, phone, and workplace exchanges with distinct speakers and contractions.',
    badge: 'Daily Speech',
    levels: ['Foundational', 'Independent'],
  },
  {
    id: 'news-briefs',
    label: 'News & Global Briefs',
    tagline: 'Clear radio-style bulletins on cities, transit, and clean energy.',
    badge: 'Report Cadence',
    levels: ['Independent', 'Proficient'],
  },
  {
    id: 'academic-ielts',
    label: 'Academic & Lectures',
    tagline: 'Campus announcements, schedules, and short talks on study habits.',
    badge: 'Exam Ready',
    levels: ['Independent', 'Proficient'],
  },
  {
    id: 'minimal-pairs',
    label: 'Sounds & Minimal Pairs',
    tagline: 'Full-length everyday clips packed with tricky vowels, silent letters, and homophones.',
    badge: 'Ear Precision',
    levels: ['Foundational', 'Independent'],
  },
];

export const DICTATION_LESSONS: readonly DictationLesson[] = [
  // Short Stories
  {
    id: 'ss-morning-bus',
    trackId: 'short-stories',
    title: 'The Early Bus',
    level: 'Foundational',
    scenario: 'Morning Commute',
    summary: 'A student wakes up earlier than usual, stops by a corner bakery, and enjoys a calm start to the week.',
    durationLabel: '35 sec audio',
    keyPhrases: [
      { phrase: 'than usual', meaning: 'more or earlier than on a normal day' },
      { phrase: 'just opened', meaning: 'started serving only moments ago' },
      { phrase: 'without rushing', meaning: 'calmly, with plenty of spare time' },
    ],
    sentences: [
      {
        id: 'ss-mb-1',
        text: "Last Monday I woke up twenty minutes earlier than usual, so I didn't have to sprint to the bus stop.",
        focusWords: ['twenty', 'earlier', 'usual'],
        ipaFocus: 'Weak "than" /ðən/',
        earNote: 'In relaxed speech, "than" shrinks to a quick /ðən/ right after "earlier".',
      },
      {
        id: 'ss-mb-2',
        text: 'The streets were still quiet, and the little bakery on the corner had just opened its shutters.',
        focusWords: ['quiet', 'bakery', 'opened'],
        ipaFocus: '/ˈkwaɪ.ət/ vs "quite"',
        earNote: 'Listen for two clear syllables in "quiet" and the soft final /d/ on "opened".',
      },
      {
        id: 'ss-mb-3',
        text: 'I grabbed a warm cup of tea and a plain roll, then took my favourite seat right by the window.',
        focusWords: ['warm', 'favourite', 'window'],
        ipaFocus: 'Linked "cup of" /kʌpə/',
        earNote: '"Cup of" often flows together rapidly, sounding almost like "cuppa".',
      },
      {
        id: 'ss-mb-4',
        text: 'The driver nodded hello because the bus was almost empty, which rarely happens after eight o clock.',
        focusWords: ['empty', 'rarely'],
        ipaFocus: 'Soft /t/ in "empty"',
        earNote: 'Watch the weak "was" (/wəz/) leading into the stressed word "empty".',
      },
      {
        id: 'ss-mb-5',
        text: 'Reaching campus early gave me ten calm minutes to review my notes without rushing.',
        focusWords: ['review', 'rushing'],
        ipaFocus: 'Reduced "to" /tə/',
        earNote: 'Speakers compress "time to review" so "to" sits lightly between stressed nouns.',
      },
    ],
    comprehension: [
      {
        id: 'ss-mb-q1',
        prompt: 'Why did the speaker not have to run to the bus stop?',
        options: [
          'The bus arrived ten minutes late.',
          'They woke up twenty minutes earlier than normal.',
          'A neighbour offered them a lift.',
          'Classes started later on Mondays.',
        ],
        correctIndex: 1,
        explanation: 'The speaker explicitly says they woke up twenty minutes earlier than usual.',
      },
      {
        id: 'ss-mb-q2',
        prompt: 'What did the speaker buy at the corner bakery?',
        options: [
          'A cold juice and a sandwich',
          'A warm cup of tea and a plain roll',
          'Two coffees for their friends',
          'A pastry and a bottle of water',
        ],
        correctIndex: 1,
        explanation: 'They mention grabbing a warm cup of tea and a plain roll before getting on the bus.',
      },
      {
        id: 'ss-mb-q3',
        prompt: 'How does the speaker normally expect the bus to look after eight o clock?',
        options: [
          'Completely empty',
          'Closed for maintenance',
          'Much busier and crowded',
          'Driven by a different driver',
        ],
        correctIndex: 2,
        explanation: 'Saying it was almost empty, "which rarely happens after eight o clock", implies it is usually crowded.',
      },
    ],
  },
  {
    id: 'ss-library-key',
    trackId: 'short-stories',
    title: 'The Quiet Corner',
    level: 'Independent',
    scenario: 'University Library',
    summary: 'How one student switched from noisy study halls to a simple desk routine before final exams.',
    durationLabel: '45 sec audio',
    keyPhrases: [
      { phrase: 'wooden tables', meaning: 'sturdy study desks made of timber' },
      { phrase: 'felt distracted', meaning: 'lost concentration or focus' },
      { phrase: 'doubled her confidence', meaning: 'made her feel twice as sure of herself' },
    ],
    sentences: [
      {
        id: 'ss-lk-1',
        text: 'For the first two weeks of term, Maya tried revising in the ground floor cafe, where espresso machines hissed all afternoon.',
        focusWords: ['revising', 'afternoon'],
        ipaFocus: 'Connected "first two"',
        earNote: 'Two /t/ sounds meet at "first two", so speakers merge them into a single held stop.',
      },
      {
        id: 'ss-lk-2',
        text: 'By Friday she realised she had read the same chapter three times without remembering a single date.',
        focusWords: ['realised', 'chapter'],
        ipaFocus: 'US /z/ vs UK spelling',
        earNote: '"Realised" and "realized" sound identical; both spellings are accepted in CLSL.',
      },
      {
        id: 'ss-lk-3',
        text: 'So the following Monday, she climbed to the third floor corner where nobody answered phone calls.',
        focusWords: ['third', 'nobody'],
        ipaFocus: 'Voiceless /θ/ in "third"',
        earNote: 'Anchor on the stressed words "following", "Monday", "third floor", and "nobody".',
      },
      {
        id: 'ss-lk-4',
        text: 'Although the chairs were old, the wide wooden tables kept her laptop, notebook, and water bottle neatly organised.',
        focusWords: ['although', 'wooden', 'organised'],
        ipaFocus: 'Voiced /ð/ in "although"',
        earNote: 'The soft /z/ sound inside "organised" carries smoothly into the past-tense /d/.',
      },
      {
        id: 'ss-lk-5',
        text: 'Whenever she felt distracted, she wrote the next small task on paper and muted her phone for twenty-five minutes.',
        focusWords: ['distracted', 'wrote'],
        ipaFocus: 'Silent "w" in "wrote"',
        earNote: '"Wrote" sounds just like "rote", so the surrounding phrase signals the past tense.',
      },
      {
        id: 'ss-lk-6',
        text: 'By the end of the semester, that quiet corner had doubled her confidence going into every exam.',
        focusWords: ['semester', 'doubled'],
        ipaFocus: 'Reduced "of the" /əvðə/',
        earNote: 'Function words like "of the" and "into" stay quick and unstressed.',
      },
    ],
    comprehension: [
      {
        id: 'ss-lk-q1',
        prompt: 'Why did Maya stop studying in the ground floor cafe?',
        options: [
          'The cafe closed too early every afternoon.',
          'Noise from the espresso machines kept breaking her focus.',
          'She was not allowed to bring a laptop there.',
          'It was too far from the main campus.',
        ],
        correctIndex: 1,
        explanation: 'Espresso machines hissing made it hard to concentrate, so she read the same chapter repeatedly.',
      },
      {
        id: 'ss-lk-q2',
        prompt: 'What did Maya do whenever she felt distracted at the new desk?',
        options: [
          'She walked outside for an hour.',
          'She called a classmate to discuss the topic.',
          'She wrote the next small task on paper and muted her phone.',
          'She moved back to the ground floor cafe.',
        ],
        correctIndex: 2,
        explanation: 'She broke work into one small written task and muted her phone for twenty-five minutes.',
      },
      {
        id: 'ss-lk-q3',
        prompt: 'What was the main benefit of her habit by the end of the semester?',
        options: [
          'She finished university early.',
          'She doubled her confidence before exams.',
          'She never needed to write notes again.',
          'She became a library assistant.',
        ],
        correctIndex: 1,
        explanation: 'The closing sentence states that the habit doubled her confidence going into every exam.',
      },
    ],
  },

  // Conversations
  {
    id: 'cv-study-group',
    trackId: 'conversations',
    title: 'Coffee Order & Study Plan',
    level: 'Foundational',
    scenario: 'Campus Cafe',
    summary: 'Two classmates meet outside a cafe, decide on lunch plans, and lock in a time to rehearse their talk.',
    durationLabel: '40 sec audio',
    keyPhrases: [
      { phrase: 'as long as', meaning: 'only if; provided that' },
      { phrase: 'near the stairs', meaning: 'beside the staircase' },
      { phrase: 'feedback round', meaning: 'time to share quick suggestions' },
    ],
    sentences: [
      {
        id: 'cv-sg-1',
        speaker: 'Maya',
        text: "Hey Devon, I'm grabbing a sandwich before the lecture. Are you free after class on Thursday to practise our presentation?",
        focusWords: ['Thursday', 'practise'],
        ipaFocus: 'Casual "Are you" /ərjə/',
        earNote: 'Listen for how fast "Are you free" blends at the start of casual questions.',
      },
      {
        id: 'cv-sg-2',
        speaker: 'Devon',
        text: "Yeah, I'd really like to run through it once more. I can meet at four thirty, as long as we finish before six.",
        focusWords: ['thirty', 'finish'],
        ipaFocus: 'Contraction "I\'d" /aɪd/',
        earNote: '"I\'d" is short and clipped; notice "four thirty" and "before six" carry the main stress.',
      },
      {
        id: 'cv-sg-3',
        speaker: 'Maya',
        text: "Wait, don't you have lab until five on Thursdays?",
        focusWords: ['until', 'lab'],
        ipaFocus: 'Negative contraction "don\'t"',
        earNote: 'The rising intonation at the end turns the statement into a quick check.',
      },
      {
        id: 'cv-sg-4',
        speaker: 'Devon',
        text: "Oh, good catch! It got moved to Wednesday this week, so Thursday afternoon is completely open.",
        focusWords: ['Wednesday', 'completely'],
        ipaFocus: 'Silent "d" in "Wednesday"',
        earNote: '"Wednesday" is spoken as two syllables: /ˈwenz.deɪ/.',
      },
      {
        id: 'cv-sg-5',
        speaker: 'Maya',
        text: "Perfect. I'll book the small room near the stairs and bring the printed slides with me.",
        focusWords: ['stairs', 'slides'],
        ipaFocus: 'Cluster /sl/ in "slides"',
        earNote: '"I\'ll" links right into "book" with barely a vowel break.',
      },
      {
        id: 'cv-sg-6',
        speaker: 'Devon',
        text: "Thanks a lot. I'll also write down two tough questions for our feedback round so we're ready.",
        focusWords: ['write', 'feedback'],
        ipaFocus: 'Silent "w" in "write"',
        earNote: '"Thanks a lot" links smoothly consonant-to-vowel, sounding like one unit.',
      },
    ],
    comprehension: [
      {
        id: 'cv-sg-q1',
        prompt: 'What time can Devon meet Maya on Thursday?',
        options: [
          'At three thirty',
          'At four thirty, finishing before six',
          'At five o clock after lab',
          'Early Thursday morning',
        ],
        correctIndex: 1,
        explanation: 'Devon says he can meet at four thirty as long as they finish before six.',
      },
      {
        id: 'cv-sg-q2',
        prompt: 'Why is Devon actually free on Thursday afternoon?',
        options: [
          'His lab was cancelled for the term.',
          'His lab moved to Wednesday this week.',
          'Maya agreed to swap shifts with him.',
          'The lecture ended early.',
        ],
        correctIndex: 1,
        explanation: 'Devon explains that his lab got moved to Wednesday this week.',
      },
      {
        id: 'cv-sg-q3',
        prompt: 'What will Devon bring to the rehearsal?',
        options: [
          'Sandwiches for the group',
          'Printed copies of the slides',
          'A room key from the desk',
          'Two tough questions for feedback',
        ],
        correctIndex: 3,
        explanation: 'Maya brings the slides and books the room; Devon writes down two questions for feedback.',
      },
    ],
  },
  {
    id: 'cv-project-check',
    trackId: 'conversations',
    title: 'Checking an Apartment Listing',
    level: 'Independent',
    scenario: 'Phone Call',
    summary: 'A young professional calls a landlord about a one-bedroom flat, asking about bills, transport, and viewing times.',
    durationLabel: '50 sec audio',
    keyPhrases: [
      { phrase: 'utility bills', meaning: 'monthly costs for electricity, water, and gas' },
      { phrase: 'ten-minute walk', meaning: 'a distance reachable in ten minutes on foot' },
      { phrase: 'move-in date', meaning: 'the day a new tenant can start living there' },
    ],
    sentences: [
      {
        id: 'cv-pc-1',
        speaker: 'Priya',
        text: "Good morning, I'm calling about the one-bedroom flat on Park Lane. Is it still available for next month?",
        focusWords: ['available', 'month'],
        ipaFocus: 'Stress: a-VAIL-a-ble',
        earNote: 'Listen for the strong second syllable in "available" and casual linking on "I\'m calling".',
      },
      {
        id: 'cv-pc-2',
        speaker: 'Sam',
        text: "Yes, it is, though we've already had two enquiries this week. Are you looking to move in around the first?",
        focusWords: ['enquiries', 'first'],
        ipaFocus: 'Contraction "we\'ve"',
        earNote: '"We\'ve already" glides across softly; tune into "two enquiries" and "the first".',
      },
      {
        id: 'cv-pc-3',
        speaker: 'Priya',
        text: "Ideally, yes. Could you tell me whether the rent includes utility bills, and how close it is to the station?",
        focusWords: ['whether', 'utility'],
        ipaFocus: 'Blended "Could you" /kʊdʒə/',
        earNote: 'In natural phone calls, "Could you" often sounds like a soft /kʊdʒə/.',
      },
      {
        id: 'cv-pc-4',
        speaker: 'Sam',
        text: "Water is included, while electricity and internet are billed separately. The train station is about a ten-minute walk away.",
        focusWords: ['separately', 'station'],
        ipaFocus: 'Reduced "about a"',
        earNote: '"About a" shrinks quickly before the stressed compound "ten-minute walk".',
      },
      {
        id: 'cv-pc-5',
        speaker: 'Priya',
        text: "That works really well for my commute. Would tomorrow evening around six thirty suit you for a quick viewing?",
        focusWords: ['commute', 'viewing'],
        ipaFocus: 'Linking "works really"',
        earNote: 'Notice the polite question frame "Would ... suit you" instead of a direct demand.',
      },
      {
        id: 'cv-pc-6',
        speaker: 'Sam',
        text: "Six thirty is ideal. I'll text you the exact buzzer code before lunch, and I'll see you at the front gate.",
        focusWords: ['buzzer', 'exact'],
        ipaFocus: 'Vowel rhythm in "ideal"',
        earNote: 'Speakers pause briefly before "and I\'ll see you" to signal the end of the call.',
      },
    ],
    comprehension: [
      {
        id: 'cv-pc-q1',
        prompt: 'Which utility bill is already included in the monthly rent?',
        options: [
          'Electricity only',
          'Water only',
          'High-speed internet',
          'All three bills',
        ],
        correctIndex: 1,
        explanation: 'Sam clarifies that water is included, whereas electricity and internet are billed separately.',
      },
      {
        id: 'cv-pc-q2',
        prompt: 'How far is the flat from the train station?',
        options: [
          'Right across the street',
          'About a ten-minute walk',
          'A twenty-minute bus ride',
          'Half an hour on foot',
        ],
        correctIndex: 1,
        explanation: 'Sam says the train station is about a ten-minute walk away.',
      },
      {
        id: 'cv-pc-q3',
        prompt: 'What will Sam send Priya before lunch?',
        options: [
          'The signed rental contract',
          'Photos of the kitchen',
          'The exact buzzer code',
          'A map of the bus stops',
        ],
        correctIndex: 2,
        explanation: 'Sam promises to text the exact buzzer code before lunch for the six thirty viewing.',
      },
    ],
  },

  // News & Global Briefs
  {
    id: 'nb-urban-trees',
    trackId: 'news-briefs',
    title: 'Cooling Cities With Shade',
    level: 'Independent',
    scenario: 'Local Radio Bulletin',
    summary: 'A short radio report explaining how native street trees are lowering summer temperatures near schools and bus stops.',
    durationLabel: '45 sec audio',
    keyPhrases: [
      { phrase: 'native trees', meaning: 'trees that naturally grow in that local climate' },
      { phrase: 'continuous shade', meaning: 'unbroken tree cover along a whole street' },
      { phrase: 'long-term care', meaning: 'regular watering and pruning over many years' },
    ],
    sentences: [
      {
        id: 'nb-ut-1',
        text: 'Good evening. Several fast-growing cities are planting native trees along crowded bus routes to beat rising summer heat.',
        focusWords: ['several', 'native', 'crowded'],
        ipaFocus: 'Fast "sev-ral"',
        earNote: 'Broadcast readers often compress "several" to two syllables during crisp bulletins.',
      },
      {
        id: 'nb-ut-2',
        text: 'Urban researchers found that continuous shade can lower afternoon pavement temperatures by nearly four degrees.',
        focusWords: ['continuous', 'pavement', 'degrees'],
        ipaFocus: 'Stress: con-TIN-u-ous',
        earNote: 'Anchor on key numbers and nouns: "continuous shade", "pavement", "four degrees".',
      },
      {
        id: 'nb-ut-3',
        text: 'Local shopkeepers and parents also report calmer sidewalks, less glare, and cleaner air near primary schools.',
        focusWords: ['sidewalks', 'cleaner'],
        ipaFocus: 'Silent "l" in "calmer"',
        earNote: 'Catch the plural /s/ on "sidewalks" and "schools" to preserve accurate grammar.',
      },
      {
        id: 'nb-ut-4',
        text: 'Still, planners warn that planting saplings is only half the story during dry summer months.',
        focusWords: ['saplings', 'months'],
        ipaFocus: 'Contrast marker "Still"',
        earNote: 'Words like "Still" and "However" signal an upcoming warning or exception.',
      },
      {
        id: 'nb-ut-5',
        text: 'Funding for the next phase will depend on underground water storage and dependable long-term care.',
        focusWords: ['funding', 'storage'],
        ipaFocus: '"ph" as /f/ in "phase"',
        earNote: 'Listen for crisp noun stress on "funding", "phase", "storage", and "care".',
      },
    ],
    comprehension: [
      {
        id: 'nb-ut-q1',
        prompt: 'Where are the cities planting native trees first?',
        options: [
          'Inside underground car parks',
          'Along crowded bus routes',
          'On top of office rooftops only',
          'Beside highway toll booths',
        ],
        correctIndex: 1,
        explanation: 'The bulletin says native trees are being planted along crowded bus routes.',
      },
      {
        id: 'nb-ut-q2',
        prompt: 'By roughly how much can continuous shade lower pavement temperature?',
        options: [
          'About two degrees',
          'Nearly four degrees',
          'Exactly ten degrees',
          'Around half a degree',
        ],
        correctIndex: 1,
        explanation: 'Researchers found continuous shade can cut afternoon pavement temperatures by nearly four degrees.',
      },
      {
        id: 'nb-ut-q3',
        prompt: 'What challenge do city planners highlight for the next phase?',
        options: [
          'Lack of pavement space for benches',
          'Complaints from local shopkeepers',
          'Underground water storage and long-term care',
          'Too much winter rainfall',
        ],
        correctIndex: 2,
        explanation: 'Planners say planting saplings is only half the job; water storage and long-term care determine future funding.',
      },
    ],
  },
  {
    id: 'nb-battery-grid',
    trackId: 'news-briefs',
    title: 'Storing Noon Sunlight',
    level: 'Proficient',
    scenario: 'Science Podcast',
    summary: 'An energy reporter and grid analyst discuss modular neighbourhood batteries designed to balance evening power demand.',
    durationLabel: '55 sec audio',
    keyPhrases: [
      { phrase: 'surplus electricity', meaning: 'extra power produced above immediate demand' },
      { phrase: 'peak demand', meaning: 'the hours when homes and offices use the most power' },
      { phrase: 'independent audits', meaning: 'formal reviews done by outside experts' },
    ],
    sentences: [
      {
        id: 'nb-bg-1',
        speaker: 'Host',
        text: 'For years, solar farms generated more power at midday than towns could actually consume. Has that bottleneck finally shifted?',
        focusWords: ['generated', 'bottleneck'],
        ipaFocus: 'Soft /dʒ/ in "generated"',
        earNote: 'The opening question sets up the contrast between midday supply and evening use.',
      },
      {
        id: 'nb-bg-2',
        speaker: 'Analyst',
        text: 'Significantly. Utilities have begun deploying modular battery units capable of stabilising regional grids within seconds.',
        focusWords: ['modular', 'stabilising'],
        ipaFocus: 'Stress: MOD-u-lar',
        earNote: 'Single-word replies like "Significantly." carry strong emphasis before technical detail.',
      },
      {
        id: 'nb-bg-3',
        speaker: 'Analyst',
        text: 'Any surplus electricity captured around noon is stored locally and discharged smoothly after sunset, right when peak demand hits.',
        focusWords: ['surplus', 'discharged'],
        ipaFocus: 'Ending /t/ vs /d/ cluster',
        earNote: 'Watch unstressed "is" and "and" linking swiftly around heavier technical verbs.',
      },
      {
        id: 'nb-bg-4',
        speaker: 'Host',
        text: 'So hardware prices are no longer the main barrier to rolling this out nationwide?',
        focusWords: ['barrier', 'nationwide'],
        ipaFocus: 'Rhythm in "rolling this out"',
        earNote: 'The rising intonation turns a summary statement into a clarifying follow-up question.',
      },
      {
        id: 'nb-bg-5',
        speaker: 'Analyst',
        text: 'Not quite. Analysts caution that substation upgrades remain essential despite steadily falling hardware costs.',
        focusWords: ['substation', 'essential'],
        ipaFocus: 'Cluster /sts/ in "analysts"',
        earNote: 'Fast consonant clusters like /sts/ soften slightly; rely on grammar to hear plural cues.',
      },
      {
        id: 'nb-bg-6',
        speaker: 'Analyst',
        text: 'That is why independent audits will track safety, round-trip efficiency, and recyclability across the next three years.',
        focusWords: ['efficiency', 'recyclability'],
        ipaFocus: 'Stress: ef-FI-cien-cy',
        earNote: 'Break long abstract nouns into stressed anchors to decode them in a single listen.',
      },
    ],
    comprehension: [
      {
        id: 'nb-bg-q1',
        prompt: 'What problem did solar farms historically face at midday?',
        options: [
          'They stopped generating power during hot hours.',
          'They produced more electricity than towns could use right away.',
          'Batteries overheated every winter.',
          'No homes had rooftop solar panels.',
        ],
        correctIndex: 1,
        explanation: 'The host explains solar farms made more midday power than towns could immediately consume.',
      },
      {
        id: 'nb-bg-q2',
        prompt: 'According to the analyst, what still needs investment despite cheaper batteries?',
        options: [
          'Coal power stations',
          'Substation upgrades',
          'New streetlamps',
          'Smaller solar panels',
        ],
        correctIndex: 1,
        explanation: 'Analysts caution that substation upgrades remain essential even as hardware costs drop.',
      },
      {
        id: 'nb-bg-q3',
        prompt: 'What will independent audits measure over the next three years?',
        options: [
          'Customer phone habits and app ratings',
          'Safety, round-trip efficiency, and recyclability',
          'Weather forecasts and wind speed',
          'Factory worker salaries',
        ],
        correctIndex: 1,
        explanation: 'The final sentence names safety, round-trip efficiency, and recyclability.',
      },
    ],
  },

  // Academic & Lectures
  {
    id: 'ai-campus-tour',
    trackId: 'academic-ielts',
    title: 'Welcome Week Announcement',
    level: 'Independent',
    scenario: 'Campus Public Announcement',
    summary: 'An orientation coordinator shares key card pickup times, room numbers, and schedule changes for new students.',
    durationLabel: '45 sec audio',
    keyPhrases: [
      { phrase: 'identity cards', meaning: 'official campus ID badges' },
      { phrase: 'ground floor auditorium', meaning: 'large lecture hall on the street level' },
      { phrase: 'reschedule your session', meaning: 'move your assigned time slot to later' },
    ],
    sentences: [
      {
        id: 'ai-ct-1',
        text: 'Welcome to orientation week. All incoming students need to collect their identity cards from Building B before four o clock on Friday.',
        focusWords: ['collect', 'identity', 'building'],
        ipaFocus: 'Schwa /ə/ in "collect"',
        earNote: 'Room letters like "Building B" are enunciated loudly during public announcements.',
      },
      {
        id: 'ai-ct-2',
        text: 'Our morning technology workshop begins at nine fifteen sharp inside the ground floor auditorium, right beside the main library.',
        focusWords: ['workshop', 'fifteen', 'auditorium'],
        ipaFocus: 'Stress: fif-TEEN vs FIF-ty',
        earNote: 'Listen for the strong second syllable in "fifteen" so you do not mishear it as "fifty".',
      },
      {
        id: 'ai-ct-3',
        text: 'Please bring a charged laptop and a valid student email address so our team can activate your laboratory access.',
        focusWords: ['valid', 'laboratory'],
        ipaFocus: 'UK vs US "laboratory" stress',
        earNote: 'UK speakers often say "la-BOR-a-tory", while US speakers prefer "LAB-ra-tory".',
      },
      {
        id: 'ai-ct-4',
        text: 'Light refreshments will be served in the courtyard immediately after the morning briefing wraps up.',
        focusWords: ['courtyard', 'immediately'],
        ipaFocus: 'Phrasal verb "wraps up"',
        earNote: '"Wraps up" simply means finishes, with smooth consonant linking across /psʌp/.',
      },
      {
        id: 'ai-ct-5',
        text: 'If you have a timetable clash and need to reschedule your session, please contact the student desk by noon tomorrow.',
        focusWords: ['reschedule', 'session'],
        ipaFocus: 'US /sk/ vs UK /ʃ/ in "schedule"',
        earNote: 'Notice the accent shift on "schedule" when you switch between US and UK voices.',
      },
    ],
    comprehension: [
      {
        id: 'ai-ct-q1',
        prompt: 'Where and when must new students collect their identity cards?',
        options: [
          'From the main library before noon on Monday',
          'From Building B before four o clock on Friday',
          'From the courtyard during refreshments',
          'From the auditorium at nine fifteen sharp',
        ],
        correctIndex: 1,
        explanation: 'Students must pick up ID cards from Building B before four o clock on Friday.',
      },
      {
        id: 'ai-ct-q2',
        prompt: 'What time does the morning technology workshop start?',
        options: [
          'Nine o clock',
          'Nine fifteen',
          'Nine fifty',
          'Twelve noon',
        ],
        correctIndex: 1,
        explanation: 'The coordinator specifies nine fifteen sharp in the ground floor auditorium.',
      },
      {
        id: 'ai-ct-q3',
        prompt: 'What should someone do if they have a timetable clash?',
        options: [
          'Skip the workshop without warning',
          'Contact the student desk by noon tomorrow',
          'Ask a classmate to sign in for them',
          'Wait until next semester to email',
        ],
        correctIndex: 1,
        explanation: 'Anyone needing to reschedule must contact the student desk by noon tomorrow.',
      },
    ],
  },
  {
    id: 'ai-cognitive-load',
    trackId: 'academic-ielts',
    title: 'Mini-Lecture: Working Memory',
    level: 'Proficient',
    scenario: 'University Lecture',
    summary: 'A lecturer explains why grouping information into chunks and spacing study sessions dramatically improves recall.',
    durationLabel: '55 sec audio',
    keyPhrases: [
      { phrase: 'working memory', meaning: 'short-term mental space used while solving tasks' },
      { phrase: 'group into chunks', meaning: 'combine related bits into smaller meaningful units' },
      { phrase: 'spaced practice', meaning: 'reviewing material across several separate days' },
    ],
    sentences: [
      {
        id: 'ai-cl-1',
        text: 'Let us begin with a practical puzzle: why can you effortlessly remember a familiar phone pattern, yet forget seven random digits in seconds?',
        focusWords: ['effortlessly', 'digits'],
        ipaFocus: 'Signpost "Let us begin"',
        earNote: 'Lecturers open with rhetorical questions to frame the core concept coming next.',
      },
      {
        id: 'ai-cl-2',
        text: 'The answer lies in working memory, which holds only a remarkably limited number of unfamiliar items at once.',
        focusWords: ['limited', 'unfamiliar'],
        ipaFocus: 'Linked "at once" /ətwʌns/',
        earNote: 'Listen for the /t/ linking onto the /w/ glide inside "at once".',
      },
      {
        id: 'ai-cl-3',
        text: 'When learners group related facts into meaningful chunks, retrieval under exam pressure becomes far more reliable.',
        focusWords: ['chunks', 'retrieval'],
        ipaFocus: 'Stress: re-TRIE-val',
        earNote: 'Notice how the speaker stretches "far" to highlight the measurable contrast.',
      },
      {
        id: 'ai-cl-4',
        text: 'Consequently, concise diagrams often outperform dense paragraphs during initial instruction.',
        focusWords: ['consequently', 'concise', 'outperform'],
        ipaFocus: 'Transition: CON-se-quent-ly',
        earNote: 'Transition adverbs tell the listener a logical conclusion is arriving.',
      },
      {
        id: 'ai-cl-5',
        text: 'In your own revision, try pairing a brief sketch with one short recall check twenty-four hours later.',
        focusWords: ['revision', 'recall'],
        ipaFocus: 'Contrasting noun stress',
        earNote: 'Pay attention to concrete verbs ("try pairing") showing an actionable study method.',
      },
      {
        id: 'ai-cl-6',
        text: 'Empirical studies consistently confirm that spaced practice strengthens long-term retention substantially better than late-night cramming.',
        focusWords: ['empirical', 'retention', 'substantially'],
        ipaFocus: 'Stress: em-PIR-i-cal',
        earNote: 'Listen for crisp "-tion" and "-ly" suffixes in academic closing claims.',
      },
    ],
    comprehension: [
      {
        id: 'ai-cl-q1',
        prompt: 'Why is working memory described as limited?',
        options: [
          'It only works during morning classes.',
          'It can hold only a small number of unfamiliar items at once.',
          'It cannot store visual diagrams.',
          'It slows down after a single night of sleep.',
        ],
        correctIndex: 1,
        explanation: 'Working memory holds only a remarkably limited number of unfamiliar items at one time.',
      },
      {
        id: 'ai-cl-q2',
        prompt: 'What often works better than dense paragraphs when first learning a topic?',
        options: [
          'Long handwritten essays',
          'Late-night memorising aloud',
          'Concise diagrams',
          'Copying chapters twice',
        ],
        correctIndex: 2,
        explanation: 'The lecturer states concise diagrams often outperform dense paragraphs during initial instruction.',
      },
      {
        id: 'ai-cl-q3',
        prompt: 'Which revision habit beats late-night cramming according to empirical studies?',
        options: [
          'Reading passively without breaks',
          'Spaced practice over separate sessions',
          'Highlighting every sentence in neon ink',
          'Listening to lectures only once',
        ],
        correctIndex: 1,
        explanation: 'The concluding sentence confirms spaced practice produces far stronger long-term retention.',
      },
    ],
  },

  // Minimal Pairs & Connected Speech
  {
    id: 'mp-vowels',
    trackId: 'minimal-pairs',
    title: 'At the Ferry Terminal',
    level: 'Foundational',
    scenario: 'Travel & Boarding',
    summary: 'Follow a traveller boarding a harbour ferry while listening closely for short vs long vowel pairs in real context.',
    durationLabel: '35 sec audio',
    keyPhrases: [
      { phrase: 'leave vs list', meaning: 'long /iː/ in "leave", short /ɪ/ in "list"' },
      { phrase: 'ship vs deep', meaning: 'short /ɪ/ in "ship", long /iː/ in "deep"' },
      { phrase: 'pool vs pull', meaning: 'long /uː/ in "pool", short /ʊ/ in "pull"' },
    ],
    sentences: [
      {
        id: 'mp-vw-1',
        text: 'Excuse me, please leave the heavy bag near that window seat while I check the boarding list.',
        focusWords: ['leave', 'seat', 'list'],
        ipaFocus: '/iː/ "leave, seat" vs /ɪ/ "list"',
        earNote: 'Vowel length changes meaning: compare long "seat" with short "sit".',
      },
      {
        id: 'mp-vw-2',
        text: 'The green ship crosses deep water for half an hour before reaching the quiet slip.',
        focusWords: ['ship', 'deep', 'slip'],
        ipaFocus: '/ɪ/ "ship, slip" vs /iː/ "deep"',
        earNote: 'Short /ɪ/ drops rapidly, while long /iː/ holds bright and tense.',
      },
      {
        id: 'mp-vw-3',
        text: 'I packed a spare hat, my paper map, and an extra sweater right inside the lap bag.',
        focusWords: ['hat', 'map', 'lap'],
        ipaFocus: 'Open front /æ/',
        earNote: 'Keep the jaw relaxed and open so "hat" does not sound like "hut".',
      },
      {
        id: 'mp-vw-4',
        text: 'Wait until the full ferry schedule updates, because strong winds might pull some late trips.',
        focusWords: ['full', 'pull'],
        ipaFocus: 'Short relaxed /ʊ/',
        earNote: 'Notice the shorter vowel in "full" and "pull" compared with long "pool".',
      },
      {
        id: 'mp-vw-5',
        text: 'Oh good, boarding just started! Let us pick a sunny seat near the top rail.',
        focusWords: ['sunny', 'seat'],
        ipaFocus: 'Contrast /ʌ/ vs /iː/',
        earNote: 'Listen for bright excitement lifting pitch slightly on "just started!".',
      },
    ],
    comprehension: [
      {
        id: 'mp-vw-q1',
        prompt: 'Where should the traveller place the heavy bag temporarily?',
        options: [
          'Inside the ticket booth',
          'Near the window seat',
          'On the upper deck rail',
          'At the car park desk',
        ],
        correctIndex: 1,
        explanation: 'The speaker asks them to leave the heavy bag near that window seat.',
      },
      {
        id: 'mp-vw-q2',
        prompt: 'How long does the ferry take to cross the deep water?',
        options: [
          'Ten minutes',
          'Half an hour',
          'One full hour',
          'Two hours',
        ],
        correctIndex: 1,
        explanation: 'The clip mentions the green ship crosses deep water for half an hour.',
      },
      {
        id: 'mp-vw-q3',
        prompt: 'Why might some late trips be cancelled?',
        options: [
          'Shortage of tickets',
          'A broken engine',
          'Strong winds',
          'Late passengers',
        ],
        correctIndex: 2,
        explanation: 'Strong winds might pull some late trips according to the ferry schedule notice.',
      },
    ],
  },
  {
    id: 'mp-silent-homophones',
    trackId: 'minimal-pairs',
    title: 'School Parcel Delivery',
    level: 'Independent',
    scenario: 'Front Office Chat',
    summary: 'Two colleagues sort out a morning delivery while naturally mixing homophones and silent letters.',
    durationLabel: '45 sec audio',
    keyPhrases: [
      { phrase: 'their vs there', meaning: 'belonging to them vs in that location' },
      { phrase: 'principal vs principle', meaning: 'school head vs guiding rule' },
      { phrase: 'weather vs whether', meaning: 'rain or sun vs "if" introducing a choice' },
    ],
    sentences: [
      {
        id: 'mp-sh-1',
        speaker: 'Elena',
        text: 'Morning! Their courier team left the new lab tools over there beside the open side gate.',
        focusWords: ['their', 'there'],
        ipaFocus: 'Homophones: their / there',
        earNote: 'Both words sound identical (/ðeər/), so sentence grammar picks the spelling.',
      },
      {
        id: 'mp-sh-2',
        speaker: 'Rohan',
        text: 'Ah, I wondered what that loud knock was right after we wrapped the final parcel.',
        focusWords: ['knock', 'wrapped'],
        ipaFocus: 'Silent "k" and "w"',
        earNote: 'Initial "k" in "knock" and "w" in "wrapped" make no sound at all.',
      },
      {
        id: 'mp-sh-3',
        speaker: 'Elena',
        text: 'Did the principal already approve the fair grading principle for this term?',
        focusWords: ['principal', 'principle'],
        ipaFocus: 'principal vs principle',
        earNote: '"Principal" is the school leader; "principle" is a guiding standard or rule.',
      },
      {
        id: 'mp-sh-4',
        speaker: 'Rohan',
        text: 'She signed the draft yesterday, though she is still double-checking two details with science.',
        focusWords: ['draft', 'details'],
        ipaFocus: 'Pronounced /f/ in "draft"',
        earNote: 'Notice the crisp ending /t/ on "draft" before "yesterday".',
      },
      {
        id: 'mp-sh-5',
        speaker: 'Elena',
        text: 'Also, given how cold the weather looks outside, we should decide whether to move the welcome picnic indoors.',
        focusWords: ['weather', 'whether'],
        ipaFocus: 'weather vs whether',
        earNote: 'Most accents say both identically, so listen for context ("cold weather" vs "decide whether").',
      },
      {
        id: 'mp-sh-6',
        speaker: 'Rohan',
        text: 'Good idea. Let me check the forecast and message everyone right after we carry these boxes in.',
        focusWords: ['forecast', 'boxes'],
        ipaFocus: 'Natural cadence "right after"',
        earNote: '"Right after" blends smoothly as the speaker closes the conversation.',
      },
    ],
    comprehension: [
      {
        id: 'mp-sh-q1',
        prompt: 'Where did the courier team leave the new lab tools?',
        options: [
          'Inside the staff kitchen',
          'Beside the open side gate',
          'On the principal desk',
          'Next to the science car park',
        ],
        correctIndex: 1,
        explanation: 'Elena says the tools were left beside the open side gate.',
      },
      {
        id: 'mp-sh-q2',
        prompt: 'What is the status of the new grading principle document?',
        options: [
          'It was lost in the delivery.',
          'The principal has not read it yet.',
          'She signed the draft, pending two detail checks with science.',
          'It was cancelled until next year.',
        ],
        correctIndex: 2,
        explanation: 'Rohan says the principal signed the draft yesterday and is checking two details with science.',
      },
      {
        id: 'mp-sh-q3',
        prompt: 'Why might the welcome picnic move indoors?',
        options: [
          'The boxes block the field.',
          'The weather outside looks very cold.',
          'Not enough students replied.',
          'The principal requested a hall.',
        ],
        correctIndex: 1,
        explanation: 'Elena notes how cold the weather looks and suggests deciding whether to move indoors.',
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
