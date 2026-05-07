// Thin wrapper around the E2B sandbox SDK.
//
// Each assessment session gets its own remote sandbox (1 VM-isolated container).
// The sandbox ID is persisted in `sessions.workspace_path` so we can reconnect
// across Next.js dev reloads / server restarts — and so we can tear it down
// cleanly on submit.

import { Sandbox } from "e2b";

// E2B sandboxes run commands as a non-root `user`, so the workspace must live
// under that user's home directory — `/workspace` at the fs root is read-only.
const WORKSPACE_DIR = "/home/user/workspace";

// One-hour default lifetime. Callers can override when creating the sandbox.
// Base tier max is ~1 hour of continuous runtime; Pro is 24h.
const DEFAULT_TIMEOUT_MS = 60 * 60 * 1000;

// When reconnecting an existing sandbox, also extend its timeout to this
// amount so the sandbox doesn't expire mid-session.
const RECONNECT_TIMEOUT_MS = 60 * 60 * 1000;

type CachedSandbox = {
  sandbox: Sandbox;
  sandboxId: string;
};

const sandboxesBySession = new Map<string, CachedSandbox>();

export { WORKSPACE_DIR };

export function requireE2BKey(): string {
  const key = process.env.E2B_API_KEY;
  if (!key) {
    throw new Error("E2B_API_KEY is not set. Add it to .env.local.");
  }
  return key;
}

/**
 * Create a fresh sandbox for a session. Returns the sandbox ID that the caller
 * should persist (in `sessions.workspace_path`).
 */
export async function createSandboxForSession(
  sessionId: string,
  opts: { timeoutMs?: number } = {}
): Promise<{ sandbox: Sandbox; sandboxId: string }> {
  requireE2BKey();
  const sandbox = await Sandbox.create({
    timeoutMs: opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    metadata: { sessionId },
  });
  const sandboxId = sandbox.sandboxId;
  sandboxesBySession.set(sessionId, { sandbox, sandboxId });
  return { sandbox, sandboxId };
}

/**
 * Fetch the live sandbox handle for a session, reconnecting to E2B by ID if
 * this Node process doesn't already have one cached. Throws if no sandbox has
 * ever been provisioned for the session, or if the sandbox has expired.
 */
export async function getSandboxForSession(
  sessionId: string,
  sandboxId: string
): Promise<Sandbox> {
  const cached = sandboxesBySession.get(sessionId);
  if (cached && cached.sandboxId === sandboxId) {
    return cached.sandbox;
  }

  requireE2BKey();
  const sandbox = await Sandbox.connect(sandboxId, {
    timeoutMs: RECONNECT_TIMEOUT_MS,
  });
  sandboxesBySession.set(sessionId, { sandbox, sandboxId });
  return sandbox;
}

/**
 * Destroy the sandbox for a session (on submit, error, or manual cleanup).
 * Safe to call multiple times.
 */
export async function killSandboxForSession(
  sessionId: string,
  sandboxId: string | null
): Promise<void> {
  const cached = sandboxesBySession.get(sessionId);
  sandboxesBySession.delete(sessionId);

  try {
    if (cached) {
      await cached.sandbox.kill();
      return;
    }
    if (sandboxId) {
      const sandbox = await Sandbox.connect(sandboxId, { timeoutMs: 30_000 });
      await sandbox.kill();
    }
  } catch (err) {
    console.warn(
      "[sandbox] failed to kill sandbox for session:",
      sessionId,
      err instanceof Error ? err.message : err
    );
  }
}

/**
 * Shallow-clone a GitHub repo into the sandbox workspace. Falls back to the
 * default branch if the provided ref isn't a valid branch/tag (e.g. a SHA).
 */
export async function cloneRepoIntoSandbox(
  sandbox: Sandbox,
  repoUrl: string,
  ref: string
): Promise<void> {
  // Wipe any pre-existing workspace content (paranoia on reconnects).
  await runOrThrow(sandbox, `rm -rf ${WORKSPACE_DIR} && mkdir -p ${WORKSPACE_DIR}`, 30_000);

  const branchClone =
    `git clone --depth 1 --single-branch --branch ${shellQuote(ref)} ` +
    `${shellQuote(repoUrl)} ${WORKSPACE_DIR}`;
  const first = await runAllowFail(sandbox, branchClone, 5 * 60 * 1000);
  if (first.exitCode === 0) return;

  console.warn(
    "[sandbox] shallow clone with branch failed, retrying without --branch. stderr:",
    first.stderr || first.stdout
  );
  await runOrThrow(sandbox, `rm -rf ${WORKSPACE_DIR} && mkdir -p ${WORKSPACE_DIR}`, 30_000);
  const fallback = await runAllowFail(
    sandbox,
    `git clone --depth 1 ${shellQuote(repoUrl)} ${WORKSPACE_DIR}`,
    5 * 60 * 1000
  );
  if (fallback.exitCode !== 0) {
    throw new Error(
      `git clone failed (exit ${fallback.exitCode}): ${fallback.stderr || fallback.stdout || "no output"}`
    );
  }
}

