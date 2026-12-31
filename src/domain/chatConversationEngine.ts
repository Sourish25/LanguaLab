import {
  SPOKEN_TOPIC_BANK,
  type TopicDialoguePack,
} from '../data/chatPartnerKnowledge';
import {
  getChatScenario,
  type ChatProficiencyLevel,
  type ChatScenarioId,
} from '../data/chatPartnerScenarios';
import type { ContextRelevanceStatus } from './chatGuardrails';
import { countWords } from './writingSpeaking';

export type DetectedIntent =
  | 'empty'
  | 'greeting'
  | 'confused'
  | 'farewell'
  | 'short-yes'
  | 'short-no'
  | 'short-minimal'
  | 'question'
  | 'negative'
  | 'positive'
  | 'story'
  | 'plan'
  | 'opinion'
  | 'statement';

export interface ConversationMemory {
  turnCount: number;
  activeTopicId: string | null;
  topicDepth: number;
  visitedTopics: string[];
  usedReplyKeys: string[];
  lastEmotion: 'positive' | 'negative' | 'neutral';
  lastPartnerText: string;
  lastSimplerText: string;
  lastExampleReply: string;
  lastHints: string[];
  scenarioStage: number;
  luggageTraceOpened?: boolean;
}

export interface PartnerTurnOutput {
  text: string;
  simplerText: string;
  exampleReply: string;
  hints: string[];
  intent: DetectedIntent;
  topicId: string | null;
  nextMemory: ConversationMemory;
}

const WEAK_INCIDENTAL_TERMS = new Set([
  'class', 'classes', 'work', 'working', 'friend', 'friends', 'morning', 'night', 'evening',
  'day', 'week', 'weekend', 'home', 'college', 'school', 'office', 'team', 'people', 'time',
  'today', 'tomorrow', 'yesterday', 'busy', 'good', 'bad',
]);

// High-precision distress/negative-event patterns (avoids false hits on "counter-argument", "fight scene", "stayed up late")
const NEGATIVE_EVENT_RE =
  /\b(crash(?:ed)?|broken|left without me|passed away|died|(?:had|big|huge|bad)\s+(?:an?\s+)?(?:argument|fight)|(?:argued|fought)\s+with|broke up|sick|fever|headache|vomit|injury|pain|dizzy|faint(?:ed)?|passed out|stuck|delay(?:ed)?|rejected|fired|scolded|panic|depressed|hopeless|tensed|burnt out|burned out|burnout|overwhelmed|anxious|anxiety|worried|nervous|stressed|stressful|exhausted|tired|frustrated|angry|annoyed|upset|sad|lonely|terrible|awful|bad day|struggling)\b/i;

const EXAM_FAIL_RE = /\bfail(?:ed)?\s+(?:my|the|an|that|this)?\s*(?:exam|test|class|paper|subject|course|semester|quiz)\b/i;
const GENERAL_FAIL_RE = /\bfail(?:ed)?\b(?!\s+to\s+(?:mention|notice|add|include))/i;

const NEGATED_NEGATIVE_RE =
  /\b(?:not|wasn['’]?t|weren['’]?t|isn['’]?t|aren['’]?t|never|hardly|barely|no longer)\s+(?:\w+\s+)?(stressed|anxious|worried|nervous|sad|upset|angry|tired|exhausted|frustrated|depressed|overwhelmed|lonely|scared|afraid|sick)\b/i;

const NEGATED_POSITIVE_EMOTION_RE =
  /\b(?:not|never|wasn['’]?t|weren['’]?t|isn['’]?t|aren['’]?t|hardly|barely)\s+(?:\w+\s+)?(happy|great|good|well|okay|ok|excited|proud|confident|motivated|calm|relaxed|thrilled|delighted)\b/i;

const POSITIVE_CUE_RE =
  /\b(love|loved|amazing|awesome|excited|proud|great|happy|thrilled|delighted|won|passed|enjoyed|fun|best|fantastic|glad|good news|cheerful|energized|grateful)\b/i;

export function createInitialConversationMemory(
  openerText: string,
  level: ChatProficiencyLevel,
  scenarioId: ChatScenarioId,
): ConversationMemory {
  const scenario = getChatScenario(scenarioId);
  return {
    turnCount: 0,
    activeTopicId: null,
    topicDepth: 0,
    visitedTopics: [],
    usedReplyKeys: [],
    lastEmotion: 'neutral',
    lastPartnerText: openerText,
    lastSimplerText: scenario.openers.Foundational,
    lastExampleReply: buildInitialExample(scenarioId, level),
    lastHints: [...scenario.hints[level]],
    scenarioStage: 0,
    luggageTraceOpened: false,
  };
}

export function buildInitialExample(scenarioId: ChatScenarioId, level: ChatProficiencyLevel): string {
  const examples: Record<ChatScenarioId, Record<ChatProficiencyLevel, string>> = {
    'everyday-chat': {
      Foundational: 'This week I enjoyed playing badminton with my friends in the evening.',
      Independent: 'I started going for morning walks without my phone, and it honestly made my whole day feel calmer.',
      Proficient: 'I changed when I check messages in the morning, which gave me an uninterrupted hour to think before the day took over.',
    },
    'job-interview': {
      Foundational: 'My name is Priya, and my favourite subject is computer science because I enjoy solving problems.',
      Independent: 'Last semester I helped lead a four-person lab project. I organised our weekly tasks so we finished two days ahead of deadline.',
      Proficient: 'During a tight campus launch, we chose reliability over extra features, cutting last-minute bugs in half.',
    },
    'academic-seminar': {
      Foundational: 'I think phones distract students more because notifications make it hard to read one page.',
      Independent: 'Universities should keep online research tools available while encouraging phone-free study blocks during lectures.',
      Proficient: 'Automation should handle repetitive lookup, never critical evaluation. Students still need to interrogate sources and defend reasoning live.',
    },
    'travel-airport': {
      Foundational: 'Excuse me, could you tell me which platform my train leaves from and what time it arrives?',
      Independent: 'Could you confirm my updated departure gate and whether my checked bag will transfer automatically?',
      Proficient: 'I need to reach my morning meeting on time, so please prioritise the earliest confirmed route over seat preference.',
    },
    'clinic-support': {
      Foundational: 'Hello, I would like to book an appointment for tomorrow afternoon if a slot is free.',
      Independent: 'I need to reschedule my Thursday check-in to Friday morning because I have an exam clash.',
      Proficient: 'I have an urgent scheduling conflict this week. Could we confirm the earliest replacement slot and send a brief written summary?',
    },
    'free-talk': {
      Foundational: 'I want to talk about movies because I watched a really fun story last night.',
      Independent: 'Lately I have been thinking about why procrastination hits hardest right before important deadlines.',
      Proficient: 'I want to unpack why building small daily habits outperforms dramatic bursts of motivation over the long run.',
    },
  };
  return examples[scenarioId][level];
}

