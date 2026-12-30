import { normalizeAccessId } from '../domain/accessIds';

export type LifeSkillSectionId =
  | 'critical-thinking'
  | 'problem-solving'
  | 'innovation-creativity'
  | 'leadership-skills'
  | 'collaboration'
  | 'emotional-awareness'
  | 'compassion'
  | 'resilience'
  | 'ethics';

export interface LifeSkillQuestion {
  id: string;
  scenario: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  source?: 'clsl' | 'teacher';
  teacherId?: string;
  teacherName?: string;
}

export interface CustomLifeSkillQuestion extends LifeSkillQuestion {
  sectionId: LifeSkillSectionId;
  difficulty: 'easy' | 'medium' | 'hard';
  source: 'clsl' | 'teacher';
  createdAt: string;
}

export interface LifeSkillSection {
  id: LifeSkillSectionId;
  label: string;
  tagline: string;
  description: string;
  takeaways: string[];
  questions: LifeSkillQuestion[];
}

export const LIFE_SKILL_SECTIONS: readonly LifeSkillSection[] = [
  {
    id: 'critical-thinking',
    label: 'Critical Thinking and Metacognition',
    tagline: 'Question assumptions, verify evidence, and reason clearly.',
    description: 'Evaluate arguments logically, spot bias or missing evidence, and distinguish facts from opinions.',
    takeaways: [
      'Always ask what evidence supports a claim and what might disprove it.',
      'Separate correlation (happening together) from causation (one causing the other).',
      'Look for omitted viewpoints and hidden assumptions before concluding.',
    ],
    questions: [
      {
        id: 'ct-1',
        scenario: 'A viral post claims, "Students who buy expensive headphones score 20% higher, so these headphones boost exam marks."',
        prompt: 'What is the main flaw in this reasoning?',
        options: [
          'Headphones are always uncomfortable during study sessions.',
          'It confuses correlation with causation and ignores other factors like study habits or quiet space.',
          'Percentages cannot be used to compare exam scores.',
          'Viral posts are required to include at least five citations.',
        ],
        correctIndex: 1,
        explanation: 'Two things appearing together does not prove one causes the other; underlying habits or resources may drive both.',
      },
      {
        id: 'ct-2',
        scenario: 'Two articles disagree sharply on the effectiveness of a new learning method.',
        prompt: 'Which step reflects strong critical thinking?',
        options: [
          'Accept the article that confirms what you already believe.',
          'Check the sample sizes, methods, author expertise, and whether results were independently repeated.',
          'Choose whichever article has the stronger emotional headline.',
          'Assume both articles are completely fake without reading them.',
        ],
        correctIndex: 1,
        explanation: 'Evaluating source quality and methodology lets you weigh conflicting claims objectively.',
      },
      {
        id: 'ct-3',
        scenario: 'A classmate says, "Everyone knows group projects never work, so we should stop doing them."',
        prompt: 'Which response challenges the assumption constructively?',
        options: [
          'You are always negative about teamwork.',
          'Actually, group projects are mandatory, so complaining is pointless.',
          'Which specific issues caused past projects to fail, and what structure made others succeed?',
          'Ignore the comment and assign roles right away.',
        ],
        correctIndex: 2,
        explanation: 'Probing broad generalizations with specific questions shifts the conversation toward concrete evidence and fixes.',
      },
      {
        id: 'ct-4',
        scenario: 'You are reading a report summarizing customer complaints, and it only quotes positive feedback in the executive summary.',
        prompt: 'What should you look for next?',
        options: [
          'Nothing, because executive summaries always contain the complete picture.',
          'The raw complaint counts, themes, and full dataset behind the summary to avoid cherry-picking.',
          'Only the font style and page count of the report.',
          'The date the cover image was created.',
        ],
        correctIndex: 1,
        explanation: 'Selective quoting can hide major risks; checking the underlying distribution ensures a balanced conclusion.',
      },
    ],
  },
  {
    id: 'problem-solving',
    label: 'Problem Solving and Decision Making',
    tagline: 'Frame the root cause, weigh trade-offs, and choose well.',
    description: 'Break complex obstacles into clear parts, compare viable options against clear criteria, and act decisively under uncertainty.',
    takeaways: [
      'Separate visible symptoms from the underlying root cause before acting.',
      'Compare at least two viable options by effort, risk, impact, and reversibility.',
      'Review outcomes after choosing so you can adjust course if new facts appear.',
    ],
    questions: [
      {
        id: 'ps-1',
        scenario: 'Your team misses a weekly project deadline for the third week in a row. Everyone says they were busy with other tasks.',
        prompt: 'What is the strongest first step to solve this problem?',
        options: [
          'Ask everyone to work longer hours every weekend immediately.',
          'Map where time was lost across the workflow to identify the root bottleneck.',
          'Drop the least visible feature without checking stakeholder impact.',
          'Reassign all remaining tasks to the fastest teammate.',
        ],
        correctIndex: 1,
        explanation: 'Mapping the workflow pinpoints the real bottleneck (unclear handoffs, shifting scope, or overloaded steps) instead of masking it with overtime.',
      },
      {
        id: 'ps-2',
        scenario: 'During a live lab presentation, the projector suddenly stops displaying your slides.',
        prompt: 'Which action demonstrates effective real-time problem solving?',
        options: [
          'Pause the entire session indefinitely until someone replaces the cable.',
          'Read silently from your laptop without addressing the audience.',
          'Continue verbally using key notes while a teammate checks the backup copy or adapter.',
          'Cancel the presentation and leave the room.',
        ],
        correctIndex: 2,
        explanation: 'Keeping momentum while parallel-troubleshooting protects the goal of the presentation and reduces disruption.',
      },
      {
        id: 'dm-1',
        scenario: 'You have two days before final exams and must choose between reviewing weak core topics or perfecting an already strong chapter.',
        prompt: 'Which decision rule gives the best overall outcome?',
        options: [
          'Study only the strong chapter because it feels more comfortable.',
          'Prioritize weak high-weight topics first, then do a quick sweep of strong areas.',
          'Avoid studying both until the night before to keep ideas fresh.',
          'Pick whichever topic has the shortest notes.',
        ],
        correctIndex: 1,
        explanation: 'Allocating scarce time where expected gain is highest maximizes overall readiness without neglecting strengths.',
      },
      {
        id: 'dm-3',
        scenario: 'Your team is split between two software tools. One is cheaper, while the other integrates smoothly with existing work.',
        prompt: 'What should guide the final decision?',
        options: [
          'Whichever logo looks more modern.',
          'A weighted comparison of total cost, setup time, reliability, and team workflow needs.',
          'The first tool mentioned in the meeting.',
          'Flipping a coin to save meeting time.',
        ],
        correctIndex: 1,
        explanation: 'Scoring choices against shared criteria exposes total trade-offs instead of focusing on a single surface factor.',
      },
    ],
  },
  {
    id: 'innovation-creativity',
    label: 'Innovation and Creativity',
    tagline: 'Reframe constraints, explore bold ideas, and prototype fast.',
    description: 'Generate original solutions, combine perspectives across domains, and test small experiments to turn fresh ideas into value.',
    takeaways: [
      'Generate multiple divergent ideas before filtering or judging them.',
      'Treat constraints like tight budgets or short timelines as creative prompts.',
      'Test rough prototypes early so real feedback shapes the final solution.',
    ],
    questions: [
      {
        id: 'ic-1',
        scenario: 'Your campus club wants to double attendance at a study workshop but has zero budget for ads or refreshments.',
        prompt: 'Which response shows strong creative thinking?',
        options: [
          'Cancel the workshop because promotion always requires money.',
          'Reframe the zero-budget limit by partnering with peer mentors, class groups, and quick 5-minute demo teasers.',
          'Keep sending the exact same poster to the same chat every hour.',
          'Wait until next semester hoping someone donates funds.',
        ],
        correctIndex: 1,
        explanation: 'Treating constraints as design prompts opens practical, low-cost collaborations and fresh outreach formats.',
      },
      {
        id: 'ic-2',
        scenario: 'During a brainstorm for a new app feature, a teammate immediately criticizes every unusual suggestion as "unrealistic."',
        prompt: 'How should you keep innovation flowing in the session?',
        options: [
          'End the brainstorm early and pick the oldest feature idea.',
          'Only allow the team leader to suggest ideas from now on.',
          'Separate idea generation from evaluation so wild ideas can spark practical combinations before judging them.',
          'Delete all notes taken so far and start writing code blindly.',
        ],
        correctIndex: 2,
        explanation: 'Deferring judgment during divergent thinking lets teams build on bold prompts before narrowing to feasible options.',
      },
      {
        id: 'ic-3',
        scenario: 'You have an original idea for a library booking board, and you are unsure if students will actually use it.',
        prompt: 'What is the smartest next step to validate your innovation?',
        options: [
          'Spend four months building a polished system before showing it to anyone.',
          'Build a simple paper or spreadsheet mock-up and test it with ten students for a week.',
          'Assume everyone will love it because you find it convenient.',
          'Discard the idea because it has never been tried on campus.',
        ],
        correctIndex: 1,
        explanation: 'Fast, low-cost prototyping gathers real user feedback early so you can refine or pivot before heavy investment.',
      },
      {
        id: 'ic-4',
        scenario: 'A team trying to make science notes easier to remember keeps copying the same dense bullet-list format.',
        prompt: 'Which approach encourages genuine innovation?',
        options: [
          'Make the bullet points slightly smaller so more fit on one page.',
          'Change the font color while keeping the same structure.',
          'Borrow techniques from storytelling, visual mapping, and quick teach-back challenges to test new formats.',
          'Copy a textbook chapter verbatim into a shared document.',
        ],
        correctIndex: 2,
        explanation: 'Cross-pollinating ideas from other fields breaks routine patterns and sparks genuinely better learning experiences.',
      },
    ],
  },
  {
    id: 'leadership-skills',
    label: 'Leadership and Cultural Intelligence',
    tagline: 'Align people with clarity, ownership, and trust.',
    description: 'Set clear direction, delegate thoughtfully, give constructive feedback, and model accountability.',
    takeaways: [
      'Clarity on goals and ownership empowers teammates to act independently.',
      'Praise publicly and give corrective feedback privately and specifically.',
      'Take accountability for team setbacks while sharing credit for wins.',
    ],
    questions: [
      {
        id: 'ls-1',
        scenario: 'A new teammate joins your project and seems unsure where to begin.',
        prompt: 'What is the most effective leadership response?',
        options: [
          'Wait for them to figure everything out on their own so they learn faster.',
          'Explain the goal, define their first manageable milestone, and check in early for blockers.',
          'Do all of their work for the first month to avoid delays.',
          'Send them a 60-page archive folder with no summary.',
        ],
        correctIndex: 1,
        explanation: 'Clear expectations paired with a small first win and early support build confidence and autonomy.',
      },
      {
        id: 'ls-2',
        scenario: 'Your team presentation falls flat because a slide section was incomplete. A client asks what happened.',
        prompt: 'How should the team lead respond?',
        options: [
          'Publicly name the teammate who missed their part.',
          'Own the gap as a team, share the immediate correction plan, and follow up privately with the teammate.',
          'Insist the client must have misunderstood the slides.',
          'Leave the call without answering.',
        ],
        correctIndex: 1,
        explanation: 'Accountable leaders protect team trust externally while addressing process gaps calmly and privately afterward.',
      },
      {
        id: 'ls-3',
        scenario: 'You need to give feedback to a peer whose writing section missed key instructions.',
        prompt: 'Which message is the most constructive?',
        options: [
          'This section is weak and needs to be redone.',
          'Do not worry about it, I rewrote everything myself.',
          'The introduction is clear; let us align the body with the rubric points by adding two concrete examples.',
          'Everyone else managed to read the instructions properly.',
        ],
        correctIndex: 2,
        explanation: 'Specific, behavior-focused feedback tied to clear criteria helps peers improve without triggering defensiveness.',
      },
      {
        id: 'ls-4',
        scenario: 'Two strong contributors disagree on how to execute the next sprint.',
        prompt: 'What should a leader do to keep the team moving?',
        options: [
          'Ignore the conflict and hope it fades away.',
          'Facilitate a focused discussion around shared goals, hear both sides fairly, then commit to a clear decision.',
          'Always side with your closest friend on the team.',
          'Pause all team work until both agree 100% on every detail.',
        ],
        correctIndex: 1,
        explanation: 'Fair listening combined with decisive alignment turns disagreement into momentum instead of stagnation.',
      },
    ],
  },
  {
    id: 'collaboration',
    label: 'Human-AI Interaction',
    tagline: 'Coordinate openly so the team achieves more together.',
    description: 'Communicate progress clearly, share context early, invite diverse perspectives, and honor commitments.',
    takeaways: [
      'Share updates and blockers early so teammates have time to adjust.',
      'Listen to understand differing viewpoints before defending your own.',
      'Document agreed next steps, owners, and dates after team discussions.',
    ],
    questions: [
      {
        id: 'co-1',
        scenario: 'You realize on Wednesday that your Friday deliverable will be delayed by one day.',
        prompt: 'What is the best collaborative move?',
        options: [
          'Wait until Friday evening to tell everyone so you do not worry them early.',
          'Alert the team immediately, explain the reason briefly, and propose options to keep others unblocked.',
          'Submit unfinished work without saying anything.',
          'Ask a teammate silently to cover your part at the last minute.',
        ],
        correctIndex: 1,
        explanation: 'Early transparency lets teammates adapt schedules and keeps trust intact across the group.',
      },
      {
        id: 'co-2',
        scenario: 'In a brainstorming meeting, one quieter member tries to speak twice but gets interrupted.',
        prompt: 'How can you strengthen collaboration in that moment?',
        options: [
          'Keep talking because faster speakers usually have better ideas.',
          'Pause the room gently and invite the quieter member to share their idea.',
          'Tell them to send an email after the meeting is completely over.',
          'End the brainstorm early.',
        ],
        correctIndex: 1,
        explanation: 'Creating space for quieter voices surfaces ideas the team would otherwise miss.',
      },
      {
        id: 'co-3',
        scenario: 'A meeting ends with several good ideas, and people begin leaving the room.',
        prompt: 'What prevents confusion over the next week?',
        options: [
          'Rely on everyone remembering what they volunteered for.',
          'Summarize the exact decisions, task owners, and due dates in a short shared note.',
          'Schedule another identical meeting tomorrow to talk again.',
          'Send each person a different private version of the plan.',
        ],
        correctIndex: 1,
        explanation: 'Shared written action items align expectations and prevent duplicated or dropped work.',
      },
      {
        id: 'co-4',
        scenario: 'A teammate suggests an approach very different from the one you spent an hour drafting.',
        prompt: 'Which response builds the strongest team outcome?',
        options: [
          'Dismiss it quickly because your draft is already finished.',
          'Stay silent during the meeting and refuse to help later.',
          'Ask clarifying questions to compare strengths of both approaches against the project goal.',
          'Delete your draft immediately without reviewing whether it has useful parts.',
        ],
        correctIndex: 2,
        explanation: 'Treating drafts as starting points rather than personal property lets teams combine the best ideas.',
      },
    ],
  },
  {
    id: 'emotional-awareness',
    label: 'Emotional Intelligence',
    tagline: 'Recognize feelings in yourself and others to respond thoughtfully.',
    description: 'Build self-regulation, empathy, and calm communication during stressful or high-stakes moments.',
    takeaways: [
      'Name what you are feeling before reacting, especially under stress or criticism.',
      'Pause briefly before replying to tense messages to choose a calm response.',
      'Acknowledge others emotions empathetically without dismissing or exaggerating them.',
    ],
    questions: [
      {
        id: 'ea-1',
        scenario: 'You receive a blunt message from a teammate criticizing your work while you are already stressed.',
        prompt: 'What demonstrates strong emotional awareness?',
        options: [
          'Reply instantly in anger to defend every line of your work.',
          'Notice your frustration, pause to cool down, and respond calmly asking for specific points to align on.',
          'Forward the message to unrelated classmates to vent.',
          'Stop speaking to that teammate for the rest of the semester.',
        ],
        correctIndex: 1,
        explanation: 'Recognizing your emotional spike and inserting a pause lets you respond professionally rather than reactively.',
      },
      {
        id: 'ea-2',
        scenario: 'A friend looks visibly overwhelmed after scoring lower than expected on an exam.',
        prompt: 'Which opening shows genuine empathy?',
        options: [
          'At least I passed easily, so it cannot be that hard.',
          'You should have studied more like I told you.',
          'That sounds really discouraging. Do you want to talk about it or just take a short break first?',
          'Stop feeling bad, grades do not matter at all.',
        ],
        correctIndex: 2,
        explanation: 'Validating how someone feels and offering choice respects their emotional state without lecturing or minimizing it.',
      },
      {
        id: 'ea-3',
        scenario: 'You notice your voice rising and shoulders tensing whenever a discussion runs late.',
        prompt: 'Why is spotting these early signals valuable?',
        options: [
          'They help you catch rising stress early and reset with a breath or brief break before snapping.',
          'Physical tension means you should avoid all future discussions.',
          'Showing frustration loudly always helps resolve debates faster.',
          'Body cues are unrelated to emotional state.',
        ],
        correctIndex: 0,
        explanation: 'Physical cues act as early warning signs that allow proactive self-regulation before tension escalates.',
      },
      {
        id: 'ea-4',
        scenario: 'After a tough misunderstanding with a partner, both of you realize you spoke out of exhaustion.',
        prompt: 'What helps repair trust effectively?',
        options: [
          'Pretend the conflict never happened and never discuss triggers.',
          'Keep score so you can bring it up during the next disagreement.',
          'Acknowledge your own part honestly, listen to their perspective, and agree on how to handle stress next time.',
          'Decide you can never work together again.',
        ],
        correctIndex: 2,
        explanation: 'Owning your impact and listening openly rebuilds psychological safety and strengthens future teamwork.',
      },
    ],
  },
  {
    id: 'compassion',
    label: 'Compassion',
    tagline: 'Respond to hardship with genuine care and practical kindness.',
    description: 'Notice when others are struggling, listen without judgment, and offer respectful support that preserves dignity.',
    takeaways: [
      'Compassion combines understanding someone else’s struggle with taking a helpful, realistic action.',
      'Ask what kind of help someone actually wants instead of assuming or rescuing them.',
      'Keep caring boundaries sustainable so you can support others consistently without burning out.',
    ],
    questions: [
      {
        id: 'cp-1',
        scenario: 'A classmate quietly misses two group meetings while dealing with a family emergency at home.',
        prompt: 'Which response best demonstrates compassion and teamwork?',
        options: [
          'Report them immediately without checking whether they are safe.',
          'Post a frustrated message in the group chat asking everyone to judge them.',
          'Check in privately, ask what support they need right now, and coordinate a fair interim plan.',
          'Ignore their absence completely and hope they finish everything alone.',
        ],
        correctIndex: 2,
        explanation: 'A private, empathetic check-in honors dignity while still keeping the team project moving fairly.',
      },
      {
        id: 'cp-2',
        scenario: 'A junior student feels embarrassed after mispronouncing a technical word during a seminar.',
        prompt: 'What is the most compassionate follow-up?',
        options: [
          'Joke about the mistake later so everyone laughs it off.',
          'Interrupt publicly to repeat the word three times slowly.',
          'Normalize learning by sharing a supportive word privately and reinforcing their strong main point.',
          'Tell them never to volunteer for speaking roles again.',
        ],
        correctIndex: 2,
        explanation: 'Kindness protects psychological safety and encourages continued growth rather than silence.',
      },
      {
        id: 'cp-3',
        scenario: 'You want to help a stressed friend prepare for finals, but you also have your own exam tomorrow.',
        prompt: 'How do you practice compassion with healthy boundaries?',
        options: [
          'Stay up all night doing their notes and fail your own exam.',
          'Promise to review one focused topic together for 30 minutes and share your clean summary.',
          'Cut off all communication until next month without explanation.',
          'Tell them their stress is exaggerated and walk away.',
        ],
        correctIndex: 1,
        explanation: 'Realistic, specific support helps your friend meaningfully without sacrificing your own responsibilities.',
      },
      {
        id: 'cp-4',
        scenario: 'During a community drive, volunteers realize some visitors feel uncomfortable accepting help openly.',
        prompt: 'What shows compassionate design?',
        options: [
          'Take photos of every recipient to post online for praise.',
          'Arrange discreet pick-up stations and let participants choose items privately.',
          'Announce each person’s needs loudly at the front gate.',
          'Stop offering help to anyone who hesitates.',
        ],
        correctIndex: 1,
        explanation: 'Compassion protects dignity and agency so support feels welcoming rather than exposing.',
      },
    ],
  },
  {
    id: 'resilience',
    label: 'Resilience',
    tagline: 'Recover steadily from setbacks and adapt under pressure.',
    description: 'Stay grounded during failures, separate identity from outcomes, and turn hard feedback into durable habits.',
    takeaways: [
      'A setback marks one moment in progress, never your permanent ability.',
      'Focus energy on the next controllable step instead of replaying blame.',
      'Build recovery routines (sleep, reflection, small wins) before high-stress weeks hit.',
    ],
    questions: [
      {
        id: 'rs-1',
        scenario: 'Your carefully prepared pitch is rejected during a competition final.',
        prompt: 'Which response reflects real resilience?',
        options: [
          'Decide you are bad at public speaking and never compete again.',
          'Dismiss the judges as unfair without reading a single comment.',
          'Take a brief break to reset, extract two specific lessons from the feedback, and iterate for the next round.',
          'Delete the project files so you never have to see them again.',
        ],
        correctIndex: 2,
        explanation: 'Resilient learners process disappointment honestly, then convert concrete feedback into smarter next attempts.',
      },
      {
        id: 'rs-2',
        scenario: 'Halfway through a busy exam week, you realize you cannot finish every optional reading.',
        prompt: 'What shows adaptable composure?',
        options: [
          'Panic and switch randomly between five chapters without retaining anything.',
          'Prioritize the highest-impact core concepts, complete them calmly, and protect at least basic sleep.',
          'Give up on studying completely because the plan is no longer perfect.',
          'Spend two hours complaining online about the syllabus.',
        ],
        correctIndex: 1,
        explanation: 'Adapting plans under constraint prevents burnout and maximizes real performance on what matters most.',
      },
      {
        id: 'rs-3',
        scenario: 'A mentor gives blunt feedback on a draft report you spent ten hours writing.',
        prompt: 'How do you respond resiliently?',
        options: [
          'Treat the critique as an attack on your worth as a student.',
          'Separate your effort from the revision list and ask one clarifying question to improve the weakest section.',
          'Submit the unedited draft anyway to prove a point.',
          'Stop writing long assignments entirely.',
        ],
        correctIndex: 1,
        explanation: 'Resilience keeps self-respect steady while using direct critique to raise craft quality.',
      },
      {
        id: 'rs-4',
        scenario: 'After losing a crucial match or debate, your teammates fall quiet and discouraged.',
        prompt: 'What helps rebuild group resilience?',
        options: [
          'Publicly rank teammates from best to worst.',
          'Acknowledge the disappointment honestly, recognize one effort that improved, and set one achievable goal for next week.',
          'Pretend the loss never happened and ignore the emotions in the room.',
          'Quit the team immediately to avoid feeling disappointed again.',
        ],
        correctIndex: 1,
        explanation: 'Balanced reflection restores momentum and keeps teams learning together after tough losses.',
      },
    ],
  },
  {
    id: 'ethics',
    label: 'Ethicality',
    tagline: 'Act with integrity, fairness, and honesty when shortcuts tempt you.',
    description: 'Honor commitments, credit others properly, protect privacy, and make principled choices even when nobody is watching.',
    takeaways: [
      'Integrity means keeping the same standard of honesty when unsupervised.',
      'Always credit original sources, ideas, and teammate contributions transparently.',
      'Speak up early and respectfully when a rule or choice could cause unfair harm.',
    ],
    questions: [
      {
        id: 'et-1',
        scenario: 'A friend offers to send you leaked answers for tomorrow’s graded quiz.',
        prompt: 'Which choice aligns with personal and academic ethics?',
        options: [
          'Use them secretly since nobody will likely notice.',
          'Forward the file to the whole class so everyone stays equal.',
          'Decline firmly, protect your own integrity, and focus on preparing honestly.',
          'Keep the file just in case the first question feels hard.',
        ],
        correctIndex: 2,
        explanation: 'Ethical integrity rests on earning results honestly even when shortcuts appear low-risk.',
      },
      {
        id: 'et-2',
        scenario: 'Your team report includes an idea originally proposed by a quieter teammate who could not attend the final presentation.',
        prompt: 'What is the ethical action?',
        options: [
          'Present the idea as your own since you delivered the slide.',
          'Credit the teammate clearly by name when presenting that contribution.',
          'Remove the idea so you do not have to mention them.',
          'Claim the idea came from an anonymous internet post.',
        ],
        correctIndex: 1,
        explanation: 'Giving fair credit builds trust and upholds honesty in collaborative work.',
      },
      {
        id: 'et-3',
        scenario: 'You accidentally discover a classmate’s private draft grades left open on a shared lab computer.',
        prompt: 'How should you handle the situation?',
        options: [
          'Take a photo to compare with friends later.',
          'Close the tab immediately without reading further and remind the classmate or lab staff privately if needed.',
          'Post the score in a study chat as motivation.',
          'Browse the rest of their folders out of curiosity.',
        ],
        correctIndex: 1,
        explanation: 'Respecting digital privacy protects trust and dignity even after an accidental exposure.',
      },
      {
        id: 'et-4',
        scenario: 'While summarizing research articles for an assignment, you are tempted to invent one missing statistic to make your argument sound stronger.',
        prompt: 'Why should you refuse?',
        options: [
          'Fabricated data breaks honesty and misleads readers; state the real gap transparently instead.',
          'Statistics are only checked in math classes.',
          'Inventing numbers is fine if the conclusion sounds right.',
          'Readers rarely care whether sources are accurate.',
        ],
        correctIndex: 0,
        explanation: 'Ethical communication reports evidence faithfully and acknowledges limitations openly.',
      },
    ],
  },
];

