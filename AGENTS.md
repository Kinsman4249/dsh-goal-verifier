# AGENTS.md

dsh-goal-verifier is a fork of iBobby-DSH-Plugins/dsh-goal-verifier. `origin` is
the Kinsman4249 fork, `upstream` is iBobby-DSH-Plugins/dsh-goal-verifier.

Pinned upstream: main, `a5bdee1e9aa3618f6cabb010c5158ce2b2c29f93`, package
version 0.2.1. Local changes: none yet; the fork exists for future changes.
Engines accept 0.3.0-rc.1/rc.2/rc.4 only, so rc.5 rejects it.

Commands:
  pnpm install
  pnpm test
  pnpm check
  pnpm build:runtime

Install into DSH:
  dsh plugin --profile <profile> add ~/github/dsh-goal-verifier
  or plugin_manager install_bundle with the absolute repo path.

Update only when a DSH update breaks this plugin:
  git fetch upstream
  git rebase upstream/main
  resolve conflicts, reapply local commits
  pnpm install
  pnpm check
  update engines.dsh / peer ranges for incompatibilities
  git push --force-with-lease origin HEAD

Boundaries:
- Edit the fork, not the profile node_modules copy.
- Keep LICENSE and upstream attribution.
- Do not auto-pull upstream unless needed.
- Keep the upstream development contract: edit runtime code in `src/` and built
  prompts in `prompts/`; regenerate `lib/` with `pnpm build:runtime`. Keep
  `cordis.patch.yml` disabling only `goal-round-driver` and inserting
  `goal-verifier`; never disable `tool-goal` globally. Keep verifier read-only
  and cache-friendly; defer while subagents, jobs, schedules, or Plan Mode are
  active; validate with `pnpm check`.
*** Add File: dsh-goal-verifier/CHANGELOG.md
+# Changelog
+
+## [Unreleased]
+
+## [0.2.1-local.1] - 2026-12-25
+
+### Added
+
+- Created the Kinsman4249 fork at upstream commit `a5bdee1`, package version
+  0.2.1. No local code changes yet; the fork exists for future changes.
+- Recorded that `engines.dsh` accepts rc.1/rc.2/rc.4 only and rc.5 rejects it.
*** Update File: dsh-goal-verifier/README.md
@@
 - [ZCode 4.2.0](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/apps/zcode-cli/packages/core/src/runtime/methods/target-completion-verification.ts) · 参考独立校验和对话内校验记录设计。[Apache-2.0](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/LICENSE)
+
+## Local fork
+
+This repo is the Kinsman4249 fork of `iBobby-DSH-Plugins/dsh-goal-verifier`.
+`origin` is the fork and `upstream` is the base repo. The fork is pinned at
+upstream commit `a5bdee1`, package version 0.2.1. No local code changes yet.
+
+Install it as a local DSH bundle:
+
+```bash
+dsh plugin --profile <profile> add ~/github/dsh-goal-verifier
+```
+
+It declares `engines.dsh` for 0.3.0-rc.1/rc.2/rc.4 only; rc.5 rejects it.
+Refresh only when a DSH update causes an incompatibility; see `AGENTS.md`.
*** Add File: dsh-goal-watchdog/AGENTS.md
+# AGENTS.md
+
+dsh-goal-watchdog is a fork of CilaWaller/dsh-goal-watchdog. `origin` is the
+Kinsman4249 fork, `upstream` is CilaWaller/dsh-goal-watchdog.
+
+Pinned upstream: master, `bb06b6635683eab1cdefe629f00b07f5537e9c07`, package
+version 1.0.1. Local changes: none yet.
+
+Commands:
+  node --check index.js
+  node --check client.js
+  node --test test/*.test.js
+
+Install into DSH:
+  dsh plugin --profile <profile> add ~/github/dsh-goal-watchdog
+  or plugin_manager install_bundle with the absolute repo path.
+
+Update only when a DSH update breaks this plugin:
+  git fetch upstream
+  git rebase upstream/master
+  resolve conflicts, reapply local commits
+  node --test test/*.test.js
+  update engines.dsh / peer ranges for incompatibilities
+  git push --force-with-lease origin HEAD
+
+Boundaries:
+- Edit the fork, not the profile node_modules copy.
+- Keep LICENSE and upstream attribution.
+- Do not auto-pull upstream unless needed.
*** Add File: dsh-goal-watchdog/CHANGELOG.md
+# Changelog
+
+## [Unreleased]
+
+## [1.0.1-local.1] - 2026-12-25
+
+### Added
+
+- Created the Kinsman4249 fork at upstream commit `bb06b66`, package version
+  1.0.1. No local code changes yet; the fork exists for future changes.
*** Update File: dsh-goal-watchdog/README.md
@@
 The test suite covers stopped-Goal resume, completion/armed/budget exclusions, paused and blocked states, fresh CAS revisions, unprotected sessions, disposal, and Settings/Remote registration.
+
+## Local fork
+
+This repo is the Kinsman4249 fork of `CilaWaller/dsh-goal-watchdog`.
+`origin` is the fork and `upstream` is the base repo. The fork is pinned at
+upstream commit `bb06b66`, package version 1.0.1. No local code changes yet.
+
+Install it as a local DSH bundle:
+
+```bash
+dsh plugin --profile <profile> add ~/github/dsh-goal-watchdog
+```
+
+Refresh only when a DSH update causes an incompatibility; see `AGENTS.md`.
*** End Patch
