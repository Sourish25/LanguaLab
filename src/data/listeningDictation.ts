export type DictationLevel = 'Foundational' | 'Independent' | 'Proficient';

export type DictationTrackId =
  | 'short-stories'
  | 'conversations'
  | 'news-briefs'
  | 'academic-ielts'
  | 'minimal-pairs';

export type VoiceProfileId =
  | 'auto'
  | 'us-warm'
  | 'uk-warm'
  | 'uk-host'
  | 'in-guide'
  | 'au-story'
  | 'in-dual'
  | 'au-dual'
  | 'us-dual'
  | 'us-dual-alt'
  | 'uk-lecturer';

export interface VoiceProfileMeta {
  id: Exclude<VoiceProfileId, 'auto'>;
  label: string;
  accent: 'en-US' | 'en-GB' | 'en-IN' | 'en-AU';
  description: string;
  voiceSlotOffset: number;
  basePitch: number;
  baseRate: number;
}

export const LISTENING_VOICE_PROFILES: readonly VoiceProfileMeta[] = [
  {
    id: 'uk-warm',
    label: 'British Warm Storyteller',
    accent: 'en-GB',
    description: 'Relaxed UK narrative tone for everyday stories.',
    voiceSlotOffset: 0,
    basePitch: 1.0,
    baseRate: 0.94,
  },
  {
    id: 'us-warm',
    label: 'American Friendly Narrator',
    accent: 'en-US',
    description: 'Clear US storytelling cadence with natural pauses.',
    voiceSlotOffset: 0,
    basePitch: 1.01,
    baseRate: 0.95,
  },
  {
    id: 'in-dual',
    label: 'Indian English Dialogue Pair',
    accent: 'en-IN',
    description: 'Two distinct Indian English speaker pitches for natural chats.',
    voiceSlotOffset: 0,
    basePitch: 1.0,
    baseRate: 0.95,
  },
  {
    id: 'au-dual',
    label: 'Australian Dialogue Pair',
    accent: 'en-AU',
    description: 'Conversational AU voices tuned for phone calls and exchanges.',
    voiceSlotOffset: 0,
    basePitch: 0.99,
    baseRate: 0.96,
  },
  {
    id: 'uk-host',
    label: 'British Radio Presenter',
    accent: 'en-GB',
    description: 'Crisp UK broadcast pace suited for news bulletins.',
    voiceSlotOffset: 1,
    basePitch: 0.96,
    baseRate: 0.98,
  },
  {
    id: 'us-dual',
    label: 'American Podcast Pair',
    accent: 'en-US',
    description: 'Distinct host and analyst voices for interviews.',
    voiceSlotOffset: 1,
    basePitch: 0.98,
    baseRate: 0.97,
  },
  {
    id: 'in-guide',
    label: 'Indian English Briefing Host',
    accent: 'en-IN',
    description: 'Measured campus and orientation announcement tone.',
    voiceSlotOffset: 1,
    basePitch: 0.97,
    baseRate: 0.95,
  },
  {
    id: 'uk-lecturer',
    label: 'British Academic Lecturer',
    accent: 'en-GB',
    description: 'Thoughtful seminar pacing with strong signposting stress.',
    voiceSlotOffset: 2,
    basePitch: 0.94,
    baseRate: 0.95,
  },
  {
    id: 'au-story',
    label: 'Australian Clear Guide',
    accent: 'en-AU',
    description: 'Articulate AU pacing highlighting vowel contrasts.',
    voiceSlotOffset: 1,
    basePitch: 1.03,
    baseRate: 0.94,
  },
  {
    id: 'us-dual-alt',
    label: 'American Workplace Duo',
    accent: 'en-US',
    description: 'Warm alternate US voice pairing for office conversations.',
    voiceSlotOffset: 2,
    basePitch: 1.02,
    baseRate: 0.96,
  },
];

