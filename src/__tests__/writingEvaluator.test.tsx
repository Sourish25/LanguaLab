import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WritingEvaluationReport } from '../components/WritingEvaluationReport';
import { WritingView } from '../components/WritingView';
import { createInitialState } from '../data/seedBank';
import {
  checkWithLanguageTool,
  detectPreferredEnglishVariant,
  evaluateWritingLocally,
  evaluateWritingWithFreeApis,
  extractGrammarIssuesFromText,
} from '../domain/writingEvaluator';
import type { WritingSubmission } from '../types/domain';

const SCREENSHOT_ESSAY =
  'Digital notifications significantly disrupt student concentration by fragmenting attention and interrupting deep learning. Even a breif glance at a phone alert forces the brain to switch tasks, making it harder to retain information and regain moentum. To stay focused during study sessions, learners can adopt two practical habits. First, students should enable Do Not Disturb mode or place their devices in another room to remove immediate temptations. Second, uusing structured study intervals with short scheduled breaks allowed learners to check their messages intentional without sacrificing deep focus or academic productivity.';

describe('Free multi-API writing evaluator', () => {
  it('catches all 5 real spelling, tense, and word-form mistakes in the sample essay offline with exact context', () => {
    const fb = evaluateWritingLocally({
      topic: 'Technology and Deep Focus in Study',
      instructions:
        'Discuss how digital notifications affect student concentration and propose two practical habits that help learners stay focused during study sessions.',
      responseText: SCREENSHOT_ESSAY,
      minWords: 60,
      maxWords: 150,
      section: 'Essay Writing',
    });

    expect(fb.grammarScore).toBeLessThan(70);
    expect(fb.summary).toMatch(/3 Spelling/i);
    expect(fb.summary).toMatch(/1 Tense/i);
    expect(fb.summary).toMatch(/1 Word Form/i);
    expect(fb.corrections.some((c) => c.category === 'Spelling' && c.original === 'breif' && c.suggestion === 'brief')).toBe(true);
    expect(fb.corrections.some((c) => c.category === 'Spelling' && c.original === 'moentum' && c.suggestion === 'momentum')).toBe(true);
    expect(fb.corrections.some((c) => c.category === 'Spelling' && c.original === 'uusing' && c.suggestion === 'using')).toBe(true);
    expect(fb.corrections.some((c) => c.category === 'Tense' && c.original === 'allowed' && c.suggestion === 'allows')).toBe(true);
    expect(fb.corrections.some((c) => c.category === 'Word Form' && c.original === 'intentional' && c.suggestion === 'intentionally')).toBe(true);
    // Zero false positives on valid words in that essay
    expect(fb.corrections).toHaveLength(5);
    for (const c of fb.corrections) {
      expect(typeof c.offset).toBe('number');
      expect(c.sentence?.length).toBeGreaterThan(10);
    }
    expect(JSON.stringify(fb)).not.toContain('\u2014');
  });

  it('detects UK vs US preference, flags grammar slips, and produces section-specific tips offline', () => {
    expect(detectPreferredEnglishVariant('Our neighbourhood colour programme is organised well.')).toBe('en-GB');
    expect(detectPreferredEnglishVariant('Our neighborhood color program is organized well.')).toBe('en-US');

    const issues = extractGrammarIssuesFromText(
      'yesterday i go to school and they is reading a apple because its very good.',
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
              {
                message: 'Possible spelling mistake found.',
                offset: 0,
                length: 6,
                replacements: [{ value: 'color' }],
                rule: { id: 'MORFOLOGIK_RULE_EN_US', issueType: 'misspelling' },
              },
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

  it('auto-evaluates on Submit, highlights exact mistakes inline, sends evaluation to teacher, and supports compact expandable teacher view', async () => {
    const prompt = createInitialState().writingPrompts[0];
    let capturedSub: WritingSubmission | null = null;
    const onSubmitWriting = vi.fn((payload) => {
      capturedSub = {
        id: 'wsub-test-1',
        promptId: payload.prompt.id,
        topic: payload.prompt.topic,
        minWords: payload.prompt.minWords,
        maxWords: payload.prompt.maxWords,
        studentName: 'Demo Student',
        responseText: payload.responseText.trim(),
        wordCount: payload.responseText.trim().split(/\s+/).length,
        timeSpentMs: payload.timeSpentMs,
        submittedAt: new Date().toISOString(),
        authorship: payload.authorship,
        aiFeedback: payload.aiFeedback,
        aiScore: payload.aiFeedback?.overallScore,
      };
      return capturedSub;
    });

    const { unmount } = render(
      <WritingView
        prompts={[prompt]}
        submissions={[]}
        classroomName="Test Lab"
        initialPracticing
        onSubmitWriting={onSubmitWriting}
      />,
    );

    const box = screen.getByLabelText(/Your Written Response/i);
    fireEvent.change(box, { target: { value: SCREENSHOT_ESSAY } });
    fireEvent.click(screen.getByRole('button', { name: /Submit Writing Response/i }));

    await waitFor(() => {
      expect(onSubmitWriting).toHaveBeenCalledTimes(1);
    });
    expect(capturedSub!.aiFeedback).toBeDefined();
    expect(capturedSub!.aiFeedback!.corrections).toHaveLength(5);

    // Auto-shown immediately after submit with exact highlighted essay + detailed cards
    expect(screen.getByRole('heading', { name: /Submission Evaluation \(Sent to Teacher\)/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Highlighted mistakes in response/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Detailed Mistakes & Fixes \(5\)/i })).toBeInTheDocument();
    const errorPills = screen.getByLabelText(/Error breakdown by type/i);
    expect(within(errorPills).getByText(/3 Spelling/i)).toBeInTheDocument();
    expect(within(errorPills).getByText(/1 Tense/i)).toBeInTheDocument();
    expect(within(errorPills).getByText(/1 Word Form/i)).toBeInTheDocument();
    expect(document.body.textContent ?? '').not.toContain('\u2014');
    unmount();

    // Teacher compact view expands to reveal the exact same detailed report
    render(
      <WritingEvaluationReport
        feedback={capturedSub!.aiFeedback!}
        responseText={capturedSub!.responseText}
        title="Student Writing Evaluation"
        compact
      />,
    );
    expect(screen.getByText(/3 Spelling · 1 Tense · 1 Word Form/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /View Full Evaluation/i }));
    expect(screen.getByRole('heading', { name: /Student Writing Evaluation/i })).toBeInTheDocument();
    expect(screen.getByText(/breif/i, { selector: 'del' })).toBeInTheDocument();
    expect(screen.getByText(/moentum/i, { selector: 'del' })).toBeInTheDocument();
    expect(screen.getByText(/uusing/i, { selector: 'del' })).toBeInTheDocument();
    expect(screen.getByText(/allowed/i, { selector: 'del' })).toBeInTheDocument();
    expect(screen.getByText(/intentional/i, { selector: 'del' })).toBeInTheDocument();
  });
});
