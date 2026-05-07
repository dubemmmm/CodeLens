import { evaluateSession, type AcsResult } from "@/app/lib/evaluation";
import { getSupabase } from "@/app/lib/supabase";

type SessionRow = {
  id: string;
  created_at: string;
  started_at: string | null;
  submitted_at: string | null;
  status: string | null;
  problem_brief: string | null;
  time_limit_minutes: number | null;
  token_budget: number | null;
  repo_owner: string;
  repo_name: string;
  repo_ref: string;
};

type EventRow = {
  id: number;
  session_id: string;
  created_at: string;
  occurred_at: string;
  event_type: string;
  path: string | null;
  payload: Record<string, unknown> | null;
};

type ChatRow = {
  id: number;
  session_id: string;
  created_at: string;
  role: "user" | "assistant" | "system";
  content: string;
  context_path: string | null;
  model: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  stop_reason: string | null;
};

export type ReviewerSessionListItem = {
  id: string;
  createdAt: string;
  startedAt: string | null;
  submittedAt: string | null;
  problemBrief: string | null;
  repoLabel: string;
  totalPromptsSent: number;
  timelineEventCount: number;
};

export type ReviewerTimelineItem = {
  id: string;
  occurredAt: string;
  label: string;
  detail: string;
  path?: string | null;
  kind: "session" | "editor" | "chat" | "terminal";
};

export type ReviewerPromptPair = {
  userId: number;
  userCreatedAt: string;
  prompt: string;
  contextPath: string | null;
  assistantId?: number;
  assistantCreatedAt?: string;
  response?: string;
  model?: string | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
};

export type ReviewerFileActivity = {
  path: string;
  openedCount: number;
  editedCount: number;
  timeSpentMs: number;
};

export type ReviewerTestCommand = {
  occurredAt: string;
  command: string;
  exitCode?: number | null;
  status?: string | null;
};

export type ReviewerMetrics = {
  timeToFirstPromptMs: number | null;
  totalPromptsSent: number;
  acceptanceRate: number | null;
  testRunCount: number;
};

export type ReviewerDiff = {
  occurredAt: string;
  baselineRef: string;
  diff: string;
  status: string;
  filesChanged: string[];
  insertions: number;
  deletions: number;
};

export type ReviewerCliEvent = {
  occurredAt: string;
  source: string;
  hookEvent: string;
  toolName: string | null;
  summary: string;
  detail: string;
};

export type ReviewerGrade = {
  occurredAt: string;
  command: string;
  exitCode: number;
  durationMs: number;
  passed: number | null;
  failed: number | null;
  skipped: number | null;
  total: number | null;
  detected: "pytest" | "npm" | "none";
  rawOutput: string;
};

export type ReviewerSessionDetail = {
  session: ReviewerSessionListItem & {
    status: string | null;
    timeLimitMinutes: number | null;
    tokenBudget: number | null;
  };
  timeline: ReviewerTimelineItem[];
  prompts: ReviewerPromptPair[];
  files: ReviewerFileActivity[];
  testCommands: ReviewerTestCommand[];
  metrics: ReviewerMetrics;
  grade: ReviewerGrade | null;
  diff: ReviewerDiff | null;
  cliEvents: ReviewerCliEvent[];
  evaluation: AcsResult;
};

export async function listCompletedSessions(): Promise<ReviewerSessionListItem[]> {
  const supabase = requireSupabase();
  const { data: sessions, error } = await supabase
    .from("sessions")
    .select(
      "id, created_at, started_at, submitted_at, status, problem_brief, time_limit_minutes, token_budget, repo_owner, repo_name, repo_ref"
    )
    .eq("status", "submitted")
    .order("submitted_at", { ascending: false });

  if (error) throw new Error(error.message);
  const rows = ((sessions ?? []) as SessionRow[]).filter((row) => row.status === "submitted");
  if (rows.length === 0) return [];

  const sessionIds = rows.map((row) => row.id);
  const [events, chats] = await Promise.all([
    fetchEvents(sessionIds),
    fetchChats(sessionIds),
  ]);

  return rows.map((row) => {
    const sessionEvents = events.filter((event) => event.session_id === row.id);
    const sessionChats = chats.filter((chat) => chat.session_id === row.id);
    return {
      id: row.id,
      createdAt: row.created_at,
      startedAt: row.started_at,
      submittedAt: row.submitted_at,
      problemBrief: row.problem_brief,
      repoLabel: `${row.repo_owner}/${row.repo_name} @ ${row.repo_ref}`,
      totalPromptsSent: sessionChats.filter((chat) => chat.role === "user").length,
      timelineEventCount: sessionEvents.length + sessionChats.length,
    };
  });
}

