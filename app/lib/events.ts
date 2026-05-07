export const EVENT_TYPES = [
  "session_start",
  "session_end",
  "file_opened",
  "file_saved",
  "tab_switched",
  "file_time",
  "file_edit",
  "cursor_moved",
  "editor_scrolled",
  "terminal_command",
  "terminal_output",
  "test_run",
  "submission_grade",
  "submission_diff",
  "ai_tool_call",
] as const;

export type AssessmentEventType = (typeof EVENT_TYPES)[number];

export type AssessmentEvent = {
  type: AssessmentEventType;
  occurredAt: string;
  path?: string | null;
  payload?: Record<string, unknown>;
};
