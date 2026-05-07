# CodeLens

A browser-based technical assessment platform that scores how engineers code, debug,
and collaborate with agentic tools — Claude Code, Codex, the in-app chat — inside one
fully-instrumented sandbox.

The candidate gets a real GitHub repo cloned into a per-session container, a working
IDE, terminal, and AI tooling. The platform records every keystroke, terminal command,
AI prompt, and tool call, then scores the session against a deterministic four-pillar
rubric on submit.

![Landing page — hero](screenshots/landing1.png)

---

## Why this exists

Take-home tests miss the point in 2026. The interesting question isn't *can the
candidate write a working solution?* — it's *how do they investigate, prompt, verify,
and decide when to trust the agent?* That's only visible if you watch the whole
process.

CodeLens watches the whole process. Then it gives the reviewer a defensible rubric
score plus the raw timeline so they can override.

![Landing page — pillars](screenshots/landing2.png)

---

## The three roles

| Role | What they do | Where |
|---|---|---|
| **Assessor** | Creates a session: pastes a GitHub repo, writes a brief, sets time + token limits. Gets a unique share link. | `/new` |
| **Candidate** | Opens the share link, hits Start, works in a browser IDE with terminal + AI chat + Claude Code + Codex pre-authenticated. Submits when done. | `/assessments/<shareToken>` |
| **Reviewer** | Sees a list of submitted sessions, drills into a per-session detail page with the auto-grade, the Agentic Coding Score, the final diff, and the full event timeline. | `/reviewer` |

### Assessor — create a session

![Assessor view](screenshots/create_assessment1.png)

### Candidate — work in the browser IDE

![Candidate view](screenshots/candidate_assessment1.png)

### Reviewer — drill into a submission

![Reviewer view](screenshots/review_assessment1.png)

---

## How it works (high level)

```
Assessor                Candidate                       Reviewer
   │                        │                              │
   │ 1. POST /api/          │                              │
   │    assessments         │                              │
   ├───────────────────────►│                              │
   │                        │                              │
   │                        │ 2. opens share link          │
   │                        │ 3. clicks Start →            │
   │                        │    E2B sandbox spins up      │
   │                        │    repo cloned               │
   │                        │    deps installed            │
   │                        │    Claude Code + Codex       │
   │                        │      installed + auth'd      │
   │                        │                              │
   │                        │ 4. works in IDE, terminal,   │
   │                        │    chat panel                │
   │                        │ 5. every action streams to   │
   │                        │    the events table          │
   │                        │                              │
   │                        │ 6. clicks Submit →           │
   │                        │    pytest auto-runs          │
   │                        │    git diff snapshotted      │
   │                        │    Claude hooks harvested    │
   │                        │    sandbox torn down         │
   │                        │                              │
   │                        │                              │ 7. opens /reviewer/<id>
   │                        │                              │ 8. sees ACS, grade,
   │                        │                              │    timeline, diff
   │                        │                              │ 9. makes the call
```

The session id ties everything together. A single Supabase Postgres database holds
sessions, events, and chat messages. There is no per-candidate auth — the share token
is the credential.

![Landing page — workflow](screenshots/landing3.png)

---

## What gets collected

Every observable signal during the session is captured as either an `events` row,
a `chat_messages` row, or a column on the `sessions` row. The tables below are
the ground truth — the reviewer dashboard and the rubric both compute from them.

### `events` table — every action, with timestamp

| Type | Source | What it records |
|---|---|---|
| `session_start` / `session_end` | Lifecycle | Submit and start markers |
| `file_opened` | Editor | Path opened in the file tree |
| `file_saved` | Editor | Path + size after autosave |
| `file_edit` | Editor | Per-keystroke change ranges, undo/redo flags, version id |
| `file_time` | Editor | Duration spent on each file across tab switches |
| `tab_switched` | Editor | from-path / to-path |
| `cursor_moved` | Editor | Line, column, reason |
| `editor_scrolled` | Editor | Scroll position (forensic only — usually filtered) |
| `terminal_command` | Terminal | Enter-committed shell command line |
| `terminal_output` | Terminal | Full PTY output stream, batched ~2 s / 8 KB, secrets redacted |
| `test_run` | Terminal | Fired when a command matches a test-runner pattern |
| `ai_tool_call` | Claude Code hooks | Each `UserPromptSubmit` / `PreToolUse` / `PostToolUse` / `Stop` from Claude Code, with full tool input + response |
| `submission_grade` | Auto-grader | Tests passed / failed / skipped, exit code, duration, raw output |
| `submission_diff` | Snapshot | `git diff` of the candidate's changes, files changed, +/- counts |

