// Workspace operations, now backed by a remote E2B sandbox instead of the
// local filesystem. The public surface (function names + return shapes) is
// unchanged — callers in /api/workspace/* and the chat agent don't need to
// change.
//
// `sessions.workspace_path` in the DB now stores the E2B sandboxId.

import { normalize } from "node:path";
import type { AssessmentSession } from "@/app/lib/assessmentSessions";
import type { FileContent, RepoTree, TreeNode } from "@/app/lib/github";
import {
  WORKSPACE_DIR,
  cloneRepoIntoSandbox,
  createSandboxForSession,
  getSandboxForSession,
  installAiClis,
  installRepoDependencies,
} from "@/app/lib/sandbox";

const TEXT_FILE_SIZE_LIMIT = 2 * 1024 * 1024;
const IGNORED_NAMES = new Set([
  ".git",
  ".next",
  "node_modules",
  "dist",
  "build",
  "coverage",
  ".turbo",
  "__pycache__",
  ".venv",
  ".pytest_cache",
]);

export type WorkspaceStatus = "not_ready" | "provisioning" | "ready" | "error";

/**
 * Create a fresh E2B sandbox for the session and clone the repo into it.
 * Returns the sandboxId, which callers persist in `sessions.workspace_path`.
 */
export async function provisionWorkspaceForSession(
  session: AssessmentSession
): Promise<string> {
  if (!session.repo.url) {
    throw new Error("Session is missing the source repo URL");
  }

  const timeLimitMinutes = session.timeLimitMinutes ?? 90;
  const timeoutMs = Math.min(
    (timeLimitMinutes + 15) * 60 * 1000,
    60 * 60 * 1000 // base-tier max is 1h; keep under it
  );

  const { sandbox, sandboxId } = await createSandboxForSession(session.id, {
    timeoutMs,
  });
  await cloneRepoIntoSandbox(sandbox, session.repo.url, session.repo.ref);
  // Install repo deps and AI CLIs in parallel — both are network-bound and
  // independent, and the candidate is on a loading screen until both finish.
  await Promise.all([installRepoDependencies(sandbox), installAiClis(sandbox)]);
  return sandboxId;
}

export async function getWorkspaceTree(
  sessionId: string,
  repo: { owner: string; name: string; ref: string }
): Promise<RepoTree> {
  const sandbox = await getSandboxForSessionById(sessionId);
  // Depth covers any realistic repo structure; E2B will walk that many levels.
  const entries = await sandbox.files.list(WORKSPACE_DIR, { depth: 50 });

  type Entry = {
    name: string;
    path: string; // relative to WORKSPACE_DIR, forward slashes, no leading "/"
    isFile: boolean;
    size: number;
  };

  const filtered: Entry[] = [];
  for (const e of entries) {
    const relPath = toRelative(e.path);
    if (!relPath) continue;
    if (isIgnored(relPath)) continue;
    filtered.push({
      name: e.name,
      path: relPath,
      isFile: String(e.type) === "file",
      size: Number(e.size ?? 0),
    });
  }

  const root = buildTreeFromEntries(filtered);
  return {
    owner: repo.owner,
    repo: repo.name,
    ref: repo.ref,
    truncated: false,
    root,
  };
}

export async function getWorkspaceFileContent(
  sessionId: string,
  relativePath: string
): Promise<FileContent> {
  const sandbox = await getSandboxForSessionById(sessionId);
  const normalized = normalizePath(relativePath);
  if (!normalized || normalized.startsWith("..")) {
    throw new Error("Path escapes workspace");
  }
  const fullPath = `${WORKSPACE_DIR}/${normalized}`;
  const info = await sandbox.files.getInfo(fullPath);
  const size = Number(info.size ?? 0);

  if (size > TEXT_FILE_SIZE_LIMIT) {
    const { stdout } = await sandbox.commands.run(
      `base64 -w0 ${shellQuote(fullPath)}`,
      { timeoutMs: 30_000 }
    );
    return {
      path: normalized,
      size,
      encoding: "base64",
      content: stdout.trim(),
    };
  }

  // Read as text first; if the content looks binary (null bytes), re-fetch
  // base64 via the shell to avoid UTF-8 decode corruption.
  const text = await sandbox.files.read(fullPath);
  if (containsNullBytes(text)) {
    const { stdout } = await sandbox.commands.run(
      `base64 -w0 ${shellQuote(fullPath)}`,
      { timeoutMs: 30_000 }
    );
    return {
      path: normalized,
      size,
      encoding: "base64",
      content: stdout.trim(),
    };
  }
  return {
    path: normalized,
    size,
    encoding: "utf-8",
    content: text,
  };
}

export async function writeWorkspaceFileContent(
  sessionId: string,
  relativePath: string,
  content: string
): Promise<FileContent> {
  const sandbox = await getSandboxForSessionById(sessionId);
  const normalized = normalizePath(relativePath);
  if (!normalized || normalized.startsWith("..")) {
    throw new Error("Path escapes workspace");
  }
  const fullPath = `${WORKSPACE_DIR}/${normalized}`;
  await sandbox.files.write(fullPath, content);
  const info = await sandbox.files.getInfo(fullPath);
  return {
    path: normalized,
    size: Number(info.size ?? content.length),
    encoding: "utf-8",
    content,
  };
}

