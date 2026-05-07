import Link from "next/link";
import { CodeLensNav, BrandMark } from "@/app/components/CodeLensNav";

export default function Home() {
  return (
    <div className="min-h-screen bg-bg text-ink">
      <CodeLensNav variant="marketing" />
      <Hero />
      <Pillars />
      <Workflow />
      <ScorecardPreview />
      <Cta />
      <Footer />
    </div>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-line">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(0,0,0,0.04),transparent_60%),radial-gradient(circle_at_80%_80%,rgba(0,0,0,0.04),transparent_50%)]"
      />
      <div className="relative mx-auto max-w-6xl px-6 pb-20 pt-24">
        <div className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3 py-1 text-xs text-ink-2">
          <span className="h-1.5 w-1.5 rounded-full bg-brand" />
          <span className="mono">v0.1 — scoring agentic IDE workflows</span>
        </div>
        <h1 className="mt-6 max-w-4xl text-5xl font-semibold leading-[1.05] tracking-tight text-ink md:text-6xl">
          Hire engineers who ship with AI,{" "}
          <span className="serif">not against it.</span>
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-7 text-ink-2 md:text-lg">
          CodeLens evaluates how candidates investigate, edit, debug, and collaborate
          with agentic tools — in one realistic, fully-instrumented browser environment.
          No more take-homes that lie.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link
            href="/new"
            className="rounded-lg bg-ink px-4 py-2.5 text-sm font-medium text-paper hover:bg-ink-2"
          >
            Create your first assessment →
          </Link>
          <Link
            href="/reviewer"
            className="rounded-lg border border-line bg-paper px-4 py-2.5 text-sm font-medium text-ink-2 hover:bg-bg-2"
          >
            See the reviewer dashboard
          </Link>
          <span className="mono text-xs text-muted">
            sandbox per session · no candidate setup
          </span>
        </div>
      </div>
    </section>
  );
}