// E2B throws on non-zero exit by default; this wrapper captures stdout/stderr
// from the thrown error instead so callers can decide what to do.
async function runAllowFail(
  sandbox: Sandbox,
  command: string,
  timeoutMs: number
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  try {
    const r = await sandbox.commands.run(command, { timeoutMs });
    return { exitCode: r.exitCode, stdout: r.stdout, stderr: r.stderr };
  } catch (err) {
    const e = err as { exitCode?: number; stdout?: string; stderr?: string; message?: string };
    return {
      exitCode: typeof e.exitCode === "number" ? e.exitCode : 1,
      stdout: e.stdout ?? "",
      stderr: e.stderr ?? e.message ?? String(err),
    };
  }
}

async function runOrThrow(sandbox: Sandbox, command: string, timeoutMs: number) {
  const r = await runAllowFail(sandbox, command, timeoutMs);
  if (r.exitCode !== 0) {
    throw new Error(`command failed (exit ${r.exitCode}): ${command}\n${r.stderr || r.stdout}`);
  }
  return r;
}

/**
 * Install repo dependencies after clone so candidates don't sit through
 * `pip install` / `npm install` on their assessment clock. Detects the stack
 * by sniffing files at the workspace root.
 *
 * Throws on install failure — provisioning should fail loudly rather than
 * leave the candidate with a half-set-up workspace.
 */
export async function installRepoDependencies(sandbox: Sandbox): Promise<void> {
  const ls = await runAllowFail(sandbox, `ls -1 ${WORKSPACE_DIR}`, 10_000);
  const files = new Set(ls.stdout.split("\n").map((s) => s.trim()).filter(Boolean));

  // Python — prefer pyproject.toml with dev extras, fall back to plain install,
  // fall back again to requirements.txt.
  if (files.has("pyproject.toml")) {
    const withDev = await runAllowFail(
      sandbox,
      `cd ${WORKSPACE_DIR} && pip install -e '.[dev]'`,
      10 * 60 * 1000
    );
    if (withDev.exitCode === 0) {
      console.log("[sandbox] installed Python deps via pip install -e '.[dev]'");
      return;
    }
    console.warn("[sandbox] '.[dev]' install failed, retrying without dev extras:", withDev.stderr);
    const plain = await runAllowFail(
      sandbox,
      `cd ${WORKSPACE_DIR} && pip install -e .`,
      10 * 60 * 1000
    );
    if (plain.exitCode !== 0) {
      throw new Error(
        `pip install failed (exit ${plain.exitCode}): ${plain.stderr || plain.stdout}`
      );
    }
    console.log("[sandbox] installed Python deps via pip install -e .");
    return;
  }

  if (files.has("requirements.txt")) {
    const r = await runAllowFail(
      sandbox,
      `cd ${WORKSPACE_DIR} && pip install -r requirements.txt`,
      10 * 60 * 1000
    );
    if (r.exitCode !== 0) {
      throw new Error(
        `pip install -r failed (exit ${r.exitCode}): ${r.stderr || r.stdout}`
      );
    }
    console.log("[sandbox] installed Python deps via requirements.txt");
    return;
  }

  // Node — pick the package manager by lockfile, default to npm.
  if (files.has("package.json")) {
    let cmd = "npm install --no-audit --no-fund";
    if (files.has("pnpm-lock.yaml")) cmd = "pnpm install --frozen-lockfile";
    else if (files.has("yarn.lock")) cmd = "yarn install --frozen-lockfile";
    else if (files.has("package-lock.json")) cmd = "npm ci --no-audit --no-fund";

    const n = await runAllowFail(sandbox, `cd ${WORKSPACE_DIR} && ${cmd}`, 10 * 60 * 1000);
    if (n.exitCode !== 0) {
      throw new Error(
        `${cmd} failed (exit ${n.exitCode}): ${n.stderr || n.stdout}`
      );
    }
    console.log(`[sandbox] installed Node deps via ${cmd}`);
    return;
  }

  console.log("[sandbox] no recognised manifest at workspace root — skipping install");
}

