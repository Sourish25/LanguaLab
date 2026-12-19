import type { Difficulty } from '../types/domain';

export interface DebateRound {
  label: string;
  speaker: 'for' | 'against';
  cueFor: string;
  cueAgainst: string;
  sampleLine: string;
  starters: string[];
}

export interface DebateTopic {
  id: string;
  motion: string;
  category: string;
  difficulty: Difficulty;
  summary: string;
  forLabel: string;
  againstLabel: string;
  rounds: DebateRound[];
}

export const DEBATE_DISCOURSE_MARKERS: readonly string[] = [
  'however',
  'therefore',
  'moreover',
  'furthermore',
  'although',
  'whereas',
  'evidence',
  'consequently',
  'nevertheless',
  'for example',
  'in contrast',
  'firstly',
  'secondly',
  'finally',
  'overall',
  'while',
  'because',
  'specifically',
];

export const DEBATE_TOPICS: readonly DebateTopic[] = [
  {
    id: 'deb-phones',
    motion: 'Schools should ban smartphones during the entire school day.',
    category: 'Education & Tech',
    difficulty: 'easy',
    summary: 'Weigh classroom focus and mental health against digital literacy, emergency access, and student autonomy.',
    forLabel: 'Support Ban',
    againstLabel: 'Oppose Ban',
    rounds: [
      {
        label: 'Opening',
        speaker: 'for',
        cueFor: 'State your main reason why banning phones helps students learn and connect.',
        cueAgainst: 'Open by explaining why teaching responsible phone use is better than a blanket ban.',
        sampleLine: 'Banning smartphones during school hours removes constant notifications, restores classroom focus, and encourages face-to-face friendships during breaks.',
        starters: ['I strongly support this motion because...', 'Firstly, research shows...', 'In our daily classrooms...'],
      },
      {
        label: 'Opening',
        speaker: 'against',
        cueFor: 'State your main case for limiting phones in school.',
        cueAgainst: 'Respond with your opening argument against a total school-day ban.',
        sampleLine: 'While distractions are real, a blanket ban misses a vital chance to teach digital self-control and cuts students off from practical learning tools and family updates.',
        starters: ['I respectfully oppose this motion because...', 'Although focus matters...', 'For example, students rely on...'],
      },
      {
        label: 'Rebuttal',
        speaker: 'for',
        cueFor: 'Address the opponent’s point about digital skills or emergencies and defend the ban.',
        cueAgainst: 'Push back on the opponent’s claim with a practical alternative.',
        sampleLine: 'Schools can easily teach digital literacy on managed laptops, and parents can still reach students immediately through the main office without keeping phones in pockets.',
        starters: ['However, the opposition overlooks...', 'In contrast, schools already...', 'Therefore, a clear policy...'],
      },
      {
        label: 'Rebuttal',
        speaker: 'against',
        cueFor: 'Reinforce why clear rules prevent hidden misuse.',
        cueAgainst: 'Show why strict bans often fail in practice compared to guided boundaries.',
        sampleLine: 'Moreover, strict bans often push phone use into hallways and restrooms rather than solving the habit. Guided, transparent classroom rules build lasting discipline.',
        starters: ['Furthermore, strict bans often...', 'Consequently, students may...', 'While offices can relay messages...'],
      },
      {
        label: 'Closing',
        speaker: 'for',
        cueFor: 'Deliver a crisp final takeaway supporting phone-free school days.',
        cueAgainst: 'Summarize your strongest objection clearly.',
        sampleLine: 'Overall, protecting six hours of deep learning and genuine conversation each day is a decisive win for academic growth and student well-being.',
        starters: ['In conclusion...', 'Overall, the priority must be...', 'Ultimately, students benefit when...'],
      },
      {
        label: 'Closing',
        speaker: 'against',
        cueFor: 'Sum up your position persuasively.',
        cueAgainst: 'Close by summarizing why smart boundaries beat prohibition.',
        sampleLine: 'Finally, preparing young people for the modern world means coaching wise habits rather than hiding devices away until the final bell rings.',
        starters: ['To summarize...', 'Finally, real readiness requires...', 'On balance, guided use...'],
      },
    ],
  },
  {
    id: 'deb-remote',
    motion: 'Remote work makes teams more productive than working in an office.',
    category: 'Work & Society',
    difficulty: 'medium',
    summary: 'Compare deep focus and commute savings against spontaneous collaboration, mentoring, and company culture.',
    forLabel: 'Pro Remote',
    againstLabel: 'Pro Office',
    rounds: [
      {
        label: 'Opening',
        speaker: 'for',
        cueFor: 'Present your core case for higher productivity in remote teams.',
        cueAgainst: 'Present your core case for office-first productivity.',
        sampleLine: 'Eliminating long daily commutes gives employees extra energy and uninterrupted blocks of time, allowing remote teams to deliver higher-quality focused work.',
        starters: ['Firstly, remote work enables...', 'Specifically, removing commutes...', 'I contend that...'],
      },
      {
        label: 'Opening',
        speaker: 'against',
        cueFor: 'Open with the main advantage of remote autonomy.',
        cueAgainst: 'Argue why shared physical offices boost real team output.',
        sampleLine: 'Individual tasks may go smoothly at home, yet complex team projects depend on quick desk-side feedback, shared energy, and effortless mentorship that video calls rarely match.',
        starters: ['While solo focus can improve...', 'However, true teamwork requires...', 'In an office setting...'],
      },
      {
        label: 'Rebuttal',
        speaker: 'for',
        cueFor: 'Counter the mentorship/collaboration argument using modern async workflows.',
        cueAgainst: 'Challenge the claim that remote communication is faster.',
        sampleLine: 'In contrast, written documentation and recorded walkthroughs actually make mentoring more scalable across time zones because new teammates can revisit answers anytime.',
        starters: ['In contrast, modern tools allow...', 'Although spontaneous chats help...', 'Evidence from distributed teams...'],
      },
      {
        label: 'Rebuttal',
        speaker: 'against',
        cueFor: 'Point out the cost of constant office interruptions.',
        cueAgainst: 'Highlight isolation, burnout, and slower onboarding in fully remote setups.',
        sampleLine: 'Nevertheless, constant chat messages recreate distraction online while leaving junior staff isolated, lengthening onboarding and weakening trust during difficult deadlines.',
        starters: ['Nevertheless, remote workers often...', 'Furthermore, junior hires...', 'Consequently, collaboration slows...'],
      },
      {
        label: 'Closing',
        speaker: 'for',
        cueFor: 'Close with your strongest argument favoring remote work.',
        cueAgainst: 'Conclude your argument clearly.',
        sampleLine: 'Therefore, judging teams by clear outcomes rather than hours spent at a desk unlocks both broader talent and stronger long-term productivity.',
        starters: ['Therefore, results matter more...', 'Overall, remote teams prove...', 'In conclusion...'],
      },
      {
        label: 'Closing',
        speaker: 'against',
        cueFor: 'Wrap up persuasively.',
        cueAgainst: 'Deliver your final pitch for in-person collaboration.',
        sampleLine: 'Finally, when innovation depends on people learning quickly from one another, gathering together in person creates momentum that screens alone cannot replicate.',
        starters: ['Finally, shared spaces foster...', 'To conclude...', 'Ultimately, great teams...'],
      },
    ],
  },
  {
    id: 'deb-transit',
    motion: 'Public transportation in major cities should be completely free to ride.',
    category: 'Urban Policy',
    difficulty: 'medium',
    summary: 'Balance environmental gains and social equity against transit funding, maintenance, and overcrowding.',
    forLabel: 'Make It Free',
    againstLabel: 'Keep Fares',
    rounds: [
      {
        label: 'Opening',
        speaker: 'for',
        cueFor: 'Explain why fare-free transit benefits climate goals and low-income residents.',
        cueAgainst: 'Open by explaining why modest fares protect transit quality.',
        sampleLine: 'Making buses and trains free lowers traffic congestion, slashes carbon emissions, and turns mobility into a fair public service accessible to every household.',
        starters: ['Firstly, fare-free transit...', 'I strongly argue that...', 'For many families...'],
      },
      {
        label: 'Opening',
        speaker: 'against',
        cueFor: 'Highlight economic access for commuters.',
        cueAgainst: 'Explain how losing fare revenue can hurt frequency, safety, and expansion.',
        sampleLine: 'Although free rides sound appealing, ticket revenue funds reliable schedules, clean stations, and new routes—the very things commuters actually care about most.',
        starters: ['Although free transit sounds ideal...', 'However, ticket revenue...', 'Most commuters prefer...'],
      },
      {
        label: 'Rebuttal',
        speaker: 'for',
        cueFor: 'Counter the budget concern using fare-collection savings and city taxes.',
        cueAgainst: 'Question whether tax hikes are sustainable.',
        sampleLine: 'Moreover, cities save millions by removing ticket machines, fare gates, and enforcement costs, which can help offset lost revenue while speeding up boarding times.',
        starters: ['Moreover, cities currently spend...', 'Specifically, removing fare gates...', 'Consequently, buses board...'],
      },
      {
        label: 'Rebuttal',
        speaker: 'against',
        cueFor: 'Defend universal access over complex discount programs.',
        cueAgainst: 'Point out that targeted discounts help needy riders without starving maintenance.',
        sampleLine: 'Nevertheless, targeted free passes for students and low-income residents achieve fairness directly without cutting budgets needed to expand lines into underserved neighborhoods.',
        starters: ['Nevertheless, targeted subsidies...', 'Furthermore, without fares...', 'In contrast, reinvesting...'],
      },
      {
        label: 'Closing',
        speaker: 'for',
        cueFor: 'Close with a strong vision for equitable, green cities.',
        cueAgainst: 'Close clearly.',
        sampleLine: 'Overall, just like public parks and libraries, free transit strengthens the entire city by keeping roads clearer, air cleaner, and opportunities open to everyone.',
        starters: ['Overall, public transit is...', 'In conclusion...', 'Ultimately, cleaner cities...'],
      },
      {
        label: 'Closing',
        speaker: 'against',
        cueFor: 'Wrap up your stance.',
        cueAgainst: 'Finish by stressing reliable service backed by sustainable funding.',
        sampleLine: 'Finally, a fast, dependable network with affordable fares convinces far more drivers to leave their cars behind than an underfunded free system ever could.',
        starters: ['Finally, reliability wins...', 'To conclude...', 'On balance, modest fares...'],
      },
    ],
  },
  {
    id: 'deb-ai-tutors',
    motion: 'AI tutors will eventually outperform traditional classroom lectures.',
    category: 'AI & Learning',
    difficulty: 'hard',
    summary: 'Examine personalized pacing and instant feedback versus human empathy, motivation, and social debate.',
    forLabel: 'AI Tutors Win',
    againstLabel: 'Human Lectures Win',
    rounds: [
      {
        label: 'Opening',
        speaker: 'for',
        cueFor: 'Present the strongest case for personalized one-on-one AI tutoring.',
        cueAgainst: 'Present the strongest case for human educators leading classrooms.',
        sampleLine: 'Every student learns at a different pace, and AI tutors adapt explanations instantly without rushing faster learners or embarrassing those who need extra practice.',
        starters: ['Firstly, one-size-fits-all lectures...', 'Specifically, adaptive AI...', 'I maintain that...'],
      },
      {
        label: 'Opening',
        speaker: 'against',
        cueFor: 'Highlight tireless feedback and infinite patience.',
        cueAgainst: 'Argue why human mentors inspire curiosity, accountability, and critical thinking.',
        sampleLine: 'Learning is not just transferring information; human teachers read confusion in a student’s face, spark genuine curiosity, and model ethical judgment that algorithms cannot simulate.',
        starters: ['However, education is more than...', 'Although AI excels at drills...', 'In contrast, human teachers...'],
      },
      {
        label: 'Rebuttal',
        speaker: 'for',
        cueFor: 'Respond that AI scales mastery while freeing humans for mentorship.',
        cueAgainst: 'Address risks of hallucination and over-reliance on automated answers.',
        sampleLine: 'Whereas a single lecturer cannot answer thirty distinct questions simultaneously, AI tutors provide immediate targeted feedback so classroom time can focus on deeper discussion.',
        starters: ['Whereas a single lecturer...', 'For example, when practicing...', 'Therefore, combining...'],
      },
      {
        label: 'Rebuttal',
        speaker: 'against',
        cueFor: 'Defend accuracy safeguards in modern guided tutoring systems.',
        cueAgainst: 'Warn that passive reliance on AI shortcuts undermines true struggle and retention.',
        sampleLine: 'Furthermore, over-relying on instant AI hints can short-circuit productive struggle, leaving learners fluent at reading explanations yet unprepared to solve novel problems independently.',
        starters: ['Furthermore, effortless answers...', 'Nevertheless, algorithms lack...', 'Consequently, retention drops...'],
      },
      {
        label: 'Closing',
        speaker: 'for',
        cueFor: 'Deliver a compelling closing vision of personalized mastery.',
        cueAgainst: 'Wrap up your rebuttal.',
        sampleLine: 'Overall, when mastery learning becomes accessible to every student around the clock, adaptive AI tutors will surpass static one-way lectures on measurable comprehension.',
        starters: ['Overall, individualized pacing...', 'In conclusion...', 'Ultimately, access to...'],
      },
      {
        label: 'Closing',
        speaker: 'against',
        cueFor: 'Summarize your side sharply.',
        cueAgainst: 'Conclude why human connection remains irreplaceable in education.',
        sampleLine: 'Finally, AI can be a useful study assistant, yet inspiring minds to question, debate, and care about ideas will always require a dedicated human teacher.',
        starters: ['Finally, AI works best as...', 'To summarize...', 'On balance, human mentorship...'],
      },
    ],
  },
];
