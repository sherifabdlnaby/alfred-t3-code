# AGENTS.md

## Toolchain (mise)

This project uses [**mise**](https://mise.jdx.dev) to pin tools, expose tasks, and wire git hooks. `mise.toml` is the source of truth. Don't install tools by hand or add ad-hoc scripts; add a mise tool or task instead.

**Setup** (once, and per new worktree): `mise run setup`. It also checks the prerequisites mise cannot install (`[doctor.checks]` in `mise.toml`; `mise doctor project` runs them alone). When the shell says the setup is stale, run it again.

Run `mise run check` and `mise run test` before you call work done. The README's Development section describes the tasks; `mise tasks` lists them and `mise run <task> --help` shows a task's flags. Prefer `mise run <task>` over calling the tool directly, so local, hooks, and CI stay in sync.

## Git hooks (hk)

`mise run setup` installs the hooks (on Git 2.54+ they live in git config, so an empty `.git/hooks/` does not mean no hooks). Commits run the [hk](https://hk.jdx.dev) commit gates on staged files, and a push runs the push gates and the tests; CI runs the gates as `mise run check`, so a green commit is not yet a green CI. Fix failures with `mise run check --fix`. For a shorter loop, target steps with `mise run check --step <name>` or skip them with `--skip-step <name>`. Don't disable steps or skip hooks to push a commit through.

## Releases

Merging to `main` with a bump label (`major` / `minor` / `patch`) tags, builds the `.alfredworkflow`, attests provenance, and publishes a GitHub Release. Use `skip-release` when the change should not cut a version. Category labels (`feature`, `bug`, `docs`, `ci`, …) only group the generated notes. For a release candidate, run the Release workflow in GitHub Actions with `prerelease: true`.

## Project notes

- `src/` is the workflow as Alfred loads it. Link `src/` into Alfred's workflows folder to work on the installed copy; Alfred writes your Configure Workflow values to `src/prefs.plist` (gitignored, never built).
- The scripts run on `osascript` (JavaScript for Automation) and zsh, so `mise run test` needs macOS; CI runs it on a macOS runner.
- `src/shared.js` holds the code every script shares, loaded with `eval`. Code in it must use `function`, not top-level `const`/`let`, to be visible to the scripts.
- The scripts read a snapshot of the projects and threads that `src/data.js` saves in Alfred's workflow cache. A snapshot older than `SNAPSHOT_FRESH_SECONDS` (in `src/shared.js`) is shown, then rebuilt in the background; Alfred reruns the script filter until the rebuild ends. Projects come from T3 Code's database, because `t3` cannot list them; every change goes through `t3`.
- Alfred passes every Configure Workflow setting to every script as an environment variable. A new setting must not share a name with a variable `run.sh` reads.
- Tests and `mise run demo:on` use the made-up T3 Code in `tests/demo.py` (`T3CODE_HOME`, `T3_BIN`); never point them at a real T3 Code.
- `info.plist` carries a placeholder version (`1.3.37`). `mise run build --version vX.Y.Z` stamps the real version into a throwaway copy at build time, then restores the placeholder. Git tags are the source of truth for shipped versions.

## Extending the setup

Where the setup lives:

- **`mise.toml`**: the source of truth for `[tools]`, `[tasks]`, `[env]`/`[vars]`, `[settings]`, `[hooks]`, and prerequisite `[doctor.checks]`.
- **`mise fmt`** after each edit of `mise.toml`: the `mise` lint step fails on an unformatted file.
- **`mise.lock`**: resolved versions plus checksums for every platform. Commit it; regenerate with `mise lock` after a `[tools]` change.
- **`.config/mise/`**: project-local state, like the gitignored setup stamp that `setup` writes and the `enter` hook reads. File tasks (for logic longer than a few lines) live in `.config/mise/tasks/`. `.config/mise/tasks/shared.toml` holds the tasks that are the same in every repo (`mise.toml` links to it with `[task_config] includes`): do not edit it. A task of this repo goes in `mise.toml`, and it replaces a shared task of the same name.
- **`[vars] setup_version`** in `mise.toml`: raise it when a setup step or a `[doctor.checks]` entry changes, so every checkout runs `mise run setup` again.
- **`.config/hk.pkl`**: the pre-commit and `check` pipeline (linters and formatters, in Pkl). Add or edit a lint step here, in the commit or push tier; linter configs live beside it in `.config/` (zizmor's stays at `.github/zizmor.yml`).
