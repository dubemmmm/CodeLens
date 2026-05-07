import { NextResponse } from "next/server";
import { getAssessmentSessionById } from "@/app/lib/assessmentSessions";
import { searchWorkspace } from "@/app/lib/workspace";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: { sessionId?: string; query?: string };
  try {
    body = (await req.json()) as { sessionId?: string; query?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.sessionId || typeof body.query !== "string") {
    return NextResponse.json(
      { error: "Missing sessionId or query" },
      { status: 400 }
    );
  }

  try {
    const session = await getAssessmentSessionById(body.sessionId);
    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }
    const matches = await searchWorkspace(body.sessionId, body.query);
    return NextResponse.json({ matches });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to search workspace";
    return NextResponse.json(
      { error: message },
      { status: message === "Workspace is not ready" ? 409 : 500 }
    );
  }
}
