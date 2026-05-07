import { NextResponse } from "next/server";
import { submitAssessmentSession } from "@/app/lib/assessmentSessions";

export const runtime = "nodejs";

export async function POST(
  _req: Request,
  ctx: { params: Promise<{ shareToken: string }> }
) {
  const { shareToken } = await ctx.params;
  try {
    const session = await submitAssessmentSession(shareToken);
    return NextResponse.json({ session });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to submit assessment" },
      { status: 400 }
    );
  }
}
