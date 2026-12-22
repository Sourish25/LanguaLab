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
  'Cypress',
  '__cypress',
] as const;

const AUTOMATION_DOM_SELECTORS = [
  '[data-browser-use]',
  '[data-stagehand]',
  '[data-playwright]',
  '[data-agent-id]',
  '[data-claude-browser]',
  '[browser-use-highlight]',
  '#browser-use-highlight',
  '.browser-use-overlay',
] as const;

export function isJsdomEnvironment(): boolean {
  return typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '');
}

export function isUntrustedBrowserEvent(
  event: { isTrusted?: boolean } | null | undefined,
): boolean {
  if (isJsdomEnvironment()) return false;
  return event?.isTrusted === false;
}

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
    const docKeys = [
      ...Object.keys(document),
      ...Object.getOwnPropertyNames(document),
    ];
    if (
      docKeys.some(
        (k) =>
          k.startsWith('$cdc_') ||
          k.startsWith('cdc_') ||
          k.startsWith('__webdriver_') ||
          k.startsWith('__selenium_') ||
          k.startsWith('__pw_'),
      )
    ) {
      reasons.push('Browser driver controller symbol detected');
    }

    const winOwnKeys = Object.getOwnPropertyNames(window);
    if (
      winOwnKeys.some(
        (k) =>
          k.startsWith('$cdc_') ||
          k.startsWith('cdc_') ||
          k.startsWith('__webdriver_') ||
          k.startsWith('__playwright') ||
          k.startsWith('__puppeteer'),
      )
    ) {
      reasons.push('Automation runtime binding detected');
    }

    if (typeof document.querySelector === 'function') {
      for (const selector of AUTOMATION_DOM_SELECTORS) {
        if (document.querySelector(selector)) {
          reasons.push('Autonomous browser extension marker detected');
          break;
        }
      }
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

const CLIPBOARD_INPUT_TYPES = new Set([
  'insertFromPaste',
  'insertFromPasteAsQuotation',
  'insertFromDrop',
  'insertFromYank',
]);

export function extractInsertedSlice(previousText: string, nextText: string): string {
  if (nextText === previousText) return '';
  const prevLen = previousText.length;
  const nextLen = nextText.length;
  let prefix = 0;
  const maxPrefix = Math.min(prevLen, nextLen);
  while (prefix < maxPrefix && previousText.charCodeAt(prefix) === nextText.charCodeAt(prefix)) {
    prefix += 1;
  }
  let suffix = 0;
  const maxSuffix = Math.min(prevLen - prefix, nextLen - prefix);
  while (
    suffix < maxSuffix &&
    previousText.charCodeAt(prevLen - 1 - suffix) === nextText.charCodeAt(nextLen - 1 - suffix)
  ) {
    suffix += 1;
  }
  return nextText.slice(prefix, nextLen - suffix);
}

/**
 * Detects desktop and mobile clipboard insertions (including keyboard clipboard
 * chips that fire `insertText` or IME commits without a `paste` event) while
 * still allowing single-character typing, autocorrect, and single-word swipe typing.
 */
export function isClipboardLikeInsertion(
  previousText: string,
  nextText: string,
  meta?: {
    inputType?: string;
    insertedData?: string | null;
    maxSingleTokenChars?: number;
  },
): boolean {
  const inputType = meta?.inputType ?? '';
  if (CLIPBOARD_INPUT_TYPES.has(inputType)) {
    return true;
  }
  if (inputType === 'historyUndo' || inputType === 'historyRedo') {
    return false;
  }

  const inserted =
    typeof meta?.insertedData === 'string' && meta.insertedData.length > 0
      ? meta.insertedData
      : extractInsertedSlice(previousText, nextText);

  if (inserted.length <= 1) return false;

  // Reject multi-character insertions containing newlines (e.g., pasted paragraphs or lists).
  if (/\r|\n/.test(inserted)) {
    return true;
  }

  // Reject multi-word insertions in a single input event (clipboard chips / dictation dumps).
  // Single-word swipe typing and mobile autocorrect only insert one token plus optional edge space.
  if (/\S+\s+\S+/.test(inserted)) {
    return true;
  }

  const maxTokenChars = meta?.maxSingleTokenChars ?? 18;
  return inserted.length > maxTokenChars;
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

export interface LoginInteractionMetrics {
  accessIdValue: string;
  passwordValue: string;
  idKeystrokes: number;
  pwKeystrokes: number;
  idPasted: boolean;
  pwPasted: boolean;
  submitTrusted: boolean;
  elapsedSinceMountMs: number;
}

export function evaluateLoginInteractionSignals(
  metrics: LoginInteractionMetrics,
): AutomationSignalReport {
  const reasons: string[] = [];
  const hasIdText = metrics.accessIdValue.trim().length > 0;
  const hasPwText = metrics.passwordValue.length > 0;

  if (hasIdText && metrics.idKeystrokes === 0 && !metrics.idPasted) {
    reasons.push('Zero-keystroke scripted ID fill detected');
  }
  if (hasPwText && metrics.pwKeystrokes === 0 && !metrics.pwPasted) {
    reasons.push('Zero-keystroke scripted password fill detected');
  }
  if (!isJsdomEnvironment() && !metrics.submitTrusted) {
    reasons.push('Untrusted programmatic form submission detected');
  }
  if (
    !isJsdomEnvironment() &&
    metrics.elapsedSinceMountMs < 450 &&
    (hasIdText || hasPwText) &&
    !metrics.idPasted &&
    !metrics.pwPasted
  ) {
    reasons.push('Sub-threshold automated submission timing detected');
  }

  return {
    detected: reasons.length > 0,
    reasons,
  };
}
