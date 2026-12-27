// src/errors.ts
/** Only plugin-owned diagnostics may appear in a failed review, including on cold reload. */
const GOAL_FAILURE = {
	verification: "Goal verification request failed.",
	summary: "Goal work summary failed.",
	history: "Cannot reconstruct the original turn for the missing Goal summary.",
	schedules: "Unable to confirm active scheduled tasks.",
	startup: "Goal startup compaction failed",
	noRoute: "No provider/model route available for goal verification.",
	truncated: "verifier response truncated at maxTokens",
	invalid: "Goal verifier returned an invalid JSON verdict.",
	toolCall: "Goal verifier attempted to call tools instead of returning a JSON verdict.",
	context: "Insufficient context for Goal summary.",
	opaque: "Goal requires a text summary. Disable native Codex compaction or configure a text summarizer."
};
const publicReasons = new Set(Object.values(GOAL_FAILURE));
function safeFailureReason(value, fallback = GOAL_FAILURE.verification) {
	return typeof value === "string" && publicReasons.has(value) ? value : fallback;
}
export { GOAL_FAILURE, safeFailureReason };

//# sourceMappingURL=errors.js.map