function sanitize(raw: string): string {
  return raw.replace(/\u2014/g, '-').replace(/\s+/g, ' ').trim();
}

function detectEmotion(raw: string): 'positive' | 'negative' | 'neutral' {
  const lower = raw.toLowerCase();
  // Remove negated negative phrases ("wasn't stressed", "not tired") before testing negative cues
  const stripped = lower.replace(NEGATED_NEGATIVE_RE, ' ');
  if (NEGATED_POSITIVE_EMOTION_RE.test(stripped)) {
    return 'negative';
  }
  if (EXAM_FAIL_RE.test(stripped) || GENERAL_FAIL_RE.test(stripped) || NEGATIVE_EVENT_RE.test(stripped)) {
    return 'negative';
  }
  // Treat mild taste preferences ("don't like spicy food") as neutral, not distress
  const withoutDislikes = stripped.replace(/\b(?:don['’]?t|didn['’]?t|do not)\s+(?:really\s+)?(?:like|love|enjoy)\b/g, ' ');
  if (POSITIVE_CUE_RE.test(withoutDislikes)) {
    return 'positive';
  }
  return 'neutral';
}

function matchTopic(
  text: string,
  scenarioId: ChatScenarioId,
  activeTopicId: string | null = null,
  topicDepth = 0,
  emotion: 'positive' | 'negative' | 'neutral' = 'neutral',
): TopicDialoguePack | null {
  const lower = text.toLowerCase();
  const pivotRe = /\b(anyway|by the way|btw|changing topic|different topic|talk about|speaking of|on another note)\b/;
  const isExplicitPivot = pivotRe.test(lower);

  const scored: Array<{ pack: TopicDialoguePack; hits: number; terms: string[] }> = [];
  for (const pack of SPOKEN_TOPIC_BANK) {
    if (scenarioId === 'job-interview' && pack.id === 'sports' && !/\b(cricket|football|soccer|basketball|tennis|badminton|gym|workout|run|swim|match|tournament|ipl)\b/.test(lower)) {
      continue;
    }
    if (pack.id === 'mood-positive' && emotion === 'negative') continue;
    if (pack.id === 'wellbeing' && emotion === 'positive') continue;

    const globalRe = new RegExp(pack.pattern.source, 'gi');
    const matches = lower.match(globalRe) ?? [];
    if (matches.length > 0) {
      scored.push({ pack, hits: matches.length, terms: matches.map((m) => m.toLowerCase()) });
    }
  }

  if (scored.length === 0) return null;

  scored.sort((a, b) => {
    if (emotion === 'negative') {
      if (a.pack.id === 'wellbeing' && b.pack.id !== 'wellbeing') return -1;
      if (b.pack.id === 'wellbeing' && a.pack.id !== 'wellbeing') return 1;
    }
    if (emotion === 'positive') {
      if (a.pack.id === 'mood-positive' && b.pack.id !== 'mood-positive') return -1;
      if (b.pack.id === 'mood-positive' && a.pack.id !== 'mood-positive') return 1;
    }
    if (b.hits !== a.hits) return b.hits - a.hits;
    const aWeak = a.terms.every((t) => WEAK_INCIDENTAL_TERMS.has(t));
    const bWeak = b.terms.every((t) => WEAK_INCIDENTAL_TERMS.has(t));
    if (aWeak !== bWeak) return aWeak ? 1 : -1;
    if (scenarioId === 'job-interview' && a.pack.id === 'career') return -1;
    if (scenarioId === 'job-interview' && b.pack.id === 'career') return 1;
    return 0;
  });

  const best = scored[0];

  if (
    activeTopicId &&
    topicDepth < 3 &&
    best.pack.id !== activeTopicId &&
    !isExplicitPivot &&
    best.hits === 1 &&
    best.terms.every((t) => WEAK_INCIDENTAL_TERMS.has(t)) &&
    emotion !== 'negative'
  ) {
    return SPOKEN_TOPIC_BANK.find((p) => p.id === activeTopicId) ?? best.pack;
  }

  return best.pack;
}

