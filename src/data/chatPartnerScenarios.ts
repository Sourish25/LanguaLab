export type ChatProficiencyLevel = 'Foundational' | 'Independent' | 'Proficient';

export type ChatScenarioId =
  | 'everyday-chat'
  | 'job-interview'
  | 'academic-seminar'
  | 'travel-airport'
  | 'clinic-support'
  | 'free-talk';

export interface ChatScenarioMeta {
  id: ChatScenarioId;
  title: string;
  personaName: string;
  personaRole: string;
  accentDefault: 'en-US' | 'en-GB' | 'en-IN' | 'en-AU';
  tagline: string;
  goal: string;
  focusAreas: readonly string[];
  openers: Record<ChatProficiencyLevel, string>;
  followUps: Record<ChatProficiencyLevel, readonly string[]>;
  hints: Record<ChatProficiencyLevel, readonly string[]>;
}

export interface ChatLevelConfig {
  level: ChatProficiencyLevel;
  speechRate: number;
  targetWpm: [number, number];
  minIdealWords: number;
  label: string;
  description: string;
}

export const CHAT_LEVEL_CONFIG: Record<ChatProficiencyLevel, ChatLevelConfig> = {
  Foundational: {
    level: 'Foundational',
    speechRate: 0.88,
    targetWpm: [90, 125],
    minIdealWords: 6,
    label: 'Foundational',
    description: 'Slower pacing, short clear questions, and starter sentence frames.',
  },
  Independent: {
    level: 'Independent',
    speechRate: 0.98,
    targetWpm: [115, 150],
    minIdealWords: 12,
    label: 'Independent',
    description: 'Natural everyday pace with follow-ups asking for reasons and examples.',
  },
  Proficient: {
    level: 'Proficient',
    speechRate: 1.06,
    targetWpm: [130, 175],
    minIdealWords: 18,
    label: 'Proficient',
    description: 'Authentic speed with nuanced vocabulary, counterpoints, and trade-offs.',
  },
};

export const CHAT_LEVELS: readonly ChatProficiencyLevel[] = [
  'Foundational',
  'Independent',
  'Proficient',
];

/**
 * 100% original CLSL conversation scenarios designed for real-time voice
 * coaching across everyday, campus, and workplace contexts.
 */
