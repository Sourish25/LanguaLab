import type { TopicMaterial } from '../types/domain';

const SEED_DATE = '2026-01-15T09:00:00.000Z';

export const SEED_TOPIC_MATERIALS: TopicMaterial[] = [
  {
    topic: 'Subject-Verb Agreement',
    summary: 'Match singular and plural verbs accurately to the true head noun, collective forms, and neither/nor clauses.',
    studyNotes:
      'Identify the head subject before prepositional phrases ("Each of the syllabi...", "The number of..."). With "neither ... nor", match the verb to the nearer noun.',
    links: [
      {
        title: 'What is Grammar (in 5 minutes)',
        url: 'https://www.youtube.com/watch?v=eQxrdShOIk8',
        kind: 'youtube',
        channelOrSource: 'The English Class',
      },
      {
        title: 'Purdue OWL: Subject-Verb Agreement Guide',
        url: 'https://owl.purdue.edu/owl/general_writing/grammar/subject_verb_agreement.html',
        kind: 'article',
        channelOrSource: 'Purdue OWL',
      },
    ],
    updatedAt: SEED_DATE,
  },
  {
    topic: 'Verb Tenses & Aspect',
    summary: 'Combine past, present, and future time frames with simple, continuous, perfect, and perfect continuous aspects.',
    studyNotes:
      'Past perfect ("had + past participle") marks an action completed before a second past event. Future perfect continuous ("will have been + -ing") tracks duration leading up to a future point.',
    links: [
      {
        title: 'How many verb tenses are there in English? (Anna Ananichuk)',
        url: 'https://www.youtube.com/watch?v=54prMaPn5Ls',
        kind: 'youtube',
        channelOrSource: 'TED-Ed',
      },
      {
        title: 'British Council: Verb Tenses Reference',
        url: 'https://learnenglish.britishcouncil.org/grammar/english-grammar-reference/verb-tenses',
        kind: 'article',
        channelOrSource: 'British Council',
      },
    ],
    updatedAt: SEED_DATE,
  },
  {
    topic: 'Pronouns & Case',
    summary: 'Distinguish subject ("I"), object ("me", "whom"), possessive ("his"), and reflexive/intensive ("myself") pronouns.',
    studyNotes:
      'Test compound phrases by dropping the other noun ("Forward to Maya and [I/me]" -> "to me"). Use "myself" only reflexively or intensively with "I".',
    links: [
      {
        title: 'When to use "me", "myself" and "I" (Emma Bryce)',
        url: 'https://www.youtube.com/watch?v=XakoA2D0Okw',
        kind: 'youtube',
        channelOrSource: 'TED-Ed',
      },
      {
        title: 'Why do we use "they" as a singular pronoun? (Arika Okrent)',
        url: 'https://www.youtube.com/watch?v=65I_1sgTMLE',
        kind: 'youtube',
        channelOrSource: 'TED-Ed',
      },
    ],
    updatedAt: SEED_DATE,
  },
  {
    topic: 'Conditionals & Subjunctive',
    summary: 'Structure real first conditionals, mixed/inverted third conditionals, and mandative subjunctive clauses.',
    studyNotes:
      'First conditionals use present simple after "if". Mandative verbs like "insist that" take the bare base verb ("be"). Formal hypothetical inversion drops "if" ("Had the team...", "Were the administration to...").',
    links: [
      {
        title: 'British Council: Conditionals & Subjunctive Reference',
        url: 'https://learnenglish.britishcouncil.org/grammar/b1-b2-grammar/conditionals-1',
        kind: 'article',
        channelOrSource: 'British Council',
      },
    ],
    updatedAt: SEED_DATE,
  },
  {
    topic: 'Prepositions, Quantifiers & Gerunds',
    summary: 'Select precise time/duration prepositions ("for", "on"), countable quantifiers ("few"), and gerund complements.',
    studyNotes:
      'Use "for" with durations and "on" with days of the week. Verbs like "enjoy" and prepositions like "despite" take gerunds (-ing), not finite clauses.',
    links: [
      {
        title: 'BBC Learning English: Grammar Reference',
        url: 'https://www.bbc.co.uk/learningenglish/english/basic-grammar',
        kind: 'article',
        channelOrSource: 'BBC Learning English',
      },
    ],
    updatedAt: SEED_DATE,
  },
  {
    topic: 'Clauses, Modifiers & Inversion',
    summary: 'Keep parallel structure clean, place participial modifiers beside their true actor, and invert negative adverbials.',
    studyNotes:
      'Fronted negative adverbials ("Not until...", "Hardly...") trigger auxiliary inversion ("did the author reveal"). Opening participial phrases must match the subject right after the comma.',
    links: [
      {
        title: 'What is Grammar (in 5 minutes)',
        url: 'https://www.youtube.com/watch?v=eQxrdShOIk8',
        kind: 'youtube',
        channelOrSource: 'The English Class',
      },
      {
        title: 'Purdue OWL: Dangling Modifiers & Parallelism',
        url: 'https://owl.purdue.edu/owl/general_writing/mechanics/dangling_modifiers_and_how_to_correct_them.html',
        kind: 'article',
        channelOrSource: 'Purdue OWL',
      },
    ],
    updatedAt: SEED_DATE,
  },
  {
    topic: 'Context Clues & Synonyms',
    summary: 'Infer exact word meaning from contrast cues, examples, and surrounding sentence logic.',
    studyNotes:
      'Look for signal words ("although", "because", "rather than") to identify whether the missing word reinforces or contrasts with nearby details.',
    links: [
      {
        title: 'BBC Learning English: The English We Speak',
        url: 'https://www.bbc.co.uk/learningenglish/english/features/the-english-we-speak',
        kind: 'article',
        channelOrSource: 'BBC Learning English',
      },
    ],
    updatedAt: SEED_DATE,
  },
  {
    topic: 'Collocations & Idioms',
    summary: 'Master natural verb-noun pairings ("take notes", "bridge the gap") and common figurative expressions.',
    studyNotes:
      'Learn verbs together with their habitual noun partners and prepositions ("deter someone from", "take notes", "bridge the gap").',
    links: [
      {
        title: 'Cambridge Dictionary: English Collocations',
        url: 'https://dictionary.cambridge.org/grammar/british-grammar/collocation',
        kind: 'article',
        channelOrSource: 'Cambridge Dictionary',
      },
    ],
    updatedAt: SEED_DATE,
  },
  {
    topic: 'Precision & Academic Register',
    summary: 'Calibrate formal lexical precision ("equivocal", "corroborate", "recondite", "curt") to audience and tone.',
    studyNotes:
      'Distinguish subtle connotation differences: "concise" is brief and clear, while "curt" is abruptly brief; "recondite" signals dense specialist prose.',
    links: [
      {
        title: 'British Council: Academic Vocabulary Practice',
        url: 'https://learnenglish.britishcouncil.org/vocabulary',
        kind: 'article',
        channelOrSource: 'British Council',
      },
    ],
    updatedAt: SEED_DATE,
  },
  {
    topic: 'Everyday Conversation',
    summary: 'Follow natural spoken cadence, past simple routines, and "used to" phrasing in everyday English.',
    studyNotes:
      'Listen for time anchors and repeated-habit markers ("used to", "when I was young") rather than translating word by word.',
    links: [
      {
        title: 'Talking about your childhood (Real Easy English)',
        url: 'https://www.youtube.com/watch?v=yHNOHXFbP78',
        kind: 'youtube',
        channelOrSource: 'BBC Learning English',
      },
    ],
    updatedAt: SEED_DATE,
  },
  {
    topic: 'Grammar Foundations',
    summary: 'Understand how English word order and core phrase patterns convey who performs and receives an action.',
    studyNotes:
      'English depends heavily on Subject-Verb-Object order to preserve clear meaning.',
    links: [
      {
        title: 'What is Grammar (in 5 minutes)',
        url: 'https://www.youtube.com/watch?v=eQxrdShOIk8',
        kind: 'youtube',
        channelOrSource: 'The English Class',
      },
    ],
    updatedAt: SEED_DATE,
  },
  {
    topic: 'Speaking Fluency & Mindset',
    summary: 'Build speaking confidence by treating mistakes as diagnostic feedback and lowering hesitation load.',
    studyNotes:
      'Consistent listening exposure and reviewing specific errors strengthens recall without test anxiety.',
    links: [
      {
        title: 'Scared to speak English? (6 Minute English)',
        url: 'https://www.youtube.com/watch?v=YAsDeXcYyTg',
        kind: 'youtube',
        channelOrSource: 'BBC Learning English',
      },
    ],
    updatedAt: SEED_DATE,
  },
  {
    topic: 'Cognitive Psychology',
    summary: 'Compare spaced retrieval practice against passive re-reading for durable exam recall.',
    studyNotes:
      'Active retrieval and re-testing logged mistakes creates stronger memory pathways than highlighting or rereading notes.',
    links: [
      {
        title: 'Scared to speak English? (6 Minute English)',
        url: 'https://www.youtube.com/watch?v=YAsDeXcYyTg',
        kind: 'youtube',
        channelOrSource: 'BBC Learning English',
      },
    ],
    updatedAt: SEED_DATE,
  },
  {
    topic: 'Historical Linguistics',
    summary: 'Trace how Old English, Anglo-Norman French, and Latin layers shape modern register pairs.',
    studyNotes:
      'Pairings such as ask / question / interrogate reflect historical borrowings that encode social distance and formality.',
    links: [
      {
        title: 'Why do we use "they" as a singular pronoun? (Arika Okrent)',
        url: 'https://www.youtube.com/watch?v=65I_1sgTMLE',
        kind: 'youtube',
        channelOrSource: 'TED-Ed',
      },
    ],
    updatedAt: SEED_DATE,
  },
];
