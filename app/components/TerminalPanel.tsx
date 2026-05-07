"use client";

import { useEffect, useRef, useState } from "react";
import "xterm/css/xterm.css";
import { Terminal } from "xterm";
import { FitAddon } from "xterm-addon-fit";

type Props = {
  sessionId: string;
  readOnly?: boolean;
};

export function TerminalPanel({ sessionId, readOnly = false }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const [status, setStatus] = useState<"connecting" | "ready" | "error">("connecting");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const terminal = new Terminal({
      cursorBlink: true,
      // xterm needs a real installed monospace font — CSS variables don't
      // resolve here, and Geist Mono's glyph metrics make xterm overshoot
      // the per-cell width. Stick to system monospace fonts.
      fontFamily:
        '"SF Mono", "Menlo", "Monaco", "Cascadia Mono", "Consolas", "Liberation Mono", monospace',
      fontSize: 13,
      lineHeight: 1.0,
      letterSpacing: 0,
      scrollback: 3000,
      // Tell apps that we render true-colour and unicode width correctly.
      // Codex/claude TUI rendering breaks without this.
      allowProposedApi: true,
      theme: {
        background: "#0a0a0a",
        foreground: "#ededed",
      },
      disableStdin: readOnly,
    });
    const fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);

    terminalRef.current = terminal;
    fitAddonRef.current = fitAddon;

    let opened = false;
    const openIfReady = () => {
      if (opened) return;
      const el = containerRef.current;
      if (!el || el.clientWidth === 0 || el.clientHeight === 0) return;
      opened = true;
      terminal.open(el);
    };

    const sendResize = async () => {
      const cols = terminal.cols;
      const rows = terminal.rows;
      try {
        await fetch("/api/terminal/resize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId, cols, rows }),
        });
      } catch {}
    };

    // xterm's renderer is only safe to fit *after* the container has a
    // non-zero size AND the renderer has initialized on the next paint.
    // Both must hold or fitAddon.fit() crashes with "Cannot read properties
    // of undefined (reading 'dimensions')".
    let didInitialFit = false;
    const safeFit = () => {
      const el = containerRef.current;
      if (!el) return;
      if (el.clientWidth === 0 || el.clientHeight === 0) return;
      try {
        fitAddon.fit();
      } catch (err) {
        console.warn("[terminal] fit skipped:", err);
      }
    };
    const tryInitialFit = () => {
      if (didInitialFit) return;
      openIfReady();
      if (!opened) return;
      didInitialFit = true;
      safeFit();
      terminal.focus();
      void sendResize();
    };
    // Try once on next frame; if the container isn't laid out yet, the
    // ResizeObserver below will retry as soon as it has dimensions.
    const fitRaf = requestAnimationFrame(tryInitialFit);

    const dataDisposable = terminal.onData((data) => {
      if (readOnly) return;
      void (async () => {
        try {
          const res = await fetch("/api/terminal/input", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId, data }),
          });
          if (!res.ok) {
            const body = await res.text().catch(() => "");
            console.error("[terminal] input POST failed:", res.status, body);
          }
        } catch (err) {
          console.error("[terminal] input POST threw:", err);
        }
      })();
    });

    const source = new EventSource(
      `/api/terminal/stream?${new URLSearchParams({ sessionId }).toString()}`
    );
    source.addEventListener("ready", () => {
      setStatus("ready");
      setError(null);
    });
    source.addEventListener("output", (event) => {
      const data = JSON.parse((event as MessageEvent).data) as { data?: string };
      if (data.data) {
        terminal.write(data.data);
      }
    });
    source.onerror = () => {
      setStatus("error");
      setError("Terminal connection lost");
    };

    const resizeObserver = new ResizeObserver(() => {
      // Either runs the initial fit (if it hasn't happened yet) or just
      // re-fits on subsequent layout changes.
      if (!didInitialFit) {
        tryInitialFit();
        return;
      }
      safeFit();
      void sendResize();
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      cancelAnimationFrame(fitRaf);
      resizeObserver.disconnect();
      source.close();
      dataDisposable.dispose();
      terminal.dispose();
      terminalRef.current = null;
      fitAddonRef.current = null;
    };
  }, [readOnly, sessionId]);

  return (
    <div className="flex h-full min-h-0 flex-col border-t border-neutral-800 bg-neutral-950">
      <div className="flex items-center justify-between border-b border-neutral-800 bg-neutral-900 px-3 py-1.5 text-xs text-neutral-400">
        <span className="font-semibold text-neutral-200">Terminal</span>
        <span>
          {status === "connecting" ? "connecting…" : status === "ready" ? "ready" : "error"}
        </span>
      </div>
      {error && (
        <div className="border-b border-red-900/50 bg-red-950/40 px-3 py-1.5 text-xs text-red-300">
          {error}
        </div>
      )}
      <div
        ref={containerRef}
        onClick={() => terminalRef.current?.focus()}
        className="min-h-0 flex-1 px-2 py-2"
      />
    </div>
  );
}
