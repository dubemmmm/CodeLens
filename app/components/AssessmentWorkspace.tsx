"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChatPanel } from "@/app/components/ChatPanel";
import { CodeEditor } from "@/app/components/CodeEditor";
import { FileTree } from "@/app/components/FileTree";
import type { AssessmentEvent } from "@/app/lib/events";
import type { FileContent, RepoTree } from "@/app/lib/github";

// xterm references `self` at module load, so this must be client-only.
const TerminalPanel = dynamic(
  () => import("@/app/components/TerminalPanel").then((m) => m.TerminalPanel),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center border-t border-neutral-800 bg-neutral-950 text-xs text-neutral-500">
        Loading terminal…
      </div>
    ),
  }
);

const MAX_CONTEXT_CHARS = 200_000;
const EVENT_FLUSH_INTERVAL_MS = 10_000;

type RepoRef = { owner: string; name: string; ref: string };
type FileStatus = { status: "loading" } | { status: "error"; message: string };
type SaveState = "idle" | "saving" | "error";

type Props = {
  sessionId: string;
  repo: RepoRef;
  readOnly?: boolean;
  chatDisabledReason?: string | null;
};

export function AssessmentWorkspace({
  sessionId,
  repo,
  readOnly = false,
  chatDisabledReason = null,
}: Props) {
  const [loadingRepo, setLoadingRepo] = useState(false);
  const [repoError, setRepoError] = useState<string | null>(null);
  const [tree, setTree] = useState<RepoTree | null>(null);
  const [filesByPath, setFilesByPath] = useState<Record<string, FileContent>>({});
  const [fileStatusByPath, setFileStatusByPath] = useState<Record<string, FileStatus>>({});
  const [saveStateByPath, setSaveStateByPath] = useState<Record<string, SaveState>>({});
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [currentPath, setCurrentPath] = useState<string | null>(null);
  const filesByPathRef = useRef(filesByPath);
  const openTabsRef = useRef(openTabs);
  const sessionIdRef = useRef(sessionId);
  const repoRef = useRef(repo);
  const eventQueueRef = useRef<AssessmentEvent[]>([]);
  const flushInFlightRef = useRef(false);
  const activePathRef = useRef<string | null>(null);
  const activePathStartedAtRef = useRef<number | null>(null);
  const saveTimeoutsRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    filesByPathRef.current = filesByPath;
  }, [filesByPath]);

  useEffect(() => {
    openTabsRef.current = openTabs;
  }, [openTabs]);

  useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);

  useEffect(() => {
    repoRef.current = repo;
  }, [repo]);

  const enqueueEvent = useCallback((event: AssessmentEvent) => {
    eventQueueRef.current.push(event);
  }, []);

  const closeActiveFileTime = useCallback(
    (now = Date.now()) => {
      const activePath = activePathRef.current;
      const startedAt = activePathStartedAtRef.current;
      if (!activePath || startedAt === null || now <= startedAt) return;

      enqueueEvent({
        type: "file_time",
        path: activePath,
        occurredAt: new Date(now).toISOString(),
        payload: { durationMs: now - startedAt },
      });
      activePathStartedAtRef.current = now;
    },
    [enqueueEvent]
  );

  const flushEvents = useCallback(
    async (options?: { keepalive?: boolean; useBeacon?: boolean }) => {
      if (eventQueueRef.current.length === 0 || flushInFlightRef.current) return;

      const batch = eventQueueRef.current;
      eventQueueRef.current = [];
      const payload = JSON.stringify({
        sessionId: sessionIdRef.current,
        repo: repoRef.current,
        events: batch,
      });

      if (options?.useBeacon && typeof navigator !== "undefined" && navigator.sendBeacon) {
        const ok = navigator.sendBeacon(
          "/api/events",
          new Blob([payload], { type: "application/json" })
        );
        if (!ok) {
          eventQueueRef.current = [...batch, ...eventQueueRef.current];
        }
        return;
      }

      flushInFlightRef.current = true;
      try {
        const res = await fetch("/api/events", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload,
          keepalive: options?.keepalive,
        });
        if (!res.ok) {
          const body = await res.text().catch(() => "");
          throw new Error(body || `HTTP ${res.status}`);
        }
      } catch (err) {
        console.error("[events] flush failed:", err);
        eventQueueRef.current = [...batch, ...eventQueueRef.current];
      } finally {
        flushInFlightRef.current = false;
      }
    },
    []
  );

  const loadRepo = useCallback(async () => {
    setLoadingRepo(true);
    setRepoError(null);
    try {
      const params = new URLSearchParams({ sessionId });
      const res = await fetch(`/api/workspace/tree?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);

      eventQueueRef.current = [];
      activePathRef.current = null;
      activePathStartedAtRef.current = null;
      setTree(data as RepoTree);
      setFilesByPath({});
      setFileStatusByPath({});
      setSaveStateByPath({});
      setOpenTabs([]);
      setCurrentPath(null);
    } catch (err) {
      setRepoError(err instanceof Error ? err.message : "Failed to load repo");
      setTree(null);
      setFilesByPath({});
      setFileStatusByPath({});
      setSaveStateByPath({});
      setOpenTabs([]);
      setCurrentPath(null);
    } finally {
      setLoadingRepo(false);
    }
  }, [sessionId]);

  useEffect(() => {
    void loadRepo();
  }, [loadRepo]);

  const openFile = useCallback(
    async (path: string) => {
      if (!tree) return;
      const firstOpen = !openTabsRef.current.includes(path);
      if (firstOpen) {
        setOpenTabs((prev) => (prev.includes(path) ? prev : [...prev, path]));
        enqueueEvent({
          type: "file_opened",
          path,
          occurredAt: new Date().toISOString(),
          payload: { source: "tree" },
        });
      }

      setCurrentPath(path);
      setFileStatusByPath((prev) => {
        const next = { ...prev };
        delete next[path];
        return next;
      });

      if (filesByPathRef.current[path]) return;

      setFileStatusByPath((prev) => ({ ...prev, [path]: { status: "loading" } }));
      try {
        const params = new URLSearchParams({
          sessionId,
          path,
        });
        const res = await fetch(`/api/workspace/file?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
        setFilesByPath((prev) => ({ ...prev, [path]: data as FileContent }));
        setFileStatusByPath((prev) => {
          const next = { ...prev };
          delete next[path];
          return next;
        });
      } catch (err) {
        setFileStatusByPath((prev) => ({
          ...prev,
          [path]: {
            status: "error",
            message: err instanceof Error ? err.message : "Failed to load file",
          },
        }));
      }
    },
    [enqueueEvent, sessionId, tree]
  );

  const selectTab = useCallback((path: string) => {
    if (!openTabsRef.current.includes(path)) return;
    setCurrentPath(path);
  }, []);

  useEffect(() => {
    const now = Date.now();
    const previousPath = activePathRef.current;
    if (previousPath && previousPath !== currentPath) {
      closeActiveFileTime(now);
    }
    if (previousPath && currentPath && previousPath !== currentPath) {
      enqueueEvent({
        type: "tab_switched",
        path: currentPath,
        occurredAt: new Date(now).toISOString(),
        payload: {
          fromPath: previousPath,
          toPath: currentPath,
        },
      });
    }

    activePathRef.current = currentPath;
    activePathStartedAtRef.current = currentPath ? now : null;
  }, [closeActiveFileTime, currentPath, enqueueEvent]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      closeActiveFileTime(Date.now());
      void flushEvents();
    }, EVENT_FLUSH_INTERVAL_MS);
    const saveTimeouts = saveTimeoutsRef.current;

    const handlePageHide = () => {
      closeActiveFileTime(Date.now());
      void flushEvents({ keepalive: true, useBeacon: true });
    };

    window.addEventListener("pagehide", handlePageHide);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("pagehide", handlePageHide);
      for (const timeout of saveTimeouts.values()) {
        window.clearTimeout(timeout);
      }
      saveTimeouts.clear();
      handlePageHide();
    };
  }, [closeActiveFileTime, flushEvents]);

  const saveFile = useCallback(
    async (path: string, content: string) => {
      setSaveStateByPath((prev) => ({ ...prev, [path]: "saving" }));
      try {
        const res = await fetch("/api/workspace/file", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId, path, content }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
        setFilesByPath((prev) => ({ ...prev, [path]: data as FileContent }));
        setSaveStateByPath((prev) => ({ ...prev, [path]: "idle" }));
        enqueueEvent({
          type: "file_saved",
          path,
          occurredAt: new Date().toISOString(),
          payload: { size: content.length },
        });
      } catch (err) {
        console.error("[workspace] save failed:", err);
        setSaveStateByPath((prev) => ({ ...prev, [path]: "error" }));
      }
    },
    [enqueueEvent, sessionId]
  );

  const scheduleSave = useCallback(
    (path: string, content: string) => {
      if (readOnly) return;
      const existing = saveTimeoutsRef.current.get(path);
      if (existing) window.clearTimeout(existing);
      const timeout = window.setTimeout(() => {
        saveTimeoutsRef.current.delete(path);
        void saveFile(path, content);
      }, 750);
      saveTimeoutsRef.current.set(path, timeout);
    },
    [readOnly, saveFile]
  );

  const currentFile = currentPath ? filesByPath[currentPath] ?? null : null;
  const currentStatus = currentPath ? fileStatusByPath[currentPath] : undefined;

  const chatContext = useMemo(() => {
    if (!currentPath || !currentFile || currentFile.encoding !== "utf-8") return null;
    const content = currentFile.content;
    if (content.length <= MAX_CONTEXT_CHARS) {
      return { path: currentPath, content };
    }
    return {
      path: currentPath,
      content:
        content.slice(0, MAX_CONTEXT_CHARS) +
        `\n\n[… truncated ${content.length - MAX_CONTEXT_CHARS} chars …]`,
    };
  }, [currentFile, currentPath]);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-neutral-950 text-neutral-100">
      <header className="flex items-center justify-between gap-3 border-b border-neutral-800 bg-neutral-900 px-3 py-2">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-neutral-200">
            {repo.owner}/{repo.name}
          </div>
          <div className="truncate text-xs text-neutral-500">
            ref: {repo.ref}
            {currentPath && saveStateByPath[currentPath] === "saving" ? " • saving…" : ""}
            {currentPath && saveStateByPath[currentPath] === "error" ? " • save failed" : ""}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {readOnly && (
            <span className="rounded border border-amber-800 bg-amber-950/60 px-2 py-1 text-xs text-amber-300">
              Read-only
            </span>
          )}
          <button
            type="button"
            onClick={() => void loadRepo()}
            disabled={loadingRepo}
            className="rounded border border-neutral-700 px-3 py-1 text-xs text-neutral-300 hover:bg-neutral-800 disabled:opacity-50"
          >
            {loadingRepo ? "Loading…" : "Reload Repo"}
          </button>
        </div>
      </header>

      {repoError && (
        <div className="border-b border-red-900/50 bg-red-950/40 px-3 py-1.5 text-xs text-red-300">
          {repoError}
        </div>
      )}

      <main className="flex min-h-0 flex-1">
        <aside className="w-72 shrink-0 overflow-auto border-r border-neutral-800 bg-neutral-900 py-1">
          {tree ? (
            <FileTree root={tree.root} selectedPath={currentPath} onSelect={openFile} />
          ) : (
            <div className="p-3 text-xs text-neutral-500">
              {loadingRepo ? "Loading repository…" : "Repository unavailable."}
            </div>
          )}
        </aside>

        <section className="flex min-w-0 flex-1 flex-col">
          <EditorTabs openTabs={openTabs} currentPath={currentPath} onSelect={selectTab} />
          <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_240px]">
            <div className="min-h-0">
              <EditorPane
                path={currentPath}
                file={currentFile}
                status={currentStatus}
                readOnly={readOnly}
                onValueChange={(value) => {
                  if (!currentPath || !currentFile || currentFile.encoding !== "utf-8") return;
                  setFilesByPath((prev) => ({
                    ...prev,
                    [currentPath]: {
                      ...prev[currentPath],
                      content: value,
                    },
                  }));
                  scheduleSave(currentPath, value);
                }}
                onEvent={enqueueEvent}
              />
            </div>
            <TerminalPanel sessionId={sessionId} readOnly={readOnly} />
          </div>
        </section>

        <aside className="flex w-96 shrink-0 flex-col border-l border-neutral-800">
          <ChatPanel
            key={sessionId}
            sessionId={sessionId}
            repo={repo}
            context={chatContext}
            disabledReason={chatDisabledReason}
          />
        </aside>
      </main>
    </div>
  );
}