### `chat_messages` table — the in-app AI chat

Every prompt and response in the side panel: role, content, model, input/output
tokens, stop reason, the file path the candidate had open as context.

### `sessions` table — meta

Share token, repo info, problem brief, time limit, token budget, lifecycle
timestamps, workspace status, sandbox id.

### Things we explicitly **do not** capture

- Webcam / screen recording
- Browser tab visibility / focus changes _(planned, not built)_
- Clipboard contents
- Identity beyond what the assessor enters

---

## How we measure codebase exploration

A candidate who takes one look at the failing test and pastes the entire problem
into Claude is not the same as a candidate who reads the relevant module, runs the
suite to establish a baseline, then asks a targeted question. We surface that
difference using signals derived from the events table:

| Signal | What it observes |
|---|---|
| **Files explored** | Distinct `file_opened` events. ≥ 4 distinct files reads as "explored." |
| **Read both source and tests** | Whether opened paths include both `tests/` files and source files (`.py`, `.ts`, etc). |
| **Searched the codebase** | Any of: `grep` / `rg` / `find` in terminal, the `Grep` tool in Claude Code, or our `search_workspace` chat tool. |
| **Built context before editing** | Time gap between first `file_opened` and first `file_edit`. ≥ 30 s, _or_ a `test_run` before any edit, counts as "built context." |
| **Reading depth per file** | Editor-scroll depth + cursor-move events per file path tell you whether they actually read the file or just opened and closed it. |

These roll into the **Comprehension** pillar of the Agentic Coding Score.

---

## How we measure prompt quality

Prompts come from two surfaces — the in-app chat panel (`chat_messages`) and the
Claude Code CLI (captured via `UserPromptSubmit` hook events). We collapse both
into one signal set:

| Signal | What it observes |
|---|---|
| **Prompt volume** | Total user prompts. < 2 reads as "didn't engage with AI"; > 40 reads as "over-prompting / unclear direction"; the middle is healthy. |
| **Prompt substance** | Average prompt length and longest prompt length. Average ≥ 30 chars _and_ at least one ≥ 100 chars passes. Catches the "fix it" / "do it again" anti-pattern. |
| **Tool variety** | Did Claude Code use **read tools** (`Read`, `Grep`, `Glob`) and **edit tools** (`Edit`, `Write`, `MultiEdit`), or only one slice? Same prompt with broader tool exploration is a stronger signal. |
| **Acceptance rate** | Approximated from `PreToolUse` / `PostToolUse` pairs on edit-class tools. 20–90% reads as critical engagement; ~100% reads as rubber-stamping; < 20% reads as ignoring the agent. |

These roll into the **AI Effectiveness** pillar.

---

## How we measure outcome

| Signal | What it observes |
|---|---|
| **Tests passed** | Auto-graded `pytest` / `npm test` run on submission. `passed / total`. |
| **Time used reasonably** | Session duration relative to the time limit. < 25% reads as "rushed"; > 100% reads as "ran over"; the middle is healthy. |

These roll into the **Outcome** pillar.

---

## How we measure process

| Signal | What it observes |
|---|---|
| **Tested iteratively** | ≥ 3 `test_run` events during the session. |
| **Did not weaken tests** | No `file_edit` events on paths matching test conventions (`tests/`, `test_*.py`, `*.test.ts`, `*.spec.ts`). Modifying tests is also a red-flag entry. |
| **Verified after editing** | At least one `test_run` within 5 minutes after a `file_edit`. |
| **Final state runs** | At least one test passes on submission. |

These roll into the **Process** pillar.

---

## Agentic Coding Score (ACS)

The composite is a weighted average:

| Pillar | Weight | What it asks |
|---|---|---|
| **Outcome** | 40% | Did the work get done? |
| **Comprehension** | 20% | Did they build a mental model first? |
| **AI Effectiveness** | 25% | Did they use AI well? |
| **Process** | 15% | Engineering hygiene? |

Each pillar produces a normalised 0–1 score from its signals, weighted by signal
importance. Composite is shown as 0–100 with a band:

| Composite | Band |
|---|---|
| ≥ 85 | Excellent |
| 70–84 | Strong |
| 55–69 | Adequate |
| 40–54 | Needs Improvement |
| < 40 | Poor |
| `null` | Insufficient Data |

The framework is **deterministic** — every signal can be traced back to specific
events. There is no LLM judging the candidate. The reviewer always has the final
call.

