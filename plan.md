# NUT — MVP Implementation Plan

> Navigate, Understand, Transform — turns global research into local products you can explain, fix, and defend.
> Source brief: `docs/idea.txt` · Pitch deck: `docs/nut.html`

## Architecture decision: drive the pipeline with local Claude Code

`@anthropic-ai/claude-agent-sdk` (v0.3.312, matching the installed `claude` CLI 2.1.312) runs the local
Claude Code binary as a subprocess from the Next.js server. It inherits local CLI auth, so the pipeline
runs on the existing subscription with **no API key**. It covers, with no extra services:

| NUT needs | SDK option |
| --- | --- |
| search stage | built-in `WebSearch` tool — no Semantic Scholar / Serper key |
| typed stage results | `outputFormat: { type: 'json_schema', schema }` |
| "spawn a subagent" in `break` | `agents: {...}` + `Task` |
| per-node chat with context | `resume: sessionId` / `forkSession` |
| model selection | `model: 'opus' \| 'sonnet' \| 'haiku'` |
| cost safety | `maxBudgetUsd` per run |
| **build** stage (full scaffolding) | `cwd: workspaces/<id>`, `permissionMode: 'acceptEdits'` |

**Constraint:** this is a **local-only app**. Auth lives in the macOS keychain and stages run for minutes,
so it cannot deploy to Vercel serverless. Fine for a hackathon demo on the laptop — do not plan a deploy.

### Decisions taken

| Question | Decision |
| --- | --- |
| AI backend | Local Claude Code via the Agent SDK (subscription auth, no API key) |
| Persistence | SQLite + Prisma 7 |
| Auth / user management | Skipped for MVP — implicit `userId = "local"` |
| Build stage | Full code scaffolding, sandboxed under `workspaces/` |

---

## Phase 0 · Scaffold (~15 min)

```bash
cd /Users/junhan/Desktop/hackathon/luna
export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"
nvm use default                      # v24.22.0 (lts/krypton)
node -v > .nvmrc && sed -i '' 's/^v//' .nvmrc   # -> "24.22.0"

mkdir -p docs && mv idea.txt nut.html docs/
npx create-next-app@latest . --ts --app --eslint --src-dir \
    --no-tailwind --import-alias "@/*" --no-turbopack

npm i @anthropic-ai/claude-agent-sdk zod
npm i -D prisma@^7 && npm i @prisma/client@^7
npx prisma init --datasource-provider sqlite
```

Pin Prisma explicitly: the npm `latest` tag currently points at `8.0.0-rc.28`, so a bare
`npm i prisma` silently installs a release candidate. `prev` is `7.10.1`.

**Phase 0 exit gate.** `scripts/smoke.mjs` calls
`query({ prompt: 'reply OK', options: { model: 'haiku', maxTurns: 1 } })` and prints the result.
If this prints **without** an API key present, the whole architecture is confirmed.
Run this *first* — every phase below depends on it.

---

## Phase 1 · Data model

Seven stages, one `Node` table, self-referencing tree.

```prisma
model Project {
  id        String   @id @default(cuid())
  title     String
  topic     String
  params    String   // JSON: localization, language, gapsAllowed,
                     // goodHardwareOnly, initBranch, productBranch, citationCount
  model     String   @default("sonnet")
  nodes     Node[]
  createdAt DateTime @default(now())
}

model Node {
  id        String   @id @default(cuid())
  projectId String
  parentId  String?
  parent    Node?    @relation("tree", fields: [parentId], references: [id])
  children  Node[]   @relation("tree")
  stage     String   // ROOT|IDEA|BREAK|MOCK|IMPL|COMPARE|EDUCATE|BUILD
  title     String
  status    String   @default("pending") // pending|running|done|error|eliminated
  data      String?  // JSON payload, shape per stage
  sessionId String?  // Claude Code session -> chat resumes here
  runs      Run[]
  messages  Message[]
}

model Run     { id String @id @default(cuid()) nodeId String stage String
                status String costUsd Float? log String? startedAt DateTime @default(now()) finishedAt DateTime? }
model Message { id String @id @default(cuid()) nodeId String role String content String createdAt DateTime @default(now()) }
```

