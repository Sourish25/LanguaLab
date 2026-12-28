import type { WordOfTheDayEntry } from './wordOfTheDayPart1';

export type WordUsageContext = 'Academic' | 'News' | 'Workplace' | 'Everyday';

export interface WordUsageExample {
  context: WordUsageContext;
  sentence: string;
}

export interface WordOfTheDayUsage {
  sentences: string[];
  usageExamples: WordUsageExample[];
  application: string;
  promptToTry: string;
}

interface CustomUsageFrames {
  academic: string;
  secondaryContext: 'News' | 'Workplace';
  secondary: string;
}

const VERB_FRAMES: Record<string, CustomUsageFrames> = {
  abate: {
    academic: 'Researchers tracked whether the seasonal disturbance would abate before the spring survey.',
    secondaryContext: 'News',
    secondary: 'Forecasters expect heavy demand to abate once the holiday week closes.',
  },
  abhor: {
    academic: 'The treatise argues that principled societies abhor deception in public discourse.',
    secondaryContext: 'News',
    secondary: 'Consumer advocates say readers abhor hidden fees buried in fine print.',
  },
  abridge: {
    academic: 'Editors had to abridge the nineteenth-century chronicle so students could read it in one week.',
    secondaryContext: 'Workplace',
    secondary: 'Please abridge the executive appendix to two pages before the Friday briefing.',
  },
  abstain: {
    academic: 'Several faculty members chose to abstain from the motion until fuller data arrived.',
    secondaryContext: 'News',
    secondary: 'Two regional delegates opted to abstain during the late-evening vote.',
  },
  acclaim: {
    academic: 'Critics continue to acclaim the translation for preserving the rhythm of the original verse.',
    secondaryContext: 'News',
    secondary: 'Festival reviewers turned out to acclaim the debut documentary on opening night.',
  },
  adhere: {
    academic: 'Study participants were required to adhere to the posted timing protocol.',
    secondaryContext: 'Workplace',
    secondary: 'Project leads expect every vendor to adhere to the agreed delivery schedule.',
  },
  admonish: {
    academic: 'Early reviewers tend to admonish authors who draw broad claims from thin data.',
    secondaryContext: 'Workplace',
    secondary: 'The supervisor took care to admonish the analyst privately and constructively.',
  },
  alleviate: {
    academic: 'Targeted study guides helped alleviate test anxiety among first-year students.',
    secondaryContext: 'News',
    secondary: 'City planners added shuttle buses to alleviate weekday crowding at the terminal.',
  },
  ameliorate: {
    academic: 'Early nutrition programs can ameliorate long-term disparities in school readiness.',
    secondaryContext: 'News',
    secondary: 'New drainage channels are intended to ameliorate flooding across low-lying streets.',
  },
  ascertain: {
    academic: 'Historians compared three ship logs to ascertain the exact date of arrival.',
    secondaryContext: 'Workplace',
    secondary: 'Support engineers reviewed server timestamps to ascertain what triggered the outage.',
  },
  augment: {
    academic: 'Oral interviews augment archival records by capturing everyday perspectives.',
    secondaryContext: 'Workplace',
    secondary: 'We hired two part-time designers to augment the team ahead of the launch.',
  },
  bifurcate: {
    academic: 'The new tax rule may bifurcate the housing market into sharply separate price tiers.',
    secondaryContext: 'Workplace',
    secondary: 'Leadership chose to bifurcate the roadmap into core stability work and experimental features.',
  },
  bolster: {
    academic: 'Additional field trials helped bolster confidence in the early hypothesis.',
    secondaryContext: 'News',
    secondary: 'Stronger export numbers are expected to bolster regional manufacturing this quarter.',
  },
  cajole: {
    academic: 'In the novel, persuasive elders attempt to cajole reluctant heirs into agreement.',
    secondaryContext: 'Workplace',
    secondary: 'Rather than cajole the committee, she presented clear metrics and let them decide.',
  },
  capitulate: {
    academic: 'Historians debated why the council chose to capitulate rather than hold out longer.',
    secondaryContext: 'News',
    secondary: 'Analysts questioned whether negotiators would capitulate under mounting pressure.',
  },
  censure: {
    academic: 'The ethics panel voted to censure the researcher after confirming the citation lapse.',
    secondaryContext: 'News',
    secondary: 'Members moved to censure the official following the oversight report.',
  },
  cerebrate: {
    academic: 'Quiet seminar pauses gave students space to cerebrate before answering.',
    secondaryContext: 'Workplace',
    secondary: 'The team set aside an hour to cerebrate over the toughest design constraint.',
  },
  coalesce: {
    academic: 'Distinct theories began to coalesce into a single explanatory model by mid-decade.',
    secondaryContext: 'News',
    secondary: 'Local groups quickly began to coalesce around a shared transit proposal.',
  },
  collaborate: {
    academic: 'Two university labs decided to collaborate on the longitudinal language study.',
    secondaryContext: 'Workplace',
    secondary: 'Design and engineering agreed to collaborate closely ahead of the pilot release.',
  },
  concur: {
    academic: 'Independent reviewers largely seemed to concur with the study’s main finding.',
    secondaryContext: 'News',
    secondary: 'Economists broadly concur that clearer guidance calms volatile markets.',
  },
  condone: {
    academic: 'The syllabus makes clear that the department will not condone plagiarism of any kind.',
    secondaryContext: 'Workplace',
    secondary: 'Healthy teams refuse to condone rushed shortcuts that undermine trust.',
  },
  conflate: {
    academic: 'Careful readers resist the temptation to conflate correlation with direct causation.',
    secondaryContext: 'News',
    secondary: 'Commentators warned lawmakers not to conflate short-term inflation with structural decline.',
  },
  contemplate: {
    academic: 'The essay invites readers to contemplate how public memory evolves over generations.',
    secondaryContext: 'Workplace',
    secondary: 'The board paused to contemplate the long-term staffing cost of opening a second office.',
  },
  contend: {
    academic: 'Several scholars contend that early reading habits shape lifelong fluency.',
    secondaryContext: 'News',
    secondary: 'Residents contend that better lighting makes the station safer after dusk.',
  },
  converge: {
    academic: 'Multiple lines of evidence converge on the same conclusion in the final chapter.',
    secondaryContext: 'Workplace',
    secondary: 'Feedback from three pilot teams helped discussions converge on one clear plan.',
  },
  corroborate: {
    academic: 'Excavation finds later helped corroborate accounts preserved in medieval letters.',
    secondaryContext: 'News',
    secondary: 'Two independent witnesses stepped forward to corroborate the driver’s timeline.',
  },
  culminate: {
    academic: 'Months of fieldwork will culminate in a public symposium next spring.',
    secondaryContext: 'News',
    secondary: 'Regional talks are set to culminate in a formal agreement on Friday.',
  },
  cultivate: {
    academic: 'Seminar courses aim to cultivate patient close reading across unfamiliar genres.',
    secondaryContext: 'Workplace',
    secondary: 'Strong mentors cultivate psychological safety so newer colleagues speak up early.',
  },
  curate: {
    academic: 'Archivists curate primary pamphlets to trace shifting debates over public education.',
    secondaryContext: 'Workplace',
    secondary: 'The editorial desk works each month to curate a focused reading list for subscribers.',
  },
  decipher: {
    academic: 'Paleographers spent months working to decipher the faded margin annotations.',
    secondaryContext: 'Workplace',
    secondary: 'New hires sometimes struggle to decipher internal acronyms during their first week.',
  },
  decry: {
    academic: 'Reformers used pamphlets to decry unsafe factory conditions across industrial towns.',
    secondaryContext: 'News',
    secondary: 'Community groups gathered to decry the proposed cuts to evening library hours.',
  },
  delineate: {
    academic: 'The opening chapter seeks to delineate the boundaries between syntax and semantics.',
    secondaryContext: 'Workplace',
    secondary: 'We should delineate clear ownership for each deliverable before kickoff.',
  },
  demur: {
    academic: 'One panelist felt compelled to demur when the evidence relied on a small sample.',
    secondaryContext: 'Workplace',
    secondary: 'Although the group nodded along, a senior editor chose to demur on the headline.',
  },
  demystify: {
    academic: 'Worked examples help demystify statistical tests for first-year humanities majors.',
    secondaryContext: 'Workplace',
    secondary: 'The onboarding guide aims to demystify how cross-team reviews are scheduled.',
  },
  denounce: {
    academic: 'Civil society essays often denounce policies that silence dissenting voices.',
    secondaryContext: 'News',
    secondary: 'Civic leaders gathered to denounce the vandalism at the community library.',
  },
  depict: {
    academic: 'Early travelogues often depict coastal ports through an exaggerated romantic lens.',
    secondaryContext: 'News',
    secondary: 'Satellite maps depict a sharp rebound in reservoir levels after winter storms.',
  },
  deprecate: {
    academic: 'Stylists generally deprecate vague filler phrases that weaken analytical prose.',
    secondaryContext: 'Workplace',
    secondary: 'Engineering announced plans to deprecate the legacy export format next quarter.',
  },
  deride: {
    academic: 'Constructive debate refuses to deride opposing viewpoints before examining them.',
    secondaryContext: 'News',
    secondary: 'Commentators were quick to deride the forecast after fresh data contradicted it.',
  },
  discern: {
    academic: 'Close reading trains students to discern subtle irony beneath a neutral surface.',
    secondaryContext: 'Workplace',
    secondary: 'Quarterly interviews help product leads discern which requests reflect urgent needs.',
  },
  disseminate: {
    academic: 'Open-access journals disseminate peer-reviewed findings to readers worldwide.',
    secondaryContext: 'News',
    secondary: 'Health agencies moved quickly to disseminate updated guidance in three languages.',
  },
  distill: {
    academic: 'An effective abstract manages to distill a long thesis into one clear paragraph.',
    secondaryContext: 'Workplace',
    secondary: 'After the workshop, she took an hour to distill twenty pages of feedback into four themes.',
  },
  edify: {
    academic: 'Classical fables were written both to entertain young readers and to edify their judgment.',
    secondaryContext: 'News',
    secondary: 'The museum’s evening lecture series continues to edify curious neighbors of all ages.',
  },
  elicit: {
    academic: 'Open-ended questions elicit richer responses than narrow yes-or-no prompts.',
    secondaryContext: 'Workplace',
    secondary: 'The prototype walkthrough was designed to elicit candid feedback from frequent users.',
  },
  elucidate: {
    academic: 'Clear diagrams can elucidate complex biochemical pathways far faster than prose alone.',
    secondaryContext: 'News',
    secondary: 'Officials scheduled a briefing to elucidate how the new zoning rules will take effect.',
  },
  embark: {
    academic: 'The cohort prepared to embark on a semester-long research seminar.',
    secondaryContext: 'Workplace',
    secondary: 'Next quarter, the division will embark on a comprehensive onboarding redesign.',
  },
  embellish: {
    academic: 'Careful historians resist the urge to embellish sparse records with invented dialogue.',
    secondaryContext: 'News',
    secondary: 'Auditors noted that the brochure appeared to embellish projected ridership figures.',
  },
  emulate: {
    academic: 'Apprentice writers often emulate the pacing of classic essayists while finding their voice.',
    secondaryContext: 'Workplace',
    secondary: 'New managers look to emulate leaders who listen carefully before speaking.',
  },
  enervate: {
    academic: 'Long stretches of passive lecturing tend to enervate student attention by mid-hour.',
    secondaryContext: 'Workplace',
    secondary: 'Constant status meetings can enervate even the most motivated project teams.',
  },
  engender: {
    academic: 'Transparent grading rubrics engender stronger trust between instructors and students.',
    secondaryContext: 'News',
    secondary: 'Extended delays could engender frustration among daily commuters.',
  },
  enlighten: {
    academic: 'Primary letters often enlighten modern readers about debates left out of textbooks.',
    secondaryContext: 'Workplace',
    secondary: 'A brief postmortem can enlighten the whole organization without assigning blame.',
  },
  eradicate: {
    academic: 'Public health campaigns worked for decades to eradicate preventable waterborne illness.',
    secondaryContext: 'News',
    secondary: 'Conservation crews are coordinating locally to eradicate invasive weeds along the riverbank.',
  },
  eschew: {
    academic: 'Disciplined journalists eschew sensational phrasing in favor of verifiable facts.',
    secondaryContext: 'Workplace',
    secondary: 'Our style guide asks writers to eschew jargon when plain wording works just as well.',
  },
  exacerbate: {
    academic: 'Poor sleep habits can exacerbate lapses in short-term memory before exams.',
    secondaryContext: 'News',
    secondary: 'Dry afternoon winds threaten to exacerbate smoke across the northern valley.',
  },
  exonerate: {
    academic: 'Archival letters later helped exonerate the scientist from early blame.',
    secondaryContext: 'News',
    secondary: 'Auditors released findings expected to exonerate the regional office.',
  },
  expedite: {
    academic: 'Digital cataloging allowed librarians to expedite interlibrary loan requests.',
    secondaryContext: 'Workplace',
    secondary: 'Using a standard checklist will expedite final sign-off before publication.',
  },
  extol: {
    academic: 'The anthology introductions extol the discipline of careful revision.',
    secondaryContext: 'News',
    secondary: 'Education advocates continue to extol the value of neighborhood libraries.',
  },
  facilitate: {
    academic: 'Structured peer review workshops facilitate deeper revision across draft stages.',
    secondaryContext: 'Workplace',
    secondary: 'A neutral moderator will facilitate the retrospective so every voice is heard.',
  },
  fathom: {
    academic: 'First-time readers sometimes struggle to fathom the narrator’s shifting reliability.',
    secondaryContext: 'News',
    secondary: 'Residents found it difficult to fathom how the repair estimate doubled overnight.',
  },
  flourish: {
    academic: 'Young writers flourish in workshops that pair candid feedback with steady practice.',
    secondaryContext: 'News',
    secondary: 'Small neighborhood bookstores continue to flourish when they host live events.',
  },
  fluctuate: {
    academic: 'Measured scores tend to fluctuate slightly between morning and evening sessions.',
    secondaryContext: 'News',
    secondary: 'Energy prices often fluctuate during seasonal shifts in supply.',
  },
  foster: {
    academic: 'Small discussion groups foster closer listening and sharper counterarguments.',
    secondaryContext: 'Workplace',
    secondary: 'Shared sprint demos foster alignment across engineering and customer support.',
  },
  galvanize: {
    academic: 'The keynote speech helped galvanize students to launch an oral history archive.',
    secondaryContext: 'News',
    secondary: 'Recent storm damage moved residents to galvanize support for stronger seawalls.',
  },
  hinder: {
    academic: 'Unreliable citations hinder readers who try to verify an author’s original sources.',
    secondaryContext: 'Workplace',
    secondary: 'Unclear approval steps hinder the team from shipping routine documentation updates.',
  },
  hone: {
    academic: 'Daily translation exercises help learners hone sensitivity to idiom and register.',
    secondaryContext: 'Workplace',
    secondary: 'Practice pitches let founders hone their explanation before meeting new partners.',
  },
  illuminate: {
    academic: 'Microscopic imaging helped illuminate structural details invisible to earlier tools.',
    secondaryContext: 'News',
    secondary: 'Newly released budget tables illuminate where the largest municipal savings occurred.',
  },
  illustrate: {
    academic: 'Two brief case studies illustrate how incentives shape classroom participation.',
    secondaryContext: 'Workplace',
    secondary: 'Simple before-and-after charts illustrate the latency drop far better than raw logs.',
  },
  immerse: {
    academic: 'Summer field schools immerse students in archival research for six focused weeks.',
    secondaryContext: 'Workplace',
    secondary: 'Shadowing customer calls lets designers immerse themselves in real workflows.',
  },
  impede: {
    academic: 'Heavy background noise can impede reading comprehension during timed assessments.',
    secondaryContext: 'News',
    secondary: 'Icy crosswinds may impede ferry service through early Tuesday morning.',
  },
  infer: {
    academic: 'From the letter’s tone, historians infer that the truce remained fragile.',
    secondaryContext: 'Workplace',
    secondary: 'Analysts should avoid trying to infer demand trends from a single holiday weekend.',
  },
  inundate: {
    academic: 'During finals week, student questions often inundate the writing center inbox.',
    secondaryContext: 'News',
    secondary: 'Heavy monsoon rains threatened to inundate low-lying farmland along the delta.',
  },
  juxtapose: {
    academic: 'The documentary chooses to juxtapose archival speeches with quiet street scenes.',
    secondaryContext: 'Workplace',
    secondary: 'Side-by-side slides juxtapose projected savings with actual maintenance costs.',
  },
  lament: {
    academic: 'Nineteenth-century essayists often lament the vanishing craft of handwritten letters.',
    secondaryContext: 'News',
    secondary: 'Commuters continue to lament the loss of the direct express train.',
  },
  languish: {
    academic: 'Unrevised drafts often languish in folders when students lack clear milestones.',
    secondaryContext: 'News',
    secondary: 'The bill continued to languish in committee after debate stalled.',
  },
  meander: {
    academic: 'Essays lose persuasive force when paragraphs meander away from the thesis.',
    secondaryContext: 'News',
    secondary: 'The riverside trail will meander through newly restored wetlands.',
  },
  mediate: {
    academic: 'Faculty advisors occasionally mediate disputes over shared laboratory resources.',
    secondaryContext: 'News',
    secondary: 'Regional envoys arrived Tuesday to mediate the stalled water-rights talks.',
  },
  mitigate: {
    academic: 'Blind peer review helps mitigate subtle bias in manuscript evaluation.',
    secondaryContext: 'Workplace',
    secondary: 'Staged rollouts mitigate risk by catching regressions before everyone updates.',
  },
  mollify: {
    academic: 'The essay notes how small concessions can mollify skeptical critics during reform.',
    secondaryContext: 'Workplace',
    secondary: 'A clear apology and revised deadline helped mollify frustrated clients.',
  },
  navigate: {
    academic: 'First-year students learn to navigate primary databases alongside textbook chapters.',
    secondaryContext: 'Workplace',
    secondary: 'Strong leads navigate shifting priorities calmly without rattling the team.',
  },
  nurture: {
    academic: 'Long-term mentorship helps nurture independent inquiry beyond the syllabus.',
    secondaryContext: 'Workplace',
    secondary: 'Consistent follow-up helps nurture durable partnerships with local schools.',
  },
  obfuscate: {
    academic: 'Overloaded jargon tends to obfuscate simple claims rather than clarify them.',
    secondaryContext: 'News',
    secondary: 'Watchdogs accused the filing of using footnotes to obfuscate key liabilities.',
  },
  persevere: {
    academic: 'Learners who persevere through difficult texts build stronger reading stamina.',
    secondaryContext: 'Workplace',
    secondary: 'Teams that persevere through early bugs ship more dependable products.',
  },
  placate: {
    academic: 'Mediators rarely rely on vague promises to placate deeply divided groups.',
    secondaryContext: 'Workplace',
    secondary: 'Transparent timelines did more to placate stakeholders than rushed updates.',
  },
  polarize: {
    academic: 'Broad generalizations often polarize seminars instead of inviting nuanced exchange.',
    secondaryContext: 'News',
    secondary: 'The late-stage zoning amendment appeared to polarize residents across adjacent blocks.',
  },
  precipitate: {
    academic: 'A sudden shift in supply can precipitate rapid changes across connected ecosystems.',
    secondaryContext: 'News',
    secondary: 'Economists warned that an abrupt rate hike could precipitate slower hiring.',
  },
  preclude: {
    academic: 'Small sample sizes preclude sweeping generalizations about the wider population.',
    secondaryContext: 'Workplace',
    secondary: 'Tight security rules preclude storing customer exports on personal drives.',
  },
  quell: {
    academic: 'Clear experimental replications helped quell doubts surrounding the initial report.',
    secondaryContext: 'News',
    secondary: 'The spokesperson held an early briefing to quell rumors of a station closure.',
  },
  rebut: {
    academic: 'Strong essays rebut opposing claims with evidence rather than dismissal.',
    secondaryContext: 'News',
    secondary: 'Company engineers published benchmark tests to rebut the reliability criticism.',
  },
  reconcile: {
    academic: 'The monograph tries to reconcile competing chronologies of the early kingdom.',
    secondaryContext: 'Workplace',
    secondary: 'Finance asked both regions to reconcile their travel totals before month-end.',
  },
  refute: {
    academic: 'Subsequent telescope readings helped refute the earlier orbital estimate.',
    secondaryContext: 'News',
    secondary: 'Hospital records appeared to refute claims made in the viral clip.',
  },
  reiterate: {
    academic: 'The conclusion should reiterate the central argument without copying earlier lines.',
    secondaryContext: 'Workplace',
    secondary: 'At the start of the call, she paused to reiterate the release goals.',
  },
  relegate: {
    academic: 'Readers should not relegate footnotes to afterthoughts when tracking sources.',
    secondaryContext: 'News',
    secondary: 'Budget constraints may relegate the rail expansion to a later decade.',
  },
  relinquish: {
    academic: 'True scholarly rigor asks researchers to relinquish theories disproved by data.',
    secondaryContext: 'Workplace',
    secondary: 'Founders often learn when to relinquish daily tasks to trusted team leads.',
  },
  reminisce: {
    academic: 'Oral history interviews invite elders to reminisce about everyday neighborhood life.',
    secondaryContext: 'Workplace',
    secondary: 'At the anniversary gathering, colleagues paused to reminisce about the first launch.',
  },
  repudiate: {
    academic: 'Modern historians repudiate the colonial bias embedded in nineteenth-century maps.',
    secondaryContext: 'News',
    secondary: 'The board issued a statement to repudiate the misleading advertisement.',
  },
  revere: {
    academic: 'Generations of readers revere the dictionary for its precision and clarity.',
    secondaryContext: 'News',
    secondary: 'Local residents still revere the century-old reading room on Market Street.',
  },
  ruminate: {
    academic: 'Reflective journals prompt students to ruminate on feedback before rewriting.',
    secondaryContext: 'Workplace',
    secondary: 'She asked the team to ruminate on both options overnight before deciding.',
  },
  scrutinize: {
    academic: 'Referees scrutinize every methodology section for hidden confounding variables.',
    secondaryContext: 'News',
    secondary: 'Regulators plan to scrutinize the merger for its effect on local ticket prices.',
  },
  spark: {
    academic: 'A surprising contradiction in primary texts can spark lively seminar debate.',
    secondaryContext: 'Workplace',
    secondary: 'Short design critiques often spark practical simplifications before coding begins.',
  },
  strive: {
    academic: 'Effective researchers strive for clarity without flattening complex evidence.',
    secondaryContext: 'Workplace',
    secondary: 'Our customer team will strive to resolve open tickets within one business day.',
  },
  substantiate: {
    academic: 'Footnotes exist to substantiate factual claims drawn from external sources.',
    secondaryContext: 'News',
    secondary: 'Investigators asked for receipts to substantiate the reported travel expenses.',
  },
  supplant: {
    academic: 'Digital archives expand access without needing to supplant physical reading rooms.',
    secondaryContext: 'News',
    secondary: 'Electric streetcars may eventually supplant aging diesel buses along the corridor.',
  },
  synthesize: {
    academic: 'Literature reviews synthesize competing studies into a coherent map of the field.',
    secondaryContext: 'Workplace',
    secondary: 'The summary deck will synthesize customer interviews from all four regions.',
  },
  truncate: {
    academic: 'Formatting limits forced the author to truncate several long historical quotations.',
    secondaryContext: 'Workplace',
    secondary: 'Keep table headings concise so narrow mobile views do not truncate key labels.',
  },
  undermine: {
    academic: 'Selective omission of counterexamples can quickly undermine an otherwise sharp thesis.',
    secondaryContext: 'News',
    secondary: 'Unexplained delays can quickly undermine public trust in the transit agency.',
  },
  unfurl: {
    academic: 'The monograph lets its central argument unfurl patiently across five chapters.',
    secondaryContext: 'News',
    secondary: 'Volunteers gathered on the plaza to unfurl a banner marking the centennial.',
  },
  uplift: {
    academic: 'Community reading circles can uplift reluctant learners through shared encouragement.',
    secondaryContext: 'News',
    secondary: 'Neighborhood grants aim to uplift small theaters affected by rising rents.',
  },
  usurp: {
    academic: 'The essay traces how emergency decrees can usurp ordinary legislative checks.',
    secondaryContext: 'News',
    secondary: 'Council members pledged not to let unelected panels usurp local oversight.',
  },
  vacillate: {
    academic: 'Witness accounts sometimes vacillate when events unfold quickly.',
    secondaryContext: 'News',
    secondary: 'Lawmakers appeared to vacillate between two competing budget timelines.',
  },
  venerate: {
    academic: 'Classical scholars venerate primary manuscripts as irreplaceable records.',
    secondaryContext: 'News',
    secondary: 'Communities across the city gather each year to venerate their founding teachers.',
  },
  venture: {
    academic: 'The essay encourages readers to venture beyond familiar sources when testing ideas.',
    secondaryContext: 'Workplace',
    secondary: 'A small pilot lets the team venture into a new format with manageable risk.',
  },
  vex: {
    academic: 'Subtle ambiguities in translation continue to vex careful linguists.',
    secondaryContext: 'News',
    secondary: 'Supply bottlenecks continue to vex regional manufacturers heading into winter.',
  },
  vindicate: {
    academic: 'Newly digitized weather logs helped vindicate the early coastal hypothesis.',
    secondaryContext: 'News',
    secondary: 'Independent testing appeared to vindicate the engineers who paused the launch.',
  },
  wane: {
    academic: 'Initial enthusiasm can wane unless practice routines remain varied.',
    secondaryContext: 'News',
    secondary: 'Support for the older plan began to wane as fresher proposals surfaced.',
  },
  whet: {
    academic: 'Short introductory puzzles help whet curiosity before formal theory begins.',
    secondaryContext: 'News',
    secondary: 'The preview exhibition is meant to whet public interest ahead of the museum reopening.',
  },
  yearn: {
    academic: 'Characters in the novel yearn for belonging in a rapidly changing city.',
    secondaryContext: 'News',
    secondary: 'Commuters increasingly yearn for dependable, predictable morning trains.',
  },
};

