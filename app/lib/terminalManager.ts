// Real interactive terminal backed by E2B's PTY API. Same exported surface
// as the old simulated version — callers in /api/terminal/* don't need to
// change.

import { getAssessmentSessionById } from "@/app/lib/assessmentSessions";
import type { AssessmentEvent } from "@/app/lib/events";
import { insertSessionEvent } from "@/app/lib/sessionEvents";
import { WORKSPACE_DIR, getSandboxForSession } from "@/app/lib/sandbox";

type TerminalListener = (data: string) => void;

// Stable per-session broadcast channel — survives PTY recreation so SSE
// subscribers don't get orphaned when we respawn a dead PTY mid-session.
type TerminalChannel = {
  listeners: Set<TerminalListener>;
  outputHistory: string;
  // Pending output bytes waiting to be persisted as a `terminal_output` event.
  pendingOutput: string;
  pendingSince: number | null;
  flushTimer: ReturnType<typeof setTimeout> | null;
};

type TerminalSession = {
  pid: number;
  sandboxId: string;
  commandBuffer: string;
  cols: number;
  rows: number;
};

// Persist across Next dev module reloads — otherwise an HMR boundary in this
// file (or any importer) wipes the maps mid-session and orphans the SSE
// listener / live PTY.
type GlobalState = {
  terminals: Map<string, TerminalSession>;
  channels: Map<string, TerminalChannel>;
};
const g = globalThis as unknown as { __terminalState?: GlobalState };
if (!g.__terminalState) {
  g.__terminalState = { terminals: new Map(), channels: new Map() };
}
const terminals = g.__terminalState.terminals;
const channels = g.__terminalState.channels;

// In-memory replay buffer — only used to bootstrap a fresh subscriber so they
// see what's already on screen. Persistence to DB happens via terminal_output
// events; that's where the *durable* full transcript lives.
const MAX_OUTPUT_HISTORY = 1_000_000;
const DEFAULT_COLS = 120;
const DEFAULT_ROWS = 30;

// How often / how big before we flush a `terminal_output` event to DB.
const OUTPUT_FLUSH_BYTES = 8 * 1024;
const OUTPUT_FLUSH_INTERVAL_MS = 2000;

function getChannel(sessionId: string): TerminalChannel {
  let ch = channels.get(sessionId);
  if (!ch) {
    ch = {
      listeners: new Set(),
      outputHistory: "",
      pendingOutput: "",
      pendingSince: null,
      flushTimer: null,
    };
    channels.set(sessionId, ch);
  }
  return ch;
}

function scheduleOutputFlush(sessionId: string, channel: TerminalChannel) {
  if (channel.pendingOutput.length >= OUTPUT_FLUSH_BYTES) {
    void flushOutput(sessionId, channel);
    return;
  }
  if (channel.flushTimer) return;
  channel.flushTimer = setTimeout(() => {
    void flushOutput(sessionId, channel);
  }, OUTPUT_FLUSH_INTERVAL_MS);
}

async function flushOutput(sessionId: string, channel: TerminalChannel) {
  if (channel.flushTimer) {
    clearTimeout(channel.flushTimer);
    channel.flushTimer = null;
  }
  if (!channel.pendingOutput) return;
  const data = redactSecrets(channel.pendingOutput);
  const since = channel.pendingSince ?? Date.now();
  channel.pendingOutput = "";
  channel.pendingSince = null;

  try {
    await insertSessionEvent(sessionId, {
      type: "terminal_output",
      occurredAt: new Date(since).toISOString(),
      payload: {
        actor: "candidate",
        bytes: data.length,
        text: data,
      },
    });
  } catch (err) {
    console.error("[terminal] failed to persist output event:", err);
  }
}

