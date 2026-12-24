import type { WordOfTheDayEntry } from './wordOfTheDayPart1';

export interface WordOfTheDayUsage {
  sentences: string[];
  application: string;
  promptToTry: string;
}

/**
 * Provides clear example sentences and practical real-world application
 * guidance for every entry in the 620-word Word of the Day bank.
 * If an entry explicitly supplies `sentences` or `application`, those take precedence.
 */
export function getWordOfTheDayUsage(entry: WordOfTheDayEntry): WordOfTheDayUsage {
  const w = entry.word.trim();
  const wl = w.toLowerCase();
  const pos = entry.partOfSpeech.trim().toLowerCase();
  const syn = entry.synonyms[0]?.trim().toLowerCase() ?? 'similar words';
  const syn2 = entry.synonyms[1]?.trim().toLowerCase();
  const ant = entry.antonyms[0]?.trim().toLowerCase();

  let defaultSentences: string[];
  let defaultApplication: string;
  let promptToTry: string;

  if (pos === 'verb') {
    defaultSentences = [
      entry.example,
      `In formal reports, choose "${wl}" when you want a more precise action word than "${syn}".`,
      ant
        ? `During the discussion, the team aimed to ${wl} the issue rather than let it ${ant}.`
        : `Clear planning helped the group ${wl} the challenge before the deadline.`,
    ];
    defaultApplication = `Use "${wl}" as an action verb in emails, essays, and presentations${syn2 ? ` when replacing everyday verbs like "${syn}" or "${syn2}"` : ` when replacing "${syn}"`}. It fits well after "to", "can", "will", or "help".`;
    promptToTry = `Write or say one sentence describing something you want to ${wl} this week.`;
  } else if (pos === 'adjective') {
    const startsVowel = /^[aeiou]/i.test(wl);
    const article = startsVowel ? 'an' : 'a';
    defaultSentences = [
      entry.example,
      `Choosing "${wl}" in your essay adds sharper tone than simply writing "${syn}".`,
      ant
        ? `The reviewers praised the proposal for being ${wl} instead of ${ant}.`
        : `Her classmates appreciated how ${wl} the explanation felt during Q&A.`,
    ];
    defaultApplication = `Use "${wl}" to describe a person, idea, tone, or situation in essays, reviews, and interviews. Pair it naturally before a noun (e.g., "${article} ${wl} approach") or after "be/seem/become"${ant ? `, especially when contrasting against "${ant}"` : ''}.`;
    promptToTry = `Describe a project, book, or situation from your week using "${wl}".`;
  } else if (pos === 'adverb') {
    defaultSentences = [
      entry.example,
      `In academic writing, placing "${wl}" before the main verb highlights how the action happened.`,
      ant
        ? `She handled the unexpected question ${wl} rather than reacting ${ant}.`
        : `He spoke ${wl} so every listener could follow the main argument.`,
    ];
    defaultApplication = `Use "${wl}" to modify a verb or adjective when you want precise tone in reports, debates, or storytelling${syn2 ? ` instead of "${syn}" or "${syn2}"` : ''}.`;
    promptToTry = `Say one sentence about a daily habit and explain how you do it using "${wl}".`;
  } else {
    // noun
    defaultSentences = [
      entry.example,
      `Academic writers often use "${wl}" to summarize "${syn}" in a single clear concept.`,
      ant
        ? `Strong teams value ${wl} while actively avoiding ${ant} during high-stakes work.`
        : `Recognizing ${wl} early makes problem solving and communication much easier.`,
    ];
    defaultApplication = `Use "${wl}" as a key concept noun in analytical essays, case studies, and group discussions${syn2 ? ` to elevate phrases that repeat "${syn}" or "${syn2}"` : ` in place of "${syn}"`}.`;
    promptToTry = `Frame one observation about study, work, or teamwork around the idea of "${wl}".`;
  }

  return {
    sentences:
      entry.sentences && entry.sentences.length > 0 ? entry.sentences : defaultSentences,
    application: entry.application?.trim() ? entry.application.trim() : defaultApplication,
    promptToTry,
  };
}
