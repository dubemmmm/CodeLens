"use client";

import { useEffect, useRef, useState } from "react";

type Message = { role: "user" | "assistant"; content: string };

type Props = {
  sessionId: string;
  repo: { owner: string; name: string; ref: string } | null;
  context: { path: string; content: string } | null;
  disabledReason?: string | null;
};

export function ChatPanel({ sessionId, repo, context, disabledReason = null }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const disabled = Boolean(disabledReason);

  useEffect(() => {
    const el = scrollerRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  async function send() {
    const trimmed = input.trim();
    if (!trimmed || !repo || streaming || disabled) return;
    setError(null);

    const userMsg: Message = { role: "user", content: trimmed };
    const history = [...messages, userMsg];
    setMessages([...history, { role: "assistant", content: "" }]);
    setInput("");
    setStreaming(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          repo,
          messages: history,
          context,
        }),
      });

      if (!res.ok || !res.body) {
        const text = await res.text().catch(() => "");
        let parsed: { error?: string } | null = null;
        try {
          parsed = JSON.parse(text);
        } catch {}
        throw new Error(parsed?.error ?? text ?? `HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let assistantText = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          let evt: { type: string; delta?: string; message?: string };
          try {
            evt = JSON.parse(line);
          } catch {
            continue;
          }
          if (evt.type === "text" && typeof evt.delta === "string") {
            assistantText += evt.delta;
            setMessages((prev) => {
              const next = prev.slice();
              next[next.length - 1] = { role: "assistant", content: assistantText };
              return next;
            });
          } else if (evt.type === "error") {
            throw new Error(evt.message ?? "Stream error");
          }
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Request failed";
      setError(msg);
      setMessages((prev) => {
        if (prev.length && prev[prev.length - 1].role === "assistant" && prev[prev.length - 1].content === "") {
          return prev.slice(0, -1);
        }
        return prev;
      });
    } finally {
      setStreaming(false);
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      send();
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-neutral-950">
      <div className="flex items-center justify-between border-b border-neutral-800 bg-neutral-900 px-3 py-1.5 text-xs text-neutral-400">
        <span className="font-semibold text-neutral-200">AI Assistant</span>
        {context ? (
          <span className="truncate text-neutral-500" title={context.path}>
            ctx: {context.path}
          </span>
        ) : (
          <span className="text-neutral-600">no file context</span>
        )}
      </div>

      <div ref={scrollerRef} className="flex-1 min-h-0 overflow-y-auto px-3 py-3 text-sm">
        {messages.length === 0 && (
          <div className="text-xs text-neutral-500">
            Ask about the code. Your messages and the AI&apos;s responses are logged.
          </div>
        )}
        <div className="space-y-4">
          {messages.map((m, i) => (
            <MessageView
              key={i}
              message={m}
              placeholder={streaming && i === messages.length - 1 && !m.content}
            />
          ))}
        </div>
        {error && (
          <div className="mt-3 rounded border border-red-900/50 bg-red-950/40 px-2 py-1.5 text-xs text-red-300">
            {error}
          </div>
        )}
        {disabledReason && (
          <div className="mt-3 rounded border border-amber-900/50 bg-amber-950/40 px-2 py-1.5 text-xs text-amber-300">
            {disabledReason}
          </div>
        )}
      </div>

      <div className="border-t border-neutral-800 bg-neutral-900 p-2">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={
            disabledReason
              ? disabledReason
              : repo
                ? "Ask about the code… (⌘/Ctrl+Enter to send)"
                : "Load a repo first"
          }
          disabled={!repo || streaming || disabled}
          rows={3}
          className="w-full resize-none rounded border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-sm outline-none focus:border-neutral-500 disabled:opacity-50"
        />
        <div className="mt-1 flex items-center justify-between">
          <span className="text-[10px] text-neutral-600">session {sessionId.slice(0, 8)}</span>
          <button
            type="button"
            onClick={send}
            disabled={!repo || streaming || !input.trim() || disabled}
            className="rounded bg-blue-600 px-3 py-1 text-sm font-medium hover:bg-blue-500 disabled:opacity-50"
          >
            {streaming ? "Thinking…" : "Send"}
          </button>
        </div>
      </div>
    </div>
  );
}

function MessageView({
  message,
  placeholder,
}: {
  message: Message;
  placeholder: boolean;
}) {
  const label = message.role === "user" ? "You" : "AI";
  return (
    <div>
      <div className="mb-1 text-[10px] uppercase tracking-wider text-neutral-500">{label}</div>
      <pre
        className={`whitespace-pre-wrap break-words font-sans text-sm ${
          message.role === "user" ? "text-neutral-100" : "text-neutral-300"
        }`}
      >
        {message.content || (placeholder ? "…" : "")}
      </pre>
    </div>
  );
}