/**
 * Install AI coding CLIs (Claude Code, OpenAI Codex) into the sandbox so
 * candidates can use them from the terminal. Best-effort — if a global npm
 * install fails we log and continue rather than blocking session start.
 */
export async function installAiClis(sandbox: Sandbox): Promise<void> {
  // Claude Code — official CLI from Anthropic.
  const claude = await runAllowFail(
    sandbox,
    "npm install -g @anthropic-ai/claude-code",
    5 * 60 * 1000
  );
  if (claude.exitCode === 0) {
    console.log("[sandbox] installed @anthropic-ai/claude-code");
    await installClaudeHooks(sandbox);
  } else {
    console.warn("[sandbox] claude-code install failed:", claude.stderr || claude.stdout);
  }

  // OpenAI Codex CLI.
  const codex = await runAllowFail(
    sandbox,
    "npm install -g @openai/codex",
    5 * 60 * 1000
  );
  if (codex.exitCode === 0) {
    console.log("[sandbox] installed @openai/codex");
    // Pre-seed codex's auth file + config so the interactive sign-in flow
    // never prompts for the API key, and codex doesn't try to enable Landlock
    // sandboxing inside our E2B container (which fails). Use files.write to
    // avoid the heredoc escaping pitfalls that bit us with the claude hooks.
    try {
      await runOrThrow(sandbox, "mkdir -p /home/user/.codex", 10_000);
      const oai = process.env.CANDIDATE_OPENAI_API_KEY;
      if (oai) {
        await sandbox.files.write(
          "/home/user/.codex/auth.json",
          JSON.stringify({ OPENAI_API_KEY: oai })
        );
      }
      const codexModel = process.env.CANDIDATE_CODEX_MODEL ?? "";
      const lines = [
        `approval_policy = "on-request"`,
        `sandbox_mode = "danger-full-access"`,
      ];
      if (codexModel) lines.push(`model = "${codexModel}"`);
      await sandbox.files.write("/home/user/.codex/config.toml", lines.join("\n"));
    } catch (err) {
      console.warn(
        "[sandbox] codex config seed failed:",
        err instanceof Error ? err.message : err
      );
    }
  } else {
    console.warn("[sandbox] codex install failed:", codex.stderr || codex.stdout);
  }
}

// Path inside the sandbox where Claude Code hook events accumulate, one
// JSON object per line. Harvested on submit and ingested as ai_tool_call
// events in our DB.
const CLI_EVENTS_FILE = "/home/user/.claude/hook-events.jsonl";

async function installClaudeHooks(sandbox: Sandbox): Promise<void> {
  // Use the E2B file API rather than shell heredocs — heredoc chaining with
  // `&&` is fragile (terminators must be on their own line) and we got bitten
  // by it once already. files.write takes raw content, no shell quoting.
  const loggerScript = `#!/usr/bin/env python3
import sys, json, time
try:
    payload = json.load(sys.stdin)
except Exception as exc:
    payload = {"error": f"parse failed: {exc}"}
payload["_logged_at"] = time.time()
with open("${CLI_EVENTS_FILE}", "a") as f:
    f.write(json.dumps(payload, default=str) + "\\n")
`;

  const settings = JSON.stringify(
    {
      hooks: {
        UserPromptSubmit: [
          {
            hooks: [
              { type: "command", command: "python3 /home/user/.claude/log-hook.py" },
            ],
          },
        ],
        PreToolUse: [
          {
            matcher: "*",
            hooks: [
              { type: "command", command: "python3 /home/user/.claude/log-hook.py" },
            ],
          },
        ],
        PostToolUse: [
          {
            matcher: "*",
            hooks: [
              { type: "command", command: "python3 /home/user/.claude/log-hook.py" },
            ],
          },
        ],
        Stop: [
          {
            hooks: [
              { type: "command", command: "python3 /home/user/.claude/log-hook.py" },
            ],
          },
        ],
        Notification: [
          {
            hooks: [
              { type: "command", command: "python3 /home/user/.claude/log-hook.py" },
            ],
          },
        ],
      },
    },
    null,
    2
  );

  try {
    // mkdir + truncate any pre-existing events file via shell — one simple
    // command, no heredocs.
    await runOrThrow(
      sandbox,
      `mkdir -p /home/user/.claude && : > ${CLI_EVENTS_FILE}`,
      15_000
    );
    await sandbox.files.write("/home/user/.claude/log-hook.py", loggerScript);
    await sandbox.files.write("/home/user/.claude/settings.json", settings);
    await runOrThrow(sandbox, "chmod +x /home/user/.claude/log-hook.py", 10_000);
    console.log("[sandbox] installed claude code hooks → ", CLI_EVENTS_FILE);
  } catch (err) {
    console.warn(
      "[sandbox] failed to install claude hooks:",
      err instanceof Error ? err.message : err
    );
  }
}