const NOUN_FRAMES: Record<string, CustomUsageFrames> = {
  aberration: {
    academic: 'Statisticians checked whether the sudden spike was a genuine trend or an isolated aberration.',
    secondaryContext: 'News',
    secondary: 'Meteorologists described the unseasonably warm weekend as a brief aberration.',
  },
  aggregate: {
    academic: 'Regional averages can hide sharp variation buried inside the national aggregate.',
    secondaryContext: 'Workplace',
    secondary: 'In the aggregate, small latency savings trimmed nearly two seconds off page load.',
  },
  allegory: {
    academic: 'Students read the short fable as a political allegory about unchecked authority.',
    secondaryContext: 'News',
    secondary: 'Reviewers praised the animated film as a gentle allegory on urban isolation.',
  },
  anachronism: {
    academic: 'Historians flagged the wristwatch in the period drama as an obvious anachronism.',
    secondaryContext: 'News',
    secondary: 'Critics argued that paper punch cards had become an expensive anachronism.',
  },
  apex: {
    academic: 'At the apex of the arch, a single keystone locks both sides into balance.',
    secondaryContext: 'News',
    secondary: 'Attendance reached its apex on the final afternoon of the book festival.',
  },
  axiom: {
    academic: 'Euclidean geometry rests on the principle that a self-evident axiom requires no further proof.',
    secondaryContext: 'Workplace',
    secondary: 'Clear writing beats clever phrasing has become an axiom in our editorial handbook.',
  },
  bedrock: {
    academic: 'Verifiable sourcing remains the bedrock of credible historical scholarship.',
    secondaryContext: 'Workplace',
    secondary: 'Honest postmortems are the bedrock of a reliable engineering culture.',
  },
  cacophony: {
    academic: 'The opening passage captures the city’s morning cacophony of bells, carts, and vendors.',
    secondaryContext: 'News',
    secondary: 'Commuters stepped off the train into a cacophony of horns and construction drills.',
  },
  catalyst: {
    academic: 'In chemistry and history alike, a minor event can act as a catalyst for sweeping change.',
    secondaryContext: 'News',
    secondary: 'The new rail stop became a catalyst for small shops along the avenue.',
  },
  chronicle: {
    academic: 'The abbey chronicle records droughts, harvests, and comet sightings year by year.',
    secondaryContext: 'News',
    secondary: 'Her reporting offers a lucid chronicle of the neighborhood’s transformation.',
  },
  conduit: {
    academic: 'Merchant letters served as a vital conduit for ideas between distant port cities.',
    secondaryContext: 'Workplace',
    secondary: 'Product liaisons act as a conduit between customer support and engineering.',
  },
  confluence: {
    academic: 'The settlement grew near the confluence of two navigable trade rivers.',
    secondaryContext: 'News',
    secondary: 'A confluence of cold air and lake moisture triggered heavy overnight snow.',
  },
  conjecture: {
    academic: 'Without primary records, the proposed timeline remains thoughtful conjecture rather than proof.',
    secondaryContext: 'News',
    secondary: 'Officials urged patience and avoided premature conjecture while the review continued.',
  },
  connoisseur: {
    academic: 'Even without formal titles, a patient connoisseur notices subtle shifts in brush technique.',
    secondaryContext: 'News',
    secondary: 'The small vinyl shop draws every jazz connoisseur within three counties.',
  },
  conundrum: {
    academic: 'Balancing privacy with open science presents a lasting ethical conundrum.',
    secondaryContext: 'Workplace',
    secondary: 'Fast shipping on bulky items remains a costly logistics conundrum.',
  },
  corollary: {
    academic: 'Stronger listening habits bring an immediate corollary: fewer repeated misunderstandings.',
    secondaryContext: 'News',
    secondary: 'Higher ridership carried a welcome corollary of quieter side streets.',
  },
  criterion: {
    academic: 'Reproducibility serves as a central criterion when evaluating empirical findings.',
    secondaryContext: 'Workplace',
    secondary: 'Clarity on mobile screens is our first criterion before approving any layout.',
  },
  dearth: {
    academic: 'Early chapters suffered from a dearth of firsthand testimony from local residents.',
    secondaryContext: 'News',
    secondary: 'Small clinics cited a dearth of affordable lab equipment in rural districts.',
  },
  debacle: {
    academic: 'Historians studied the expedition as a textbook debacle caused by overconfidence.',
    secondaryContext: 'News',
    secondary: 'After the ticketing debacle, organizers pledged automatic refunds for affected fans.',
  },
  deterrent: {
    academic: 'Clear attribution policies act as a deterrent against careless copy-pasting.',
    secondaryContext: 'News',
    secondary: 'Improved street lighting has proved an effective deterrent to evening thefts.',
  },
  dichotomy: {
    academic: 'The essay challenges the false dichotomy between rigorous analysis and engaging prose.',
    secondaryContext: 'Workplace',
    secondary: 'Speed versus quality is often a false dichotomy when teams cut unnecessary scope.',
  },
  doyen: {
    academic: 'As the doyen of comparative literature, she mentored three decades of translators.',
    secondaryContext: 'News',
    secondary: 'Colleagues celebrated the retiring conductor as the undisputed doyen of chamber music.',
  },
  enigma: {
    academic: 'The undeciphered script remained a stubborn enigma for over a century.',
    secondaryContext: 'News',
    secondary: 'Why the migratory birds shifted routes early remains an enigma to biologists.',
  },
  epoch: {
    academic: 'The printing press ushered in a new epoch of widespread literacy across Europe.',
    secondaryContext: 'News',
    secondary: 'Urban planners say electric transit marks a distinct epoch in city design.',
  },
  eulogy: {
    academic: 'Classical rhetoricians studied the eulogy as a delicate balance of memory and praise.',
    secondaryContext: 'News',
    secondary: 'Her moving eulogy drew quiet laughter as well as tears from former students.',
  },
  euphemism: {
    academic: 'Corporate memos often substitute a soft euphemism for plain accounts of layoffs.',
    secondaryContext: 'News',
    secondary: 'Critics called "revenue enhancement" a transparent euphemism for a fee hike.',
  },
  exemplar: {
    academic: 'Her annotated bibliography stands as an exemplar of disciplined archival method.',
    secondaryContext: 'Workplace',
    secondary: 'The updated handbook serves as an exemplar for clear, jargon-free documentation.',
  },
  glimmer: {
    academic: 'Late letters offer a faint glimmer of optimism during an otherwise bleak winter.',
    secondaryContext: 'News',
    secondary: 'Fresh hiring in construction provided a glimmer of recovery for the district.',
  },
  harbinger: {
    academic: 'Falling grain yields often served as an early harbinger of political unrest.',
    secondaryContext: 'News',
    secondary: 'Returning songbirds are widely welcomed as a harbinger of spring.',
  },
  heretic: {
    academic: 'In its own day, the heliocentric claim was dismissed as the work of a heretic.',
    secondaryContext: 'News',
    secondary: 'Inside the industry, he was seen as a heretic for questioning annual product cycles.',
  },
  hierarchy: {
    academic: 'Anthropologists mapped how kinship rules shaped the village’s social hierarchy.',
    secondaryContext: 'Workplace',
    secondary: 'A flatter hierarchy helped front-line staff flag safety concerns immediately.',
  },
  horizon: {
    academic: 'Exposure to translated literature broadens a student’s intellectual horizon.',
    secondaryContext: 'Workplace',
    secondary: 'We scheduled the migration with a six-month planning horizon.',
  },
  iconoclast: {
    academic: 'The sculptor earned fame as an iconoclast who rejected polished academic forms.',
    secondaryContext: 'News',
    secondary: 'Readers admired the columnist as an iconoclast willing to question sacred cows.',
  },
  idiom: {
    academic: 'Translators take special care when a regional idiom resists word-for-word rendering.',
    secondaryContext: 'Workplace',
    secondary: 'Avoid obscure sports idioms in manuals meant for an international readership.',
  },
  idiosyncrasy: {
    academic: 'Biographers often note an author’s harmless idiosyncrasy alongside major works.',
    secondaryContext: 'Workplace',
    secondary: 'Sketching diagrams on green index cards was simply the architect’s idiosyncrasy.',
  },
  keystone: {
    academic: 'Mutual trust forms the keystone of long-running civic institutions.',
    secondaryContext: 'News',
    secondary: 'Affordable bus passes remain the keystone of the city’s commuter plan.',
  },
  labyrinth: {
    academic: 'First-time visitors quickly lose their bearings inside the archive’s labyrinth of stacks.',
    secondaryContext: 'News',
    secondary: 'Applicants complained about navigating a labyrinth of overlapping permit forms.',
  },
  lexicon: {
    academic: 'Each scientific revolution adds fresh terminology to the everyday lexicon.',
    secondaryContext: 'Workplace',
    secondary: 'Shared definitions keep our design lexicon consistent across every product team.',
  },
  lodestar: {
    academic: 'Empirical verification remains the lodestar of experimental inquiry.',
    secondaryContext: 'Workplace',
    secondary: 'Accessibility serves as a practical lodestar for every release review.',
  },
  maverick: {
    academic: 'The biologist was a quiet maverick who pursued hypotheses colleagues ignored.',
    secondaryContext: 'News',
    secondary: 'Analysts described the independent governor as a fiscal maverick.',
  },
  memento: {
    academic: 'The museum preserves a brass compass as a memento of the polar voyage.',
    secondaryContext: 'News',
    secondary: 'Visitors left the restored depot carrying a printed ticket stub as a memento.',
  },
  mentor: {
    academic: 'A generous mentor teaches students how to frame sharper questions, not just answer them.',
    secondaryContext: 'Workplace',
    secondary: 'Every new engineer is paired with a mentor during their first sixty days.',
  },
  metamorphosis: {
    academic: 'The novel traces a quiet metamorphosis from self-doubt to steady resolve.',
    secondaryContext: 'News',
    secondary: 'The former warehouse completed its metamorphosis into a public reading room.',
  },
  mosaic: {
    academic: 'The anthology reads like a rich mosaic of regional voices and dialects.',
    secondaryContext: 'News',
    secondary: 'Market stalls formed a lively mosaic of local growers, bakers, and weavers.',
  },
  myriad: {
    academic: 'Linguists catalog a myriad of subtle shifts in everyday spoken grammar.',
    secondaryContext: 'News',
    secondary: 'Small businesses face a myriad of seasonal staffing challenges.',
  },
  nadir: {
    academic: 'Trade volumes hit their nadir during the second winter of the embargo.',
    secondaryContext: 'News',
    secondary: 'Public confidence reached a nadir just before the independent audit began.',
  },
  odyssey: {
    academic: 'The memoir recounts a decade-long odyssey through three unfamiliar languages.',
    secondaryContext: 'News',
    secondary: 'Restoring the century-old ferry became a four-year odyssey for volunteers.',
  },
  orator: {
    academic: 'Classical education trained each citizen to speak clearly as a civic orator.',
    secondaryContext: 'News',
    secondary: 'The young mayor proved a poised orator who held the packed hall’s attention.',
  },
  panacea: {
    academic: 'Scholars caution against treating any single test metric as a panacea.',
    secondaryContext: 'News',
    secondary: 'Planners stressed that bike lanes help traffic but are no panacea on their own.',
  },
  panorama: {
    academic: 'The opening chapter sweeps across a wide panorama of nineteenth-century print culture.',
    secondaryContext: 'News',
    secondary: 'From the ridge trail, hikers enjoyed a clear panorama of the entire bay.',
  },
  paradigm: {
    academic: 'Plate tectonics established a new paradigm across modern geology.',
    secondaryContext: 'Workplace',
    secondary: 'Asynchronous docs created a healthier paradigm for distributed teams.',
  },
  paradox: {
    academic: 'Economists often study the paradox of choice in crowded consumer markets.',
    secondaryContext: 'News',
    secondary: 'Officials noted a curious paradox: wider roads sometimes invite heavier congestion.',
  },
  paragon: {
    academic: 'Editors cite the compact dictionary as a paragon of clear, economical definition.',
    secondaryContext: 'News',
    secondary: 'The coastal town has become a paragon of low-energy municipal lighting.',
  },
  paucity: {
    academic: 'A paucity of surviving letters leaves the poet’s early twenties largely undocumented.',
    secondaryContext: 'News',
    secondary: 'Auditors flagged a paucity of backup documentation for the vendor contract.',
  },
  periphery: {
    academic: 'Excavations near the city’s periphery revealed workshops left off official maps.',
    secondaryContext: 'News',
    secondary: 'Storm clouds gathered along the western periphery before moving inland.',
  },
  pinnacle: {
    academic: 'The handbook is widely regarded as the pinnacle of mid-century cartography.',
    secondaryContext: 'News',
    secondary: 'Sunday’s concerto marked the pinnacle of the orchestra’s autumn season.',
  },
  plethora: {
    academic: 'Students now sift through a plethora of digitized journals from a single desk.',
    secondaryContext: 'Workplace',
    secondary: 'A plethora of overlapping alerts made it hard to spot the real outage.',
  },
  polemic: {
    academic: 'The pamphlet reads more like a spirited polemic than a dispassionate survey.',
    secondaryContext: 'News',
    secondary: 'Reviewers noted that the book balances sharp polemic with careful reporting.',
  },
  precedent: {
    academic: 'Legal scholars examine whether a narrow ruling sets a broader precedent.',
    secondaryContext: 'Workplace',
    secondary: 'Approving an undocumented exception creates a risky precedent for future launches.',
  },
  predecessor: {
    academic: 'Unlike its bulky predecessor, the revised atlas fits easily inside a satchel.',
    secondaryContext: 'Workplace',
    secondary: 'She inherited a well-organized archive from her predecessor.',
  },
  quagmire: {
    academic: 'Historians trace how incremental commitments drew the republic into a costly quagmire.',
    secondaryContext: 'News',
    secondary: 'Legal disputes turned the stalled highway project into a multiyear quagmire.',
  },
  quintessence: {
    academic: 'Many critics treat the concise sonnet as the quintessence of lyric restraint.',
    secondaryContext: 'News',
    secondary: 'The corner bakery remains the quintessence of neighborhood hospitality.',
  },
  repertoire: {
    academic: 'Fluent speakers draw smoothly on a wide repertoire of idioms and registers.',
    secondaryContext: 'Workplace',
    secondary: 'Good facilitators keep a versatile repertoire of quick feedback exercises.',
  },
  respite: {
    academic: 'Reading periods between exams offered a welcome respite from nonstop review.',
    secondaryContext: 'News',
    secondary: 'Evening breezes brought brief respite after three sweltering afternoons.',
  },
  sycophant: {
    academic: 'Court dramas often pair a candid advisor against a flattering sycophant.',
    secondaryContext: 'Workplace',
    secondary: 'Thoughtful leaders reward honest pushback rather than the agreeable sycophant.',
  },
  tapestry: {
    academic: 'The regional archive weaves a vibrant tapestry of letters, recipes, and songs.',
    secondaryContext: 'News',
    secondary: 'Street festivals celebrate the city’s rich tapestry of immigrant communities.',
  },
  threshold: {
    academic: 'The study measured the exact noise threshold at which reading speed drops.',
    secondaryContext: 'Workplace',
    secondary: 'Alert rules fire whenever error rates cross a two-percent threshold.',
  },
  trailblazer: {
    academic: 'Archivists honored her as a trailblazer who opened field geology to women.',
    secondaryContext: 'News',
    secondary: 'The clinic’s founder is remembered as a trailblazer in community medicine.',
  },
  vanguard: {
    academic: 'Small independent presses often stand in the vanguard of experimental prose.',
    secondaryContext: 'News',
    secondary: 'Two port cities are in the vanguard of shore-power electrification.',
  },
  vestige: {
    academic: 'Only a faint stone vestige of the medieval wall remains beside the library.',
    secondaryContext: 'News',
    secondary: 'The paper timetable is the last vestige of the line’s original system.',
  },
  virtuoso: {
    academic: 'Reviewers praised the cellist as a virtuoso who served the score over spectacle.',
    secondaryContext: 'News',
    secondary: 'Audiences packed the recital hall to hear the visiting virtuoso perform.',
  },
  zenith: {
    academic: 'Botanical illustration reached its zenith during the early nineteenth century.',
    secondaryContext: 'News',
    secondary: 'Solar output peaks sharply as the summer sun nears its midday zenith.',
  },
  zephyr: {
    academic: 'In classical verse, a gentle zephyr often signals quiet renewal after winter.',
    secondaryContext: 'News',
    secondary: 'Sailors welcomed a cool evening zephyr across the otherwise glassy harbor.',
  },
};

