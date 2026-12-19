import type { Question, ReadingPassage } from '../types/domain';

export interface ReadingBattlePack {
  id: string;
  passage: ReadingPassage;
  questions: [Question, Question, Question, Question, Question];
}

const PACK_DATE = '2026-06-01T09:00:00.000Z';

function makeReadingPack(
  id: string,
  title: string,
  topic: string,
  singleParagraph: string,
  items: Array<{
    prompt: string;
    options: [string, string, string, string];
    correctIndex: 0 | 1 | 2 | 3;
    explanation: string;
  }>,
): ReadingBattlePack {
  const passage: ReadingPassage = {
    id,
    title,
    topic,
    paragraphs: [singleParagraph],
  };

  const questions = items.map((item, idx): Question => ({
    id: `${id}-q${idx + 1}`,
    skill: 'reading',
    difficulty: 'medium',
    topic,
    passageId: id,
    passage,
    prompt: item.prompt,
    options: item.options,
    correctIndex: item.correctIndex,
    explanation: item.explanation,
    source: 'seed',
    createdAt: PACK_DATE,
  })) as [Question, Question, Question, Question, Question];

  return { id, passage, questions };
}

/**
 * Dedicated single-paragraph Reading Battle packs.
 * Every pack contains strictly 1 paragraph and exactly 5 MCQ questions.
 */
