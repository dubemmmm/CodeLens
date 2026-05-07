// Agentic Coding Score (ACS).
//
// Deterministic rubric over the data we collect during an assessment session.
// Every signal reduces to a yes/no/N-A answer derived from observable events
// — no LLM judgment, no hidden state. The reviewer can inspect each signal
// and override the composite if their human judgment disagrees.
//
// Weights and thresholds are tunable; tweak them once you have enough sessions
// to calibrate. They're conservative defaults, not absolute truth.

export type AcsSignal = {
  label: string;
  // null = couldn't evaluate (e.g. no test runner found, no AI used)
  status: "pass" | "fail" | "na";
  detail: string;
  // Share of the pillar's points this signal contributes when passing.
  weight: number;
};

export type AcsPillar = {
  key: "outcome" | "comprehension" | "ai" | "process";
  name: string;
  weight: number; // share of composite
  // 0..1 — fraction of pillar weight earned. null when not applicable.
  score: number | null;
  signals: AcsSignal[];
};

export type AcsResult = {
  composite: number | null; // 0..100, null if outcome can't be computed
  band: "Excellent" | "Strong" | "Adequate" | "Needs Improvement" | "Poor" | "Insufficient Data";
  pillars: AcsPillar[];
  redFlags: string[];
  highlights: string[];
};

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------

type EvalEvent = {
  id: number;
  occurred_at: string;
  event_type: string;
  path: string | null;
  payload: Record<string, unknown> | null;
};

type EvalChat = {
  id: number;
  created_at: string;
  role: "user" | "assistant" | "system";
  content: string;
};