// Best-effort sanitizer. We do this defensively even though we pre-seed CLI
// auth files — candidates may still paste keys, env exports, .env contents,
// or curl Authorization headers into the terminal.
const SECRET_PATTERNS: RegExp[] = [
  /sk-ant-[a-zA-Z0-9_\-]{20,}/g,           // Anthropic
  /sk-proj-[a-zA-Z0-9_\-]{20,}/g,          // OpenAI project keys
  /sk-[a-zA-Z0-9]{20,}/g,                  // OpenAI legacy / generic
  /e2b_[a-f0-9]{32,}/g,                    // E2B
  /ghp_[A-Za-z0-9]{30,}/g,                 // GitHub personal tokens
  /gho_[A-Za-z0-9]{30,}/g,                 // GitHub OAuth
  /xox[abp]-[A-Za-z0-9-]{10,}/g,           // Slack
  /AKIA[0-9A-Z]{16}/g,                     // AWS access keys
];

function redactSecrets(text: string): string {
  let out = text;
  for (const re of SECRET_PATTERNS) out = out.replace(re, "[REDACTED]");
  return out;
}

export async function ensureTerminalSession(sessionId: string) {
  const existing = terminals.get(sessionId);
  if (existing) return existing;

  const session = await getAssessmentSessionById(sessionId);
  if (!session) throw new Error("Session not found");
  if (session.workspace.status !== "ready") {
    throw new Error("Workspace is not ready");
  }
  const sandboxId = session.workspace.path;
  if (!sandboxId) throw new Error("Sandbox id missing from session");

  const sandbox = await getSandboxForSession(sessionId, sandboxId);
  const channel = getChannel(sessionId);

  const entry: TerminalSession = {
    pid: -1,
    sandboxId,
    commandBuffer: "",
    cols: DEFAULT_COLS,
    rows: DEFAULT_ROWS,
  };

  const pty = await sandbox.pty.create({
    cols: entry.cols,
    rows: entry.rows,
    envs: candidateEnv(),
    // E2B's pty.create defaults to a 60s timeout — way too short for an
    // interactive coding session. Match the sandbox's own lifetime so the
    // PTY lives as long as the workspace does.
    timeoutMs: 60 * 60 * 1000,
    onData: (data: Uint8Array) => {
      const chunk = decode(data);
      channel.outputHistory = truncateOutputHistory(channel.outputHistory + chunk);
      // Buffer for durable persistence to events table.
      if (channel.pendingSince === null) channel.pendingSince = Date.now();
      channel.pendingOutput += chunk;
      scheduleOutputFlush(sessionId, channel);
      for (const listener of channel.listeners) listener(chunk);
    },
  });

  entry.pid = pty.pid;
  terminals.set(sessionId, entry);

  // Drop the user into the workspace directory.
  await sandbox.pty.sendInput(
    pty.pid,
    encode(`cd ${WORKSPACE_DIR} && clear\n`)
  );

  return entry;
}

export async function writeTerminalInput(sessionId: string, data: string) {
  let entry = await ensureTerminalSession(sessionId);
  const session = await getAssessmentSessionById(sessionId);
  if (!session?.workspace.path) throw new Error("Workspace is not ready");
  let sandbox = await getSandboxForSession(sessionId, session.workspace.path);
  try {
    await sandbox.pty.sendInput(entry.pid, encode(data));
  } catch (err) {
    if (isPtyGone(err)) {
      // The PTY died (sandbox restart, shell exited, etc.). Drop the cached
      // entry, recreate the PTY, and retry once.
      console.warn("[terminal] pty stale, recreating:", err);
      terminals.delete(sessionId);
      entry = await ensureTerminalSession(sessionId);
      sandbox = await getSandboxForSession(sessionId, session.workspace.path);
      await sandbox.pty.sendInput(entry.pid, encode(data));
    } else {
      throw err;
    }
  }
  await captureCommandInput(sessionId, entry, data);
}

export async function resizeTerminal(sessionId: string, cols: number, rows: number) {
  const entry = await ensureTerminalSession(sessionId);
  const nextCols = Math.max(20, Math.floor(cols));
  const nextRows = Math.max(10, Math.floor(rows));
  if (nextCols === entry.cols && nextRows === entry.rows) return;
  entry.cols = nextCols;
  entry.rows = nextRows;
  const session = await getAssessmentSessionById(sessionId);
  if (!session?.workspace.path) return;
  const sandbox = await getSandboxForSession(sessionId, session.workspace.path);
  try {
    await sandbox.pty.resize(entry.pid, { cols: nextCols, rows: nextRows });
  } catch (err) {
    if (isPtyGone(err)) {
      console.warn("[terminal] pty stale during resize, dropping cache:", err);
      terminals.delete(sessionId);
    } else {
      throw err;
    }
  }
}