const ADJECTIVE_FRAMES: Record<string, CustomUsageFrames> = {
  adept: {
    academic: 'Adept translators preserve subtle tone shifts without stiffening the sentence.',
    secondaryContext: 'Workplace',
    secondary: 'She proved adept at turning dense spreadsheets into clear one-page briefs.',
  },
  affable: {
    academic: 'Letters describe the botanist as an affable host who welcomed visiting students.',
    secondaryContext: 'Workplace',
    secondary: 'An affable coordinator made cross-team check-ins noticeably easier.',
  },
  amiable: {
    academic: 'His amiable correspondence kept scientific rivals on civil speaking terms.',
    secondaryContext: 'News',
    secondary: 'Neighbors praised the shopkeeper’s amiable manner during busy mornings.',
  },
  apprehensive: {
    academic: 'Survey respondents remained apprehensive about long-term privacy protections.',
    secondaryContext: 'News',
    secondary: 'Commuters grew apprehensive after hearing forecasts of overnight sleet.',
  },
  buoyant: {
    academic: 'Buoyant participation in afternoon labs lifted overall quiz retention.',
    secondaryContext: 'News',
    secondary: 'Retailers reported buoyant foot traffic throughout the spring festival.',
  },
  cacophonous: {
    academic: 'The poet uses cacophonous consonant clusters to echo the clatter of ironworks.',
    secondaryContext: 'News',
    secondary: 'Morning rush turned the downtown junction into a cacophonous stretch of traffic.',
  },
  clandestine: {
    academic: 'Historians recovered clandestine newsletters circulated during the press ban.',
    secondaryContext: 'News',
    secondary: 'Investigators uncovered a clandestine network moving untaxed timber across borders.',
  },
  convivial: {
    academic: 'Salon diaries portray a convivial evening of debate, music, and shared reading.',
    secondaryContext: 'News',
    secondary: 'Outdoor tables brought a convivial atmosphere back to the renovated plaza.',
  },
  dapper: {
    academic: 'Archival photographs show the young essayist looking dapper in a tailored coat.',
    secondaryContext: 'News',
    secondary: 'A dapper usher greeted theatergoers beneath the restored marquee.',
  },
  dauntless: {
    academic: 'Memoirs remember the cartographer as a dauntless observer in harsh winter terrain.',
    secondaryContext: 'News',
    secondary: 'A dauntless crew restored the mountain trail ahead of the summer opening.',
  },
  debonair: {
    academic: 'The comedy contrasts a debonair visitor against his plainspoken rural host.',
    secondaryContext: 'News',
    secondary: 'He charmed the charity gala with a debonair toast and effortless humor.',
  },
  delectable: {
    academic: 'Travel essays linger over the delectable orchard fruit served in autumn inns.',
    secondaryContext: 'News',
    secondary: 'Crowds lined up outside the corner market for its delectable cardamom buns.',
  },
  diaphanous: {
    academic: 'The painting renders morning mist in diaphanous layers of pale pigment.',
    secondaryContext: 'News',
    secondary: 'Diaphanous linen curtains softened the harsh afternoon glare in the gallery.',
  },
  diffident: {
    academic: 'Even a diffident student speaks more boldly when given written prep time first.',
    secondaryContext: 'Workplace',
    secondary: 'Earlier in his career he was diffident about presenting estimates to executives.',
  },
  dormant: {
    academic: 'Certain alpine seeds stay dormant beneath snow until soil temperatures rise.',
    secondaryContext: 'News',
    secondary: 'Volunteers revived a dormant neighborhood garden after a five-year hiatus.',
  },
  ebullient: {
    academic: 'The travel diary captures the ebullient energy of the spring harbor market.',
    secondaryContext: 'News',
    secondary: 'Supporters greeted the returning athletes with ebullient cheers at the gate.',
  },
  effervescent: {
    academic: 'The essayist’s effervescent wit keeps even technical history lively to read.',
    secondaryContext: 'News',
    secondary: 'An effervescent violinist energized the final movement of the concert.',
  },
  elated: {
    academic: 'Students appeared visibly elated after completing their first full seminar paper.',
    secondaryContext: 'News',
    secondary: 'Community organizers were elated when turnout doubled past expectations.',
  },
  ephemeral: {
    academic: 'Oral idioms are often more ephemeral than terms codified in print dictionaries.',
    secondaryContext: 'News',
    secondary: 'Autumn fog over the estuary creates an ephemeral patchwork of light.',
  },
  furtive: {
    academic: 'The narrator notices a furtive exchange of letters beside the courtyard gate.',
    secondaryContext: 'News',
    secondary: 'Security footage captured a furtive figure checking locked side doors.',
  },
  garrulous: {
    academic: 'Dickensian side characters are often warmly garrulous to comic effect.',
    secondaryContext: 'Workplace',
    secondary: 'A garrulous tangent can quietly consume half of a short stand-up meeting.',
  },
  gregarious: {
    academic: 'Field biologists track how gregarious species coordinate foraging routes.',
    secondaryContext: 'Workplace',
    secondary: 'A gregarious office host helps visiting teammates feel at home quickly.',
  },
  halcyon: {
    academic: 'Later memoirs often idealize the prewar decade as a halcyon era of peace.',
    secondaryContext: 'News',
    secondary: 'Longtime visitors recall the halcyon summers when ferries ran every half hour.',
  },
  homogeneous: {
    academic: 'Sample groups that are too homogeneous limit how broadly results apply.',
    secondaryContext: 'News',
    secondary: 'Planners avoided a homogeneous streetscape by mixing brick, timber, and small shops.',
  },
  indigenous: {
    academic: 'Botanists mapped which grasses were truly indigenous to the coastal meadow.',
    secondaryContext: 'News',
    secondary: 'Conservation grants support restoring indigenous trees along the urban creek.',
  },
  indolent: {
    academic: 'Satirical essays contrast industrious merchants with indolent heirs.',
    secondaryContext: 'News',
    secondary: 'Lazy humid afternoons lent the quiet harbor an indolent rhythm.',
  },
  inept: {
    academic: 'An inept translation can distort the logic of an otherwise careful argument.',
    secondaryContext: 'News',
    secondary: 'Commuters criticized the inept rollout of the replacement payment cards.',
  },
  intrepid: {
    academic: 'Intrepid field linguists documented endangered dialects across steep valleys.',
    secondaryContext: 'News',
    secondary: 'Intrepid cyclists braved the brisk headwind along the river path.',
  },
  jubilant: {
    academic: 'Archival newspapers captured the jubilant crowd gathered on the courthouse steps.',
    secondaryContext: 'News',
    secondary: 'A jubilant chorus rose across the stadium as the final whistle sounded.',
  },
  loquacious: {
    academic: 'The dialogue pairs a terse detective with a cheerfully loquacious witness.',
    secondaryContext: 'Workplace',
    secondary: 'Our loquacious facilitator trimmed his remarks so guests could ask questions.',
  },
  luminous: {
    academic: 'Clear metaphors give the essay a luminous simplicity rare in technical prose.',
    secondaryContext: 'News',
    secondary: 'Dusk cast a luminous amber glow across the restored glass conservatory.',
  },
  mercurial: {
    academic: 'Biographers describe a mercurial temperament that oscillated between calm and haste.',
    secondaryContext: 'News',
    secondary: 'Spring hikers prepare carefully for mercurial weather along the high ridge.',
  },
  obsequious: {
    academic: 'Renaissance plays satirize the obsequious flattery aimed at powerful patrons.',
    secondaryContext: 'Workplace',
    secondary: 'Good teams value candid disagreement over obsequious agreement.',
  },
  opulent: {
    academic: 'Excavations uncovered an opulent courtyard tiled with imported mosaic stone.',
    secondaryContext: 'News',
    secondary: 'The restored opera lobby retains its opulent brass balconies and velvet seating.',
  },
  ostentatious: {
    academic: 'Moral essays warn that ostentatious display often distracts from real merit.',
    secondaryContext: 'News',
    secondary: 'Architects favored quiet brick over ostentatious glass towers on the square.',
  },
  parsimonious: {
    academic: 'Philosophers favor parsimonious theories that explain observations with fewer assumptions.',
    secondaryContext: 'Workplace',
    secondary: 'A parsimonious maintenance budget left no margin for preventive repairs.',
  },
  phlegmatic: {
    academic: 'Witnesses admired the captain’s phlegmatic calm during the sudden squall.',
    secondaryContext: 'Workplace',
    secondary: 'Her phlegmatic presence kept incident triage steady under tight pressure.',
  },
  placid: {
    academic: 'Early morning readings showed placid water across the sheltered research cove.',
    secondaryContext: 'News',
    secondary: 'Families gathered for picnics beside the placid lake on Sunday afternoon.',
  },
  radiant: {
    academic: 'Early sunlight gave the sandstone facade a radiant warmth at dawn.',
    secondaryContext: 'News',
    secondary: 'Graduates crossed the lawn wearing radiant smiles after the ceremony.',
  },
  sedentary: {
    academic: 'Public health studies link overly sedentary routines with reduced afternoon focus.',
    secondaryContext: 'Workplace',
    secondary: 'Walking check-ins offer an easy break during a largely sedentary desk week.',
  },
  serene: {
    academic: 'Minimalist brushwork gives the scroll a serene sense of open distance.',
    secondaryContext: 'News',
    secondary: 'The renovated courtyard provides a serene pocket of quiet off Main Street.',
  },
  soporific: {
    academic: 'Flat, unvarying delivery can make even an intriguing lecture feel soporific.',
    secondaryContext: 'Workplace',
    secondary: 'Reading forty dense slides verbatim turns any review into a soporific hour.',
  },
  tranquil: {
    academic: 'Students concentrated longer in the tranquil upper gallery than near the atrium.',
    secondaryContext: 'News',
    secondary: 'Early anglers drifted across the tranquil reservoir before wind picked up.',
  },
  ubiquitous: {
    academic: 'Pocket notebooks were ubiquitous tools among nineteenth-century naturalists.',
    secondaryContext: 'News',
    secondary: 'Contactless readers have become ubiquitous at neighborhood transit gates.',
  },
  unanimous: {
    academic: 'The committee reached a unanimous recommendation after reviewing every dataset.',
    secondaryContext: 'News',
    secondary: 'Council members passed the library lighting upgrade by a unanimous vote.',
  },
  voracious: {
    academic: 'Voracious readers quickly absorb rhythm and sentence structure without drills.',
    secondaryContext: 'News',
    secondary: 'Summer travelers fueled a voracious demand for paperback mysteries.',
  },
};