export function getVoiceProfileMeta(id?: VoiceProfileId): VoiceProfileMeta | null {
  if (!id || id === 'auto') return null;
  return LISTENING_VOICE_PROFILES.find((p) => p.id === id) ?? null;
}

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
  audioUrl?: string;
  audioAccent?: 'en-US' | 'en-GB' | 'en-IN' | 'en-AU';
  audioVoices?: string[];
  audioLicense?: string;
  voiceProfileId?: VoiceProfileId;
  source?: 'clsl' | 'teacher';
  teacherId?: string;
  authorLabel?: string;
  createdAt?: string;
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
    tagline: 'Extended everyday narratives to train natural pacing, past tenses, and connected speech.',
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
    tagline: 'Radio bulletins and podcast interviews on cities, transit, and clean energy.',
    badge: 'Report Cadence',
    levels: ['Independent', 'Proficient'],
  },
  {
    id: 'academic-ielts',
    label: 'Academic & Lectures',
    tagline: 'Full campus briefings and mini-lectures on study habits and memory.',
    badge: 'Exam Ready',
    levels: ['Independent', 'Proficient'],
  },
  {
    id: 'minimal-pairs',
    label: 'Sounds & Minimal Pairs',
    tagline: 'Longer everyday clips packed with tricky vowels, silent letters, and homophones.',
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
    audioUrl: '/audio/listening/ss-morning-bus.mp3',
    audioAccent: 'en-GB',
    audioVoices: ['George (UK)'],
    audioLicense: 'Apache-2.0 (Kokoro-82M) · Original CLSL Script',
    voiceProfileId: 'uk-warm',
    source: 'clsl',
    authorLabel: 'CLSL',
    summary: 'A student wakes up earlier than usual, stops by a corner bakery, enjoys a quiet ride across town, and arrives calm before the first class.',
    durationLabel: '1 min 25 sec',
    keyPhrases: [
      { phrase: 'than usual', meaning: 'more or earlier than on a normal day' },
      { phrase: 'just opened', meaning: 'started serving only moments ago' },
      { phrase: 'without rushing', meaning: 'calmly, with plenty of spare time' },
    ],
    sentences: [
      {
        id: 'ss-mb-1',
        text: "Last Monday I woke up twenty minutes earlier than usual, so for once I didn't have to sprint to the bus stop.",
        focusWords: ['twenty', 'earlier', 'usual'],
        ipaFocus: 'Weak "than" /ðən/',
        earNote: 'In relaxed speech, "than" shrinks to a quick /ðən/ right after "earlier".',
      },
      {
        id: 'ss-mb-2',
        text: 'The air outside felt cool and fresh, and the morning mist still hung lightly above the park trees.',
        focusWords: ['outside', 'lightly'],
        ipaFocus: 'Soft ending /t/ in "felt"',
        earNote: 'Speakers link "felt cool" rapidly without pausing between the two consonants.',
      },
      {
        id: 'ss-mb-3',
        text: 'The streets were surprisingly quiet, and the little bakery on the corner had just rolled up its metal shutters.',
        focusWords: ['quiet', 'bakery'],
        ipaFocus: '/ˈkwaɪ.ət/ vs "quite"',
        earNote: 'Listen for two clear syllables in "quiet" and the soft final /d/ on "rolled".',
      },
      {
        id: 'ss-mb-4',
        text: 'I stepped inside, grabbed a warm cup of tea and a plain roll, and thanked the baker before stepping back out.',
        focusWords: ['warm', 'thanked'],
        ipaFocus: 'Linked "cup of" /kʌpə/',
        earNote: '"Cup of" flows together quickly, sounding almost like "cuppa" in UK speech.',
      },
      {
        id: 'ss-mb-5',
        text: 'When the number fourteen bus pulled up, the driver smiled and nodded hello because I was the only passenger waiting.',
        focusWords: ['fourteen', 'passenger'],
        ipaFocus: 'Stress: four-TEEN',
        earNote: 'Distinguish "-teen" (end stress) carefully from "-ty" (front stress) in bus numbers.',
      },
      {
        id: 'ss-mb-6',
        text: 'I chose my favourite seat right by the window and watched shopkeepers sweep clean pavements along the high street.',
        focusWords: ['favourite', 'window'],
        ipaFocus: 'Cluster /str/ in "street"',
        earNote: 'Notice the smooth rhythm across "right by the window" with unstressed "by the".',
      },
      {
        id: 'ss-mb-7',
        text: 'Near the old stone fountain, two cyclists stopped briefly to share directions with a confused tourist carrying a folding map.',
        focusWords: ['fountain', 'directions'],
        ipaFocus: 'Plurals in "cyclists"',
        earNote: 'The /sts/ cluster at the end of "cyclists" is soft; grammar cues show it is plural.',
      },
      {
        id: 'ss-mb-8',
        text: 'Normally after eight o clock, traffic crawls along this avenue and standing passengers bump shoulders at every sharp turn.',
        focusWords: ['traffic', 'avenue'],
        ipaFocus: 'Reduced "at every"',
        earNote: 'Fast speech flaps the /t/ in "at" right into the opening vowel of "every".',
      },
      {
        id: 'ss-mb-9',
        text: 'On that peaceful Monday morning, though, we reached the university gates nearly twelve minutes ahead of schedule.',
        focusWords: ['peaceful', 'schedule'],
        ipaFocus: 'UK /ʃ/ vs US /sk/ in "schedule"',
        earNote: 'Try toggling the accent menu between UK and US to hear how "schedule" shifts.',
      },
      {
        id: 'ss-mb-10',
        text: 'Arriving early gave me calm time to review my lecture notes on a wooden bench without rushing.',
        focusWords: ['review', 'rushing'],
        ipaFocus: 'Reduced "to" /tə/',
        earNote: 'Function words like "to" and "on a" sit lightly between stressed content nouns.',
      },
      {
        id: 'ss-mb-11',
        text: 'Ever since that day, I have tried setting my alarm slightly earlier so every week begins on a steadier note.',
        focusWords: ['alarm', 'steadier'],
        ipaFocus: 'Soft linking "on a"',
        earNote: 'Notice how the speaker lowers pitch slightly on "steadier note" to close the story.',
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
        explanation: 'The opening line says they woke up twenty minutes earlier than usual.',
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
        explanation: 'They bought a warm cup of tea and a plain roll before heading to the stop.',
      },
      {
        id: 'ss-mb-q3',
        prompt: 'Which bus route did the speaker catch?',
        options: [
          'Number forty',
          'Number fourteen',
          'Number four',
          'Number twenty-four',
        ],
        correctIndex: 1,
        explanation: 'They clearly mention the number fourteen bus pulling up.',
      },
      {
        id: 'ss-mb-q4',
        prompt: 'What did the two cyclists near the stone fountain do?',
        options: [
          'Waited for the bus with the speaker',
          'Bought tea from the corner bakery',
          'Shared directions with a confused tourist',
          'Repaired a broken bicycle chain',
        ],
        correctIndex: 2,
        explanation: 'The story describes two cyclists stopping briefly to give directions to a tourist with a folding map.',
      },
    ],
  },
  {
    id: 'ss-library-key',
    trackId: 'short-stories',
    title: 'The Quiet Corner',
    level: 'Independent',
    scenario: 'University Library',
    audioUrl: '/audio/listening/ss-library-key.mp3',
    audioAccent: 'en-US',
    audioVoices: ['Heart (US)'],
    audioLicense: 'Apache-2.0 (Kokoro-82M) · Original CLSL Script',
    voiceProfileId: 'us-warm',
    source: 'clsl',
    authorLabel: 'CLSL',
    summary: 'How one student switched from a noisy ground floor cafe to a reliable third floor desk habit and transformed her exam preparation.',
    durationLabel: '1 min 40 sec',
    keyPhrases: [
      { phrase: 'wooden tables', meaning: 'sturdy study desks made of timber' },
      { phrase: 'felt distracted', meaning: 'lost concentration or focus' },
      { phrase: 'doubled her confidence', meaning: 'made her feel twice as sure of herself' },
    ],
    sentences: [
      {
        id: 'ss-lk-1',
        text: 'For the first two weeks of the spring term, Maya tried revising inside the ground floor cafe because she liked the warm lighting and music.',
        focusWords: ['revising', 'lighting'],
        ipaFocus: 'Connected "first two"',
        earNote: 'Two /t/ sounds meet at "first two", merging into one held consonant.',
      },
      {
        id: 'ss-lk-2',
        text: 'At first the background buzz felt motivating, yet espresso machines hissed constantly and friends kept stopping beside her table to chat.',
        focusWords: ['motivating', 'constantly'],
        ipaFocus: 'Contrast marker "yet"',
        earNote: 'Listen for "yet" signalling a shift from positive mood to the real problem.',
      },
      {
        id: 'ss-lk-3',
        text: 'By Friday evening she realized she had read the very same history chapter three times without recalling a single important date.',
        focusWords: ['realized', 'chapter'],
        ipaFocus: 'US "realized" / UK "realised"',
        earNote: 'Both British and American spellings sound identical and are accepted.',
      },
      {
        id: 'ss-lk-4',
        text: 'Frustrated, she walked into the main library and asked the desk clerk whether there was a quiet corner with natural daylight.',
        focusWords: ['frustrated', 'daylight'],
        ipaFocus: 'Stress: FRUS-tra-ted',
        earNote: 'Notice the crisp unstressed "whether" linking smoothly into "there was".',
      },
      {
        id: 'ss-lk-5',
        text: 'The clerk smiled and pointed toward the third floor reading room, explaining that nobody was permitted to answer phone calls up there.',
        focusWords: ['third', 'permitted'],
        ipaFocus: 'Voiceless /θ/ in "third"',
        earNote: 'Anchor on stressed nouns: "third floor", "reading room", and "phone calls".',
      },
      {
        id: 'ss-lk-6',
        text: 'The following Monday morning, Maya climbed the stairs early and claimed a corner desk beside the tall west window overlooking the courtyard.',
        focusWords: ['climbed', 'courtyard'],
        ipaFocus: 'Silent "b" in "climbed"',
        earNote: 'Go straight from /m/ to /d/ in "climbed"; the letter "b" is completely silent.',
      },
      {
        id: 'ss-lk-7',
        text: 'Although the chairs creaked slightly, the wide wooden tables kept her laptop, textbooks, and index cards neatly organized.',
        focusWords: ['although', 'wooden', 'organized'],
        ipaFocus: 'Voiced /ð/ in "although"',
        earNote: 'The soft /z/ sound inside "organized" blends gently into the past suffix /d/.',
      },
      {
        id: 'ss-lk-8',
        text: 'Whenever she felt distracted or overwhelmed by a dense paragraph, she wrote the very next tiny task on a yellow sticky note.',
        focusWords: ['distracted', 'wrote'],
        ipaFocus: 'Silent "w" in "wrote"',
        earNote: '"Wrote" sounds identical to "rote", so context identifies the verb.',
      },
      {
        id: 'ss-lk-9',
        text: 'She also silenced notifications, tucked her phone inside her backpack, and worked in focused twenty-five minute sprints followed by brief walks.',
        focusWords: ['notifications', 'sprints'],
        ipaFocus: 'Numbers "twenty-five"',
        earNote: 'Speakers pause briefly before "followed by" to separate the work block from the break.',
      },
      {
        id: 'ss-lk-10',
        text: 'One rainy Wednesday before midterms, her laptop charger stopped working, yet she simply switched to handwritten flashcards instead of leaving early.',
        focusWords: ['midterms', 'flashcards'],
        ipaFocus: 'Compound stress: FLASH-cards',
        earNote: 'Notice how resilience shows through the calm verb phrase "simply switched".',
      },
      {
        id: 'ss-lk-11',
        text: 'Soon two classmates noticed how steady her progress looked and asked to join the silent row for afternoon review hours.',
        focusWords: ['steady', 'afternoon'],
        ipaFocus: 'Linking "asked to"',
        earNote: 'Fast speech drops the /t/ burst slightly in "asked to join".',
      },
      {
        id: 'ss-lk-12',
        text: 'By the end of the semester, that quiet corner had replaced late-night cramming and doubled her confidence walking into every exam hall.',
        focusWords: ['semester', 'doubled'],
        ipaFocus: 'Reduced "of the" /əvðə/',
        earNote: 'Keep attention on "semester", "replaced", and "doubled her confidence".',
      },
    ],
    comprehension: [
      {
        id: 'ss-lk-q1',
        prompt: 'Why did Maya stop revising in the ground floor cafe?',
        options: [
          'The cafe stopped serving coffee after lunch.',
          'Noise from espresso machines and chats kept breaking her focus.',
          'Wi-Fi access was restricted to professors.',
          'The tables were too small for one notebook.',
        ],
        correctIndex: 1,
        explanation: 'Constant machine noise and friends stopping to chat caused her to re-read the same chapter without remembering dates.',
      },
      {
        id: 'ss-lk-q2',
        prompt: 'What rule applied inside the third floor reading room?',
        options: [
          'Students had to wear uniforms.',
          'Laptops were completely banned.',
          'Nobody was allowed to answer phone calls.',
          'Only group discussions were permitted.',
        ],
        correctIndex: 2,
        explanation: 'The desk clerk explained that nobody was permitted to answer phone calls on the third floor.',
      },
      {
        id: 'ss-lk-q3',
        prompt: 'How did Maya handle her laptop charger breaking before midterms?',
        options: [
          'She went straight home and skipped studying.',
          'She switched to handwritten flashcards and stayed.',
          'She borrowed money from the desk clerk.',
          'She moved back down to the noisy cafe.',
        ],
        correctIndex: 1,
        explanation: 'Instead of leaving early, she stayed focused using handwritten flashcards.',
      },
      {
        id: 'ss-lk-q4',
        prompt: 'What long-term habit replaced late-night cramming by the end of term?',
        options: [
          'Reading notes aloud in the park',
          'Studying in focused 25-minute sprints inside the quiet corner',
          'Watching recorded lectures at double speed',
          'Memorising entire textbooks the night before',
        ],
        correctIndex: 1,
        explanation: 'The combination of the quiet corner, muted phone, and 25-minute sprints doubled her exam confidence.',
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
    audioUrl: '/audio/listening/cv-study-group.mp3',
    audioAccent: 'en-US',
    audioVoices: ['Bella (US)', 'Michael (US)'],
    audioLicense: 'Apache-2.0 (Kokoro-82M) · Original CLSL Script',
    voiceProfileId: 'in-dual',
    source: 'clsl',
    authorLabel: 'CLSL',
    summary: 'Two classmates grab lunch at the campus cafe, untangle a timetable mix-up, and plan a smooth presentation rehearsal.',
    durationLabel: '1 min 38 sec',
    keyPhrases: [
      { phrase: 'as long as', meaning: 'only if; provided that' },
      { phrase: 'near the stairs', meaning: 'beside the staircase' },
      { phrase: 'feedback round', meaning: 'time to share quick suggestions' },
    ],
    sentences: [
      {
        id: 'cv-sg-1',
        speaker: 'Maya',
        text: "Hey Devon, I'm grabbing a quick bite before the afternoon lecture. Want anything from the counter while I'm in line?",
        focusWords: ['lecture', 'counter'],
        ipaFocus: 'Casual "I\'m" /aɪm/',
        earNote: 'Listen for how smoothly "Want anything" drops the opening "Do you" in casual speech.',
      },
      {
        id: 'cv-sg-2',
        speaker: 'Devon',
        text: "Oh, thanks! Could you pick up a warm cheese toastie and a bottle of still water? I'll pay you back right after we sit down.",
        focusWords: ['cheese', 'bottle'],
        ipaFocus: 'Linked "pick up a"',
        earNote: 'Function words "pick up a" blend together as one rhythmic beat.',
      },
      {
        id: 'cv-sg-3',
        speaker: 'Maya',
        text: "No problem at all. By the way, are you free after class on Thursday to practise our group presentation once more?",
        focusWords: ['Thursday', 'practise'],
        ipaFocus: 'Casual "Are you" /ərjə/',
        earNote: '"Are you" often softens at the start of friendly planning questions.',
      },
      {
        id: 'cv-sg-4',
        speaker: 'Devon',
        text: "Yeah, I'd really like that. We still have a couple of rough transitions between your budget slide and my summary chart.",
        focusWords: ['transitions', 'budget'],
        ipaFocus: 'Contraction "I\'d" /aɪd/',
        earNote: 'Watch the weak "of" in "couple of rough" leading into the noun "transitions".',
      },
      {
        id: 'cv-sg-5',
        speaker: 'Maya',
        text: "Exactly what I noticed last night. What time works best on your calendar?",
        focusWords: ['noticed', 'calendar'],
        ipaFocus: 'Ending /t/ on "noticed"',
        earNote: 'The past suffix "-ed" on "noticed" sounds like a crisp /t/.',
      },
      {
        id: 'cv-sg-6',
        speaker: 'Devon',
        text: "I can meet at four thirty, as long as we wrap up before six because my bus leaves ten minutes past.",
        focusWords: ['thirty', 'finish'],
        ipaFocus: 'Phrasal verb "wrap up"',
        earNote: '"Wrap up" means finish; pay close attention to both times: four thirty and six.',
      },
      {
        id: 'cv-sg-7',
        speaker: 'Maya',
        text: "Wait a second, don't you usually have chemistry lab until five o clock on Thursdays?",
        focusWords: ['chemistry', 'until'],
        ipaFocus: 'Silent syllable in "chemistry"',
        earNote: 'Rising pitch at the end signals Maya is double-checking Devon’s timetable.',
      },
      {
        id: 'cv-sg-8',
        speaker: 'Devon',
        text: "Oh, good catch! Our instructor moved it to Wednesday morning this week because the main lab floor is getting repaired.",
        focusWords: ['Wednesday', 'repaired'],
        ipaFocus: 'Silent "d" in "Wednesday"',
        earNote: '"Wednesday" is spoken as two beats: /ˈwenz.deɪ/.',
      },
      {
        id: 'cv-sg-9',
        speaker: 'Maya',
        text: "That works out nicely then. I'll book the small glass study room near the stairs and bring the printed slides with us.",
        focusWords: ['stairs', 'slides'],
        ipaFocus: 'Cluster /sl/ in "slides"',
        earNote: '"I\'ll" runs directly into "book" with barely a vowel pause.',
      },
      {
        id: 'cv-sg-10',
        speaker: 'Devon',
        text: "Brilliant. Should we also time ourselves with a stopwatch so we don't accidentally go past our ten-minute limit?",
        focusWords: ['stopwatch', 'accidentally'],
        ipaFocus: 'Stress: ac-ci-DEN-tal-ly',
        earNote: 'Anchor on "stopwatch" and "ten-minute limit" to catch the core plan.',
      },
      {
        id: 'cv-sg-11',
        speaker: 'Maya',
        text: "Definitely. Last semester our team ran four minutes long and got cut off right before our conclusion.",
        focusWords: ['semester', 'conclusion'],
        ipaFocus: 'Linked "ran four"',
        earNote: 'Listen for the cautionary tone explaining why timing matters.',
      },
      {
        id: 'cv-sg-12',
        speaker: 'Devon',
        text: "Ouch, let's avoid that! I'll also write down two tough audience questions for our feedback round so we feel completely prepared.",
        focusWords: ['write', 'feedback'],
        ipaFocus: 'Silent "w" in "write"',
        earNote: '"Completely prepared" carries clear closing stress at the end of the turn.',
      },
      {
        id: 'cv-sg-13',
        speaker: 'Maya',
        text: "Perfect, I'll message you the room number as soon as the library booking confirms. Let's grab our lunch before the rush hits.",
        focusWords: ['booking', 'confirm'],
        ipaFocus: 'Natural idiom "before the rush hits"',
        earNote: 'Speakers speed up slightly on familiar closing lines.',
      },
    ],
    comprehension: [
      {
        id: 'cv-sg-q1',
        prompt: 'What did Devon ask Maya to order from the counter?',
        options: [
          'Two iced coffees and a muffin',
          'A warm cheese toastie and a bottle of still water',
          'A soup bowl and sparkling water',
          'A salad wrap and orange juice',
        ],
        correctIndex: 1,
        explanation: 'Devon requested a warm cheese toastie and a bottle of still water.',
      },
      {
        id: 'cv-sg-q2',
        prompt: 'Why is Devon unexpectedly free on Thursday afternoon?',
        options: [
          'The lab was permanently dropped.',
          'His lab moved to Wednesday morning while the floor is repaired.',
          'He swapped classes with Maya.',
          'Thursday classes became optional.',
        ],
        correctIndex: 1,
        explanation: 'The instructor shifted chemistry lab to Wednesday morning due to floor repairs.',
      },
      {
        id: 'cv-sg-q3',
        prompt: 'Why do they want to use a stopwatch during rehearsal?',
        options: [
          'To measure how fast they speak individual words',
          'To make sure they do not exceed their ten-minute limit',
          'To track how long lunch takes',
          'To compete with another group',
        ],
        correctIndex: 1,
        explanation: 'Last semester Maya’s team ran over and got cut off before the conclusion.',
      },
      {
        id: 'cv-sg-q4',
        prompt: 'What extra preparation will Devon bring to the Thursday session?',
        options: [
          'Extra printed slides',
          'Two tough audience questions for the feedback round',
          'A room key from reception',
          'Snacks for the whole class',
        ],
        correctIndex: 1,
        explanation: 'Devon promises to write down two tough audience questions for practice feedback.',
      },
    ],
  },
  {
    id: 'cv-project-check',
    trackId: 'conversations',
    title: 'Checking an Apartment Listing',
    level: 'Independent',
    scenario: 'Phone Call',
    audioUrl: '/audio/listening/cv-project-check.mp3',
    audioAccent: 'en-GB',
    audioVoices: ['Emma (UK)', 'Lewis (UK)'],
    audioLicense: 'Apache-2.0 (Kokoro-82M) · Original CLSL Script',
    voiceProfileId: 'au-dual',
    source: 'clsl',
    authorLabel: 'CLSL',
    summary: 'A young professional calls a landlord about a one-bedroom flat, asking about bills, transport, laundry, deposit, and evening viewing.',
    durationLabel: '1 min 43 sec',
    keyPhrases: [
      { phrase: 'utility bills', meaning: 'monthly costs for electricity, water, and gas' },
      { phrase: 'ten-minute walk', meaning: 'a distance reachable in ten minutes on foot' },
      { phrase: 'move-in date', meaning: 'the day a new tenant can start living there' },
    ],
    sentences: [
      {
        id: 'cv-pc-1',
        speaker: 'Priya',
        text: "Good morning, I'm calling about the one-bedroom flat advertised on Park Lane. Is it still available for next month?",
        focusWords: ['available', 'advertised'],
        ipaFocus: 'Stress: a-VAIL-a-ble',
        earNote: 'Listen for the strong second syllable in "available" and casual linking on "I\'m calling".',
      },
      {
        id: 'cv-pc-2',
        speaker: 'Sam',
        text: "Yes, it is, though we've already had two enquiries since Monday morning. Are you hoping to move in around the first of the month?",
        focusWords: ['enquiries', 'hoping'],
        ipaFocus: 'Contraction "we\'ve"',
        earNote: '"We\'ve already" glides softly; tune into the date "the first of the month".',
      },
      {
        id: 'cv-pc-3',
        speaker: 'Priya',
        text: "Ideally, yes, because my current lease wraps up on the thirtieth. Could you tell me whether the monthly rent includes utility bills?",
        focusWords: ['whether', 'utility'],
        ipaFocus: 'Blended "Could you" /kʊdʒə/',
        earNote: 'In natural phone calls, "Could you" often sounds like a soft /kʊdʒə/.',
      },
      {
        id: 'cv-pc-4',
        speaker: 'Sam',
        text: "Cold water and building maintenance are included, while electricity, gas heating, and home internet are billed separately.",
        focusWords: ['maintenance', 'separately'],
        ipaFocus: 'Stress: MAIN-te-nance',
        earNote: 'Notice how Sam groups included items first and separate costs second.',
      },
      {
        id: 'cv-pc-5',
        speaker: 'Priya',
        text: "That makes sense. How about laundry facilities and street noise? I sometimes take early morning video calls from home.",
        focusWords: ['laundry', 'facilities'],
        ipaFocus: 'Vowel /ɔː/ in "laundry"',
        earNote: 'Short framing questions like "How about..." introduce a brand-new topic smoothly.',
      },
      {
        id: 'cv-pc-6',
        speaker: 'Sam',
        text: "There is a washing machine tucked inside the hallway cupboard, and the bedroom faces the back garden rather than the main road.",
        focusWords: ['cupboard', 'garden'],
        ipaFocus: 'Silent "p" in "cupboard"',
        earNote: '"Cupboard" sounds like /ˈkʌb.əd/, dropping both the "p" and extra vowel.',
      },
      {
        id: 'cv-pc-7',
        speaker: 'Priya',
        text: "Oh, that's a relief! And how close is the flat to the train station and a grocery store?",
        focusWords: ['relief', 'grocery'],
        ipaFocus: 'Bright exclamation lift',
        earNote: 'Pitch rises warmly on "that\'s a relief!" before moving to the next practical check.',
      },
      {
        id: 'cv-pc-8',
        speaker: 'Sam',
        text: "The train station is roughly a ten-minute walk east, and there is a small supermarket right opposite the bakery at the corner.",
        focusWords: ['supermarket', 'opposite'],
        ipaFocus: 'Reduced "roughly a"',
        earNote: 'Anchor on compass cues ("east") and nearby landmarks ("bakery at the corner").',
      },
      {
        id: 'cv-pc-9',
        speaker: 'Priya',
        text: "Could I also ask how much deposit is required and how long the minimum contract runs?",
        focusWords: ['deposit', 'minimum'],
        ipaFocus: 'Stress: de-POS-it',
        earNote: 'Polite indirect framing ("Could I also ask...") sounds calm and professional.',
      },
      {
        id: 'cv-pc-10',
        speaker: 'Sam',
        text: "We ask for one month of rent as a refundable deposit on a twelve-month agreement, with a break option after month eight.",
        focusWords: ['refundable', 'agreement'],
        ipaFocus: 'Linking "months" / "month eight"',
        earNote: 'Numbers carry heavy stress: "one month", "twelve-month", and "month eight".',
      },
      {
        id: 'cv-pc-11',
        speaker: 'Priya',
        text: "That works really well for my schedule. Would tomorrow evening around six thirty suit you for a quick viewing?",
        focusWords: ['schedule', 'viewing'],
        ipaFocus: 'Polite "Would ... suit you"',
        earNote: 'Listen for the tentative wording keeping the appointment polite and flexible.',
      },
      {
        id: 'cv-pc-12',
        speaker: 'Sam',
        text: "Six thirty works nicely. Just bring a photo ID when you stop by, and we can walk through the flat and check the garden access.",
        focusWords: ['access', 'garden'],
        ipaFocus: 'Phrasal verb "stop by"',
        earNote: '"Stop by" means visit briefly; notice the relaxed friendly rhythm.',
      },
      {
        id: 'cv-pc-13',
        speaker: 'Priya',
        text: "Will do! Is this the best mobile number if traffic holds me up by five minutes?",
        focusWords: ['mobile', 'traffic'],
        ipaFocus: 'Phrasal verb "holds me up"',
        earNote: '"Holds me up" means delays me; common in real-life travel calls.',
      },
      {
        id: 'cv-pc-14',
        speaker: 'Sam',
        text: "Yes, text me anytime. I'll send you the exact buzzer code before lunch today, and I'll meet you right by the front gate.",
        focusWords: ['buzzer', 'exact'],
        ipaFocus: 'Closing cadence',
        earNote: 'Speakers slow slightly on the final promise to wrap up phone calls clearly.',
      },
    ],
    comprehension: [
      {
        id: 'cv-pc-q1',
        prompt: 'Which costs are included in the monthly rent?',
        options: [
          'Electricity and home internet',
          'Cold water and building maintenance',
          'Gas heating and electricity',
          'All utility bills without exception',
        ],
        correctIndex: 1,
        explanation: 'Sam says cold water and building maintenance are included, while electricity, gas heating, and internet are billed separately.',
      },
      {
        id: 'cv-pc-q2',
        prompt: 'Why is the flat likely to be quiet for Priya’s early video calls?',
        options: [
          'It is located underground.',
          'The bedroom faces the back garden instead of the main road.',
          'No cars are allowed anywhere in the neighbourhood.',
          'It has triple-thick shutters on the balcony.',
        ],
        correctIndex: 1,
        explanation: 'Sam notes that the bedroom faces the back garden rather than the main road.',
      },
      {
        id: 'cv-pc-q3',
        prompt: 'When does the twelve-month agreement allow a break option?',
        options: [
          'After month three',
          'After month six',
          'After month eight',
          'No break option is offered',
        ],
        correctIndex: 2,
        explanation: 'Sam mentions a twelve-month agreement with a break option after month eight.',
      },
      {
        id: 'cv-pc-q4',
        prompt: 'What does Sam ask Priya to bring to tomorrow’s viewing?',
        options: [
          'A photo ID',
          'A signed contract',
          'A cash deposit',
          'Her previous electricity bill',
        ],
        correctIndex: 0,
        explanation: 'Sam asks Priya to bring a photo ID when stopping by at six thirty.',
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
    audioUrl: '/audio/listening/nb-urban-trees.mp3',
    audioAccent: 'en-GB',
    audioVoices: ['Alice (UK)'],
    audioLicense: 'Apache-2.0 (Kokoro-82M) · Original CLSL Script',
    voiceProfileId: 'uk-host',
    source: 'clsl',
    authorLabel: 'CLSL',
    summary: 'An extended local radio report explaining how native street trees, cisterns, and neighbourhood volunteers are cutting summer heat along crowded routes.',
    durationLabel: '1 min 46 sec',
    keyPhrases: [
      { phrase: 'native trees', meaning: 'trees that naturally grow in that local climate' },
      { phrase: 'continuous shade', meaning: 'unbroken tree cover along a whole street' },
      { phrase: 'long-term care', meaning: 'regular watering and pruning over many years' },
    ],
    sentences: [
      {
        id: 'nb-ut-1',
        text: 'Good evening, and welcome to the local environment bulletin. Across the region, several fast-growing cities are planting native trees along their busiest bus routes to beat rising summer heat.',
        focusWords: ['several', 'native', 'busiest'],
        ipaFocus: 'Fast "sev-ral"',
        earNote: 'Broadcast readers compress "several" to two syllables during crisp bulletins.',
      },
      {
        id: 'nb-ut-2',
        text: 'Instead of scattering single saplings inside distant parks, planners are building unbroken green corridors right where commuters wait every afternoon.',
        focusWords: ['scattering', 'corridors'],
        ipaFocus: 'Contrast "Instead of"',
        earNote: 'Listen for "Instead of" introducing the older method being replaced.',
      },
      {
        id: 'nb-ut-3',
        text: 'Urban researchers who tracked twelve busy junctions found that continuous shade can lower afternoon pavement temperatures by nearly four degrees.',
        focusWords: ['continuous', 'pavement', 'degrees'],
        ipaFocus: 'Stress: con-TIN-u-ous',
        earNote: 'Anchor on statistics and nouns: "twelve busy junctions" and "nearly four degrees".',
      },
      {
        id: 'nb-ut-4',
        text: 'On the hottest days of July, shaded bus shelters also stayed noticeably cooler than bare concrete stops just two blocks away.',
        focusWords: ['noticeably', 'concrete'],
        ipaFocus: 'Stress: CON-crete',
        earNote: 'Notice the crisp contrast between "shaded bus shelters" and "bare concrete stops".',
      },
      {
        id: 'nb-ut-5',
        text: 'Shopkeepers and parents along Market Road report calmer sidewalks, far less midday glare, and cleaner air outside primary school gates.',
        focusWords: ['sidewalks', 'cleaner'],
        ipaFocus: 'Silent "l" in "calmer"',
        earNote: 'Catch plural /s/ sounds on "sidewalks", "shopkeepers", and "parents".',
      },
      {
        id: 'nb-ut-6',
        text: 'Bus drivers added that passengers now queue patiently beneath the canopy instead of crowding into narrow shop doorways for relief.',
        focusWords: ['patiently', 'canopy'],
        ipaFocus: 'Soft /ʃ/ in "patiently"',
        earNote: 'Listen for smooth linking on "beneath the canopy".',
      },
      {
        id: 'nb-ut-7',
        text: 'Still, city engineers warn that planting young trees is only half the task during long dry spells in late summer.',
        focusWords: ['engineers', 'spells'],
        ipaFocus: 'Contrast marker "Still"',
        earNote: '"Still" signals an upcoming warning or practical catch.',
      },
      {
        id: 'nb-ut-8',
        text: 'Roughly one in five saplings struggles to survive its first two years if root zones dry out beneath sealed tarmac roads.',
        focusWords: ['survive', 'tarmac'],
        ipaFocus: 'Fraction "one in five"',
        earNote: 'Radio reporters stress ratios clearly so listeners catch them immediately.',
      },
      {
        id: 'nb-ut-9',
        text: 'To fix that gap, upcoming streets will pair deep planting pits with underground rainwater storage tanks fed straight from roof drains.',
        focusWords: ['rainwater', 'storage'],
        ipaFocus: 'Compound stress: RAIN-wa-ter',
        earNote: 'Notice the action frame "To fix that gap" signalling the solution.',
      },
      {
        id: 'nb-ut-10',
        text: 'Weekend volunteer groups have also signed up to inspect young trunks, clear litter, and log watering schedules on a public city map.',
        focusWords: ['volunteer', 'inspect'],
        ipaFocus: 'Stress: vol-un-TEER',
        earNote: 'Triplet lists ("inspect, clear, log") keep an even rising-rising-falling cadence.',
      },
      {
        id: 'nb-ut-11',
        text: 'Funding for the next expansion phase will be put before the city council next Tuesday, with early work scheduled to start in October.',
        focusWords: ['funding', 'council'],
        ipaFocus: '"ph" as /f/ in "phase"',
        earNote: 'Catch both key dates: "next Tuesday" for the vote and "October" for construction.',
      },
      {
        id: 'nb-ut-12',
        text: 'Residents can read the full street list and sign up for weekend care teams through the local library desk or community portal.',
        focusWords: ['residents', 'community'],
        ipaFocus: 'Broadcast sign-off tone',
        earNote: 'Closing bulletin lines drop pitch cleanly at the final word.',
      },
    ],
    comprehension: [
      {
        id: 'nb-ut-q1',
        prompt: 'What is different about the new tree-planting approach?',
        options: [
          'Only tall fruit trees are allowed in parks.',
          'Planners are building continuous green corridors right along busy bus routes.',
          'Trees are being placed exclusively on private rooftops.',
          'Old trees are being removed from Market Road.',
        ],
        correctIndex: 1,
        explanation: 'Instead of single saplings in distant parks, cities are building unbroken shade corridors along busy bus routes.',
      },
      {
        id: 'nb-ut-q2',
        prompt: 'Roughly how many saplings struggle to survive their first two years if roots dry out?',
        options: [
          'One in twenty',
          'One in ten',
          'One in five',
          'Half of all trees',
        ],
        correctIndex: 2,
        explanation: 'Engineers note roughly one in five saplings struggles without reliable root moisture.',
      },
      {
        id: 'nb-ut-q3',
        prompt: 'How will upcoming streets keep young tree roots watered?',
        options: [
          'By using daily water trucks from the river',
          'By pairing deep pits with underground rainwater storage tanks',
          'By closing sidewalks during dry months',
          'By watering exclusively at midnight',
        ],
        correctIndex: 1,
        explanation: 'New streets will connect underground rainwater storage tanks directly from roof drains.',
      },
      {
        id: 'nb-ut-q4',
        prompt: 'When is early work scheduled to begin if the council approves funding next Tuesday?',
        options: [
          'In July',
          'In August',
          'In October',
          'Next spring',
        ],
        correctIndex: 2,
        explanation: 'The report states council votes next Tuesday with early work set to begin in October.',
      },
    ],
  },
  {
    id: 'nb-battery-grid',
    trackId: 'news-briefs',
    title: 'Storing Noon Sunlight',
    level: 'Proficient',
    scenario: 'Science Podcast Interview',
    audioUrl: '/audio/listening/nb-battery-grid.mp3',
    audioAccent: 'en-US',
    audioVoices: ['Nicole (US)', 'Fenrir (US)'],
    audioLicense: 'Apache-2.0 (Kokoro-82M) · Original CLSL Script',
    voiceProfileId: 'us-dual',
    source: 'clsl',
    authorLabel: 'CLSL',
    summary: 'An in-depth science podcast conversation examining modular neighbourhood batteries, evening peak demand, substation upgrades, and long-term safety audits.',
    durationLabel: '2 min 51 sec',
    keyPhrases: [
      { phrase: 'surplus electricity', meaning: 'extra power produced above immediate demand' },
      { phrase: 'peak demand', meaning: 'the hours when homes and offices use the most power' },
      { phrase: 'independent audits', meaning: 'formal reviews done by outside experts' },
    ],
    sentences: [
      {
        id: 'nb-bg-1',
        speaker: 'Host',
        text: 'Welcome back to Gridline Weekly. For years, solar farms generated far more electricity at midday than nearby towns could actually consume. Has that classic bottleneck finally started to shift?',
        focusWords: ['generated', 'bottleneck'],
        ipaFocus: 'Soft /dʒ/ in "generated"',
        earNote: 'Host openings frame the central tension quickly: midday supply vs real-time use.',
      },
      {
        id: 'nb-bg-2',
        speaker: 'Analyst',
        text: 'Significantly, yes. Over the past eighteen months, local utilities have begun deploying modular battery units capable of stabilizing regional grids within seconds.',
        focusWords: ['modular', 'stabilizing'],
        ipaFocus: 'Stress: MOD-u-lar',
        earNote: 'Single-word emphasis like "Significantly" hooks listeners before technical detail.',
      },
      {
        id: 'nb-bg-3',
        speaker: 'Analyst',
        text: 'Any surplus electricity captured around noon is stored inside neighborhood containers and discharged smoothly after sunset, right when peak evening demand hits.',
        focusWords: ['surplus', 'discharged'],
        ipaFocus: 'Ending /t/ vs /d/ cluster',
        earNote: 'Notice how fast "is stored inside" flows compared with stressed "peak evening demand".',
      },
      {
        id: 'nb-bg-4',
        speaker: 'Host',
        text: 'Before we celebrate, give us a concrete picture. What happened in the coastal town trial people have been quoting all quarter?',
        focusWords: ['concrete', 'quarter'],
        ipaFocus: 'Question pacing shift',
        earNote: 'Podcast hosts pivot smoothly from theory into real-world case examples.',
      },
      {
        id: 'nb-bg-5',
        speaker: 'Analyst',
        text: 'That town installed six compact units behind an existing bus depot. During peak summer evenings, those blocks cut diesel backup generation by roughly thirty-eight percent.',
        focusWords: ['compact', 'generation'],
        ipaFocus: 'Numbers "thirty-eight percent"',
        earNote: 'Keep your ear alert for numbers following "roughly", "nearly", or "about".',
      },
      {
        id: 'nb-bg-6',
        speaker: 'Analyst',
        text: 'Residents didn’t notice any voltage flicker or switching delay, because automated sensors adjusted supply faster than a single ceiling light could dim.',
        focusWords: ['voltage', 'automated'],
        ipaFocus: 'Stress: AU-to-ma-ted',
        earNote: 'Notice how the everyday comparison ("ceiling light") clarifies technical jargon.',
      },
      {
        id: 'nb-bg-7',
        speaker: 'Host',
        text: 'Thirty-eight percent is striking. So are hardware prices no longer the main barrier to rolling this out nationwide?',
        focusWords: ['striking', 'barrier'],
        ipaFocus: 'Echoing key stats',
        earNote: 'Rising pitch turns a paraphrased summary into a clarifying follow-up question.',
      },
      {
        id: 'nb-bg-8',
        speaker: 'Analyst',
        text: 'Not quite. Analysts caution that aging substation upgrades and heavy transformer backorders remain essential hurdles despite steadily falling battery cell costs.',
        focusWords: ['substation', 'transformer'],
        ipaFocus: 'Cluster /sts/ in "analysts"',
        earNote: 'Fast clusters like /sts/ soften slightly; rely on plural verbs like "remain".',
      },
      {
        id: 'nb-bg-9',
        speaker: 'Analyst',
        text: 'In several districts, permits and grid connection studies actually take longer to approve than installing the physical racks on site.',
        focusWords: ['permits', 'physical'],
        ipaFocus: 'Noun stress: PER-mits',
        earNote: 'Contrast verb "per-MIT" with noun "PER-mits" stressed on the first syllable.',
      },
      {
        id: 'nb-bg-10',
        speaker: 'Host',
        text: 'And what about neighbors who worry about heat, noise, or how these packs get recycled at the end of their lifespan?',
        focusWords: ['recycled', 'lifespan'],
        ipaFocus: 'Three-item intonation list',
        earNote: 'Listen for the brief lift on "heat", "noise", and final drop on "lifespan".',
      },
      {
        id: 'nb-bg-11',
        speaker: 'Analyst',
        text: 'Those are entirely fair questions. That is precisely why independent audits will track thermal safety, round-trip efficiency, and recyclability across the next three years.',
        focusWords: ['efficiency', 'recyclability'],
        ipaFocus: 'Stress: ef-FI-cien-cy',
        earNote: 'Break long abstract words by their stressed middle syllable to decode quickly.',
      },
      {
        id: 'nb-bg-12',
        speaker: 'Analyst',
        text: 'Modern cooling loops also run quieter than a typical kitchen refrigerator at three meters, which makes placing them near clinics and schools practical.',
        focusWords: ['refrigerator', 'practical'],
        ipaFocus: 'Everyday analogy pacing',
        earNote: 'Listen carefully for the distance cue: "at three meters".',
      },
      {
        id: 'nb-bg-13',
        speaker: 'Host',
        text: 'If a smaller municipality wants to explore this next year without overstretching its budget, where should leaders actually begin?',
        focusWords: ['municipality', 'overstretching'],
        ipaFocus: 'Stress: mu-ni-ci-PAL-i-ty',
        earNote: 'Complex institutional nouns often carry a strong late stress near "-al-".',
      },
      {
        id: 'nb-bg-14',
        speaker: 'Analyst',
        text: 'Start with a single high-loss feeder line, publish transparent audit data from day one, and invite local engineers to inspect the site early.',
        focusWords: ['transparent', 'inspect'],
        ipaFocus: 'Imperative action cues',
        earNote: 'Action verbs ("Start", "publish", "invite") structure spoken advice cleanly.',
      },
      {
        id: 'nb-bg-15',
        speaker: 'Host',
        text: 'Clear steps and grounded numbers. Thanks for joining us today on Gridline Weekly.',
        focusWords: ['grounded', 'joining'],
        ipaFocus: 'Warm broadcast outro',
        earNote: 'Short wrap-up lines signal the end of an extended interview.',
      },
    ],
    comprehension: [
      {
        id: 'nb-bg-q1',
        prompt: 'By roughly how much did the coastal town trial cut diesel backup generation?',
        options: [
          'Eighteen percent',
          'Thirty-eight percent',
          'Fifty percent',
          'Eighty percent',
        ],
        correctIndex: 1,
        explanation: 'The six units behind the bus depot cut evening diesel backup by roughly thirty-eight percent.',
      },
      {
        id: 'nb-bg-q2',
        prompt: 'According to the analyst, what can take longer than physically installing battery racks?',
        options: [
          'Painting the containers',
          'Training local teachers',
          'Permits and grid connection studies',
          'Cleaning solar panels at noon',
        ],
        correctIndex: 2,
        explanation: 'In several districts, approvals and connection studies take longer than installing physical hardware.',
      },
      {
        id: 'nb-bg-q3',
        prompt: 'How quiet are modern cooling loops compared at three meters?',
        options: [
          'Quieter than a typical kitchen refrigerator',
          'As loud as a passing bus',
          'Completely silent even from one centimeter',
          'Louder than a diesel generator',
        ],
        correctIndex: 0,
        explanation: 'The analyst compares modern cooling noise to being quieter than a kitchen refrigerator at three meters.',
      },
      {
        id: 'nb-bg-q4',
        prompt: 'What three metrics will independent audits monitor over the next three years?',
        options: [
          'App downloads, ticket sales, and ads',
          'Thermal safety, round-trip efficiency, and recyclability',
          'Wind speed, rainfall, and road dust',
          'Factory hours, staffing, and rent',
        ],
        correctIndex: 1,
        explanation: 'Audits track thermal safety, round-trip efficiency, and recyclability.',
      },
    ],
  },

  // Academic & Lectures
  {
    id: 'ai-campus-tour',
    trackId: 'academic-ielts',
    title: 'Welcome Week Announcement',
    level: 'Independent',
    scenario: 'Campus Orientation Briefing',
    audioUrl: '/audio/listening/ai-campus-tour.mp3',
    audioAccent: 'en-US',
    audioVoices: ['Adam (US)'],
    audioLicense: 'Apache-2.0 (Kokoro-82M) · Original CLSL Script',
    voiceProfileId: 'in-guide',
    source: 'clsl',
    authorLabel: 'CLSL',
    summary: 'A full orientation week briefing covering ID cards, workshop rooms, lab safety, courtyard lunch, shuttle buses, and clash requests.',
    durationLabel: '1 min 19 sec',
    keyPhrases: [
      { phrase: 'identity cards', meaning: 'official campus ID badges' },
      { phrase: 'ground floor auditorium', meaning: 'large lecture hall on the street level' },
      { phrase: 'reschedule your session', meaning: 'move your assigned time slot to later' },
    ],
    sentences: [
      {
        id: 'ai-ct-1',
        text: 'Good morning everyone, and welcome to orientation week. Please take a quick moment to note down the key times and buildings for the next two days.',
        focusWords: ['orientation', 'buildings'],
        ipaFocus: 'Clear briefing opening',
        earNote: 'Announcements often preview the structure ("key times and buildings") first.',
      },
      {
        id: 'ai-ct-2',
        text: 'First, all incoming students must collect their official identity cards from Building B before four o clock sharp on Friday afternoon.',
        focusWords: ['collect', 'identity', 'building'],
        ipaFocus: 'Schwa /ə/ in "collect"',
        earNote: 'Capitalized building letters like "Building B" receive crisp stress.',
      },
      {
        id: 'ai-ct-3',
        text: 'Please bring a government photo ID to the front counter, because cards cannot be released to friends or classmates on your behalf.',
        focusWords: ['released', 'behalf'],
        ipaFocus: 'Ending /t/ on "released"',
        earNote: '"On your behalf" means instead of you or representing you.',
      },
      {
        id: 'ai-ct-4',
        text: 'Next, our morning technology workshop begins at nine fifteen sharp inside the ground floor auditorium right beside the main library.',
        focusWords: ['workshop', 'fifteen', 'auditorium'],
        ipaFocus: 'Stress: fif-TEEN vs FIF-ty',
        earNote: 'Keep the strong second syllable in "fifteen" clear so it never blurs into "fifty".',
      },
      {
        id: 'ai-ct-5',
        text: 'Bring a fully charged laptop and your valid student email address so our support desk can activate your laboratory network access.',
        focusWords: ['valid', 'laboratory'],
        ipaFocus: 'UK vs US "laboratory" stress',
        earNote: 'Compare how UK and US voices shift the main stress inside "laboratory".',
      },
      {
        id: 'ai-ct-6',
        text: 'Please note that open-toed sandals and hot drinks are not permitted inside the science wing during the short safety walk-through.',
        focusWords: ['sandals', 'permitted'],
        ipaFocus: 'Negative rule emphasis',
        earNote: 'Key restrictions are usually slowed slightly so new students catch every condition.',
      },
      {
        id: 'ai-ct-7',
        text: 'Light refreshments and club sign-up tables will open in the central courtyard immediately after the morning briefing wraps up.',
        focusWords: ['courtyard', 'immediately'],
        ipaFocus: 'Phrasal verb "wraps up"',
        earNote: '"Wraps up" simply means ends, blending across /psʌp/.',
      },
      {
        id: 'ai-ct-8',
        text: 'If you live off campus, free shuttle buses depart from Gate Three every twenty minutes until six thirty each evening this week.',
        focusWords: ['shuttle', 'depart'],
        ipaFocus: 'Interval "every twenty minutes"',
        earNote: 'Listen for both the departure gate ("Gate Three") and final time ("six thirty").',
      },
      {
        id: 'ai-ct-9',
        text: 'Finally, if you discover a timetable clash and need to reschedule your session, please contact the student help desk by noon tomorrow.',
        focusWords: ['reschedule', 'session'],
        ipaFocus: 'US /sk/ vs UK /ʃ/ in "schedule"',
        earNote: 'Signposting word "Finally" marks the last mandatory instruction.',
      },
      {
        id: 'ai-ct-10',
        text: 'Thank you for listening closely, and enjoy exploring campus with your peer mentors throughout the rest of the morning.',
        focusWords: ['mentors', 'throughout'],
        ipaFocus: 'Warm closing tone',
        earNote: 'Notice how final polite remarks lower pace slightly toward the period.',
      },
    ],
    comprehension: [
      {
        id: 'ai-ct-q1',
        prompt: 'Where and by when must students collect their identity cards?',
        options: [
          'Building A by noon Tuesday',
          'Building B before four o clock Friday afternoon',
          'The central courtyard after lunch',
          'Gate Three before six thirty',
        ],
        correctIndex: 1,
        explanation: 'Incoming students must pick up ID cards from Building B before four o clock on Friday.',
      },
      {
        id: 'ai-ct-q2',
        prompt: 'What is NOT permitted inside the science wing safety walk-through?',
        options: [
          'Charged laptops',
          'Open-toed sandals and hot drinks',
          'Student email addresses',
          'Notebooks and pens',
        ],
        correctIndex: 1,
        explanation: 'The briefing clearly restricts open-toed sandals and hot drinks inside the science wing.',
      },
      {
        id: 'ai-ct-q3',
        prompt: 'How often do the free shuttle buses leave from Gate Three?',
        options: [
          'Every ten minutes',
          'Every fifteen minutes',
          'Every twenty minutes until six thirty',
          'Once every hour until noon',
        ],
        correctIndex: 2,
        explanation: 'Shuttle buses depart from Gate Three every twenty minutes until six thirty each evening.',
      },
      {
        id: 'ai-ct-q4',
        prompt: 'What should a student do about a timetable clash?',
        options: [
          'Send a friend to collect their card',
          'Contact the student help desk by noon tomorrow',
          'Skip orientation week completely',
          'Wait outside the auditorium at five',
        ],
        correctIndex: 1,
        explanation: 'Students needing to reschedule must contact the student help desk by noon tomorrow.',
      },
    ],
  },
  {
    id: 'ai-cognitive-load',
    trackId: 'academic-ielts',
    title: 'Mini-Lecture: Working Memory',
    level: 'Proficient',
    scenario: 'University Psychology Lecture',
    audioUrl: '/audio/listening/ai-cognitive-load.mp3',
    audioAccent: 'en-GB',
    audioVoices: ['Fable (UK)'],
    audioLicense: 'Apache-2.0 (Kokoro-82M) · Original CLSL Script',
    voiceProfileId: 'uk-lecturer',
    source: 'clsl',
    authorLabel: 'CLSL',
    summary: 'A complete mini-lecture exploring chunking, visual diagrams, active recall, interleaving, sleep consolidation, and spaced practice schedules.',
    durationLabel: '2 min 08 sec',
    keyPhrases: [
      { phrase: 'working memory', meaning: 'short-term mental space used while solving tasks' },
      { phrase: 'group into chunks', meaning: 'combine related bits into smaller meaningful units' },
      { phrase: 'spaced practice', meaning: 'reviewing material across several separate days' },
    ],
    sentences: [
      {
        id: 'ai-cl-1',
        text: 'Let us begin today with a familiar puzzle: why can most adults effortlessly recall a ten-digit phone pattern, yet forget seven random numerals within seconds?',
        focusWords: ['effortlessly', 'numerals'],
        ipaFocus: 'Signpost "Let us begin"',
        earNote: 'Lecturers often open with a practical puzzle before introducing formal theory.',
      },
      {
        id: 'ai-cl-2',
        text: 'The explanation lies in working memory, the brief mental workspace that holds only a remarkably limited cluster of unfamiliar items at once.',
        focusWords: ['limited', 'unfamiliar'],
        ipaFocus: 'Linked "at once" /ətwʌns/',
        earNote: 'The /t/ of "at" connects directly onto the /w/ glide of "once".',
      },
      {
        id: 'ai-cl-3',
        text: 'When you stare at raw ungrouped letters or loose formulas, that narrow workspace saturates almost instantly and new facts push old ones aside.',
        focusWords: ['workspace', 'saturates'],
        ipaFocus: 'Stress: SAT-u-rates',
        earNote: 'Listen for vivid verbs like "saturates" explaining technical overload.',
      },
      {
        id: 'ai-cl-4',
        text: 'However, when learners deliberately group related ideas into meaningful chunks, retrieval under exam pressure becomes far more reliable.',
        focusWords: ['deliberately', 'retrieval'],
        ipaFocus: 'Stress: re-TRIE-val',
        earNote: 'Notice how the speaker lengthens "far" to highlight the measurable contrast.',
      },
      {
        id: 'ai-cl-5',
        text: 'Consequently, concise concept diagrams frequently outperform dense unbroken paragraphs during the initial stages of complex instruction.',
        focusWords: ['consequently', 'outperform'],
        ipaFocus: 'Transition: CON-se-quent-ly',
        earNote: 'Academic adverbs like "consequently" cue listeners that a key conclusion follows.',
      },
      {
        id: 'ai-cl-6',
        text: 'Now pause and consider a second trap students encounter every semester: mistaking smooth familiarity for genuine long-term mastery.',
        focusWords: ['familiarity', 'genuine'],
        ipaFocus: 'Rhetorical signposting',
        earNote: 'Phrases like "a second trap" help you outline a lecture cleanly in real time.',
      },
      {
        id: 'ai-cl-7',
        text: 'Re-reading highlighted textbook lines feels reassuring because the sentences look recognizable, yet recognition requires almost no active effort.',
        focusWords: ['reassuring', 'recognizable'],
        ipaFocus: 'Contrast "recognition" vs effort',
        earNote: 'Watch the weak "almost no" leading into stressed "active effort".',
      },
      {
        id: 'ai-cl-8',
        text: 'To build durable recall, close the page and write down everything you remember in your own phrasing before peeking at the notes.',
        focusWords: ['durable', 'peeking'],
        ipaFocus: 'Action cue "To build..."',
        earNote: 'Practical imperatives give concrete steps right after explaining the theory.',
      },
      {
        id: 'ai-cl-9',
        text: 'Another underused tool is interleaving: mixing slightly different problem styles within one study block instead of repeating twenty identical drills.',
        focusWords: ['interleaving', 'identical'],
        ipaFocus: 'Stress: in-ter-LEA-ving',
        earNote: 'Colon explanations in lectures immediately define unfamiliar vocabulary aloud.',
      },
      {
        id: 'ai-cl-10',
        text: 'Although mixing topics feels harder in the moment, it trains your brain to diagnose which rule actually fits an unseen exam prompt.',
        focusWords: ['diagnose', 'unseen'],
        ipaFocus: 'Voiced /ð/ in "although"',
        earNote: 'Notice the concession structure: "Although X feels harder, it trains Y".',
      },
      {
        id: 'ai-cl-11',
        text: 'Finally, never underestimate sleep. While you rest, neural networks replay fragile daytime traces and consolidate them into stable memory.',
        focusWords: ['underestimate', 'consolidate'],
        ipaFocus: 'Stress: con-SOL-i-date',
        earNote: 'Transition "Finally" signals the concluding principle of the talk.',
      },
      {
        id: 'ai-cl-12',
        text: 'In practical terms, try revisiting a fresh topic twenty-four hours later, then again after three days, and once more a week down the line.',
        focusWords: ['revisiting', 'topic'],
        ipaFocus: 'Sequence markers',
        earNote: 'Track the three review milestones: 24 hours, 3 days, and 1 week.',
      },
      {
        id: 'ai-cl-13',
        text: 'Empirical studies consistently confirm that this spaced schedule strengthens long-term retention substantially better than marathon cramming.',
        focusWords: ['empirical', 'retention', 'substantially'],
        ipaFocus: 'Stress: em-PIR-i-cal',
        earNote: 'Keep focus on "-tion" and "-ly" suffixes inside academic closing claims.',
      },
      {
        id: 'ai-cl-14',
        text: 'So tonight, swap one extra hour of passive highlighting for twenty quiet minutes of closed-book recall, and notice the difference next Friday.',
        focusWords: ['passive', 'highlighting'],
        ipaFocus: 'Closing call to action',
        earNote: 'Ending advice contrasts the old habit ("passive highlighting") with the better habit.',
      },
    ],
    comprehension: [
      {
        id: 'ai-cl-q1',
        prompt: 'Why is passive re-reading of highlighted pages considered a study trap?',
        options: [
          'It damages working memory permanently.',
          'Sentences feel familiar, yet simple recognition builds little active recall.',
          'Highlighters erase printed ink over time.',
          'It only works for science formulas.',
        ],
        correctIndex: 1,
        explanation: 'Re-reading feels reassuring because text looks recognizable, without exercising active retrieval.',
      },
      {
        id: 'ai-cl-q2',
        prompt: 'What does "interleaving" mean in the lecture?',
        options: [
          'Copying paragraphs between two notebooks',
          'Studying only one problem type twenty times in a row',
          'Mixing slightly different problem styles within one study block',
          'Skipping hard chapters completely',
        ],
        correctIndex: 2,
        explanation: 'Interleaving means mixing varied problem types so learners practise choosing the right rule.',
      },
      {
        id: 'ai-cl-q3',
        prompt: 'Which spaced review rhythm does the lecturer recommend?',
        options: [
          'Once a month right before finals',
          '24 hours later, 3 days later, and 1 week later',
          'Three times on the same afternoon',
          'Only after failing a mock test',
        ],
        correctIndex: 1,
        explanation: 'The lecturer recommends revisiting a topic at 24 hours, 3 days, and 1 week.',
      },
      {
        id: 'ai-cl-q4',
        prompt: 'What role does sleep play according to the talk?',
        options: [
          'It slows down recall the next morning.',
          'It replaces the need for diagrams.',
          'It replays fragile daytime traces and consolidates them into stable memory.',
          'It only helps musicians, not exam students.',
        ],
        correctIndex: 2,
        explanation: 'During sleep, neural networks consolidate daytime learning into stable long-term memory.',
      },
    ],
  },

  // Minimal Pairs & Connected Speech
  {
    id: 'mp-vowels',
    trackId: 'minimal-pairs',
    title: 'At the Ferry Terminal',
    level: 'Foundational',
    scenario: 'Harbour Boarding',
    audioUrl: '/audio/listening/mp-vowels.mp3',
    audioAccent: 'en-US',
    audioVoices: ['Sarah (US)'],
    audioLicense: 'Apache-2.0 (Kokoro-82M) · Original CLSL Script',
    voiceProfileId: 'au-story',
    source: 'clsl',
    authorLabel: 'CLSL',
    summary: 'Follow a traveller boarding a harbour ferry while listening closely for short vs long vowel contrasts across complete everyday lines.',
    durationLabel: '1 min 10 sec',
    keyPhrases: [
      { phrase: 'leave vs list', meaning: 'long /iː/ in "leave", short /ɪ/ in "list"' },
      { phrase: 'ship vs deep', meaning: 'short /ɪ/ in "ship", long /iː/ in "deep"' },
      { phrase: 'pool vs pull', meaning: 'long /uː/ in "pool", short /ʊ/ in "pull"' },
    ],
    sentences: [
      {
        id: 'mp-vw-1',
        text: 'Excuse me, please leave your heavy bag right beside that window seat while I check our morning boarding list.',
        focusWords: ['leave', 'seat', 'list'],
        ipaFocus: '/iː/ "leave, seat" vs /ɪ/ "list"',
        earNote: 'Vowel length changes meaning: compare long "seat" with short "sit".',
      },
      {
        id: 'mp-vw-2',
        text: 'If you prefer to sit near the rear exit instead, tell the clerk before the ticket gate closes at eight fifteen.',
        focusWords: ['sit', 'ticket'],
        ipaFocus: 'Short /ɪ/ in "sit, ticket"',
        earNote: 'Keep the vowel in "sit" crisp and relaxed rather than stretching it.',
      },
      {
        id: 'mp-vw-3',
        text: 'The bright green ship crosses deep harbour water for half an hour before reaching the quiet wooden slip.',
        focusWords: ['ship', 'deep', 'slip'],
        ipaFocus: '/ɪ/ "ship, slip" vs /iː/ "deep"',
        earNote: 'Short /ɪ/ drops rapidly, while long /iː/ holds bright and tense.',
      },
      {
        id: 'mp-vw-4',
        text: 'I packed a spare cotton hat, my folded paper map, and an extra jacket neatly inside the small lap bag.',
        focusWords: ['hat', 'map', 'lap'],
        ipaFocus: 'Open front /æ/',
        earNote: 'Open the jaw gently so "hat" stays distinct from "hut" and "cap" from "cup".',
      },
      {
        id: 'mp-vw-5',
        text: 'At the snack kiosk, a traveller dropped a shiny tin cup right next to a neat stack of travel caps.',
        focusWords: ['cup', 'caps'],
        ipaFocus: 'Central /ʌ/ vs front /æ/',
        earNote: 'Listen closely for the subtle vowel contrast between "cup" and "caps".',
      },
      {
        id: 'mp-vw-6',
        text: 'Wait until the full ferry schedule updates on the wall screen, because sudden gusty winds might pull some late trips.',
        focusWords: ['full', 'pull'],
        ipaFocus: 'Short relaxed /ʊ/',
        earNote: 'Notice the shorter vowel in "full" and "pull" compared with long "pool".',
      },
      {
        id: 'mp-vw-7',
        text: 'During calm weekends, passengers even stop by the coastal swimming pool right beside Pier Four before catching the boat.',
        focusWords: ['pool', 'coastal'],
        ipaFocus: 'Long tense /uː/ in "pool"',
        earNote: 'Round the lips slightly longer for "pool" so it never sounds like "pull".',
      },
      {
        id: 'mp-vw-8',
        text: 'Last trip my friend accidentally stepped into a wet patch near the slip, so today we are wearing sturdy walking shoes.',
        focusWords: ['stepped', 'shoes'],
        ipaFocus: 'Ending /t/ on "stepped"',
        earNote: 'Past "-ed" after /p/ sounds like a quick /t/ before "into".',
      },
      {
        id: 'mp-vw-9',
        text: 'Oh good, look at the board, boarding just started! Let us pick two sunny seats near the top rail before the crowd arrives.',
        focusWords: ['sunny', 'seats'],
        ipaFocus: 'Contrast /ʌ/ vs /iː/',
        earNote: 'Notice how cheerful pitch lift emphasizes "just started!".',
      },
      {
        id: 'mp-vw-10',
        text: 'Hand me your blue pass, keep an eye on the green slip sign, and enjoy the crisp sea breeze across the deck.',
        focusWords: ['pass', 'breeze'],
        ipaFocus: 'Long /iː/ in "breeze"',
        earNote: 'Anchor on final nouns: "blue pass", "slip sign", and "sea breeze".',
      },
    ],
    comprehension: [
      {
        id: 'mp-vw-q1',
        prompt: 'Where should the traveller place the heavy bag while checking the list?',
        options: [
          'Inside the ticket kiosk',
          'Beside the window seat',
          'Next to the swimming pool',
          'At the rear car park',
        ],
        correctIndex: 1,
        explanation: 'The clip begins by asking them to leave the heavy bag beside that window seat.',
      },
      {
        id: 'mp-vw-q2',
        prompt: 'What time does the ticket gate close?',
        options: [
          'Eight fifteen',
          'Eight fifty',
          'Nine sharp',
          'Seven thirty',
        ],
        correctIndex: 0,
        explanation: 'Passengers must tell the clerk before the ticket gate closes at eight fifteen.',
      },
      {
        id: 'mp-vw-q3',
        prompt: 'Why might some late ferry trips be cancelled?',
        options: [
          'A shortage of snacks',
          'Repairs on Pier Four',
          'Sudden gusty winds',
          'Too few passengers',
        ],
        correctIndex: 2,
        explanation: 'Sudden gusty winds might pull some late trips from the ferry schedule.',
      },
      {
        id: 'mp-vw-q4',
        prompt: 'Why are the speakers wearing sturdy walking shoes today?',
        options: [
          'They plan to hike ten kilometres.',
          'A friend slipped into a wet patch on the last trip.',
          'The top rail is made of slippery glass.',
          'Sandals are banned on the ferry.',
        ],
        correctIndex: 1,
        explanation: 'One friend previously stepped into a wet patch near the slip.',
      },
    ],
  },
  {
    id: 'mp-silent-homophones',
    trackId: 'minimal-pairs',
    title: 'School Parcel Delivery',
    level: 'Independent',
    scenario: 'Front Office Chat',
    audioUrl: '/audio/listening/mp-silent-homophones.mp3',
    audioAccent: 'en-GB',
    audioVoices: ['Isabella (UK)', 'George (UK)'],
    audioLicense: 'Apache-2.0 (Kokoro-82M) · Original CLSL Script',
    voiceProfileId: 'us-dual-alt',
    source: 'clsl',
    authorLabel: 'CLSL',
    summary: 'Two office colleagues sort out a morning delivery and welcome picnic while naturally using homophones and silent-letter words.',
    durationLabel: '1 min 34 sec',
    keyPhrases: [
      { phrase: 'their vs there', meaning: 'belonging to them vs in that location' },
      { phrase: 'principal vs principle', meaning: 'school head vs guiding rule' },
      { phrase: 'weather vs whether', meaning: 'rain or sun vs "if" introducing a choice' },
    ],
    sentences: [
      {
        id: 'mp-sh-1',
        speaker: 'Elena',
        text: 'Good morning! Their courier team left the new lab tools right over there beside the open side gate.',
        focusWords: ['their', 'there'],
        ipaFocus: 'Homophones: their / there',
        earNote: 'Both words sound identical (/ðeər/), so sentence grammar picks the spelling.',
      },
      {
        id: 'mp-sh-2',
        speaker: 'Rohan',
        text: 'Ah, I wondered what that loud knock was right after we wrapped the final fragile parcel inside bubble wrap.',
        focusWords: ['knock', 'wrapped'],
        ipaFocus: 'Silent "k" and "w"',
        earNote: 'Opening "k" in "knock" and "w" in "wrapped" stay completely silent.',
      },
      {
        id: 'mp-sh-3',
        speaker: 'Elena',
        text: 'I knew the delivery would arrive before our first hour ended, because I saw the van turning up Maple Street.',
        focusWords: ['knew', 'hour'],
        ipaFocus: 'Silent "k" and "h"',
        earNote: '"Knew" matches "new", and "hour" matches "our" in everyday pronunciation.',
      },
      {
        id: 'mp-sh-4',
        speaker: 'Rohan',
        text: 'Did the principal already approve the fair grading principle for this term before leaving for the board meeting?',
        focusWords: ['principal', 'principle'],
        ipaFocus: 'principal vs principle',
        earNote: '"Principal" names the school leader; "principle" names a guiding standard.',
      },
      {
        id: 'mp-sh-5',
        speaker: 'Elena',
        text: 'She signed the draft yesterday afternoon, though she is still double-checking one small piece of wording with the science department.',
        focusWords: ['draft', 'piece'],
        ipaFocus: 'Homophones: piece / peace',
        earNote: 'Context clearly signals "piece" (a part/section) rather than "peace".',
      },
      {
        id: 'mp-sh-6',
        speaker: 'Rohan',
        text: 'Fair enough. Oh, and have you seen the revised seating plan? I promised to write the guest list on the whiteboard right after tea.',
        focusWords: ['seen', 'write'],
        ipaFocus: 'Homophones: seen / scene',
        earNote: '"Write" and "right" also appear side-by-side here with identical /raɪt/ pronunciation.',
      },
      {
        id: 'mp-sh-7',
        speaker: 'Elena',
        text: 'It is sitting in the blue folder right under the desk lamp. I also left two spare markers inside the top drawer.',
        focusWords: ['folder', 'drawer'],
        ipaFocus: 'Linked "under the"',
        earNote: 'Watch weak prepositions gliding swiftly around key object nouns.',
      },
      {
        id: 'mp-sh-8',
        speaker: 'Rohan',
        text: 'Speaking of afternoon events, the sky looks pretty grey outside. Should we double-check the weather?',
        focusWords: ['grey', 'weather'],
        ipaFocus: 'Pronunciation "weather"',
        earNote: 'Notice "grey" (UK) and "gray" (US) are both standard spellings.',
      },
      {
        id: 'mp-sh-9',
        speaker: 'Elena',
        text: 'Yes, definitely. Given how cold the weather feels already, we need to decide whether to move the welcome picnic indoors to Hall C.',
        focusWords: ['weather', 'whether'],
        ipaFocus: 'weather vs whether',
        earNote: 'Most speakers pronounce both words identically; use clause meaning to distinguish them.',
      },
      {
        id: 'mp-sh-10',
        speaker: 'Rohan',
        text: 'Good call. Let me pull up the hourly radar forecast and confirm whether Hall C is actually unbooked after two o clock.',
        focusWords: ['forecast', 'unbooked'],
        ipaFocus: 'Compound stress: FORE-cast',
        earNote: 'Notice how natural fillers like "Good call." anchor conversational flow.',
      },
      {
        id: 'mp-sh-11',
        speaker: 'Elena',
        text: 'If rain holds off until evening, we can keep the chairs on the lawn, though honestly the indoor hall feels safer with microphones.',
        focusWords: ['honestly', 'microphones'],
        ipaFocus: 'Silent "h" in "honestly"',
        earNote: 'Just like "hour", the opening "h" in "honestly" is never pronounced.',
      },
      {
        id: 'mp-sh-12',
        speaker: 'Rohan',
        text: 'Agreed, peace of mind matters more than fighting wind gusts outside. Let us carry these boxes inside first and message everyone right away.',
        focusWords: ['peace', 'boxes'],
        ipaFocus: 'Idiom "peace of mind"',
        earNote: 'Compare "peace" here with "piece" heard earlier in Elena’s line.',
      },
    ],
    comprehension: [
      {
        id: 'mp-sh-q1',
        prompt: 'Where did the courier leave the new lab tools?',
        options: [
          'Inside the staff kitchen',
          'Beside the open side gate',
          'On the principal’s desk',
          'Inside Hall C',
        ],
        correctIndex: 1,
        explanation: 'Elena says the courier team left the lab tools beside the open side gate.',
      },
      {
        id: 'mp-sh-q2',
        prompt: 'Where did Elena place the revised seating plan?',
        options: [
          'Inside the parcel box',
          'In the blue folder under the desk lamp',
          'On top of the whiteboard',
          'In the science department hallway',
        ],
        correctIndex: 1,
        explanation: 'She tells Rohan it is inside the blue folder right under the desk lamp.',
      },
      {
        id: 'mp-sh-q3',
        prompt: 'What indoor backup room are they considering for the welcome picnic?',
        options: [
          'Room 104',
          'Hall C',
          'The ground floor cafe',
          'The science lab',
        ],
        correctIndex: 1,
        explanation: 'Elena suggests deciding whether to move the welcome picnic indoors to Hall C.',
      },
      {
        id: 'mp-sh-q4',
        prompt: 'Why does Elena think the indoor hall might be safer even if rain holds off?',
        options: [
          'There are no chairs on the lawn.',
          'It works better with microphones than fighting wind gusts.',
          'The courier van parked on the grass.',
          'The principal already locked the gate.',
        ],
        correctIndex: 1,
        explanation: 'She notes the indoor hall feels safer for microphones, and Rohan agrees it avoids wind gusts.',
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
