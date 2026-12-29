export type WritingSectionTitle =
  | 'Email Writing'
  | 'Essay Writing'
  | 'Article Writing'
  | 'Paragraph Writing'
  | 'Report Writing'
  | 'Application Writing';

export type PhrasePurpose = 'Opening' | 'Developing' | 'Contrasting' | 'Closing';

export interface WritingBlueprintPart {
  part: string;
  goal: string;
  tip: string;
}

export interface WritingModelSegment {
  label: string;
  text: string;
  annotation: string;
}

export interface WritingWeakStrongPair {
  label: string;
  weak: string;
  strong: string;
  why: string;
}

export interface WritingPhraseEntry {
  purpose: PhrasePurpose;
  phrase: string;
}

export interface WritingSelfCheckItem {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  rationale: string;
}

export interface WritingCraftGuide {
  id: string;
  title: string;
  category: 'Planning' | 'Drafting' | 'Revision' | 'Integrity';
  readTime: string;
  summary: string;
  steps: string[];
  weakExample: string;
  strongExample: string;
  takeaway: string;
}

export interface WritingSectionGuide {
  section: WritingSectionTitle;
  code: 'W1' | 'W2' | 'W3' | 'W4' | 'W5' | 'W6';
  readTime: string;
  tagline: string;
  audience: string;
  tone: string;
  typicalLength: string;
  overview: string[];
  blueprint: WritingBlueprintPart[];
  annotatedModel: {
    title: string;
    segments: WritingModelSegment[];
  };
  weakVsStrong: WritingWeakStrongPair[];
  phraseBank: WritingPhraseEntry[];
  checklist: string[];
  selfCheck: WritingSelfCheckItem[];
  relatedCraftIds: string[];
}

/**
 * Original CLSL Writing Craft Toolkit inspired by university writing-center
 * guide collections (planning, thesis, evidence, conclusions, revision, and
 * originality), written cleanly for CLSL learners.
 */
export const WRITING_CRAFT_GUIDES: readonly WritingCraftGuide[] = [
  {
    id: 'thesis-claim',
    title: 'Thesis & Central Claim',
    category: 'Planning',
    readTime: '3 min',
    summary: 'Turn a broad topic into a focused, arguable claim that every paragraph serves.',
    steps: [
      'Name the narrow issue instead of writing about an entire field.',
      'Take a defensible stance that a reasonable reader could question or test.',
      'Preview the main reason or mechanism ("because..." or "by...").',
      'Re-read the claim after drafting to confirm it still matches your body paragraphs.',
    ],
    weakExample: 'Technology affects students in many good and bad ways today.',
    strongExample: 'Scheduling phone-free ninety-minute study blocks improves exam recall because it limits attention switching.',
    takeaway: 'A strong claim answers both "what do you argue?" and "why does it hold?" in one crisp sentence.',
  },
  {
    id: 'outlining-flow',
    title: 'Outlining & Structure Maps',
    category: 'Planning',
    readTime: '3 min',
    summary: 'Map the sequence of ideas before drafting and use reverse outlines to fix drift.',
    steps: [
      'Jot 3 to 5 bullet points showing the order of claims, not full sentences.',
      'Attach one concrete example, number, or observation beneath each bullet.',
      'Check that each point builds logically on the previous one.',
      'After writing, summarize each paragraph in 6 words to spot missing links or repeats.',
    ],
    weakExample: 'Writing straight from the prompt until the closing paragraph feels rushed.',
    strongExample: '1. Context + claim -> 2. Main cause with proof -> 3. Practical habit -> 4. Counterpoint + wrap-up.',
    takeaway: 'Five minutes of outlining saves twenty minutes of cutting and rearranging later.',
  },
  {
    id: 'using-evidence',
    title: 'Using Evidence Effectively',
    category: 'Drafting',
    readTime: '4 min',
    summary: 'Connect facts, examples, and observations to your claim with clear reasoning.',
    steps: [
      'Open the point with your own claim before dropping a fact or quote.',
      'Present concise evidence: a specific example, data point, or real scenario.',
      'Explain how that evidence proves the point in one dedicated analysis sentence.',
      'Cut any statistic or quote that floats alone without interpretation.',
    ],
    weakExample: 'Many students lose focus when they check notifications. A survey said 72% check phones.',
    strongExample: 'Frequent alerts fracture recall; in a campus survey, 72% of students checked messages mid-task, forcing repeated re-reading of the same page.',
    takeaway: 'Follow the Claim -> Evidence -> Analysis rhythm so proof works for your argument.',
  },
  {
    id: 'strong-conclusions',
    title: 'Writing Strong Conclusions',
    category: 'Drafting',
    readTime: '2 min',
    summary: 'Close your piece with synthesis and next steps instead of repeating the opening.',
    steps: [
      'Restate the central idea in fresh, slightly tighter language.',
      'Link the pieces together to show what the evidence collectively implies.',
      'End with a practical recommendation, unanswered question, or broader takeaway.',
      'Avoid introducing a brand-new major argument in the final two lines.',
    ],
    weakExample: 'In conclusion, sleep is important because it helps focus, memory, and energy as I said before.',
    strongExample: 'Protecting seven to eight hours of rest turns passive study hours into durable memory, making steady sleep the lowest-cost upgrade to exam readiness.',
    takeaway: 'A memorable ending leaves the reader understanding why your point matters beyond the page.',
  },
  {
    id: 'proofreading-passes',
    title: 'Proofreading & Revision Passes',
    category: 'Revision',
    readTime: '3 min',
    summary: 'Separate big-picture editing from line-level grammar checks for sharper accuracy.',
    steps: [
      'Pass 1 (Structure): Confirm the prompt is answered and paragraph order flows smoothly.',
      'Pass 2 (Clarity): Trim filler phrases and split overly long sentences above 32 words.',
      'Pass 3 (Grammar): Scan specifically for verb tense consistency, subject-verb agreement, and articles.',
      'Pass 4 (Read Aloud): Read the final draft out loud to catch missing words and awkward rhythm.',
    ],
    weakExample: 'Glancing over a finished essay once and clicking Submit immediately.',
    strongExample: 'Checking ideas first, sentence rhythm second, and agreement/punctuation last in quiet passes.',
    takeaway: 'Checking one error category per pass catches far more mistakes than reading everything at once.',
  },
  {
    id: 'originality-paraphrase',
    title: 'Originality & Paraphrasing',
    category: 'Integrity',
    readTime: '3 min',
    summary: 'Keep every write-up authentic by rebuilding ideas in your own structure and voice.',
    steps: [
      'Read the source sentence twice until the core concept makes sense.',
      'Look away from the source and explain the idea plainly as if telling a classmate.',
      'Change both vocabulary and sentence structure rather than swapping two synonyms.',
      'Attribute the original author, report, or speaker whenever using external facts.',
    ],
    weakExample: 'Replacing "important" with "vital" while keeping the exact word order of a source line.',
    strongExample: 'Re-framing the insight around your own example and naming the report where the figure appeared.',
    takeaway: 'Authentic paraphrasing changes how the idea is built, not just one or two words inside it.',
  },
];

