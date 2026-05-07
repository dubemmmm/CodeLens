import { NextResponse } from "next/server";
import { resizeTerminal } from "@/app/lib/terminalManager";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: { sessionId?: string; cols?: number; rows?: number };
  try {
    body = (await req.json()) as { sessionId?: string; cols?: number; rows?: number };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.sessionId || typeof body.cols !== "number" || typeof body.rows !== "number") {
    return NextResponse.json(
      { error: "Missing sessionId, cols, or rows" },
      { status: 400 }
    );
  }

  try {
    await resizeTerminal(body.sessionId, body.cols, body.rows);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to resize terminal" },
      { status: 409 }
    );
  }
}
