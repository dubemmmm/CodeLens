import Link from "next/link";
import { notFound } from "next/navigation";
import { CodeLensNav } from "@/app/components/CodeLensNav";
import type { AcsResult } from "@/app/lib/evaluation";
import {
  getReviewerSessionDetail,
  type ReviewerCliEvent,
  type ReviewerDiff,
  type ReviewerFileActivity,
  type ReviewerGrade,
  type ReviewerMetrics,
  type ReviewerPromptPair,
  type ReviewerTestCommand,
  type ReviewerTimelineItem,
} from "@/app/lib/reviewerDashboard";

export default async function ReviewerSessionDetailPage(
  props: { params: Promise<{ sessionId: string }> }
) {
  const { sessionId } = await props.params;
  const detail = await getReviewerSessionDetail(sessionId);

  if (!detail) notFound();

  return (
    <div className="min-h-screen bg-bg text-ink">
      <CodeLensNav variant="app" />
      <div className="mx-auto max-w-7xl px-6 py-10">
        <div className="mb-8 flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">
              Reviewer
            </div>
            <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-tight text-ink">
              Session <span className="mono text-3xl text-ink-2">{detail.session.id.slice(0, 8)}</span>
            </h1>
            <p className="mt-3 mono text-sm text-muted">{detail.session.repoLabel}</p>
          </div>
          <Link
            href="/reviewer"
            className="rounded-lg border border-line bg-paper px-4 py-2 text-sm text-ink-2 hover:bg-bg-2"
          >
            ← All sessions
          </Link>
        </div>

        <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
          <aside className="space-y-6">
            <section className="rounded-2xl border border-line bg-paper p-5">
              <SectionTitle>Session</SectionTitle>
              <div className="space-y-3 text-sm">
                <Meta label="Status" value={detail.session.status ?? "unknown"} />
                <Meta label="Created" value={formatDateTime(detail.session.createdAt)} />
                <Meta
                  label="Started"
                  value={detail.session.startedAt ? formatDateTime(detail.session.startedAt) : "—"}
                />
                <Meta
                  label="Submitted"
                  value={
                    detail.session.submittedAt
                      ? formatDateTime(detail.session.submittedAt)
                      : "—"
                  }
                />
                <Meta
                  label="Time Limit"
                  value={
                    detail.session.timeLimitMinutes
                      ? `${detail.session.timeLimitMinutes} min`
                      : "—"
                  }
                />
                <Meta
                  label="Token Budget"
                  value={
                    detail.session.tokenBudget
                      ? detail.session.tokenBudget.toLocaleString()
                      : "—"
                  }
                />
              </div>
            </section>

            <section className="rounded-2xl border border-line bg-paper p-5">
              <SectionTitle>Metrics</SectionTitle>
              <Metrics metrics={detail.metrics} />
            </section>

            <section className="rounded-2xl border border-line bg-paper p-5">
              <SectionTitle>Files</SectionTitle>
              <FileActivityList files={detail.files} />
            </section>

            <section className="rounded-2xl border border-line bg-paper p-5">
              <SectionTitle>Test Commands</SectionTitle>
              <TestCommandList commands={detail.testCommands} />
            </section>
          </aside>

          <main className="space-y-6">
            <EvaluationCard evaluation={detail.evaluation} />
            <GradeBanner grade={detail.grade} />
            <FinalChangesCard diff={detail.diff} />

            <section className="rounded-2xl border border-line bg-paper p-5">
              <SectionTitle>Problem Brief</SectionTitle>
              <pre className="whitespace-pre-wrap font-sans text-sm leading-6 text-ink">
                {detail.session.problemBrief ?? "No problem brief recorded."}
              </pre>
            </section>

            <section className="rounded-2xl border border-line bg-paper p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <SectionTitle>Timeline</SectionTitle>
                <div className="text-xs text-muted">
                  {detail.timeline.length.toLocaleString()} items
                </div>
              </div>
              <Timeline timeline={detail.timeline} />
            </section>

            <section className="rounded-2xl border border-line bg-paper p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <SectionTitle>Prompts and Responses</SectionTitle>
                <div className="text-xs text-muted">
                  {detail.prompts.length.toLocaleString()} entries
                </div>
              </div>
              <PromptList prompts={detail.prompts} />
            </section>

            <section className="rounded-2xl border border-line bg-paper p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <SectionTitle>CLI Tool Activity (Claude Code)</SectionTitle>
                <div className="text-xs text-muted">
                  {detail.cliEvents.length.toLocaleString()} events
                </div>
              </div>
              <CliEventList events={detail.cliEvents} />
            </section>
          </main>
        </div>
      </div>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-4 text-xs font-semibold uppercase tracking-wider text-muted">
      {children}
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-muted">{label}</span>
      <span className="text-right text-ink">{value}</span>
    </div>
  );
}