/**
 * Six original CLSL Writing Study Guides aligned strictly to CLSL's 6
 * canonical Writing sections.
 */
export const WRITING_SECTION_GUIDES: readonly WritingSectionGuide[] = [
  {
    section: 'Email Writing',
    code: 'W1',
    readTime: '4 min',
    tagline: 'Clear subject lines, respectful tone, and one unmistakable action request.',
    audience: 'Instructors, teammates, coordinators, or workplace contacts',
    tone: 'Polite, concise, and direct',
    typicalLength: '70 to 160 words',
    overview: [
      'Strong emails respect the reader’s clock. Busy professors and managers scan the subject line and opening sentence first, so state why you are writing right away instead of burying the request in paragraph three.',
      'Keep one main goal per email, break short thoughts into breathable blocks, and finish with a specific timeline plus a courteous sign-off so the reader can reply in seconds.',
    ],
    blueprint: [
      {
        part: '1. Subject Line',
        goal: 'Summarize the topic and key date in 5 to 8 words.',
        tip: 'Prefer "Extension Request: Reading Log (Section B)" over "Question" or "Urgent."',
      },
      {
        part: '2. Greeting & Purpose',
        goal: 'Address the recipient politely and state the reason in sentence one.',
        tip: 'Match formality to the relationship: "Dear Dr. Rao," or "Hello Maya,".',
      },
      {
        part: '3. Essential Details & Ask',
        goal: 'Give only the facts needed to say yes, plus a clear deadline or option.',
        tip: 'Put dates, room numbers, or file references cleanly in short sentences.',
      },
      {
        part: '4. Sign-Off',
        goal: 'Thank the reader for their time and include full name and ID/role.',
        tip: 'Use "Best regards," or "Kind regards," with no slang.',
      },
    ],
    annotatedModel: {
      title: 'Requesting a Project Feedback Slot',
      segments: [
        {
          label: 'Subject',
          text: 'Subject: Brief Feedback Slot for Group Report Draft (Team 4)',
          annotation: 'Names both the request and the exact team so the instructor can sort it quickly.',
        },
        {
          label: 'Greeting & Opening',
          text: 'Dear Professor Menon, I hope your week is going well. I am writing on behalf of Team 4 to ask for a ten-minute feedback check on our draft report before Friday’s submission.',
          annotation: 'Courteous opener followed immediately by the exact ask.',
        },
        {
          label: 'Details',
          text: 'We have completed the findings section and would appreciate guidance on whether our recommendations are specific enough. Our team is free on Wednesday between 2:00 PM and 4:00 PM, or Thursday after 11:00 AM.',
          annotation: 'Focuses on one specific question and offers two concrete time windows.',
        },
        {
          label: 'Closing',
          text: 'Please let us know whichever slot works best for you. Thank you for your time and guidance. Best regards, Ananya Nair (STU-00001-1-14)',
          annotation: 'Easy next step, genuine thanks, and clear identification.',
        },
      ],
    },
    weakVsStrong: [
      {
        label: 'Subject Line',
        weak: 'hi sir need help fast',
        strong: 'Clarification Needed: Lab Report Word Limit (Group B)',
        why: 'Descriptive subject lines receive faster, more accurate responses.',
      },
      {
        label: 'Action Request',
        weak: 'Maybe we can meet sometime if you are free?',
        strong: 'Could we meet for ten minutes on Tuesday at 3:00 PM or Wednesday at 10:30 AM?',
        why: 'Concrete options remove extra back-and-forth emails.',
      },
    ],
    phraseBank: [
      { purpose: 'Opening', phrase: 'I am writing to confirm...' },
      { purpose: 'Opening', phrase: 'Following up on our discussion about...' },
      { purpose: 'Developing', phrase: 'For your reference, I have attached...' },
      { purpose: 'Developing', phrase: 'To help us stay on schedule, could you confirm...' },
      { purpose: 'Contrasting', phrase: 'Although the original date was Friday, we can adjust if...' },
      { purpose: 'Closing', phrase: 'Thank you for your time and assistance.' },
      { purpose: 'Closing', phrase: 'Kind regards,' },
    ],
    checklist: [
      'Subject line states the topic clearly in under 10 words.',
      'First two sentences reveal the exact purpose or request.',
      'Tone stays respectful with zero texting shorthand.',
      'Closing includes a clear next step, polite sign-off, and full name.',
    ],
    selfCheck: [
      {
        id: 'ws-em-1',
        prompt: 'Which subject line is most effective for a formal university email?',
        options: [
          'Hey!!',
          'Question about stuff',
          'Request: Reschedule Speaking Assessment (Friday 2 PM)',
          'PLEASE READ IMMEDIATELY',
        ],
        correctIndex: 2,
        rationale: 'A strong subject line calmly specifies the action, item, and time.',
      },
      {
        id: 'ws-em-2',
        prompt: 'Where should the primary request appear in a concise email?',
        options: [
          'In the opening paragraph so the reader sees it immediately',
          'Hidden inside a postscript after your signature',
          'At the very end after three unrelated background paragraphs',
          'Only inside the attached document',
        ],
        correctIndex: 0,
        rationale: 'Leading with the core purpose respects busy readers and speeds up replies.',
      },
    ],
    relatedCraftIds: ['outlining-flow', 'proofreading-passes'],
  },
  {
    section: 'Essay Writing',
    code: 'W2',
    readTime: '5 min',
    tagline: 'Cohesive arguments anchored by a testable claim, evidence, and reasoned synthesis.',
    audience: 'Academic graders, instructors, and thoughtful general readers',
    tone: 'Measured, analytical, and formal',
    typicalLength: '150 to 450 words',
    overview: [
      'An academic essay does not simply list facts about a topic; it builds a structured argument. Every paragraph should advance one piece of a central claim that appears near the end of your introduction.',
      'Aim for calm precision: expand contractions, link claims smoothly with transition markers, acknowledge at least one opposing view when appropriate, and close with synthesis rather than repetition.',
    ],
    blueprint: [
      {
        part: '1. Introduction & Thesis',
        goal: 'Set context in 1 to 2 lines and end with a clear, arguable claim.',
        tip: 'Avoid dictionary openers ("Webster defines..."). Begin with the real issue.',
      },
      {
        part: '2. Body Paragraphs (PEEL/CEA)',
        goal: 'Develop one focused reason per paragraph using concrete support.',
        tip: 'Follow Claim -> Evidence -> Analysis -> Link back to the thesis.',
      },
      {
        part: '3. Counterpoint & Response',
        goal: 'Briefly note an alternative view and show why your argument remains stronger.',
        tip: 'Signals critical thinking and raises analytical credibility.',
      },
      {
        part: '4. Conclusion',
        goal: 'Synthesize the key reasons and explain the wider implication.',
        tip: 'Echo the idea in fresh phrasing without pasting the intro sentence.',
      },
    ],
    annotatedModel: {
      title: 'Why Short Daily Reading Beats Weekend Cramming',
      segments: [
        {
          label: 'Hook & Thesis',
          text: 'Many learners reserve reading for long weekend marathons, only to forget key details by midweek. Reading for twenty focused minutes each day builds stronger comprehension because spaced exposure reinforces memory without mental fatigue.',
          annotation: 'Frames a relatable habit and states a clear thesis with "because."',
        },
        {
          label: 'Body (Evidence + Analysis)',
          text: 'First, daily reading keeps terminology active across consecutive days. When students encounter an idea repeatedly in short sessions, the brain strengthens retrieval links more reliably than during one exhausting three-hour block.',
          annotation: 'Opens with a signpost, states the mechanism, and connects directly to recall.',
        },
        {
          label: 'Counterpoint',
          text: 'Although longer sessions help when studying complex chapters at depth, consistency still anchors retention. A learner who previews a chapter briefly each evening arrives at weekend review prepared to analyze rather than re-decode.',
          annotation: 'Acknowledges the benefit of long study while showing why daily practice strengthens it.',
        },
        {
          label: 'Conclusion',
          text: 'Ultimately, effective literacy relies more on steady rhythm than occasional intensity. Twenty deliberate minutes a day turns reading from a deadline chore into a durable academic habit.',
          annotation: 'Synthesizes the argument and closes with a crisp takeaway.',
        },
      ],
    },
    weakVsStrong: [
      {
        label: 'Opening Claim',
        weak: "Reading is very good and I'm going to tell you why everyone should read.",
        strong: 'Brief daily reading routines outperform weekend cramming because spaced recall strengthens long-term comprehension.',
        why: 'Replaces informal phrasing and vague praise with a testable academic claim.',
      },
      {
        label: 'Supporting Point',
        weak: 'Studies prove focus is better without phones.',
        strong: 'Silencing notifications protects working memory; fewer interruptions mean learners finish complex paragraphs with stronger accuracy.',
        why: 'Explains the cause-and-effect link instead of dropping an unsupported slogan.',
      },
    ],
    phraseBank: [
      { purpose: 'Opening', phrase: 'While many assume that..., closer evidence suggests...' },
      { purpose: 'Opening', phrase: 'This response argues that... because...' },
      { purpose: 'Developing', phrase: 'Furthermore, this pattern becomes clear when...' },
      { purpose: 'Developing', phrase: 'For example, students who... consistently demonstrate...' },
      { purpose: 'Contrasting', phrase: 'Conversely, critics point out that...' },
      { purpose: 'Contrasting', phrase: 'Even so, the broader advantage remains...' },
      { purpose: 'Closing', phrase: 'Taken together, these points indicate that...' },
    ],
    checklist: [
      'Introduction ends with a single, arguable thesis statement.',
      'Each body paragraph explores one main idea with explanation or proof.',
      'Formal register used throughout (no casual contractions or slang).',
      'Conclusion synthesizes the argument rather than copying the introduction.',
    ],
    selfCheck: [
      {
        id: 'ws-es-1',
        prompt: 'Which sentence works best as an academic essay thesis statement?',
        options: [
          'Schools exist in every city around the world.',
          'In this essay I will talk about homework.',
          'Short, feedback-rich practice sets boost retention more than repetitive worksheets because learners correct errors immediately.',
          'Homework can be good and bad at the same time.',
        ],
        correctIndex: 2,
        rationale: 'It makes a specific, debatable claim supported by a clear causal reason.',
      },
      {
        id: 'ws-es-2',
        prompt: 'In a strong body paragraph, what should immediately follow a piece of evidence?',
        options: [
          'A completely unrelated quote',
          'An explanation connecting the evidence back to your claim',
          'Your personal email signature',
          'A list of abbreviations',
        ],
        correctIndex: 1,
        rationale: 'Analysis shows the reader why the evidence actually proves your point.',
      },
    ],
    relatedCraftIds: ['thesis-claim', 'using-evidence', 'strong-conclusions'],
  },
  {
    section: 'Article Writing',
    code: 'W3',
    readTime: '4 min',
    tagline: 'Engaging hooks, clear sub-ideas, and vivid takeaways tailored for real readers.',
    audience: 'Campus magazines, newsletters, blogs, and general public readers',
    tone: 'Informative, lively, and accessible',
    typicalLength: '150 to 400 words',
    overview: [
      'Unlike a strict academic essay, an article speaks directly to curious readers who chose to pause and read your headline. Keep your language concrete, brisk, and well-paced so readers glide from hook to takeaway.',
      'Anchor abstract ideas in relatable everyday scenes, break dense explanations into crisp paragraphs, and end with an actionable step or thought-provoking question.',
    ],
    blueprint: [
      {
        part: '1. Headline & Hook',
        goal: 'Earn attention in one crisp headline plus a relatable opening image or question.',
        tip: 'Promise a concrete insight instead of clickbait exaggeration.',
      },
      {
        part: '2. Angle & Why It Matters',
        goal: 'Tell readers quickly why this topic touches their daily routine.',
        tip: 'Pair an observation with one clear problem statement.',
      },
      {
        part: '3. Practical Core Points',
        goal: 'Share 2 to 3 structured takeaways, stories, or steps with vivid verbs.',
        tip: 'Keep paragraphs short (2 to 4 lines) for smooth reading flow.',
      },
      {
        part: '4. Memorable Close',
        goal: 'End with one small challenge, reflection, or forward-looking line.',
        tip: 'Tie back gently to the opening scene for a satisfying circle.',
      },
    ],
    annotatedModel: {
      title: 'The Quiet Return of Pocket Notebooks',
      segments: [
        {
          label: 'Hook',
          text: 'Every phone claims to save your best ideas, yet half of them disappear beneath chat alerts before you unlock the screen.',
          annotation: 'Relatable everyday frustration draws readers in immediately.',
        },
        {
          label: 'Angle',
          text: 'Across libraries and commuter trains, students are quietly picking up something surprisingly low-tech: a slim paper notebook.',
          annotation: 'Introduces the core subject with concrete visual detail.',
        },
        {
          label: 'Core Takeaways',
          text: 'Writing a thought by hand slows the mind just enough to filter noise from priority. One page for daily tasks, a second for questions worth asking, and zero glowing badges competing for attention.',
          annotation: 'Delivers clear, actionable value in brisk, rhythmic phrasing.',
        },
        {
          label: 'Close',
          text: 'Technology excels at reminding us what everyone else is saying. Sometimes a quiet square of paper is what lets us hear ourselves think.',
          annotation: 'Contrasting final image leaves the reader with a memorable takeaway.',
        },
      ],
    },
    weakVsStrong: [
      {
        label: 'Article Opener',
        weak: 'Today I am writing an article about time management for students.',
        strong: 'Three minutes before midnight is the worst moment to discover you misread a submission deadline.',
        why: 'Shows a vivid situation instead of announcing the assignment.',
      },
      {
        label: 'Reader Engagement',
        weak: 'People should drink water and sleep properly.',
        strong: 'Place a filled bottle beside your desk before morning lectures, and you will reach for water long before fatigue sets in.',
        why: 'Turns generic advice into one concrete, repeatable action.',
      },
    ],
    phraseBank: [
      { purpose: 'Opening', phrase: 'Picture the moment when...' },
      { purpose: 'Opening', phrase: 'Ask ten students about..., and most will admit...' },
      { purpose: 'Developing', phrase: 'What makes this shift practical is...' },
      { purpose: 'Developing', phrase: 'In practice, the difference comes down to...' },
      { purpose: 'Contrasting', phrase: 'On paper that sounds effortless, yet...' },
      { purpose: 'Closing', phrase: 'The next time you..., try testing...' },
    ],
    checklist: [
      'Headline accurately captures the article angle without sounding flat.',
      'Opening sentence hooks the reader with a scene, contrast, or question.',
      'Paragraphs stay crisp, readable, and free of needless jargon.',
      'Ending gives the reader a clear takeaway or next action.',
    ],
    selfCheck: [
      {
        id: 'ws-ar-1',
        prompt: 'What separates a strong article opener from a weak one?',
        options: [
          'Announcing "Today my article is about..."',
          'Opening with a vivid situation, surprising contrast, or relevant question',
          'Listing ten dictionary definitions first',
          'Packing the entire conclusion into sentence one',
        ],
        correctIndex: 1,
        rationale: 'Articles earn reader attention immediately through concrete relevance and voice.',
      },
      {
        id: 'ws-ar-2',
        prompt: 'Which tone suits a general-interest campus article best?',
        options: [
          'Dense legal jargon with 50-word sentences',
          'Casual texting abbreviations throughout',
          'Accessible, vivid, and informative prose',
          'Aggressive complaints with no evidence',
        ],
        correctIndex: 2,
        rationale: 'Clear, lively, trustworthy prose keeps broad audiences reading to the end.',
      },
    ],
    relatedCraftIds: ['strong-conclusions', 'originality-paraphrase'],
  },
  {
    section: 'Paragraph Writing',
    code: 'W4',
    readTime: '3 min',
    tagline: 'One unified idea, a sharp topic sentence, focused support, and smooth internal flow.',
    audience: 'Students building exam answers, summaries, and short analytical responses',
    tone: 'Focused, clear, and cohesive',
    typicalLength: '60 to 130 words',
    overview: [
      'A paragraph is the smallest complete unit of persuasion. When one paragraph tries to juggle three separate arguments, readers lose track of what actually matters.',
      'Open with a topic sentence that names the single idea, reinforce it with concrete details or examples, keep verb tense steady, and end with a short line that ties the thought cleanly shut.',
    ],
    blueprint: [
      {
        part: '1. Topic Sentence',
        goal: 'Reveal the single main idea of the paragraph right away.',
        tip: 'Every following sentence must clearly connect back to this line.',
      },
      {
        part: '2. Supporting Explanation',
        goal: 'Unpack the "how" or "why" in 1 to 2 clear sentences.',
        tip: 'Avoid merely repeating the topic sentence with synonyms.',
      },
      {
        part: '3. Concrete Example',
        goal: 'Ground the idea in a specific scene, comparison, or figure.',
        tip: 'Introduce smoothly with "For instance," or "In practice,".',
      },
      {
        part: '4. Concluding Link',
        goal: 'Wrap up the point or bridge naturally into the next paragraph.',
        tip: 'Show the payoff of the idea in one crisp closing line.',
      },
    ],
    annotatedModel: {
      title: 'Why Reviewing Mistakes Accelerates Fluency',
      segments: [
        {
          label: 'Topic Sentence',
          text: 'Keeping a brief mistake log teaches grammar faster than repeating drills blindly.',
          annotation: 'States one unmistakable claim for the entire paragraph.',
        },
        {
          label: 'Explanation',
          text: 'When learners review the exact rule behind an error, they replace guessing with a repeatable mental check.',
          annotation: 'Explains the mechanism behind the claim.',
        },
        {
          label: 'Example',
          text: 'For instance, a student who logs subject-verb slips for two weeks quickly stops pairing plural subjects with singular verbs inside timed essays.',
          annotation: 'Illustrates the idea with a realistic, recognizable study example.',
        },
        {
          label: 'Wrap-Up',
          text: 'Over time, those short reflections turn past mistakes into reliable accuracy under exam pressure.',
          annotation: 'Closes the paragraph firmly and connects back to the opening benefit.',
        },
      ],
    },
    weakVsStrong: [
      {
        label: 'Unity & Focus',
        weak: 'Recycling saves energy. Also I like riding bicycles in summer and libraries are quiet.',
        strong: 'Campus recycling works best when bins carry clear picture labels. Clear visuals cut sorting mistakes in half, helping more plastic and paper reach processing centres.',
        why: 'Every sentence reinforces one single central topic instead of wandering.',
      },
      {
        label: 'Sentence Flow',
        weak: 'Sleep helps memory. Sleep helps mood. Sleep helps focus. Sleep helps exams.',
        strong: 'Steady sleep restores working memory and steadies emotional focus, allowing students to recall complex ideas calmly during exams.',
        why: 'Combines repetitive short lines into smooth, varied rhythm.',
      },
    ],
    phraseBank: [
      { purpose: 'Opening', phrase: 'One reliable way to... is...' },
      { purpose: 'Developing', phrase: 'This happens largely because...' },
      { purpose: 'Developing', phrase: 'For instance,' },
      { purpose: 'Contrasting', phrase: 'However, without..., progress slows.' },
      { purpose: 'Closing', phrase: 'As a result, this habit steadily...' },
    ],
    checklist: [
      'Paragraph opens with a clear topic sentence.',
      'All middle sentences support that single main idea (no side tangents).',
      'Includes at least one linking word or smooth transition.',
      'Concluding sentence closes the thought cleanly.',
    ],
    selfCheck: [
      {
        id: 'ws-pa-1',
        prompt: 'What is the primary job of a topic sentence?',
        options: [
          'To introduce three unrelated facts at once',
          'To announce the single central idea the paragraph will develop',
          'To replace the need for any examples',
          'To apologize for short length',
        ],
        correctIndex: 1,
        rationale: 'A sharp topic sentence keeps the entire paragraph unified and easy to follow.',
      },
      {
        id: 'ws-pa-2',
        prompt: 'Which revision best fixes a choppy sequence of four identical 3-word sentences?',
        options: [
          'Add two more identical 3-word sentences',
          'Remove all punctuation completely',
          'Combine related ideas using varied structure and a linking phrase',
          'Delete the topic sentence',
        ],
        correctIndex: 2,
        rationale: 'Varying sentence structure improves cohesion and readability without losing meaning.',
      },
    ],
    relatedCraftIds: ['outlining-flow', 'using-evidence'],
  },
  {
    section: 'Report Writing',
    code: 'W5',
    readTime: '5 min',
    tagline: 'Objective structure moving cleanly from purpose and findings to actionable recommendations.',
    audience: 'Supervisors, committees, department heads, and project stakeholders',
    tone: 'Neutral, evidence-led, and formal',
    typicalLength: '150 to 400 words',
    overview: [
      'A good report is designed for scanning. Decision-makers want objective evidence separated cleanly from opinion, clear headings or paragraphs for each phase, and concrete recommendations they can approve or assign.',
      'Replace emotional phrasing with measurable observations, keep tense accurate (past for completed survey steps, present for ongoing trends, modal verbs like "should" for recommendations), and state clear owners or timelines.',
    ],
    blueprint: [
      {
        part: '1. Purpose & Scope',
        goal: 'State why the report was prepared, what was reviewed, and the timeframe.',
        tip: 'Keep it factual in 2 to 3 lines.',
      },
      {
        part: '2. Method / Context',
        goal: 'Briefly explain how information or feedback was gathered.',
        tip: 'Mention sample size, dates, or observation windows when relevant.',
      },
      {
        part: '3. Key Findings',
        goal: 'Present objective observations without blending in speculation.',
        tip: 'Anchor statements in numbers, recurring patterns, or clear comparisons.',
      },
      {
        part: '4. Recommendations',
        goal: 'Propose 2 to 3 practical next steps tied directly to the findings.',
        tip: 'Make each action realistic, specific, and measurable.',
      },
    ],
    annotatedModel: {
      title: 'Brief Report: Evening Library Seating Survey',
      segments: [
        {
          label: 'Purpose & Scope',
          text: 'This report summarizes evening seating usage inside the main library between 10 and 21 November to identify peak crowding periods.',
          annotation: 'Clarifies subject, place, and exact observation dates upfront.',
        },
        {
          label: 'Findings',
          text: 'Observations recorded across twelve evenings showed that silent-zone desks reached full capacity by 6:15 PM on weekdays, whereas group tables on the second floor averaged only 58% occupancy during the same hours.',
          annotation: 'Contrasts objective facts neutrally with concrete figures.',
        },
        {
          label: 'Root Issue',
          text: 'Student feedback indicated that noise from hallway conversations discouraged solo learners from using open seating near the staircase.',
          annotation: 'Links data to a specific observed cause without exaggerating.',
        },
        {
          label: 'Recommendations',
          text: 'To balance demand before exams, the library should convert four underused second-floor tables into quiet-study rows and add clear signage redirecting phone calls to the lobby.',
          annotation: 'Directly addresses the finding with feasible, specific actions.',
        },
      ],
    },
    weakVsStrong: [
      {
        label: 'Neutral Reporting',
        weak: 'The canteen queue is terrible and everyone hates waiting forever.',
        strong: 'Lunchtime queue surveys logged an average wait of fourteen minutes between 12:30 PM and 1:15 PM, driven primarily by a single active payment counter.',
        why: 'Replaces emotional complaint with measurable, actionable evidence.',
      },
      {
        label: 'Recommendations',
        weak: 'Management should fix things soon.',
        strong: 'Opening a second express checkout lane from 12:15 PM to 1:30 PM should reduce peak wait times below seven minutes.',
        why: 'Specific actions let decision-makers act immediately.',
      },
    ],
    phraseBank: [
      { purpose: 'Opening', phrase: 'This report examines... between [date] and [date].' },
      { purpose: 'Developing', phrase: 'The primary finding indicates that...' },
      { purpose: 'Developing', phrase: 'Data collected during the review shows...' },
      { purpose: 'Contrasting', phrase: 'In contrast, [section/group] recorded...' },
      { purpose: 'Closing', phrase: 'Based on these findings, it is recommended that...' },
      { purpose: 'Closing', phrase: 'Implementing these steps should...' },
    ],
    checklist: [
      'States the report purpose and timeframe in the opening lines.',
      'Keeps findings neutral and evidence-based (no emotional exaggeration).',
      'Separates observations cleanly from recommendations.',
      'Every recommendation is concrete, realistic, and tied to a finding.',
    ],
    selfCheck: [
      {
        id: 'ws-re-1',
        prompt: 'Which line belongs inside the Findings section of an objective report?',
        options: [
          'This terrible room makes everyone miserable every day.',
          'Attendance rose by 18% during the four weeks following the schedule change.',
          'I feel like Friday classes are probably boring.',
          'Please fix the projector right now!',
        ],
        correctIndex: 1,
        rationale: 'Reports present verifiable, neutral observations inside Findings.',
      },
      {
        id: 'ws-re-2',
        prompt: 'What makes a report recommendation strong?',
        options: [
          'Saying "everything should improve soon"',
          'Repeating the title three times',
          'Linking one feasible, specific action directly to an observed finding',
          'Blaming unnamed people for problems',
        ],
        correctIndex: 2,
        rationale: 'Actionable recommendations translate data into clear next steps.',
      },
    ],
    relatedCraftIds: ['using-evidence', 'outlining-flow', 'proofreading-passes'],
  },
  {
    section: 'Application Writing',
    code: 'W6',
    readTime: '4 min',
    tagline: 'Tailored letters and statements that connect your specific proof to the exact role or request.',
    audience: 'Admissions panels, hiring managers, principals, and scholarship committees',
    tone: 'Confident, sincere, and formal',
    typicalLength: '120 to 300 words',
    overview: [
      'Whether applying for a lab internship, leave permission, scholarship, or graduate role, strong applications never read like generic copies. Show right away why you are writing, what exact strengths or evidence qualify you, and why this specific opportunity fits.',
      'Match concrete achievements to the criteria listed in the notice, keep humility balanced with quiet confidence, and avoid informal contractions or empty self-praise ("I am a hard worker"). Prove it with one real outcome.',
    ],
    blueprint: [
      {
        part: '1. Formal Salutation & Role/Request',
        goal: 'Name the exact opportunity, reference, or leave request in sentence one.',
        tip: 'Address a named person when known ("Dear Ms. Kapoor,"); otherwise "Dear Hiring Committee,".',
      },
      {
        part: '2. Evidence of Fit',
        goal: 'Highlight 1 to 2 specific projects, skills, or results matching the need.',
        tip: 'Pair an action verb with a measurable or observable result.',
      },
      {
        part: '3. Alignment & Motivation',
        goal: 'Show briefly why this specific team, course, or institution matters to you.',
        tip: 'Connect your goal to what the reader actually offers.',
      },
      {
        part: '4. Polite Close & Sign-Off',
        goal: 'State availability, thank the panel for reviewing, and close formally.',
        tip: 'Use "Yours sincerely," (named recipient) or "Yours faithfully," (unnamed committee).',
      },
    ],
    annotatedModel: {
      title: 'Application for Student Lab Assistant Role',
      segments: [
        {
          label: 'Salutation & Opening',
          text: 'Dear Dr. Deshmukh, I am writing to apply for the part-time Student Lab Assistant position advertised for the spring semester in the Communication Media Lab.',
          annotation: 'Formal greeting paired with exact role and term.',
        },
        {
          label: 'Evidence of Fit',
          text: 'Over the past year, I organized peer speaking workshops for forty first-year students and maintained the club’s audio recording schedule with zero missed sessions. This experience taught me to troubleshoot equipment calmly and guide classmates clearly.',
          annotation: 'Proves reliability and communication skills through real numbers instead of vague claims.',
        },
        {
          label: 'Alignment',
          text: 'I am eager to contribute that same organization while supporting the lab’s upcoming pronunciation study sessions.',
          annotation: 'Connects past capability directly to the team’s current goal.',
        },
        {
          label: 'Closing',
          text: 'Thank you for considering my application. I am available for a brief interview at your convenience and have enclosed my resume for review. Yours sincerely, Kabir Sharma',
          annotation: 'Polite, confident close with clear next-step readiness.',
        },
      ],
    },
    weakVsStrong: [
      {
        label: 'Opening Claim',
        weak: 'I am very hardworking and passionate and really want this job.',
        strong: 'I am applying for the Peer Tutor role because I guided twelve classmates through weekly grammar reviews that raised group quiz averages.',
        why: 'Replaces generic adjectives with specific, believable proof.',
      },
      {
        label: 'Tone & Formality',
        weak: "Hi, I can't make class tomorrow so pls give leave.",
        strong: 'I respectfully request leave for 14 January due to a scheduled medical appointment and will catch up on notes upon returning.',
        why: 'Polite, accountable language signals maturity and respect.',
      },
    ],
    phraseBank: [
      { purpose: 'Opening', phrase: 'I am writing to apply for the position of...' },
      { purpose: 'Opening', phrase: 'I respectfully request permission to...' },
      { purpose: 'Developing', phrase: 'Through my experience with..., I developed...' },
      { purpose: 'Developing', phrase: 'This background equips me to contribute...' },
      { purpose: 'Contrasting', phrase: 'While my coursework focused on..., my recent project sharpened...' },
      { purpose: 'Closing', phrase: 'Thank you for considering my application.' },
      { purpose: 'Closing', phrase: 'Yours sincerely,' },
    ],
    checklist: [
      'Names the exact role, program, or request inside the first sentence.',
      'Backs up claims with concrete actions, projects, or results.',
      'Uses formal tone with zero contractions or casual slang.',
      'Closes politely with availability, thanks, and formal sign-off.',
    ],
    selfCheck: [
      {
        id: 'ws-ap-1',
        prompt: 'Which line strengthens an application letter the most?',
        options: [
          'I am awesome at everything and never make errors.',
          'I coordinated a six-member study team that delivered our research poster two days ahead of deadline.',
          'Just pick me because I need a certificate.',
          'You can probably read my profile later.',
        ],
        correctIndex: 1,
        rationale: 'Concrete evidence of teamwork and delivery builds genuine credibility.',
      },
      {
        id: 'ws-ap-2',
        prompt: 'Which sign-off matches a formal letter addressed to a named recipient ("Dear Ms. Patel,")?',
        options: ['See ya,', 'Yours sincerely,', 'Later,', 'Cheers bro,'],
        correctIndex: 1,
        rationale: '"Yours sincerely," is the standard formal closing when addressing a named person.',
      },
    ],
    relatedCraftIds: ['thesis-claim', 'proofreading-passes', 'originality-paraphrase'],
  },
];

export function getWritingSectionGuide(section: string): WritingSectionGuide | null {
  return WRITING_SECTION_GUIDES.find((g) => g.section === section) ?? null;
}