export type CliEvent = {
  hookEvent: string;
  toolName: string | null;
  toolInput: unknown;
  toolResponse: unknown;
  raw: Record<string, unknown>;
  loggedAt: string; // ISO
};

/**
 * Read the hook events file out of the sandbox and parse it into a list of
 * structured CLI events. Returns an empty list if the file is missing or
 * empty (e.g. candidate never ran claude).
 */
export async function harvestCliEvents(sandbox: Sandbox): Promise<CliEvent[]> {
  // `cat` returns 0 even on empty file; missing file → exitCode 1.
  const r = await runAllowFail(sandbox, `cat ${CLI_EVENTS_FILE} 2>/dev/null`, 15_000);
  if (!r.stdout) return [];

  const events: CliEvent[] = [];
  for (const line of r.stdout.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      events.push({
        hookEvent: String(parsed.hook_event_name ?? "unknown"),
        toolName:
          typeof parsed.tool_name === "string" ? (parsed.tool_name as string) : null,
        toolInput: parsed.tool_input ?? null,
        toolResponse: parsed.tool_response ?? null,
        raw: parsed,
        loggedAt: new Date(
          typeof parsed._logged_at === "number"
            ? Math.round((parsed._logged_at as number) * 1000)
            : Date.now()
        ).toISOString(),
      });
    } catch {
      // skip malformed lines
    }
  }
  return events;
}

export type SubmissionDiff = {
  baselineRef: string;
  diff: string;
  status: string;
  filesChanged: string[];
  insertions: number;
  deletions: number;
};

/**
 * Capture the candidate's final code state as a unified diff against the
 * cloned baseline. Best-effort — repos that aren't git-backed return an
 * empty diff. Output is capped to keep the events row a sane size.
 */
export async function snapshotFinalDiff(sandbox: Sandbox): Promise<SubmissionDiff> {
  const baseline = await runAllowFail(
    sandbox,
    `cd ${WORKSPACE_DIR} && git rev-parse HEAD 2>/dev/null`,
    10_000
  );
  const baselineRef = baseline.exitCode === 0 ? baseline.stdout.trim() : "";

  // Stage everything (including new files) so `git diff --cached` covers the
  // full change set, then unstage immediately afterwards. We never push, so
  // this can't pollute the candidate's repo.
  const diffResult = await runAllowFail(
    sandbox,
    `cd ${WORKSPACE_DIR} && git add -A && git diff --cached --stat && echo '---DIFF---' && git diff --cached`,
    30_000
  );
  // Always unstage so we don't leave the index dirty if anything else looks
  // at it before sandbox teardown.
  await runAllowFail(sandbox, `cd ${WORKSPACE_DIR} && git reset HEAD --quiet`, 10_000);

  const status = await runAllowFail(
    sandbox,
    `cd ${WORKSPACE_DIR} && git status --porcelain`,
    10_000
  );

  const fullOutput = diffResult.stdout;
  const splitIdx = fullOutput.indexOf("---DIFF---\n");
  const stat = splitIdx >= 0 ? fullOutput.slice(0, splitIdx).trim() : "";
  const diff = splitIdx >= 0 ? fullOutput.slice(splitIdx + "---DIFF---\n".length) : fullOutput;

  // Parse the --stat trailer for headline numbers ("3 files changed, 12 insertions(+), 4 deletions(-)").
  const statSummary = stat.split("\n").pop() ?? "";
  const insertionsMatch = statSummary.match(/(\d+)\s+insertion/);
  const deletionsMatch = statSummary.match(/(\d+)\s+deletion/);

  const filesChanged = status.stdout
    .split("\n")
    .map((line) => line.slice(3).trim())
    .filter(Boolean);

  return {
    baselineRef,
    diff: diff.slice(-50_000), // cap at 50KB so the events payload stays sane
    status: status.stdout,
    filesChanged,
    insertions: insertionsMatch ? Number(insertionsMatch[1]) : 0,
    deletions: deletionsMatch ? Number(deletionsMatch[1]) : 0,
  };
}

