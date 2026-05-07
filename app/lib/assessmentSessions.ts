import { randomBytes, randomUUID } from "node:crypto";
import { PostgrestError } from "@supabase/supabase-js";
import { parseGitHubUrl, resolveRepoRef } from "@/app/lib/github";
import { getSupabase } from "@/app/lib/supabase";
import {
  provisionWorkspaceForSession,
  type WorkspaceStatus,
} from "@/app/lib/workspace";

export type AssessmentSessionStatus =
  | "ad_hoc"
  | "pending"
  | "in_progress"
  | "submitted";

export type AssessmentSession = {
  id: string;
  shareToken: string | null;
  createdAt: string;
  startedAt: string | null;
  submittedAt: string | null;
  status: AssessmentSessionStatus;
  problemBrief: string | null;
  timeLimitMinutes: number | null;
  tokenBudget: number | null;
  workspace: {
    status: WorkspaceStatus;
    path: string | null;
    error: string | null;
  };
  repo: {
    owner: string;
    name: string;
    ref: string;
    url: string | null;
  };
};

type SessionRow = {
  id: string;
  share_token: string | null;
  created_at: string;
  started_at: string | null;
  submitted_at: string | null;
  status: AssessmentSessionStatus | null;
  problem_brief: string | null;
  time_limit_minutes: number | null;
  token_budget: number | null;
  workspace_status: WorkspaceStatus | null;
  workspace_path: string | null;
  workspace_error: string | null;
  repo_owner: string;
  repo_name: string;
  repo_ref: string;
  repo_url: string | null;
};

type CreateAssessmentInput = {
  githubUrl: string;
  problemBrief: string;
  timeLimitMinutes: number;
  tokenBudget: number;
};

const SESSION_FIELDS = [
  "id",
  "share_token",
  "created_at",
  "started_at",
  "submitted_at",
  "status",
  "problem_brief",
  "time_limit_minutes",
  "token_budget",
  "workspace_status",
  "workspace_path",
  "workspace_error",
  "repo_owner",
  "repo_name",
  "repo_ref",
  "repo_url",
].join(", ");

export async function createAssessmentSession(input: CreateAssessmentInput) {
  const supabase = requireSupabase();
  const parsed = parseGitHubUrl(input.githubUrl);
  if (!parsed) {
    throw new Error("Provide a GitHub URL like https://github.com/owner/repo");
  }

  const problemBrief = input.problemBrief.trim();
  if (!problemBrief) {
    throw new Error("Problem brief is required");
  }
  if (!Number.isFinite(input.timeLimitMinutes) || input.timeLimitMinutes <= 0) {
    throw new Error("Time limit must be greater than 0 minutes");
  }
  if (!Number.isFinite(input.tokenBudget) || input.tokenBudget <= 0) {
    throw new Error("Token budget must be greater than 0");
  }

  const resolved = await resolveRepoRef(parsed);
  const sessionId = randomUUID();
  const shareToken = randomBytes(16).toString("hex");

  const { data, error } = await supabase
    .from("sessions")
    .insert({
      id: sessionId,
      share_token: shareToken,
      status: "pending",
      problem_brief: problemBrief,
      time_limit_minutes: Math.round(input.timeLimitMinutes),
      token_budget: Math.round(input.tokenBudget),
      workspace_status: "not_ready",
      workspace_path: null,
      workspace_error: null,
      repo_owner: resolved.owner,
      repo_name: resolved.repo,
      repo_ref: resolved.ref,
      repo_url: input.githubUrl.trim(),
    })
    .select(SESSION_FIELDS)
    .single();

  if (error) throw new Error(error.message);
  return mapSessionRow(data as unknown as SessionRow);
}

export async function getAssessmentSessionByShareToken(shareToken: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("sessions")
    .select(SESSION_FIELDS)
    .eq("share_token", shareToken)
    .maybeSingle();

  if (error && !isNoRowsError(error)) {
    throw new Error(error.message);
  }
  if (!data) return null;
  return mapSessionRow(data as unknown as SessionRow);
}

export async function getAssessmentSessionById(sessionId: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("sessions")
    .select(SESSION_FIELDS)
    .eq("id", sessionId)
    .maybeSingle();

  if (error && !isNoRowsError(error)) {
    throw new Error(error.message);
  }
  if (!data) return null;
  return mapSessionRow(data as unknown as SessionRow);
}

export async function startAssessmentSession(shareToken: string) {
  const existing = await getAssessmentSessionByShareToken(shareToken);
  if (!existing) throw new Error("Assessment session not found");
  if (existing.status === "submitted") return existing;
  if (existing.status === "in_progress" && existing.workspace.status === "ready") return existing;

  const supabase = requireSupabase();
  const { error } = await supabase
    .from("sessions")
    .update({
      workspace_status: "provisioning",
      workspace_error: null,
    })
    .eq("id", existing.id);

  if (error) throw new Error(error.message);

  try {
    const workspacePath = await provisionWorkspaceForSession(existing);
    const startedAt = existing.startedAt ?? new Date().toISOString();
    const { data: readyRow, error: readyError } = await supabase
      .from("sessions")
      .update({
        status: "in_progress",
        started_at: startedAt,
        workspace_status: "ready",
        workspace_path: workspacePath,
        workspace_error: null,
      })
      .eq("id", existing.id)
      .select(SESSION_FIELDS)
      .single();

    if (readyError) throw new Error(readyError.message);
    const readySession = mapSessionRow(readyRow as unknown as SessionRow);
    if (!existing.startedAt) {
      await insertLifecycleEvent(readySession.id, "session_start", startedAt);
    }
    return readySession;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Workspace provisioning failed";
    await supabase
      .from("sessions")
      .update({
        status: existing.status,
        started_at: existing.startedAt,
        workspace_status: "error",
        workspace_path: null,
        workspace_error: message,
      })
      .eq("id", existing.id);
    throw new Error(message);
  }
}