![Landing page — scorecard preview](screenshots/landing4.png)

In the actual reviewer page, every pillar expands into the signals that
contributed, with ✓ / ✗ markers and a one-line explanation each:

![Reviewer — Agentic Coding Score card](screenshots/review_assessment2.png)

### Highlights and red flags

Alongside the composite, the rubric surfaces:

- **Highlights** — e.g. "All 14 tests passing on submission", "Strong AI Effectiveness (88%)".
- **Red flags** — e.g. "Modified 2 test file(s) — review the diff for weakened assertions", "Submitted with zero tests passing", "Session was only 4 minute(s)".

These are auto-generated from the same events. They're meant to draw the
reviewer's eye, not replace their judgment.

---

## Architecture

```
                   ┌─────────────────────────┐
                   │    Next.js 16 (app)     │
                   │  /, /new, /reviewer, …  │
                   └────────────┬────────────┘
                                │
            ┌───────────────────┼───────────────────────┐
            │                   │                       │
   ┌────────▼─────────┐ ┌───────▼──────────┐  ┌─────────▼─────────┐
   │   E2B Sandbox    │ │     Supabase     │  │     OpenRouter    │
   │   (per session)  │ │    (Postgres)    │  │  (in-app chat)    │
   │                  │ │                  │  │                   │
   │ - cloned repo    │ │ sessions         │  │  gpt-4o-mini, …   │
   │ - PTY            │ │ events           │  │                   │
   │ - claude / codex │ │ chat_messages    │  │                   │
   │ - candidate keys │ │                  │  │                   │
   │   in env         │ │                  │  │                   │
   └──────────────────┘ └──────────────────┘  └───────────────────┘
```

| Layer | Tech | Why |
|---|---|---|
| Frontend | Next.js 16 (webpack mode), Tailwind v4, xterm.js, Monaco | Standard SSR app. xterm + Monaco are dynamic-imported with `ssr:false` because both reference `self` / `window` at module load. |
| Sandbox | E2B | One container per session. The platform runs nothing the candidate sees on the host machine — every command, every AI tool call, every file edit happens in the candidate's E2B VM. |
| AI in-app chat | OpenRouter (`openai/gpt-4o-mini`) | Tool-calling agent loop. Tools wrap the workspace API (read file, write file, search, list tree, run command). Streams via NDJSON. |
| AI in terminal | Claude Code + Codex CLIs | Pre-installed inside the sandbox at provisioning. Auth files pre-seeded so candidates skip the sign-in flow. |
| Telemetry | Supabase Postgres | Three tables — `sessions`, `events`, `chat_messages`. All session-scoped. Service-role key used server-side. |

---

## Setup

### Prerequisites

