export type RepoCoords = { owner: string; repo: string; ref?: string };

export type TreeNode = {
  name: string;
  path: string;
  type: "file" | "dir";
  size?: number;
  children?: TreeNode[];
};

export type RepoTree = {
  owner: string;
  repo: string;
  ref: string;
  truncated: boolean;
  root: TreeNode;
};

export function parseGitHubUrl(input: string): RepoCoords | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const withProtocol = /^https?:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withProtocol);
  } catch {
    return null;
  }
  if (!/(^|\.)github\.com$/i.test(url.hostname)) return null;

  const parts = url.pathname.replace(/^\/+/, "").replace(/\/+$/, "").split("/");
  if (parts.length < 2) return null;

  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, "");
  if (!owner || !repo) return null;

  let ref: string | undefined;
  if (parts.length >= 4 && (parts[2] === "tree" || parts[2] === "blob")) {
    ref = parts.slice(3).join("/");
  }
  return { owner, repo, ref };
}

function ghHeaders(includeAuth: boolean): HeadersInit {
  const h: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "technical-assessment-platform",
  };
  if (includeAuth && process.env.GITHUB_TOKEN) {
    h.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return h;
}

async function ghRequest(path: string): Promise<Response> {
  const makeRequest = (includeAuth: boolean) =>
    fetch(`https://api.github.com${path}`, {
      headers: ghHeaders(includeAuth),
      cache: "no-store",
    });

  const res = await makeRequest(true);
  if (res.status !== 401 || !process.env.GITHUB_TOKEN) return res;

  console.warn(
    "[github] GITHUB_TOKEN was rejected by GitHub; retrying without auth for public access."
  );
  return makeRequest(false);
}

async function ghFetch<T>(path: string): Promise<T> {
  const res = await ghRequest(path);
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new GitHubError(res.status, `GitHub ${res.status}: ${body.slice(0, 200)}`);
  }
  return res.json() as Promise<T>;
}

export class GitHubError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "GitHubError";
  }
}

type RepoInfo = { default_branch: string; full_name: string };
type TreeItem = { path: string; type: "blob" | "tree"; size?: number };
type TreeResp = { tree: TreeItem[]; truncated: boolean };

export async function resolveRepoRef(
  coords: RepoCoords
): Promise<{ owner: string; repo: string; ref: string }> {
  const { owner, repo } = coords;
  let ref = coords.ref;
  if (!ref) {
    const info = await ghFetch<RepoInfo>(`/repos/${owner}/${repo}`);
    ref = info.default_branch;
  }
  return { owner, repo, ref };
}

export async function getRepoTree(coords: RepoCoords): Promise<RepoTree> {
  const { owner, repo, ref } = await resolveRepoRef(coords);

  const tree = await ghFetch<TreeResp>(
    `/repos/${owner}/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`
  );

  const root = buildTree(tree.tree);
  return { owner, repo, ref, truncated: tree.truncated, root };
}

function buildTree(items: TreeItem[]): TreeNode {
  const root: TreeNode = { name: "", path: "", type: "dir", children: [] };
  const dirMap = new Map<string, TreeNode>();
  dirMap.set("", root);

  const sorted = [...items].sort((a, b) => a.path.localeCompare(b.path));

  for (const item of sorted) {
    const segments = item.path.split("/");
    const name = segments.pop()!;
    const parentPath = segments.join("/");
    const parent = ensureDir(parentPath, dirMap);
    const node: TreeNode =
      item.type === "tree"
        ? { name, path: item.path, type: "dir", children: [] }
        : { name, path: item.path, type: "file", size: item.size };
    parent.children!.push(node);
    if (item.type === "tree") dirMap.set(item.path, node);
  }

  sortTree(root);
  return root;
}

function ensureDir(path: string, dirMap: Map<string, TreeNode>): TreeNode {
  if (dirMap.has(path)) return dirMap.get(path)!;
  const segments = path.split("/");
  const name = segments.pop()!;
  const parentPath = segments.join("/");
  const parent = ensureDir(parentPath, dirMap);
  const node: TreeNode = { name, path, type: "dir", children: [] };
  parent.children!.push(node);
  dirMap.set(path, node);
  return node;
}

function sortTree(node: TreeNode) {
  if (!node.children) return;
  node.children.sort((a, b) => {
    if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  for (const child of node.children) sortTree(child);
}

export type FileContent = {
  path: string;
  size: number;
  encoding: "utf-8" | "base64";
  content: string;
  truncated?: boolean;
};

type BlobResp = { content: string; encoding: string; size: number; sha: string };

export async function getFileContent(
  coords: RepoCoords & { ref: string },
  path: string
): Promise<FileContent> {
  const { owner, repo, ref } = coords;
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  const res = await ghRequest(
    `/repos/${owner}/${repo}/contents/${encoded}?ref=${encodeURIComponent(ref)}`
  );
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new GitHubError(res.status, `GitHub ${res.status}: ${body.slice(0, 200)}`);
  }
  const data = (await res.json()) as BlobResp | BlobResp[];
  if (Array.isArray(data)) throw new GitHubError(400, "Path is a directory");

  if (data.encoding === "base64" && data.content) {
    const buf = Buffer.from(data.content, "base64");
    if (isProbablyBinary(buf)) {
      return {
        path,
        size: data.size,
        encoding: "base64",
        content: buf.toString("base64"),
      };
    }
    return { path, size: data.size, encoding: "utf-8", content: buf.toString("utf-8") };
  }

  if (data.encoding === "none") {
    const blob = await ghFetch<BlobResp>(
      `/repos/${owner}/${repo}/git/blobs/${data.sha}`
    );
    const buf = Buffer.from(blob.content, "base64");
    if (isProbablyBinary(buf)) {
      return { path, size: blob.size, encoding: "base64", content: buf.toString("base64") };
    }
    return { path, size: blob.size, encoding: "utf-8", content: buf.toString("utf-8") };
  }

  return { path, size: data.size, encoding: "utf-8", content: data.content };
}

function isProbablyBinary(buf: Buffer): boolean {
  const len = Math.min(buf.length, 8000);
  for (let i = 0; i < len; i++) {
    const b = buf[i];
    if (b === 0) return true;
  }
  return false;
}
