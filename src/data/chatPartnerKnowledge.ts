import type { ChatProficiencyLevel } from './chatPartnerScenarios';

export interface TrickyPronunciationEntry {
  word: string;
  syllables: string;
  cue: string;
  tip: string;
}

/**
 * Curated bank of genuinely tricky English words for pronunciation coaching
 * (silent letters, shifted stress, dropped syllables, common cluster slips).
 */
export const TRICKY_PRONUNCIATION_BANK: readonly TrickyPronunciationEntry[] = [
  { word: 'comfortable', syllables: 'com·fort·a·ble', cue: 'KUMF-tuh-buhl', tip: 'Say 3 beats and skip the middle "or".' },
  { word: 'pronunciation', syllables: 'pro·nun·ci·a·tion', cue: 'pruh-nun-see-AY-shun', tip: 'Say "nun", not "noun", in the second syllable.' },
  { word: 'entrepreneur', syllables: 'en·tre·pre·neur', cue: 'on-truh-pruh-NUR', tip: 'Stress the final syllable "nur".' },
  { word: 'vegetable', syllables: 'veg·e·ta·ble', cue: 'VEJ-tuh-buhl', tip: 'Keep it to 3 beats: "VEJ-tuh-buhl".' },
  { word: 'wednesday', syllables: 'wed·nes·day', cue: 'WENZ-day', tip: 'The first "d" is silent.' },
  { word: 'february', syllables: 'feb·ru·ar·y', cue: 'FEB-roo-er-ee', tip: 'Sound the first "r" lightly: "FEB-roo".' },
  { word: 'receipt', syllables: 're·ceipt', cue: 'ri-SEET', tip: 'The "p" is completely silent.' },
  { word: 'debt', syllables: 'debt', cue: 'DET', tip: 'The "b" is silent.' },
  { word: 'subtle', syllables: 'sub·tle', cue: 'SUT-uhl', tip: 'Do not pronounce the "b".' },
  { word: 'colleague', syllables: 'col·league', cue: 'KOL-eeg', tip: 'Stress the first syllable, end on a long "ee".' },
  { word: 'schedule', syllables: 'sched·ule', cue: 'SKED-yool / SHED-yool', tip: 'US uses "SK", UK uses "SH"; both are accepted.' },
  { word: 'environment', syllables: 'en·vi·ron·ment', cue: 'en-VY-ruhn-muhnt', tip: 'Keep the "n" before "m" light and clear.' },
  { word: 'opportunity', syllables: 'op·por·tu·ni·ty', cue: 'op-er-TOO-nuh-tee', tip: 'Stress lands on "TU".' },
  { word: 'negotiation', syllables: 'ne·go·ti·a·tion', cue: 'ni-go-shee-AY-shun', tip: 'The "ti" blends into "shee".' },
  { word: 'hierarchy', syllables: 'hi·er·ar·chy', cue: 'HY-uh-rar-kee', tip: 'End with a hard "k" sound ("kee").' },
  { word: 'definitely', syllables: 'def·i·nite·ly', cue: 'DEF-uh-nit-lee', tip: 'Short "i" in the third syllable, not "ate".' },
  { word: 'separate', syllables: 'sep·a·rate', cue: 'SEP-er-it / SEP-uh-rayt', tip: 'Use "-it" as an adjective and "-ayt" as a verb.' },
  { word: 'necessary', syllables: 'nec·es·sar·y', cue: 'NES-uh-ser-ee', tip: 'Stress the first syllable "NES".' },
  { word: 'specifically', syllables: 'spe·cif·i·cal·ly', cue: 'spuh-SIF-ik-lee', tip: 'Start cleanly with "spuh", not "pac".' },
  { word: 'perspective', syllables: 'per·spec·tive', cue: 'per-SPEK-tiv', tip: 'Stress lands on "SPEK".' },
  { word: 'prioritize', syllables: 'pri·or·i·tize', cue: 'pry-OR-ih-tyze', tip: 'Stress the second syllable "OR".' },
  { word: 'prioritise', syllables: 'pri·or·i·tise', cue: 'pry-OR-ih-tyze', tip: 'Stress the second syllable "OR".' },
  { word: 'responsibility', syllables: 're·spon·si·bil·i·ty', cue: 'ri-spon-suh-BIL-ih-tee', tip: 'Main stress falls on "BIL".' },
  { word: 'communication', syllables: 'com·mu·ni·ca·tion', cue: 'kuh-myoo-ni-KAY-shun', tip: 'Primary stress is on "KAY".' },
  { word: 'development', syllables: 'de·vel·op·ment', cue: 'di-VEL-uhp-muhnt', tip: 'Stress "VEL", soften "op" to "uhp".' },
  { word: 'technology', syllables: 'tech·nol·o·gy', cue: 'tek-NOL-uh-jee', tip: 'Say "tek" (hard k), stress "NOL".' },
  { word: 'conscience', syllables: 'con·science', cue: 'KON-shuhns', tip: 'Ends with "shuhns", not "science".' },
  { word: 'colonel', syllables: 'colo·nel', cue: 'KUR-nuhl', tip: 'Sounds exactly like "kernel".' },
  { word: 'queue', syllables: 'queue', cue: 'KYOO', tip: 'Pronounce only the letter "Q".' },
  { word: 'archive', syllables: 'ar·chive', cue: 'AR-kyve', tip: 'Hard "k" sound in the middle.' },
  { word: 'chaos', syllables: 'cha·os', cue: 'KAY-os', tip: 'Start with a hard "k" sound.' },
  { word: 'phenomenon', syllables: 'phe·nom·e·non', cue: 'fi-NOM-uh-non', tip: 'Main stress on "NOM".' },
  { word: 'determined', syllables: 'de·ter·mined', cue: 'di-TUR-mind', tip: 'Ends with a single "d", not "min-ed".' },
  { word: 'especially', syllables: 'es·pe·cial·ly', cue: 'i-SPESH-uh-lee', tip: 'Start with "es", not "ex".' },
  { word: 'government', syllables: 'gov·ern·ment', cue: 'GUV-ern-muhnt', tip: 'Lightly tap the "n" before "m".' },
  { word: 'library', syllables: 'li·brar·y', cue: 'LY-brer-ee', tip: 'Keep both "r" sounds lightly clear.' },
  { word: 'restaurant', syllables: 'res·tau·rant', cue: 'RES-tuh-ront', tip: 'Blend into 3 relaxed beats.' },
  { word: 'literature', syllables: 'lit·er·a·ture', cue: 'LIT-er-uh-cher', tip: 'Stress the first syllable "LIT".' },
  { word: 'architecture', syllables: 'ar·chi·tec·ture', cue: 'AR-ki-tek-cher', tip: 'Use a hard "k" for "chi".' },
  { word: 'guarantee', syllables: 'guar·an·tee', cue: 'gar-uhn-TEE', tip: 'Stress lands on the final "TEE".' },
  { word: 'independent', syllables: 'in·de·pen·dent', cue: 'in-di-PEN-duhnt', tip: 'Stress "PEN", soften the final "-dent".' },
  { word: 'confidence', syllables: 'con·fi·dence', cue: 'KON-fih-duhns', tip: 'Stress the first syllable "KON".' },
  { word: 'university', syllables: 'u·ni·ver·si·ty', cue: 'yoo-nuh-VUR-sih-tee', tip: 'Starts with a "y" sound ("yoo").' },
  { word: 'career', syllables: 'ca·reer', cue: 'kuh-REER', tip: 'Stress the second syllable "REER".' },
  { word: 'feedback', syllables: 'feed·back', cue: 'FEED-bak', tip: 'Stress the first word "FEED".' },
  { word: 'interview', syllables: 'in·ter·view', cue: 'IN-ter-vyoo', tip: 'Keep a crisp "v" sound on "view".' },
  { word: 'presentation', syllables: 'pres·en·ta·tion', cue: 'prez-uhn-TAY-shun', tip: 'Stress lands on "TAY".' },
  { word: 'resilience', syllables: 're·sil·ience', cue: 'ri-ZIL-yuhns', tip: 'Say a "z" sound in the middle.' },
  { word: 'empathy', syllables: 'em·pa·thy', cue: 'EM-puh-thee', tip: 'Soft tongue-between-teeth "th".' },
  { word: 'analysis', syllables: 'a·nal·y·sis', cue: 'uh-NAL-uh-sis', tip: 'Stress the second syllable "NAL".' },
  { word: 'evaluate', syllables: 'e·val·u·ate', cue: 'i-VAL-yoo-ayt', tip: 'Stress "VAL", glide cleanly into "yoo".' },
  { word: 'curriculum', syllables: 'cur·ric·u·lum', cue: 'kuh-RIK-yuh-luhm', tip: 'Stress "RIK" in the middle.' },
  { word: 'strategy', syllables: 'strat·e·gy', cue: 'STRAT-uh-jee', tip: 'Stress the first syllable "STRAT".' },
  { word: 'experience', syllables: 'ex·pe·ri·ence', cue: 'ik-SPEER-ee-uhns', tip: 'Stress "SPEER" cleanly.' },
  { word: 'consistency', syllables: 'con·sis·ten·cy', cue: 'kuhn-SIS-tuhn-see', tip: 'Stress "SIS" and keep the surrounding syllables light.' },
  { word: 'spontaneous', syllables: 'spon·ta·ne·ous', cue: 'spon-TAY-nee-uhs', tip: 'Main stress falls on "TAY".' },
  { word: 'itinerary', syllables: 'i·tin·er·ar·y', cue: 'eye-TIN-er-er-ee', tip: 'Stress "TIN" after a clear "eye".' },
  { word: 'luggage', syllables: 'lug·gage', cue: 'LUG-ij', tip: 'Short "-ij" ending, not "-age".' },
  { word: 'appointment', syllables: 'ap·point·ment', cue: 'uh-POINT-muhnt', tip: 'Stress "POINT" in the middle.' },
  { word: 'symptom', syllables: 'symp·tom', cue: 'SIMP-tuhm', tip: 'Keep the "p" brief before "t".' },
  { word: 'exhausted', syllables: 'ex·haust·ed', cue: 'ig-ZAW-stid', tip: 'The "h" is silent; use a "z" sound.' },
  { word: 'anxious', syllables: 'anx·ious', cue: 'ANGK-shuhs', tip: 'Ends with "shuhs", not "ous".' },
  { word: 'frustrated', syllables: 'frus·trat·ed', cue: 'FRUS-tray-tid', tip: 'Keep the first "r" right after "f".' },
  { word: 'procrastinate', syllables: 'pro·cras·ti·nate', cue: 'pro-KRAS-tih-nayt', tip: 'Stress "KRAS" firmly.' },
  { word: 'discipline', syllables: 'dis·ci·pline', cue: 'DIS-uh-plin', tip: 'Stress the first syllable "DIS".' },
  { word: 'favourite', syllables: 'fa·vour·ite', cue: 'FAY-vrit', tip: 'Natural speech blends it to 2-3 beats.' },
  { word: 'favorite', syllables: 'fa·vor·ite', cue: 'FAY-vrit', tip: 'Natural speech blends it to 2-3 beats.' },
  { word: 'documentary', syllables: 'doc·u·men·ta·ry', cue: 'dok-yoo-MEN-tuh-ree', tip: 'Main stress on "MEN".' },
  { word: 'tournament', syllables: 'tour·na·ment', cue: 'TUR-nuh-muhnt', tip: 'Stress the first syllable "TUR".' },
];

