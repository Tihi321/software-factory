# software-factory

A read-only local dashboard for workflow state. A zero-dependency Node scanner builds one JSON
index of requests, tickets, attention items, factory jobs and recent sessions across your project
folders; a tiny HTTP server on `127.0.0.1` serves it with one static page. Screens: Needs you,
Requests, Tickets, Factory (gate/holdout per job, lessons, mutation score, recurring failures), Stale,
Sessions, Settings.

This repo is only the dashboard. The workflows that produce the state it shows live in
`~/.claude` (see [Where the workflows live](#where-the-workflows-live)).

## Quick start

Requires Node >= 20. No `npm install`: there are no dependencies.

```
cd C:/projects/Personal/software-factory
fnm exec --using default node src/server.js
```

The server prints `Dashboard: http://127.0.0.1:4317/ (read-only)`. Open that URL; the page refreshes
itself every 20 seconds and the Refresh button rescans now. Stop the server with `Ctrl+C`.

- Scan other folders for this run: `fnm exec --using default node src/server.js --roots "C:/projects/Personal;~/work"`.
  To make it permanent, copy `config.local.example.json` to `config.local.json` and edit `roots`.
- Change the port: set `"port"` in `config.local.json` (there is no `--port` flag), then restart.
- Port already in use: another dashboard is still running; stop it or pick another port.
- Without fnm, plain `node src/server.js` works the same; `npm start` runs it too.
- Try it on the test fixtures: `fnm exec --using default node src/server.js --roots "C:/projects/Personal/software-factory/test/fixtures/projects"`.
- Get the index without the UI: `fnm exec --using default node src/cli.js scan --stats` (counts) or
  `... scan --out index.json` (full JSON).
- Run the tests: `fnm exec --using default node --test`.

## Where things are

| Path | What it is |
|---|---|
| `src/server.js` | HTTP server (entry point): `GET /` serves `public/`, `GET /api/index` returns the scan (cached `cacheSeconds`, `?refresh=1` rescans) |
| `src/cli.js` | command line: `scan` (print or `--out` the index) and `sweep` (stale-request report) |
| `src/scan/index.js` | builds the index: config loading, linking tickets and requests, inbox, recurring failures |
| `src/scan/discover.js` | finds repos under the roots (`maxDepth`, `exclude`) |
| `src/scan/requests.js` | director request files, `.claude/director/requests/REQ-*.md` |
| `src/scan/tickets.js` | ticket folders, `.claude/tickets/*/` and `.codex/tickets/*/` (plan, attention, events, discoveries) |
| `src/scan/factory.js` | `/factory` state: `factory/board.json`, `lessons.md`, `lessons-proposed.md`, `mutations-report.md` |
| `src/scan/sessions.js` | Claude Code sessions in `~/.claude/projects` (title, cwd, branch only) |
| `src/scan/stale.js` | stale and "abandoned?" rules, sweep report |
| `public/` | the page: `index.html`, `app.js`, `style.css` |
| `config.json` | defaults; `config.local.json` (git-ignored) overrides it |
| `docs/conventions.md` | the canonical format of every file the scanner reads |
| `test/` | `node --test` suites and the fixture projects they scan |

## Where the workflows live

The dashboard reads files that these write. None of them are in this repo:

| Workflow | Location | Writes (in each project) |
|---|---|---|
| `/factory` | `~/.claude/skills/factory/` (`SKILL.md`, `mutate.mjs`, `holdout_fence.mjs`, `dashboard.html`) and `~/.claude/agents/factory-*.md` | `factory/` (git-excluded): `board.json`, `jobs/`, `lessons.md`, `mutations.json`, `mutations-report.md` |
| `/director` | `~/.claude/skills/director/`, `~/.claude/agents/director-*.md` | `.claude/director/requests/` |
| `implement` | `~/.claude/skills/implement/`, `~/.claude/agents/implementer.md` | `.claude/tickets/<ticket>/` (`plan.md`, `events.jsonl`, ...) |

Factory holdout scenarios are kept in `~/.claude/factory-holdout/<repo>/` on purpose, outside every
repo, and the dashboard does not read them.

The source of all three is the [claude-mods](https://github.com/Tihi321/claude-mods) repo
(`skills/`, `agents/`); `node install.js --skills-only` there copies them into `~/.claude`. Edit them
in claude-mods and reinstall, not in `~/.claude`, or the next install overwrites your edits.

## Updating another machine

See [docs/sync-another-copy.md](docs/sync-another-copy.md): a prompt to paste into Claude Code on
the other machine, and the full list of what changed.

## Factory tab

One card per repo with a `factory/board.json`:

- each job's stage, round, gate (`repo.md ## Verify` run by the orchestrator), holdout verdict and
  approver decision; a job's note shows when it needs you;
- lessons accepted, lessons proposed (also listed under Needs you until you accept or reject them);
- the last `/factory mutate` score: planted bugs caught and escaped (escaped ones also go to Needs you).

Below the cards, **Recurring failures** groups `verify.failed` events by their `data.fingerprint`
across all tickets; a fingerprint seen in more than one ticket is highlighted.

## Read-only promise

- The scanner and server only read. They never write to any scanned repo or to `~/.claude`.
- Only `GET` routes exist; there is no way to act on anything from the UI.
- The server binds to a loopback address only and rejects foreign `Host` headers.
- Session message bodies, prompts and tool output are never read into the index; only titles,
  `cwd` and branch.
- The one write in the code is `cli.js scan --out <path>`, which you ask for explicitly.

## config.json

| Key | Meaning | Default |
|---|---|---|
| `roots` | folders searched for repos | `["C:/projects"]` |
| `maxDepth` | how deep to walk each root | `3` |
| `sessionsDir` | Claude Code session folder | `"~/.claude/projects"` |
| `sessionsPerRepo` | newest sessions kept per repo | `5` |
| `staleDays` | idle days before an open request is stale | `3` |
| `abandonDays` | idle days before an unfinished ticket is "abandoned?" | `14` |
| `host` | listen address (must be loopback) | `"127.0.0.1"` |
| `port` | listen port | `4317` |
| `cacheSeconds` | how long `/api/index` is cached | `15` |
| `exclude` | glob patterns of repos to skip (see Choosing folders) | `[]` |

## Choosing folders

`roots` is an array of folders to scan. Three ways to set it, highest priority first:

1. CLI: `node src/cli.js scan --roots "C:/projects/Personal;~/work"` (also `node src/server.js --roots "..."`).
2. Environment: `DASHBOARD_ROOTS="C:/projects/Personal;~/work"` (`;`-separated).
3. `config.local.json` in the repo root (git-ignored, optional; same keys as `config.json`, shallow-merged over it).
   Copy `config.local.example.json`. Without any of these, `config.json` applies.

```json
{
  "roots": ["C:/projects/Personal", "~/work"],
  "exclude": ["Cowork/**", "Local/*"]
}
```

`~` expands to your home folder; backslashes are fine. A missing root is reported under errors and the
scan continues. `exclude` patterns are matched case-insensitively against a repo's path relative to its
root and against its absolute path: `*` is one path segment, `**` is any depth. Excluded repos are not
scanned. With more than one root, repo keys are prefixed with the root's last folder name
(`Personal/creative-hub`); with one root they are unchanged.

The config is re-read on every rescan (so edits to `config.local.json` apply on the next refresh or
after `cacheSeconds`, no restart). `host` and `port` are read once and need a restart. The Settings
tab shows the active roots, patterns and where each came from.

## Scripts

| Script | Command |
|---|---|
| `npm start` | `node src/server.js` |
| `npm run scan` | `node src/cli.js scan [--out <path>] [--stats]` |
| `npm run sweep` | `node src/cli.js sweep` (stale-request report, markdown) |
| `npm test` | `node --test` (run as `fnm exec --using default node --test`) |

## State conventions

The files the dashboard reads (plan.md front matter, attention.md, events.jsonl, discoveries.md,
request files) are defined in [docs/conventions.md](docs/conventions.md), which is canonical.
