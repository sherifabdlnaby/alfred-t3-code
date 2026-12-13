# T3 Code Alfred Workflow

[![GitHub Version][shield-version]][gh-releases]
[![GitHub All Releases][shield-downloads]][gh-releases]
[![GitHub][shield-license]][license-mit]

Start [T3 Code][t3code] threads and send messages to them from [Alfred][alfred], without opening T3 Code.

## Requirements

- macOS, with the tools it ships: `osascript`, `sqlite3`, `sips`, `plutil`.
- [Alfred][alfred] 6 with the Powerpack (workflows need it).
- [T3 Code][t3code], running, with its `t3` command at `~/.local/bin/t3` (T3 Code installs it there).
- `git`, for **New project** and for starting a thread in a worktree.

> [!IMPORTANT]
> **This Mac only.** The workflow does not reach linked environments (`t3 environment list`, e.g. a cloud machine). The `t3` commands it uses (`thread list`, `thread start`, `thread send`, `project add`) have no option to pick an environment, and T3 Code's database on this Mac holds only this Mac's projects and threads. The local T3 Code server can reach linked environments, but only for clients that sign in with OAuth. Support can come from an environment option in `t3`, or from the workflow signing in to T3 Code.

### Tested with

| macOS | Alfred | T3 Code | Date |
| --- | --- | --- | --- |
| 27.2.1 | 6.0.6 | 0.1.17-nightly.20261212.6120 | 2026-12-12 |

To re-test after an update, run `/retest` in Claude Code from this repo. It runs the tests, checks the `t3` commands and T3 Code's database the workflow reads, and adds a row here when all of it passes.

## Installation

Download the [latest release][gh-latest-release] and open the `.alfredworkflow` file.

Every release bundle ships with a build provenance attestation. To verify it came from this repo's CI before installing:

```bash
gh attestation verify alfred-t3-code-<tag>.alfredworkflow --owner sherifabdlnaby
sha256sum --check checksums.txt
```

### Cutting a release

The release pipeline tags each merge to `main` from the PR's bump label (`major`, `minor`, `patch`, or `skip-release`). See [CONTRIBUTING.md](.github/CONTRIBUTING.md).

## Usage

- `t3 <message>`: the first row starts a new thread in your last project. The rows below are your threads, open ones first. `↩` on a thread sends the message to it.
  - `⇥` on **New thread**: pick another project
  - `⌘↩`: start the thread in a new git worktree (on a thread: open it in T3 Code)
  - `⌥↩`: start or send, then open the thread
  - `⌘1` … `⌘9`: pick a row directly
- `t3ui`: opens the T3 Code window: the same rows, kept up to date, the selected thread's messages, and a message box. `⌘[` / `⌘]` switch the project for a new thread, `⌘O` opens the selected thread.

### In the message

| Write | What it does |
| --- | --- |
| `@name` | Shows every project, thread and repo whose name has `name`. A repo that is not in T3 Code yet shows as **New project**; picking it adds it to T3 Code. |
| `?question` | Waits for the reply and shows it in Large Type (and copies it). In the window, the reply shows in the preview. |
| `!sonnet`, `!opus`, `!fable` | Picks the newest model whose id has that word, or the exact id (`!claude-opus-4-8`). It skips models you hid in T3 Code. |
| `!low` … `!max`, `!ultrathink` | Sets the effort. |
| `!fast` | Turns on fast mode. |

Without a model token, effort and fast apply to the row's own model: the thread's, the project's default, or T3 Code's default. On a thread, the tokens change its model before the workflow sends the message. Other `!words` stay in the message.

```text
t3 ?why is CI red !sonnet !high @pay
  payments-api                 Ask (sonnet-5-5 · high): why is CI red
  Add partial refunds          Ask (sonnet-5-5 · high): why is CI red  ·  Needs your answer · payments-api
```

## Configuration

Open **Configure Workflow...** in Alfred Preferences:

