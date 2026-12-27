/** Only plugin-owned diagnostics may appear in a failed review, including on cold reload. */
export const GOAL_FAILURE = {
  verification: 'Goal verification request failed.',
  summary: 'Goal work summary failed.',
  history: 'Cannot reconstruct the original turn for the missing Goal summary.',
  schedules: 'Unable to confirm active scheduled tasks.',
  startup: 'Goal startup compaction failed',
  noRoute: 'No provider/model route available for goal verification.',
  truncated: 'verifier response truncated at maxTokens',
  invalid: 'Goal verifier returned an invalid JSON verdict.',
  toolCall: 'Goal verifier attempted to call tools instead of returning a JSON verdict.',
  context: 'Insufficient context for Goal summary.',
  opaque: 'Goal requires a text summary. Disable native Codex compaction or configure a text summarizer.',
} as const

type FailureReason = (typeof GOAL_FAILURE)[keyof typeof GOAL_FAILURE]
const publicReasons = new Set<string>(Object.values(GOAL_FAILURE))

export function safeFailureReason(value: unknown, fallback: FailureReason = GOAL_FAILURE.verification): string {
  return typeof value === 'string' && publicReasons.has(value) ? value : fallback
}
