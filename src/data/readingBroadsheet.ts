export type BroadsheetColumn = 'articles' | 'essays' | 'cases';

export type ReadingSectionName =
  | 'Case Study'
  | 'News-Based Paragraphs'
  | 'General Paragraphs'
  | 'Essay';

export interface BroadsheetVocab {
  term: string;
  meaning: string;
}

export interface BroadsheetDispatch {
  id: string;
  column: BroadsheetColumn;
  linkedSection: ReadingSectionName;
  sourceDesk: string;
  headline: string;
  teaser: string;
  readTime: string;
  level: 'B1-B2' | 'C1-C2';
  thesis: string;
  tone: string;
  paragraphs: string[];
  keyVocab: BroadsheetVocab[];
  criticalQuestion: string;
}

export interface NotaBeneItem {
  id: string;
  label: string;
  note: string;
  linkedSection: ReadingSectionName;
}

export const BROADSHEET_COLUMNS: readonly {
  id: BroadsheetColumn;
  title: string;
  subtitle: string;
}[] = [
  {
    id: 'articles',
    title: 'Articles of Note',
    subtitle: 'Reported dispatches & general features',
  },
  {
    id: 'essays',
    title: 'Essays & Opinions',
    subtitle: 'Arguments on culture, thought & language',
  },
  {
    id: 'cases',
    title: 'Case Studies & Reviews',
    subtitle: 'Applied investigations & field analyses',
  },
];

export const NOTA_BENE_ITEMS: readonly NotaBeneItem[] = [
  {
    id: 'nb-1',
    label: 'Mark Well: Topic Shifts',
    note: 'Words such as "yet," "nonetheless," and "conversely" almost always signal where an author turns from background facts to the real argument.',
    linkedSection: 'Essay',
  },
  {
    id: 'nb-2',
    label: 'Mark Well: Register Clues',
    note: 'Pair everyday Anglo-Saxon verbs ("ask") with Latinate equivalents ("inquire," "interrogate") to read social distance accurately.',
    linkedSection: 'General Paragraphs',
  },
  {
    id: 'nb-3',
    label: 'Mark Well: Numbers in News',
    note: 'When a news paragraph cites a percentage, check immediately whether it compares absolute totals or rate of change.',
    linkedSection: 'News-Based Paragraphs',
  },
  {
    id: 'nb-4',
    label: 'Mark Well: Case Evidence',
    note: 'Distinguish correlation from proof: a strong case study notes both what changed and which competing explanations were ruled out.',
    linkedSection: 'Case Study',
  },
];

