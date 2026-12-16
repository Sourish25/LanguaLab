export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function validateWordLimitRange(minWords: number, maxWords: number): string | null {
  if (!Number.isFinite(minWords) || !Number.isFinite(maxWords)) {
    return 'Word limits must be valid numbers.';
  }
  const minInt = Math.floor(minWords);
  const maxInt = Math.floor(maxWords);
  if (minInt < 0) {
    return 'Minimum word limit cannot be negative.';
  }
  if (maxInt < 1) {
    return 'Maximum word limit must be at least 1 word.';
  }
  if (minInt > maxInt) {
    return 'Minimum word limit cannot exceed maximum word limit.';
  }
  return null;
}

export interface WordLimitCheckResult {
  valid: boolean;
  status: 'empty' | 'under' | 'within' | 'over';
  message: string;
}

export function checkWritingWordLimit(
  wordCount: number,
  minWords: number,
  maxWords: number,
): WordLimitCheckResult {
  if (wordCount === 0) {
    return {
      valid: false,
      status: 'empty',
      message:
        minWords > 0
          ? `Start writing to reach at least ${minWords} words (limit: ${minWords} to ${maxWords} words).`
          : `Write up to ${maxWords} words before submitting.`,
    };
  }
  if (wordCount < minWords) {
    const remaining = minWords - wordCount;
    return {
      valid: false,
      status: 'under',
      message: `Add ${remaining} more ${remaining === 1 ? 'word' : 'words'} to reach the ${minWords}-word minimum.`,
    };
  }
  if (wordCount > maxWords) {
    const excess = wordCount - maxWords;
    return {
      valid: false,
      status: 'over',
      message: `Reduce by ${excess} ${excess === 1 ? 'word' : 'words'} to stay within the ${maxWords}-word maximum.`,
    };
  }
  return {
    valid: true,
    status: 'within',
    message: `Within word limit (${wordCount} of ${minWords} to ${maxWords} words).`,
  };
}

export function normalizeSpeechToken(token: string): string {
  return token
    .toLowerCase()
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/gi, '')
    .replace(/['’]/g, '');
}

function splitSpeechSubtokens(rawToken: string): string[] {
  return rawToken
    .split(/[-–—/]+/)
    .map(normalizeSpeechToken)
    .filter(Boolean);
}

export function tokenizeWordsForSpeech(text: string): string[] {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .flatMap(splitSpeechSubtokens);
}

export interface SpeakingEvaluation {
  targetWords: string[];
  spokenWords: string[];
  matchedTargetIndices: number[];
  matchedWordCount: number;
  accuracyPercent: number | null;
  wordsPerMinute: number | null;
}

/**
 * Evaluates spoken transcript against target paragraph using order-preserving LCS
 * so repeated filler words cannot inflate word-match accuracy.
 */
export function evaluateSpeakingReadAloud(
  targetParagraph: string,
  spokenTranscript: string,
  durationMs: number,
): SpeakingEvaluation {
  const rawTokens = targetParagraph.trim().split(/\s+/).filter(Boolean);
  const targetIndices: number[] = [];
  const targetWords: string[] = [];
  for (let i = 0; i < rawTokens.length; i++) {
    const subtokens = splitSpeechSubtokens(rawTokens[i]);
    for (const sub of subtokens) {
      targetIndices.push(i);
      targetWords.push(sub);
    }
  }

  const spokenWords = tokenizeWordsForSpeech(spokenTranscript);
  const wordsPerMinute =
    durationMs >= 1000 && spokenWords.length > 0
      ? Math.round(spokenWords.length / (durationMs / 60000))
      : null;

  if (targetWords.length === 0 || spokenWords.length === 0) {
    return {
      targetWords,
      spokenWords,
      matchedTargetIndices: [],
      matchedWordCount: 0,
      accuracyPercent: null,
      wordsPerMinute,
    };
  }

  const n = targetWords.length;
  const m = spokenWords.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      if (targetWords[i - 1] === spokenWords[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = dp[i - 1][j] >= dp[i][j - 1] ? dp[i - 1][j] : dp[i][j - 1];
      }
    }
  }

  const matchedPositions: number[] = [];
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (targetWords[i - 1] === spokenWords[j - 1]) {
      matchedPositions.push(targetIndices[i - 1]);
      i -= 1;
      j -= 1;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      i -= 1;
    } else {
      j -= 1;
    }
  }
  matchedPositions.reverse();

  const matchedWordCount = matchedPositions.length;
  const matchedTargetIndices = Array.from(new Set(matchedPositions));
  const accuracyPercent = Math.round((matchedWordCount / targetWords.length) * 100);

  return {
    targetWords,
    spokenWords,
    matchedTargetIndices,
    matchedWordCount,
    accuracyPercent,
    wordsPerMinute,
  };
}