Tree shape produced by the pipeline:

```
ROOT(topic + params)
└── IDEA ×init_branch        ← search + dedup
    ├── BREAK                ← support / gaps (subagent)
    └── IMPL ×product_branch ← mock
        ├── COMPARE          ← competitors + feature suggestions
        └── EDUCATE          ← 3-sentence summary + ≤6-step research plan + chat
            └── BUILD        ← prototype repo + deck + docs
```

---

## Phase 2 · Frontend shell with fixtures

This is roadmap step 2 from `docs/idea.txt`. Build it against **hard-coded JSON fixtures** in
`src/lib/fixtures/` before any SDK call, so the UI stays demoable while the pipeline is mid-rewrite.

- `/` — project list
- `/new` — topic input, the 7 parameter controls, model dropdown
- `/projects/[id]` — two panes: tree on the left (plain nested `<ul>` + indent; React Flow only if
  time permits), node detail on the right with tabs **Detail / Chat / Files**, and per-node action
  buttons `Re-search · Break · Mock · Compare · Educate · Build`, enabled by stage.

No styling beyond layout — structure only, per the brief.

---

## Phase 3 · Pipeline engine

`src/lib/pipeline/` — one module per stage, each exporting `{ schema, prompt(ctx), allowedTools }`,
driven by a single generic runner:

```ts
const q = query({ prompt: stage.prompt(ctx), options: {
  model: project.model,
  allowedTools: ['WebSearch', 'WebFetch'],
  outputFormat: { type: 'json_schema', schema: stage.schema },
  maxBudgetUsd: 1.0,
  includePartialMessages: true,
  persistSession: true,          // capture sessionId for later chat
}})
```

Parameters map into **prompts, not code**:

- `citation_count`, `language` → search constraints in the `search` stage
- `good_hardware_only`, `gaps_allowed` → elimination criteria in `break`
- `localization` → injected into `compare` as: *"an existing product in another market is not a
  competitor if absent locally — treat it as the opportunity."*

Jobs run in-process (a `Map<runId, AbortController>`) and stream to the UI over SSE at
`GET /api/runs/[id]/stream`. No queue service — the app is single-user and local.

Mutations are **route handlers**, not server actions:

- `POST /api/projects`
- `POST /api/nodes/[id]/run` — body `{ stage }`
- `POST /api/nodes/[id]/chat`
- `GET  /api/runs/[id]/stream` — SSE
- `GET  /api/projects/[id]/files`

Set `export const maxDuration`, and run under `next dev` / `next start` — never serverless.

---

## Phase 4 · Chat + build

- **Chat** — `resume: node.sessionId`. The educate node's own session already holds the research
  context, so no RAG and no re-prompting.
- **Build** — `cwd: workspaces/<projectId>/`, `permissionMode: 'acceptEdits'`,
  `allowedTools: ['Read','Write','Edit','Bash','WebSearch']`, producing a prototype plus `PITCH.md`
  and `REPORT.md`. The Files tab reads that directory. Keep `workspaces/` out of git so a runaway
  agent cannot touch the app's own source.

---

## Deferred (decided, not forgotten)

Auth, Claude/Codex OAuth, deployment. Route handlers take an implicit `userId = "local"` so adding
real auth later is a column, not a refactor.

## Sequencing risk

The ordering is deliberate: smoke test → fixtures → engine. If the Phase 0 smoke test fails, the
fallback is `ANTHROPIC_API_KEY` with identical SDK code — one env var, zero code change — so Phase 2
is never blocked.

---

# Build status — 2026-10-29

All four phases are implemented and verified end to end.

