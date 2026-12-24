# CLSL (Communication and Life Skills Lab) Collaborator & AI Guide

This guide gives collaborators (and their AI coding assistants) everything needed to safely make light changes, UI tweaks, content additions, and bug fixes **without needing access to Vercel, Supabase, or Gemini API keys**.

## 1. Architecture at a Glance

- **Frontend:** React + Vite + TypeScript SPA deployed on **Vercel Hobby** (`https://eclsl.vercel.app`).
- **Backend / Auth / Live Sync:** **Supabase Free** (Auth, Postgres, RLS, Realtime, Storage `avatars` bucket).
- **Serverless APIs (`api/*.ts`):** Vercel Node functions enforcing Bearer JWT authentication and using server-only secrets (`SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`).
- **Speaking Studio:** On-device Moonshine WASM ASR (`@huggingface/transformers`) running locally in a Web Worker.
- **Essay AI Rubric:** `/api/check-writing` calls `gemma-4-31b-it` (primary) with `gemini-3.5-flash-lite` (fallback, omitting `temperature`).

## 2. Offline Workflow (No Secrets Needed)

You can develop and verify safely without `.env.local` or cloud credentials:

```bash
npm install
npm run dev      # Offline localStorage mode; /api/* calls are skipped/fail gracefully
npm run build    # Runs tsc -b && vite build
git diff --check # Catches whitespace/conflict issues
```

