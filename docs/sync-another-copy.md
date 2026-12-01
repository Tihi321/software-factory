# Bring another copy up to date

Use this on any other machine (or folder) that has its own software-factory, `/factory` or
`implement` setup. Everything is published in two repos:

| Repo | Holds | Commits |
|---|---|---|
| [software-factory](https://github.com/Tihi321/software-factory) | the read-only dashboard | `f494dcf` Factory tab and recurring failures, `d8dac5d` README, and the commit that added this file |
| [claude-mods](https://github.com/Tihi321/claude-mods) | the `/factory` and `implement` skills, `mutate.mjs`, `holdout_fence.mjs`, nine `factory-*` agents, `implementer` | `a3e3d4a` |

## Prompt to paste into Claude Code on the other machine

```
Update my software-factory dashboard and my /factory + implement skills to match
https://github.com/Tihi321/software-factory and https://github.com/Tihi321/claude-mods.

1. Find my software-factory clone and my claude-mods clone on this machine (ask me
   if you can't). For each: show `git status` and `git log --oneline -3`. If either has
   uncommitted changes or local commits that are not on origin, stop and show me
   them before doing anything else. Otherwise `git pull --ff-only`. If a clone is
   missing, ask me where to clone it.
2. In claude-mods run `node install.js --skills-only --dry-run`. Before installing,
   diff each file it would overwrite in ~/.claude/skills/{factory,implement} and
   ~/.claude/agents/{factory-*,implementer}.md against the repo copy, and show me any
   local change that the repo copy would lose. Wait for my OK, then run
   `node install.js --skills-only`.
3. If my existing /factory or implement on this machine is a different, older or
   customised version that I want to keep, do NOT overwrite it. Instead, apply the
   changes listed in software-factory/docs/sync-another-copy.md ("What changed") to my
   version by hand, and tell me which ones you applied.
4. In software-factory run the tests (`node --test`) and start the dashboard
   (`node src/server.js`); tell me the URL. Check the Factory tab loads.
5. Report DONE / NOT DONE / UNTESTED per step. Do not commit anything.
```

## What changed

Background: Anthropic's post on migrating its API to Rust says the bottleneck is checking the work,
not writing it. These changes add independent checks and a memory loop to `/factory` and
`implement`.

### /factory skill (`skills/factory/SKILL.md`)

1. **Gate.** `factory/repo.md` ends with `## Verify`: exact test, lint and build commands, one per line
   in backticks, plus where test files live. After each build the orchestrator runs them itself and
   writes `round-N/gate.md` (`GATE: PASS|FAIL`, attempt, per-command result, failure output). On FAIL
   it resumes the builder; after 2 failed fix attempts in a round the job goes to `needs-human`. Gate
   retries do not use up review rounds. Reviewers start only after a PASS. `board.json` gets
   `gate: pending|PASS|FAIL`. The orchestrator does not merge an APPROVE if the latest gate is not
   PASS. After a merge, Verify runs once more on the default branch.
2. **Red then green.** `build.md` needs a `## Red then green` entry (a new test that failed on the old
   code, or a reason it can't); the gate checks for it.
3. **Lessons.** `factory/lessons.md` (`- L-nnn ... Enforced by: ...`) is read by every agent; breaking a
   lesson is a `must`. `/factory learn` has a subagent group findings that recur in 2 or more jobs
   (plus rework notes and escalations) into `factory/lessons-proposed.md` (`- P-nnn`, with rejected
   ones under `## Rejected`); only the user's yes moves one into `lessons.md`. A general `/factory
   rework` note becomes a proposal.
4. **Holdout.** Scenarios live in `~/.claude/factory-holdout/<repo>/HOLDOUT.md` (outside the repo).
   `/factory holdout [description]` asks, then merges a PreToolUse hook into the repo's
   `.claude/settings.local.json` (matcher
   `Read|Grep|Glob|Bash|PowerShell|Edit|Write|MultiEdit|NotebookEdit|Agent|Task`, command
   `node "<HOME>/.claude/skills/factory/holdout_fence.mjs"`, timeout 10), then starts
   `factory-holdout-writer`. In each review round, `factory-holdout-verifier` (started with that exact
   `subagent_type`) runs alongside the four reviewers and writes `round-N/holdout.md`; `HOLDOUT:
   FAIL` counts as CHANGES. `board.json` gets `holdout`. The holdout path goes only to the two
   holdout agents.
5. **Mutation check.** `factory/mutations.json` = `{ "defects": [ { id, file, find, replace, why } ] }`.
   `/factory mutate init` writes 6–8 defects aimed at seams. `/factory mutate` runs
   `node ~/.claude/skills/factory/mutate.mjs <repo>`: the gate must be green first, then one run per
   defect, files restored, `factory/mutations-report.md` written. Escaped defects become backlog
   items. The builder never edits `factory/` except `build.md`.
6. Job steps renumbered (gate is step 4). The report suggests `/factory learn` and `/factory mutate`
   every 5th merged job.

### New files in `skills/factory/`

- `mutate.mjs`: the mutation runner (zero dependencies; restores files on Ctrl+C; exit 1 if any escaped).
- `holdout_fence.mjs`: the PreToolUse hook. Refuses any call naming `factory-holdout` unless
  `agent_type` is `factory-holdout-writer` or `factory-holdout-verifier` (or it is an Agent call
  launching one of them). Refuses agent edits of the fence itself. Fails open on unparseable input
  that doesn't mention the holdout.
- `dashboard.html`: board cards show gate and holdout chips; the job file list includes `gate.md`
  and `holdout.md`; `GATE:`/`HOLDOUT:` verdict lines are coloured.

### Factory agents (`agents/`)

- `factory-spec-writer`: reads lessons; marks the core criterion `(red first)`; criteria are behaviour at
  the public surface.
- `factory-builder`: reads lessons and `gate.md`; writes the red test first; must not weaken tests
  (changes need a reason under `## Test changes`); no special-casing; runs Verify; `build.md` gains
  `## Red then green` and `## Test changes`; writes nothing in `factory/` but `build.md`.
- `factory-review-code`: reads lessons and `gate.md`; separate test-integrity pass (weakened tests,
  red-then-green proof against the default branch, cheapest-match shortcuts, all `must`); new
  `## Test integrity` section.
- `factory-approver`: requires gate PASS, a real red-then-green test, justified test changes, no
  broken lesson; escalates on no tests, weakened tests or shortcuts.
- New: `factory-holdout-writer`, `factory-holdout-verifier`.

### implement (`skills/implement/SKILL.md`, `agents/implementer.md`)

- The orchestrator reads the test diff on its own and sends back weakened tests or shortcuts without
  a reason; a bug fix needs a test that failed on the old code.
- `verify.failed` events carry `data.fingerprint` = `<check>:<first failing test or error kind>`,
  with no line numbers or timestamps.
- `implementer` must not weaken tests and writes the bug-fix test first.

### software-factory dashboard

- Index: factory jobs get `gate`, `holdout`; each factory repo gets `lessons`, `proposed`, `mutations`
  (`at, caught, escaped, notInjected, escapedIds`); new top-level `failures[]` (verify.failed grouped by
  fingerprint across tickets). Needs you lists proposed lessons and escaped mutants.
- UI: new Factory tab. `docs/conventions.md` documents all of it. README has Quick start, file map,
  where the workflows live.
