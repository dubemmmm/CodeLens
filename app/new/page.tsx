"use client";

import { useState } from "react";
import { CodeLensNav } from "@/app/components/CodeLensNav";

type CreatedAssessment = {
  shareUrl: string;
  session: {
    shareToken: string | null;
    repo: { owner: string; name: string; ref: string };
    timeLimitMinutes: number | null;
    tokenBudget: number | null;
  };
};

export default function NewAssessmentPage() {
  const [githubUrl, setGithubUrl] = useState("https://github.com/dubemmmm/technical-assessment");
  const [problemBrief, setProblemBrief] = useState(
    "Investigate the repo, identify one concrete performance or developer-experience issue, and improve it."
  );
  const [timeLimitMinutes, setTimeLimitMinutes] = useState("90");
  const [tokenBudget, setTokenBudget] = useState("50000");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedAssessment | null>(null);

  async function createAssessment() {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/assessments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          githubUrl,
          problemBrief,
          timeLimitMinutes: Number(timeLimitMinutes),
          tokenBudget: Number(tokenBudget),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      setCreated(data as CreatedAssessment);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create assessment");
      setCreated(null);
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="min-h-screen bg-bg text-ink">
      <CodeLensNav variant="app" />

      <div className="mx-auto max-w-5xl px-6 py-10">
        <div className="mb-10">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">
            Assessor
          </div>
          <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-tight text-ink">
            Create an <span className="serif">assessment session.</span>
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-muted">
            Paste the GitHub repo, define the candidate brief, set time and token limits.
            We&apos;ll generate a unique session link with a fresh sandbox, AI tooling, and
            full telemetry wired up.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="rounded-2xl border border-line bg-paper p-6 shadow-[0_1px_2px_rgba(20,15,10,0.04)]">
            <div className="space-y-5">
              <Field label="GitHub Repo URL">
                <input
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  className="w-full rounded-lg border border-line bg-bg-2 px-3 py-2 text-sm text-ink outline-none focus:border-ink-3"
                  placeholder="https://github.com/owner/repo"
                />
              </Field>

              <Field label="Problem Brief">
                <textarea
                  value={problemBrief}
                  onChange={(e) => setProblemBrief(e.target.value)}
                  rows={10}
                  className="w-full rounded-lg border border-line bg-bg-2 px-3 py-2 text-sm leading-6 text-ink outline-none focus:border-ink-3"
                />
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Time limit (min)">
                  <input
                    value={timeLimitMinutes}
                    onChange={(e) => setTimeLimitMinutes(e.target.value)}
                    inputMode="numeric"
                    className="w-full rounded-lg border border-line bg-bg-2 px-3 py-2 text-sm text-ink outline-none focus:border-ink-3"
                  />
                </Field>

                <Field label="Token budget">
                  <input
                    value={tokenBudget}
                    onChange={(e) => setTokenBudget(e.target.value)}
                    inputMode="numeric"
                    className="w-full rounded-lg border border-line bg-bg-2 px-3 py-2 text-sm text-ink outline-none focus:border-ink-3"
                  />
                </Field>
              </div>

              {error && (
                <div className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
                  {error}
                </div>
              )}

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => void createAssessment()}
                  disabled={creating}
                  className="rounded-lg bg-ink px-4 py-2 text-sm font-medium text-paper hover:bg-ink-2 disabled:opacity-50"
                >
                  {creating ? "Creating…" : "Generate session link →"}
                </button>
                <span className="mono text-xs text-muted">
                  no credit card · sandbox spins up on first start
                </span>
              </div>
            </div>
          </section>

          <aside className="space-y-4">
            <div className="rounded-2xl border border-line bg-paper p-6">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">
                What this gives you
              </div>
              <ul className="mt-4 space-y-3 text-sm leading-6 text-ink-2">
                <li>• One candidate session tied to one repo, brief, timer, and budget.</li>
                <li>• Per-keystroke editor telemetry, terminal replay, AI tool capture.</li>
                <li>• Auto-graded tests + Agentic Coding Score on submit.</li>
              </ul>
            </div>

            {created && (
              <div className="rounded-2xl border border-brand bg-brand-soft p-5">
                <div className="text-xs font-semibold uppercase tracking-wider text-ink-2">
                  Session ready
                </div>
                <div className="mt-3 mono text-sm text-ink">
                  {created.session.repo.owner}/{created.session.repo.name} @{" "}
                  {created.session.repo.ref}
                </div>
                <a
                  href={created.shareUrl}
                  className="mt-3 block break-all text-sm font-medium text-ink underline underline-offset-2 hover:text-ink-2"
                >
                  {created.shareUrl}
                </a>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-ink-3">
                  <span>{created.session.timeLimitMinutes} min</span>
                  <span>{created.session.tokenBudget?.toLocaleString()} tokens</span>
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
        {label}
      </div>
      {children}
    </label>
  );
}
