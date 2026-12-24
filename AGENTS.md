# AGENTS.md

Instructions for AI coding assistants working on CLSL (Communication and Life Skills Lab, formerly LanguaLab).

Read [docs/COLLABORATOR_AI_GUIDE.md](./docs/COLLABORATOR_AI_GUIDE.md) before making changes.

## Hard Rules

1. **No cloud access required or assumed.** Work offline using `localStorage` mode (`npm run dev`) and Vitest (`MODE === 'test'`). Never ask for, invent, hardcode, or commit `.env`, `.env.local`, Vercel tokens, Supabase service role keys, or Gemini API keys.
2. **Do not modify production infrastructure files** unless the repository owner explicitly asks:
   - `api/*.ts`
   - `vercel.json`
   - `src/lib/supabase.ts`, `src/lib/supabaseData.ts`, `src/lib/syncMerge.ts`
   - `.gitignore`, `.env.example`, or Supabase migrations
3. **Never weaken security or data invariants:**
   - Never store `passwordHash` inside `workspace_snapshots` (must stay `''`).
   - Never add `COOP` or `COEP: require-corp` headers to `vercel.json` (breaks YouTube Listening iframes).
   - Never allow `image/svg+xml` avatar uploads.
   - Keep anti-AI login checks (`LoginScreen.tsx`) and student copy-paste guards (`useCopyPasteGuard`) intact.
4. **Follow the visual design system:**
   - Flat obsidian palette: `#000000` background, `#141414` / `#101010` surfaces, solid `#B8F25A` lime, solid `#FF8A1E` orange.
   - Zero gradients, zero inset glows, zero em dashes (`—`) in UI copy.
5. **Keep changes small, tested, and on a branch/PR** (never force-push `master`). Run:
   ```bash
   npx tsc -b --noEmit
   npm run build
   git diff --check
   ```
   and relevant Vitest files with `npx vitest run --no-file-parallelism <file>`.