export const TRICKY_PRONUNCIATION_MAP = new Map<string, TrickyPronunciationEntry>(
  TRICKY_PRONUNCIATION_BANK.map((entry) => [entry.word, entry]),
);

export interface CollocationUpgradeRule {
  pattern: RegExp;
  basicLabel: string;
  stronger: string;
  reason: string;
  /** True when the phrase is a real spoken-English error rather than just a polish option. */
  isError?: boolean;
  /** Optional replacement builder for preserving tense or noun captures. */
  buildReplacement?: (match: RegExpExecArray) => string;
}

/**
 * Context-aware multi-word phrase and collocation coaching.
 * Deliberately avoids naive single-word swaps like "good -> effective" in "good morning"
 * and keeps UK/international phrasing fair.
 */
export const COLLOCATION_UPGRADES: readonly CollocationUpgradeRule[] = [
  { pattern: /\bvery\s+good\s+(?:idea|plan|work|result|point|answer|example)\b/i, basicLabel: 'very good', stronger: 'strong', reason: 'More specific than "very good" (or try "impressive" / "solid").' },
  { pattern: /\bvery\s+bad\s+(?:day|experience|result|problem|situation)\b/i, basicLabel: 'very bad', stronger: 'rough', reason: 'More natural and specific than "very bad" in conversation.' },
  { pattern: /\bvery\s+bad\s+(?:idea|habit|plan|choice)\b/i, basicLabel: 'very bad', stronger: 'poor', reason: '"Poor" or "unhelpful" fits ideas and habits more precisely than "very bad".' },
  { pattern: /\bvery\s+big\s+(?:problem|change|impact|difference|challenge|deal|mistake|step)\b/i, basicLabel: 'very big', stronger: 'major', reason: '"Major" sounds sharper than "very big" before abstract nouns.' },
  { pattern: /\bvery\s+tired\b/i, basicLabel: 'very tired', stronger: 'exhausted', reason: 'One natural word carries more feeling than "very tired".' },
  { pattern: /\bvery\s+happy\b/i, basicLabel: 'very happy', stronger: 'thrilled', reason: '"Thrilled" or "really glad" sounds warmer and more expressive.' },
  { pattern: /\bvery\s+angry\b/i, basicLabel: 'very angry', stronger: 'furious', reason: 'Use "furious" (or "frustrated" for work/study stress).' },
  { pattern: /\bvery\s+scared\b/i, basicLabel: 'very scared', stronger: 'terrified', reason: '"Terrified" (or "nervous" before an event) fits more precisely.' },
  { pattern: /\bvery\s+important\b/i, basicLabel: 'very important', stronger: 'essential', reason: '"Essential" or "key" makes your point land faster.' },
  { pattern: /\bvery\s+interesting\b/i, basicLabel: 'very interesting', stronger: 'fascinating', reason: 'Stronger, more engaging adjective for speaking.' },
  { pattern: /\bvery\s+busy\b/i, basicLabel: 'very busy', stronger: 'swamped', reason: 'In casual speech, "I am swamped" or "my schedule is packed" sounds natural.' },
  { pattern: /\bvery\s+hard\s+(?:task|exam|test|job|question|subject|topic|class|course)\b/i, basicLabel: 'very hard', stronger: 'demanding', reason: '"Demanding" or "tough" sounds more fluent before nouns.' },
  { pattern: /\bvery\s+easy\b/i, basicLabel: 'very easy', stronger: 'straightforward', reason: '"Straightforward" is crisp and professional.' },
  { pattern: /\bvery\s+hungry\b/i, basicLabel: 'very hungry', stronger: 'starving', reason: 'Everyday idiomatic phrasing.' },
  { pattern: /\bvery\s+small\s+(?:issue|mistake|change|detail|problem|gap)\b/i, basicLabel: 'very small', stronger: 'minor', reason: 'Use "minor" for issues or "tiny" for physical objects.' },
  { pattern: /\bvery\s+nice\s+(?:place|person|gesture|evening|idea|experience)\b/i, basicLabel: 'very nice', stronger: 'pleasant', reason: '"Pleasant", "thoughtful", or "welcoming" sounds sharper than "very nice".' },
  { pattern: /\bvery\s+cold\b/i, basicLabel: 'very cold', stronger: 'freezing', reason: 'One expressive word sounds more natural than "very cold".' },
  { pattern: /\bvery\s+hot\b(?!\s+(?:food|curry|sauce|pepper|dish|soup|spicy)\b)/i, basicLabel: 'very hot', stronger: 'boiling', reason: 'Use "boiling" for weather or drinks (use "fiery" for spicy food).' },
  { pattern: /\bvery\s+funny\b/i, basicLabel: 'very funny', stronger: 'hilarious', reason: 'Stronger, everyday spoken adjective.' },
  { pattern: /\bvery\s+loud\b/i, basicLabel: 'very loud', stronger: 'deafening', reason: 'More vivid than "very loud" when describing extreme noise.' },
  { pattern: /\bvery\s+clean\b/i, basicLabel: 'very clean', stronger: 'spotless', reason: 'Natural idiomatic alternative to "very clean".' },
  { pattern: /\bvery\s+sad\b(?!\s+(?:movie|film|story|song|ending|scene|news|book|day)\b)/i, basicLabel: 'very sad', stronger: 'disheartened', reason: 'Try "disheartened" or "upset" for feelings (use "moving" or "heartbreaking" for stories).' },
  { pattern: /\bkind\s+of\s+hard\b(?!\s+to\b)/i, basicLabel: 'kind of hard', stronger: 'fairly demanding', reason: 'More precise and confident than "kind of hard".' },
  { pattern: /\ba\s+lot\s+of\s+people\b/i, basicLabel: 'a lot of people', stronger: 'many people', reason: 'Tighter phrasing, especially in interviews and seminars.' },
  { pattern: /\bmore\s+better\b/i, basicLabel: 'more better', stronger: 'better', reason: '"Better" is already comparative, so drop "more".', isError: true },
  { pattern: /\bmost\s+easiest\b/i, basicLabel: 'most easiest', stronger: 'easiest', reason: '"Easiest" is already superlative, so drop "most".', isError: true },
  { pattern: /\bdo\s+a\s+mistake\b/i, basicLabel: 'do a mistake', stronger: 'make a mistake', reason: 'English pairs "make" with "mistake".', isError: true },
  { pattern: /\btake\s+a\s+decision\b/i, basicLabel: 'take a decision', stronger: 'make a decision', reason: '"Take a decision" is fine in UK English; "make a decision" is more common internationally.' },
  { pattern: /\bcope\s+up\s+with\b/i, basicLabel: 'cope up with', stronger: 'cope with', reason: 'Drop "up": the idiom is "cope with".', isError: true },
  { pattern: /\brevert\s+back(?=\s+(?:to\s+(?:me|you|us|him|her|them)|soon|later)\b|\s*[.!?,]|$)/i, basicLabel: 'revert back', stronger: 'reply', reason: 'In emails/calls, say "reply" or "get back to you" (keep "revert" only for software/versions).', isError: true },
  { pattern: /\breply\s+back\b/i, basicLabel: 'reply back', stronger: 'reply', reason: '"Reply" already means answering back.', isError: true },
  { pattern: /\brepeat\s+again\b/i, basicLabel: 'repeat again', stronger: 'repeat', reason: '"Repeat" already means doing it again.', isError: true },
  { pattern: /\byour\s+good\s+name\b/i, basicLabel: 'your good name', stronger: 'your name', reason: 'In international English, simply ask "What is your name?".', isError: true },
  { pattern: /\bcousin\s+(?:brother|sister)\b/i, basicLabel: 'cousin brother/sister', stronger: 'cousin', reason: 'Standard English uses just "cousin".', isError: true },
  {
    pattern: /\b(pass(?:ed)?)\s+out\s+from\s+(college|school|university)\b/i,
    basicLabel: 'passed out from college',
    stronger: 'graduated from college',
    reason: '"Pass out" means faint in international English; use "graduate from".',
    isError: true,
    buildReplacement: (m) => `${m[1].toLowerCase() === 'passed' ? 'graduated' : 'graduate'} from ${m[2]}`,
  },
  { pattern: /\byears\s+back\b/i, basicLabel: 'years back', stronger: 'years ago', reason: '"Years ago" is clearer and more standard than "years back".' },
  { pattern: /\bprepone\b/i, basicLabel: 'prepone', stronger: 'move earlier', reason: 'Optional international tip: "move earlier" or "bring forward" is understood everywhere.' },
  { pattern: /\bsame\s+to\s+same\b/i, basicLabel: 'same to same', stronger: 'the exact same', reason: 'More natural phrasing than "same to same".', isError: true },
];

