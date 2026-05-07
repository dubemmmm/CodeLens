import { ensureTerminalSession, subscribeToTerminal } from "@/app/lib/terminalManager";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const sessionId = url.searchParams.get("sessionId");

  if (!sessionId) {
    return new Response("Missing sessionId", { status: 400 });
  }

  try {
    await ensureTerminalSession(sessionId);
  } catch (err) {
    return new Response(err instanceof Error ? err.message : "Failed to start terminal", {
      status: 409,
    });
  }

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      };

      send("ready", { ok: true });
      unsubscribe = await subscribeToTerminal(sessionId, (data) => {
        try {
          send("output", { data });
        } catch (err) {
          console.error("[stream] send threw:", err);
        }
      });
    },
    cancel() {
      unsubscribe?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
    },
  });
}