export const BROADSHEET_DISPATCHES: readonly BroadsheetDispatch[] = [
  // Articles of Note (4)
  {
    id: 'art-night-sky',
    column: 'articles',
    linkedSection: 'News-Based Paragraphs',
    sourceDesk: 'Science Dispatch',
    headline: 'Why Towns Are Rediscovering the Value of Darker Streets',
    teaser:
      'Shielded LED fixtures trim energy bills while restoring migration cues for nocturnal wildlife and clearer views overhead.',
    readTime: '3 min',
    level: 'B1-B2',
    thesis: 'Smarter lighting improves safety and lowers municipal cost without flooding the night sky with glare.',
    tone: 'Measured, informative journalism',
    paragraphs: [
      'Across dozens of mid-sized towns, public works teams have begun replacing globe-shaped streetlights with downward-facing fixtures. Early residents feared dimmer avenues, yet visibility studies show that glare-free illumination actually sharpens contrast along crosswalks and curbs.',
      'Beyond urban safety, the savings appear quickly on utility ledgers. Directing light only toward sidewalks cuts wasted wattage by roughly thirty percent, allowing councils to reinvest funds into pedestrian crossings and park maintenance.',
      'Biologists welcome the shift for another reason: unshielded night glow disrupts songbird navigation and suppresses insect activity near rivers. Turning down unnecessary upward spill turns out to be one of the fastest environmental repairs a town can complete.',
    ],
    keyVocab: [
      { term: 'glare', meaning: 'Harsh, dazzling brightness that reduces clear vision.' },
      { term: 'ledger', meaning: 'A formal record of financial accounts and spending.' },
      { term: 'nocturnal', meaning: 'Active primarily during the night.' },
    ],
    criticalQuestion: 'Why might residents initially resist a lighting change that objective visibility tests later endorse?',
  },
  {
    id: 'art-maps-memory',
    column: 'articles',
    linkedSection: 'General Paragraphs',
    sourceDesk: 'Design & Culture',
    headline: 'What Turn-by-Turn Screens Cost Our Sense of Direction',
    teaser:
      'Following a glowing arrow gets commuters to the door on time, yet it quietly weakens mental map-building across unfamiliar cities.',
    readTime: '3 min',
    level: 'B1-B2',
    thesis: 'Relying solely on automated prompts trades spatial curiosity and memory for frictionless speed.',
    tone: 'Observational, reflective reporting',
    paragraphs: [
      'Before pocket navigation apps became universal, reaching a new neighborhood meant glancing at street grids, noticing river bends, and linking turns to visible landmarks. Even a brief wrong turn forced travelers to construct an internal sketch of how avenues connected.',
      'Cognitive researchers now find that step-by-step prompts offload that effort completely. Commuters arrive reliably, yet many struggle minutes later to point back toward the station or recall which square they crossed along the route.',
      'Urban educators do not propose abandoning digital maps altogether. Instead, they suggest previewing the entire journey for thirty seconds before walking, giving the brain a skeleton map on which real buildings can settle.',
    ],
    keyVocab: [
      { term: 'offload', meaning: 'Transfer a mental or physical burden to an external tool.' },
      { term: 'frictionless', meaning: 'Occurring smoothly with little resistance or conscious effort.' },
      { term: 'spatial', meaning: 'Relating to position, distance, and layout in space.' },
    ],
    criticalQuestion: 'When is efficiency worth offloading memory, and when should learners keep a small degree of effort?',
  },
  {
    id: 'art-repair-cafes',
    column: 'articles',
    linkedSection: 'News-Based Paragraphs',
    sourceDesk: 'Civic Beat',
    headline: 'Inside the Volunteer Workshops Turning Broken Toasters Into Lessons',
    teaser:
      'Weekend repair cafes pair retired technicians with curious students to extend appliance lifespans and rebuild practical confidence.',
    readTime: '2 min',
    level: 'B1-B2',
    thesis: 'Community repair spaces reduce waste while restoring hands-on literacy that sealed gadgets discourage.',
    tone: 'Warm, grounded feature writing',
    paragraphs: [
      'On Saturday mornings inside a neighborhood hall, folding tables fill with chipped lamps, stalled blenders, and fraying backpacks. Volunteer electricians and tailors do not simply take items behind a curtain; they invite owners to sit down, hold the multimeter, and learn what failed.',
      'Often the culprit turns out to be a loose fuse or a worn gear that costs less than a bus ticket. Fixing it saves usable metal and plastic from landfills while teaching visitors that everyday objects are understandable rather than mysterious sealed boxes.',
    ],
    keyVocab: [
      { term: 'culprit', meaning: 'The underlying cause responsible for a problem or fault.' },
      { term: 'lifespan', meaning: 'The period during which a device remains functional.' },
    ],
    criticalQuestion: 'How does sitting beside an expert while repairing an object differ from paying a courier to replace it?',
  },
  {
    id: 'art-reading-aloud',
    column: 'articles',
    linkedSection: 'General Paragraphs',
    sourceDesk: 'Language Desk',
    headline: 'Why Adults Still Gain From Reading Difficult Prose Aloud',
    teaser:
      'Hearing clause rhythm turns tangled sentences into memorable patterns and quickly exposes weak transitions in one’s own drafts.',
    readTime: '3 min',
    level: 'C1-C2',
    thesis: 'Oral reading reconnects visual comprehension with cadence, stress, and syntactic boundaries.',
    tone: 'Crisp, analytical feature',
    paragraphs: [
      'Silent reading dominates university life, prized for speed and library decorum. Yet literary editors and speech coaches routinely advise returning to an older habit whenever prose feels dense: read two paragraphs aloud at a steady, deliberate pace.',
      'The ear catches signals the eye skims past. Run-on clauses reveal themselves the instant breath runs out, misplaced modifiers sound clumsy, and well-placed contrasts snap into focus because intonation naturally rises on pivotal words.',
      'For multilingual learners, the benefit compounds twice over. Speaking authentic sentence structures builds rhythmic familiarity while reinforcing spelling-to-sound patterns that silent skimming never tests.',
    ],
    keyVocab: [
      { term: 'decorum', meaning: 'Polite, restrained behavior appropriate to a formal setting.' },
      { term: 'cadence', meaning: 'The rhythmic rise, fall, and phrasing of spoken language.' },
      { term: 'pivotal', meaning: 'Central or decisive to the meaning of an argument.' },
    ],
    criticalQuestion: 'What kinds of writing errors survive silent proofreading yet fail instantly when spoken aloud?',
  },

  // Essays & Opinions (4)
  {
    id: 'ess-slow-questions',
    column: 'essays',
    linkedSection: 'Essay',
    sourceDesk: 'Essays & Opinion',
    headline: 'In Defense of Answering Slightly Later',
    teaser:
      'Modern meetings reward the fastest voice in the room, yet instant verdicts often hide thin premises and crowd out quieter insights.',
    readTime: '4 min',
    level: 'C1-C2',
    thesis: 'Deliberate pauses elevate the quality of public argument far more than rapid-fire certainty.',
    tone: 'Persuasive, calm polemic',
    paragraphs: [
      'We live inside an architecture engineered for immediacy. Chat threads display typing indicators, classrooms equate quick hands with sharp minds, and online commentators deliver sweeping judgments within minutes of a breaking headline.',
      'Yet speed rarely selects for accuracy. The first answer that leaps to mind is usually the most familiar frame rather than the most faithful one. Pausing for ten seconds in conversation, or sleeping on a contentious memo, gives skeptical scrutiny room to intervene.',
      'Calling hesitation "indecision" confuses two very different states. Real clarity is seldom loud or breathless; it arrives after testing an objection, naming an uncertainty honestly, and choosing words sturdy enough to stand tomorrow.',
    ],
    keyVocab: [
      { term: 'premises', meaning: 'Foundational assumptions upon which an argument rests.' },
      { term: 'contentious', meaning: 'Likely to provoke serious disagreement or debate.' },
      { term: 'scrutiny', meaning: 'Close, critical examination for flaws or evidence.' },
    ],
    criticalQuestion: 'Where in academic or team life does fast response genuinely help, and where does it erode judgment?',
  },
  {
    id: 'ess-boredom-focus',
    column: 'essays',
    linkedSection: 'Essay',
    sourceDesk: 'Essays & Opinion',
    headline: 'The Lost Craft of Waiting Without a Screen',
    teaser:
      'Filling every spare minute at a bus stop removes irritation, but it may also erase the quiet corridor where original thoughts surface.',
    readTime: '3 min',
    level: 'B1-B2',
    thesis: 'Unscheduled mental quiet serves as creative fuel rather than wasted time.',
    tone: 'Reflective, conversational essay',
    paragraphs: [
      'Watch any platform before a train arrives and you will notice an almost uniform reflex: the moment stillness settles in, hands reach into pockets for glass rectangles. Five idle minutes now feel strangely uncomfortable.',
      'Still, ideas do not emerge exclusively under fluorescent lamps while staring at task lists. Many writers and engineers trace breakthroughs to aimless walks, dishwashing, or train windows, moments when the mind links distant memories without deliberate steering.',
      'Protecting even one screen-free transit stretch each day does not demand heroic discipline. It merely returns a brief margin of quiet to a schedule otherwise packed edge to edge.',
    ],
    keyVocab: [
      { term: 'reflex', meaning: 'An automatic response performed without conscious planning.' },
      { term: 'aimless', meaning: 'Without a fixed destination or rigid plan.' },
      { term: 'margin', meaning: 'Spare space or buffer surrounding core commitments.' },
    ],
    criticalQuestion: 'Does the author argue against technology itself, or against eliminating every gap of stillness?',
  },
  {
    id: 'ess-plain-prose',
    column: 'essays',
    linkedSection: 'Essay',
    sourceDesk: 'Language & Style',
    headline: 'Why Clarity Demands More Courage Than Jargon',
    teaser:
      'Dense abstractions shield weak claims behind prestige; plain verbs force writers to commit to meanings readers can actually verify.',
    readTime: '4 min',
    level: 'C1-C2',
    thesis: 'Technical terms belong where they sharpen precision, never where they disguise vague thinking.',
    tone: 'Sharp, editorial commentary',
    paragraphs: [
      'Few temptations haunt ambitious writers more reliably than dressing a modest idea in ceremonial vocabulary. "Optimize stakeholder alignment" sounds safer in a report than "help the team agree on a deadline," precisely because abstraction softens accountability.',
      'Genuine technical language plays an indispensable role in medicine, law, and engineering, where a single term condenses pages of shared criteria. The trouble begins when borrowed jargon escapes those borders simply to imitate authority.',
      'Clear prose risks exposure: if a claim is wrong, every reader can spot it immediately. Accepting that risk is the first courtesy a writer owes an intelligent audience.',
    ],
    keyVocab: [
      { term: 'abstractions', meaning: 'General concepts detached from concrete, observable examples.' },
      { term: 'indispensable', meaning: 'Essential and impossible to replace without loss.' },
      { term: 'courtesy', meaning: 'Polite, respectful consideration for another person.' },
    ],
    criticalQuestion: 'How do you distinguish necessary precision jargon from decorative wording?',
  },
  {
    id: 'ess-translation-nuance',
    column: 'essays',
    linkedSection: 'Essay',
    sourceDesk: 'World Letters',
    headline: 'What Untranslatable Words Teach About Attention',
    teaser:
      'No single English noun matches every shade of mood found abroad, yet borrowing and paraphrasing stretch what readers can notice.',
    readTime: '3 min',
    level: 'B1-B2',
    thesis: 'Comparing languages reveals subtle distinctions in how communities name everyday experience.',
    tone: 'Curious, humanistic essay',
    paragraphs: [
      'People often claim a foreign concept is "impossible to translate," as if languages lived behind locked walls. In reality, English speakers can always explain the feeling in a sentence or two; what disappears is the effortless shorthand of a single label.',
      'Giving a single name to a familiar flicker of emotion, like nostalgia for a home you never visited, trains memory to catch it more often. Language does not imprison thought, yet vocabulary acts like a spotlight that brightens certain corners of life.',
    ],
    keyVocab: [
      { term: 'shorthand', meaning: 'A concise way of expressing a complex idea quickly.' },
      { term: 'nostalgia', meaning: 'A wistful affection for a past time or place.' },
    ],
    criticalQuestion: 'Why does the author qualify the popular phrase "impossible to translate"?',
  },

  // Case Studies & Reviews (4)
  {
    id: 'cas-spaced-notes',
    column: 'cases',
    linkedSection: 'Case Study',
    sourceDesk: 'Learning Case Study',
    headline: 'Case Study: Why Error Logs Outperformed Re-reading in Exam Cohorts',
    teaser:
      'Two sections studied the same syllabus for six weeks; the group reviewing missed items beat passive highlighters by eighteen percent.',
    readTime: '4 min',
    level: 'B1-B2',
    thesis: 'Targeted retrieval anchored on personal mistakes yields stronger retention than uniform re-reading.',
    tone: 'Structured empirical summary',
    paragraphs: [
      'An applied linguistics team followed ninety undergraduate learners preparing for a mid-semester writing and grammar assessment. Both sections received identical handouts, feedback, and total study hours across six weeks.',
      'Section A spent review blocks re-reading highlighted textbook chapters from start to finish. Section B kept a structured error log, closed their notes, and re-tested only the rules they had previously missed at expanding intervals.',
      'On the delayed final assessment three weeks later, Section B outscored Section A by eighteen percentage points, with the sharpest gains appearing in tense consistency and clause punctuation. Importantly, learners in Section B initially felt less confident during practice, mistaking productive struggle for weak progress.',
    ],
    keyVocab: [
      { term: 'intervals', meaning: 'Measured gaps of time separating repeated events.' },
      { term: 'retention', meaning: 'The ability to remember and apply knowledge over time.' },
      { term: 'cohorts', meaning: 'Defined groups studied together under comparable conditions.' },
    ],
    criticalQuestion: 'Why did Section B feel less confident during practice despite ultimately outperforming Section A?',
  },
  {
    id: 'cas-bus-lanes',
    column: 'cases',
    linkedSection: 'Case Study',
    sourceDesk: 'Policy Review',
    headline: 'Case Study: Dedicated Bus Lanes and the Paradox of Commute Trust',
    teaser:
      'When a coastal city converted one car lane into continuous transit priority, ridership rose sharply once schedules turned predictable.',
    readTime: '4 min',
    level: 'C1-C2',
    thesis: 'Travelers respond more strongly to reliable arrival times than to modest reductions in average speed.',
    tone: 'Analytical policy brief',
    paragraphs: [
      'For decades, commuters in the port district hesitated to rely on buses because evening arrival times swung wildly between twelve and forty minutes depending on bridge traffic. Adding extra vehicles merely placed more buses inside the same gridlock.',
      'In 2024, planners piloted a continuous painted transit corridor backed by signal priority at seven intersections. Average bus speed improved by only four kilometers per hour, yet trip variance fell by nearly seventy percent.',
      'Within nine months, daily boardings rose twenty-six percent, including a notable share of former solo drivers. Surveys attributed the switch less to ticket discounts than to renewed trust: commuters will accept a twenty-minute ride if it consistently takes twenty minutes.',
    ],
    keyVocab: [
      { term: 'gridlock', meaning: 'Severe traffic congestion where movement halts across intersections.' },
      { term: 'variance', meaning: 'The degree to which outcomes fluctuate around an average.' },
      { term: 'corridor', meaning: 'A designated continuous route serving specific transit traffic.' },
    ],
    criticalQuestion: 'What key variable changed dramatically even though average speed improved only slightly?',
  },
  {
    id: 'cas-hospital-handovers',
    column: 'cases',
    linkedSection: 'Case Study',
    sourceDesk: 'Communication Audit',
    headline: 'Case Study: Structured Shift Handovers That Halved Missed Details',
    teaser:
      'Replacing free-form verbal notes with a four-line spoken checklist transformed accuracy across noisy clinic transitions.',
    readTime: '3 min',
    level: 'B1-B2',
    thesis: 'Consistent communication templates protect listeners when fatigue and interruptions peak.',
    tone: 'Practical, evidence-led case report',
    paragraphs: [
      'Hospital shift changes compress hours of observations into a few hurried minutes. An internal audit discovered that informal storytelling frequently buried critical reminders beneath routine chronology, forcing incoming staff to guess priorities.',
      'Teams adopted a compact four-part briefing protocol: current status, background essentials, unresolved risks, and immediate next action. Crucially, the listener summarized the action item back in one sentence before the handover closed.',
      'Over four months, missing follow-up reminders dropped by more than half without lengthening shift meetings. The lesson translates cleanly to engineering labs, classrooms, and project teams working under pressure.',
    ],
    keyVocab: [
      { term: 'chronology', meaning: 'The arrangement of events strictly in order of occurrence.' },
      { term: 'protocol', meaning: 'An agreed standard procedure guiding recurring operations.' },
    ],
    criticalQuestion: 'Why did the listener read-back step matter as much as the speaker’s four-part template?',
  },
  {
    id: 'cas-dictionary-evolution',
    column: 'cases',
    linkedSection: 'Case Study',
    sourceDesk: 'Book & Reference Review',
    headline: 'Review: How Living Dictionaries Track Meaning Without Policing Speech',
    teaser:
      'Modern lexicographers collect real usage citations from novels, transcripts, and science journals instead of freezing rules in amber.',
    readTime: '4 min',
    level: 'C1-C2',
    thesis: 'Descriptive dictionaries document how speakers actually communicate rather than issuing permanent decrees.',
    tone: 'Thoughtful literary review',
    paragraphs: [
      'Popular debates often treat dictionaries as supreme courts empowered to outlaw slang or declare a shifting verb illegitimate. Yet historical surveys of dictionary-making reveal a quieter discipline: lexicographers act primarily as careful field historians.',
      'Using vast digital corpora spanning newspapers, legal filings, podcasts, and regional fiction, editors record emerging senses only after confirming sustained use across independent communities over time.',
      'That balance respects both stability and growth. Established distinctions remain visible for formal writers, while readers gain an honest record of how living languages adapt to new technologies and social realities.',
    ],
    keyVocab: [
      { term: 'lexicographers', meaning: 'Scholars and editors who research and compile dictionaries.' },
      { term: 'corpora', meaning: 'Large curated collections of real written or spoken texts.' },
      { term: 'decrees', meaning: 'Official orders or rigid authoritative rulings.' },
    ],
    criticalQuestion: 'How does viewing a dictionary as a historian differ from viewing it as a court of law?',
  },
];
