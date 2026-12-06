# CI and pre-publication checks

Updated 2026-11-12.

- Automatic checks run for relevant changes on `main` and ready pull requests targeting `main`.
- Feature-branch pushes do not duplicate their PR checks. Draft PRs wait until `ready_for_review`.
- New commits cancel superseded branch/PR verification. Version-tag checks are not cancelled.
- Documentation and Work Graph metadata alone do not start automatic check runs.
- Full test commands, matrices and job dependencies are preserved.

Version tags (`v*`) and manual dispatch run every existing check job without path filtering. Before a manual production deployment, run the full workflow (`check.yml`) with **Run workflow** on the exact source revision and wait for every required job to succeed. A queued, skipped, cancelled or billing-blocked full check is not a successful release check. Existing local/server preflight commands remain required.

The separate website Pages workflow is unchanged. Tizen Plus only starts for its code and shared web/build/translation inputs; manual dispatch and tags run its complete suite.

The Google TV job also builds the standalone Android Plus debug APK and runs its package/privacy, native URL-policy and JavaScript transport/session tests through `tools/check.sh android`. This preserves the original Android checks and adds the Plus target. The emulator-only acceptance script is documented in `android/plus/README.md`; it uses fake cinema packages, a local fixture server and fake sessions, with no real MyShows writes.

Website publication runs automatically in the upstream repository. A fork opts in by enabling GitHub Pages and setting its repository variable `PUBLISH_WEBSITE` to `true`. This condition only gates website deployment; all application checks still run.

Where a workflow publishes artifacts, publication remains after its checks. Changes to CI scheduling do not authorize a production deployment, SMS send, signature change or billing change.
