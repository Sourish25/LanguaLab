export type GrammarSectionTitle =
  | 'Tenses'
  | 'Subject-Verb Agreement'
  | 'Parts of Speech'
  | 'Articles & Determiners'
  | 'Sentences, Clauses & Reporting'
  | 'Punctuation';

export interface GrammarRuleCard {
  heading: string;
  principle: string;
  precisionExample: string;
  pitfallExample: string;
  note: string;
}

export interface GrammarSelfCheckItem {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  rationale: string;
}

export interface GrammarStudyGuide {
  section: GrammarSectionTitle;
  romanIndex: 'I' | 'II' | 'III' | 'IV' | 'V' | 'VI';
  tagline: string;
  readTime: string;
  thesis: string;
  editorialIntro: string[];
  rules: GrammarRuleCard[];
  notaBene: string[];
  selfCheck: GrammarSelfCheckItem[];
}

/**
 * Six editorial Grammar study guides strictly aligned to CLSL's 6 canonical
 * Grammar sections. Layout draws inspiration from Arts & Letters Daily's
 * multi-column broadsheet rhythm (Lead Essay, Rules, Nota Bene).
 */
export const GRAMMAR_STUDY_GUIDES: readonly GrammarStudyGuide[] = [
  {
    section: 'Tenses',
    romanIndex: 'I',
    tagline: 'Aligning time, completion, and continuity across clauses.',
    readTime: '4 min',
    thesis: 'English tense signals two distinct things at once: when an event occurs and whether the speaker frames it as ongoing, finished, or linked to another moment.',
    editorialIntro: [
      'Learners frequently treat verb tenses as a crowded list of twelve isolated labels. A cleaner mental model treats time (past, present, future) separately from aspect (simple fact, continuous process, perfect link).',
      'Whenever you choose a verb form inside an essay or report, ask one anchoring question: does this action simply happen, unfold across a window, or complete before a second reference point?',
    ],
    rules: [
      {
        heading: 'Present Perfect vs Past Simple',
        principle: 'Use past simple for finished, dated events; use present perfect when an earlier action still carries relevance or has no closed timestamp.',
        precisionExample: 'She has submitted three drafts this week. (Week is still open.)',
        pitfallExample: 'She has submitted the draft last Monday.',
        note: 'Explicit past markers like "yesterday," "in 2022," or "last Monday" require past simple.',
      },
      {
        heading: 'Past Perfect as Time Anchor',
        principle: 'When narrating two past events out of order, mark the earlier completed action with "had + past participle."',
        precisionExample: 'By the time the train arrived, the gates had closed.',
        pitfallExample: 'By the time the train arrived, the gates closed already.',
        note: 'Once sequence is clear ("after," "before"), simple past is often natural and concise.',
      },
      {
        heading: 'Stative Verbs Resist Continuous Form',
        principle: 'Verbs describing steady mental states, possession, or perception ("know," "own," "belong," "believe") rarely take "-ing."',
        precisionExample: 'I understand the policy now.',
        pitfallExample: 'I am understanding the policy now.',
        note: 'Some verbs shift meaning in "-ing": "I think it works" (opinion) vs "I am thinking about it" (process).',
      },
    ],
    notaBene: [
      'Keep tense sequence steady inside a single paragraph unless a deliberate time jump demands a shift.',
      'In time clauses starting with "when," "until," "as soon as," or "before," use present simple for future meaning: "Call me when she arrives," not "when she will arrive."',
      'Check past participles on irregular verbs ("written," "driven," "begun") in perfect and passive frames.',
    ],
    selfCheck: [
      {
        id: 'gr-t-1',
        prompt: 'Choose the most precise sentence for an event tied to a closed timestamp:',
        options: [
          'The committee has approved the plan yesterday.',
          'The committee approved the plan yesterday.',
          'The committee is approving the plan yesterday.',
          'The committee had been approving the plan yesterday.',
        ],
        correctIndex: 1,
        rationale: '"Yesterday" locks the action in a finished past time frame, requiring past simple.',
      },
      {
        id: 'gr-t-2',
        prompt: 'Complete accurately: "As soon as the data ______, we will publish the summary."',
        options: ['will arrive', 'arrived', 'arrives', 'is going to arrive'],
        correctIndex: 2,
        rationale: 'Future time clauses introduced by "as soon as" take present simple rather than "will."',
      },
    ],
  },
  {
    section: 'Subject-Verb Agreement',
    romanIndex: 'II',
    tagline: 'Matching verbs to the true grammatical subject despite distractions.',
    readTime: '4 min',
    thesis: 'Agreement errors rarely happen in short sentences; they creep in when long phrases, inverted word order, or collective nouns hide the real subject.',
    editorialIntro: [
      'Every finite verb answers to one core noun phrase, not whichever noun happens to sit closest to the verb. Stripping away prepositional phrases ("of the students," "along with the tools") exposes the true subject instantly.',
      'Master a handful of high-frequency traps (indefinite pronouns, "either/or," quantities) and agreement stops feeling like guesswork.',
    ],
    rules: [
      {
        heading: 'Ignore Intervening Phrases',
        principle: 'Words introduced by "of," "along with," "as well as," or "in addition to" do not multiply the subject.',
        precisionExample: 'The list of revised deadlines is on the desk.',
        pitfallExample: 'The list of revised deadlines are on the desk.',
        note: 'The grammatical head noun is "list" (singular), not "deadlines."',
      },
      {
        heading: 'Indefinite Pronouns',
        principle: '"Each," "everyone," "everybody," "neither," and "nobody" take singular verbs even when referring to a group.',
        precisionExample: 'Each of the proposals requires a short budget note.',
        pitfallExample: 'Each of the proposals require a short budget note.',
        note: 'Always check whether the subject begins with "each" or "every."',
      },
      {
        heading: 'Correlative Pairs (Neither...nor / Either...or)',
        principle: 'Match the verb to the noun closer to it.',
        precisionExample: 'Neither the mentor nor the interns were available.',
        pitfallExample: 'Neither the mentor nor the interns was available.',
        note: 'Placing the plural noun second usually sounds smoother in formal prose.',
      },
    ],
    notaBene: [
      '"The number of" is singular ("The number of applicants is rising"); "A number of" is plural ("A number of applicants are waiting").',
      'With "There is / There are," the real subject follows the verb: "There remain three open seats."',
      'Amounts of time, money, or distance treated as one unit take singular verbs: "Ten kilometers is a brisk walk."',
    ],
    selfCheck: [
      {
        id: 'gr-sva-1',
        prompt: 'Select the sentence with correct agreement:',
        options: [
          'The quality of the lab instruments vary widely.',
          'The quality of the lab instruments varies widely.',
          'The quality of the lab instruments are varying widely.',
          'The quality of the lab instruments have varied widely.',
        ],
        correctIndex: 1,
        rationale: 'The subject is singular "quality," unaffected by plural "instruments."',
      },
      {
        id: 'gr-sva-2',
        prompt: 'Choose the right verb: "A number of updates ______ queued for review."',
        options: ['is', 'was', 'has been', 'are'],
        correctIndex: 3,
        rationale: '"A number of" means "several" and pairs with a plural verb ("are").',
      },
    ],
  },
  {
    section: 'Parts of Speech',
    romanIndex: 'III',
    tagline: 'Precision across word classes, prepositions, pronouns, and modifiers.',
    readTime: '4 min',
    thesis: 'Meaning stays crisp when every word performs its rightful grammatical role without drifting into awkward word-form or preposition swaps.',
    editorialIntro: [
      'A single root can wear several grammatical coats: "decide" (verb), "decision" (noun), "decisive" (adjective), "decisively" (adverb). Choosing the wrong suffix blurs sentence architecture even when readers guess your intent.',
      'Equally important are small structural words (prepositions, gerunds, and pronouns) that quietly glue major nouns and verbs together.',
    ],
    rules: [
      {
        heading: 'Adjectives vs Adverbs',
        principle: 'Adjectives modify nouns and follow linking verbs ("seem," "look," "feel"); adverbs modify verbs, adjectives, or whole clauses.',
        precisionExample: 'She spoke calmly and sounded confident.',
        pitfallExample: 'She spoke calm and sounded confidently.',
        note: 'After "feel," use an adjective for state ("feel bad") and an adverb for physical action ("feel carefully").',
      },
      {
        heading: 'Pronoun Case Clarity',
        principle: 'Use subject pronouns ("I," "she," "they") for actors; object pronouns ("me," "her," "them") after verbs and prepositions.',
        precisionExample: 'The notice was addressed to Maya and me.',
        pitfallExample: 'The notice was addressed to Maya and I.',
        note: 'Test by dropping the other name: you would say "to me," never "to I."',
      },
      {
        heading: 'Gerunds After Prepositions',
        principle: 'Whenever a verb follows a preposition ("in," "on," "by," "instead of," "look forward to"), use the "-ing" gerund form.',
        precisionExample: 'I look forward to reviewing your draft.',
        pitfallExample: 'I look forward to review your draft.',
        note: 'In "look forward to," "to" is a preposition rather than part of an infinitive.',
      },
    ],
    notaBene: [
      'Differentiate "fewer" (countable nouns: fewer errors) from "less" (uncountable: less clutter).',
      'Watch word-form shifts between "affect" (verb: to influence) and "effect" (noun: result; or verb: to bring about).',
      'Keep comparative forms consistent: never stack "more" with "-er" ("more clearer").',
    ],
    selfCheck: [
      {
        id: 'gr-pos-1',
        prompt: 'Which option is grammatically accurate?',
        options: [
          'Between you and I, the brief needs editing.',
          'Between you and me, the brief needs editing.',
          'Between your and me, the brief needs editing.',
          'Between yourself and I, the brief needs editing.',
        ],
        correctIndex: 1,
        rationale: '"Between" is a preposition, so both pronouns require object case ("you and me").',
      },
      {
        id: 'gr-pos-2',
        prompt: 'Complete properly: "She succeeded by ______ consistently every morning."',
        options: ['practice', 'to practice', 'practicing', 'practiced'],
        correctIndex: 2,
        rationale: 'A verb following the preposition "by" takes the "-ing" gerund form.',
      },
    ],
  },
  {
    section: 'Articles & Determiners',
    romanIndex: 'IV',
    tagline: 'Signaling definiteness, specificity, and quantity cleanly.',
    readTime: '3 min',
    thesis: 'Small words like "a," "an," "the," and zero article carry major information about whether the listener already knows which exact thing you mean.',
    editorialIntro: [
      'Articles behave like pointers. "A / an" introduces one unspecific, countable item for the first time; "the" points toward an item already shared by context or uniquely identifiable; the zero article signals general plural or uncountable ideas.',
      'Choice between "a" and "an" depends strictly on the opening sound of the following word, never its spelling letter.',
    ],
    rules: [
      {
        heading: 'Sound Governs "a" vs "an"',
        principle: 'Listen to pronunciation: vowel sounds take "an"; consonant sounds take "a."',
        precisionExample: 'an honest answer; a university lecture; an MBA degree',
        pitfallExample: 'a honest answer; an university lecture; a MBA degree',
        note: '"University" starts with a /j/ consonant glide; "honest" starts with a silent "h."',
      },
      {
        heading: 'Specific vs General Reference',
        principle: 'Drop "the" when speaking about plural or uncountable concepts in general; add "the" when a phrase narrows them down.',
        precisionExample: 'Music helps concentration. / The music in that hall was loud.',
        pitfallExample: 'The music helps the concentration in general.',
        note: 'Ask: "Which one specifically?" If there is no specific answer, omit "the."',
      },
      {
        heading: 'Countable vs Uncountable Determiners',
        principle: 'Pair "many / several / a few" with plural count nouns; pair "much / a great deal of / a little" with uncountable nouns.',
        precisionExample: 'We gathered useful advice and several new suggestions.',
        pitfallExample: 'We gathered many useful advices and much suggestions.',
        note: 'Common uncountable nouns include "advice," "information," "equipment," "luggage," and "research."',
      },
    ],
    notaBene: [
      'Use "the" with unique landmarks, superlatives ("the fastest"), ordinals ("the first step"), and defined institutions ("the Reserve Bank").',
      'Omit articles before most meals, academic subjects, and languages ("study economics," "speak Tamil," "eat lunch").',
      '"Few" suggests scarcity ("almost none"), whereas "a few" signals a small positive amount.',
    ],
    selfCheck: [
      {
        id: 'gr-art-1',
        prompt: 'Pick the sentence with accurate articles:',
        options: [
          'She joined an European startup an hour ago.',
          'She joined a European startup an hour ago.',
          'She joined a European startup a hour ago.',
          'She joined an European startup a hour ago.',
        ],
        correctIndex: 1,
        rationale: '"European" opens with consonant sound /j/ ("a"), while "hour" opens with vowel sound ("an").',
      },
      {
        id: 'gr-art-2',
        prompt: 'Choose the best phrasing:',
        options: [
          'The lab ordered many new equipments.',
          'The lab ordered much new equipment.',
          'The lab ordered several new equipment.',
          'The lab ordered a few new equipment.',
        ],
        correctIndex: 1,
        rationale: '"Equipment" is uncountable, so it has no plural "-s" and pairs with "much."',
      },
    ],
  },
  {
    section: 'Sentences, Clauses & Reporting',
    romanIndex: 'V',
    tagline: 'Building crisp complex sentences, modifiers, conditionals, and indirect speech.',
    readTime: '5 min',
    thesis: 'Mature writing earns its authority from how clauses relate: subordinating minor context, anchoring modifiers, keeping parallel rhythm, and shifting tense cleanly in reported speech.',
    editorialIntro: [
      'Short simple sentences deliver punch, yet complex arguments require joining ideas transparently. Relative clauses add detail, conditionals weigh cause against possibility, and reported speech summarizes what others argued without clutter.',
      'Whenever a sentence feels tangled, find the single main clause first and verify that every attached modifier points straight at the noun it describes.',
    ],
    rules: [
      {
        heading: 'Eliminate Dangling Modifiers',
        principle: 'An opening participle phrase ("Walking home," "Reviewed carefully") must modify the very first subject after the comma.',
        precisionExample: 'Walking to the station, Rohan spotted the delayed bus.',
        pitfallExample: 'Walking to the station, the delayed bus came into view.',
        note: 'The bus cannot walk; always place the true actor immediately after the comma.',
      },
      {
        heading: 'Conditional Logic & Backshift',
        principle: 'First conditional (real future): "if + present, will." Second (unreal present): "if + past, would." Third (unreal past): "if + had done, would have done."',
        precisionExample: 'If they had checked the gauge, the leak would not have spread.',
        pitfallExample: 'If they would have checked the gauge, the leak did not spread.',
        note: 'Keep "would" out of the "if"-clause in standard formal conditionals.',
      },
      {
        heading: 'Reported Speech Shifts',
        principle: 'When the reporting verb is past ("said," "explained"), shift present tense backward, switch pronouns, and adjust time words ("tomorrow" -> "the next day").',
        precisionExample: 'She told us that she had finished the memo the day before.',
        pitfallExample: 'She told us that I finish the memo yesterday.',
        note: 'Reporting verbs followed by an object take "tell"; "say" does not take a bare personal object.',
      },
    ],
    notaBene: [
      'Parallel items in a list or comparison must share matching structure: "to read closely, to think skeptically, and to write plainly."',
      'Watch word order in embedded questions: "I asked where the archive was," never "where was the archive."',
      'Restrictive "that" clauses need no commas; non-restrictive "which" clauses take commas around bonus info.',
    ],
    selfCheck: [
      {
        id: 'gr-scr-1',
        prompt: 'Identify the sentence free from a dangling modifier:',
        options: [
          'Running late for class, the notebook slipped onto the floor.',
          'Running late for class, Arjun dropped his notebook on the floor.',
          'Running late for class, the hallway felt unusually crowded.',
          'Running late for class, breakfast stayed unfinished on the table.',
        ],
        correctIndex: 1,
        rationale: 'Arjun is the person running late, so placing "Arjun" directly after the comma anchors the modifier.',
      },
      {
        id: 'gr-scr-2',
        prompt: 'Choose the correct embedded question:',
        options: [
          'Could you explain why is the seminar postponed?',
          'Could you explain why the seminar is postponed?',
          'Could you explain why did the seminar postpone?',
          'Could you explain why the seminar postponed is?',
        ],
        correctIndex: 1,
        rationale: 'Embedded indirect questions keep statement word order (subject before verb).',
      },
    ],
  },
  {
    section: 'Punctuation',
    romanIndex: 'VI',
    tagline: 'Using commas, semicolons, colons, and apostrophes as traffic signals for meaning.',
    readTime: '4 min',
    thesis: 'Punctuation is not decoration added after drafting; it maps logical boundaries so readers parse complex prose correctly on the first pass.',
    editorialIntro: [
      'Punctuation errors force readers to backtrack and re-read. A missing comma can blur two clauses together, while a comma splice tries to make a weak comma carry the weight of a full stop.',
      'Once you learn four core marks (comma, semicolon, colon, apostrophe), almost every formal document reads smoothly without guesswork.',
    ],
    rules: [
      {
        heading: 'Cure Comma Splices',
        principle: 'Never join two complete independent clauses with only a comma; use a period, a semicolon, or a comma plus a coordinating conjunction ("and," "but," "so," "yet").',
        precisionExample: 'The session ran long; consequently, we moved Q&A to email.',
        pitfallExample: 'The session ran long, consequently we moved Q&A to email.',
        note: 'Conjunctive adverbs ("however," "therefore," "consequently") need a period or semicolon before them.',
      },
      {
        heading: 'Colons Introduce With Authority',
        principle: 'Place a complete independent clause before a colon when introducing a list, explanation, or punchline.',
        precisionExample: 'The report highlighted three priorities: speed, clarity, and safety.',
        pitfallExample: 'The report highlighted: speed, clarity, and safety.',
        note: 'Do not place a colon right after a bare verb ("is:", "includes:") or preposition.',
      },
      {
        heading: 'Apostrophes: Possession vs Contraction',
        principle: 'Never use an apostrophe to make a regular noun plural. Watch "its" (possessive) vs "it’s" (it is / it has).',
        precisionExample: 'The device lost its charge after five hours.',
        pitfallExample: 'The device lost it’s charge after five hour’s.',
        note: 'Possessive pronouns ("its," "yours," "theirs," "ours") never take apostrophes.',
      },
    ],
    notaBene: [
      'Set off non-essential appositives or parenthetical asides with paired commas: "Dr. Rao, our advisor, approved the outline."',
      'Use a hyphen in compound modifiers BEFORE a noun ("well-known author"), not after ("the author is well known").',
      'Place semicolons between complex list items that already contain internal commas (e.g., city, country pairs).',
    ],
    selfCheck: [
      {
        id: 'gr-punc-1',
        prompt: 'Which sentence correctly avoids a comma splice?',
        options: [
          'The lights flickered, however the presentation continued smoothly.',
          'The lights flickered; however, the presentation continued smoothly.',
          'The lights flickered however, the presentation continued smoothly.',
          'The lights flickered: however the presentation continued smoothly.',
        ],
        correctIndex: 1,
        rationale: 'A semicolon before "however" and a comma after it cleanly joins the two independent clauses.',
      },
      {
        id: 'gr-punc-2',
        prompt: 'Select the accurate apostrophe usage:',
        options: [
          'The campus expanded it’s library for all student’s.',
          'The campus expanded its library for all students.',
          'The campus expanded it’s library for all students.',
          'The campus expanded its library for all students’.',
        ],
        correctIndex: 1,
        rationale: '"Its" is possessive without an apostrophe, and plural "students" takes no apostrophe.',
      },
    ],
  },
];

export function getGrammarGuide(section: string): GrammarStudyGuide | null {
  return GRAMMAR_STUDY_GUIDES.find((g) => g.section === section) ?? null;
}
