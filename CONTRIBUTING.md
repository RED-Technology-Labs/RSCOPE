# Contributing to R-SCOPE

Start with the [README](README.md) for platform prerequisites and local setup. For a bug, open an issue with the R-SCOPE version, operating system and architecture, steps to reproduce, and expected and actual behavior. Use a public or synthetic target and redact credentials and private evidence. For a feature, describe the use case, current gap and expected data source or workflow. Use the [security policy](SECURITY.md) for vulnerabilities.

## Development

1. Fork the repository and branch from `main`. Names such as `fix/dns-timeout` and `feat/snapshot-coverage` work well.
2. Run `npm ci`, then `npm run tauri -- dev` from the repository root.
3. Read the [architecture](docs/ARCHITECTURE.md), [coding standards](docs/CODING_STANDARDS.md) and [data model](docs/DATA_MODEL.md) before changing relevant code. Keep labels and presentation separate from evidence collection. Preserve provenance, timestamps, coverage and uncertainty. Keep dependencies, raw responses and fixture data within their intended scope.
4. Run the checks relevant to the change. Add reproducible fixtures for behavioral changes and update the affected docs.

```powershell
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
node --test scripts/evidence.test.mjs scripts/timeline.test.mjs scripts/navigation.test.mjs
npm run build
```

On Windows, build the application and run `node scripts/desktop-smoke.mjs target/release/rscope.exe`. The smoke test uses a temporary profile and a controlled public target. Live checks depend on DNS, RDAP and HTTPS availability. The [desktop packaging workflow](.github/workflows/desktop-packages.yml) builds native packages and checks startup on Linux and macOS.

Set `RSCOPE_EXPECT_VERSION` to verify the application version and `RSCOPE_SCREENSHOT_DIR` to an existing folder to capture the verified workspaces. The smoke test uses an absolute `RSCOPE_DATA_DIR` override to keep its SQLite database separate from the standard app profile.

For changes to intelligence rules, use deterministic fixtures and test negative matches. Keep historical evidence, direct measurements and inferred relationships distinguishable in the snapshot.

## Pull requests

Describe the behavior changed, relevant data and compatibility implications, and checks you ran. Include screenshots for visible changes. Keep secrets, private profiles, database dumps and generated binaries outside the pull request.

Use [Conventional Commits](docs/GIT_WORKFLOW.md). Examples include:

- `feat: add subdomain discovery`
- `fix: preserve DNS evidence on timeout`
- `docs: improve installation guide`
- `test: add investigation snapshot coverage`
- `refactor: simplify evidence correlation`
