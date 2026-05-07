import { NextResponse } from "next/server";
import { getAssessmentSessionById } from "@/app/lib/assessmentSessions";
import {
  getWorkspaceFileContent,
  writeWorkspaceFileContent,
} from "@/app/lib/workspace";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const sessionId = url.searchParams.get("sessionId");
  const path = url.searchParams.get("path");

  if (!sessionId || !path) {
    return NextResponse.json({ error: "Missing sessionId or path" }, { status: 400 });
  }

  try {
    const session = await getAssessmentSessionById(sessionId);
    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }
    const file = await getWorkspaceFileContent(sessionId, path);
    return NextResponse.json(file);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to read workspace file";
    return NextResponse.json(
      { error: message },
      { status: message === "Workspace is not ready" ? 409 : 500 }
    );
  }
}

export async function PUT(req: Request) {
  let body: { sessionId?: string; path?: string; content?: string };
  try {
    body = (await req.json()) as { sessionId?: string; path?: string; content?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.sessionId || !body.path || typeof body.content !== "string") {
    return NextResponse.json(
      { error: "Missing sessionId, path, or content" },
      { status: 400 }
    );
  }

  try {
    const session = await getAssessmentSessionById(body.sessionId);
    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }
    if (session.status === "submitted") {
      return NextResponse.json(
        { error: "Submitted sessions are read-only" },
        { status: 409 }
      );
    }
    const file = await writeWorkspaceFileContent(body.sessionId, body.path, body.content);
    return NextResponse.json(file);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to write workspace file";
    return NextResponse.json(
      { error: message },
      { status: message === "Workspace is not ready" ? 409 : 500 }
    );
  }
}
