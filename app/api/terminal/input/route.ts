import { NextResponse } from "next/server";
import { ensureTerminalSession, writeTerminalInput } from "@/app/lib/terminalManager";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: { sessionId?: string; data?: string };
  try {
    body = (await req.json()) as { sessionId?: string; data?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.sessionId || typeof body.data !== "string") {
    return NextResponse.json({ error: "Missing sessionId or data" }, { status: 400 });
  }

  try {
    await ensureTerminalSession(body.sessionId);
    await writeTerminalInput(body.sessionId, body.data);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to write terminal input" },
      { status: 409 }
    );
  }
}
