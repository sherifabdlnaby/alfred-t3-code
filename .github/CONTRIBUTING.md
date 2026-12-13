# Contributing

Read the [Code of Conduct](CODE_OF_CONDUCT.md) first.

## Development setup

See the [README's Development section](../README.md#development).

## Pull requests

- Keep changes focused and atomic
- Use descriptive PR titles (they feed into release notes)
- Add **one bump label** so the release gate knows what to cut on merge:
  - `major` / `minor` / `patch`: semver bump
  - `skip-release`: merge without tagging (CI, docs-only, chore)
- Category labels (`feature`, `bug`, `docs`, `ci`, …) group the generated release notes; the autolabeler applies many of them from the title/files
- The bump gate fails a PR that has no bump label. If someone merges it anyway, the release cuts a `minor`.