export interface TopicDialoguePack {
  id: string;
  label: string;
  pattern: RegExp;
  replies: Record<ChatProficiencyLevel, readonly string[]>;
  simplerReplies: readonly string[];
  hints: Record<ChatProficiencyLevel, readonly string[]>;
  exampleReplies: Record<ChatProficiencyLevel, string>;
}

/**
 * 14 rich real-world conversation packs with depth 0 (open up), depth 1 (dig deeper),
 * and depth 2 (reflect / bridge). Every reply engages with the topic genuinely,
 * with zero robotic "Nice mention of X!" filler.
 */
export const SPOKEN_TOPIC_BANK: readonly TopicDialoguePack[] = [
  {
    id: 'sports',
    label: 'Sports & Fitness',
    pattern: /\b(cricket|football|soccer|basketball|tennis|badminton|gym|workout|running|run|jog|swim|swimming|match|tournament|team|player|coach|ipl|world cup|fitness|yoga|exercise|cycling)\b/i,
    replies: {
      Foundational: [
        'Oh nice, do you mostly play yourself or watch matches with friends?',
        'How often do you fit that in during a normal week?',
        'What is the best game or workout you remember from lately?',
      ],
      Independent: [
        'Are you more into playing competitively or just doing it to clear your head after a long day?',
        'What separates a really good player or teammate in that sport from someone who just relies on talent?',
        'Has following or playing it taught you anything useful about staying calm under pressure?',
      ],
      Proficient: [
        'What part of the strategy or discipline there keeps pulling you back more than just the scoreline?',
        'When momentum swings against a team mid-match, what actually helps them reset mentally?',
        'How do you balance pushing for measurable improvement with keeping it genuinely enjoyable?',
      ],
    },
    simplerReplies: [
      'Do you like playing it or watching it more?',
      'How many days a week do you do it?',
      'What makes it fun for you?',
    ],
    hints: {
      Foundational: ['I mostly play with...', 'I usually watch matches on...', 'I enjoy it because it keeps me...'],
      Independent: ['I play mostly to unwind, though...', 'What makes a great teammate is...', 'It taught me how to handle...'],
      Proficient: ['Beyond the result, what fascinates me is...', 'When momentum drops, teams need to...', 'I keep it sustainable by...'],
    },
    exampleReplies: {
      Foundational: 'I usually play with my friends on Sunday mornings. It helps me stay active and have fun.',
      Independent: 'Mostly I play to switch off from studying, though I still love a close finish where everyone has to stay sharp.',
      Proficient: 'For me it is the split-second decision-making under pressure. Staying composed when things go sideways carries straight into daily life.',
    },
  },
  {
    id: 'entertainment',
    label: 'Movies, Shows & Books',
    pattern: /\b(movie|movies|film|films|cinema|series|show|shows|netflix|anime|drama|thriller|comedy|book|books|novel|story|reading|read|author|character|ending|documentary|oscar|actor|director)\b/i,
    replies: {
      Foundational: [
        'What happens in it without giving away the ending?',
        'Did you watch or read it alone, or with someone else?',
        'Who was your favourite character and why?',
      ],
      Independent: [
        'What hooked you first: the pacing, the characters, or the way the story was told?',
        'Did the ending actually feel earned to you, or would you have changed part of it?',
        'What kind of mood do you have to be in before picking something like that?',
      ],
      Proficient: [
        'Was there a specific scene or conflict that lingered with you long after it finished?',
        'How well did it balance entertainment with having something real to say about people?',
        'If you recommended it to a sceptical friend, what single quality would you lead with?',
      ],
    },
    simplerReplies: [
      'What is it about in one or two lines?',
      'Did you like the ending?',
      'Who is the best character?',
    ],
    hints: {
      Foundational: ['It is about a person who...', 'My favourite part was when...', 'I liked the ending because...'],
      Independent: ['What pulled me in was...', 'Honestly, I would have changed...', 'I usually recommend it to people who enjoy...'],
      Proficient: ['The scene that stayed with me was...', 'What makes it stand out from similar stories is...', 'I would pitch it by highlighting...'],
    },
    exampleReplies: {
      Foundational: 'It is about a young teacher who helps a quiet student find confidence. My favourite part was the final speech.',
      Independent: 'The characters pulled me in first because even their mistakes felt believable, though I thought the ending moved a bit too fast.',
      Proficient: 'What lingered was how patiently it built tension without relying on cheap twists. Every choice had a clear emotional cost.',
    },
  },
  {
    id: 'music',
    label: 'Music & Arts',
    pattern: /\b(music|song|songs|singer|band|concert|guitar|piano|drums|playlist|lyrics|spotify|rap|pop|rock|classical|jazz|singing|draw|drawing|paint|painting|art|sketch|dance|dancing)\b/i,
    replies: {
      Foundational: [
        'When do you usually listen to it or practice: while studying, travelling, or relaxing?',
        'Do you have a favourite song or artist you keep coming back to?',
        'Have you ever seen it performed live, or would you like to?',
      ],
      Independent: [
        'Do you pay more attention to the lyrics or the overall sound and rhythm?',
        'Has your taste changed much compared to a couple of years ago?',
        'Does it help you focus when you work, or do you only put it on when unwinding?',
      ],
      Proficient: [
        'What gives an artist real staying power compared to tracks that go viral for a week and vanish?',
        'How does music or art shift your headspace faster than ordinary conversation can?',
        'Is there a creative skill you have been tempted to learn seriously, not just admire?',
      ],
    },
    simplerReplies: [
      'When do you usually listen to it?',
      'Who is your favourite artist?',
      'Does it help you relax?',
    ],
    hints: {
      Foundational: ['I usually listen when I...', 'My favourite artist is...', 'It puts me in a calm mood.'],
      Independent: ['I care more about the rhythm because...', 'Compared to before, I now prefer...', 'I only listen to instrumental music while...'],
      Proficient: ['Staying power comes down to...', 'It resets my focus whenever...', 'I would genuinely love to learn...'],
    },
    exampleReplies: {
      Foundational: 'I usually listen to calm songs while walking home in the evening. It helps me relax after class.',
      Independent: 'I notice lyrics first when I am relaxing, though if I am trying to study I switch strictly to instrumental tracks.',
      Proficient: 'What separates lasting music from short-lived trends is emotional honesty rather than chasing whatever sound happens to be popular.',
    },
  },
  {
    id: 'food',
    label: 'Food & Cooking',
    pattern: /\b(food|eat|eating|cook|cooking|recipe|breakfast|lunch|dinner|snack|coffee|tea|chai|restaurant|cafe|spicy|sweet|biryani|pasta|pizza|curry|noodles|rice|bread|dessert|meal|kitchen|hungry)\b/i,
    replies: {
      Foundational: [
        'That sounds tasty! Do you cook it yourself or order it from somewhere?',
        'Do you like spicy food or milder flavours?',
        'What is your go-to comfort meal after a long day?',
      ],
      Independent: [
        'What is one dish you actually feel confident making from scratch?',
        'Do you prefer trying unfamiliar spots around town or sticking to places you already trust?',
        'How much does who you eat with matter compared to the food itself?',
      ],
      Proficient: [
        'Why do certain meals stay tied to specific memories way more strongly than almost anything else?',
        'If you had to plan a relaxed dinner for four friends on a tight budget, what would you make?',
        'Has learning to cook even a few simple meals changed how you spend money or eat during busy weeks?',
      ],
    },
    simplerReplies: [
      'Do you make it at home or buy it?',
      'Do you prefer spicy or mild food?',
      'What is your favourite meal?',
    ],
    hints: {
      Foundational: ['I usually cook it at home...', 'I prefer mild food because...', 'My comfort meal is...'],
      Independent: ['One dish I make well is...', 'I like trying new places when...', 'Eating with friends makes it...'],
      Proficient: ['Food anchors memories because...', 'On a budget, I would cook...', 'Cooking regularly helped me...'],
    },
    exampleReplies: {
      Foundational: 'I usually make noodles at home on weekends. I like them a little spicy with vegetables.',
      Independent: 'I can cook a decent vegetable pasta from scratch, and I mostly like trying new cafes when I have free time with friends.',
      Proficient: 'Cooking simple meals forced me to plan ahead during busy weeks and cut down on mindless late-night takeaway.',
    },
  },
  {
    id: 'travel',
    label: 'Travel & Places',
    pattern: /\b(travel|trip|vacation|holiday|flight|flights|airport|train|trains|station|hotel|beach|beaches|mountain|mountains|hill|city|cities|country|abroad|passport|visa|backpack|explore|tour|london|paris|tokyo|japan|india|delhi|mumbai|bangalore|goa|europe|america|australia|road trip|luggage|bag|bags|suitcase|ticket|tickets|delay|delayed|gate|seat|auto|cab)\b/i,
    replies: {
      Foundational: [
        'Where would you go first if you had a free week right now?',
        'Do you prefer quiet beaches, mountains, or busy cities?',
        'What is one thing you always pack in your bag?',
      ],
      Independent: [
        'Do you like planning every stop in advance, or leaving room to wander around spontaneously?',
        'What has been the most memorable surprise from a trip you actually took?',
        'If a trip ran slightly off schedule, what bothers you more: lost time or extra cost?',
      ],
      Proficient: [
        'What is the biggest difference between visiting a place as a tourist and genuinely understanding how locals live?',
        'How do unexpected delays or travel hiccups reveal how well someone handles pressure?',
        'Is there a destination on your list that challenges your comfort zone rather than just relaxing you?',
      ],
    },
    simplerReplies: [
      'Do you like beaches, mountains, or cities?',
      'Who would you travel with?',
      'Would you plan every day or decide later?',
    ],
    hints: {
      Foundational: ['I would love to visit...', 'I prefer mountains because...', 'I always pack...'],
      Independent: ['I usually plan the basics, then...', 'The best surprise on a trip was...', 'Lost time bothers me more than...'],
      Proficient: ['The real difference is between...', 'Delays show whether you can...', 'A place outside my comfort zone would be...'],
    },
    exampleReplies: {
      Foundational: 'I prefer the mountains because the air feels cool and quiet. I would go there with my family.',
      Independent: 'I book flights and a place to stay ahead of time, then leave most afternoons open to explore cafes and neighbourhoods.',
      Proficient: 'When a schedule falls apart on the road, calm prioritization matters more than sticking rigidly to an itinerary.',
    },
  },
  {
    id: 'study',
    label: 'Study, Exams & College',
    pattern: /\b(exam|exams|test|tests|study|studying|college|university|universities|school|class|classes|lecture|lectures|professor|teacher|homework|assignment|assignments|degree|thesis|library|grade|grades|marks|score|fail|failed|pass|passed|semester|notes|revision|revise|viva|backlog|course|subject|math|maths|physics|chemistry|biology|history|economics|computer|campus|uni)\b/i,
    replies: {
      Foundational: [
        'Which subject is taking most of your time right now?',
        'Do you study better alone in silence or with a friend?',
        'What part of preparing for it feels the hardest?',
      ],
      Independent: [
        'What study method actually sticks for you, rather than just feeling busy like rereading notes?',
        'How do you keep your focus when a big deadline is still a week away and it is easy to put off?',
        'Did anything about the way you prepared last time surprise you once you saw the questions?',
      ],
      Proficient: [
        'Where do you draw the line between understanding an idea deeply and simply memorising enough to pass?',
        'If you redesigned one habit in your study week for higher output with less burnout, what would change?',
        'How do you decide which weak topic deserves urgent attention when time is tight?',
      ],
    },
    simplerReplies: [
      'Which subject are you studying most?',
      'Do you study better alone or with friends?',
      'What feels hardest about it?',
    ],
    hints: {
      Foundational: ['Right now I spend most time on...', 'I focus better when I study...', 'The hardest part for me is...'],
      Independent: ['What works best for me is...', 'When a deadline is far away, I...', 'Last time I realised I needed...'],
      Proficient: ['True understanding shows up when...', 'To avoid burnout while improving, I would...', 'When time is limited, I prioritise...'],
    },
    exampleReplies: {
      Foundational: 'Right now I am studying mostly for my maths test. I learn faster when I solve practice questions alone.',
      Independent: 'Testing myself from memory works much better than rereading notes, even though it feels harder at first.',
      Proficient: 'When deadlines stack up, I triage topics by exam weight and conceptual gap instead of blindly starting at chapter one.',
    },
  },
  {
    id: 'career',
    label: 'Career, Work & Projects',
    pattern: /\b(job|work|working|office|boss|manager|colleague|colleagues|career|internship|interview|resume|cv|salary|startup|business|company|project|projects|coding|software|developer|engineer|design|designer|client|meeting|deadline|deadlines|team|teamwork|leadership|promotion|role|position|fresher)\b/i,
    replies: {
      Foundational: [
        'What kind of work or project are you focused on at the moment?',
        'Do you enjoy working with a team or finishing tasks by yourself?',
        'What new skill do you want to learn next for your career?',
      ],
      Independent: [
        'What has been the trickiest part of that project so far, and how are you tackling it?',
        'When a teammate or manager disagrees with your approach, how do you usually handle the conversation?',
        'What kind of work environment actually brings out your best thinking?',
      ],
      Proficient: [
        'What trade-off have you had to weigh lately between moving quickly and building something durable?',
        'How do you judge whether feedback is worth acting on immediately versus pushing back thoughtfully?',
        'Looking a year ahead, what capability would meaningfully multiply your impact?',
      ],
    },
    simplerReplies: [
      'What project are you working on?',
      'Do you like working in a team?',
      'What skill do you want to build next?',
    ],
    hints: {
      Foundational: ['I am currently working on...', 'I prefer team work because...', 'Next I want to learn...'],
      Independent: ['The trickiest part so far has been...', 'When we disagree, I usually...', 'I do my best work when...'],
      Proficient: ['The core trade-off was between...', 'I weigh feedback based on...', 'Over the next year, I want to strengthen...'],
    },
    exampleReplies: {
      Foundational: 'I am working on a small group project for class. I like teams because we share ideas and finish faster.',
      Independent: 'The hardest part was keeping everyone aligned on deadlines, so we started doing quick five-minute check-ins.',
      Proficient: 'We traded a few extra features for a cleaner, more reliable release, which prevented last-minute firefighting.',
    },
  },
  {
    id: 'technology',
    label: 'Technology & AI',
    pattern: /\b(ai|artificial intelligence|chatgpt|gemini|llm|robot|robots|automation|phone|phones|smartphone|app|apps|laptop|laptops|computer|internet|wifi|social media|instagram|insta|whatsapp|youtube|tiktok|reel|reels|notification|notifications|scroll|scrolling|coding|game|games|gaming|video game|screen|tech|technology|digital)\b/i,
    replies: {
      Foundational: [
        'Which app or tool do you use the most every single day?',
        'Do you think your phone helps you more, or distracts you more?',
        'What is one rule you try to follow with screen time?',
      ],
      Independent: [
        'Where does that tool genuinely save you time, and where does it quietly eat into your focus?',
        'If you checked your phone half as often for a week, what do you think would change first?',
        'Which human skill becomes even more valuable as automated tools get faster?',
      ],
      Proficient: [
        'Where should we draw the boundary between helpful augmentation and outsourcing our own thinking?',
        'What unintended habit do modern notification feeds create that users rarely notice at first?',
        'If you were advising a younger student on using AI responsibly, what single guardrail would you set?',
      ],
    },
    simplerReplies: [
      'Which app do you use the most?',
      'Does your phone distract you when studying?',
      'How do you cut down screen time?',
    ],
    hints: {
      Foundational: ['I use... the most because...', 'My phone distracts me when...', 'One rule I follow is...'],
      Independent: ['It saves time for..., yet it hurts...', 'Without constant checking, I would...', 'Humans still matter most for...'],
      Proficient: ['The line between aid and dependency is...', 'Constant feeds subtly train us to...', 'My core guardrail would be...'],
    },
    exampleReplies: {
      Foundational: 'I use YouTube to learn new things, but sometimes I watch shorts for too long before sleeping.',
      Independent: 'It saves time when I need a quick summary, though leaving notifications on breaks my focus every few minutes.',
      Proficient: 'Using automation to draft or organise is smart, provided you never outsource judgment or independent verification.',
    },
  },
  {
    id: 'relationships',
    label: 'Friends, Family & People',
    pattern: /\b(friend|friends|family|mom|mother|dad|father|parents|brother|sister|cousin|roommate|partner|girlfriend|boyfriend|wedding|birthday|party|argument|fight|trust|advice|support|loneliness|lonely|miss|missing)\b/i,
    replies: {
      Foundational: [
        'Who do you usually talk to first when you want to share good news?',
        'What do you like doing together when you catch up?',
        'How long have you known them?',
      ],
      Independent: [
        'What do you value most in someone you really trust: honesty, patience, or just showing up?',
        'How do you handle small misunderstandings before they turn into bigger arguments?',
        'What is one thing they do that always makes a tough week feel lighter?',
      ],
      Proficient: [
        'How do you stay honest in a close relationship when the kind truth might sting briefly?',
        'What keeps a friendship steady even after people move into very different routines?',
        'When someone comes to you stressed, do you tend to listen first or jump straight into fixing it?',
      ],
    },
    simplerReplies: [
      'Who do you talk to when you need help?',
      'What do you enjoy doing together?',
      'What makes them a good friend?',
    ],
    hints: {
      Foundational: ['I usually talk to...', 'When we meet, we like to...', 'They are a good friend because...'],
      Independent: ['I value honesty most because...', 'When a misunderstanding happens, I...', 'They always cheer me up by...'],
      Proficient: ['Kind honesty works best when...', 'Friendships survive distance if...', 'I am learning to listen before...'],
    },
    exampleReplies: {
      Foundational: 'I talk to my older sister first. She always listens calmly and gives simple advice.',
      Independent: 'When there is a misunderstanding, talking directly the next day beats letting it sit silently for a week.',
      Proficient: 'I used to jump straight into solving problems, yet I realised most people just want to feel heard first.',
    },
  },
  {
    id: 'wellbeing',
    label: 'Stress & Wellbeing',
    pattern: /\b(stress|stressed|stressful|tired|exhausted|burnout|burned out|burnt out|overwhelmed|anxious|anxiety|worried|worry|nervous|scared|afraid|sad|upset|lonely|depressed|hopeless|tensed|tension|bored|frustrated|angry|annoyed|stuck|pressure|sleepy|sick|unwell|broke up|passed away)\b/i,
    replies: {
      Foundational: [
        'That sounds like a lot to carry right now. What usually helps you feel a little calmer?',
        'Have you been able to get enough rest lately?',
        'What is one small thing you can take off your plate today?',
      ],
      Independent: [
        'What seems to be draining your energy the most at the moment: workload, uncertainty, or not enough downtime?',
        'When you feel that way, what is one simple reset that actually works instead of just scrolling?',
        'If a close friend were in your exact spot right now, what would you tell them to do first?',
      ],
      Proficient: [
        'Is that pressure coming mostly from external expectations or from the standard you set for yourself?',
        'When you hit a wall like that, does stepping back briefly clear your head better than pushing straight through?',
        'What small boundary could protect your energy over the next few days?',
      ],
    },
    simplerReplies: [
      'What helps you feel better when you feel this way?',
      'Are you getting enough sleep?',
      'What is one easy thing you can do today to rest?',
    ],
    hints: {
      Foundational: ['When I feel tired, I usually...', 'I slept for about... hours.', 'Taking a short walk helps me...'],
      Independent: ['What drains me most right now is...', 'Instead of scrolling, stepping outside helps...', 'I would tell a friend to...'],
      Proficient: ['Most of the pressure comes from...', 'A brief pause actually helps me...', 'One boundary I can set this week is...'],
    },
    exampleReplies: {
      Foundational: 'When I feel stressed, taking a short walk outside without my phone helps me calm down.',
      Independent: 'Uncertainty drains me more than hard work itself. Writing down the next two small steps usually helps me breathe easier.',
      Proficient: 'A lot of the pressure is self-imposed. Stepping away for an hour restores clearer judgment than grinding tired.',
    },
  },
  {
    id: 'mood-positive',
    label: 'Energy & Wins',
    pattern: /\b(happy|excited|proud|motivated|calm|relaxed|thrilled|delighted|confident|energized|grateful|cheerful)\b/i,
    replies: {
      Foundational: [
        'Glad to hear that! What happened that put you in such a good mood?',
        'That is awesome. Who did you share the good news with?',
        'How are you planning to keep that energy going today?',
      ],
      Independent: [
        'Love hearing that. What clicked recently to make things feel lighter?',
        'Sounds like a genuine win. What effort behind the scenes made it happen?',
        'How do you want to ride that momentum into the rest of your week?',
      ],
      Proficient: [
        'That is great momentum. What specific habit or decision contributed most to that shift?',
        'How do you protect that kind of clarity when busier weeks inevitably return?',
        'Looking closely at what went right, what would you deliberately repeat next time?',
      ],
    },
    simplerReplies: [
      'Nice! What made you feel happy today?',
      'Who did you tell about it?',
      'What is next for you this week?',
    ],
    hints: {
      Foundational: ['I feel happy today because...', 'I told my friend/family about it.', 'Next I want to...'],
      Independent: ['What clicked for me was...', 'The biggest reason it worked was...', 'I plan to keep momentum by...'],
      Proficient: ['The habit behind this shift was...', 'I protect that focus by...', 'One thing I would repeat is...'],
    },
    exampleReplies: {
      Foundational: 'I feel happy because I finished my assignment early and got time to relax with friends.',
      Independent: 'Starting small each morning paid off. Finishing the hardest task first made the whole day feel lighter.',
      Proficient: 'Eliminating distractions during my first two hours created more calm progress than any late-night sprint.',
    },
  },
  {
    id: 'routine',
    label: 'Daily Routine & Habits',
    pattern: /\b(routine|habit|habits|morning|night|evening|sleep|wake|waking|weekend|weekdays|schedule|timetable|procrastinate|procrastinating|lazy|focus|focused|discipline|productive|productivity|time management|bored|free time)\b/i,
    replies: {
      Foundational: [
        'What does a normal morning look like for you?',
        'Are you more awake in the morning or late at night?',
        'What is one small habit you want to build this month?',
      ],
      Independent: [
        'Which single habit gives you the biggest lift when you manage to keep it?',
        'What usually throws your schedule off track during a busy week?',
        'When you procrastinate on something, what makes starting feel hard: the size of the task or just low energy?',
      ],
      Proficient: [
        'How do you rebuild momentum after missing a habit for two or three days without writing off the whole week?',
        'What matters more in your routine right now: stricter structure or built-in recovery time?',
        'If you tested a five-minute starter rule on your toughest task tomorrow, how would you set it up?',
      ],
    },
    simplerReplies: [
      'Are you a morning person or a night person?',
      'What do you do first after waking up?',
      'What habit do you want to start?',
    ],
    hints: {
      Foundational: ['In the morning I usually...', 'I work better at night because...', 'I want to start sleeping earlier.'],
      Independent: ['The habit that helps most is...', 'My schedule breaks when...', 'Starting feels hard because...'],
      Proficient: ['After a missed day, I reset by...', 'Right now I need more... than...', 'A five-minute rule would look like...'],
    },
    exampleReplies: {
      Foundational: 'I am more awake in the morning, so I finish my hardest homework before breakfast.',
      Independent: 'Leaving my phone in another room for the first hour of studying makes the biggest difference to my focus.',
      Proficient: 'Consistency beats intensity. My rule is never to miss twice, even if the recovery session is only ten minutes.',
    },
  },
  {
    id: 'money',
    label: 'Money & Everyday Decisions',
    pattern: /\b(money|budget|save|saving|savings|spend|spending|expensive|cheap|price|cost|rent|shopping|buy|bought|afford|scholarship|fee|fees|bank|invest|investment)\b/i,
    replies: {
      Foundational: [
        'Are you saving up for anything special right now?',
        'Do you prefer saving money or spending it on experiences like trips?',
        'What was the last thing you bought that felt totally worth it?',
      ],
      Independent: [
        'What makes a purchase feel genuinely worth the price versus something you regret a week later?',
        'How do you avoid impulse spending when online sales make everything look urgent?',
        'What is the best practical money habit someone can build while still a student?',
      ],
      Proficient: [
        'Where do you draw the line between being careful with money and spending intentionally on things that actually save time or add joy?',
        'How much does habit shape spending compared to actual income level?',
        'What rule of thumb helps you evaluate a big financial choice without overthinking it?',
      ],
    },
    simplerReplies: [
      'Are you saving for anything?',
      'Do you spend more on food or clothes?',
      'What was your best purchase recently?',
    ],
    hints: {
      Foundational: ['I am trying to save for...', 'I prefer spending on experiences...', 'My best purchase was...'],
      Independent: ['A purchase feels worth it if...', 'Before buying online, I wait...', 'Students benefit most from...'],
      Proficient: ['Smart spending means...', 'Habit shapes finances because...', 'Before a big decision, I check...'],
    },
    exampleReplies: {
      Foundational: 'I am saving for a better pair of headphones because I listen to lectures every day.',
      Independent: 'Waiting forty-eight hours before buying anything online stops almost all of my impulse spending.',
      Proficient: 'I happily spend on tools that save time daily, while cutting back on convenience purchases that fade in a week.',
    },
  },
  {
    id: 'society',
    label: 'Environment, City & News',
    pattern: /\b(climate|pollution|plastic|recycle|recycling|environment|weather|rain|heat|summer|winter|traffic|bus|metro|transport|city|village|news|politics|economy|community|volunteer|public)\b/i,
    replies: {
      Foundational: [
        'How is the weather or traffic around you this week?',
        'Do you take public transport, walk, or drive most days?',
        'What is one small change that would make your neighbourhood nicer?',
      ],
      Independent: [
        'Do you think individual habits make a real difference on big issues like pollution, or does policy have to lead?',
        'What do you wish your city fixed first: traffic, green space, or cleaner streets?',
        'How do you keep up with news without feeling overwhelmed by it?',
      ],
      Proficient: [
        'Why do practical environmental changes often stall even when most people agree with the goal?',
        'What realistic incentive works better than telling people they should simply care more?',
        'Where do you see the biggest gap between headlines and what actually happens in daily life?',
      ],
    },
    simplerReplies: [
      'What is the weather like today?',
      'How do you travel around the city?',
      'What would you improve in your area?',
    ],
    hints: {
      Foundational: ['The weather today is...', 'I usually take the bus/metro...', 'I would add more trees and parks.'],
      Independent: ['Both matter, though policy leads because...', 'If I could fix one thing, it would be...', 'I check the news once a day so...'],
      Proficient: ['Change stalls largely because...', 'Better incentives look like...', 'The gap between headlines and reality is...'],
    },
    exampleReplies: {
      Foundational: 'Traffic is heavy near my college, so taking the metro saves me a lot of time.',
      Independent: 'Individual choices build good culture, yet reliable public transport and clear rules move the needle much faster.',
      Proficient: 'People adopt greener habits quickly when the cleaner option is also cheaper and more convenient, not merely morally urged.',
    },
  },
  {
    id: 'english',
    label: 'Speaking & Confidence',
    pattern: /\b(english|accent|pronunciation|grammar|vocabulary|fluency|fluent|speak|speaking|confidence|confident|hesitate|hesitation|mistake|mistakes|practice|practicing|stutter|shy|interview prep|ielts|toefl)\b/i,
    replies: {
      Foundational: [
        'What feels harder right now: finding the right words quickly, or pronouncing them clearly?',
        'Do you feel shy speaking English with strangers, or only in class?',
        'That is completely normal when learning. Tell me one situation where you want to feel more comfortable speaking.',
      ],
      Independent: [
        'Most learners know far more English than they actually use aloud. What usually slows you down in real time: worrying about grammar or searching for words?',
        'Have you tried speaking for sixty seconds a day about something simple without stopping to edit yourself?',
        'In which setting does speaking matter most to you right now: interviews, presentations, or casual chat?',
      ],
      Proficient: [
        'At higher levels, fluency comes less from rare words and more from clean structure and calm pacing. Where do you notice your clarity slipping under pressure?',
        'How do you handle the pause when you forget an exact word mid-sentence without losing momentum?',
        'Which spoken habit would lift your credibility fastest: cutting fillers, varying intonation, or tighter openings?',
      ],
    },
    simplerReplies: [
      'Is grammar or speaking fast harder for you?',
      'Where do you want to speak better English?',
      'Don\'t worry about small mistakes. Keep going!',
    ],
    hints: {
      Foundational: ['Finding words quickly is harder...', 'I want to speak better during...', 'I get nervous when people watch me.'],
      Independent: ['Worrying about mistakes slows me down...', 'I need speaking most for...', 'When I pause, I lose my train of thought.'],
      Proficient: ['Under pressure, my pacing speeds up...', 'When I blank on a word, I paraphrase...', 'Tightening my opening line would help most.'],
    },
    exampleReplies: {
      Foundational: 'Finding the right word quickly is harder for me. I want to feel more confident in class discussions.',
      Independent: 'Worrying too much about grammar slows me down. When I focus on the message first, my sentences flow much better.',
      Proficient: 'Paraphrasing calmly instead of freezing when a word escapes me makes the biggest difference in executive conversations.',
    },
  },
];
