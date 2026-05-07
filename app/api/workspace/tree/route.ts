import { NextResponse } from "next/server";
import { getAssessmentSessionById } from "@/app/lib/assessmentSessions";
import { getWorkspaceTree } from "@/app/lib/workspace";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const sessionId = url.searchParams.get("sessionId");

  if (!sessionId) {
    return NextResponse.json({ error: "Missing sessionId" }, { status: 400 });
  }

  try {
    const session = await getAssessmentSessionById(sessionId);
    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }
    const tree = await getWorkspaceTree(sessionId, {
      owner: session.repo.owner,
      name: session.repo.name,
      ref: session.repo.ref,
    });
    return NextResponse.json(tree);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load workspace tree";
    return NextResponse.json(
      { error: message },
      { status: message === "Workspace is not ready" ? 409 : 500 }
    );
  }
}