| Phase | State | Evidence |
| --- | --- | --- |
| 0 · Scaffold | done | Next 16.4.3, Node 24.22.0 pinned in `.nvmrc`, Prisma 7.10.1 |
| 0 · Auth gate | **passed** | `npm run smoke` returned `OK` with `ANTHROPIC_API_KEY present: false`, $0.0037 |
| 1 · Data model | done | migration `20261029123624_init`, 4 tables |
| 2 · UI + fixtures | done | full tree built under `NUT_FIXTURES=1`, zero cost |
| 3 · Pipeline engine | done | real SEARCH: $0.21 / 34s, 2 ideas with real papers and URLs |
| 4 · Chat + build | done | real BUILD: $0.24 / 68s, 4 files written inside the workspace |

## Deviations from the plan above

- **Prisma 7 requires a driver adapter.** Added `@prisma/adapter-better-sqlite3`;
  `new PrismaClient()` with no arguments does not compile on v7.
- **`prisma init` writes `prisma7.config.ts`**, not `prisma.config.ts`, and needs
  `dotenv` to read `DATABASE_URL`.
- **`cacheComponents` had to be turned off.** create-next-app enables it, and it is
  incompatible with `export const dynamic = 'force-dynamic'`, which every page here
  needs. `partialPrefetching` depends on it, so that went too.
- **One dev server per directory** in Next 16 — fixture and real mode cannot run
  side by side on different ports.

## Known limitation

`citation_count` is weakly enforced. The prompts forbid inventing citation counts,
so the model returns `0` when it cannot verify one, and the filter has nothing to
bite on. Fixing it properly means querying OpenAlex or Semantic Scholar for real
counts and passing them in — roughly a half-day, and the one place a free external
API genuinely beats web search.

## Added after the build — database scripts

`db:seed` replays the pipeline against the fixture generator, reusing `STAGES[].fanOut`
rather than duplicating any shape, so the seeded tree can never drift from the real one.
`db:reset` wipes, re-migrates, reseeds, and clears `workspaces/`.

Two things worth knowing:

- **Prisma 7 does not run the seed after `migrate reset`.** The `migrations.seed` entry
  in `prisma7.config.ts` is only what `prisma db seed` invokes, so `db:reset` chains it
  explicitly. The first version of the script looked like it worked and silently left an
  empty database.
- **Plain `node` cannot run the seed.** The generated Prisma client uses extensionless
  import specifiers, which Node's ESM resolver rejects, so the seed runs under `tsx`.

---

# Flow rework — 2026-10-29

The first build made every stage a manual button, which read as a chore. Search
through compare is now one automatic cascade.

- **`startCascade(nodeId, force)`** walks the tree running each node's automatic
  stages, then descends into what they produced, three sibling branches at a time
  (`mapLimit`). An `eliminate` verdict stops that branch and nothing below it runs.
- **Creating a project starts it.** `POST /api/projects` returns `{ id, runId }` and
  the new-project page lands on `/projects/<id>?run=<runId>` with the log attached.
- **Run from anywhere.** `POST /api/nodes/:id/cascade` with `force: true` re-runs that
  node's stages and rebuilds everything under it.
- **Restore.** `POST /api/nodes/:id/restore` un-eliminates a node and continues from
  where it stopped: stages that already have output are skipped, the rest run to compare.
- **`auto` on each stage definition** is what splits the cascade (search, break, mock,
  compare) from the workbench (educate, build), so the split lives in one place.
- **The UI is two isolated components.** `Pipeline` renders `TREE_STAGES` only; educate
  and build nodes never appear in the tree. `Workbench` lists survivors and drives them.
  Each owns its own runner and log.

## Bug found while testing this

The SSE route referenced `unsub` inside the subscribe callback that initialises it.
`subscribe` replays buffered events synchronously, so any run that finished before the
browser attached hit the temporal dead zone and the stream 500'd. Slow runs always
subscribed first, which is why the earlier tests passed. A page reload during a finished
run would have hit it too.

## Editable root inputs

The topic, model and seven parameters are editable from the root node, and a
re-search rebuilds the tree from them.

