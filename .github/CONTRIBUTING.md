# Contributing

Read the [Code of Conduct](CODE_OF_CONDUCT.md) first.

## Development setup

See **Development** in the [README](../README.md).

## Pull requests

- PR titles become the release notes, so say what changed for the user.
- Add **one bump label** so the release gate knows what to cut on merge:
  - `major` / `minor` / `patch`: semver bump
  - `skip-release`: merge without tagging (CI, docs-only, chore)
- Category labels (`feature`, `bug`, `docs`, `ci`, …) group the generated release notes; the autolabeler applies many of them from the title/files
- The bump gate fails a PR that has no bump label. If someone merges it anyway, the release cuts a `minor`.