export const READING_BATTLE_PACKS: ReadingBattlePack[] = [
  makeReadingPack(
    'battle-read-1',
    'The Quiet Power of Night Trains',
    'Transport & Sustainability',
    'Across Europe and parts of Asia, sleeper trains are making a quiet comeback among travelers tired of cramped airport queues and early-morning transfers. Unlike short-haul flights that burn peak fuel during takeoff and drop passengers miles outside a city, modern night trains glide directly between downtown stations while riders sleep in private cabins or reclining seats. Operators note that the real appeal is not only lower carbon emissions per passenger, but reclaimed time: a traveler leaves after dinner, rests overnight, and wakes up ready for a morning meeting without paying for a hotel. Still, rail engineers warn that reviving cross-border sleeper networks is complicated because neighboring countries still rely on incompatible electrical voltages, signaling software, and booking systems that prevent seamless tickets.',
    [
      {
        prompt: 'Why are sleeper trains gaining popularity among travelers according to the paragraph?',
        options: [
          'They are always cheaper than local buses.',
          'They offer a calmer alternative to airport queues and early transfers.',
          'They travel faster than supersonic aircraft.',
          'They stop exclusively at suburban airports.',
        ],
        correctIndex: 1,
        explanation: 'The first sentence states sleeper trains are returning among travelers tired of cramped airport queues and early-morning transfers.',
      },
      {
        prompt: 'What advantage do night trains have regarding where passengers arrive?',
        options: [
          'They drop riders miles outside urban centers.',
          'They glide directly between downtown stations.',
          'They connect directly to hotel lobbies.',
          'They require a shuttle transfer on every route.',
        ],
        correctIndex: 1,
        explanation: 'The paragraph contrasts short-haul flights with night trains that glide directly between downtown stations.',
      },
      {
        prompt: 'How do operators explain the idea of "reclaimed time"?',
        options: [
          'Passengers work longer shifts while checking in bags.',
          'Travelers depart after dinner, sleep overnight, and arrive ready for the morning without needing a hotel.',
          'Trains eliminate border checks by skipping stations.',
          'Passengers can board two hours before departure.',
        ],
        correctIndex: 1,
        explanation: 'Operators highlight leaving after dinner, resting overnight, and waking up ready for a morning meeting without paying for a hotel.',
      },
      {
        prompt: 'Which obstacle complicates cross-border sleeper networks?',
        options: [
          'A shortage of sleeping pillows on international routes',
          'Strict curfews on downtown restaurants',
          'Incompatible voltages, signaling software, and booking systems across countries',
          'Lack of interest from business travelers',
        ],
        correctIndex: 2,
        explanation: 'Rail engineers warn about incompatible electrical voltages, signaling software, and booking systems between neighboring countries.',
      },
      {
        prompt: 'What is the overall tone of the paragraph toward night trains?',
        options: [
          'Hostile and dismissive',
          'Optimistic yet realistic about technical hurdles',
          'Purely nostalgic with no modern relevance',
          'Indifferent and skeptical of rail travel',
        ],
        correctIndex: 1,
        explanation: 'The passage praises sleeper trains’ benefits (emissions, comfort, reclaimed time) while candidly noting cross-border engineering challenges.',
      },
    ],
  ),
  makeReadingPack(
    'battle-read-2',
    'How Coral Gardens Rebuild After Storms',
    'Marine Ecology',
    'When a powerful cyclone sweeps across a shallow reef, branching corals shatter first, leaving pale rubble scattered across the seabed. Marine biologists once assumed such damaged patches stayed barren for decades, yet long-term underwater photography reveals a surprisingly active recovery cycle. Within months, fast-growing turf algae cloak the bare limestone, attracting schools of parrotfish and sea urchins that graze the surface clean. That grazing matters because drifting coral larvae refuse to settle on thick mats of seaweed; they need bare, sunlit rock cemented by pink crustose algae before they can anchor and bud into new colonies. Even with natural teamwork, however, scientists stress that local recovery succeeds only when warming ocean temperatures stay mild enough to prevent repeated coral bleaching.',
    [
      {
        prompt: 'Which type of coral tends to break first during a strong cyclone?',
        options: [
          'Deep-water black coral',
          'Branching corals on shallow reefs',
          'Fossilized reef limestone',
          'Artificial concrete reefs',
        ],
        correctIndex: 1,
        explanation: 'The opening sentence explains that branching corals shatter first when a cyclone sweeps across a shallow reef.',
      },
      {
        prompt: 'What surprised marine biologists using long-term underwater photography?',
        options: [
          'Reefs recovered far more actively than previously assumed.',
          'Parrotfish avoided damaged limestone completely.',
          'Cyclones permanently stopped larvae from drifting.',
          'Sea urchins grew faster in deep trenches.',
        ],
        correctIndex: 0,
        explanation: 'Biologists previously thought damaged patches stayed barren for decades, but photography revealed an active recovery cycle.',
      },
      {
        prompt: 'Why is grazing by parrotfish and sea urchins essential to reef recovery?',
        options: [
          'They carry coral fragments directly onto the beach.',
          'They block sunlight from reaching pink algae.',
          'They clear thick seaweed so drifting coral larvae can settle on clean rock.',
          'They lower ocean salinity after storms.',
        ],
        correctIndex: 2,
        explanation: 'Coral larvae refuse to settle on thick seaweed mats and need grazed, bare, sunlit rock cemented by crustose algae.',
      },
      {
        prompt: 'What role does pink crustose algae play in the process?',
        options: [
          'It cements bare rock so new coral larvae can anchor and bud.',
          'It smothers young coral colonies before they grow.',
          'It drives away parrotfish during cyclone season.',
          'It warms the water around the rubble.',
        ],
        correctIndex: 0,
        explanation: 'The paragraph notes larvae need bare, sunlit rock cemented by pink crustose algae to anchor and form new colonies.',
      },
      {
        prompt: 'What condition do scientists say is required for natural recovery to succeed?',
        options: [
          'Zero fish grazing on the reef',
          'Mild ocean temperatures that avoid repeated coral bleaching',
          'Complete removal of all sunlight from shallow water',
          'Monthly cyclones to clear sediment',
        ],
        correctIndex: 1,
        explanation: 'The final sentence warns that recovery succeeds only when warming ocean temperatures stay mild enough to prevent repeated bleaching.',
      },
    ],
  ),
  makeReadingPack(
    'battle-read-3',
    'Why Good Typographers Obsess Over Spacing',
    'Visual Communication',
    'Most readers notice a flashy headline font immediately, yet rarely pay attention to the invisible space between letters and lines. Designers call this quiet architecture kerning and leading, and it determines whether a page invites reading or quietly exhausts the eye. When lines of small body text sit too close together, the gaze slips accidentally onto the wrong row at the end of each line; when lines float too far apart, sentences lose cohesion and feel like isolated labels. Similarly, adjusting the narrow gap between tricky letter pairs such as "A" and "V" prevents awkward white pockets that break reading rhythm. In practice, strong typography behaves like a polite host: it removes friction so completely that readers absorb the author\'s message without ever thinking about the page design itself.',
    [
      {
        prompt: 'What are kerning and leading concerned with?',
        options: [
          'Printing ink brightness and paper thickness',
          'The invisible spacing between letters and lines',
          'Selecting photography for magazine covers',
          'Translating headlines into multiple languages',
        ],
        correctIndex: 1,
        explanation: 'The passage defines kerning and leading as the quiet architecture of invisible space between letters and lines.',
      },
      {
        prompt: 'What happens when lines of small body text are placed too close together?',
        options: [
          'Sentences feel like disconnected labels.',
          'The reader’s gaze can accidentally jump to the wrong row.',
          'Letter pairs like "A" and "V" merge into one shape.',
          'Headlines become completely unreadable.',
        ],
        correctIndex: 1,
        explanation: 'The author explains that tightly packed lines cause the gaze to slip onto the wrong row at line breaks.',
      },
      {
        prompt: 'Why do designers adjust the spacing between pairs such as "A" and "V"?',
        options: [
          'To fit extra paragraphs on a single poster',
          'To eliminate awkward white gaps that interrupt reading rhythm',
          'To imitate handwriting styles from the nineteenth century',
          'To make fonts look bold without changing stroke weight',
        ],
        correctIndex: 1,
        explanation: 'Tightening tricky letter pairs prevents awkward white pockets that break the flow of reading.',
      },
      {
        prompt: 'According to the paragraph, what goes wrong when lines float too far apart?',
        options: [
          'Ink dries unevenly on glossy paper.',
          'Sentences lose cohesion and look like isolated labels.',
          'Readers speed up too much to remember facts.',
          'Paragraphs become impossible to scroll past.',
        ],
        correctIndex: 1,
        explanation: 'When lines are spaced too widely, sentences lose cohesion and feel like separate labels.',
      },
      {
        prompt: 'Why does the writer compare strong typography to a "polite host"?',
        options: [
          'Because it welcomes visitors by using bright neon colors',
          'Because it removes friction so readers focus entirely on the message',
          'Because it rearranges paragraphs to greet each reader by name',
          'Because it limits every article to a single sentence',
        ],
        correctIndex: 1,
        explanation: 'A polite host—and good typography—removes friction so seamlessly that readers absorb the content without noticing the design.',
      },
    ],
  ),
  makeReadingPack(
    'battle-read-4',
    'The Science Behind Borrowed Concentration',
    'Study Habits',
    'Students who struggle to focus while studying alone often discover a curious shortcut: sitting quietly beside someone else who is working on a completely different task. Psychologists refer to this informal practice as body doubling, and it works not because the partner offers tutoring or advice, but because another person\'s calm presence acts as a gentle anchor. Knowing someone across the table is steadily reading or typing makes checking a phone feel slightly more conspicuous, nudging the mind back toward the assignment before distraction turns into a twenty-minute scroll. Crucially, the method breaks down when the partner starts chatting or comparing progress, which converts a steady cue into social pressure. Kept silent and relaxed, however, shared focus helps solo learners start hard tasks sooner and sustain attention longer.',
    [
      {
        prompt: 'What is "body doubling" as described in the paragraph?',
        options: [
          'Taking identical practice exams with a tutor',
          'Sitting quietly beside another person who is working on their own task',
          'Recording yourself reading notes aloud twice',
          'Reviewing flashcards only during group discussions',
        ],
        correctIndex: 1,
        explanation: 'The paragraph defines body doubling as working quietly beside someone focused on a completely different task.',
      },
      {
        prompt: 'Why does the partner’s presence help a student stay on task?',
        options: [
          'The partner grades every paragraph immediately.',
          'Their calm presence acts as a gentle anchor that makes distraction feel more noticeable.',
          'They confiscate the student’s phone before studying begins.',
          'They quiz the student every five minutes.',
        ],
        correctIndex: 1,
        explanation: 'A steady partner acts as a gentle anchor, making phone-checking feel conspicuous and nudging attention back to work.',
      },
      {
        prompt: 'When does body doubling stop working effectively?',
        options: [
          'When both people choose quiet library desks',
          'When the partner works on a different subject',
          'When the partner starts chatting or comparing progress',
          'When studying lasts longer than twenty minutes',
        ],
        correctIndex: 2,
        explanation: 'The method breaks down when chatting or comparison turns a calm cue into social pressure.',
      },
      {
        prompt: 'In the context of the passage, the word "conspicuous" most nearly means:',
        options: [
          'Impossible to hear',
          'Easy to notice',
          'Completely harmless',
          'Technically complex',
        ],
        correctIndex: 1,
        explanation: 'Checking a phone beside a focused partner feels more noticeable ("conspicuous"), discouraging long distractions.',
      },
      {
        prompt: 'What two benefits are mentioned in the final sentence?',
        options: [
          'Higher typing speed and louder voice projection',
          'Starting hard tasks sooner and sustaining attention longer',
          'Memorizing textbooks in half the normal time',
          'Eliminating the need to review mistakes',
        ],
        correctIndex: 1,
        explanation: 'The concluding sentence says silent, relaxed shared focus helps learners start hard tasks sooner and sustain attention longer.',
      },
    ],
  ),
];
