import type { AssessmentEvent } from "@/app/lib/events";
import { getSupabase } from "@/app/lib/supabase";

export async function insertSessionEvent(
  sessionId: string,
  event: AssessmentEvent
) {
  return insertSessionEvents(sessionId, [event]);
}

export async function insertSessionEvents(
  sessionId: string,
  events: AssessmentEvent[]
) {
  if (events.length === 0) return;
  const supabase = getSupabase();
  if (!supabase) return;

  const rows = events.map((event) => ({
    session_id: sessionId,
    occurred_at: event.occurredAt,
    event_type: event.type,
    path: event.path ?? null,
    payload: event.payload ?? {},
  }));

  const { error } = await supabase.from("events").insert(rows);
  if (error) {
    throw new Error(error.message);
  }
}