- Node.js 20+
- npm
- Accounts at: [E2B](https://e2b.dev), [Supabase](https://supabase.com),
  [OpenRouter](https://openrouter.ai)
- Anthropic API key (for the candidate's `claude` CLI)
- OpenAI API key (for the candidate's `codex` CLI)

### Install

```bash
git clone https://github.com/<your-fork>/codelens.git
cd codelens
npm install
cp .env.local.example .env.local
# Fill in the values — see "Environment" below
```

### Environment

```bash
# In-app chat (OpenRouter, gpt-4o-mini)
OPENROUTER_API_KEY=sk-or-v1-...

# Sandboxes
E2B_API_KEY=e2b_...

# Telemetry / persistence
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJ...

# CLIs the candidate uses (use SEPARATE keys from any platform-side AI keys
# — easier to track / cap / rotate independently)
CANDIDATE_ANTHROPIC_API_KEY=sk-ant-...
CANDIDATE_OPENAI_API_KEY=sk-...

# Optional — pin codex to a specific model the candidate's OpenAI key has
# access to. Leaving unset lets codex pick its default.
CANDIDATE_CODEX_MODEL=
```

### Database schema

Run `supabase/schema.sql` in the Supabase SQL editor. It is idempotent — safe
to re-run if you add columns later.

### Run

```bash
npm run dev
# open http://localhost:3000
```

The dev script uses `next dev --webpack` (not Turbopack). Turbopack with
Tailwind v4 spawns a PostCSS worker per CSS module, which exhausts CPU on
larger pages.

---

## How it feels end-to-end

1. **Assessor** at `/new`: pastes `https://github.com/foo/bar`, writes a brief, sets
   90 minutes / 50000 tokens, hits **Generate session link**.

2. **Candidate** opens the link. Sees a brief screen with the problem statement.
   Hits **Start Assessment**. Behind the scenes:
   - E2B sandbox is created (~5 s)
   - Repo shallow-cloned to `/home/user/workspace`
   - `pip install -e '.[dev]'` (or `npm install`) runs
   - `npm install -g @anthropic-ai/claude-code @openai/codex`
   - Auth files for Claude Code + Codex pre-seeded with the candidate keys
   - PTY allocated with `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` / `TERM=xterm-256color`
     in the env

3. Candidate works. They have:
   - File tree (left)
   - Monaco editor with autosave (centre top)
   - Real PTY terminal via xterm.js + E2B PTY (centre bottom)
   - AI chat panel with workspace-scoped tools (right)
   - `claude` and `codex` available in the terminal

4. Every action streams to `events` / `chat_messages`. `terminal_output` is batched
   to keep DB writes reasonable. Secrets are regex-redacted before persistence.

5. Candidate hits **Submit**. Before the sandbox dies:
   - `pytest -q` (or `npm test`) runs; pass/fail parsed
   - `git diff` snapshotted
   - `~/.claude/hook-events.jsonl` harvested → ingested as `ai_tool_call` events
   - Sandbox killed

6. **Reviewer** opens `/reviewer/<sessionId>`. Sees:
   - Composite ACS score with band
   - Highlights and red flags
   - Per-pillar breakdown with every signal explained
   - Auto-grade banner with raw test output
   - Final code diff with test-file edits highlighted in amber
   - Full timeline (filterable)
   - Prompt + response pairs from the chat
   - CLI tool activity from Claude Code

![Reviewer — final scorecard and timeline](screenshots/review_assessment3.png)

---

## Honest limitations

Things this platform doesn't do well or doesn't do at all yet:

- **Codex tool capture is missing.** Claude Code has hooks; Codex doesn't, but it
  writes rollout JSONL we could harvest. Not yet integrated.
- **No final-state file viewer.** You can see the diff, but not the full final
  workspace. Acceptable for code review; not for "let me run their submission."
- **No reviewer override / notes.** The reviewer can't yet record their own score
  or written notes alongside the auto-score. Roadmap.
- **No cost tracking.** Each session burns Anthropic + OpenAI tokens via the
  candidate keys. The platform doesn't yet show $ per session.
- **No idle / focus signals.** Tab visibility, paste detection, and window blur
  aren't captured. Limits anti-cheat coverage.
- **Acceptance rate is approximate.** It's derived from PreToolUse vs PostToolUse
  pairs on edit-class tools. A more precise version would diff Claude's proposed
  edit against the candidate's final state.
- **The `editor_scrolled` event firehose.** Useful for forensic replay but crowds
  out actionable events in the timeline. Reviewer page should hide them by default
  with a checkbox; not yet built.
- **One repo per session.** No multi-task assessments yet.
- **No emails / notifications.** Reviewers and candidates don't get notified.
  Pure polling / manual link sharing.

---

## Roadmap

In rough priority order, build-next:

1. **Reviewer override and notes** — schema columns + UI.
2. **Asciinema-style terminal replay** — render `terminal_output` events with a
   scrubber so reviewers can watch the session.
3. **Codex rollout harvest** — read `~/.codex/sessions/.../rollout-*.jsonl` on
   submit.
4. **Idle / focus / paste events** — three browser APIs, three new event types.
5. **Cost tracking per session** — sum tokens × prices, show on detail page.
6. **Versioned rubric** — store the weights used at scoring time so future tweaks
   don't invalidate old scores.
7. **Calibration page** — adjust weights, see how every historical session
   recomputes.

---

## Repo layout

```
app/                       Next.js app router
  api/                     Route handlers (assessments, sessions, workspace,
                           terminal, events, chat)
  assessments/[token]/     Candidate-facing assessment page
  reviewer/                Reviewer list + detail
  new/                     Assessor create-session form
  components/              CodeLensNav, AssessmentWorkspace, ChatPanel,
                           CodeEditor, FileTree, TerminalPanel
  lib/                     Domain logic (sandbox, terminalManager, workspace,
                           assessmentSessions, evaluation, reviewerDashboard)
supabase/schema.sql        Idempotent schema
styles/                    Design exploration (CodeLens prototype, not wired in)
screenshots/               README screenshots
```

---

## Naming

The platform is currently branded **CodeLens**, taken from the design exploration
in `styles/`. The package and historical commits still use `technical-assessment`;
rename when ready.

---

## License

TBD.
