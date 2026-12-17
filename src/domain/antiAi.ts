export interface AutomationSignalReport {
  detected: boolean;
  reasons: string[];
}

const AUTOMATION_WINDOW_KEYS = [
  '__playwright',
  '__pw_manual',
  '__puppeteer_evaluation_script__',
  '__browserUse',
  '__browser_use',
  '__stagehand',
  '__nightmare',
  '_Selenium_IDE_Recorder',
  '_phantom',
  'callPhantom',
  '__selenium_unwrapped',
  '__webdriver_evaluate',
  '__driver_evaluate',
  '__fxdriver_evaluate',
  '__webdriver_script_function',
  '__webdriver_script_fn',
  '__webdriver_unwrapped',
  '__lastWatirAlert',
  '__lastWatirConfirm',
  '__lastWatirPrompt',
  'domAutomation',
  'domAutomationController',
] as const;

export function detectAutomationSignals(): AutomationSignalReport {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { detected: false, reasons: [] };
  }

  const reasons: string[] = [];

  if ((navigator as Navigator & { webdriver?: boolean }).webdriver === true) {
    reasons.push('WebDriver automation flag active');
  }

  const winRecord = window as unknown as Record<string, unknown>;
  for (const key of AUTOMATION_WINDOW_KEYS) {
    if (key in winRecord && winRecord[key] !== undefined) {
      reasons.push(`Browser automation hook (${key}) detected`);
      break;
    }
  }

  if (typeof document !== 'undefined') {
    if (document.documentElement?.getAttribute('webdriver') !== null) {
      reasons.push('Document webdriver attribute active');
    }
    const docKeys = Object.keys(document);
    if (
      docKeys.some(
        (k) =>
          k.startsWith('$cdc_') ||
          k.startsWith('cdc_') ||
          k.startsWith('__webdriver_') ||
          k.startsWith('__selenium_'),
      )
    ) {
      reasons.push('Browser driver controller symbol detected');
    }
  }

  if (Array.isArray(navigator.languages) && navigator.languages.length === 0) {
    reasons.push('Automated headless locale signature detected');
  }

  const ua = navigator.userAgent || '';
  if (
    /HeadlessChrome|PhantomJS|Playwright|Puppeteer|Selenium|WebDriver|GPTBot|ChatGPT-User|OAI-SearchBot|ClaudeBot|Claude-Web|anthropic-ai|PerplexityBot|Google-Extended|CCBot|Bytespider|Diffbot|cohere-ai/i.test(
      ua,
    )
  ) {
    reasons.push('Automated user agent detected');
  }

  return {
    detected: reasons.length > 0,
    reasons,
  };
}

export function detectRapidPacingAnomaly(
  questionTimingsMs: Record<string, number>,
  answeredCount: number,
  thresholdPerQuestionMs = 450,
): boolean {
  if (answeredCount < 3) return false;
  const values = Object.values(questionTimingsMs).filter((ms) => Number.isFinite(ms) && ms >= 0);
  if (values.length < 3) return false;
  const fastCount = values.filter((ms) => ms < thresholdPerQuestionMs).length;
  return fastCount >= Math.max(3, Math.ceil(values.length * 0.75));
}

export function isBurstInsertion(
  previousText: string,
  nextText: string,
  isComposing = false,
  maxSingleInputChars = 15,
): boolean {
  if (isComposing) return false;
  return nextText.length - previousText.length > maxSingleInputChars;
}

export interface WritingAuthorshipMetrics {
  typedKeystrokes: number;
  burstInsertions: number;
  blockedPasteAttempts: number;
}

export function evaluateWritingAuthorship(
  metrics: WritingAuthorshipMetrics,
  wordCount: number,
): { flagged: boolean; summary: string } {
  const flagged =
    metrics.burstInsertions > 0 ||
    metrics.blockedPasteAttempts >= 2 ||
    (wordCount >= 12 && metrics.typedKeystrokes < Math.max(8, wordCount));

  if (flagged) {
    return {
      flagged: true,
      summary: `Integrity alert: ${metrics.burstInsertions} bulk insertion(s), ${metrics.blockedPasteAttempts} blocked paste(s), ${metrics.typedKeystrokes} keystrokes for ${wordCount} words`,
    };
  }
  return {
    flagged: false,
    summary: `Original typing verified (${metrics.typedKeystrokes} keystrokes across ${wordCount} words)`,
  };
}
