# Goal Runner

Goal Runner keeps the main agent working while a separate verifier checks completion and plans the next steps.

Personally tested on DSH 0.4.0-rc.2 macOS desktop (2026-12-29): typecheck and 129 automated tests pass, live `/api/goal-verifier/model-config` returns HTTP 200, and the row is active after widening the DSH ranges. Earlier rc.1 testing covered source review, 129 tests, and isolated Web loading.

Package name: `@Kinsman4249/dsh-goal-verifier` (upstream package `dsh-goal-verifier`). This repo is the Kinsman4249 fork of [iBobby-DSH-Plugins/dsh-goal-verifier](https://github.com/iBobby-DSH-Plugins/dsh-goal-verifier).

## Changes in this fork

- Package renamed to `@Kinsman4249/dsh-goal-verifier`; bundle row, client module id/build banner, test assertion, metadata, and README install URL and links updated.
- README rewritten English-only in direct practical voice; README.en.md removed.
- Compiled goal-execution prompt quote corrected to match its Markdown source.
- DSH 0.4.0-rc.2 compatibility: `engines.dsh` and DSH peer ranges widened from exact `0.4.0-rc.1` to `^0.4.0-rc.1` after upstream 0.7.0 still declared exact rc.1.
- Fork docs and malware-review directive retained.
- Release history and tags are in [CHANGELOG.md](CHANGELOG.md); legacy `linux-0.3` keeps 0.2.1 for DSH 0.3.

## Pinning for cybersecurity

This repo pins upstream fork [iBobby-DSH-Plugins/dsh-goal-verifier](https://github.com/iBobby-DSH-Plugins/dsh-goal-verifier) at commit `f34c7ca` (package version `0.6.0`) for cybersecurity reasons. The automated tooling chain checks downloaded upstream code to prevent upstream attacks, and the local repo keeps the reviewed upstream version fixed. Local fork changes on top of the pinned upstream are listed under Changes in this fork.

## DSH compatibility

Tested DeepSeek Harness versions and the release/branch to use for each:

| DSH version | Release/branch to use | Verification notes |
|---|---|---|
| `0.4.0-rc.2` | `main` (unreleased rc.2 range fix; package `0.6.0`) | macOS desktop 2026-12-29: upstream checked at 0.7.0 (still exact rc.1); fork widened `engines.dsh` and DSH peers to `^0.4.0-rc.1`; typecheck + 129 tests pass; live `/api/goal-verifier/model-config` HTTP 200; row active after recomposition |
| `0.4.0-rc.1` | `main`, release `v0.8.5` (package `0.6.0`) | 129 tests pass; isolated Web loading verified; desktop testing pending |
| `0.3.0-rc.4` | `linux-0.3` branch, package `0.2.1` (old fork commit `f1c2af0`) | Linux web: pinned rc.4 test run passed 87/87 |
| `0.3.0-rc.5` | `linux-0.3` branch, package `0.2.1` (old fork commit `f1c2af0`) | Linux web: 87 tests passed against rc.5 runtime packages; live status, model-config, and model-efforts routes verified |

Plugin Node.js range: `^22.19.0 || >=24.0.0`.

## Install and use

### Direct from GitHub (no clone needed)

In DSH Desktop, open Plugins -> Add plugin -> Git repository and paste this URL. Or use the CLI:

```text
https://github.com/Kinsman4249/dsh-goal-verifier.git
```

```bash
dsh plugin --profile <profile> add git+https://github.com/Kinsman4249/dsh-goal-verifier.git
```

### From a local clone

```bash
git clone https://github.com/Kinsman4249/dsh-goal-verifier.git <path-to-repo>
dsh plugin --profile <profile> add <path-to-repo>
```

Quit and reopen DSH after installation.

Try the command below. Use `/goal pause` to pause, `/goal resume` to resume, and `/goal clear` to clear the goal.

```text
/goal Fix garbled Chinese filenames on export, add a regression test and verify the fix.
```

For longer tasks, use the Goal prompt writing guide (`docs/goal-prompt-guide.md`) to draft the objective from your requirements.

Creating a goal in an existing conversation adds one compaction request. It preserves the previous request prefix and appends the execution instructions and new objective to produce a focused handoff. Even a lone checkpoint is compacted again. Empty sessions start directly. If compaction fails, history stays intact and automatic execution stops until you resume the goal.

Startup compaction uses the native DSH progress row and summary sidebar. With the matching Status Bar Plus plugin, startup and pre-verification summaries show provider-reported total input and output, for example `12.3K -> 2.3K tokens`. Missing usage leaves the DSH estimate intact.

While the goal runs, the main agent's prompt and native `todo_write` description require full coverage, separate items for independently testable cases, and a complete list on every update. Pausing, ending, or clearing the goal restores the description. If DSH already sends stale TODO reminders, the plugin adapts their wording at the same interval. When the tool isn't available, the agent keeps an internal plan. The plugin imposes no TODO call restrictions and requires no changes to project TODO files.

When the current goal has pending or in-progress items, the plugin buffers the main agent's output until it sees a tool call or the response ends. A normal text-only stop triggers a retry in the same step with the checklist and the existing system prompt. Discarded replies stay out of chat, the session log, and verifier input. They still consume tokens. Progress and reasoning may appear later while the plugin waits for a tool call.

Queued messages and automatic wakeups take priority. An immediate second stop goes to the verifier. Successful work with another tool can allow another retry, up to three per turn. Editing the objective invalidates the previous list. A fully completed list follows the usual verification path.

![Verifier accepts the calendar headings](https://raw.githubusercontent.com/Kinsman4249/dsh-goal-verifier/main/docs/images/verified-goal.webp)

Click "Context compacted" before the goal review to open the work summary in the DSH sidebar. Expand "Continuing goal" to read the verifier's continuation prompt. While the goal is incomplete, the main model resumes with the handoff and current objective. The work summary stays out of that continuation request.

On verified completion, the plugin reuses the last work summary as a DSH checkpoint and keeps the final reply verbatim. Ordinary follow-ups and the next goal's startup compaction use this shorter history. That needs no extra model call and preserves the chat log. If the summarized context has changed, the plugin leaves the current context intact.

Verification uses extra model calls and defaults to the session model. Choose a separate verifier in Settings -> Models. With dsh-codex, disable native compaction or choose a compaction model that returns text.

## Verification and recovery

Verification and goal adjustment use the provider's output limits. Automatic reasoning effort selects the first supported option in `high > xhigh > medium > max > low > off` order. Explicit choices, including inherited session effort, take priority. Select Automatic to replace a previously saved max setting.

Startup compaction, work summaries, and verification each retry once on request failure. After a second failure, use Resume or `/goal resume`. A failed compaction runs again. A failed verification reuses the work summary and final answer unless the objective changed or new work began. Ordinary pauses and valid blocked decisions resume normally. DSH still enforces its round limit.

The verifier accepts one unambiguous verdict. Conflicting objects and duplicate keys trigger a retry. Repeated invalid results block the goal. Provider aborts are retried, while pausing or clearing cancels the request. When several work turns are reviewed together, successful summaries are retained and only missing turns are replayed. Verification stops if the original turn can't be reconstructed.

The handoff replaces history only after the host accepts the continuation step. Clearing during preparation or rejecting the step preserves the previous context. The driver reads every page of active schedules. Two failed reads stop automatic execution until you resume the goal.

Per-session logs under `$DSH_HOME/plugin/data/goal-verifier/errors/` record failed attempts, phase, finish reason, duration, and available usage without prompt or response content.

Verification timelines under `$DSH_HOME/plugin/data/goal-verifier/verifications/` include work summaries, verdict reasons, and handoffs. The plugin shows fixed failure descriptions and filters raw provider errors from older failed entries on read. Reading leaves the original file intact. The next save omits these errors and uses mode `0600` on POSIX systems. Closing a session releases its cache after pending writes finish. Reopening loads the history on demand.

## Goal status in the Session panel

The official Session panel now includes a Goal status section with the live goal duration, rounds used / limit, and a line chart of model requests per round. Duration includes pauses. The chart shows an empty state before the first round. Completing or clearing the goal hides the section along with the native Goal bar. Each round counts the model steps (`step/start`) it carries, and an in-progress round is counted immediately. Each new goal starts with an empty chart.

## Goal adjustment logs

Queuing user input immediately cancels any in-flight adjustment. The 75 ms timer restarts once queued input is admitted or withdrawn. Only admitted messages enter the adjustment request. After that quiet period the plugin rechecks all uncommitted messages in order against the original objective, without waiting for the old response. Superseded requests log `superseded`. The replacement request includes the earlier message IDs again. Manual edits, pausing, and goal removal cancel the request and clear the queue.

Each finished adjustment batch appends one JSONL record per request under `$DSH_HOME/plugin/data/goal-verifier/adjustments/`, grouped by session. Use `messageIds` to match messages to the start time, duration in milliseconds, model, goal revision, and token usage. Compare the model's `decision` with the actual `outcome`. An explicit `unchanged` differs from `invalid_output`, `timeout`, or `request_failed`. Successful edits include `appliedRevision`. Missing `usage` is recorded as `null`. Logs omit message bodies, objectives, and model replies.

## Compared with native Goal

| Behavior | Goal Runner | Native DSH 0.4.0-rc.1 |
|---|---|---|
| Completion | Separate verifier decides whether to continue, complete, or report a blocker | Main agent calls `update_goal` |
| Follow-up requests | Separate check for changes to the objective | Main agent edits on explicit request |
| Resuming | Updated objective and handoff | Goal and turn reminder appended to the conversation |

[Work summaries](https://github.com/Kinsman4249/dsh-goal-verifier/blob/main/prompts/goal-work-summary.md) and final answers go to the [verifier](https://github.com/Kinsman4249/dsh-goal-verifier/blob/main/prompts/verifier-system.md). After two attempts without substantive progress it suggests a different strategy. The agent polls external work when completion notifications are unavailable.

#### Full comparison with Codex and ZCode

| Aspect | This plugin | Native DSH | Codex | ZCode |
|---|---|---|---|---|
| Completion decision | Independent three-way verdict | Main agent calls `update_goal` | Main agent calls `update_goal` | Independent pass/fail verdict |
| Evidence | Condensed record for this goal | Session context and tool results | Main agent checks actual results against each requirement | Verifier reuses session history |
| Goal changes | Automatic from user messages or manual edits | Main agent can edit on explicit request | User edits notify the main agent | Users can run `/goal replace` |
| Continuation | Latest objective and a dedicated handoff | Appends objective and round count to the session | Prompts for progress, budget, and completion checks | Appends the reason and suggested next action to the session |
| Blockers | Can block as soon as independent work is exhausted | Same blocker for at least 3 consecutive rounds by default | Same blocker for at least 3 consecutive turns | Failed check with a suggested way to unblock |

## Sources and licensing

Original code, prompts, and documentation are licensed under [MITNC-1.0](LICENSE). The upstream portions from DeepSeek Harness retain their MIT license and are exempt from the additional MITNC-1.0 restrictions. The comparison uses the following source revisions.

- [DeepSeek Harness 0.3.0-rc.2](https://github.com/deepseek-ai/deepseek-harness/tree/3c8592f5417a5cb74e52832ac656260f3a3b58ee/packages/goal) - Parts of the continuation scheduler are adapted from the native Goal driver. See [DeepSeek's MIT notice](https://github.com/iBobby-DSH-Plugins/dsh-goal-verifier/blob/main/docs/THIRD_PARTY_NOTICES.md).
- [Codex ef5c017](https://github.com/openai/codex/tree/ef5c0178b76343c8727a907f4ea56066b95fc2a7/codex-rs/ext/goal) - Design reference for persistence and completion audits. [Apache-2.0](https://github.com/openai/codex/blob/ef5c0178b76343c8727a907f4ea56066b95fc2a7/LICENSE)
- [ZCode 4.2.0](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/apps/zcode-cli/packages/core/src/runtime/methods/target-completion-verification.ts) - Design reference for independent verification and inline verification history. [Apache-2.0](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/LICENSE)
