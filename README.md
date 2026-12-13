# T3 Code Alfred Workflow

Start [T3 Code](https://t3.codes) threads and send them messages from Alfred.

## Install

Download the [latest release](https://github.com/sherifabdlnaby/alfred-t3-code/releases/latest) and open the `.alfredworkflow` file. T3 Code must be running. The workflow uses T3 Code's `t3` command at `~/.local/bin/t3`; if yours is somewhere else, set **t3 command** in Configure Workflow.

Tested with T3 Code 0.1.17-nightly.20261212.6120, Alfred 6.0.6 and macOS 27.2.1.

## Use

`t3 <message>` shows a **New thread** row for your last project, then your threads: the ones waiting on you first, then open ones.

| Key | On New thread | On a thread |
| --- | --- | --- |
| `↩` | Start a thread with the message | Send the message |
| `⌘↩` | Start it in a new git worktree | Open the thread in T3 Code |
| `⌥↩` | Start it and open it | Send and open the thread |
| `⌃↩` | | Open the thread's pull request |
| `⇥` | List your projects, then your threads. `⇥` again on a project lists its threads. | |

With **Mode** set to **T3 Code window** in Configure Workflow, `t3` opens a window instead: a message box and the same list. On the right, a thread shows its status, model, effort, pull request and latest messages. New thread shows your projects, and a project or repo row shows its name and folder. The window has its own keys, and its footer shows the keys for the selected row:

| Key | On New thread | On a thread |
| --- | --- | --- |
| `↩` | Start a thread with the message | Send the message |
| `⌘↩` | Start it and open it | Send and open the thread. With no message, open the thread. |
| `⇧⌘↩` | Start it in a new git worktree | |
| `⌘P` | | Open the thread's pull request |

On New thread, `→` moves to your projects on the right: `↑` `↓` pick one, and `↩` starts the thread there. `←` goes back to the threads.

Start with `?words` to find the threads whose messages contain `words`.

You can add these to a message:

| Write | What it does |
| --- | --- |
| `@name` | Lists every project, thread and repo with `name` in its name. Picking a repo that is not in T3 Code adds it. |
| `!sonnet`, `!opus` | Picks the newest model with that name, or an exact model id. |
| `!low` … `!max` | Sets the effort. |
| `!fast` | Turns on fast mode. |

Effort and fast mode with no model keep the thread's model, or the project's default for a new thread. On a thread, a model token changes its model before the message goes out.

## Settings

**Configure Workflow** in Alfred Preferences sets the keyword, the mode (Alfred's bar or the window), how many threads to show, the folders to search for repos, and extra model ids for `!name`. It also turns off the parts you don't use: threads, repo search, and notifications.

## Development

Install [mise](https://mise.jdx.dev), then run `mise run setup` once. It installs the tools and the git hooks.

| Command | What it does |
| --- | --- |
| `mise run check` | Lint and format. Add `--fix` to fix. |
| `mise run test` | Test against made-up T3 Code data, never your own. |
| `mise run bench` | Time each step, with and without the cache. |
| `mise run demo:on` | Show the made-up data in Alfred, for screenshots. `demo:off` undoes it. |
| `mise run build` | Build the `.alfredworkflow`. |
| `mise run clean` | Remove `build/`. |

To work on the installed workflow, link `src/` into Alfred's workflows folder in place of the installed copy. After a T3 Code update, run `/retest` in Claude Code from this repo to test against it and update the versions above. Each PR needs a release label (`major`, `minor`, `patch` or `skip-release`); merging it to `main` releases it. See [CONTRIBUTING.md](.github/CONTRIBUTING.md).

## License

[MIT](LICENCE)
