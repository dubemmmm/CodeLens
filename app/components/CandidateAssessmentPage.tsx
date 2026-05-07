"use client";

import { useEffect, useMemo, useState } from "react";
import { AssessmentWorkspace } from "@/app/components/AssessmentWorkspace";
import type { AssessmentSession } from "@/app/lib/assessmentSessions";

type Props = {
  initialSession: AssessmentSession;
};

export function CandidateAssessmentPage({ initialSession }: Props) {
  const [session, setSession] = useState(initialSession);
  const [pendingAction, setPendingAction] = useState<"start" | "submit" | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Start as null — `Date.now()` differs between server render and client
  // hydration, which causes a hydration mismatch on the time-left badge.
  // We populate it on the first effect tick (client-only) and keep updating.
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    if (session.status !== "in_progress") return;
    setNow(Date.now());
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [session.status]);

  const remainingMs = useMemo(() => {
    if (
      now === null ||
      session.status !== "in_progress" ||
      !session.startedAt ||
      !session.timeLimitMinutes
    ) {
      return null;
    }
    const endsAt =
      new Date(session.startedAt).getTime() + session.timeLimitMinutes * 60 * 1000;
    return Math.max(0, endsAt - now);
  }, [now, session.startedAt, session.status, session.timeLimitMinutes]);

  const workspaceRepo = useMemo(
    () => ({
      owner: session.repo.owner,
      name: session.repo.name,
      ref: session.repo.ref,
    }),
    [session.repo.name, session.repo.owner, session.repo.ref]
  );

  async function startAssessment() {
    if (!session.shareToken || pendingAction) return;
    setPendingAction("start");
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${session.shareToken}/start`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      setSession(data.session as AssessmentSession);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start assessment");
    } finally {
      setPendingAction(null);
    }
  }

  async function submitAssessment() {
    if (!session.shareToken || pendingAction || session.status === "submitted") return;
    setPendingAction("submit");
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${session.shareToken}/submit`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      setSession(data.session as AssessmentSession);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit assessment");
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-neutral-950 text-neutral-100">
      <header className="border-b border-neutral-800 bg-neutral-900 px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-neutral-100">Technical Assessment</div>
            <div className="text-xs text-neutral-500">
              {session.repo.owner}/{session.repo.name} @ {session.repo.ref}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge label={`Status: ${labelForStatus(session.status)}`} />
            <Badge label={`Time Limit: ${session.timeLimitMinutes ?? "—"} min`} />
            <Badge label={`Token Budget: ${session.tokenBudget ?? "—"}`} />
            {session.status === "in_progress" && (
              <Badge label={`Time Left: ${formatRemaining(remainingMs)}`} tone="blue" />
            )}
            {session.status === "submitted" && (
              <button
                type="button"
                disabled
                className="rounded bg-neutral-800 px-3 py-1.5 font-medium text-neutral-400"
              >
                Submitted
              </button>
            )}
            {session.status === "in_progress" && (
              <button
                type="button"
                onClick={() => void submitAssessment()}
                disabled={pendingAction === "submit"}
                className="rounded bg-red-600 px-3 py-1.5 font-medium text-white hover:bg-red-500 disabled:opacity-50"
              >
                {pendingAction === "submit" ? "Submitting…" : "Submit"}
              </button>
            )}
          </div>
        </div>
      </header>

      {error && (
        <div className="border-b border-red-900/50 bg-red-950/40 px-6 py-2 text-sm text-red-300">
          {error}
        </div>
      )}
      {!error && session.workspace.error && (
        <div className="border-b border-red-900/50 bg-red-950/40 px-6 py-2 text-sm text-red-300">
          {session.workspace.error}
        </div>
      )}

      <section className="border-b border-neutral-800 bg-neutral-900/50 px-6 py-5">
        <div className="mx-auto max-w-5xl">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-500">
            Problem Brief
          </div>
          <div className="rounded-xl border border-neutral-800 bg-neutral-900/80 p-4">
            <pre className="whitespace-pre-wrap font-sans text-sm leading-6 text-neutral-200">
              {session.problemBrief}
            </pre>
          </div>
          {session.status === "pending" && (
            <div className="mt-4 flex items-center justify-between gap-3">
              <div className="text-sm text-neutral-400">
                The timer starts when you begin. Your editor will lock after submission.
              </div>
              <button
                type="button"
                onClick={() => void startAssessment()}
                disabled={pendingAction === "start"}
                className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
              >
                {pendingAction === "start" ? "Starting…" : "Start Assessment"}
              </button>
            </div>
          )}
          {session.status === "submitted" && (
            <div className="mt-4 text-sm text-amber-300">
              Assessment submitted. The workspace is now read-only.
            </div>
          )}
        </div>
      </section>

      {(session.status === "in_progress" || session.status === "submitted") &&
        session.workspace.status === "ready" && (
        <div className="min-h-0 flex-1">
          <AssessmentWorkspace
            sessionId={session.id}
            repo={workspaceRepo}
            readOnly={session.status === "submitted"}
            chatDisabledReason={session.status === "submitted" ? "Assessment submitted" : null}
          />
        </div>
      )}

      {(session.status === "in_progress" || session.status === "submitted") &&
        session.workspace.status !== "ready" && (
        <div className="px-6 py-8 text-sm text-neutral-400">
          {session.workspace.status === "provisioning"
            ? "Preparing workspace…"
            : "Workspace is not ready."}
        </div>
      )}
    </div>
  );
}

function Badge({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "neutral" | "blue";
}) {
  return (
    <span
      className={`rounded border px-2 py-1 ${
        tone === "blue"
          ? "border-blue-900 bg-blue-950/60 text-blue-300"
          : "border-neutral-800 bg-neutral-950/80 text-neutral-300"
      }`}
    >
      {label}
    </span>
  );
}

function labelForStatus(status: AssessmentSession["status"]) {
  switch (status) {
    case "pending":
      return "Pending";
    case "in_progress":
      return "In Progress";
    case "submitted":
      return "Submitted";
    default:
      return "Ad Hoc";
  }
}

function formatRemaining(remainingMs: number | null) {
  if (remainingMs === null) return "—";
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
