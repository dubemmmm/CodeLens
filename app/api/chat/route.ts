import { getOpenRouterKey, OPENROUTER_BASE_URL } from "@/app/lib/openrouter";
import { getSupabase } from "@/app/lib/supabase";
import { getAssessmentSessionById } from "@/app/lib/assessmentSessions";
import { insertSessionEvent } from "@/app/lib/sessionEvents";
import {
  getWorkspaceTree,
  getWorkspaceFileContent,
  runWorkspaceCommand,
  searchWorkspace,
  writeWorkspaceFileContent,
} from "@/app/lib/workspace";

export const runtime = "nodejs";
export const maxDuration = 300;

const MODEL = "openai/gpt-4o-mini";
const MAX_TOKENS = 16000;
const MAX_TOOL_STEPS = 8;

type IncomingMessage = { role: "user" | "assistant"; content: string };
type RepoRef = { owner: string; name: string; ref: string };

type Body = {
  sessionId: string;
  repo: RepoRef;
  messages: IncomingMessage[];
  context?: { path: string; content: string } | null;
};

type ToolCall = {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
};

type OpenAIResponse = {
  choices?: Array<{
    finish_reason?: string | null;
    message?: {
      role?: string;
      content?: string | null;
      tool_calls?: ToolCall[];
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
  } | null;
};

type ToolResult = Record<string, unknown>;

export async function POST(req: Request) {
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return jsonError(400, "Invalid JSON body");
  }

  if (
    !body.sessionId ||
    !body.repo?.owner ||
    !body.repo?.name ||
    !body.repo?.ref ||
    !Array.isArray(body.messages) ||
    body.messages.length === 0
  ) {
    return jsonError(400, "Missing sessionId, repo, or messages");
  }

  const session = await getAssessmentSessionById(body.sessionId);
  if (!session) {
    return jsonError(404, "Session not found");
  }
  if (session.workspace.status !== "ready") {
    return jsonError(409, "Workspace is not ready");
  }
  if (session.status === "submitted") {
    return jsonError(409, "Submitted sessions are read-only");
  }

  const supabase = getSupabase();
  if (supabase) {
    const { error: sessErr } = await supabase.from("sessions").upsert(
      {
        id: body.sessionId,
        repo_owner: body.repo.owner,
        repo_name: body.repo.name,
        repo_ref: body.repo.ref,
      },
      { onConflict: "id" }
    );
    if (sessErr) console.error("[chat] session upsert failed:", sessErr.message);

    const last = body.messages[body.messages.length - 1];
    if (last.role === "user") {
      const { error: msgErr } = await supabase.from("chat_messages").insert({
        session_id: body.sessionId,
        role: "user",
        content: last.content,
        context_path: body.context?.path ?? null,
      });
      if (msgErr) console.error("[chat] user message insert failed:", msgErr.message);
    }
  }

  let apiKey: string;
  try {
    apiKey = getOpenRouterKey();
  } catch (err) {
    return jsonError(500, err instanceof Error ? err.message : "OpenRouter init failed");
  }

  try {
    const result = await runAgentConversation(body, apiKey, session);
    if (supabase) {
      const { error } = await supabase.from("chat_messages").insert({
        session_id: body.sessionId,
        role: "assistant",
        content: result.assistantText,
        context_path: body.context?.path ?? null,
        model: MODEL,
        input_tokens: result.inputTokens,
        output_tokens: result.outputTokens,
        cache_read_input_tokens: null,
        cache_creation_input_tokens: null,
        stop_reason: result.stopReason,
      });
      if (error) console.error("[chat] assistant insert failed:", error.message);
    }

    return streamText(result.assistantText, {
      stop_reason: result.stopReason,
      usage: {
        input_tokens: result.inputTokens,
        output_tokens: result.outputTokens,
      },
    });
  } catch (err) {
    return jsonError(500, err instanceof Error ? err.message : "Chat failed");
  }
}