function EditorTabs({
  openTabs,
  currentPath,
  onSelect,
}: {
  openTabs: string[];
  currentPath: string | null;
  onSelect: (path: string) => void;
}) {
  if (openTabs.length === 0) {
    return (
      <div className="flex items-center border-b border-neutral-800 bg-neutral-900 px-3 py-1.5 text-xs text-neutral-400">
        No file selected
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1 overflow-x-auto border-b border-neutral-800 bg-neutral-900 px-2 py-1">
      {openTabs.map((path) => {
        const active = path === currentPath;
        return (
          <button
            key={path}
            type="button"
            onClick={() => onSelect(path)}
            className={`max-w-72 shrink-0 rounded px-3 py-1 text-left text-xs ${
              active
                ? "bg-neutral-800 text-neutral-100"
                : "text-neutral-400 hover:bg-neutral-800/70 hover:text-neutral-200"
            }`}
            title={path}
          >
            <span className="block truncate">{path.split("/").pop()}</span>
          </button>
        );
      })}
    </div>
  );
}

function EditorPane({
  path,
  file,
  status,
  readOnly,
  onValueChange,
  onEvent,
}: {
  path: string | null;
  file: FileContent | null;
  status?: FileStatus;
  readOnly: boolean;
  onValueChange: (value: string) => void;
  onEvent: (event: AssessmentEvent) => void;
}) {
  if (!path) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-neutral-500">
        Select a file from the tree.
      </div>
    );
  }
  if (status?.status === "loading") {
    return (
      <div className="flex h-full items-center justify-center text-sm text-neutral-500">
        Loading {path}…
      </div>
    );
  }
  if (status?.status === "error") {
    return (
      <div className="flex h-full items-center justify-center p-4 text-sm text-red-400">
        {status.message}
      </div>
    );
  }
  if (!file) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-neutral-500">
        Select a file from the tree.
      </div>
    );
  }
  if (file.encoding === "base64") {
    return (
      <div className="flex h-full items-center justify-center p-4 text-sm text-neutral-500">
        Binary file ({file.size.toLocaleString()} bytes) — preview unavailable.
      </div>
    );
  }
  return (
    <CodeEditor
      path={path}
      value={file.content}
      readOnly={readOnly}
      onValueChange={onValueChange}
      onEvent={onEvent}
    />
  );
}
