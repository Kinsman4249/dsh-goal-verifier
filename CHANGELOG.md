# Changelog

## [Unreleased]

## [0.9.0] - 2026-12-31

### Changed

- Local package version now tracks release tags (0.8.8 for v0.8.8); release workflow validates and stamps npm plugin versions.

## [0.8.8] - 2026-12-29

### Changed

- Widened `engines.dsh` and DSH peer dependency ranges from exact `0.4.0-rc.1` to `^0.4.0-rc.1`, allowing DSH 0.4.0-rc.2 to load the fork. Upstream was checked at 0.7.0 and still declares exact rc.1.
- Regression-tested on DSH 0.4.0-rc.2 macOS desktop on 2026-12-29: typecheck + 129 tests pass; live `/api/goal-verifier/model-config` returns HTTP 200; row active after recomposition; README compatibility table updated.

## [0.8.7] - 2026-12-29

### Changed

- README comparison section converted from HTML details to a Markdown heading and the zh locale title aligned to "Goal Runner".

## [0.8.6] - 2026-12-28

## [0.8.5] - 2026-12-27

## [0.8.4] - 2026-12-27

### Changed

- Updated README.md compatibility and verification claims to personal testing only: DSH 0.4.0-rc.1 (129 tests and isolated Web loading; desktop pending), 0.3.0-rc.4 Linux web (87/87 tests), and 0.3.0-rc.5 Linux web (87 tests plus live status/model routes); removed unverified rc.1/rc.2 legacy claims.
- Updated LICENSE copyright holder, package.json author, and THIRD_PARTY_NOTICES attribution to Kinsman4249/Ethan Antonio while preserving upstream attribution.

## [0.8.3] - 2026-12-27

### Changed

- Added a `## Pinning for cybersecurity` note to README.md explaining that upstream fork iBobby-DSH-Plugins/dsh-goal-verifier commit f34c7ca (package 0.6.0) is pinned for cybersecurity reasons and the automated tooling chain checks downloaded upstream code.
- Genericized README install directions with direct GitHub and local-clone options using `<profile>` and `<path-to-repo>` placeholders.

## [0.8.2] - 2026-12-27

### Changed

- Added upstream attribution link to README.md naming iBobby-DSH-Plugins/dsh-goal-verifier.

## [0.8.1] - 2026-12-27

### Changed

- Added a `## DSH compatibility` table to README.md mapping tested DSH versions to release/branch and verification notes.

## [0.8.0] - 2026-12-27

### Added

- Added template scaffolding: `.github/workflows/release.yml` (bundles `.tar.gz` and `.zip` release assets), `lint-ascii.yml`, issue templates, PR template, `.gitattributes`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, and `SECURITY.md`.

## [0.7.1] - 2026-12-27

### Changed

- Added a "Changes in this fork" section to README.md highlighting the package rename, English-only rewrite, prompt fix, fork docs, and release history.

## [0.7.0] - 2026-12-27

### Changed

- Renamed the package to `@Kinsman4249/dsh-goal-verifier`; updated the bundle row, client module id and build banner, test assertion, package metadata, and README install URL and links.
- Rewrote README.md in English-only direct voice and removed README.en.md.

### Fixed

- Corrected the compiled goal-execution prompt quote to match its Markdown source.

## [0.6.0] - 2026-12-27

### Changed

- Refreshed the fork from upstream main `f34c7ca` (package 0.6.0) and rebased
  local documentation commits onto it.
- Upstream 0.6.0 declares `engines.dsh` and peer ranges for 0.4.0-rc.1,
  declares LLM map entries on `@deepseek-ai/dsh-llm/types`, handles `detached`
  job events, and adapts summary budgets to the 0.4.0 compaction trigger.
- Preserved the local fork notes and malware-review directive in `AGENTS.md`.
- Verified against 0.4.0-rc.1 runtime packages: typecheck passed and 129 tests
  passed.
- Legacy branch `linux-0.3` preserves the old fork pin at commit `f1c2af0`
  (package 0.2.1) for Linux web on DSH 0.3.0-rc.4/rc.5.

## [0.2.1-local.2] - 2026-12-26

### Changed

- Widened `engines.dsh` and DSH peer ranges to include `0.3.0-rc.5`.
- Verified against rc.5 runtime packages (87 tests pass) and installed the
  bundle on the macOS rc.5 Desktop profile alongside `dsh-goal-watchdog`.

## [0.2.1-local.1] - 2026-12-25

### Added

- Created the Kinsman4249 fork at upstream commit `a5bdee1`, package version
  0.2.1. No local code changes yet; the fork exists for future changes.
- Recorded that `engines.dsh` accepts rc.1/rc.2/rc.4 only and rc.5 rejects it.