export interface LifeSkillSectionProgress {
  bestScore: number;
  totalQuestions: number;
  completedCount: number;
  lastCompletedAt: string;
}

export type LifeSkillsProgressMap = Partial<Record<LifeSkillSectionId, LifeSkillSectionProgress>>;

const LIFE_SKILLS_STORAGE_PREFIX = 'langualab:life-skills:v1:';

function storageKeyForStudent(studentId?: string): string {
  const norm = studentId ? normalizeAccessId(studentId) : 'guest';
  return `${LIFE_SKILLS_STORAGE_PREFIX}${norm || 'guest'}`;
}

export function loadLifeSkillsProgress(studentId?: string): LifeSkillsProgressMap {
  try {
    const raw = window.localStorage.getItem(storageKeyForStudent(studentId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as LifeSkillsProgressMap;
  } catch {
    return {};
  }
}

export function saveLifeSkillsSectionProgress(
  studentId: string | undefined,
  sectionId: LifeSkillSectionId,
  score: number,
  totalQuestions: number,
): LifeSkillsProgressMap {
  const current = loadLifeSkillsProgress(studentId);
  const prev = current[sectionId];
  const next: LifeSkillsProgressMap = {
    ...current,
    [sectionId]: {
      bestScore: Math.max(prev?.bestScore ?? 0, score),
      totalQuestions,
      completedCount: (prev?.completedCount ?? 0) + 1,
      lastCompletedAt: new Date().toISOString(),
    },
  };
  try {
    window.localStorage.setItem(storageKeyForStudent(studentId), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors.
  }
  return next;
}

export type LifeSkillCategoryId = 'thinking' | 'feeling' | 'collaboration';

export interface LifeSkillCategoryMeta {
  id: LifeSkillCategoryId;
  label: string;
  tagline: string;
  sectionIds: readonly LifeSkillSectionId[];
}

export const LIFE_SKILL_CATEGORIES: readonly LifeSkillCategoryMeta[] = [
  {
    id: 'thinking',
    label: 'Thinking',
    tagline: 'Practice critical thinking, problem solving, decision making, and creative innovation.',
    sectionIds: ['critical-thinking', 'problem-solving', 'innovation-creativity'],
  },
  {
    id: 'feeling',
    label: 'Feeling',
    tagline: 'Build emotional intelligence, compassion, and steady resilience.',
    sectionIds: ['emotional-awareness', 'compassion', 'resilience'],
  },
  {
    id: 'collaboration',
    label: 'Collaborating',
    tagline: 'Practice leadership, everyday ethics, and human-AI interaction.',
    sectionIds: ['leadership-skills', 'ethics', 'collaboration'],
  },
];

export function getLifeSkillCategoryForSection(sectionId: LifeSkillSectionId): LifeSkillCategoryMeta {
  return (
    LIFE_SKILL_CATEGORIES.find((cat) => cat.sectionIds.includes(sectionId)) ??
    LIFE_SKILL_CATEGORIES[0]
  );
}

export function getLifeSkillSectionsByCategory(
  categoryId: LifeSkillCategoryId,
): readonly LifeSkillSection[] {
  const cat = LIFE_SKILL_CATEGORIES.find((c) => c.id === categoryId);
  if (!cat) return [];
  return cat.sectionIds
    .map((id) => LIFE_SKILL_SECTIONS.find((sec) => sec.id === id))
    .filter((sec): sec is LifeSkillSection => Boolean(sec));
}

export function computeLifeSkillCategorySummary(
  progress: LifeSkillsProgressMap,
  categoryId: LifeSkillCategoryId,
): {
  completedSections: number;
  totalSections: number;
  percent: number;
} {
  const sections = getLifeSkillSectionsByCategory(categoryId);
  const totalSections = sections.length;
  const completedSections = sections.filter(
    (s) => (progress[s.id]?.completedCount ?? 0) > 0,
  ).length;
  const percent = totalSections > 0 ? Math.round((completedSections / totalSections) * 100) : 0;
  return { completedSections, totalSections, percent };
}

export function computeLifeSkillsCompletionPercent(progress: LifeSkillsProgressMap): {
  completedSections: number;
  totalSections: number;
  percent: number;
} {
  const totalSections = LIFE_SKILL_SECTIONS.length;
  const completedSections = LIFE_SKILL_SECTIONS.filter(
    (s) => (progress[s.id]?.completedCount ?? 0) > 0,
  ).length;
  const percent = totalSections > 0 ? Math.round((completedSections / totalSections) * 100) : 0;
  return { completedSections, totalSections, percent };
}

const CUSTOM_LIFE_SKILLS_KEY = 'langualab:life-skills:custom:v1';

export function loadCustomLifeSkillsQuestions(): CustomLifeSkillQuestion[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_LIFE_SKILLS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as CustomLifeSkillQuestion[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomLifeSkillsQuestions(items: CustomLifeSkillQuestion[]): void {
  try {
    window.localStorage.setItem(CUSTOM_LIFE_SKILLS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors.
  }
}

export function addCustomLifeSkillsQuestion(
  entry: Omit<CustomLifeSkillQuestion, 'id' | 'createdAt'>,
): CustomLifeSkillQuestion {
  const created: CustomLifeSkillQuestion = {
    ...entry,
    id: `ls-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
  };
  const next = [created, ...loadCustomLifeSkillsQuestions()];
  saveCustomLifeSkillsQuestions(next);
  return created;
}

export function removeCustomLifeSkillsQuestion(id: string): void {
  const next = loadCustomLifeSkillsQuestions().filter((q) => q.id !== id);
  saveCustomLifeSkillsQuestions(next);
}

export function getQuestionsForLifeSkillSection(
  sectionId: LifeSkillSectionId,
  options?: { assignedTeacherId?: string },
): LifeSkillQuestion[] {
  const sec = LIFE_SKILL_SECTIONS.find((s) => s.id === sectionId);
  const builtIn: LifeSkillQuestion[] = (sec?.questions ?? []).map((q) => ({
    ...q,
    source: 'clsl' as const,
    teacherName: 'CLSL',
  }));
  const normTeacher = options?.assignedTeacherId
    ? normalizeAccessId(options.assignedTeacherId)
    : '';
  const custom = loadCustomLifeSkillsQuestions().filter((q) => {
    if (q.sectionId !== sectionId) return false;
    if (q.source === 'clsl' || !q.teacherId) return true;
    if (!normTeacher) return false;
    return normalizeAccessId(q.teacherId) === normTeacher;
  });
  return [...builtIn, ...custom];
}
