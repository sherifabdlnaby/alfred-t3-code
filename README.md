# T3 Code Alfred Workflow

<img src="src/icon.png" width="128" alt="alfred-t3-code icon">

Start [T3 Code](https://t3.codes) threads and reply to them from Alfred, without leaving what you are doing.

<p align="center">
  <img src="docs/media/hero.gif" width="760" alt="Alfred opens with ⌘Space and t3 is typed, which opens the Alfred Window. The message Add Apple Pay to checkout is typed, the right arrow moves to the projects, the down arrow picks ios-app, and Return starts the thread there. Then the down arrow selects Add partial refunds, the thread that needs an answer, the answer Yes, restock them is typed, and Return sends it.">
</p>

<table>
  <tr>
    <th width="50%">Search with <code>?words</code></th>
    <th width="50%">Alfred's bar</th>
  </tr>
  <tr>
    <td><img width="100%" src="docs/media/search.gif" alt="The Alfred Window: ?timeout is typed and finds Fix flaky checkout test, whose messages mention a fixed 2s timeout."></td>
    <td><img width="100%" src="docs/media/bar.gif" alt="Alfred opens with ⌘Space. t3 and the message Speed up image uploads are typed, Tab opens the project list, the down arrow picks skills, and Return starts the thread there."></td>
  </tr>
</table>

> [!NOTE]
> The workflow talks to T3 Code on this Mac only. Threads in a remote environment (a linked machine) do not show, and you can't start threads there yet.

## Install

You need Alfred 6 with the Powerpack.

1. Download the [latest release](https://github.com/sherifabdlnaby/alfred-t3-code/releases/latest) and open the `.alfredworkflow` file.
2. Keep T3 Code running. The workflow uses its `t3` command at `~/.local/bin/t3`; if yours is somewhere else, set **t3 command** in Configure Workflow.

Tested with T3 Code `0.1.16` and Alfred `6.0.6`.

## Use

Type `t3` and a message.

- <kbd>↩</kbd> starts a thread with the message in your last project.
- Threads are sorted by what needs input first. Pick one and <kbd>↩</kbd> sends the message to it.
- <kbd>⌘</kbd><kbd>↩</kbd> in the window, or <kbd>⌥</kbd><kbd>↩</kbd> in the bar, also opens the thread in T3 Code.
- `@name` finds a project, thread or repo. `?words` searches what threads said.

<details>
<summary><b>Alfred Window or Alfred's bar</b></summary>

<br>

**Configure Workflow** sets **Mode**. The default, **Alfred Window (Alfred 6 UI)**, opens a window with your threads on the left. On the right, a thread shows its status, model, pull request and latest messages; New thread shows your projects.

<p align="center">
  <img src="docs/media/window.png" width="680" alt="The Alfred Window with a thread selected: its status, model and pull request, then its latest messages.">
</p>

**Alfred's bar** lists the same threads and projects in Alfred's results.

</details>

<details>
<summary><b>Keys in the window</b></summary>

<br>

The footer shows the keys for the selected row.

| Key | On New thread | On a thread |
| --- | --- | --- |
| <kbd>↩</kbd> | Start a thread with the message | Send the message |
| <kbd>⌘</kbd><kbd>↩</kbd> | Start it and open it | Send and open the thread. With no message, open the thread. |
| <kbd>⇧</kbd><kbd>⌘</kbd><kbd>↩</kbd> | Start it in a new git worktree | |
| <kbd>⌘</kbd><kbd>P</kbd> | | Open the thread's pull request |

On New thread, <kbd>→</kbd> moves to your projects on the right: <kbd>↑</kbd> <kbd>↓</kbd> pick one, and <kbd>↩</kbd> starts the thread there. <kbd>←</kbd> goes back to the threads.

</details>

<details>
<summary><b>Keys in Alfred's bar</b></summary>

<br>

| Key | On New thread | On a thread |
| --- | --- | --- |
| <kbd>↩</kbd> | Start a thread with the message | Send the message |
| <kbd>⌘</kbd><kbd>↩</kbd> | Start it in a new git worktree | Open the thread in T3 Code |
| <kbd>⌥</kbd><kbd>↩</kbd> | Start it and open it | Send and open the thread |
| <kbd>⌃</kbd><kbd>↩</kbd> | | Open the thread's pull request |
| <kbd>⇥</kbd> | List your projects, then your threads. <kbd>⇥</kbd> again on a project lists its threads. | |

</details>

<details>
<summary><b>Model, effort and search in a message</b></summary>

<br>

| Write | What it does |
| --- | --- |
| `@name` | Lists every project, thread and repo with `name` in its name. Picking a repo that is not in T3 Code adds it. |
| `?words` | Finds the threads whose messages contain `words`. |
| `!sonnet`, `!opus` | Picks the newest model with that name, or an exact model id. |
| `!low` … `!max` | Sets the effort. |
| `!fast` | Turns on fast mode. |

Effort and fast mode with no model keep the thread's model, or the project's default for a new thread. On a thread, a model token changes its model before the message goes out.

</details>

<details>
<summary><b>Settings</b></summary>

<br>

**Configure Workflow** in Alfred Preferences sets the keyword, the mode, how many threads to show, and the folders to search for repos. It also turns off the parts you don't use: threads and repo search.

</details>

<details>
<summary><b>Development</b></summary>

<br>

Install [mise](https://mise.jdx.dev) (`brew install mise`, or see its [install docs](https://mise.jdx.dev/installing-mise.html)), then run `mise run setup` once. It installs the tools and the git hooks, and checks that `osascript` is there: the workflow and its tests run only on macOS. When the shell says your setup is stale, run it again.

| Command | What it does |
| --- | --- |
| `mise run check` | Lint and format. Add `--fix` to fix. |
| `mise run test` | Test against made-up T3 Code data, never your own. |
| `mise run bench` | Time each step, with and without the cache. |
| `mise run demo:on` | Show the made-up data in Alfred. `demo:off` undoes it. |
| `mise run build` | Build the `.alfredworkflow`. |
| `mise run clean` | Remove `build/`. |

`mise tasks` lists every task, and `mise run <task> --help` shows a task's flags. The git hooks come from [hk](https://hk.jdx.dev): a commit lints and formats the staged files, and a push runs the tests and scans the pushed commits for secrets. CI runs the same steps as `mise run check` and `mise run test`.

To work on the installed workflow, link `src/` into Alfred's workflows folder in place of the installed copy. After a T3 Code update, run `/retest` in Claude Code from this repo to test against it and update the versions above. Each PR needs a release label (`major`, `minor`, `patch` or `skip-release`); merging it to `main` releases it. See [CONTRIBUTING.md](.github/CONTRIBUTING.md).

</details>

## License

[MIT](LICENCE)