export async function getReviewerSessionDetail(
  sessionId: string
): Promise<ReviewerSessionDetail | null> {
  const supabase = requireSupabase();
  const { data: session, error } = await supabase
    .from("sessions")
    .select(
      "id, created_at, started_at, submitted_at, status, problem_brief, time_limit_minutes, token_budget, repo_owner, repo_name, repo_ref"
    )
    .eq("id", sessionId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!session) return null;

  const [events, chats] = await Promise.all([fetchEvents([sessionId]), fetchChats([sessionId])]);
  const files = buildFileActivity(events);
  const prompts = pairPromptsAndResponses(chats);
  const testCommands = extractTestCommands(events);
  const grade = extractGrade(events);
  const diff = extractDiff(events);
  const cliEvents = extractCliEvents(events);
  const evaluation = evaluateSession({
    startedAt: session.started_at,
    submittedAt: session.submitted_at,
    timeLimitMinutes: session.time_limit_minutes,
    events: events.map((e) => ({
      id: e.id,
      occurred_at: e.occurred_at,
      event_type: e.event_type,
      path: e.path,
      payload: e.payload,
    })),
    chats: chats.map((c) => ({
      id: c.id,
      created_at: c.created_at,
      role: c.role,
      content: c.content,
    })),
    grade: grade
      ? {
          passed: grade.passed,
          failed: grade.failed,
          total: grade.total,
          exitCode: grade.exitCode,
          detected: grade.detected,
        }
      : null,
  });

  return {
    session: {
      id: session.id,
      createdAt: session.created_at,
      startedAt: session.started_at,
      submittedAt: session.submitted_at,
      problemBrief: session.problem_brief,
      repoLabel: `${session.repo_owner}/${session.repo_name} @ ${session.repo_ref}`,
      totalPromptsSent: chats.filter((chat) => chat.role === "user").length,
      timelineEventCount: events.length + chats.length,
      status: session.status,
      timeLimitMinutes: session.time_limit_minutes,
      tokenBudget: session.token_budget,
    },
    timeline: buildTimeline(events, chats),
    prompts,
    files,
    testCommands,
    metrics: {
      timeToFirstPromptMs: computeTimeToFirstPrompt(
        session.started_at ?? session.created_at,
        chats
      ),
      totalPromptsSent: chats.filter((chat) => chat.role === "user").length,
      acceptanceRate: estimateAcceptanceRate(events, chats),
      testRunCount: testCommands.length,
    },
    grade,
    diff,
    cliEvents,
    evaluation,
  };
}

function extractDiff(events: EventRow[]): ReviewerDiff | null {
  const row = events
    .filter((e) => e.event_type === "submission_diff")
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))[0];
  if (!row) return null;
  const p = (row.payload ?? {}) as Record<string, unknown>;
  return {
    occurredAt: row.occurred_at,
    baselineRef: String(p.baselineRef ?? ""),
    diff: String(p.diff ?? ""),
    status: String(p.status ?? ""),
    filesChanged: Array.isArray(p.filesChanged)
      ? (p.filesChanged as unknown[]).map(String)
      : [],
    insertions: typeof p.insertions === "number" ? p.insertions : 0,
    deletions: typeof p.deletions === "number" ? p.deletions : 0,
  };
}

function extractCliEvents(events: EventRow[]): ReviewerCliEvent[] {
  const rows = events
    .filter((e) => e.event_type === "ai_tool_call")
    .sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));

  return rows.map((row) => {
    const p = (row.payload ?? {}) as Record<string, unknown>;
    const hookEvent = String(p.hookEvent ?? "");
    const toolName = typeof p.toolName === "string" ? (p.toolName as string) : null;
    const source = String(p.source ?? "claude-code");
    const summary = summarizeCliEvent(hookEvent, toolName, p);
    const detail = formatCliDetail(p);
    return {
      occurredAt: row.occurred_at,
      source,
      hookEvent,
      toolName,
      summary,
      detail,
    };
  });
}