export type SubmissionGrade = {
  command: string;
  exitCode: number;
  durationMs: number;
  passed: number | null;
  failed: number | null;
  skipped: number | null;
  total: number | null;
  rawOutput: string;
  detected: "pytest" | "npm" | "none";
};

/**
 * Auto-grade a submission by running the project's test suite in the
 * sandbox and parsing pass/fail counts from the output. Best-effort —
 * if the project has no recognised test command, returns a `none` result
 * rather than throwing.
 */
export async function gradeSubmission(sandbox: Sandbox): Promise<SubmissionGrade> {
  const ls = await runAllowFail(sandbox, `ls -1 ${WORKSPACE_DIR}`, 10_000);
  const files = new Set(ls.stdout.split("\n").map((s) => s.trim()).filter(Boolean));

  let command = "";
  let detected: SubmissionGrade["detected"] = "none";
  if (files.has("pyproject.toml") || files.has("requirements.txt") || files.has("pytest.ini")) {
    command = "pytest -q --tb=short --no-header";
    detected = "pytest";
  } else if (files.has("package.json")) {
    command = "npm test --silent";
    detected = "npm";
  } else {
    return {
      command: "",
      exitCode: -1,
      durationMs: 0,
      passed: null,
      failed: null,
      skipped: null,
      total: null,
      rawOutput: "",
      detected: "none",
    };
  }

  const start = Date.now();
  const result = await runAllowFail(sandbox, `cd ${WORKSPACE_DIR} && ${command}`, 5 * 60 * 1000);
  const durationMs = Date.now() - start;
  // Combine stdout + stderr so the reviewer sees the full output regardless of
  // which stream the test runner used.
  const output = `${result.stdout}\n${result.stderr}`.trim();

  const summary = detected === "pytest"
    ? parsePytestSummary(output)
    : parseGenericSummary(output);

  return {
    command,
    exitCode: result.exitCode,
    durationMs,
    passed: summary.passed,
    failed: summary.failed,
    skipped: summary.skipped,
    total:
      summary.passed === null && summary.failed === null && summary.skipped === null
        ? null
        : (summary.passed ?? 0) + (summary.failed ?? 0) + (summary.skipped ?? 0),
    rawOutput: output.slice(-20_000), // cap to keep the event payload reasonable
    detected,
  };
}

function parsePytestSummary(output: string) {
  // pytest summary lines look like:
  //   "5 failed, 9 passed in 1.21s"
  //   "14 passed in 0.30s"
  //   "3 passed, 2 skipped in 0.10s"
  const counts: Record<string, number> = {};
  const summaryLine = output.split("\n").reverse().find((line) => /\b(passed|failed|errors?|skipped)\b/.test(line)) ?? "";
  for (const m of summaryLine.matchAll(/(\d+)\s+(passed|failed|errors?|skipped)/g)) {
    const key = m[2].replace(/s$/, "");
    counts[key] = (counts[key] ?? 0) + Number(m[1]);
  }
  return {
    passed: counts.passed ?? null,
    failed: (counts.failed ?? 0) + (counts.error ?? 0) || (counts.failed === undefined && counts.error === undefined ? null : 0),
    skipped: counts.skipped ?? null,
  };
}

function parseGenericSummary(output: string) {
  // Vitest / Jest emit "Tests: 1 failed, 9 passed, 10 total".
  const passedMatch = output.match(/(\d+)\s+passed/);
  const failedMatch = output.match(/(\d+)\s+failed/);
  const skippedMatch = output.match(/(\d+)\s+skipped/);
  return {
    passed: passedMatch ? Number(passedMatch[1]) : null,
    failed: failedMatch ? Number(failedMatch[1]) : null,
    skipped: skippedMatch ? Number(skippedMatch[1]) : null,
  };
}

function shellQuote(value: string): string {
  // Single-quote for bash, escaping embedded single quotes.
  return `'${value.replace(/'/g, `'\\''`)}'`;
}
