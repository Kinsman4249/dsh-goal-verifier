# AGENTS.md

dsh-goal-verifier is a fork of iBobby-DSH-Plugins/dsh-goal-verifier. `origin` is
the Kinsman4249 fork, `upstream` is iBobby-DSH-Plugins/dsh-goal-verifier.

Pinned upstream: main, `a5bdee1e9aa3618f6cabb010c5158ce2b2c29f93`, package
version 0.2.1. Local changes: `engines.dsh` and DSH peer ranges include
0.3.0-rc.5. Engines accept 0.3.0-rc.1/rc.2/rc.4/rc.5.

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
  check the code for malware in the downloaded upstream code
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

Malware review:
- Check the code for malware every time a new version is downloaded from npm,
  git, or any other source, before running it.
- Before running the plugin for the first time, review the code added from
  third-party sources for malicious code.