export async function submitAssessmentSession(shareToken: string) {
  const existing = await getAssessmentSessionByShareToken(shareToken);
  if (!existing) throw new Error("Assessment session not found");
  if (existing.status === "submitted") return existing;
  if (existing.status !== "in_progress") {
    throw new Error("Assessment must be started before it can be submitted");
  }

  const supabase = requireSupabase();
  const submittedAt = new Date().toISOString();
  const { data, error } = await supabase
    .from("sessions")
    .update({
      status: "submitted",
      submitted_at: submittedAt,
      workspace_status: "not_ready",
    })
    .eq("id", existing.id)
    .select(SESSION_FIELDS)
    .single();

  if (error) throw new Error(error.message);
  const session = mapSessionRow(data as unknown as SessionRow);
  await insertLifecycleEvent(session.id, "session_end", submittedAt);

  // Run grading and CLI-event harvest BEFORE killing the sandbox. Both are
  // best-effort — failures here must not block submission.
  if (existing.workspace.path) {
    try {
      const {
        getSandboxForSession,
        gradeSubmission,
        harvestCliEvents,
        snapshotFinalDiff,
      } = await import("@/app/lib/sandbox");
      const { insertSessionEvent } = await import("@/app/lib/sessionEvents");
      const sandbox = await getSandboxForSession(session.id, existing.workspace.path);

      try {
        const grade = await gradeSubmission(sandbox);
        await insertSessionEvent(session.id, {
          type: "submission_grade",
          occurredAt: new Date().toISOString(),
          payload: { actor: "platform", ...grade },
        });
      } catch (err) {
        console.warn("[submit] auto-grade failed:", err);
      }

      try {
        const diff = await snapshotFinalDiff(sandbox);
        await insertSessionEvent(session.id, {
          type: "submission_diff",
          occurredAt: new Date().toISOString(),
          payload: { actor: "platform", ...diff },
        });
      } catch (err) {
        console.warn("[submit] diff snapshot failed:", err);
      }

      try {
        const cliEvents = await harvestCliEvents(sandbox);
        for (const ev of cliEvents) {
          await insertSessionEvent(session.id, {
            type: "ai_tool_call",
            occurredAt: ev.loggedAt,
            payload: {
              actor: "candidate",
              source: "claude-code",
              hookEvent: ev.hookEvent,
              toolName: ev.toolName,
              toolInput: ev.toolInput,
              toolResponse: ev.toolResponse,
              raw: ev.raw,
            },
          });
        }
        if (cliEvents.length > 0) {
          console.log(`[submit] harvested ${cliEvents.length} claude-code events`);
        }
      } catch (err) {
        console.warn("[submit] CLI event harvest failed:", err);
      }
    } catch (err) {
      console.warn("[submit] post-submit sandbox tasks failed:", err);
    }
  }

  // Tear down the E2B sandbox. Non-blocking — we don't want a sandbox SDK
  // failure to break the submit flow for the candidate.
  try {
    const { killTerminalSession } = await import("@/app/lib/terminalManager");
    await killTerminalSession(session.id);
  } catch (err) {
    console.warn("[submit] failed to kill terminal:", err);
  }
  try {
    const { killSandboxForSession } = await import("@/app/lib/sandbox");
    await killSandboxForSession(session.id, existing.workspace.path);
  } catch (err) {
    console.warn("[submit] failed to kill sandbox:", err);
  }

  return session;
}

function mapSessionRow(row: SessionRow): AssessmentSession {
  return {
    id: row.id,
    shareToken: row.share_token,
    createdAt: row.created_at,
    startedAt: row.started_at,
    submittedAt: row.submitted_at,
    status: row.status ?? "ad_hoc",
    problemBrief: row.problem_brief,
    timeLimitMinutes: row.time_limit_minutes,
    tokenBudget: row.token_budget,
    workspace: {
      status: row.workspace_status ?? "not_ready",
      path: row.workspace_path,
      error: row.workspace_error,
    },
    repo: {
      owner: row.repo_owner,
      name: row.repo_name,
      ref: row.repo_ref,
      url: row.repo_url,
    },
  };
}

async function insertLifecycleEvent(
  sessionId: string,
  eventType: "session_start" | "session_end",
  occurredAt: string
) {
  const supabase = requireSupabase();
  const { error } = await supabase.from("events").insert({
    session_id: sessionId,
    occurred_at: occurredAt,
    event_type: eventType,
    path: null,
    payload: {},
  });
  if (error) throw new Error(error.message);
}

function requireSupabase() {
  const supabase = getSupabase();
  if (!supabase) {
    throw new Error("Supabase is not configured");
  }
  return supabase;
}

function isNoRowsError(error: PostgrestError) {
  return error.code === "PGRST116";
}