function getIndefiniteArticle(word: string): 'a' | 'an' {
  const lower = word.trim().toLowerCase();
  if (/^(honest|honor|hour|heir)/.test(lower)) return 'an';
  if (/^(uni|unan|use|usu|ubi|eup|eul|eur|one)/.test(lower)) return 'a';
  return /^[aeiou]/.test(lower) ? 'an' : 'a';
}

function buildUsageExamples(entry: WordOfTheDayEntry): WordUsageExample[] {
  const w = entry.word.trim();
  const wl = w.toLowerCase();
  const pos = entry.partOfSpeech.trim().toLowerCase();
  const ant = entry.antonyms[0]?.trim().toLowerCase();

  if (entry.usageExamples && entry.usageExamples.length >= 3) {
    return entry.usageExamples;
  }

  if (entry.sentences && entry.sentences.length >= 3) {
    const fallbackContexts: WordUsageContext[] = ['Everyday', 'Academic', 'Workplace'];
    return entry.sentences.map((sentence, idx) => ({
      context: fallbackContexts[idx % fallbackContexts.length],
      sentence,
    }));
  }

  if (wl === 'verbatim' && pos === 'adverb') {
    return [
      { context: 'Everyday', sentence: entry.example },
      {
        context: 'Academic',
        sentence: 'Researchers must quote interview transcripts verbatim whenever exact phrasing is part of the evidence.',
      },
      {
        context: 'News',
        sentence: 'The newspaper printed the committee statement verbatim beneath the morning report.',
      },
    ];
  }

  if (pos === 'verb') {
    const custom = VERB_FRAMES[wl];
    if (custom) {
      return [
        { context: 'Everyday', sentence: entry.example },
        { context: 'Academic', sentence: custom.academic },
        { context: custom.secondaryContext, sentence: custom.secondary },
      ];
    }

    return [
      { context: 'Everyday', sentence: entry.example },
      {
        context: 'Academic',
        sentence: `The seminar examined how careful preparation can ${wl} outcomes across complex studies.`,
      },
      {
        context: 'Workplace',
        sentence: `The lead outlined a practical step to ${wl} results before the quarterly review.`,
      },
    ];
  }

  if (pos === 'adjective') {
    const custom = ADJECTIVE_FRAMES[wl];
    if (custom) {
      return [
        { context: 'Everyday', sentence: entry.example },
        { context: 'Academic', sentence: custom.academic },
        { context: custom.secondaryContext, sentence: custom.secondary },
      ];
    }

    return [
      { context: 'Everyday', sentence: entry.example },
      {
        context: 'Academic',
        sentence: `Scholars reviewing the case described the response as ${wl}${ant ? ` rather than ${ant}` : ''}.`,
      },
      {
        context: 'News',
        sentence: `Correspondents covering the briefing characterized the official statement as ${wl}.`,
      },
    ];
  }

  if (pos === 'adverb') {
    return [
      { context: 'Everyday', sentence: entry.example },
      {
        context: 'Academic',
        sentence: `In the published report, the authors documented each finding ${wl} so peers could verify the claim.`,
      },
      {
        context: 'Workplace',
        sentence: `Clear communicators present key updates ${wl} before diving into supporting details.`,
      },
    ];
  }

  const customNoun = NOUN_FRAMES[wl];
  if (customNoun) {
    return [
      { context: 'Everyday', sentence: entry.example },
      { context: 'Academic', sentence: customNoun.academic },
      { context: customNoun.secondaryContext, sentence: customNoun.secondary },
    ];
  }

  // Abstract noun default
  return [
    { context: 'Everyday', sentence: entry.example },
    {
      context: 'Academic',
      sentence: `In seminar readings, the idea of ${wl} helps frame why complex arguments invite careful scrutiny.`,
    },
    {
      context: 'News',
      sentence: `Commentary this week returned repeatedly to the theme of ${wl} in public life.`,
    },
  ];
}

