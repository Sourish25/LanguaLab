import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WritingView } from '../components/WritingView';
import { createInitialState } from '../data/seedBank';
import {
  checkWithLanguageTool,
  detectPreferredEnglishVariant,
  evaluateWritingLocally,
  evaluateWritingWithFreeApis,
  extractGrammarIssuesFromText,
} from '../domain/writingEvaluator';

describe('Free multi-API writing evaluator', () => {
  it('detects UK vs US preference, flags grammar slips, and produces section-specific tips offline', () => {
    expect(detectPreferredEnglishVariant('Our neighbourhood colour programme is organised well.')).toBe('en-GB');
    expect(detectPreferredEnglishVariant('Our neighborhood color program is organized well.')).toBe('en-US');

    const issues = extractGrammarIssuesFromText(
      "yesterday i go to school and they is reading a apple because its very good.",
      'Essay Writing',
    );
    expect(issues.some((c) => c.original === 'i' && c.suggestion === 'I')).toBe(true);
    expect(issues.some((c) => c.original.toLowerCase() === 'they is' && c.suggestion.toLowerCase() === 'they are')).toBe(true);
    expect(issues.some((c) => c.original.toLowerCase() === 'a apple' && c.suggestion.toLowerCase() === 'an apple')).toBe(true);

    const emailFb = evaluateWritingLocally({
      topic: 'Requesting Library Extension',
      instructions: 'Write a polite email requesting two extra days to return a textbook.',
      responseText: 'I need more time for my library book because I was busy this week and it is very good to study.',
      minWords: 30,
      maxWords: 120,
      section: 'Email Writing',
    });
    expect(emailFb.providerLabel).toBe('CLSL Offline Rubric');
    expect(emailFb.overallScore).toBeGreaterThanOrEqual(0);
    expect(emailFb.overallScore).toBeLessThanOrEqual(100);
    expect(emailFb.readability?.wordCount).toBeGreaterThan(15);
    expect(emailFb.sectionTips?.some((t) => /greeting|Subject/i.test(t))).toBe(true);
    expect(emailFb.wordUpgrades?.some((u) => u.word === 'very')).toBe(true);
    expect(JSON.stringify(emailFb)).not.toContain('\u2014');
  });

  it('calls LanguageTool, filters UK/US spelling false positives, and merges Dictionary API upgrades', async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('api.languagetool.org')) {
        return new Response(
          JSON.stringify({
            matches: [
              // UK/US equivalence: must be filtered out!
              {
                message: 'Possible spelling mistake found.',
                offset: 0,
                length: 6,
                replacements: [{ value: 'color' }],
                rule: { id: 'MORFOLOGIK_RULE_EN_US', issueType: 'misspelling' },
              },
              // Real grammar error: must be kept!
              {
                message: 'Use "are" after plural subject.',
                offset: 20,
                length: 7,
                replacements: [{ value: 'they are' }],
                rule: { id: 'SUBJECT_VERB', issueType: 'grammar', category: { id: 'GRAMMAR' } },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('api.dictionaryapi.dev')) {
        return new Response(
          JSON.stringify([
            {
              meanings: [
                {
                  synonyms: ['advantageous', 'beneficial', 'favorable'],
                  definitions: [{ synonyms: ['worthy'] }],
                },
              ],
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('', { status: 404 });
    }) as unknown as typeof fetch;

    const text = 'colour choices help they is writing good essays because good practice matters.';
    const lt = await checkWithLanguageTool(text, 'en-US', { fetchImpl: mockFetch });
    expect(lt.corrections.some((c) => c.original === 'colour')).toBe(false);
    expect(lt.corrections.some((c) => c.original === 'they is' && c.suggestion === 'they are')).toBe(true);

    const result = await evaluateWritingWithFreeApis(
      {
        topic: 'Essay Practice',
        instructions: 'Write about improving essay clarity.',
        responseText: text,
        minWords: 10,
        maxWords: 100,
        section: 'Essay Writing',
      },
      {
        engineMode: 'auto',
        serverAiFn: async () => ({ feedback: null, error: 'Not configured.' }),
        fetchImpl: mockFetch,
      },
    );

    expect(result.feedback.providerLabel).toBe('LanguageTool + Dictionary API + CLSL Rubric');
    expect(result.fallbackNote).toMatch(/LanguageTool/i);
    expect(result.feedback.corrections.some((c) => c.suggestion === 'they are')).toBe(true);
    expect(result.feedback.wordUpgrades?.find((u) => u.word === 'good')?.alternatives.length).toBeGreaterThan(0);
    expect(JSON.stringify(result.feedback)).not.toContain('\u2014');
  });

  it('prefers Tier 1 CLSL Gemini AI when available and falls back cleanly on LanguageTool HTTP 429', async () => {
    const serverAiFn = vi.fn(async () => ({
      feedback: {
        overallScore: 91,
        grammarScore: 92,
        vocabularyScore: 90,
        coherenceScore: 91,
        relevanceScore: 91,
        summary: 'Clear, persuasive essay with strong transitions.',
        strengths: ['Well-structured paragraphs'],
        improvements: ['Add one concrete example'],
        corrections: [],
        model: 'gemma-4-31b-it',
        checkedAt: new Date().toISOString(),
      },
      error: null,
    }));

    const tier1 = await evaluateWritingWithFreeApis(
      {
        topic: 'Focus',
        instructions: 'Explain deep work.',
        responseText: 'Deep work builds strong learning outcomes across every semester.',
        minWords: 5,
        maxWords: 100,
      },
      { engineMode: 'auto', serverAiFn },
    );
    expect(tier1.feedback.overallScore).toBe(91);
    expect(tier1.feedback.providerLabel).toBe('CLSL Gemini AI');
    expect(serverAiFn).toHaveBeenCalledTimes(1);

    const failingFetch = vi.fn(async () => new Response('rate limit', { status: 429 })) as unknown as typeof fetch;
    const fallback = await evaluateWritingWithFreeApis(
      {
        topic: 'Focus',
        instructions: 'Explain deep work.',
        responseText: 'Students focus well when phones stay silent during study hours.',
        minWords: 5,
        maxWords: 100,
      },
      { engineMode: 'languagetool', fetchImpl: failingFetch },
    );
    expect(fallback.feedback.providerLabel).toBe('CLSL Offline Rubric');
    expect(fallback.fallbackNote).toMatch(/built-in writing rubric/i);
  });

  it('lets students evaluate rough drafts directly inside WritingView and see rubric + upgrades', async () => {
    const prompt = createInitialState().writingPrompts[0];
    render(
      <WritingView
        prompts={[prompt]}
        submissions={[]}
        classroomName="Test Lab"
        initialPracticing
        onSubmitWriting={vi.fn()}
      />,
    );

    const box = screen.getByLabelText(/Your Written Response/i);
    fireEvent.change(box, {
      target: {
        value: 'yesterday i saw they is reading a apple because reading is very good and good habits help',
      },
    });
    expect(screen.getByLabelText(/Writing evaluation engine/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Evaluate & Suggest Improvements/i }));

    await waitFor(() => {
      expect(screen.getByRole('region', { name: /AI writing feedback/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/CLSL Offline Rubric/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Vocabulary Upgrades/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Suggested Edits/i })).toBeInTheDocument();
    expect(screen.getByText(/they are/i)).toBeInTheDocument();
    expect(document.body.textContent ?? '').not.toContain('\u2014');
  });
});
