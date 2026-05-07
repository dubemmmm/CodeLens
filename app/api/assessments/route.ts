import { NextResponse } from "next/server";
import { createAssessmentSession } from "@/app/lib/assessmentSessions";

export const runtime = "nodejs";

type Body = {
  githubUrl?: string;
  problemBrief?: string;
  timeLimitMinutes?: number;
  tokenBudget?: number;
};

export async function POST(req: Request) {
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  try {
    const session = await createAssessmentSession({
      githubUrl: body.githubUrl ?? "",
      problemBrief: body.problemBrief ?? "",
      timeLimitMinutes: Number(body.timeLimitMinutes),
      tokenBudget: Number(body.tokenBudget),
    });

    const shareUrl = new URL(`/assessments/${session.shareToken}`, req.url).toString();
    return NextResponse.json({
      session,
      shareUrl,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create assessment" },
      { status: 400 }
    );
  }
}