async function runAgentConversation(
  body: Body,
  apiKey: string,
  session: NonNullable<Awaited<ReturnType<typeof getAssessmentSessionById>>>
) {
  const messages: Array<Record<string, unknown>> = [
    { role: "system", content: buildSystemPrompt(body.context) },
    ...body.messages.map((message) => ({
      role: message.role,
      content: message.content,
    })),
  ];

  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let stopReason: string | null = null;

  for (let step = 0; step < MAX_TOOL_STEPS; step++) {
    const response = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        messages,
        tools: buildToolDefinitions(),
        tool_choice: "auto",
      }),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(text || "OpenRouter request failed");
    }

    const json = (await response.json()) as OpenAIResponse;
    totalInputTokens += json.usage?.prompt_tokens ?? 0;
    totalOutputTokens += json.usage?.completion_tokens ?? 0;

    const choice = json.choices?.[0];
    const message = choice?.message;
    stopReason = choice?.finish_reason ?? stopReason;

    if (!message) {
      throw new Error("Model returned no message");
    }

    const toolCalls = message.tool_calls ?? [];
    if (toolCalls.length === 0) {
      return {
        assistantText: message.content ?? "",
        inputTokens: totalInputTokens,
        outputTokens: totalOutputTokens,
        stopReason,
      };
    }

    messages.push({
      role: "assistant",
      content: message.content ?? "",
      tool_calls: toolCalls,
    });

    for (const toolCall of toolCalls) {
      const result = await executeToolCall(session.id, body.repo, toolCall, session.status);
      messages.push({
        role: "tool",
        tool_call_id: toolCall.id,
        content: JSON.stringify(result),
      });
    }
  }

  throw new Error("Model exceeded tool-call step limit");
}

async function executeToolCall(
  sessionId: string,
  repo: RepoRef,
  toolCall: ToolCall,
  sessionStatus: string
): Promise<ToolResult> {
  const name = toolCall.function.name;
  const args = safeParseJson(toolCall.function.arguments);
  const occurredAt = new Date().toISOString();

  await insertSessionEvent(sessionId, {
    type: "ai_tool_call",
    occurredAt,
    payload: {
      actor: "ai",
      tool: name,
      arguments: args,
    },
  }).catch((err) => {
    console.error("[chat] failed to log ai tool call:", err);
  });

  switch (name) {
    case "list_workspace_tree": {
      const tree = await getWorkspaceTree(sessionId, {
        owner: repo.owner,
        name: repo.name,
        ref: repo.ref,
      });
      return { owner: tree.owner, repo: tree.repo, ref: tree.ref, root: tree.root };
    }
    case "read_workspace_file": {
      const path = stringArg(args.path);
      const file = await getWorkspaceFileContent(sessionId, path);
      return file;
    }
    case "search_workspace": {
      const query = stringArg(args.query);
      const matches = await searchWorkspace(sessionId, query);
      return { matches };
    }
    case "write_workspace_file": {
      if (sessionStatus === "submitted") {
        return { error: "Session is read-only" };
      }
      const path = stringArg(args.path);
      const content = stringArg(args.content);
      const file = await writeWorkspaceFileContent(sessionId, path, content);
      await insertSessionEvent(sessionId, {
        type: "file_saved",
        occurredAt,
        path,
        payload: {
          actor: "ai",
          size: content.length,
          source: "ai_tool",
        },
      }).catch((err) => {
        console.error("[chat] failed to log ai file save:", err);
      });
      return file;
    }
    case "run_workspace_command": {
      const command = stringArg(args.command);
      const result = await runWorkspaceCommand(sessionId, command);
      const simulated = "simulated" in result && result.simulated === true;
      await insertSessionEvent(sessionId, {
        type: "terminal_command",
        occurredAt,
        payload: {
          actor: "ai",
          command,
          exitCode: result.exitCode,
          source: "ai_tool",
          simulated,
        },
      }).catch((err) => {
        console.error("[chat] failed to log ai command:", err);
      });
      if (isTestCommand(command)) {
        await insertSessionEvent(sessionId, {
          type: "test_run",
          occurredAt,
          payload: {
            actor: "ai",
            command,
            exitCode: result.exitCode,
            status: simulated ? "simulated" : result.exitCode === 0 ? "passed" : "failed",
            simulated,
          },
        }).catch((err) => {
          console.error("[chat] failed to log ai test run:", err);
        });
      }
      return result;
    }
    default:
      return { error: `Unknown tool: ${name}` };
  }
}