export type EvaluationInput = {
  startedAt: string | null;
  submittedAt: string | null;
  timeLimitMinutes: number | null;
  events: EvalEvent[];
  chats: EvalChat[];
  grade: {
    passed: number | null;
    failed: number | null;
    total: number | null;
    exitCode: number;
    detected: "pytest" | "npm" | "none";
  } | null;
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function evaluateSession(input: EvaluationInput): AcsResult {
  const pillars: AcsPillar[] = [
    scoreOutcome(input),
    scoreComprehension(input),
    scoreAi(input),
    scoreProcess(input),
  ];

  const composite = computeComposite(pillars);
  const band = bandFor(composite);
  const redFlags = collectRedFlags(input, pillars);
  const highlights = collectHighlights(input, pillars);

  return { composite, band, pillars, redFlags, highlights };
}

// ---------------------------------------------------------------------------
// Pillars
// ---------------------------------------------------------------------------

function scoreOutcome(input: EvaluationInput): AcsPillar {
  const signals: AcsSignal[] = [];
  const grade = input.grade;

  if (!grade || grade.detected === "none" || grade.total === null) {
    signals.push({
      label: "Tests passed",
      status: "na",
      detail: "No test runner detected — outcome cannot be auto-graded.",
      weight: 1,
    });
    return {
      key: "outcome",
      name: "Outcome",
      weight: 0.4,
      score: null,
      signals,
    };
  }

  const total = grade.total ?? 0;
  const passed = grade.passed ?? 0;
  const ratio = total > 0 ? passed / total : 0;
  signals.push({
    label: "Tests passed",
    status: ratio === 1 ? "pass" : ratio > 0 ? "fail" : "fail",
    detail: `${passed} of ${total} passed${grade.failed ? ` (${grade.failed} failed)` : ""}.`,
    weight: 0.85,
  });

  // Time discipline — penalise both rushing (<25% of allotted) and timing out.
  const sessionMs = sessionDurationMs(input);
  const limitMs = (input.timeLimitMinutes ?? 0) * 60 * 1000;
  if (limitMs > 0 && sessionMs > 0) {
    const used = sessionMs / limitMs;
    if (used >= 0.25 && used <= 1.05) {
      signals.push({
        label: "Time used reasonably",
        status: "pass",
        detail: `Used ~${Math.round(used * 100)}% of the time limit.`,
        weight: 0.15,
      });
    } else {
      signals.push({
        label: "Time used reasonably",
        status: "fail",
        detail: used < 0.25
          ? `Submitted in ~${Math.round(used * 100)}% of time limit — possible rush.`
          : `Used ~${Math.round(used * 100)}% — went past the limit.`,
        weight: 0.15,
      });
    }
  } else {
    signals.push({
      label: "Time used reasonably",
      status: "na",
      detail: "Missing time-limit or session timestamps.",
      weight: 0.15,
    });
  }

  return {
    key: "outcome",
    name: "Outcome",
    weight: 0.4,
    score: pillarScore(signals),
    signals,
  };
}

function scoreComprehension(input: EvaluationInput): AcsPillar {
  const signals: AcsSignal[] = [];
  const fileOpens = input.events.filter((e) => e.event_type === "file_opened");
  const distinctFiles = new Set(fileOpens.map((e) => e.path).filter(Boolean));
  const firstEdit = input.events.find((e) => e.event_type === "file_edit");
  const firstOpen = fileOpens[0];
  const firstTestRun = input.events.find((e) => e.event_type === "test_run");

  // 1. Explored more than just the file they edited.
  signals.push({
    label: "Explored multiple files",
    status: distinctFiles.size >= 4 ? "pass" : "fail",
    detail: `Opened ${distinctFiles.size} distinct file(s).`,
    weight: 0.3,
  });

  // 2. Searched the codebase (search_workspace tool, or grep/rg/find in terminal).
  const searchedViaTool = input.events.some(
    (e) => e.event_type === "ai_tool_call"
      && (e.payload as Record<string, unknown> | null)?.toolName === "Grep"
  );
  const searchedViaTerminal = input.events.some(
    (e) =>
      e.event_type === "terminal_command" &&
      typeof (e.payload as Record<string, unknown> | null)?.command === "string" &&
      /\b(rg|grep|find|ag)\b/.test(
        ((e.payload as Record<string, unknown>).command as string) ?? ""
      )
  );
  const searchedViaChat = input.events.some(
    (e) =>
      e.event_type === "ai_tool_call" &&
      (e.payload as Record<string, unknown> | null)?.toolName === "search_workspace"
  );
  const searched = searchedViaTool || searchedViaTerminal || searchedViaChat;
  signals.push({
    label: "Searched the codebase",
    status: searched ? "pass" : "fail",
    detail: searched
      ? "Used grep/rg or a search tool at least once."
      : "No search/grep activity detected.",
    weight: 0.25,
  });

  // 3. Read before edit — first file open precedes first edit by at least 30s,
  //    OR they ran the test suite before editing (sanity baseline).
  let readBeforeEdit = false;
  let readBeforeEditDetail = "No edits made yet.";
  if (firstEdit) {
    if (firstOpen) {
      const gap =
        new Date(firstEdit.occurred_at).getTime() - new Date(firstOpen.occurred_at).getTime();
      if (gap > 30_000) {
        readBeforeEdit = true;
        readBeforeEditDetail = `Spent ${Math.round(gap / 1000)}s reading before first edit.`;
      } else {
        readBeforeEditDetail = `Edited within ${Math.round(gap / 1000)}s of first opening a file.`;
      }
    }
    if (firstTestRun && new Date(firstTestRun.occurred_at) < new Date(firstEdit.occurred_at)) {
      readBeforeEdit = true;
      readBeforeEditDetail = "Ran tests before making any edits (good baseline).";
    }
  }
  signals.push({
    label: "Built context before editing",
    status: firstEdit ? (readBeforeEdit ? "pass" : "fail") : "na",
    detail: readBeforeEditDetail,
    weight: 0.25,
  });

  // 4. Reading depth — opened 30%+ of files in the repo (proxy: opened ≥6
  //    distinct files OR opened test files alongside source files).
  const openedTests = [...distinctFiles].some(
    (p) => p && /test|spec/i.test(p)
  );
  const openedSrc = [...distinctFiles].some(
    (p) => p && !/test|spec/i.test(p) && /\.(py|ts|tsx|js|jsx|go|rb|java)$/.test(p)
  );
  const balancedReading = openedTests && openedSrc;
  signals.push({
    label: "Read both source and tests",
    status: balancedReading ? "pass" : "fail",
    detail: balancedReading
      ? "Opened both source and test files."
      : "Did not open test + source files in balance.",
    weight: 0.2,
  });

  return {
    key: "comprehension",
    name: "Comprehension",
    weight: 0.2,
    score: pillarScore(signals),
    signals,
  };
}

function scoreAi(input: EvaluationInput): AcsPillar {
  const signals: AcsSignal[] = [];
  const userPrompts = input.chats.filter((c) => c.role === "user");
  const cliEvents = input.events.filter((e) => e.event_type === "ai_tool_call");
  const cliPromptEvents = cliEvents.filter(
    (e) => (e.payload as Record<string, unknown> | null)?.hookEvent === "UserPromptSubmit"
  );
  const totalPrompts = userPrompts.length + cliPromptEvents.length;

  // 0. Used AI at all. If not, the rest is N/A — but we still show 0/0 for
  //    transparency rather than scoring this pillar as 0.
  if (totalPrompts === 0) {
    signals.push({
      label: "Used AI assistance",
      status: "fail",
      detail: "No prompts sent via chat or Claude Code.",
      weight: 1,
    });
    return {
      key: "ai",
      name: "AI Effectiveness",
      weight: 0.25,
      score: 0,
      signals,
    };
  }

  signals.push({
    label: "Used AI assistance",
    status: "pass",
    detail: `${userPrompts.length} chat prompt(s), ${cliPromptEvents.length} CLI prompt(s).`,
    weight: 0.15,
  });

  // 1. Prompt volume in a healthy range — too few signals not engaging,
  //    too many signals over-prompting / unclear thinking.
  const inHealthyRange = totalPrompts >= 2 && totalPrompts <= 40;
  signals.push({
    label: "Prompt volume balanced",
    status: inHealthyRange ? "pass" : "fail",
    detail:
      totalPrompts < 2
        ? `Only ${totalPrompts} prompt(s) — limited AI engagement.`
        : totalPrompts > 40
          ? `${totalPrompts} prompts — possible over-reliance / unclear direction.`
          : `${totalPrompts} prompts — healthy range.`,
    weight: 0.2,
  });

  // 2. Prompt specificity — average length > 30 chars and any prompt > 100 chars.
  const allPrompts: string[] = [
    ...userPrompts.map((p) => p.content ?? ""),
    ...cliPromptEvents
      .map((e) => {
        const raw = (e.payload as Record<string, unknown> | null)?.raw as
          | Record<string, unknown>
          | undefined;
        return typeof raw?.prompt === "string" ? (raw.prompt as string) : "";
      })
      .filter(Boolean),
  ];
  const avgLen =
    allPrompts.length === 0
      ? 0
      : Math.round(allPrompts.reduce((s, p) => s + p.length, 0) / allPrompts.length);
  const specific = avgLen >= 30 && allPrompts.some((p) => p.length >= 100);
  signals.push({
    label: "Prompts have substance",
    status: specific ? "pass" : "fail",
    detail: `Average prompt length ${avgLen} chars; longest ${
      allPrompts.length === 0 ? 0 : Math.max(...allPrompts.map((p) => p.length))
    }.`,
    weight: 0.2,
  });

  // 3. Tool variety in Claude Code — not just Edit/Write but also Read/Grep/etc.
  const cliToolNames = new Set(
    cliEvents
      .map((e) => (e.payload as Record<string, unknown> | null)?.toolName)
      .filter((v): v is string => typeof v === "string")
  );
  const usedReadTools = ["Read", "Grep", "Glob"].some((t) => cliToolNames.has(t));
  const usedEditTools = ["Edit", "Write", "MultiEdit"].some((t) => cliToolNames.has(t));
  const variety = usedReadTools && usedEditTools;
  signals.push({
    label: "Used AI for both reading and editing",
    status: cliEvents.length === 0 ? "na" : variety ? "pass" : "fail",
    detail:
      cliEvents.length === 0
        ? "Claude Code not used in this session."
        : variety
          ? `Used both read tools (${[...cliToolNames].filter((t) => ["Read", "Grep", "Glob"].includes(t)).join(", ")}) and edit tools.`
          : "Only used a narrow slice of Claude Code tools.",
    weight: 0.2,
  });

  // 4. Acceptance rate not extreme — between 20% and 90% suggests they
  //    reviewed AI output critically rather than rubber-stamping or ignoring.
  const acceptance = estimateAcceptance(input);
  let acceptanceStatus: AcsSignal["status"] = "na";
  let acceptanceDetail = "Insufficient data to estimate acceptance rate.";
  if (acceptance !== null) {
    if (acceptance >= 0.2 && acceptance <= 0.9) {
      acceptanceStatus = "pass";
      acceptanceDetail = `Acceptance rate ~${Math.round(acceptance * 100)}% — selective use.`;
    } else {
      acceptanceStatus = "fail";
      acceptanceDetail =
        acceptance < 0.2
          ? `Acceptance rate ~${Math.round(acceptance * 100)}% — most AI output not used.`
          : `Acceptance rate ~${Math.round(acceptance * 100)}% — possible rubber-stamping.`;
    }
  }
  signals.push({
    label: "Critical AI consumption",
    status: acceptanceStatus,
    detail: acceptanceDetail,
    weight: 0.25,
  });

  return {
    key: "ai",
    name: "AI Effectiveness",
    weight: 0.25,
    score: pillarScore(signals),
    signals,
  };
}

function scoreProcess(input: EvaluationInput): AcsPillar {
  const signals: AcsSignal[] = [];
  const testRuns = input.events.filter((e) => e.event_type === "test_run");
  const edits = input.events.filter((e) => e.event_type === "file_edit");
  const editedTestFiles = new Set(
    edits.map((e) => e.path).filter((p): p is string => !!p && isTestPath(p))
  );

  // 1. Multiple test runs during session.
  signals.push({
    label: "Tested iteratively",
    status: testRuns.length >= 3 ? "pass" : "fail",
    detail: `${testRuns.length} test run(s) during the session.`,
    weight: 0.3,
  });

  // 1b. Did NOT modify test files. Most assessments expect candidates to
  // make production code pass existing tests, not the other way around. We
  // surface this as a soft fail (and as a red flag) rather than throw the
  // composite to zero — some assessments legitimately want test additions.
  signals.push({
    label: "Did not weaken tests",
    status: editedTestFiles.size === 0 ? "pass" : "fail",
    detail:
      editedTestFiles.size === 0
        ? "No test files were modified."
        : `Modified ${editedTestFiles.size} test file(s): ${[...editedTestFiles].join(", ")}.`,
    weight: 0.2,
  });

  // 2. Edit-then-test cadence — at least one test run within 5 minutes after
  //    an edit (signals "I changed something, let me verify").
  let cadenceFound = false;
  for (const edit of edits) {
    const editTime = new Date(edit.occurred_at).getTime();
    const followingTest = testRuns.find((t) => {
      const t1 = new Date(t.occurred_at).getTime();
      return t1 > editTime && t1 - editTime < 5 * 60 * 1000;
    });
    if (followingTest) {
      cadenceFound = true;
      break;
    }
  }
  signals.push({
    label: "Verified after editing",
    status: edits.length === 0 ? "na" : cadenceFound ? "pass" : "fail",
    detail:
      edits.length === 0
        ? "No edits to verify."
        : cadenceFound
          ? "Ran tests within 5 min after at least one edit."
          : "Edits weren't followed by a verification test run.",
    weight: 0.3,
  });

  // 3. Final state not catastrophically broken — at least one test passed.
  const grade = input.grade;
  if (!grade || grade.total === null) {
    signals.push({
      label: "Final state runs",
      status: "na",
      detail: "No grade available.",
      weight: 0.3,
    });
  } else {
    const passed = grade.passed ?? 0;
    signals.push({
      label: "Final state runs",
      status: passed > 0 ? "pass" : "fail",
      detail:
        passed > 0
          ? `${passed} test(s) passing on final submission.`
          : "Submission has zero passing tests.",
      weight: 0.3,
    });
  }

  return {
    key: "process",
    name: "Process",
    weight: 0.15,
    score: pillarScore(signals),
    signals,
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function pillarScore(signals: AcsSignal[]): number | null {
  const evaluable = signals.filter((s) => s.status !== "na");
  if (evaluable.length === 0) return null;
  const totalWeight = evaluable.reduce((s, sig) => s + sig.weight, 0);
  if (totalWeight === 0) return null;
  const earned = evaluable
    .filter((s) => s.status === "pass")
    .reduce((s, sig) => s + sig.weight, 0);
  return earned / totalWeight;
}

function computeComposite(pillars: AcsPillar[]): number | null {
  // If outcome can't be evaluated, the composite is meaningless — flag rather
  // than fake a number.
  const outcome = pillars.find((p) => p.key === "outcome");
  if (!outcome || outcome.score === null) return null;

  let totalWeight = 0;
  let earned = 0;
  for (const p of pillars) {
    if (p.score === null) continue;
    totalWeight += p.weight;
    earned += p.score * p.weight;
  }
  if (totalWeight === 0) return null;
  return Math.round((earned / totalWeight) * 100);
}

function bandFor(score: number | null): AcsResult["band"] {
  if (score === null) return "Insufficient Data";
  if (score >= 85) return "Excellent";
  if (score >= 70) return "Strong";
  if (score >= 55) return "Adequate";
  if (score >= 40) return "Needs Improvement";
  return "Poor";
}

function sessionDurationMs(input: EvaluationInput): number {
  if (!input.startedAt || !input.submittedAt) return 0;
  return new Date(input.submittedAt).getTime() - new Date(input.startedAt).getTime();
}

function estimateAcceptance(input: EvaluationInput): number | null {
  // Approximation: count Claude Code Edit/Write tool calls (proxy: each
  // accepted by the candidate since they had to approve in the TUI), divided
  // by total Edit/Write proposals in PreToolUse.
  const cli = input.events.filter((e) => e.event_type === "ai_tool_call");
  if (cli.length === 0) return null;

  const proposals = cli.filter((e) => {
    const p = (e.payload ?? {}) as Record<string, unknown>;
    return p.hookEvent === "PreToolUse" && ["Edit", "Write", "MultiEdit"].includes(String(p.toolName));
  }).length;
  const completions = cli.filter((e) => {
    const p = (e.payload ?? {}) as Record<string, unknown>;
    return p.hookEvent === "PostToolUse" && ["Edit", "Write", "MultiEdit"].includes(String(p.toolName));
  }).length;

  if (proposals === 0) return null;
  return Math.min(1, completions / proposals);
}

function collectRedFlags(input: EvaluationInput, pillars: AcsPillar[]): string[] {
  const flags: string[] = [];
  const grade = input.grade;
  const userPrompts = input.chats.filter((c) => c.role === "user");

  // Submitted with zero passing tests when tests exist
  if (grade && grade.total && grade.total > 0 && (grade.passed ?? 0) === 0) {
    flags.push("Submitted with zero tests passing.");
  }

  // Modified test files — possible attempt to weaken tests rather than fix
  // production code. Flag explicitly so reviewers eyeball the diff.
  const editedTestFiles = new Set(
    input.events
      .filter((e) => e.event_type === "file_edit")
      .map((e) => e.path)
      .filter((p): p is string => !!p && isTestPath(p))
  );
  if (editedTestFiles.size > 0) {
    flags.push(
      `Modified ${editedTestFiles.size} test file(s) — review the diff for weakened assertions.`
    );
  }

  // Very short session
  const dur = sessionDurationMs(input);
  if (dur > 0 && dur < 5 * 60 * 1000) {
    flags.push(`Session was only ${Math.round(dur / 60_000)} minute(s).`);
  }

  // Direct copy-paste pattern: very few prompts, very many file edits with
  // huge text inserts.
  const bigInserts = input.events.filter((e) => {
    if (e.event_type !== "file_edit") return false;
    const changes = (e.payload as Record<string, unknown> | null)?.changes;
    if (!Array.isArray(changes)) return false;
    return changes.some(
      (c) =>
        typeof c === "object" &&
        c !== null &&
        typeof (c as { text?: unknown }).text === "string" &&
        ((c as { text: string }).text.length ?? 0) > 200
    );
  }).length;
  if (bigInserts > 5 && userPrompts.length === 0) {
    flags.push("Many large pasted inserts but no AI chat — possible external copy.");
  }

  // No outcome data
  if (!grade || grade.total === null) {
    flags.push("Auto-grade unavailable — review test results manually.");
  }

  // Pillar-driven flags
  for (const p of pillars) {
    if (p.score !== null && p.score < 0.3) {
      flags.push(`Low ${p.name} pillar (${Math.round(p.score * 100)}%).`);
    }
  }

  return flags;
}

function isTestPath(path: string): boolean {
  // Common test conventions: `tests/` dirs, `test_*.py`, `*_test.go`,
  // `*.test.ts`, `*.spec.ts`. Conservative — matches the same patterns the
  // reviewer page uses for visual flagging.
  return (
    /(^|\/)(tests?|spec)\//.test(path) ||
    /(^|\/)test_[^/]+\.py$/.test(path) ||
    /[._-]test\.(ts|tsx|js|jsx|go|rb)$/.test(path) ||
    /[._-]spec\.(ts|tsx|js|jsx)$/.test(path)
  );
}

function collectHighlights(input: EvaluationInput, pillars: AcsPillar[]): string[] {
  const highlights: string[] = [];
  const grade = input.grade;

  if (grade && grade.total && grade.total > 0 && grade.passed === grade.total) {
    highlights.push(`All ${grade.total} tests passing on submission.`);
  }

  for (const p of pillars) {
    if (p.score !== null && p.score >= 0.85) {
      highlights.push(`Strong ${p.name} (${Math.round(p.score * 100)}%).`);
    }
  }

  const cliEvents = input.events.filter((e) => e.event_type === "ai_tool_call");
  if (cliEvents.length >= 5) {
    highlights.push(`Used Claude Code (${cliEvents.length} hook events captured).`);
  }

  return highlights;
}
