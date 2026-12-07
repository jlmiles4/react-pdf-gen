# GitHub workflows

The checked-in GitHub Actions workflows validate changes and publish the tracked PDF when a release tag passes verification.

## Continuous integration

[`ci.yml`](../../.github/workflows/ci.yml) runs on pull requests and pushes to `main`. It uses Node 24, installs Poppler and dependencies with the frozen lockfile, then runs `pnpm test`, `pnpm typecheck`, and `pnpm pipeline`. It uploads the generated PDF as a workflow artifact retained for seven days. A push to `main` triggers CI; it does not trigger the release workflow.

## PDF releases

[`release.yml`](../../.github/workflows/release.yml) runs on tag pushes matching `v*`. It requires an annotated tag whose signature GitHub verifies, whose name equals `v` plus the tagged `package.json` version, and whose commit is an ancestor of `origin/main`. It also checks the local and remote tag objects match.

The workflow installs dependencies with the frozen lockfile, runs tests and typecheck, then rebuilds the PDF and compares its extracted text with the PDF committed at the tag. A passing comparison stages the exact tagged PDF, `NOTICE`, `LICENSE`, and a `SHA256SUMS` file. This text comparison does not verify that the rebuilt and tagged PDFs are visually or byte-identical.

The workflow creates a draft GitHub release, uploads those four assets, verifies the asset names, and publishes it as the latest release. It refuses to replace an existing published release. An existing draft can be resumed only if its existing assets are among the expected names and match the staged files byte for byte.
