import { NextResponse } from "next/server";
import { startAssessmentSession } from "@/app/lib/assessmentSessions";

export const runtime = "nodejs";

export async function POST(
  _req: Request,
  ctx: { params: Promise<{ shareToken: string }> }
) {
  const { shareToken } = await ctx.params;
  try {
    const session = await startAssessmentSession(shareToken);
    return NextResponse.json({ session });
  } catch (err) {
    console.error("[sessions/start] failed for", shareToken, err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to start assessment" },
      { status: 400 }
    );
  }
}
