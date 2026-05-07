"use client";

import dynamic from "next/dynamic";
import type { OnMount } from "@monaco-editor/react";
import { useCallback, useMemo, useRef } from "react";
import type { AssessmentEvent } from "@/app/lib/events";

const Monaco = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center text-sm text-neutral-500">
      Loading editor…
    </div>
  ),
});

type Props = {
  path: string | null;
  value: string;
  readOnly?: boolean;
  onValueChange?: (value: string) => void;
  onEvent?: (event: AssessmentEvent) => void;
};

export function CodeEditor({
  path,
  value,
  readOnly = false,
  onValueChange,
  onEvent,
}: Props) {
  const language = useMemo(() => (path ? languageFromPath(path) : "plaintext"), [path]);
  const disposablesRef = useRef<Array<{ dispose: () => void }>>([]);

  const disposeListeners = useCallback(() => {
    for (const disposable of disposablesRef.current) disposable.dispose();
    disposablesRef.current = [];
  }, []);

  const handleMount = useCallback<OnMount>(
    (editor) => {
      disposeListeners();
      if (!path) return;

      disposablesRef.current = [
        editor.onDidChangeModelContent((event) => {
          onEvent?.({
            type: "file_edit",
            path,
            occurredAt: new Date().toISOString(),
            payload: {
              isFlush: event.isFlush,
              isUndoing: event.isUndoing,
              isRedoing: event.isRedoing,
              versionId: editor.getModel()?.getVersionId() ?? null,
              changes: event.changes.map((change) => ({
                rangeOffset: change.rangeOffset,
                rangeLength: change.rangeLength,
                text: change.text,
              })),
            },
          });
        }),
        editor.onDidChangeCursorPosition((event) => {
          onEvent?.({
            type: "cursor_moved",
            path,
            occurredAt: new Date().toISOString(),
            payload: {
              reason: event.reason,
              position: {
                lineNumber: event.position.lineNumber,
                column: event.position.column,
              },
              secondaryPositions: event.secondaryPositions.map((position) => ({
                lineNumber: position.lineNumber,
                column: position.column,
              })),
            },
          });
        }),
        editor.onDidScrollChange((event) => {
          onEvent?.({
            type: "editor_scrolled",
            path,
            occurredAt: new Date().toISOString(),
            payload: {
              scrollTop: event.scrollTop,
              scrollLeft: event.scrollLeft,
              scrollWidth: event.scrollWidth,
              scrollHeight: event.scrollHeight,
            },
          });
        }),
      ];
    },
    [disposeListeners, onEvent, path]
  );

  return (
    <Monaco
      height="100%"
      theme="vs-dark"
      path={path ?? undefined}
      language={language}
      value={value}
      onMount={handleMount}
      onChange={(next) => {
        if (typeof next === "string") onValueChange?.(next);
      }}
      options={{
        readOnly,
        minimap: { enabled: false },
        fontSize: 13,
        scrollBeyondLastLine: false,
        automaticLayout: true,
        wordWrap: "on",
      }}
    />
  );
}

function languageFromPath(path: string): string {
  const name = path.split("/").pop() ?? "";
  const ext = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
  const byName: Record<string, string> = {
    Dockerfile: "dockerfile",
    Makefile: "makefile",
  };
  if (byName[name]) return byName[name];
  const byExt: Record<string, string> = {
    ts: "typescript",
    tsx: "typescript",
    js: "javascript",
    jsx: "javascript",
    mjs: "javascript",
    cjs: "javascript",
    json: "json",
    md: "markdown",
    mdx: "markdown",
    py: "python",
    rb: "ruby",
    go: "go",
    rs: "rust",
    java: "java",
    kt: "kotlin",
    swift: "swift",
    c: "c",
    h: "c",
    cpp: "cpp",
    cc: "cpp",
    hpp: "cpp",
    cs: "csharp",
    php: "php",
    sh: "shell",
    bash: "shell",
    zsh: "shell",
    yml: "yaml",
    yaml: "yaml",
    toml: "ini",
    ini: "ini",
    html: "html",
    htm: "html",
    css: "css",
    scss: "scss",
    sass: "scss",
    less: "less",
    sql: "sql",
    xml: "xml",
    svg: "xml",
    graphql: "graphql",
    gql: "graphql",
    lock: "yaml",
  };
  return byExt[ext] ?? "plaintext";
}
