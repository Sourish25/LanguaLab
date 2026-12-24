# CLSL (Communication and Life Skills Lab)

**Beyond Words, Towards Excellence.**

CLSL (formerly LanguaLab) is a React + Vite + TypeScript English communication and life skills platform covering Grammar, Vocabulary, Listening, Reading, Writing, Speaking, Life Skills, Study Hub, Mistake Clearance, Streaks/Leaderboards, Live Battle Arena, and Teacher/Admin studios.

- Live app: `https://eclsl.vercel.app`
- Stack: React 19, Vite 6, TypeScript, Vercel Serverless Functions, Supabase (Auth, Postgres, Realtime, Storage), Gemini/Gemma essay feedback (`gemma-4-31b-it` primary, `gemini-3.5-flash-lite` fallback), and on-device Moonshine WASM ASR for Speaking.

## Local Quickstart (No API Keys Needed)

```bash
npm install
npm run dev
```

Without `.env.local`, the app runs cleanly in offline `localStorage` mode so contributors can edit UI, styles, content, and tests without Vercel or Supabase credentials.

## Collaborators & AI Assistants

Before editing code or prompting an AI assistant on this repository, read:

- [AGENTS.md](./AGENTS.md) — short safety rules for AI coding agents.
- [docs/COLLABORATOR_AI_GUIDE.md](./docs/COLLABORATOR_AI_GUIDE.md) — full architecture, API contracts, database/Realtime overview, safe edit zones, design tokens, and a ready-to-paste prompt for your collaborator's AI.