export async function searchWorkspace(
  sessionId: string,
  query: string
): Promise<Array<{ path: string; line: number; text: string }>> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const sandbox = await getSandboxForSessionById(sessionId);
  const { stdout, exitCode } = await sandbox.commands.run(
    [
      "rg",
      "-n",
      "--no-heading",
      "--color",
      "never",
      "--glob",
      "'!.git'",
      "--glob",
      "'!node_modules'",
      "--glob",
      "'!.next'",
      shellQuote(trimmed),
      WORKSPACE_DIR,
    ].join(" "),
    { timeoutMs: 30_000 }
  );

  // rg exits 1 when there are no matches.
  if (exitCode !== 0 && exitCode !== 1) return [];

  const prefix = `${WORKSPACE_DIR}/`;
  return stdout
    .split("\n")
    .filter(Boolean)
    .slice(0, 100)
    .map((line) => {
      const match = line.match(/^(.*?):(\d+):(.*)$/);
      if (!match) return null;
      const absPath = match[1];
      const rel = absPath.startsWith(prefix) ? absPath.slice(prefix.length) : absPath;
      return {
        path: normalizePath(rel),
        line: Number(match[2]),
        text: match[3],
      };
    })
    .filter((v): v is { path: string; line: number; text: string } => Boolean(v));
}

export async function runWorkspaceCommand(
  sessionId: string,
  command: string
): Promise<{
  command: string;
  exitCode: number;
  stdout: string;
  stderr: string;
}> {
  const sandbox = await getSandboxForSessionById(sessionId);
  try {
    const result = await sandbox.commands.run(command, {
      cwd: WORKSPACE_DIR,
      timeoutMs: 120_000,
    });
    return {
      command,
      exitCode: result.exitCode,
      stdout: result.stdout,
      stderr: result.stderr,
    };
  } catch (err) {
    return {
      command,
      exitCode: 1,
      stdout: "",
      stderr: err instanceof Error ? err.message : String(err),
    };
  }
}

// ---------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------

async function getSandboxForSessionById(sessionId: string) {
  const sandboxId = await lookupSandboxId(sessionId);
  if (!sandboxId) {
    throw new Error("Workspace is not ready");
  }
  return getSandboxForSession(sessionId, sandboxId);
}

async function lookupSandboxId(sessionId: string): Promise<string | null> {
  // Avoid a circular import at module load; resolve lazily.
  const mod = await import("@/app/lib/assessmentSessions");
  const session = await mod.getAssessmentSessionById(sessionId);
  if (!session) return null;
  if (session.workspace.status !== "ready") return null;
  return session.workspace.path ?? null;
}

function toRelative(absPath: string): string {
  const prefix = `${WORKSPACE_DIR}/`;
  if (absPath === WORKSPACE_DIR) return "";
  if (absPath.startsWith(prefix)) return absPath.slice(prefix.length);
  return absPath.replace(/^\/+/, "");
}

function isIgnored(relPath: string): boolean {
  if (!relPath) return false;
  for (const segment of relPath.split("/")) {
    if (IGNORED_NAMES.has(segment)) return true;
  }
  return false;
}

function normalizePath(path: string): string {
  return normalize(path).replaceAll("\\", "/").replace(/^\.\/+/, "").replace(/^\/+/, "");
}

function containsNullBytes(text: string): boolean {
  const sample = text.length > 8000 ? text.slice(0, 8000) : text;
  return sample.includes("\u0000");
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function buildTreeFromEntries(
  entries: Array<{ name: string; path: string; isFile: boolean; size: number }>
): TreeNode {
  const rootChildren: TreeNode[] = [];
  const dirMap = new Map<string, TreeNode>();
  dirMap.set("", {
    name: "",
    path: "",
    type: "dir",
    children: rootChildren,
  });

  const sorted = entries.slice().sort((a, b) => a.path.localeCompare(b.path));
  for (const entry of sorted) {
    const parentPath = entry.path.includes("/")
      ? entry.path.slice(0, entry.path.lastIndexOf("/"))
      : "";
    const parent = ensureDir(parentPath, dirMap, rootChildren);
    if (entry.isFile) {
      parent.children!.push({
        name: entry.name,
        path: entry.path,
        type: "file",
        size: entry.size,
      });
    } else {
      const existing = dirMap.get(entry.path);
      if (!existing) {
        const dir: TreeNode = {
          name: entry.name,
          path: entry.path,
          type: "dir",
          children: [],
        };
        dirMap.set(entry.path, dir);
        parent.children!.push(dir);
      }
    }
  }

  sortChildrenRecursive(dirMap.get("")!);
  return dirMap.get("")!;
}

function ensureDir(
  dirPath: string,
  dirMap: Map<string, TreeNode>,
  rootChildren: TreeNode[]
): TreeNode {
  if (dirPath === "") return dirMap.get("")!;
  const existing = dirMap.get(dirPath);
  if (existing) return existing;
  const parentPath = dirPath.includes("/")
    ? dirPath.slice(0, dirPath.lastIndexOf("/"))
    : "";
  const name = dirPath.includes("/")
    ? dirPath.slice(dirPath.lastIndexOf("/") + 1)
    : dirPath;
  const parent = ensureDir(parentPath, dirMap, rootChildren);
  const dir: TreeNode = {
    name,
    path: dirPath,
    type: "dir",
    children: [],
  };
  dirMap.set(dirPath, dir);
  parent.children!.push(dir);
  return dir;
}

function sortChildrenRecursive(node: TreeNode) {
  if (!node.children) return;
  node.children.sort((a, b) => {
    if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  for (const c of node.children) sortChildrenRecursive(c);
}
