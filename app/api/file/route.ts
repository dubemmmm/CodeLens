import { NextResponse } from "next/server";
import { GitHubError, getFileContent } from "@/app/lib/github";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const owner = url.searchParams.get("owner");
  const repo = url.searchParams.get("repo");
  const ref = url.searchParams.get("ref");
  const path = url.searchParams.get("path");

  if (!owner || !repo || !ref || !path) {
    return NextResponse.json(
      { error: "Missing owner, repo, ref, or path" },
      { status: 400 }
    );
  }

  try {
    const file = await getFileContent({ owner, repo, ref }, path);
    return NextResponse.json(file);
  } catch (err) {
    if (err instanceof GitHubError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unknown error" },
      { status: 500 }
    );
  }
}