function Metrics({ metrics }: { metrics: ReviewerMetrics }) {
  return (
    <div className="space-y-3 text-sm">
      <Meta
        label="time_to_first_prompt"
        value={
          metrics.timeToFirstPromptMs === null
            ? "—"
            : formatDuration(metrics.timeToFirstPromptMs)
        }
      />
      <Meta label="total_prompts_sent" value={String(metrics.totalPromptsSent)} />
      <Meta
        label="acceptance_rate"
        value={
          metrics.acceptanceRate === null
            ? "—"
            : `${Math.round(metrics.acceptanceRate * 100)}% (estimated)`
        }
      />
      <Meta label="test_run_count" value={String(metrics.testRunCount)} />
      <p className="pt-2 text-xs leading-5 text-muted">
        Acceptance rate is estimated from exact line overlap between assistant code blocks
        and inserted editor text.
      </p>
    </div>
  );
}

function FileActivityList({ files }: { files: ReviewerFileActivity[] }) {
  if (files.length === 0) {
    return <div className="text-sm text-muted">No file activity recorded.</div>;
  }

  return (
    <div className="space-y-3">
      {files.map((file) => (
        <div key={file.path} className="rounded-xl border border-line bg-bg-2 p-3">
          <div className="break-all text-sm font-medium text-ink">{file.path}</div>
          <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-muted">
            <span>opened {file.openedCount}</span>
            <span>edited {file.editedCount}</span>
            <span>{formatDuration(file.timeSpentMs)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function TestCommandList({ commands }: { commands: ReviewerTestCommand[] }) {
  if (commands.length === 0) {
    return (
      <div className="text-sm text-muted">
        No test commands recorded yet. Terminal/test telemetry has not been implemented in
        the candidate workspace.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {commands.map((command, index) => (
        <div
          key={`${command.occurredAt}-${index}`}
          className="rounded-xl border border-line bg-bg-2 p-3"
        >
          <div className="text-xs text-muted">{formatDateTime(command.occurredAt)}</div>
          <pre className="mt-2 whitespace-pre-wrap break-words text-sm text-ink">
            {command.command}
          </pre>
          {(command.exitCode !== null && command.exitCode !== undefined) || command.status ? (
            <div className="mt-2 text-xs text-muted">
              exit={command.exitCode ?? "?"} {command.status ? `• ${command.status}` : ""}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function Timeline({ timeline }: { timeline: ReviewerTimelineItem[] }) {
  if (timeline.length === 0) {
    return <div className="text-sm text-muted">No timeline items recorded.</div>;
  }

  return (
    <div className="max-h-[520px] space-y-3 overflow-y-auto pr-2">
      {timeline.map((item) => (
        <div
          key={item.id}
          className="rounded-xl border border-line bg-bg-2 p-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-ink">{item.label}</div>
              <div className="mt-1 text-xs text-muted">{item.kind}</div>
            </div>
            <div className="text-right text-xs text-muted">
              {formatDateTime(item.occurredAt)}
            </div>
          </div>
          <div className="mt-2 whitespace-pre-wrap break-words text-sm text-ink-2">
            {item.detail}
          </div>
          {item.path ? (
            <div className="mt-2 break-all text-xs text-muted">{item.path}</div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function PromptList({ prompts }: { prompts: ReviewerPromptPair[] }) {
  if (prompts.length === 0) {
    return <div className="text-sm text-muted">No prompts recorded.</div>;
  }

  return (
    <div className="space-y-4">
      {prompts.map((entry) => (
        <div
          key={`${entry.userId}-${entry.assistantId ?? "none"}`}
          className="rounded-xl border border-line bg-bg-2 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted">
              Prompt
            </div>
            <div className="text-xs text-muted">
              {formatDateTime(entry.userCreatedAt)}
              {entry.contextPath ? ` • ctx ${entry.contextPath}` : ""}
            </div>
          </div>
          <pre className="mt-3 whitespace-pre-wrap break-words font-sans text-sm leading-6 text-ink">
            {entry.prompt || "No user prompt recorded for this response pair."}
          </pre>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted">
              Response
            </div>
            <div className="text-xs text-muted">
              {entry.assistantCreatedAt ? formatDateTime(entry.assistantCreatedAt) : "No response"}
              {entry.model ? ` • ${entry.model}` : ""}
              {entry.inputTokens || entry.outputTokens
                ? ` • in ${entry.inputTokens ?? 0} / out ${entry.outputTokens ?? 0}`
                : ""}
            </div>
          </div>
          <pre className="mt-3 max-h-[420px] overflow-auto whitespace-pre-wrap break-words font-sans text-sm leading-6 text-ink-2">
            {entry.response ?? "No assistant response recorded."}
          </pre>
        </div>
      ))}
    </div>
  );
}

function FinalChangesCard({ diff }: { diff: ReviewerDiff | null }) {
  if (!diff) {
    return (
      <section className="rounded-2xl border border-line bg-paper p-5">
        <SectionTitle>Final Changes</SectionTitle>
        <div className="text-sm text-muted">
          No diff captured. Older sessions submitted before this feature shipped won&apos;t
          have one.
        </div>
      </section>
    );
  }

  const editedTests = diff.filesChanged.filter((p) => isTestPath(p));

  return (
    <section className="rounded-2xl border border-line bg-paper p-5">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <SectionTitle>Final Changes</SectionTitle>
        <div className="text-xs text-muted">
          {diff.filesChanged.length} file(s) · +{diff.insertions} / -{diff.deletions}
        </div>
      </div>

      {diff.filesChanged.length === 0 ? (
        <div className="text-sm text-muted">
          No tracked file changes — candidate submitted without modifying anything.
        </div>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            {diff.filesChanged.map((path) => {
              const isTest = isTestPath(path);
              return (
                <span
                  key={path}
                  className={`break-all rounded border px-2 py-1 font-mono text-xs ${
                    isTest
                      ? "border-warn bg-warn-soft text-ink"
                      : "border-line bg-bg-2 text-ink-2"
                  }`}
                  title={isTest ? "Test file modified" : path}
                >
                  {isTest ? "⚠ " : ""}
                  {path}
                </span>
              );
            })}
          </div>

          {editedTests.length > 0 && (
            <div className="mb-3 rounded-lg border border-warn bg-warn-soft p-3 text-xs leading-5 text-ink-2">
              ⚠ Candidate modified {editedTests.length} test file(s):{" "}
              {editedTests.join(", ")}. Review the diff for weakened or removed assertions.
            </div>
          )}

          <details className="rounded-lg border border-line bg-bg-2 p-3" open>
            <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wider text-muted">
              unified diff
            </summary>
            <pre className="mt-3 max-h-[600px] overflow-auto whitespace-pre font-mono text-xs leading-5 text-ink">
              {colorizeDiff(diff.diff)}
            </pre>
          </details>
        </>
      )}
    </section>
  );
}

function isTestPath(path: string): boolean {
  // Common test conventions: tests/ dir, test_*.py, *_test.go, *.test.ts, *.spec.ts
  return /(^|\/)(tests?|spec)\//.test(path)
    || /(^|\/)test_[^/]+\.py$/.test(path)
    || /[._-]test\.(ts|tsx|js|jsx|go|rb)$/.test(path)
    || /[._-]spec\.(ts|tsx|js|jsx)$/.test(path);
}

function colorizeDiff(diff: string): React.ReactNode {
  // Simple line-by-line colour, tuned for the light paper background.
  return diff.split("\n").map((line, i) => {
    let cls = "text-ink-2";
    if (line.startsWith("+++") || line.startsWith("---")) cls = "text-muted";
    else if (line.startsWith("+")) cls = "text-emerald-700";
    else if (line.startsWith("-")) cls = "text-red-700";
    else if (line.startsWith("@@")) cls = "text-sky-700";
    else if (line.startsWith("diff ") || line.startsWith("index ")) cls = "text-muted";
    return (
      <span key={i} className={`block ${cls}`}>
        {line}
      </span>
    );
  });
}

function EvaluationCard({ evaluation }: { evaluation: AcsResult }) {
  const tone =
    evaluation.composite === null
      ? "border-line bg-paper"
      : evaluation.composite >= 70
        ? "border-brand bg-brand-soft"
        : evaluation.composite >= 55
          ? "border-warn bg-warn-soft"
          : "border-danger bg-danger-soft";

  return (
    <section className={`rounded-2xl border p-5 ${tone}`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-muted">
            Agentic Coding Score
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-6xl font-semibold tracking-tight text-ink">
              {evaluation.composite === null ? "—" : evaluation.composite}
            </span>
            {evaluation.composite !== null && (
              <span className="text-sm text-ink-3">/ 100</span>
            )}
            <span className="ml-3 rounded-full border border-line-2 bg-paper/70 px-3 py-1 text-xs uppercase tracking-wide text-ink-2">
              {evaluation.band}
            </span>
          </div>
          <p className="mt-3 max-w-2xl text-xs leading-5 text-muted">
            Composite of four pillars (Outcome 40%, Comprehension 20%, AI Effectiveness 25%,
            Process 15%). Each signal below is computed from the recorded events. Use this
            as a starting point for review — not a replacement for human judgment.
          </p>
        </div>
      </div>

      {(evaluation.highlights.length > 0 || evaluation.redFlags.length > 0) && (
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {evaluation.highlights.length > 0 && (
            <div className="rounded-lg border border-brand/40 bg-paper/60 p-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-brand">
                Highlights
              </div>
              <ul className="mt-2 space-y-1 text-sm text-ink-2">
                {evaluation.highlights.map((h, i) => (
                  <li key={i}>• {h}</li>
                ))}
              </ul>
            </div>
          )}
          {evaluation.redFlags.length > 0 && (
            <div className="rounded-lg border border-danger/40 bg-paper/60 p-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-danger">
                Red flags
              </div>
              <ul className="mt-2 space-y-1 text-sm text-ink-2">
                {evaluation.redFlags.map((f, i) => (
                  <li key={i}>• {f}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {evaluation.pillars.map((pillar) => (
          <div
            key={pillar.key}
            className="rounded-lg border border-line bg-paper p-4"
          >
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-sm font-semibold text-ink">{pillar.name}</div>
              <div className="text-xs text-muted">
                {pillar.score === null
                  ? "n/a"
                  : `${Math.round(pillar.score * 100)}%`}{" "}
                · {Math.round(pillar.weight * 100)}% weight
              </div>
            </div>
            <ul className="mt-3 space-y-1.5">
              {pillar.signals.map((sig, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 text-xs leading-5 text-ink-2"
                >
                  <span className="mt-0.5 inline-block w-3 shrink-0 text-center">
                    {sig.status === "pass" ? "✓" : sig.status === "fail" ? "✗" : "·"}
                  </span>
                  <span className="flex-1">
                    <span className="font-medium text-ink">{sig.label}</span>
                    <span className="block text-muted">{sig.detail}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function CliEventList({ events }: { events: ReviewerCliEvent[] }) {
  if (events.length === 0) {
    return (
      <div className="text-sm text-muted">
        No CLI tool activity recorded. Either the candidate didn&apos;t use Claude Code, or
        the session predates this feature shipping.
      </div>
    );
  }

  return (
    <div className="max-h-[520px] space-y-2 overflow-y-auto pr-2">
      {events.map((ev, idx) => (
        <div
          key={`${ev.occurredAt}-${idx}`}
          className="rounded-lg border border-line bg-bg-2 p-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                  {ev.hookEvent}
                </span>
                {ev.toolName && (
                  <span className="rounded bg-bg-2 px-2 py-0.5 font-mono text-xs text-ink">
                    {ev.toolName}
                  </span>
                )}
              </div>
              <div className="mt-1 break-words text-sm text-ink">{ev.summary}</div>
            </div>
            <div className="text-right text-xs text-muted">
              {formatDateTime(ev.occurredAt)}
            </div>
          </div>
          {ev.detail && (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs text-muted hover:text-ink-2">
                details
              </summary>
              <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded border border-line bg-bg-2 p-2 text-xs text-ink-2">
                {ev.detail}
              </pre>
            </details>
          )}
        </div>
      ))}
    </div>
  );
}

function GradeBanner({ grade }: { grade: ReviewerGrade | null }) {
  if (!grade) {
    return (
      <section className="rounded-2xl border border-line bg-paper p-5">
        <SectionTitle>Auto-grade</SectionTitle>
        <div className="text-sm text-muted">
          No auto-grade recorded. The grader runs on submission against the project's test
          suite (pytest / npm test). Older sessions submitted before this feature shipped
          will not have a grade.
        </div>
      </section>
    );
  }

  if (grade.detected === "none") {
    return (
      <section className="rounded-2xl border border-line bg-paper p-5">
        <SectionTitle>Auto-grade</SectionTitle>
        <div className="text-sm text-muted">
          No recognised test runner found in the repo (looked for pyproject.toml,
          requirements.txt, package.json). Grade by hand.
        </div>
      </section>
    );
  }

  const total = grade.total ?? 0;
  const passed = grade.passed ?? 0;
  const failed = grade.failed ?? 0;
  const skipped = grade.skipped ?? 0;
  const allPassed = total > 0 && failed === 0 && passed === total - skipped;
  const tone = allPassed
    ? { border: "border-brand", bg: "bg-brand-soft", text: "text-ink" }
    : failed > 0
      ? { border: "border-danger", bg: "bg-danger-soft", text: "text-ink" }
      : { border: "border-line", bg: "bg-paper", text: "text-ink" };

  return (
    <section
      className={`rounded-2xl border ${tone.border} ${tone.bg} p-5`}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-muted">
            Auto-grade
          </div>
          <div className={`mt-2 text-3xl font-semibold tracking-tight ${tone.text}`}>
            {passed} / {total} passed
          </div>
          <div className="mt-1 text-sm text-ink-2">
            {failed} failed{skipped > 0 ? ` • ${skipped} skipped` : ""} • exit {grade.exitCode}
          </div>
        </div>
        <div className="text-right text-xs text-muted">
          <div>{grade.detected}</div>
          <div className="mt-1">{formatDuration(grade.durationMs)}</div>
        </div>
      </div>
      <details className="mt-4">
        <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wider text-muted hover:text-ink">
          Raw output
        </summary>
        <pre className="mt-3 max-h-96 overflow-auto rounded-lg border border-line bg-bg-2 p-3 text-xs leading-5 text-ink-2">
          {grade.rawOutput || "(no output captured)"}
        </pre>
      </details>
    </section>
  );
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatDuration(ms: number) {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m ${seconds}s`;
}