function Pillars() {
  const items = [
    {
      n: "01",
      t: "Real codebase, real tools",
      p: "Candidates work in a real GitHub repo cloned into a per-session E2B sandbox. Claude Code and Codex are pre-installed and authenticated. They use the agent they'd use on day one.",
    },
    {
      n: "02",
      t: "Per-keystroke telemetry",
      p: "Every edit, terminal command, AI prompt, and tool call is captured with timestamps. The full session is replayable.",
    },
    {
      n: "03",
      t: "Agentic Coding Score",
      p: "Four pillars — Outcome, Comprehension, AI Effectiveness, Process — derived deterministically from observed events. Every signal is explainable.",
    },
    {
      n: "04",
      t: "Auto-graded on submit",
      p: "Tests run automatically before sandbox teardown. Reviewer sees pass/fail, raw output, and the candidate's exact diff against the baseline commit.",
    },
    {
      n: "05",
      t: "CLI tool attribution",
      p: "Claude Code hooks capture every tool call: which files were read, which edits were proposed, which the candidate accepted. Visible in the reviewer timeline.",
    },
    {
      n: "06",
      t: "Defensibly fair",
      p: "Auto-grade is the headline; soft signals are explainable. Red flags surface for human attention. Composite is a starting point, not a verdict.",
    },
  ];
  return (
    <section className="border-b border-line bg-paper">
      <div className="mx-auto max-w-6xl px-6 py-20">
        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">
          For Hiring Teams
        </span>
        <h2 className="mt-3 max-w-3xl text-4xl font-semibold leading-tight tracking-tight text-ink">
          Stop guessing if a candidate{" "}
          <span className="serif">can actually do the job.</span>
        </h2>
        <p className="mt-4 max-w-2xl text-base leading-7 text-ink-2">
          CodeLens replaces the take-home and the whiteboard with one assessment that
          mirrors how engineers actually work in 2026 — humans and agents, together.
        </p>
        <div className="mt-12 grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-3">
          {items.map((b) => (
            <div key={b.n} className="bg-paper p-6">
              <div className="mono text-xs text-muted">{b.n}</div>
              <h3 className="mt-3 text-lg font-semibold tracking-tight text-ink">
                {b.t}
              </h3>
              <p className="mt-2 text-sm leading-6 text-ink-2">{b.p}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Workflow() {
  const steps = [
    {
      n: "01",
      t: "Define the brief",
      d: "Paste a GitHub repo, write a problem statement, set a timer and token budget. Get a unique link.",
    },
    {
      n: "02",
      t: "Candidate joins, sandbox spins up",
      d: "Per-session E2B container, repo cloned, deps installed, Claude Code + Codex pre-authenticated.",
    },
    {
      n: "03",
      t: "They work, we watch",
      d: "Browser IDE, terminal, AI chat panel. Every action recorded. Full PTY transcript captured.",
    },
    {
      n: "04",
      t: "Auto-grade on submit",
      d: "Tests run, diff snapshotted, AI tool calls harvested. Sandbox torn down. Score computed.",
    },
    {
      n: "05",
      t: "Reviewer makes the call",
      d: "Score breakdown, red flags, full timeline, terminal replay, final diff. Composite is a starting point.",
    },
  ];
  return (
    <section className="border-b border-line">
      <div className="mx-auto max-w-6xl px-6 py-20">
        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">
          The Loop
        </span>
        <h2 className="mt-3 max-w-3xl text-4xl font-semibold leading-tight tracking-tight text-ink">
          From <span className="serif">brief to decision,</span> in five steps.
        </h2>
        <div className="mt-12 grid gap-6 lg:grid-cols-[1fr_minmax(0,520px)]">
          <div className="space-y-3">
            {steps.map((s, i) => (
              <div
                key={s.n}
                className="flex gap-5 rounded-2xl border border-line bg-paper p-5"
              >
                <div className="mono shrink-0 text-sm text-muted">{s.n}</div>
                <div>
                  <h4 className="text-base font-semibold tracking-tight text-ink">
                    {s.t}
                  </h4>
                  <p className="mt-1 text-sm leading-6 text-ink-2">{s.d}</p>
                </div>
              </div>
            ))}
          </div>
          <TerminalPreview />
        </div>
      </div>
    </section>
  );
}

function TerminalPreview() {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-[#0e0d0c] shadow-[0_20px_60px_-20px_rgba(0,0,0,0.4)]">
      <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
        <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
        <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
        <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
        <span className="ml-3 mono text-xs text-white/40">
          candidate-runtime · flag-eval · main
        </span>
      </div>
      <div className="space-y-1.5 p-5 mono text-[13px] leading-6 text-white/90">
        <div className="text-white/40">→ task: fix percentage-rollout bug</div>
        <div>
          <span className="mr-2 text-white/40">$</span>pytest -q
        </div>
        <div className="text-amber-300">  9 passed, 5 failed in 1.21s</div>
        <div className="my-2 rounded-md border border-white/10 bg-white/5 p-3 text-white/80">
          <div className="text-[var(--blue)]">▸ asked claude · 14:22</div>
          <div className="mt-1">
            &quot;why does test_rollouts_are_independent_across_flags fail?&quot;
          </div>
        </div>
        <div className="text-white/40">
          ↳ claude opened app/rules.py, ran tests, identified _bucket()
        </div>
        <div className="text-[var(--blue)]">› edit app/rules.py +2 −2</div>
        <div>
          <span className="mr-2 text-white/40">$</span>pytest -q
        </div>
        <div className="text-emerald-300">  14 passed in 0.34s</div>
        <div>
          <span className="mr-2 text-white/40">$</span>
          <span className="border-r-2 border-white pr-px">submit</span>
        </div>
      </div>
    </div>
  );
}

function ScorecardPreview() {
  return (
    <section className="border-b border-line bg-paper">
      <div className="mx-auto max-w-6xl px-6 py-20">
        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">
          Reviewer Dashboard
        </span>
        <h2 className="mt-3 max-w-3xl text-4xl font-semibold leading-tight tracking-tight text-ink">
          Four pillars, one decision.{" "}
          <span className="serif">In under five minutes.</span>
        </h2>
        <p className="mt-4 max-w-2xl text-base leading-7 text-ink-2">
          Every candidate gets the same rubric, the same weights, the same explainable
          signals. Override any score with your panel&apos;s judgment.
        </p>

        <div className="mt-12 overflow-hidden rounded-2xl border border-line bg-bg-2">
          <div className="grid gap-px bg-line md:grid-cols-2">
            <PillarPreview
              name="Outcome"
              score={85}
              weight={40}
              signals={[
                { ok: true, label: "Tests passed", detail: "14 of 14 passed." },
                { ok: false, label: "Time used reasonably", detail: "Submitted in 7% of time limit." },
              ]}
            />
            <PillarPreview
              name="Comprehension"
              score={75}
              weight={20}
              signals={[
                { ok: true, label: "Explored multiple files", detail: "Opened 8 distinct files." },
                { ok: true, label: "Searched the codebase", detail: "Used grep before editing." },
                { ok: true, label: "Built context before editing", detail: "Ran tests baseline first." },
                { ok: false, label: "Read both source and tests", detail: "Skipped test files." },
              ]}
            />
            <PillarPreview
              name="AI Effectiveness"
              score={80}
              weight={25}
              signals={[
                { ok: true, label: "Used AI assistance", detail: "12 prompts across chat + Claude Code." },
                { ok: true, label: "Prompts have substance", detail: "Avg 84 chars; longest 312." },
                { ok: true, label: "Used AI for both reading and editing", detail: "Read, Grep, Edit." },
                { ok: false, label: "Critical AI consumption", detail: "100% acceptance — possible rubber-stamping." },
              ]}
            />
            <PillarPreview
              name="Process"
              score={90}
              weight={15}
              signals={[
                { ok: true, label: "Tested iteratively", detail: "6 test runs during the session." },
                { ok: true, label: "Did not weaken tests", detail: "No test files modified." },
                { ok: true, label: "Verified after editing", detail: "Tests run within 5 min of edits." },
                { ok: true, label: "Final state runs", detail: "14 passing on submission." },
              ]}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function PillarPreview({
  name,
  score,
  weight,
  signals,
}: {
  name: string;
  score: number;
  weight: number;
  signals: { ok: boolean; label: string; detail: string }[];
}) {
  return (
    <div className="bg-paper p-6">
      <div className="flex items-baseline justify-between">
        <div className="text-sm font-semibold tracking-tight text-ink">{name}</div>
        <div className="mono text-xs text-muted">
          {score}% · {weight}% weight
        </div>
      </div>
      <ul className="mt-4 space-y-2.5">
        {signals.map((s, i) => (
          <li key={i} className="flex items-start gap-2.5 text-sm leading-6">
            <span
              className={`mt-1 inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
                s.ok ? "bg-brand" : "bg-danger"
              }`}
            />
            <span className="flex-1">
              <span className="font-medium text-ink">{s.label}</span>
              <span className="block text-ink-3">{s.detail}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Cta() {
  return (
    <section className="border-b border-line bg-ink text-paper">
      <div className="relative mx-auto max-w-6xl overflow-hidden px-6 py-20">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_70%_50%,rgba(255,255,255,0.06),transparent_60%)]"
        />
        <div className="relative">
          <h2 className="max-w-3xl text-4xl font-semibold leading-tight tracking-tight text-paper md:text-5xl">
            Hire the engineers <span className="serif">building the next stack.</span>
          </h2>
          <p className="mt-4 max-w-xl text-base leading-7 text-paper/70">
            Spin up your first assessment in under two minutes. The hard part — the sandbox,
            the AI, the telemetry, the score — is already done.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/new"
              className="rounded-lg bg-paper px-4 py-2.5 text-sm font-medium text-ink hover:bg-paper/90"
            >
              Create your first assessment →
            </Link>
            <Link
              href="/reviewer"
              className="rounded-lg border border-paper/30 px-4 py-2.5 text-sm font-medium text-paper hover:bg-white/5"
            >
              Open reviewer
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="bg-bg">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8">
        <div className="flex items-center gap-3">
          <BrandMark size={18} />
          <span className="text-sm text-ink-2">CodeLens · © 2026</span>
        </div>
        <div className="flex flex-wrap gap-5 text-sm text-muted">
          <Link href="/" className="hover:text-ink-2">
            Overview
          </Link>
          <Link href="/new" className="hover:text-ink-2">
            New assessment
          </Link>
          <Link href="/reviewer" className="hover:text-ink-2">
            Reviewer
          </Link>
        </div>
      </div>
    </footer>
  );
}