- **Keyword** and **Window keyword**: `t3` and `t3ui` by default.
- **Window**, **Threads**, **Repos**, **Ask**, **Notifications**: turn each part on or off.
- **Threads shown**: how many threads `t3` shows. `@name` searches all of them.
- **Repo folders**: where to look for git repos that are not in T3 Code yet (3 levels deep).
- **Extra models**: `provider:model` ids that `!name` can pick before any thread uses them, for example `opencode:openai/gpt-6-sol-fast`.
- **T3 Code data folder** and **t3 command**: only when T3 Code is not in its usual place.

## How it works

```text
data.js ─┬─ T3 Code's database (read only) ── projects
         ├─ t3 thread list ────────────────── threads and their status
         ├─ T3 Code's settings.json ────────── default model, providers, hidden models
         └─ git repos in Repo folders
             │
             ▼
       snapshot.json (cache) ──▶ t3 and the window read it at once
                                 and refresh it in the background when it is older than 5 seconds

↩ ──▶ run.sh ──▶ t3 thread start / thread send / project add
```

The `t3` command has no way to list projects, so the workflow reads them from T3 Code's database. It never writes to it: every change goes through `t3`. A T3 Code update that changes the database can break the project list until a workflow update follows it.

`mise run bench` prints how long each step takes, with and without the cache, on demo data and on your T3 Code.

## Development

This repo uses [**mise**](https://mise.jdx.dev) to pin its tools (Python for the tests, hyperfine, linters), expose tasks, and wire git hooks, so everyone builds with the same versions and commands.

<details>
<summary><b>Install mise (first time on this machine)</b></summary>

```sh
brew install mise          # or: curl https://mise.run | sh
echo 'eval "$(mise activate zsh)"' >> ~/.zshrc   # bash: mise activate bash >> ~/.bashrc
mise doctor                # confirm the install is healthy
```

See the [installation docs](https://mise.jdx.dev/installing-mise.html) for other platforms.

</details>

Set up the project from the repo root:

```sh
mise run setup  # install pinned tools (git hooks self-install via mise)
```

To work on the installed workflow, link `src/` into Alfred's workflows folder in place of the installed copy.

Everyday commands:

| Command                                  | What it does                                                                         |
| ---------------------------------------- | ------------------------------------------------------------------------------------ |
| `mise run check` (alias `mise run lint`) | Run all linters, formatters, and validators. Add `--fix` to auto-fix.                |
| `mise run test`                          | Run the tests against made-up T3 Code data (`tests/demo.py`). Needs macOS.           |
| `mise run bench`                         | Time each step, with and without the cache.                                          |
| `mise run demo:on` / `demo:off`          | Point the installed workflow at the made-up data, for screenshots, and back.         |
| `mise run build`                         | Zip the `.alfredworkflow` (without your Configure Workflow values).                  |
| `mise run clean`                         | Remove `build/`.                                                                     |
| `mise tasks`                             | List every available task.                                                           |

Run `mise run <task> --help` for a task's options.

`mise run setup` also installs git hooks (via [hk](https://hk.jdx.dev), configured in `.config/hk.pkl`). On **commit**, hk formats and lints your staged files; a **push** runs the slower gates. CI runs both as `mise run check`, and the tests on macOS. Skip the hooks for a WIP commit with `git commit --no-verify`.

## Issues

File bugs or feature requests on [GitHub issues][gh-issues].

## License

[MIT][license-mit]

[alfred]: https://www.alfredapp.com
[gh-issues]: https://github.com/sherifabdlnaby/alfred-t3-code/issues
[gh-latest-release]: https://github.com/sherifabdlnaby/alfred-t3-code/releases/latest
[gh-releases]: https://github.com/sherifabdlnaby/alfred-t3-code/releases
[license-mit]: https://opensource.org/licenses/MIT
[shield-downloads]: https://img.shields.io/github/downloads/sherifabdlnaby/alfred-t3-code/total.svg
[shield-license]: https://img.shields.io/github/license/sherifabdlnaby/alfred-t3-code.svg
[shield-version]: https://img.shields.io/github/release/sherifabdlnaby/alfred-t3-code.svg
[t3code]: https://t3.codes
