import Link from "next/link";
import { CodeLensNav } from "@/app/components/CodeLensNav";
import { listCompletedSessions } from "@/app/lib/reviewerDashboard";

export default async function ReviewerSessionsPage() {
  const sessions = await listCompletedSessions();

  return (
    <div className="min-h-screen bg-bg text-ink">
      <CodeLensNav variant="app" />

      <div className="mx-auto max-w-6xl px-6 py-10">
        <div className="mb-8">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">
            Reviewer
          </div>
          <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-tight text-ink">
            Completed <span className="serif">sessions.</span>
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-muted">
            Review submitted assessment sessions. Drill into the candidate&apos;s timeline,
            prompts, file activity, AI tool usage, and final diff.
          </p>
        </div>

        {sessions.length === 0 ? (
          <div className="rounded-2xl border border-line bg-paper p-10 text-center">
            <div className="mx-auto max-w-md">
              <div className="mono text-xs uppercase tracking-wider text-muted">
                No sessions yet
              </div>
              <p className="mt-3 text-sm leading-6 text-ink-2">
                Submitted assessment sessions will show up here. Create one to get started.
              </p>
              <Link
                href="/new"
                className="mt-5 inline-block rounded-lg bg-ink px-4 py-2 text-sm font-medium text-paper hover:bg-ink-2"
              >
                Create assessment →
              </Link>
            </div>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-line bg-paper">
            <table className="min-w-full divide-y divide-line text-sm">
              <thead className="bg-bg-2 text-left text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">Session</th>
                  <th className="px-4 py-3 font-semibold">Repo</th>
                  <th className="px-4 py-3 font-semibold">Submitted</th>
                  <th className="px-4 py-3 font-semibold">Prompts</th>
                  <th className="px-4 py-3 font-semibold">Events</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {sessions.map((session) => (
                  <tr key={session.id} className="transition hover:bg-bg-2">
                    <td className="px-4 py-4 align-top">
                      <Link
                        href={`/reviewer/${session.id}`}
                        className="mono font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-ink"
                      >
                        {session.id.slice(0, 8)}
                      </Link>
                      <div className="mt-1 max-w-sm text-xs leading-5 text-muted">
                        {truncate(session.problemBrief ?? "No problem brief", 120)}
                      </div>
                    </td>
                    <td className="px-4 py-4 align-top mono text-xs text-ink-2">
                      {session.repoLabel}
                    </td>
                    <td className="px-4 py-4 align-top text-ink-2">
                      {formatDateTime(session.submittedAt ?? session.createdAt)}
                    </td>
                    <td className="px-4 py-4 align-top text-ink-2">
                      {session.totalPromptsSent}
                    </td>
                    <td className="px-4 py-4 align-top text-ink-2">
                      {session.timelineEventCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function truncate(value: string, maxLength: number) {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength - 1)}…`;
}