### How Offline vs Cloud Mode Works
- In `src/lib/supabase.ts`, Supabase is automatically **disabled** when:
  - `import.meta.env.MODE === 'test'` (Vitest stays 100% offline and deterministic), or
  - `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are unset or malformed.
- When Supabase is disabled, login, student progress, assignments, writing/speaking submissions, and Live Battle rooms run purely in browser `localStorage` + `BroadcastChannel`.
- Demo account format (local/offline dev):
  - Admin: `ADM-<CODE>-<NUM>` (e.g., `ADM-LANGUALAB-1`)
  - Teacher: `TCH-<INSTITUTE>-<TEACHER>` (e.g., `TCH-00001-1`)
  - Student: `STU-<INSTITUTE>-<TEACHER>-<STUDENT>` (e.g., `STU-00001-1-1`)
  - Default seeded passwords live in `src/domain/accessIds.ts` for offline testing only. Do **not** paste live/changed passwords into commits or issues.

## 3. Safe Edit Zones vs Do-Not-Touch Zones

### Safe for collaborators & AI assistants
- UI polish, layout, responsive CSS, copy fixes, icons: `src/components/*`, `src/styles/*` (respect design rules in Section 6).
- Curriculum & static practice content: `src/data/*`.
- Pure client-side helpers & unit tests: `src/domain/levels.ts`, `src/domain/picker.ts`, `src/domain/streaks.ts`, `src/domain/time.ts`, `src/domain/topics.ts`, `src/domain/writingSpeaking.ts`, `src/__tests__/*`.
- Docs: `README.md`, `docs/*`.

### Ask the repo owner before touching
- `api/*.ts` (server auth, provisioning, password resets, revocation, Gemini essay grading)
- `vercel.json` (SPA rewrites, cache rules, WASM MIME, security headers, no COOP/COEP)
- `src/lib/supabase.ts`, `src/lib/supabaseData.ts`, `src/lib/syncMerge.ts` (Realtime, OCC retries, conflict-free merging, tombstones)
- `src/domain/accessIds.ts` & `src/domain/storage.ts` (Access ID parsing, storage hydration)
- `src/domain/liveBattle.ts` (dual localStorage + `public.live_battle_rooms` Realtime sync)
- `.env*`, `.gitignore`, and Supabase SQL schema/RLS migrations

## 4. API Route Contracts (Reference Only)

All routes accept/return `application/json`, set `Cache-Control: no-store`, and return `{ ok: false, error }` on non-2xx.

| Endpoint | Method | Auth | Request Body | Success Response |
| --- | --- | --- | --- | --- |
| `/api/bootstrap-demo` | `POST` | Public (idempotent, never overwrites changed passwords or tombstoned non-demo defaults) | `{}` | `200 { ok: true, createdCount, alreadyReady?, repairedCount? }` |
| `/api/update-password` | `POST` | Bearer JWT (`self`, `admin`, or owning `teacher`) | `{ accessId, newPassword }` (6–128 chars, non-whitespace) | `200 { ok: true, accessId }` |
| `/api/provision-user` | `POST` | Bearer JWT (`admin` or `teacher` for own cohort students) | `{ accessId, password, displayName, role, instituteId, teacherCode, studentCode?, assignedTeacherId?, studentSeatLimit? }` | `201 { ok: true, userId, accessId, role, ... }` |
| `/api/revoke-user` | `POST` | Bearer JWT (`admin` or owning `teacher`; blocks self, `admin`, demo IDs) | `{ accessId }` | `200 { ok: true, accessId, role }` |
| `/api/check-writing` | `POST` | Bearer JWT (rate-limited, 20s timeout) | `{ topic, instructions, responseText, minWords, maxWords }` | `200 { ok: true, feedback }` |

Environment variable names used in Vercel (values are **never** stored in Git):
- Client/build (`VITE_`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- Server-only (Production only): `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`

## 5. Database & Realtime Sync Overview

### Key Supabase Tables (RLS enabled on all tables)
- `public.profiles`: Identity & hierarchy (`user_id`, `access_id`, `role`, `institute_id`, `teacher_code`, `student_code`, `assigned_teacher_id`, `student_seat_limit`, `display_name`, `avatar_url`, `is_demo`). Trigger `guard_profile_immutable_columns()` blocks non-service-role changes to role/cohort/identity columns.
- `public.workspace_snapshots`: Shared JSONB envelope `{ state, meta: { version, tombstones, updatedAt } }` keyed by `institute_id` (`'00001'`), with monotonic `version` + `updated_at` trigger. Always stores `accessIds[].passwordHash = ''`.
- `public.live_battle_rooms`: Active cross-device Live Battle duels (`code`, `mode`, `skill`, `status`, `host_access_id`, `room_json`, `updated_at`).
- `public.institutes` + normalized tables (`questions`, `assignments`, `attempts`, `mistakes`, `writing_submissions`, `speaking_attempts`, `live_arena_sessions`, etc.).
- Storage bucket: `avatars` (2 MB limit; PNG/JPEG/WebP/GIF only; `image/svg+xml` blocked).

### Realtime Publication (`supabase_realtime`)
Publishes changes for:
- `public.workspace_snapshots`
- `public.profiles`
- `public.live_battle_rooms`
- `public.live_arena_sessions`

### Sync Rules You Must Not Break
When adding new state mutations in `src/App.tsx`:
- Always use `commitState` / `updateState` (never write directly to `localStorage`).
- Use `{ immediate: true }` for user-initiated durable actions (submissions, mistake retries, seen-cycle resets, message acknowledgements, assignments, reviews, Live Battle records, account changes).
- Leave `src/lib/syncMerge.ts` deterministic and conflict-free:
  - `weightedPointsEarned` / `weightedPointsPossible` recompute from merged question weights when concurrent answers expand `answeredIds` / `correctIds`.
  - `seenQuestionIds` and `seenQuestionIdsByStudent` use 3-way set merging (`base`) so `resetSeenHistory` stays cleared while concurrent new seen IDs survive.
  - Deletions in `bank`, `assignments`, `accessIds`, `writingPrompts`, `speakingParagraphs`, `teacherMessages`, `progressionDeadlines` must go through tombstones so deleted rows do not resurrect.
  - `WritingSubmission.aiFeedback` and `aiScore` persist when submitted after running **Check with AI** and merge cleanly across devices.

## 6. Design Language Checklist

- **Colors:** Flat obsidian `#000000` canvas, `#141414` / `#101010` cards, solid `#B8F25A` lime, solid `#FF8A1E` orange.
- **Avoid:** Gradients, inset glow shadows, decorative filler badges, and em dashes (`—`) in UI text.
- **Preserve:** Anti-AI login checks (`LoginScreen.tsx`), student copy-paste blocking (`useCopyPasteGuard`), and inline YouTube iframes in Listening (never add `COEP: require-corp`).

## 7. Verification & Git Handoff

Always run before opening a PR:

```bash
npm run build
git diff --check
npx vitest run --no-file-parallelism src/__tests__/syncMerge.test.ts src/__tests__/actions.test.ts src/__tests__/writingAndSpeaking.test.tsx
```

Full integration check:

```bash
npx vitest run --no-file-parallelism src/__tests__/app.integration.test.tsx src/__tests__/levelsMistakesAndMonitoring.test.tsx src/__tests__/streaksAndLeaderboard.test.tsx
```

Known pre-existing unrelated test drift (do not treat as a regression from unrelated UI work):
- `src/__tests__/teacherHomeAndExcel.test.tsx` (3 wording assertions on `Final Result (Accuracy)`, `No attempts`, `15s (4s/Q)`).
- `src/__tests__/antiAiSoundAndUnifiedSkills.test.tsx` (older Student nav assertion before `Live Battle`).

Workflow:
1. Create a feature branch (`git checkout -b ui/short-description`).
2. Make focused edits inside the safe zones.
3. Run the verification commands above.
4. Push your branch and open a Pull Request against `master` so the owner can review and deploy (only `master` deploys to production on Vercel).

## 8. Copy-Paste Prompt for a Collaborator's AI

```text
You are making a small, safe change in the CLSL (Communication and Life Skills Lab) repo.
First read AGENTS.md and docs/COLLABORATOR_AI_GUIDE.md.
Work strictly offline (no Vercel, Supabase, or Gemini keys).
Do NOT modify api/*.ts, vercel.json, src/lib/supabase*.ts, src/lib/syncMerge.ts, src/domain/liveBattle.ts, .env*, or .gitignore.
Follow the flat obsidian (#000000/#141414/#101010) + solid lime (#B8F25A) / orange (#FF8A1E) style with zero gradients, zero inset glows, and zero em dashes in UI copy.
Task: <describe your small change here>
When done, run npm run build, git diff --check, and the relevant Vitest file with --no-file-parallelism, and summarize only the files changed and exact test results.
```