function summarizeCliEvent(
  hookEvent: string,
  toolName: string | null,
  payload: Record<string, unknown>
): string {
  if (hookEvent === "UserPromptSubmit") {
    const raw = payload.raw as Record<string, unknown> | undefined;
    const prompt = typeof raw?.prompt === "string" ? (raw.prompt as string) : "";
    return `prompt: ${truncate(prompt, 120)}`;
  }
  if (hookEvent === "PreToolUse" && toolName) {
    return `→ ${toolName}`;
  }
  if (hookEvent === "PostToolUse" && toolName) {
    return `← ${toolName}`;
  }
  if (hookEvent === "Stop") return "(response complete)";
  if (hookEvent === "Notification") return "(notification)";
  return hookEvent || "(event)";
}

function formatCliDetail(payload: Record<string, unknown>): string {
  const parts: string[] = [];
  if (payload.toolInput !== undefined && payload.toolInput !== null) {
    parts.push("input: " + truncate(JSON.stringify(payload.toolInput), 400));
  }
  if (payload.toolResponse !== undefined && payload.toolResponse !== null) {
    parts.push("response: " + truncate(JSON.stringify(payload.toolResponse), 400));
  }
  return parts.join("\n");
}

function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  return value.slice(0, max) + `… [+${value.length - max} chars]`;
}

function extractGrade(events: EventRow[]): ReviewerGrade | null {
  // Use the most recent submission_grade event (in case a session was
  // re-submitted somehow).
  const graded = events
    .filter((e) => e.event_type === "submission_grade")
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))[0];
  if (!graded) return null;
  const p = (graded.payload ?? {}) as Record<string, unknown>;
  return {
    occurredAt: graded.occurred_at,
    command: String(p.command ?? ""),
    exitCode: typeof p.exitCode === "number" ? p.exitCode : -1,
    durationMs: typeof p.durationMs === "number" ? p.durationMs : 0,
    passed: numOrNull(p.passed),
    failed: numOrNull(p.failed),
    skipped: numOrNull(p.skipped),
    total: numOrNull(p.total),
    detected: (p.detected === "pytest" || p.detected === "npm" ? p.detected : "none") as
      | "pytest"
      | "npm"
      | "none",
    rawOutput: String(p.rawOutput ?? ""),
  };
}

function numOrNull(v: unknown): number | null {
  return typeof v === "number" ? v : null;
}