export function detectTurnIntent(raw: string): DetectedIntent {
  const lower = raw.trim().toLowerCase();
  const wc = countWords(lower);
  if (wc === 0) return 'empty';

  if (/^(huh|what)\??$/.test(lower) || /\b(what do you mean|don['’]?t understand|do not understand|too fast|can you repeat|say that again|repeat please|pardon|confused|help me reply|what should i say)\b/.test(lower)) {
    return 'confused';
  }
  if (/\b(bye|goodbye|see you|gotta go|have to go|that['’]?s all|thanks for chatting|end chat|stop now)\b/.test(lower) && wc <= 8) {
    return 'farewell';
  }
  const hasUrgentOrTopic =
    NEGATIVE_EVENT_RE.test(lower) ||
    EXAM_FAIL_RE.test(lower) ||
    /\b(lost|missing|flight|train|bag|luggage|appointment|reschedule|cancel|exam|project|cricket|movie|music|food|travel|interview)\b/.test(lower);
  if (/^(hi+|hey+|hello+|heya|yo|good morning|good afternoon|good evening|how are you|what['’]?s up|whats up|sup|greetings)\b/.test(lower) && wc <= 4 && !hasUrgentOrTopic) {
    return 'greeting';
  }
  if (/^(yes|yeah|yep|yup|sure|of course|definitely|totally|true|right|ok|okay|fine|sounds good|yes please|ok thanks|sure thing)[.!\s]*$/.test(lower)) {
    return 'short-yes';
  }
  if (/^(no|nope|nah|not really|never|nothing|none|i don['’]?t know|idk|not sure|no thanks|maybe|sort of)[.!\s]*$/.test(lower)) {
    return 'short-no';
  }
  if (/\?\s*$/.test(lower) || /^(what|why|how|where|when|who|which|do you|can you|could you|would you|should i|is it|are you|will you)\b/.test(lower)) {
    return 'question';
  }
  const emotion = detectEmotion(lower);
  if (emotion === 'negative') return 'negative';
  if (wc <= 2) return 'short-minimal';
  if (emotion === 'positive') return 'positive';
  if (/\b(yesterday|last (?:week|month|year|night|weekend|time|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|went|visited|happened|met|watched|played|saw|decided|told me|called me)\b/.test(lower)) {
    return 'story';
  }
  if (/\b(going to|gonna|plan to|planning to|want to|hope to|will try|tomorrow|next week|next month|dream of|aim to)\b/.test(lower)) {
    return 'plan';
  }
  if (/\b(i think|i believe|in my opinion|personally|i agree|i disagree|should|shouldn['’]?t|better than|prefer|rather than)\b/.test(lower)) {
    return 'opinion';
  }
  return 'statement';
}

function pickUnused<T>(options: readonly T[], keyPrefix: string, used: readonly string[]): { value: T; key: string } {
  for (let i = 0; i < options.length; i += 1) {
    const key = `${keyPrefix}:${i}`;
    if (!used.includes(key)) return { value: options[i], key };
  }
  const idx = used.length % options.length;
  return { value: options[idx], key: `${keyPrefix}:${idx}` };
}

function answerUserQuestion(
  lower: string,
  scenarioId: ChatScenarioId,
  level: ChatProficiencyLevel,
  memory: ConversationMemory,
): string | null {
  if (/^really\??$/.test(lower)) {
    return 'Yeah - what surprised you most about that?';
  }
  if (/^why\??$/.test(lower)) {
    return memory.lastPartnerText.includes('?')
      ? 'Mostly because a specific reason or moment makes the story feel much more vivid than a short answer. Give it one quick line!'
      : 'Because small patterns tend to compound faster than one-off bursts of effort. Do you see that in your own week?';
  }
  if (/\bhow are you\b|\bhow['’]?s it going\b|\bhow do you do\b/.test(lower)) {
    return 'Doing well, thanks for asking! Glad we get to practice together today.';
  }
  if (/\bwhat['’]?s your name\b|\bwho are you\b/.test(lower)) {
    const meta = getChatScenario(scenarioId);
    return `I am ${meta.personaName}, your ${meta.personaRole.toLowerCase()} for this session.`;
  }
  if ((scenarioId === 'everyday-chat' || scenarioId === 'free-talk') && /\bwhat should i (?:do|say|talk about)\b|\bany ideas?\b/.test(lower)) {
    return level === 'Foundational'
      ? 'Start with something simple from today: what you did, something you watched, or one plan for this week.'
      : 'Pick one real moment from your week, say what happened, and add one sentence on why it mattered to you.';
  }
  if (/\b(?:recommend|suggest)\b/.test(lower)) {
    if (scenarioId === 'travel-airport') {
      return 'For reliability, pick the next direct route even if seats are tighter; it reduces the risk of another missed connection. Does that work?';
    }
    if (/\b(movie|film|anime|series|show)\b/.test(lower)) {
      return 'Look for tightly written dramas or sports documentaries where the pacing never wastes a scene. What genre pulls you in most?';
    }
    if (/\bbook|novel\b/.test(lower)) {
      return 'Short non-fiction with vivid stories or crisp character novels are easiest to stick with on busy weeks. Do you prefer fiction or non-fiction?';
    }
    if (/\b(food|dish|meal|chai|coffee|cafe|restaurant)\b/.test(lower)) {
      return 'Simple roasted veggies, spicy noodles, or a quiet spot with fresh filter coffee never miss. What flavours do you lean toward?';
    }
    if (/\b(place|trip|city|travel|destination)\b/.test(lower)) {
      return 'A smaller hill town or coastal city with walkable neighbourhoods beats overcrowded tourist hubs. Are you picturing mountains or sea?';
    }
    return 'Start with the smallest realistic option you can test this week before committing big. What sounds easiest to try first?';
  }
  if (/\bdo you (?:watch|play|listen|read|cook|use|have|like)\b/.test(lower)) {
    if (/\bcricket|football|soccer|sport|badminton\b/.test(lower)) {
      return 'I follow highlights and tense finishes mostly; momentum flips fast in the final minutes. Do you prefer playing or watching live?';
    }
    if (/\bmovie|film|anime|series|show\b/.test(lower)) {
      return 'I lean toward character-driven dramas and sharp thrillers. What was the last one you finished?';
    }
    if (/\bbook|read\b/.test(lower)) {
      return 'Mostly essays and readable biographies that change how you see everyday choices. What is on your desk right now?';
    }
    if (/\bmusic|song|playlist\b/.test(lower)) {
      return 'Calm instrumental tracks when working, acoustic or classic rock when unwinding. What sits at the top of your playlist?';
    }
    if (/\b(food|chai|coffee|tea|cook)\b/.test(lower)) {
      return 'Strong morning coffee and warm spiced chai in the evening are hard to beat. Which side are you on?';
    }
    if (/\b(ai|chatgpt|gemini|app|tech)\b/.test(lower)) {
      return 'They are great for brainstorming and checking blind spots, as long as you still think for yourself. How do you use them most?';
    }
    return 'I enjoy comparing different perspectives on it. What draws you to it most?';
  }
  if (/\b(what do you think|what about you|your opinion)\b/.test(lower)) {
    if (scenarioId === 'job-interview') {
      return 'As an interviewer, I care most about clear ownership and honest reflection on what went wrong. How do you usually respond to tough feedback?';
    }
    if (scenarioId === 'academic-seminar') {
      return 'I lean toward setting clear boundaries rather than banning tools outright, because students still need self-control habits. Does that match what you have seen?';
    }
    return 'Usually steady small steps beat dramatic all-at-once plans. What has worked better in your own experience?';
  }
  if (scenarioId === 'travel-airport') {
    if (/\b(washroom|restroom|toilet|baggage claim|cafe|food|lounge|exit)\b/.test(lower)) {
      return 'Head straight past Gate B4: the lounge and cafe are on your left, and the restrooms and exit signs sit just beyond. Need anything else before boarding?';
    }
    if (/\brefund\b/.test(lower)) {
      return 'Yes, a full refund to your original payment method takes 3 to 5 business days, or I can issue an instant rebooking voucher. Which do you prefer?';
    }
    if (/\bgate|flight|boarding\b/.test(lower)) {
      return 'The revised flight departs from Gate B12 in forty minutes, and boarding closes fifteen minutes prior. Should I send a gate alert to your phone?';
    }
    if (/\bplatform|train|route|time|where\b/.test(lower)) {
      return level === 'Proficient'
        ? 'The next confirmed connecting departure leaves from Gate B12 in forty minutes. Should I lock in that transfer?'
        : 'The updated express train leaves from Platform 4 in twenty-five minutes. Would you like a window or aisle seat?';
    }
  }
  if (scenarioId === 'clinic-support') {
    if (/\b(?:medicine|tablet|dose|painkiller|eat|drink|what should i do)\b/.test(lower)) {
      return 'I cannot prescribe medication over chat, though a clinician can advise you safely during a check-in. Would today afternoon or tomorrow morning work?';
    }
    if (/\b(slot|available|appointment|book|open|desk|visit|bring|document)\b/.test(lower)) {
      return 'I have tomorrow at 11:00 AM or Friday at 3:30 PM open. Please bring your student ID if you visit in person. Which slot suits you?';
    }
  }
  if (scenarioId === 'job-interview' && memory.scenarioStage >= 3) {
    if (/\b(wrap up|no questions?|thank you|thanks|that is all|all good)\b/.test(lower)) {
      return 'Thank you for speaking with me today. You shared thoughtful examples - tap End & Review Session whenever you want your coaching summary.';
    }
    if (/\b(feedback|review|team|collaborat|culture)\b/.test(lower)) {
      return 'Our team runs short weekly reviews where everyone shares one win, one risk, and one lesson so nobody feels blindsided. Any other question before we wrap up?';
    }
    if (/\b(challenge|quarter|priority|focus)\b/.test(lower)) {
      return 'This quarter our top priority is improving reliability without slowing delivery down. Does that kind of work excite you?';
    }
    return 'In the first ninety days, success means shipping one dependable improvement, flagging blockers early, and learning how the team reviews work. Does that fit what you are looking for?';
  }
  return null;
}

function buildScenarioSpecificTurn(
  scenarioId: ChatScenarioId,
  level: ChatProficiencyLevel,
  lower: string,
  intent: DetectedIntent,
  emotion: 'positive' | 'negative' | 'neutral',
  memory: ConversationMemory,
): { text: string; simpler: string; example: string; hints: string[]; nextStage: number; key: string } | null {
  if (scenarioId === 'job-interview') {
    const stage = memory.scenarioStage;
    if (intent === 'negative' && /\b(nervous|anxious|scared|blank|blanking|worried|stressed|panic)\b/.test(lower)) {
      return {
        text: 'Take a breath, there is no rush here. Start simple: tell me one class project or group task you enjoyed helping with.',
        simpler: 'Take your time. Tell me about one small project you worked on.',
        example: 'Last term I worked on a group presentation where I organised our slides and practiced the opening.',
        hints: ['One project I enjoyed was...', 'My part in the team was...', 'We finished it by...'],
        nextStage: stage,
        key: `interview:calm:${memory.turnCount}`,
      };
    }

    if (stage >= 4 || (stage >= 3 && /\?/.test(lower))) {
      if (/\b(wrap up|no questions?|thank you|thanks|that is all|all good|done)\b/.test(lower) && !/\?/.test(lower)) {
        return {
          text: 'Thank you for your time today. Tap End & Review Session whenever you are ready to look over your coaching feedback.',
          simpler: 'Thanks for chatting! Tap End & Review Session to see your feedback.',
          example: 'Thank you for the interview.',
          hints: ['I am ready to end and review.'],
          nextStage: 4,
          key: `interview:done:${memory.turnCount}`,
        };
      }
      return {
        text: 'Our team runs short weekly reviews where everyone shares one win, one risk, and one lesson so nobody feels blindsided. Any other question before we wrap up?',
        simpler: 'We meet once a week to share wins and help each other early. Any other question?',
        example: 'That sounds supportive. I am ready to wrap up and review.',
        hints: ['That sounds helpful, thank you.', 'What is the team focused on this quarter?', 'I am ready to wrap up and review.'],
        nextStage: 4,
        key: `interview:closing:${memory.turnCount}`,
      };
    }

    const stages = [
      {
        match: /\b(strength|project|built|build|app|apps|led|team|helped|created|worked|managed|experience|degree|study|studying|student|year|fresher|graduat|computer|coding|science|design|business|role|position|background|learn)\b/,
        Foundational: 'That gives me a clear picture. What was one problem you ran into during that work, and how did you fix it?',
        Independent: 'Good context. Walk me through the hardest obstacle that came up there, and what you specifically did to resolve it.',
        Proficient: 'Solid setup. What was the riskiest decision you made on that project, and what evidence told you it was the right call?',
        simpler: 'What problem happened there, and how did you fix it?',
        example: 'Our biggest problem was running late on testing, so I split the remaining bugs across the team and we finished on time.',
        hints: ['One challenge we faced was...', 'My specific role was to...', 'Because of that change, we...'],
      },
      {
        match: /.*/,
        Foundational: 'Okay, what do you do when a teammate disagrees with your idea?',
        Independent: 'If you had to repeat that exact task tomorrow, what is one thing you would change?',
        Proficient: 'How would you handle a teammate who pushed back sharply against that approach in front of stakeholders?',
        simpler: 'What would you do differently next time?',
        example: 'I would listen to their concern first, compare both options against our goal, and test the simplest version together.',
        hints: ['If I did it again, I would...', 'When someone disagrees, I start by...', 'One metric I would track is...'],
      },
      {
        match: /.*/,
        Foundational: 'Why are you interested in growing in this role?',
        Independent: 'Where do you want to stretch your skills most over the next twelve months?',
        Proficient: 'Looking twelve months ahead, what gap in your current skillset are you most focused on closing?',
        simpler: 'What skill do you want to learn in this job?',
        example: 'Over the next year, I want to get stronger at presenting technical decisions clearly to non-technical teammates.',
        hints: ['Over the next year I want to...', 'I am drawn to this role because...', 'The skill I am sharpening now is...'],
      },
      {
        match: /.*/,
        Foundational: 'Thanks for sharing that. Do you have any question for me about the team?',
        Independent: 'That wraps up my main questions. What is one question you would want to ask me about how this team works?',
        Proficient: 'Before we close, what sharp question would you ask to decide whether this team fits how you do your best work?',
        simpler: 'Do you want to ask me a question about the job?',
        example: 'What does a successful first ninety days look like for someone stepping into this role?',
        hints: ['What does success look like in the first 90 days?', 'How does the team share feedback?', 'What is the biggest challenge this quarter?'],
      },
    ];
    if (stage < stages.length) {
      const s = stages[stage];
      if (stage > 0 || s.match.test(lower)) {
        return {
          text: s[level],
          simpler: s.simpler,
          example: s.example,
          hints: s.hints,
          nextStage: stage + 1,
          key: `interview:${stage}`,
        };
      }
    }
  }

  if (scenarioId === 'academic-seminar') {
    if (
      intent === 'empty' ||
      intent === 'confused' ||
      intent === 'farewell' ||
      intent === 'greeting' ||
      intent === 'short-yes' ||
      intent === 'short-no' ||
      intent === 'short-minimal' ||
      emotion === 'negative'
    ) {
      return null;
    }
    const stage = memory.scenarioStage;
    const semStages = [
      {
        Foundational: 'Fair point. Can you give one real example from your own school or college?',
        Independent: 'Clear claim. What specific campus observation or evidence backs that up best?',
        Proficient: 'Sharp premise. Under what real-world condition would that argument break down?',
        simpler: 'Can you give one simple example from school?',
        example: 'During exams last semester, turning off notifications helped me finish revising in half the time.',
        hints: ['One example from my class is...', 'I noticed this when...', 'What convinced me was...'],
      },
      {
        Foundational: 'How would you answer a classmate who thinks the opposite?',
        Independent: 'How would you push back calmly against someone who strongly disagrees with you?',
        Proficient: 'What is the strongest counter-argument to your stance, and how would you address it?',
        simpler: 'What would someone who disagrees say?',
        example: 'Some students say phones help them check notes fast, yet most still lose focus to pop-up alerts.',
        hints: ['Someone who disagrees might say...', 'Even though that is fair, I still think...', 'The bigger risk is...'],
      },
      {
        Foundational: 'Good discussion. Summarise your final rule in one short sentence.',
        Independent: 'If you had to test your policy for one month, how would you measure whether it actually worked?',
        Proficient: 'Synthesise your position in one crisp sentence a sceptical reviewer could not easily dismiss.',
        simpler: 'Say your main idea in one short sentence.',
        example: 'Keep digital tools for research, not constant alerts, so focus remains protected.',
        hints: ['In short, my rule would be...', 'We could measure success by...', 'The key balance is...'],
      },
    ];
    if (stage < semStages.length) {
      const s = semStages[stage];
      return {
        text: s[level],
        simpler: s.simpler,
        example: s.example,
        hints: s.hints,
        nextStage: stage + 1,
        key: `seminar:${stage}`,
      };
    }
  }

  if (scenarioId === 'travel-airport') {
    if (/\b(?:process|want|prefer|issue|give me)\b.*\brefund\b/.test(lower)) {
      return {
        text: 'Done - I have started your refund request (ref RF-912). Funds return to your original payment method in 3 to 5 business days. Should I email the receipt now?',
        simpler: 'Your refund is started! It takes 3 to 5 days. Should I email a receipt?',
        example: 'Yes, please email the receipt and confirm the gate for any backup bus.',
        hints: ['Yes, please email the receipt.', 'Thank you, I am all set.', 'Where can I wait meanwhile?'],
        nextStage: memory.scenarioStage + 1,
        key: `travel:refund-done:${memory.turnCount}`,
      };
    }
    if (/\brefund\b/.test(lower)) {
      return {
        text: 'A full refund to your original payment method takes 3 to 5 business days, or I can issue a rebooking credit immediately. Which option works better for you?',
        simpler: 'I can give a refund in 3 to 5 days or book the next trip now. Which do you want?',
        example: 'I prefer an immediate rebooking so I do not miss my event tomorrow morning.',
        hints: ['Please process the refund.', 'I prefer rebooking to the next option.', 'Can you email the receipt?'],
        nextStage: memory.scenarioStage + 1,
        key: `travel:refund:${memory.turnCount}`,
      };
    }
    const looksLikeBagDetails =
      memory.luggageTraceOpened &&
      /\b(black|blue|red|green|grey|gray|silver|brown|orange|small|medium|large|[a-z]{2}\s?\d{2,4})\b/i.test(lower);
    if (looksLikeBagDetails || /\b(bag|bags|luggage|suitcase|lost|missing)\b/.test(lower)) {
      if (memory.luggageTraceOpened) {
        return {
          text: 'Thanks, I have attached those details to your luggage trace reference TR-408. We will message you as soon as the bag is scanned. Is there anything else you need tonight?',
          simpler: 'Saved! We will message you when we find your bag. Anything else?',
          example: 'Thank you. Could you also tell me where the overnight lounge or bus stop is?',
          hints: ['Please send updates by email.', 'Where can I wait meanwhile?', 'How long does tracing usually take?'],
          nextStage: memory.scenarioStage + 1,
          key: `travel:bag-confirm:${memory.turnCount}`,
        };
      }
      return {
        text: level === 'Foundational'
          ? 'Sorry about the bag trouble. Can you tell me what colour it is and your flight number?'
          : 'I have opened a luggage trace note. Could you share the bag colour, rough size, and the best contact for updates?',
        simpler: 'What colour is your bag and what is your flight number?',
        example: 'It is a medium dark-blue suitcase with a bright orange strap. My flight is AI202.',
        hints: ['It is a dark-blue suitcase with...', 'My flight number is...', 'Please send updates to...'],
        nextStage: memory.scenarioStage + 1,
        key: `travel:bag:${memory.turnCount}`,
      };
    }
    if (/\b(window|aisle|seat|morning|evening|tomorrow|rebook|platform|gate|delay|delayed|one bag|two bags)\b/.test(lower)) {
      const replies = [
        level === 'Proficient'
          ? 'I have noted that preference on your delayed flight itinerary. Should I send a gate alert and written delay confirmation for insurance?'
          : level === 'Foundational'
            ? 'Got it, I saved that for you. Do you need directions to the gate or the nearest cafe?'
            : 'That is noted on your booking. Would you like a confirmation alert sent to your phone, or directions to quiet seating while you wait?',
        level === 'Foundational'
          ? 'All set! Your updated ticket is ready. Anything else I can help with today?'
          : 'I have locked in the updated itinerary. Would you also like written confirmation of the change?',
      ];
      const pick = pickUnused(replies, 'travel:seat', memory.usedReplyKeys);
      return {
        text: pick.value,
        simpler: 'Saved! Do you need help finding the gate or a seat?',
        example: 'Please send a confirmation text and tell me where the quiet waiting area is.',
        hints: ['Please send written confirmation.', 'Where is the closest waiting area?', 'What time does boarding close?'],
        nextStage: memory.scenarioStage + 1,
        key: pick.key,
      };
    }
  }

  if (scenarioId === 'clinic-support') {
    if (/\b(?:cancel\s+it|cancel\s+for\s+now|just\s+cancel)\b/.test(lower)) {
      return {
        text: 'Done - I have cancelled that appointment for now and noted no charge. Reach out anytime you want to rebook.',
        simpler: 'Okay, cancelled! Message us anytime to book again.',
        example: 'Thank you for helping me cancel it quickly.',
        hints: ['Thank you, I am all set.', 'Can I book next week instead?'],
        nextStage: memory.scenarioStage + 1,
        key: `clinic:cancelled:${memory.turnCount}`,
      };
    }
    if (/\b(cancel|missed\s+(?:my|the)\s+(?:appointment|slot|check-in|visit)|missed\s+it)\b/.test(lower)) {
      return {
        text: 'No problem at all. I can mark that appointment as missed or cancelled and open a replacement slot. Would tomorrow morning or Friday afternoon work better?',
        simpler: 'That is okay. Do you want a new time tomorrow morning or Friday afternoon?',
        example: 'I had to cancel because of fever, so Friday afternoon would be much safer for me.',
        hints: ['Friday afternoon works better.', 'I had a fever so I could not come.', 'Please cancel it for now.'],
        nextStage: memory.scenarioStage + 1,
        key: `clinic:cancel:${memory.turnCount}`,
      };
    }
    if (/\b(headache|fever|pain|cold|cough|sick|unwell|dizzy|stomach|vomit|injury|faint|passed out|anxious|anxiety|stress|depressed|sleep|tired|clash|emergency|doctor|counsel)\b/.test(lower)) {
      return {
        text: level === 'Foundational'
          ? 'Sorry you are dealing with that. When did it start, and would a morning or afternoon slot be easier?'
          : 'I am glad you reached out early. Roughly when did this start, and do you prefer an in-person check-in or a brief video call first?',
        simpler: 'Sorry to hear that. When did it start?',
        example: 'It started two days ago and got worse yesterday, so an afternoon video check-in would help most.',
        hints: ['This started about... days ago.', 'An afternoon video call works better.', 'I mostly need advice on...'],
        nextStage: memory.scenarioStage + 1,
        key: `clinic:symptom:${memory.turnCount}`,
      };
    }
    const isShortDayOrTime =
      /^(?:tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|morning|afternoon|evening|\d{1,2}(?::\d{2})?\s?(?:am|pm))(?:\s+(?:morning|afternoon|evening|\d{1,2}(?::\d{2})?\s?(?:am|pm)))?[.!\s]*$/i.test(lower);
    if (
      isShortDayOrTime ||
      (/\b(book|reschedule|move|prefer|works|want|need|take|slot|appointment)\b/.test(lower) &&
        /\b(tomorrow|today|friday|monday|tuesday|wednesday|thursday|morning|afternoon|evening|11|3:30|pm|am)\b/.test(lower))
    ) {
      return {
        text: level === 'Foundational'
          ? 'Okay, I can hold that slot for you. Should I send a short reminder the day before?'
          : 'I have pencilled that in. Do you also need a quick attendance note for your professor, or just a reminder email?',
        simpler: 'Okay, booked! Do you want a reminder tomorrow?',
        example: 'A reminder email the evening before would be great, and I will bring my student ID.',
        hints: ['Yes, please send a reminder.', 'Could you also email a confirmation note?', 'What should I bring with me?'],
        nextStage: memory.scenarioStage + 1,
        key: `clinic:slot:${memory.turnCount}`,
      };
    }
  }

  return null;
}

export function buildPartnerTurn(params: {
  scenarioId: ChatScenarioId;
  level: ChatProficiencyLevel;
  userText: string;
  memory: ConversationMemory;
  contextStatus?: ContextRelevanceStatus;
}): PartnerTurnOutput {
  const { scenarioId, level, userText, memory, contextStatus } = params;
  const trimmed = sanitize(userText);
  const lower = trimmed.toLowerCase();
  const intent = detectTurnIntent(trimmed);
  const emotion = detectEmotion(trimmed);
  const topic = matchTopic(trimmed, scenarioId, memory.activeTopicId, memory.topicDepth, emotion);
  const scenario = getChatScenario(scenarioId);

  const commit = (
    text: string,
    simplerText: string,
    exampleReply: string,
    hints: string[],
    replyKey: string,
    nextTopicId: string | null,
    nextDepth: number,
    nextStage = memory.scenarioStage,
    luggageTraceOpened = memory.luggageTraceOpened,
    preservePrompt = false,
  ): PartnerTurnOutput => {
    const visitedTopics =
      nextTopicId && !memory.visitedTopics.includes(nextTopicId)
        ? [...memory.visitedTopics, nextTopicId]
        : memory.visitedTopics;
    return {
      text: sanitize(text),
      simplerText: sanitize(simplerText),
      exampleReply: sanitize(exampleReply),
      hints,
      intent,
      topicId: nextTopicId,
      nextMemory: {
        turnCount: memory.turnCount + 1,
        activeTopicId: nextTopicId,
        topicDepth: nextDepth,
        visitedTopics,
        usedReplyKeys: [...memory.usedReplyKeys, replyKey].slice(-24),
        lastEmotion: emotion,
        lastPartnerText: preservePrompt ? memory.lastPartnerText : sanitize(text),
        lastSimplerText: preservePrompt ? memory.lastSimplerText : sanitize(simplerText),
        lastExampleReply: sanitize(exampleReply),
        lastHints: hints,
        scenarioStage: nextStage,
        luggageTraceOpened,
      },
    };
  };

  if (contextStatus === 'inappropriate') {
    const label =
      scenarioId === 'job-interview'
        ? 'the interview'
        : scenarioId === 'academic-seminar'
          ? 'the seminar discussion'
          : scenarioId === 'travel-airport'
            ? 'your travel request'
            : scenarioId === 'clinic-support'
              ? 'this support call'
              : 'this conversation';
    const lines = [
      `Let us keep ${label} respectful and focused. Take another try answering in polite, standard English.`,
      `I am here to help you practice, so let us keep things respectful. Give the question one more try.`,
    ];
    const pick = pickUnused(lines, `inappropriate:${scenarioId}`, memory.usedReplyKeys);
    return commit(
      pick.value,
      memory.lastSimplerText,
      memory.lastExampleReply,
      memory.lastHints,
      pick.key,
      memory.activeTopicId,
      memory.topicDepth,
      memory.scenarioStage,
      memory.luggageTraceOpened,
      true,
    );
  }

  if (contextStatus === 'gibberish') {
    const lines = [
      'I did not catch a clear English sentence there. Try answering with a few real words.',
      'That looked unclear. Share one short, real sentence so we can keep practicing.',
    ];
    const pick = pickUnused(lines, `gibberish:${scenarioId}`, memory.usedReplyKeys);
    return commit(
      pick.value,
      memory.lastSimplerText,
      memory.lastExampleReply,
      memory.lastHints,
      pick.key,
      memory.activeTopicId,
      memory.topicDepth,
      memory.scenarioStage,
      memory.luggageTraceOpened,
      true,
    );
  }

  if (contextStatus === 'off-topic') {
    // Quote only the final question sentence and preserve memory.lastPartnerText so retries never nest quotes!
    const lastSentence = (memory.lastPartnerText.split(/(?<=[.!?])\s+/).pop() ?? '').trim();
    const lines = lastSentence
      ? [
          `That does not quite fit what we are discussing. Let us come back to: "${lastSentence}"`,
          `Let us stay on topic for a moment. How would you answer: "${lastSentence}"`,
        ]
      : [
          'That does not quite fit our current scenario. Try replying directly to the last prompt.',
        ];
    const pick = pickUnused(lines, `off-topic:${scenarioId}`, memory.usedReplyKeys);
    return commit(
      pick.value,
      memory.lastSimplerText,
      memory.lastExampleReply,
      memory.lastHints,
      pick.key,
      memory.activeTopicId,
      memory.topicDepth,
      memory.scenarioStage,
      memory.luggageTraceOpened,
      true,
    );
  }

  if (intent === 'empty') {
    return commit(
      'Take your time - share one short sentence whenever you are ready.',
      'Say one short sentence to start.',
      memory.lastExampleReply,
      memory.lastHints,
      `empty:${memory.turnCount}`,
      memory.activeTopicId,
      memory.topicDepth,
    );
  }

  if (intent === 'confused') {
    const text = `No problem, let me say that more simply: ${memory.lastSimplerText} You could start like this: "${memory.lastExampleReply}"`;
    return commit(
      text,
      memory.lastSimplerText,
      memory.lastExampleReply,
      memory.lastHints,
      `confused:${memory.turnCount}`,
      memory.activeTopicId,
      memory.topicDepth,
    );
  }

  if (intent === 'farewell') {
    const text =
      level === 'Foundational'
        ? 'Thanks for talking with me today! Tap End & Review Session whenever you want to see your summary.'
        : 'Good session today. Tap End & Review Session when you are ready to look over your edits and next focus.';
    return commit(
      text,
      'Thanks for chatting! Tap End & Review Session to see your summary.',
      'Thanks for the practice today.',
      ['I want to practice one more topic.', 'I am ready to end and review.'],
      `farewell:${memory.turnCount}`,
      memory.activeTopicId,
      memory.topicDepth,
    );
  }

  if (intent === 'greeting') {
    if (memory.turnCount > 0) {
      return commit(
        /how are you/.test(lower)
          ? 'Doing well, thanks! Ready to pick up where we left off?'
          : 'Hey! What would you like to jump into next?',
        'Doing well! Ready to continue?',
        memory.lastExampleReply,
        memory.lastHints,
        `greeting-mid:${memory.turnCount}`,
        memory.activeTopicId,
        memory.topicDepth,
      );
    }
    const greetingLine = /how are you|whats up|what['’]?s up/.test(lower)
      ? 'Doing well, thanks for asking!'
      : 'Hey, good to talk with you!';
    const bridge =
      scenarioId === 'everyday-chat'
        ? ' How has your day been going so far?'
        : scenarioId === 'free-talk'
          ? ' What is on your mind today: hobbies, studies, a movie, or something else?'
          : ' Tell me how I can help you get started today.';
    return commit(
      `${greetingLine}${bridge}`,
      'Hey! How is your day going?',
      'My day has been pretty busy with classes, though I had time to relax this evening.',
      ['My day has been pretty good because...', 'Honestly, today felt tiring because...', 'I want to talk about...'],
      `greeting:${memory.turnCount}`,
      memory.activeTopicId,
      0,
    );
  }

  if (intent === 'question') {
    const directAnswer = answerUserQuestion(lower, scenarioId, level, memory);
    if (directAnswer) {
      return commit(
        directAnswer,
        directAnswer,
        memory.lastExampleReply,
        topic ? [...topic.hints[level]] : [...scenario.hints[level]],
        `question:${memory.turnCount}`,
        topic?.id ?? memory.activeTopicId,
        memory.topicDepth + 1,
      );
    }
  }

  const scenarioTurn = buildScenarioSpecificTurn(scenarioId, level, lower, intent, emotion, memory);
  if (scenarioTurn) {
    const openedLuggage =
      scenarioId === 'travel-airport' &&
      /\b(bag|bags|luggage|suitcase|lost|missing)\b/.test(lower)
        ? true
        : memory.luggageTraceOpened;
    return commit(
      scenarioTurn.text,
      scenarioTurn.simpler,
      scenarioTurn.example,
      scenarioTurn.hints,
      scenarioTurn.key,
      topic?.id ?? memory.activeTopicId,
      memory.topicDepth + 1,
      scenarioTurn.nextStage,
      openedLuggage,
    );
  }

  if (
    emotion === 'negative' &&
    (EXAM_FAIL_RE.test(lower) ||
      GENERAL_FAIL_RE.test(lower) ||
      /\b(passed away|died|(?:had|big|huge|bad)\s+(?:an?\s+)?(?:argument|fight)|(?:argued|fought)\s+with|broke up)\b/.test(lower))
  ) {
    const text = /\b(passed away|died)\b/.test(lower)
      ? 'I am really sorry for your loss. Take all the space you need - we do not have to rush through practice right now.'
      : /\b(?:argument|fight|argued|fought|broke up)\b/.test(lower)
        ? 'That hurts, especially with someone close. Do you feel like talking through what set it off, or would you rather take a breather with a lighter topic?'
        : EXAM_FAIL_RE.test(lower)
          ? 'I am really sorry to hear that - failing an exam hits hard. Give yourself a breather first. When you are ready, what part caught you off guard the most?'
          : 'That setback stings. What happened, and what feels like the easiest next step from here?';
    return commit(
      text,
      'Sorry that happened. Do you want to talk about it or switch topics?',
      'It caught me off guard because I ran out of time at the end. Next time I will pace myself better.',
      ['What caught me off guard was...', 'Right now I mostly need to...', 'Let us switch to a lighter topic.'],
      `setback:${memory.turnCount}`,
      'wellbeing',
      1,
    );
  }

  if (intent === 'short-yes' || intent === 'short-no' || intent === 'short-minimal') {
    const activePack = SPOKEN_TOPIC_BANK.find((p) => p.id === memory.activeTopicId);
    if (activePack) {
      const noReplyMap: Record<string, string> = {
        wellbeing: 'Okay, what has been keeping you from getting proper rest lately?',
        study: 'Fair enough - what approach actually feels easier for you to stick with?',
        sports: 'Fair enough. What do you prefer doing instead when you want to unwind?',
      };
      const text =
        intent === 'short-no'
          ? noReplyMap[activePack.id] ?? 'Fair enough. What works better for you instead?'
          : intent === 'short-yes'
            ? 'Okay, give me one quick detail or reason behind that.'
            : 'Add one short sentence so I can follow your point - what is the main reason or detail there?';
      return commit(
        text,
        'Can you add one short sentence about why?',
        activePack.exampleReplies[level],
        [...activePack.hints[level]],
        `short:${memory.turnCount}`,
        activePack.id,
        memory.topicDepth,
      );
    }
    const text =
      intent === 'short-no'
        ? 'No worries. Let us switch direction: tell me about a song, game, or trip you enjoyed recently.'
        : intent === 'short-yes'
          ? 'Okay, give me one real detail or example so we can dig into it.'
          : 'Try turning that into one full sentence: who, what, or why stood out?';
    return commit(
      text,
      'Give one full sentence with a reason or example.',
      buildInitialExample(scenarioId, level),
      [...scenario.hints[level]],
      `short-general:${memory.turnCount}`,
      null,
      0,
    );
  }

  const chosenPack =
    topic ??
    (memory.activeTopicId && memory.topicDepth < 4
      ? SPOKEN_TOPIC_BANK.find((p) => p.id === memory.activeTopicId) ?? null
      : null);

  if (chosenPack) {
    const isSameTopic = chosenPack.id === memory.activeTopicId;
    const nextDepth = isSameTopic ? memory.topicDepth + 1 : 1;

    if (isSameTopic && nextDepth >= 4) {
      const nextSuggestion =
        memory.visitedTopics.includes('entertainment') || memory.visitedTopics.includes('travel')
          ? 'a recent habit or goal'
          : memory.visitedTopics.includes('routine')
            ? 'a movie or trip you enjoyed'
            : 'your daily routine or a recent goal';
      return commit(
        `We have dug deep into ${chosenPack.label.toLowerCase()}! If you want to shift gears, tell me about ${nextSuggestion}, or add one final takeaway here.`,
        'Want to change topics or share one last thought?',
        buildInitialExample(scenarioId, level),
        ['My main takeaway is...', `Let us talk about ${nextSuggestion}.`],
        `bridge:${chosenPack.id}:${memory.turnCount}`,
        null,
        0,
      );
    }

    const replyPool = chosenPack.replies[level];
    const picked = pickUnused(replyPool, `topic:${chosenPack.id}:${level}`, memory.usedReplyKeys);
    const simpler = chosenPack.simplerReplies[(nextDepth - 1) % chosenPack.simplerReplies.length];

    const body = picked.value;
    const startsWithReaction = /^(oh nice|that sounds|glad|love hearing|nice!|sounds like|awesome)/i.test(body);
    let lead = '';
    if (memory.lastEmotion === 'negative' && emotion === 'positive') {
      lead = 'Glad to hear things are looking up! ';
    } else if (emotion === 'negative' && chosenPack.id !== 'wellbeing') {
      lead = 'That sounds genuinely tough. ';
    } else if (intent === 'story' && !startsWithReaction && !body.includes('?') && /\b(but|suddenly|then|unexpected|however|instead)\b/.test(lower)) {
      lead = 'Interesting turn. ';
    } else if (intent === 'opinion' && level === 'Proficient' && !startsWithReaction) {
      lead = 'Defensible stance, though people push back on it in practice. ';
    }

    return commit(
      `${lead}${body}`,
      simpler,
      chosenPack.exampleReplies[level],
      [...chosenPack.hints[level]],
      picked.key,
      chosenPack.id,
      nextDepth,
    );
  }

  if (intent === 'negative') {
    const options = [
      'That sounds draining. What has been weighing on you the most, and have you had any proper break yet?',
      'Sorry you are having a rough stretch. Is there one piece of it you can simplify today rather than fixing everything at once?',
    ];
    const pick = pickUnused(options, 'intent:negative', memory.usedReplyKeys);
    return commit(
      pick.value,
      'Sorry that feels hard. What helps you feel a little better?',
      'The hardest part is having too many deadlines at once, so I am trying to focus on one task first.',
      ['The main reason it feels stressful is...', 'One small thing that helps me reset is...', 'Tomorrow I plan to simplify...'],
      pick.key,
      'wellbeing',
      1,
    );
  }

  if (intent === 'positive') {
    const options =
      level === 'Foundational'
        ? ['That sounds fun! What made it so good for you?', 'Glad to hear that! Who did you share it with?']
        : ['Sounds like a highlight. What made that moment stand out from an ordinary day?', 'Glad that went well. Would you repeat it the same way or tweak something next time?'];
    const pick = pickUnused(options, 'intent:positive', memory.usedReplyKeys);
    return commit(
      pick.value,
      'What was the best part of it?',
      'The best part was how relaxed everyone felt once we finished.',
      ['What made it special was...', 'Next time I would definitely...', 'I shared it with...'],
      pick.key,
      memory.activeTopicId,
      memory.topicDepth + 1,
    );
  }

  if (intent === 'story') {
    const options = [
      'What happened next? Did it go the way you expected?',
      'How did you react when that happened?',
      'Looking back on it now, would you handle that the same way again?',
    ];
    const pick = pickUnused(options, 'intent:story', memory.usedReplyKeys);
    return commit(
      pick.value,
      'What happened after that?',
      'At first I was surprised, then I stayed calm and figured out a simple backup plan.',
      ['Right after that, I...', 'Honestly, I did not expect...', 'Next time I would...'],
      pick.key,
      memory.activeTopicId,
      memory.topicDepth + 1,
    );
  }

  if (intent === 'plan') {
    const options = [
      'What is the first concrete step you can take this week to get it rolling?',
      'What usually gets in the way when people try to stick with a plan like that?',
      'How will you know a month from now that it is actually working?',
    ];
    const pick = pickUnused(options, 'intent:plan', memory.usedReplyKeys);
    return commit(
      pick.value,
      'What is the first step you will take?',
      'My first step is setting aside twenty minutes tomorrow morning before checking messages.',
      ['My first concrete step is...', 'The main obstacle could be...', 'I will track progress by...'],
      pick.key,
      memory.activeTopicId,
      memory.topicDepth + 1,
    );
  }

  if (intent === 'opinion') {
    const options =
      level === 'Proficient'
        ? [
            'What counter-argument from someone who disagrees would be hardest for you to dismiss?',
            'Under what real-world condition would you revise that view?',
          ]
        : [
            'What real-life example made you see it that way?',
            'How would you explain that to a friend who sees it differently?',
          ];
    const pick = pickUnused(options, 'intent:opinion', memory.usedReplyKeys);
    return commit(
      pick.value,
      'Can you give one simple example?',
      'I noticed this during group projects last term when planning early saved everyone stress.',
      ['One example from real life is...', 'Someone who disagrees might say...', 'Even so, I stand by it because...'],
      pick.key,
      memory.activeTopicId,
      memory.topicDepth + 1,
    );
  }

  const pool = scenario.followUps[level];
  const pick = pickUnused(pool, `scenario:${scenarioId}:${level}`, memory.usedReplyKeys);
  const neutralHints =
    memory.turnCount > 0
      ? ['One clear example is...', 'For me, the main reason is...', 'I usually handle that by...']
      : [...scenario.hints[level]];
  return commit(
    pick.value,
    scenario.followUps.Foundational[memory.turnCount % scenario.followUps.Foundational.length],
    memory.turnCount > 0 ? 'One clear example from my own experience was focusing on the simplest step first.' : buildInitialExample(scenarioId, level),
    neutralHints,
    pick.key,
    null,
    0,
  );
}
