import { NextResponse } from "next/server";
import { GitHubError, getRepoTree, parseGitHubUrl } from "@/app/lib/github";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: { url?: string; owner?: string; repo?: string; ref?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const coords =
    body.owner && body.repo
      ? { owner: body.owner, repo: body.repo, ref: body.ref }
      : parseGitHubUrl(body.url ?? "");
  if (!coords) {
    return NextResponse.json(
      { error: "Provide a GitHub URL or owner/repo coordinates" },
      { status: 400 }
    );
  }

  try {
    const tree = await getRepoTree(coords);
    return NextResponse.json(tree);
  } catch (err) {
    if (err instanceof GitHubError) {
      const status = err.status === 404 ? 404 : err.status === 403 ? 403 : 502;
      return NextResponse.json({ error: err.message }, { status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unknown error" },
      { status: 500 }
    );
  }
}
