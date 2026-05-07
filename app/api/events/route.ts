import { NextResponse } from "next/server";
import type { AssessmentEvent } from "@/app/lib/events";
import { getSupabase } from "@/app/lib/supabase";

export const runtime = "nodejs";

type RepoRef = { owner: string; name: string; ref: string };

type Body = {
  sessionId?: string;
  repo?: RepoRef;
  events?: AssessmentEvent[];
};

export async function POST(req: Request) {
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (
    !body.sessionId ||
    !body.repo?.owner ||
    !body.repo?.name ||
    !body.repo?.ref ||
    !Array.isArray(body.events)
  ) {
    return NextResponse.json(
      { error: "Missing sessionId, repo, or events array" },
      { status: 400 }
    );
  }

  if (body.events.length === 0) {
    return NextResponse.json({ ok: true, inserted: 0 });
  }

  const supabase = getSupabase();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured for event logging" },
      { status: 503 }
    );
  }

  const { error: sessionError } = await supabase.from("sessions").upsert(
    {
      id: body.sessionId,
      repo_owner: body.repo.owner,
      repo_name: body.repo.name,
      repo_ref: body.repo.ref,
    },
    { onConflict: "id" }
  );
  if (sessionError) {
    console.error("[events] session upsert failed:", sessionError.message);
    return NextResponse.json(
      { error: "Failed to upsert session for events" },
      { status: 500 }
    );
  }

  const rows = body.events.map((event) => ({
    session_id: body.sessionId,
    occurred_at: event.occurredAt,
    event_type: event.type,
    path: event.path ?? null,
    payload: event.payload ?? {},
  }));

  const { error } = await supabase.from("events").insert(rows);
  if (error) {
    console.error("[events] insert failed:", error.message);
    return NextResponse.json({ error: "Failed to insert events" }, { status: 500 });
  }

  return NextResponse.json({ ok: true, inserted: rows.length });
}