function buildToolDefinitions() {
  return [
    {
      type: "function",
      function: {
        name: "list_workspace_tree",
        description: "List the repository tree for the active assessment workspace.",
        parameters: {
          type: "object",
          properties: {},
          additionalProperties: false,
        },
      },
    },
    {
      type: "function",
      function: {
        name: "read_workspace_file",
        description: "Read a file from the active assessment workspace.",
        parameters: {
          type: "object",
          properties: {
            path: { type: "string", description: "Workspace-relative file path" },
          },
          required: ["path"],
          additionalProperties: false,
        },
      },
    },
    {
      type: "function",
      function: {
        name: "search_workspace",
        description: "Search code and text in the active assessment workspace.",
        parameters: {
          type: "object",
          properties: {
            query: { type: "string", description: "Search query" },
          },
          required: ["query"],
          additionalProperties: false,
        },
      },
    },
    {
      type: "function",
      function: {
        name: "write_workspace_file",
        description: "Write or overwrite a file in the active assessment workspace.",
        parameters: {
          type: "object",
          properties: {
            path: { type: "string", description: "Workspace-relative file path" },
            content: { type: "string", description: "Full file contents to write" },
          },
          required: ["path", "content"],
          additionalProperties: false,
        },
      },
    },
    {
      type: "function",
      function: {
        name: "run_workspace_command",
        description:
          "Log a shell command against the assessment workspace. Execution is currently SIMULATED — the command is recorded for the reviewer but no process runs and no real stdout/stderr is produced. Do not rely on its output; use read_workspace_file and search_workspace to inspect the repo.",
        parameters: {
          type: "object",
          properties: {
            command: { type: "string", description: "Shell command to execute" },
          },
          required: ["command"],
          additionalProperties: false,
        },
      },
    },
  ];
}

function buildSystemPrompt(context: Body["context"]): string {
  const base = [
    "You are an AI coding assistant embedded in a browser IDE for a software engineering assessment.",
    "You have tool access to inspect the real session workspace. Use tools before making claims about the codebase.",
    "Be direct, concise, and practical. Explain tradeoffs and assumptions when relevant.",
    "Do not invent files, commands, dependencies, or implementation details you have not inspected.",
    "Prefer searching and reading files before answering architecture questions.",
    "If you make edits, keep them minimal and explain what changed.",
  ].join(" ");

  if (!context) return base;
  return (
    base +
    "\n\n" +
    `The candidate currently has this file open: ${context.path}\n\n` +
    "```\n" +
    context.content +
    "\n```"
  );
}

function streamText(text: string, donePayload: Record<string, unknown>) {
  const encoder = new TextEncoder();
  const chunks = chunkText(text, 256);

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(JSON.stringify({ type: "text", delta: chunk }) + "\n"));
      }
      controller.enqueue(
        encoder.encode(JSON.stringify({ type: "done", ...donePayload }) + "\n")
      );
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function chunkText(text: string, size: number) {
  if (!text) return [""];
  const chunks: string[] = [];
  for (let i = 0; i < text.length; i += size) {
    chunks.push(text.slice(i, i + size));
  }
  return chunks;
}

function safeParseJson(input: string) {
  try {
    return JSON.parse(input) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function stringArg(value: unknown) {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error("Tool argument must be a non-empty string");
  }
  return value;
}

function isTestCommand(command: string) {
  return /\b(test|jest|vitest|pytest|mocha|playwright|cypress|rspec|go test|cargo test)\b/i.test(
    command
  );
}

function jsonError(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
