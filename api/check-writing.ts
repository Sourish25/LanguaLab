import { GoogleGenAI, Type } from '@google/genai';
import { createClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const DEFAULT_MODEL = 'gemma-4-31b-it';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';
const MAX_ESSAY_CHARS = 12000;

function parseJsonResponse(raw: string): Record<string, unknown> {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned || '{}') as Record<string, unknown>;
}

interface CheckWritingBody {
  topic?: unknown;
  instructions?: unknown;
  responseText?: unknown;
  minWords?: unknown;
  maxWords?: unknown;
  submissionId?: unknown;
}

function clampScore(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function toStringArray(value: unknown, maxItems = 5): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === 'string' ? item.replace(/\u2014/g, '-').trim() : ''))
    .filter(Boolean)
    .slice(0, maxItems);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) {
    return res.status(503).json({
      error:
        'AI essay checker is not configured yet. Add GEMINI_API_KEY in Vercel Environment Variables (server-only, never VITE_).',
    });
  }

  const supabaseUrl = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

  // Optional Supabase JWT verification when Supabase auth header is supplied (and enforced once service key is set).
  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  let verifiedUserId: string | null = null;

  if (supabaseUrl && (bearerToken || serviceKey)) {
    if (!bearerToken && serviceKey) {
      return res.status(401).json({ error: 'Sign in required before calling AI essay check.' });
    }
    const authClient = createClient(supabaseUrl, anonKey || serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await authClient.auth.getUser(bearerToken);
    if (error || !data.user) {
      return res.status(401).json({ error: 'Invalid or expired session token.' });
    }
    verifiedUserId = data.user.id;
  }

  const body = (req.body ?? {}) as CheckWritingBody;
  const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 240) : '';
  const instructions = typeof body.instructions === 'string' ? body.instructions.trim().slice(0, 1200) : '';
  const responseText = typeof body.responseText === 'string' ? body.responseText.trim() : '';
  const minWords = Number.isFinite(Number(body.minWords)) ? Math.max(0, Math.floor(Number(body.minWords))) : 0;
  const maxWords = Number.isFinite(Number(body.maxWords)) ? Math.max(1, Math.floor(Number(body.maxWords))) : 500;
  const submissionId = typeof body.submissionId === 'string' ? body.submissionId.trim().slice(0, 120) : '';

  if (!responseText) {
    return res.status(400).json({ error: 'Write an essay response before checking with AI.' });
  }
  if (responseText.length > MAX_ESSAY_CHARS) {
    return res.status(400).json({ error: 'Essay text exceeds the maximum allowed length.' });
  }

  const primaryModel = (process.env.GEMINI_MODEL ?? DEFAULT_MODEL).trim() || DEFAULT_MODEL;
  const candidateModels = primaryModel === FALLBACK_MODEL ? [primaryModel] : [primaryModel, FALLBACK_MODEL];

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      overallScore: { type: Type.INTEGER },
      grammarScore: { type: Type.INTEGER },
      vocabularyScore: { type: Type.INTEGER },
      coherenceScore: { type: Type.INTEGER },
      relevanceScore: { type: Type.INTEGER },
      summary: { type: Type.STRING },
      strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
      improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
      corrections: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            original: { type: Type.STRING },
            suggestion: { type: Type.STRING },
            reason: { type: Type.STRING },
          },
          required: ['original', 'suggestion', 'reason'],
        },
      },
    },
    required: [
      'overallScore',
      'grammarScore',
      'vocabularyScore',
      'coherenceScore',
      'relevanceScore',
      'summary',
      'strengths',
      'improvements',
      'corrections',
    ],
  };

  const prompt = [
    'You are an English writing evaluator for LanguaLab.',
    'Grade the student essay strictly on the rubric below and return structured JSON.',
    'Never use em dashes in feedback text.',
    `Topic: ${topic || 'General Writing'}`,
    `Prompt Instructions: ${instructions || 'Respond clearly to the topic.'}`,
    `Target Word Range: ${minWords} to ${maxWords} words`,
    '',
    'Student Essay:',
    responseText,
  ].join('\n');

  try {
    const ai = new GoogleGenAI({ apiKey });
    let usedModel = primaryModel;
    let rawText = '';
    let lastError: unknown = null;

    for (const modelId of candidateModels) {
      try {
        // gemini-3.5-flash-lite rejects/ignores custom sampling parameters like temperature.
        const isLite = modelId.includes('flash-lite');
        const result = await ai.models.generateContent({
          model: modelId,
          contents: prompt,
          config: {
            ...(isLite ? {} : { temperature: 0.2 }),
            responseMimeType: 'application/json',
            responseSchema,
          },
        });
        rawText = result.text ?? '';
        usedModel = modelId;
        lastError = null;
        break;
      } catch (err: unknown) {
        lastError = err;
      }
    }

    if (lastError) {
      throw lastError;
    }

    const parsed = parseJsonResponse(rawText);
    const rawCorrections = Array.isArray(parsed.corrections) ? parsed.corrections : [];
    const corrections = rawCorrections
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const row = item as Record<string, unknown>;
        const original = typeof row.original === 'string' ? row.original.replace(/\u2014/g, '-').trim() : '';
        const suggestion = typeof row.suggestion === 'string' ? row.suggestion.replace(/\u2014/g, '-').trim() : '';
        const reason = typeof row.reason === 'string' ? row.reason.replace(/\u2014/g, '-').trim() : '';
        if (!original || !suggestion) return null;
        return { original, suggestion, reason };
      })
      .filter((c): c is { original: string; suggestion: string; reason: string } => c !== null)
      .slice(0, 6);

    const feedback = {
      overallScore: clampScore(parsed.overallScore),
      grammarScore: clampScore(parsed.grammarScore),
      vocabularyScore: clampScore(parsed.vocabularyScore),
      coherenceScore: clampScore(parsed.coherenceScore),
      relevanceScore: clampScore(parsed.relevanceScore),
      summary:
        typeof parsed.summary === 'string'
          ? parsed.summary.replace(/\u2014/g, '-').trim().slice(0, 500)
          : 'Essay evaluated.',
      strengths: toStringArray(parsed.strengths, 4),
      improvements: toStringArray(parsed.improvements, 4),
      corrections,
      model: usedModel,
      checkedAt: new Date().toISOString(),
    };

    if (submissionId && supabaseUrl && serviceKey && verifiedUserId) {
      const adminClient = createClient(supabaseUrl, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      await adminClient
        .from('writing_submissions')
        .update({ ai_score: feedback.overallScore, ai_feedback: feedback })
        .eq('id', submissionId)
        .eq('student_user_id', verifiedUserId);
    }

    return res.status(200).json({ feedback });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gemini request failed.';
    return res.status(502).json({ error: `Could not evaluate essay: ${message}` });
  }
}