async function fetchEvents(sessionIds: string[]) {
  if (sessionIds.length === 0) return [] as EventRow[];
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("events")
    .select("id, session_id, created_at, occurred_at, event_type, path, payload")
    .in("session_id", sessionIds)
    .order("occurred_at", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as EventRow[];
}

async function fetchChats(sessionIds: string[]) {
  if (sessionIds.length === 0) return [] as ChatRow[];
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("chat_messages")
    .select(
      "id, session_id, created_at, role, content, context_path, model, input_tokens, output_tokens, stop_reason"
    )
    .in("session_id", sessionIds)
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as ChatRow[];
}

function buildTimeline(events: EventRow[], chats: ChatRow[]): ReviewerTimelineItem[] {
  const timeline: ReviewerTimelineItem[] = [
    ...events.map((event) => mapEventToTimeline(event)),
    ...chats.map((chat) => ({
      id: `chat-${chat.id}`,
      occurredAt: chat.created_at,
      label: chat.role === "user" ? "Prompt sent" : "AI response",
      detail:
        chat.content.length > 180 ? `${chat.content.slice(0, 180)}…` : chat.content,
      path: chat.context_path,
      kind: "chat" as const,
    })),
  ];

  return timeline.sort((a, b) => {
    const timeDiff = new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime();
    if (timeDiff !== 0) return timeDiff;
    return a.id.localeCompare(b.id);
  });
}

function mapEventToTimeline(event: EventRow): ReviewerTimelineItem {
  const payload = event.payload ?? {};

  switch (event.event_type) {
    case "session_start":
      return {
        id: `event-${event.id}`,
        occurredAt: event.occurred_at,
        label: "Assessment started",
        detail: "Candidate started the assessment session.",
        kind: "session",
      };
    case "session_end":
      return {
        id: `event-${event.id}`,
        occurredAt: event.occurred_at,
        label: "Assessment submitted",
        detail: "Candidate submitted the assessment.",
        kind: "session",
      };
    case "file_opened":
      return {
        id: `event-${event.id}`,
        occurredAt: event.occurred_at,
        label: "File opened",
        detail: event.path ?? "Unknown file",
        path: event.path,
        kind: "editor",
      };
    case "tab_switched":
      return {
        id: `event-${event.id}`,
        occurredAt: event.occurred_at,
        label: "Tab switched",
        detail: `${stringFromPayload(payload.fromPath) ?? "unknown"} → ${
          stringFromPayload(payload.toPath) ?? "unknown"
        }`,
        path: event.path,
        kind: "editor",
      };
    case "file_edit":
      return {
        id: `event-${event.id}`,
        occurredAt: event.occurred_at,
        label: "File edited",
        detail: summarizeEditEvent(payload),
        path: event.path,
        kind: "editor",
      };
    case "cursor_moved":
      return {
        id: `event-${event.id}`,
        occurredAt: event.occurred_at,
        label: "Cursor moved",
        detail: summarizeCursorEvent(payload),
        path: event.path,
        kind: "editor",
      };
    case "editor_scrolled":
      return {
        id: `event-${event.id}`,
        occurredAt: event.occurred_at,
        label: "Editor scrolled",
        detail: `scrollTop ${numberFromPayload(payload.scrollTop) ?? 0}`,
        path: event.path,
        kind: "editor",
      };
    case "terminal_command":
      return {
        id: `event-${event.id}`,
        occurredAt: event.occurred_at,
        label: "Command run",
        detail: stringFromPayload(payload.command) ?? "Unknown command",
        path: event.path,
        kind: "terminal",
      };
    default:
      return {
        id: `event-${event.id}`,
        occurredAt: event.occurred_at,
        label: event.event_type,
        detail: event.path ?? "",
        path: event.path,
        kind: "editor",
      };
  }
}

function pairPromptsAndResponses(chats: ChatRow[]): ReviewerPromptPair[] {
  const result: ReviewerPromptPair[] = [];
  let pending: ReviewerPromptPair | null = null;

  for (const chat of chats) {
    if (chat.role === "user") {
      pending = {
        userId: chat.id,
        userCreatedAt: chat.created_at,
        prompt: chat.content,
        contextPath: chat.context_path,
      };
      result.push(pending);
      continue;
    }

    if (chat.role === "assistant") {
      if (pending && !pending.assistantId) {
        pending.assistantId = chat.id;
        pending.assistantCreatedAt = chat.created_at;
        pending.response = chat.content;
        pending.model = chat.model;
        pending.inputTokens = chat.input_tokens;
        pending.outputTokens = chat.output_tokens;
      } else {
        result.push({
          userId: -chat.id,
          userCreatedAt: chat.created_at,
          prompt: "",
          contextPath: chat.context_path,
          assistantId: chat.id,
          assistantCreatedAt: chat.created_at,
          response: chat.content,
          model: chat.model,
          inputTokens: chat.input_tokens,
          outputTokens: chat.output_tokens,
        });
      }
      pending = null;
    }
  }

  return result;
}

function buildFileActivity(events: EventRow[]): ReviewerFileActivity[] {
  const byPath = new Map<string, ReviewerFileActivity>();

  for (const event of events) {
    if (!event.path) continue;
    const existing =
      byPath.get(event.path) ??
      ({
        path: event.path,
        openedCount: 0,
        editedCount: 0,
        timeSpentMs: 0,
      } satisfies ReviewerFileActivity);

    if (event.event_type === "file_opened") existing.openedCount += 1;
    if (event.event_type === "file_edit") existing.editedCount += 1;
    if (event.event_type === "file_time") {
      existing.timeSpentMs += numberFromPayload((event.payload ?? {}).durationMs) ?? 0;
    }
    byPath.set(event.path, existing);
  }

  return [...byPath.values()].sort((a, b) => {
    if (b.editedCount !== a.editedCount) return b.editedCount - a.editedCount;
    if (b.timeSpentMs !== a.timeSpentMs) return b.timeSpentMs - a.timeSpentMs;
    return a.path.localeCompare(b.path);
  });
}

function extractTestCommands(events: EventRow[]): ReviewerTestCommand[] {
  return events
    .filter((event) => {
      const payload = event.payload ?? {};
      const command = stringFromPayload(payload.command);
      return (
        event.event_type === "test_run" ||
        (event.event_type === "terminal_command" && isTestCommand(command))
      );
    })
    .map((event) => {
      const payload = event.payload ?? {};
      return {
        occurredAt: event.occurred_at,
        command:
          stringFromPayload(payload.command) ??
          stringFromPayload(payload.raw) ??
          "Unknown command",
        exitCode: numberFromPayload(payload.exitCode),
        status: stringFromPayload(payload.status),
      };
    });
}

function computeTimeToFirstPrompt(startedAt: string, chats: ChatRow[]) {
  const firstPrompt = chats.find((chat) => chat.role === "user");
  if (!firstPrompt) return null;
  return Math.max(
    0,
    new Date(firstPrompt.created_at).getTime() - new Date(startedAt).getTime()
  );
}

function estimateAcceptanceRate(events: EventRow[], chats: ChatRow[]) {
  const aiLines = extractAssistantCodeLines(chats);
  if (aiLines.size === 0) return null;

  let insertedLineCount = 0;
  let acceptedLineCount = 0;

  for (const event of events) {
    if (event.event_type !== "file_edit") continue;
    const payload = event.payload ?? {};
    const changes = Array.isArray(payload.changes)
      ? (payload.changes as Array<Record<string, unknown>>)
      : [];

    for (const change of changes) {
      const text = typeof change.text === "string" ? change.text : "";
      const lines = normalizedCodeLines(text);
      insertedLineCount += lines.length;
      for (const line of lines) {
        if (aiLines.has(line)) acceptedLineCount += 1;
      }
    }
  }

  if (insertedLineCount === 0) return null;
  return acceptedLineCount / insertedLineCount;
}

function extractAssistantCodeLines(chats: ChatRow[]) {
  const lines = new Set<string>();

  for (const chat of chats) {
    if (chat.role !== "assistant") continue;
    const blocks = [...chat.content.matchAll(/```[\w-]*\n([\s\S]*?)```/g)];
    for (const block of blocks) {
      for (const line of normalizedCodeLines(block[1] ?? "")) {
        lines.add(line);
      }
    }
  }

  return lines;
}

function normalizedCodeLines(text: string) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function summarizeEditEvent(payload: Record<string, unknown>) {
  const changes = Array.isArray(payload.changes)
    ? (payload.changes as Array<Record<string, unknown>>)
    : [];
  const insertedChars = changes.reduce((sum, change) => {
    const text = typeof change.text === "string" ? change.text : "";
    return sum + text.length;
  }, 0);
  return `${changes.length} change${changes.length === 1 ? "" : "s"}, ${insertedChars} chars inserted`;
}

function summarizeCursorEvent(payload: Record<string, unknown>) {
  const position =
    payload.position && typeof payload.position === "object"
      ? (payload.position as Record<string, unknown>)
      : null;
  const line = numberFromPayload(position?.lineNumber);
  const column = numberFromPayload(position?.column);
  if (line && column) return `line ${line}, column ${column}`;
  return "Cursor moved";
}

function isTestCommand(command: string | null) {
  if (!command) return false;
  return /\b(test|jest|vitest|pytest|mocha|playwright|cypress|rspec|go test|cargo test)\b/i.test(
    command
  );
}

function requireSupabase() {
  const supabase = getSupabase();
  if (!supabase) {
    throw new Error("Supabase is not configured");
  }
  return supabase;
}

function stringFromPayload(value: unknown) {
  return typeof value === "string" ? value : null;
}

function numberFromPayload(value: unknown) {
  return typeof value === "number" ? value : null;
}