/**
 * Provides editorial, context-tagged usage sentences and practical real-world
 * application guidance for every entry in the 620-word Word of the Day bank.
 * If an entry explicitly supplies `usageExamples`, `sentences`, or `application`,
 * those take precedence.
 */
export function getWordOfTheDayUsage(entry: WordOfTheDayEntry): WordOfTheDayUsage {
  const w = entry.word.trim();
  const wl = w.toLowerCase();
  const pos = entry.partOfSpeech.trim().toLowerCase();
  const syn = entry.synonyms[0]?.trim().toLowerCase() ?? 'similar words';
  const syn2 = entry.synonyms[1]?.trim().toLowerCase();
  const ant = entry.antonyms[0]?.trim().toLowerCase();
  const article = getIndefiniteArticle(wl);

  const usageExamples = buildUsageExamples(entry);
  let defaultApplication: string;
  let promptToTry: string;

  if (pos === 'verb') {
    defaultApplication = `Use "${wl}" as an action verb in emails, essays, and presentations${syn2 ? ` when replacing everyday verbs like "${syn}" or "${syn2}"` : ` when replacing "${syn}"`}. It fits naturally after "to", "can", "will", or "help".`;
    promptToTry = `Write or say one sentence describing something you want to ${wl} this week.`;
  } else if (pos === 'adjective') {
    defaultApplication = `Use "${wl}" to describe a person, idea, tone, or situation in essays, reviews, and interviews. Pair it naturally before a noun (e.g., "${article} ${wl} approach") or after "be/seem/become"${ant ? `, especially when contrasting against "${ant}"` : ''}.`;
    promptToTry = `Describe a project, book, or situation from your week using "${wl}".`;
  } else if (pos === 'adverb') {
    defaultApplication = `Use "${wl}" to modify a verb or adjective when you want precise tone in reports, debates, or storytelling${syn2 ? ` instead of "${syn}" or "${syn2}"` : ''}.`;
    promptToTry = `Say one sentence about a daily habit and explain how you do it using "${wl}".`;
  } else {
    defaultApplication = `Use "${wl}" as a key concept noun in analytical essays, case studies, and group discussions${syn2 ? ` to elevate phrases that repeat "${syn}" or "${syn2}"` : ` in place of "${syn}"`}.`;
    promptToTry = `Frame one observation about study, work, or teamwork around the idea of "${wl}".`;
  }

  return {
    sentences: usageExamples.map((item) => item.sentence),
    usageExamples,
    application: entry.application?.trim() ? entry.application.trim() : defaultApplication,
    promptToTry,
  };
}