export const CHAT_SCENARIOS: readonly ChatScenarioMeta[] = [
  {
    id: 'everyday-chat',
    title: 'Everyday Chat',
    personaName: 'Maya',
    personaRole: 'Friendly Study Partner',
    accentDefault: 'en-GB',
    tagline: 'Relaxed chats about hobbies, routines, books, and weekend plans.',
    goal: 'Speak naturally, link thoughts clearly, and keep a friendly dialogue flowing.',
    focusAreas: ['Past & present tense', 'Linking words', 'Natural pace'],
    openers: {
      Foundational:
        'Hi there! It is great to talk with you today. What did you enjoy doing most this week?',
      Independent:
        'Hey! Glad we caught up today. Tell me about something interesting from your week and why it stood out to you.',
      Proficient:
        'Good to hear from you. Looking back at the past few days, what habit or unexpected conversation changed how you approached your routine?',
    },
    followUps: {
      Foundational: [
        'That sounds fun! Who were you with when you did that?',
        'Nice! How often do you make time for that?',
        'What do you usually like to do right after class or work?',
        'Tell me one small goal you have for this weekend.',
      ],
      Independent: [
        'That is a solid point. What made that experience different from your usual week?',
        'How do you balance free time with deadlines when things get busy?',
        'If you could change one part of your daily routine, what would you pick first?',
        'Do you think most people your age feel the same way about that?',
      ],
      Proficient: [
        'That raises an interesting trade-off. How do you decide when consistency matters more than spontaneity?',
        'Could you walk me through a specific moment that reinforced that perspective?',
        'What would someone with the opposite habit argue in favour of their approach?',
        'Looking ahead six months, how would you measure whether that habit actually worked?',
      ],
    },
    hints: {
      Foundational: [
        'This week I enjoyed...',
        'Usually after class I like to...',
        'My weekend plan is to...',
      ],
      Independent: [
        'What stood out most was... because...',
        'To stay balanced, I usually..., although sometimes...',
        'If I could change one habit, I would...',
      ],
      Proficient: [
        'On one hand..., yet in practice I find that...',
        'A concrete example from my routine is...',
        'Over the next six months, I would judge success by...',
      ],
    },
  },
  {
    id: 'job-interview',
    title: 'Job Interview',
    personaName: 'Dr. Rao',
    personaRole: 'Hiring Manager',
    accentDefault: 'en-IN',
    tagline: 'Practice introducing strengths, teamwork stories, and career goals.',
    goal: 'Answer with concrete outcomes, steady pacing, and confident professional tone.',
    focusAreas: ['Action verbs', 'Concise answers', 'Filler reduction'],
    openers: {
      Foundational:
        'Welcome, thank you for joining me. Could you tell me a little about yourself and your favourite subject or skill?',
      Independent:
        'Thank you for coming in today. To start, walk me through a recent project or team task where you made a real contribution.',
      Proficient:
        'Good to meet you. Give me a concise overview of a high-pressure challenge you helped navigate, focusing on the trade-offs behind your decision.',
    },
    followUps: {
      Foundational: [
        'Great start. What is one strength your friends or teammates notice in you?',
        'Tell me about a time you helped someone solve a small problem.',
        'Why are you excited to learn and grow in this role?',
        'How do you stay organized before a deadline?',
      ],
      Independent: [
        'What specific obstacle came up during that task, and how did you handle it?',
        'If you had to redo that project tomorrow, what would you improve?',
        'How do you handle feedback when a teammate disagrees with your idea?',
        'Where do you hope to sharpen your skills over the next year?',
      ],
      Proficient: [
        'What measurable result confirmed that your approach succeeded rather than luck?',
        'How do you earn trust when collaborating with people who have competing priorities?',
        'Tell me about a mistake you caught early and the system you built to prevent it recurring.',
        'Why should our team choose your approach over a more conventional candidate profile?',
      ],
    },
    hints: {
      Foundational: [
        'My biggest strength is... because...',
        'One time I helped my team by...',
        'I stay organized by writing down...',
      ],
      Independent: [
        'The main challenge was..., so I decided to...',
        'Looking back, I would improve... by...',
        'When teammates disagree, I listen first and then...',
      ],
      Proficient: [
        'We measured success through..., which improved by...',
        'The key trade-off was between... and..., so I prioritized...',
        'To prevent the issue from returning, I introduced...',
      ],
    },
  },
  {
    id: 'academic-seminar',
    title: 'Academic Seminar',
    personaName: 'Prof. Vance',
    personaRole: 'Seminar Mentor',
    accentDefault: 'en-US',
    tagline: 'Defend opinions on technology, education, climate, and ethics aloud.',
    goal: 'Build structured arguments with reasons, evidence, and counterpoints.',
    focusAreas: ['Argument framing', 'Transition words', 'Academic vocabulary'],
    openers: {
      Foundational:
        'Welcome to our short seminar. Do you think phones help students study, or do they distract them more?',
      Independent:
        'Today we are examining digital focus. How should universities balance online learning tools with distraction-free study habits?',
      Proficient: [
        'Let us examine a timely tension: as automated tools accelerate drafting and research, what core intellectual skill should universities refuse to outsource?',
      ][0],
    },
    followUps: {
      Foundational: [
        'Interesting idea. Can you give one simple example from school?',
        'What rule would you set for phones in the classroom?',
        'Do you learn better alone or in a small group?',
        'Why do you think reading every day helps students?',
      ],
      Independent: [
        'You raised a clear claim. What evidence or campus observation supports that view?',
        'How would you respond to a student who strongly disagrees with your proposal?',
        'Does your answer change for younger learners compared to university students?',
        'What practical habit could test that idea over one month?',
      ],
      Proficient: [
        'Let us stress-test that premise. Under what conditions would your argument break down?',
        'How do we distinguish genuine efficiency from shallow cognitive shortcuts in that setting?',
        'What unintended consequence might arise if institutions adopted your policy overnight?',
        'Synthesize your stance in one sentence a sceptical reviewer could not easily dismiss.',
      ],
    },
    hints: {
      Foundational: [
        'I think phones distract students because...',
        'One example from my class is...',
        'I learn better when I study...',
      ],
      Independent: [
        'My view is supported by the fact that...',
        'Although some students argue..., I still believe...',
        'A practical experiment over one month would be...',
      ],
      Proficient: [
        'My argument holds unless..., in which case...',
        'The sharper distinction here is between... and...',
        'One unintended consequence could be..., mitigated by...',
      ],
    },
  },
  {
    id: 'travel-airport',
    title: 'Travel & Airport',
    personaName: 'Liam',
    personaRole: 'Station & Hotel Coordinator',
    accentDefault: 'en-AU',
    tagline: 'Handle bookings, gate changes, lost bags, and polite city directions.',
    goal: 'Ask clear, polite questions and confirm times, numbers, and next steps.',
    focusAreas: ['Polite requests', 'Numbers & times', 'Question clarity'],
    openers: {
      Foundational:
        'Good afternoon, welcome to the information desk. How can I help you with your trip today?',
      Independent:
        'Hello there. I see the evening express train to Melbourne has just moved platforms. What details do you need checked?',
      Proficient:
        'Welcome to the service lounge. With two connecting flights delayed by coastal fog, what constraints should we prioritize as we rebook your itinerary?',
    },
    followUps: {
      Foundational: [
        'Sure thing. What time do you need to arrive there?',
        'Do you have one suitcase or two bags with you?',
        'Would you prefer a window seat or an aisle seat?',
        'Do you need directions to the nearest bus stop or cafe?',
      ],
      Independent: [
        'Could you confirm your booking reference and whether you prefer a refund or the next morning route?',
        'If there is a forty-minute wait, would you like suggestions for quiet seating or luggage storage?',
        'Should I arrange a confirmation email and a backup text alert for the gate update?',
        'What else should I note about your hotel check-in time tonight?',
      ],
      Proficient: [
        'Balancing arrival reliability against seat class, which compromise works best if the direct flight fills up?',
        'Would you like written documentation of the delay for your travel insurance or employer claim?',
        'If we route you via an earlier hub, are you comfortable with a fifty-minute international transfer window?',
        'Is there any accessibility or schedule constraint I should lock in before issuing the revised ticket?',
      ],
    },
    hints: {
      Foundational: [
        'Excuse me, could you tell me where...?',
        'I need to arrive before...',
        'I would prefer a window seat because...',
      ],
      Independent: [
        'Could you confirm whether the next route leaves at...?',
        'I would rather rebook than refund, provided that...',
        'Please send the update to... and note my check-in time.',
      ],
      Proficient: [
        'Given my tight schedule, I would prioritize... over...',
        'Please issue written confirmation of the delay so I can...',
        'A fifty-minute transfer feels viable as long as...',
      ],
    },
  },
  {
    id: 'clinic-support',
    title: 'Clinic & Support',
    personaName: 'Priya',
    personaRole: 'Campus Support Coordinator',
    accentDefault: 'en-IN',
    tagline: 'Book appointments, describe issues calmly, and clarify follow-up steps.',
    goal: 'Communicate needs clearly, accurately, and politely without rushing.',
    focusAreas: ['Clear descriptions', 'Modal verbs', 'Calm delivery'],
    openers: {
      Foundational:
        'Hello, welcome to the campus support desk. How can I assist you today?',
      Independent:
        'Good morning! Are you calling to book an appointment, reschedule an existing slot, or check on a support request?',
      Proficient:
        'Good afternoon. I understand you need to coordinate a schedule adjustment around an urgent commitment. Walk me through the exact timeline and constraints.',
    },
    followUps: {
      Foundational: [
        'No problem. Which day works best for you this week?',
        'Morning or afternoon would be easier for your timetable?',
        'Can you spell your full name or share a short note about what you need?',
        'Would you like a reminder message the day before?',
      ],
      Independent: [
        'That helps clarify things. Could you tell me when this issue started and whether anything else is affected?',
        'If our Thursday slot is full, would a brief video check-in on Friday morning work instead?',
        'Should I notify your course coordinator once the revised slot is confirmed?',
        'Do you have any questions about what to bring to the appointment?',
      ],
      Proficient: [
        'Let us confirm documentation requirements so there are no administrative delays next week.',
        'Which deadline carries the highest priority if we stagger your follow-ups across two days?',
        'Would you prefer written confirmation outlining every step agreed on today?',
        'Is there any lingering concern we should address before closing this request?',
      ],
    },
    hints: {
      Foundational: [
        'I would like to book an appointment for...',
        'Afternoon works better because I have...',
        'Yes, please send me a reminder.',
      ],
      Independent: [
        'This started on... and it has affected...',
        'A video check-in on Friday works as long as...',
        'Could you confirm what documents I should bring?',
      ],
      Proficient: [
        'To prevent administrative delays, could you confirm whether...?',
        'Staggering the follow-ups makes sense if we prioritize...',
        'A concise written summary of the next steps would be ideal.',
      ],
    },
  },
  {
    id: 'free-talk',
    title: 'Free Talk (Any Topic)',
    personaName: 'Asha',
    personaRole: 'Adaptive Speaking Coach',
    accentDefault: 'en-US',
    tagline: 'Talk freely about any topic you love while receiving live coaching.',
    goal: 'Speak spontaneously for several turns with clear grammar and confident flow.',
    focusAreas: ['Spontaneous thinking', 'Vocabulary range', 'Self-correction'],
    openers: {
      Foundational:
        'Welcome to Free Talk! Pick any topic you like, such as food, sports, movies, or travel, and tell me why you like it.',
      Independent:
        'Ready for an open conversation? Bring up any topic on your mind today, from science and music to life skills or future plans.',
      Proficient: [
        'The floor is completely yours. Introduce any idea, debate, book, or real-world problem worth unpacking, and we will explore it together.',
      ][0],
    },
    followUps: {
      Foundational: [
        'I love hearing about that! What is the best part of it for you?',
        'When did you first get interested in that topic?',
        'Would you recommend it to a friend? Why?',
        'Tell me one more interesting fact about it.',
      ],
      Independent: [
        'That is a thoughtful angle. How did your view on that develop over time?',
        'What common misconception do people hold about that topic?',
        'How does that connect to something you are studying or building right now?',
        'What question about it still makes you curious?',
      ],
      Proficient: [
        'You framed that clearly. What counter-evidence would make you revise your conclusion?',
        'Where do you see the biggest gap between theory and real-world execution there?',
        'If you had to teach that concept to a sceptical beginner in two minutes, what analogy would you pick?',
        'What next milestone or shift in that space matters most over the coming decade?',
      ],
    },
    hints: {
      Foundational: [
        'Today I want to talk about... because...',
        'I first became interested in it when...',
        'I would recommend it because...',
      ],
      Independent: [
        'One misconception people have is..., whereas in reality...',
        'Over time my view shifted after...',
        'What still makes me curious is...',
      ],
      Proficient: [
        'I would revise my stance if evidence showed...',
        'The clearest gap between theory and practice appears when...',
        'A simple analogy for explaining this is...',
      ],
    },
  },
];

export function getChatScenario(id: ChatScenarioId): ChatScenarioMeta {
  return CHAT_SCENARIOS.find((s) => s.id === id) ?? CHAT_SCENARIOS[0];
}

export const SPOKEN_VOCAB_UPGRADES: Record<string, string> = {
  good: 'effective',
  bad: 'challenging',
  very: 'especially',
  really: 'genuinely',
  big: 'significant',
  nice: 'thoughtful',
  stuff: 'details',
  thing: 'aspect',
  things: 'factors',
  help: 'support',
  helps: 'supports',
  important: 'essential',
  hard: 'demanding',
  easy: 'straightforward',
};