function isPtyGone(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /not[_ ]found|process.*not found|pid \d+ not found/i.test(msg);
}

export async function subscribeToTerminal(
  sessionId: string,
  listener: TerminalListener
) {
  await ensureTerminalSession(sessionId);
  const channel = getChannel(sessionId);
  channel.listeners.add(listener);
  if (channel.outputHistory) listener(channel.outputHistory);

  return () => {
    channel.listeners.delete(listener);
  };
}

export async function killTerminalSession(sessionId: string) {
  const entry = terminals.get(sessionId);
  terminals.delete(sessionId);
  // Flush any tail output before dropping the channel — otherwise the last
  // few seconds of the session never make it to the events table.
  const channel = channels.get(sessionId);
  if (channel) {
    await flushOutput(sessionId, channel);
  }
  channels.delete(sessionId);
  if (!entry) return;
  try {
    const session = await getAssessmentSessionById(sessionId);
    if (!session?.workspace.path) return;
    const sandbox = await getSandboxForSession(sessionId, session.workspace.path);
    await sandbox.pty.kill(entry.pid);
  } catch (err) {
    console.warn("[terminal] failed to kill pty:", err);
  }
}

// Env vars passed into the candidate's PTY. Keep this server-only — these
// keys must never reach the browser. Use a SEPARATE key from the platform's
// own ANTHROPIC_API_KEY so candidate spend can be tracked / capped / rotated
// independently from any platform-side AI calls.
function candidateEnv(): Record<string, string> {
  const env: Record<string, string> = {
    // TUI apps (claude, codex, vim, etc.) need a recognised TERM to render
    // colour and cursor movement correctly.
    TERM: "xterm-256color",
    COLORTERM: "truecolor",
  };
  const anth = process.env.CANDIDATE_ANTHROPIC_API_KEY;
  if (anth) env.ANTHROPIC_API_KEY = anth;
  const oai = process.env.CANDIDATE_OPENAI_API_KEY;
  if (oai) env.OPENAI_API_KEY = oai;
  return env;
}

async function captureCommandInput(
  sessionId: string,
  entry: TerminalSession,
  data: string
) {
  let commandToLog: string | null = null;

  for (const char of data) {
    if (char === "\u007f" || char === "\b") {
      entry.commandBuffer = entry.commandBuffer.slice(0, -1);
      continue;
    }
    if (char === "\r" || char === "\n") {
      const candidate = entry.commandBuffer.trim();
      entry.commandBuffer = "";
      if (candidate) commandToLog = candidate;
      continue;
    }
    if (char === "\u0003") {
      entry.commandBuffer = "";
      continue;
    }
    if (char >= " ") {
      entry.commandBuffer += char;
    }
  }

  if (!commandToLog) return;

  const occurredAt = new Date().toISOString();
  const baseEvent: AssessmentEvent = {
    type: "terminal_command",
    occurredAt,
    payload: {
      actor: "candidate",
      command: commandToLog,
      source: "terminal",
    },
  };

  try {
    await insertSessionEvent(sessionId, baseEvent);
    if (isTestCommand(commandToLog)) {
      await insertSessionEvent(sessionId, {
        type: "test_run",
        occurredAt,
        payload: {
          actor: "candidate",
          command: commandToLog,
          status: "started",
        },
      });
    }
  } catch (err) {
    console.error("[terminal] failed to log command:", err);
  }
}

function isTestCommand(command: string) {
  return /\b(test|jest|vitest|pytest|mocha|playwright|cypress|rspec|go test|cargo test)\b/i.test(
    command
  );
}

function truncateOutputHistory(output: string) {
  if (output.length <= MAX_OUTPUT_HISTORY) return output;
  return output.slice(output.length - MAX_OUTPUT_HISTORY);
}

const textDecoder = new TextDecoder();
const textEncoder = new TextEncoder();

function decode(data: Uint8Array): string {
  return textDecoder.decode(data);
}

function encode(data: string): Uint8Array {
  return textEncoder.encode(data);
}
