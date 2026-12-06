# NUT — Navigate, Understand, Transform

Turns global research into local products you can explain, fix, and defend.

The pipeline is driven by **your local Claude Code install** through
`@anthropic-ai/claude-agent-sdk`. It uses the CLI's own credentials, so there is
**no API key** — and, for the same reason, this app only runs locally.

## Run it

```bash
nvm use                 # 24.22.0, pinned in .nvmrc
npm install
npx prisma migrate dev  # creates dev.db
npm run dev             # http://localhost:3000
```

`npm run dev:fixtures` runs the same UI on canned data — no model calls, no cost.
`npm run smoke` checks that the Agent SDK can reach Claude Code without an API key.

## Database

| Script | What |
| --- | --- |
| `npm run db:migrate` | create and apply a migration after editing the schema |
| `npm run db:seed` | add one demo project with a full 17-node tree |
| `npm run db:reset` | **destroys all data**, re-migrates, reseeds, clears `workspaces/` |
| `npm run db:studio` | browse the data |

The seed replays the real pipeline — same stage definitions, same fan-out — against
the fixture generator rather than a model, so it is instant and free and always
produces a tree you can click through. It is labelled as fixture data; run the
stages on it to replace that with real research.

Prisma 7 does not seed automatically after `migrate reset`, which is why `db:reset`
chains `prisma db seed` explicitly.

## The pipeline

Creating a project starts the cascade. Search, break, mock and compare run by
themselves, three branches at a time, pruning as they go — no clicking through
stages. Educate and build are yours to drive afterwards.

```
ROOT(topic + params)                     ─┐
└── IDEA ×init_branch        search       │ automatic:
    ├── BREAK                verdict      │ one cascade,
    └── IMPL ×product_branch mock         │ prunes as it goes
        └── COMPARE          verdict     ─┘

    surviving IMPL ──► EDUCATE ──► BUILD  ── manual, in the workbench
```

**Tree (top half).** Any node re-runs everything below it. An eliminated node is
struck through and can be restored: the stages that already produced output are
kept, the rest run through to compare.

Selecting the root opens the topic, model and parameters for editing. Saving
stores them; re-searching saves first, then rebuilds the tree from the new
inputs — so a project can be re-aimed without starting a new one. The old tree
is discarded, which the UI confirms before it happens.

**Workbench (bottom half).** Lists the implementations that survived compare,
isolated from the tree. Pick one, educate it, chat with its own Claude Code
session, then build it.

Build writes a runnable prototype, `pitch.html` and `REPORT.md` into
`workspaces/<project>/<node>/`. The pitch deck is a self-contained HTML slide
deck — inline CSS and JS, no CDNs or network calls, arrow keys, on-screen
buttons and swipe — so it presents straight from disk with no internet. The
files panel opens it in a new tab, serves any single file, and zips the lot
behind one button.

Generated HTML is served under `Content-Security-Policy: sandbox`, so a deck
runs its own scripts from an opaque origin and cannot reach the app.

Each action is one `query()` call with `outputFormat: { type: 'json_schema' }`, so
every stage returns data that matches a zod schema in `src/lib/stages.ts`. Progress
streams to the browser over SSE while the run is in flight.

Search surveys the global state of the art. It reads scholarly sources
worldwide, weights the last three years and goes to preprints where the frontier
actually is, deduplicates on *mechanism* rather than wording, and records the
study design, the measured result, the limitations the authors admit to, what
the work does that prior work could not, and how far it has matured. It is told
nothing about where the result will be used — neither markets nor locale — so
nothing narrows the search before the science has been found.

The seven parameters are injected into prompts, never into code — see
`paramsBrief()` in `src/lib/params.ts`. Each stage reads them through a lens:

| Lens | Stage | How `localization` reads |
| --- | --- | --- |
| `frontier` | search | not mentioned at all |
| `transfer` | break | external validity — does this evidence carry over? |
| `product` | mock onwards | competition — absent here, so that is the opportunity |

So localization first enters at **break**, which asks what differs between the
population studied and the target one — environment, disease mix, language,
equipment, infrastructure, regulation — and records each mismatch as a gap of
kind `transfer`. Never having been tried there is a recorded gap, not a
disqualification; it is part of why the thing is worth building.

## Layout

| Path | What |
| --- | --- |
| `src/lib/stages.ts` | the six actions: schema, prompt, fan-out, verdict |
| `src/lib/pipeline/runner.ts` | runs a stage, validates, writes the tree |
| `src/lib/pipeline/jobs.ts` | in-process event bus behind the SSE route |
| `src/lib/pipeline/chat.ts` | resumes an EDUCATE node's own session |
| `src/lib/pipeline/fixtures.ts` | `NUT_FIXTURES=1` path |
| `workspaces/<project>/<node>/` | where BUILD writes; nothing else may be read |

## Not built yet

User management and Claude/Codex OAuth are deferred — routes assume a single local
user. Deployment is out of scope while auth comes from the local keychain.
# nut