- `PATCH /api/projects/:id` validates with the same `paramsSchema` as creation and
  writes nothing unless the whole payload passes, so a rejected edit cannot leave
  the project half-updated. It also renames the project and the root node to match
  the new topic.
- The seven controls live in `src/components/ProjectFields.tsx`, shared by the
  create page and the root editor — one definition, so they cannot drift.
- `Save & re-search` saves and then forces a cascade from the root. Existing ideas
  are deleted by the normal fan-out replacement, and the tree is rebuilt at the new
  `init_branch` x `product_branch` shape.

## Search looks for the global frontier; localization enters at break

Step one was selecting for "proven in the literature but not yet available as a
product", which is compare's judgement arriving two stages early. A first pass moved
it to science but still framed `localization` as external validity inside search,
which still narrowed the search before anything had been found. Both are now gone.

- **Search is locale-blind and frontier-seeking.** Scholarly sources worldwide,
  including bioRxiv/medRxiv/arXiv preprints, the last three years weighted heavily,
  dedup on mechanism, ranked on study design, effect size, what it does that prior
  work could not, and independent reproduction. Two exclusions are explicit: no market
  or competitor reasoning, and no narrowing to any country, population or health
  system. Prior commercialisation is explicitly not grounds for rejection.
- **`paramsBrief(params, lens)` takes three lenses.** `frontier` omits the
  localization line entirely, `transfer` frames it as external validity, `product`
  as competition. The citation floor also reads differently under `frontier`, where
  a minimum citation count and a hunt for recent work pull against each other: it
  becomes the bar for "well-established" rather than a filter, with recent work kept
  and flagged as too new to have accumulated citations.
- **Break owns localization.** Its prompt has a third section that names what differs
  between the studied population and the target one, and its schema gained a
  `transfer` field plus a `transfer` value in the gap-kind enum.
- **Search schema**: `mechanism`, `whatIsNew`, `evidence` (design, population, result,
  limitations), `maturity`. `externalValidity` moved out to break's `transfer`.

Verified live ($0.42). Search returned a 2016 replicated finding and a 2024 one, with
no mention of Indonesia in either payload. Break then produced five `transfer` gaps for
the first: ambient noise, the local disease mix (chronic suppurative otitis media),
language, referral infrastructure and audiologist availability — and still kept it,
exactly as `gaps_allowed` specifies.

### Bug this surfaced

A stage's result was only ever stored through the children it fanned out, so
`searchNotes` — the account of where the search looked, which now matters — was
written and discarded on every run. Stages can now declare `retain()` for what belongs
on the node itself; only search uses it. The guard matters: a node's own payload (an
idea, an implementation) must survive later stages running on it, which is verified.

## Downloadable build output, and an HTML pitch deck

- **The deck is `pitch.html`**, not `PITCH.md`: one `<section class="slide">` per slide,
  inline CSS and JS, no CDNs or network calls of any kind, arrow keys plus on-screen
  buttons plus swipe, a slide counter, `prefers-color-scheme`, and a slide order that
  ends on what is still unproven before the ask. The build stage reports it as
  `deckPath` so the UI can link straight to it, and is told to open the deck and
  confirm it advances before finishing.
- **The files panel downloads.** `Download all as .zip` (JSZip, built on demand),
  per-file `open` and `download` links, and `Open pitch deck` when the build reported
  one. The panel is now scoped to the build's own workspace via `?node=`, rather than
  listing every build in the project.
- **Serving agent-written HTML** needs care, since a deck runs scripts. Raw files go out
  under `Content-Security-Policy: sandbox allow-scripts allow-popups allow-downloads`,
  which gives the deck an opaque origin: it can run, but it cannot read anything
  belonging to the app.

Verified on a live build ($0.30): 7 slides, zero external references, `.slide.on` toggles
correctly, arrow/button/touch handlers all bound. Endpoints checked by calling the route
handler directly — zip (4 entries, correct `Content-Disposition`), raw HTML, markdown
download, and both traversal guards (`path=../../../../etc/passwd` and `node=../../../etc`
each 400).
