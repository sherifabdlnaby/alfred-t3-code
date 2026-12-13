"""A made-up T3 Code install for tests, benchmarks and demos: projects, threads, settings and a fake `t3` command.

`python tests/demo.py <dir>` builds one in <dir> and prints the environment that points the workflow at it.
"""

import json
import os
import sqlite3
import stat
import subprocess
import sys
import time
from pathlib import Path

SRC = Path(__file__).resolve().parent.parent / "src"

OPUS = {"instanceId": "claudeAgent", "model": "claude-opus-5-5"}
FABLE = {"instanceId": "claudeAgent", "model": "claude-fable-5-2"}
SONNET = {"instanceId": "claudeAgent", "model": "claude-sonnet-5-5"}
CODEX = {"instanceId": "codex", "model": "gpt-5.5"}
CURSOR = {"instanceId": "cursor", "model": "composer-2"}
OPENCODE = {"instanceId": "opencode", "model": "kimi-k2.5"}
ANTIGRAVITY = {"instanceId": "antigravity", "model": "gemini-3-pro"}

SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">{}</svg>'
# Project icons in the shapes real favicons come in: a monogram, a badge, a bare mark and a pictogram.
STOREFRONT = SVG.format(
    '<circle cx="64" cy="64" r="60" fill="#111"/>'
    '<path d="M38 94 64 34 90 94" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>'
    '<circle cx="64" cy="78" r="8" fill="#FF6B35"/>'
)
PAYMENTS = SVG.format(
    '<polygon points="64,8 113,36 113,92 64,120 15,92 15,36" fill="#E7F8F0" stroke="#0E9F6E" stroke-width="8" stroke-linejoin="round"/>'
    '<path d="M50 44c-8 0-10 5-10 10v4c0 4-2 6-6 6 4 0 6 2 6 6v4c0 5 2 10 10 10M78 44c8 0 10 5 10 10v4c0 4 2 6 6 6-4 0-6 2-6 6v4c0 5-2 10-10 10"'
    ' fill="none" stroke="#0E9F6E" stroke-width="7" stroke-linecap="round"/>'
    '<circle cx="64" cy="64" r="7" fill="#0E9F6E"/>'
)
IOS_APP = SVG.format(
    '<circle cx="46" cy="48" r="30" fill="#FF7A59" fill-opacity=".85"/><circle cx="82" cy="48" r="30" fill="#FFC53D" fill-opacity=".85"/>'
    '<circle cx="64" cy="80" r="30" fill="#2BB5A0" fill-opacity=".85"/>'
)
DATA_PIPELINE = SVG.format(
    '<path d="M26 32v62c0 10 17 18 38 18s38-8 38-18V32" fill="#3B82F6"/>'
    '<path d="M26 54c0 10 17 18 38 18s38-8 38-18M26 76c0 10 17 18 38 18s38-8 38-18" fill="none" stroke="#1D4ED8" stroke-width="4"/>'
    '<ellipse cx="64" cy="32" rx="38" ry="17" fill="#93C5FD"/>'
)
# The logo of github.com/sherifabdlnaby/skills.
SHERIFF_STAR = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="240" height="240">'
    '<defs><linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe08a"/>'
    '<stop offset="0.5" stop-color="#f2b632"/><stop offset="1" stop-color="#b9771a"/></linearGradient></defs>'
    '<g fill="url(#gold)" stroke="#7a4a0c" stroke-width="10" stroke-linejoin="round">'
    '<polygon points="256.0,56.0 312.0,159.0 429.2,156.0 368.0,256.0 429.2,356.0 312.0,353.0 256.0,456.0 200.0,353.0 82.8,356.0 144.0,256.0 82.8,156.0 200.0,159.0"/>'
    '<circle cx="256.0" cy="48.0" r="30"/><circle cx="436.1" cy="152.0" r="30"/><circle cx="436.1" cy="360.0" r="30"/>'
    '<circle cx="256.0" cy="464.0" r="30"/><circle cx="75.9" cy="360.0" r="30"/><circle cx="75.9" cy="152.0" r="30"/></g>'
    '<circle cx="256" cy="256" r="76" fill="none" stroke="#7a4a0c" stroke-width="8"/>'
    '<polygon points="256.0,210.0 267.2,240.6 299.7,241.8 274.1,261.9 283.0,293.2 256.0,275.0 229.0,293.2 237.9,261.9 212.3,241.8 244.8,240.6" fill="#7a4a0c"/>'
    "</svg>"
)

# Minutes ago, so "last project" and the thread order are fixed: storefront is the most recent project.
PROJECTS = [
    {"id": "p-store", "title": "acme-storefront", "minutes": 2, "logo": STOREFRONT},
    {"id": "p-pay", "title": "payments-api", "minutes": 30, "logo": PAYMENTS},
    {"id": "p-ios", "title": "ios-app", "minutes": 300, "logo": IOS_APP},
    {"id": "p-skills", "title": "skills", "minutes": 420, "logo": SHERIFF_STAR},
    {"id": "p-data", "title": "data-pipeline", "minutes": 720, "logo": DATA_PIPELINE},
]
THREADS = [
    ("t-checkout", "p-store", "Fix flaky checkout test", "running", False, False, 2, OPUS),
    ("t-refunds", "p-pay", "Add partial refunds", "running", True, False, 30, FABLE),
    ("t-crash", "p-ios", "Crash on launch in iOS 27", "failed", False, False, 300, CODEX),
    ("t-copy", "p-store", "Rewrite the pricing page copy", "completed", False, False, 45, SONNET),
    ("t-deps", "p-pay", "Upgrade the Stripe SDK", "completed", False, True, 600, OPUS),
    ("t-skill", "p-skills", "Write a skill for release notes", "running", False, False, 420, FABLE),
    ("t-review", "p-skills", "Tighten the review skill's rules", "completed", False, False, 1500, OPUS),
    ("t-dbt", "p-data", "Speed up the nightly dbt run", "completed", False, False, 720, CURSOR),
    ("t-backfill", "p-data", "Backfill November events", "completed", False, False, 2000, OPENCODE),
    ("t-coffee", "scratch", "Best espresso grinder under $300", "completed", False, True, 900, ANTIGRAVITY),
]
REPOS = ["kubernetes-charts", "design-system"]
PULL_REQUESTS = {
    "t-refunds": [
        {"number": 41, "url": "https://github.com/acme/payments-api/pull/41", "state": "open"},
        {"number": 42, "url": "https://github.com/acme/payments-api/pull/42", "state": "closed"},
    ],
    "t-review": [{"number": 131, "url": "https://github.com/sherifabdlnaby/skills/pull/131", "state": "merged"}],
    "t-dbt": [{"number": 18, "url": "https://github.com/acme/data-pipeline/pull/18", "state": "open"}],
}
MESSAGES = [
    ("t-checkout", "Why does checkout fail on CI?"),
    ("t-checkout", "The test waits for a fixed 2s timeout. I replaced it with a wait for the order event."),
    ("t-refunds", "Refunds over the order total now fail with a clear error."),
]
# What "t3 thread show" returns for each thread; a thread not listed gets the checkout conversation.
CONVERSATIONS = {
    "t-checkout": [
        ("user", "Checkout is flaky again."),
        ("assistant", "I'll look at the CI logs."),
        ("user", "Why does checkout fail on CI?"),
        ("assistant", "The test waits for a **fixed 2s timeout**. I replaced it with a wait for the order event."),
    ],
    "t-refunds": [
        ("user", "Add partial refunds to the refunds endpoint."),
        ("assistant", "Done. `POST /refunds` takes an `amount`. Refunds over the order total now fail with a clear error."),
        ("assistant", "Should a partial refund also restock the items? **I need your answer before I continue.**"),
    ],
    "t-crash": [
        ("user", "The app crashes on launch on iOS 27."),
        ("assistant", "The crash is in `AppDelegate`: a force unwrap of the old keychain API. The build failed after my fix; see the log."),
    ],
    "t-copy": [
        ("user", "Rewrite the pricing page copy. Shorter, plain words."),
        ("assistant", "I cut the page from 410 to 180 words and replaced the feature grid with three plans."),
    ],
    "t-skill": [
        ("user", "Write a skill that drafts release notes from the merged PRs since the last tag."),
        ("assistant", "I read `gh release create --generate-notes` and the git skill's rules for PR titles."),
        ("assistant", "The skill groups PRs by their **conventional commit type** and drops `chore` and `ci`. Writing the tests now."),
    ],
    "t-review": [
        ("user", "The review skill lets tautological tests through. Tighten it."),
        ("assistant", "I added a rule with two examples, and an eval that fails on the old wording. PR #131 is merged."),
    ],
    "t-dbt": [
        ("user", "The nightly dbt run takes 47 minutes. Make it faster."),
        ("assistant", "Three models rebuilt full tables every night. I made them **incremental** on `event_date`."),
        ("assistant", "The run now takes 12 minutes. PR #18 has the before and after timings."),
    ],
    "t-backfill": [
        ("user", "Backfill the November events from the S3 archive."),
        ("assistant", "I loaded all 30 days. The row counts match the archive, and the daily report is up to date."),
    ],
}

FAKE_T3 = r'''#!/usr/bin/env python3
"""Fake `t3`: serves thread lists from the demo's threads.json, logs every other call to its t3.log."""
import json, os, sys
from pathlib import Path
demo = Path(__file__).resolve().parent.parent
args = sys.argv[1:]
if args[:2] == ["thread", "list"]:
    project = args[args.index("--project") + 1]
    print(json.dumps(json.loads((demo / "threads.json").read_text()).get(project, [])))
    sys.exit(0)
with open(demo / "t3.log", "a") as log:
    log.write(json.dumps(args) + "\n")
fail = os.environ.get("DEMO_T3_FAIL")
if fail:
    print(fail, file=sys.stderr)
    sys.exit(1)
if args[:2] == ["thread", "show"]:
    conversations = json.loads((demo / "conversations.json").read_text())
    messages = conversations.get(args[-1], conversations["t-checkout"])
    print(json.dumps({"thread": {}, "messages": [{"role": r, "text": t} for r, t in messages], "error": None}))
elif args[:2] in (["thread", "start"], ["thread", "send"]):
    print(json.dumps({"threadId": "demo:new-thread", "runId": "run:demo"}))
'''

FAKE_COMMANDS = ["osascript", "open"]


def iso(minutes_ago):
    return time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime(time.time() - minutes_ago * 60))


def executable(path, text):
    path.write_text(text)
    path.chmod(path.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)


def make_demo(root):
    """Builds the demo in root and returns the environment that points the workflow scripts at it."""
    root = Path(root).resolve()
    home, repos, bin_dir, cache = root / "t3-home", root / "code", root / "bin", root / "cache"
    for d in (home / "userdata", home / "scratch", repos, bin_dir, cache):
        d.mkdir(parents=True, exist_ok=True)

    roots = {p["id"]: str(repos / p["title"]) for p in PROJECTS} | {"scratch": str(home / "scratch")}
    titles = {p["id"]: p["title"] for p in PROJECTS} | {"scratch": "No project"}
    for path in roots.values():
        Path(path).mkdir(parents=True, exist_ok=True)
    for project in PROJECTS:
        logo = Path(roots[project["id"]]) / "assets" / "logo.svg"
        logo.parent.mkdir(exist_ok=True)
        logo.write_text(project["logo"])
    for name in REPOS:
        (repos / name / ".git").mkdir(parents=True, exist_ok=True)
    git = ["git", "-C", roots["p-pay"]]
    subprocess.run([*git, "init", "-q"], check=True)
    subprocess.run([*git, "symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main"], check=True)

    db = sqlite3.connect(home / "userdata" / "statev2.sqlite")
    db.execute(
        "create table projection_projects (project_id text primary key, title text, workspace_root text,"
        " updated_at text, deleted_at text, archived_at text, default_model_selection_json text)"
    )
    rows = [(p["id"], p["title"], roots[p["id"]], iso(p["minutes"])) for p in PROJECTS]
    rows.append(("scratch", "No project", roots["scratch"], iso(1)))
    db.executemany("insert into projection_projects values (?, ?, ?, ?, null, null, null)", rows)
    db.commit()
    db.close()
    # macOS's sqlite3 has the trigram tokenizer T3 Code's message search uses; Python's sqlite module may not.
    messages = "".join(
        f"insert into orchestration_v2_projection_messages values ({i}, '{tid}', '{json.dumps({'text': text})}');"
        f"insert into orchestration_v2_message_search (rowid, text) values ({i}, '{text}');"
        for i, (tid, text) in enumerate(MESSAGES, 1)
    )
    subprocess.run(["/usr/bin/sqlite3", home / "userdata" / "statev2.sqlite",
                    "create table orchestration_v2_projection_messages (rowid integer primary key, thread_id text, payload_json text);"
                    "create virtual table orchestration_v2_message_search using fts5(text, content='', contentless_delete=1,"
                    " tokenize='trigram remove_diacritics 1');" + messages], check=True)

    threads = {}
    for tid, pid, title, status, waiting, settled, minutes, model in THREADS:
        threads.setdefault(roots[pid], []).append({
            "threadId": tid, "projectId": pid, "title": title, "status": status, "waitingForInput": waiting,
            "settled": settled, "updatedAt": iso(minutes), "providerInstanceId": model["instanceId"],
            "model": model["model"], "link": f"https://app.t3.codes/threads/demo-env/{tid}",
            "pullRequests": PULL_REQUESTS.get(tid, []),
        })
    (root / "threads.json").write_text(json.dumps(threads))
    (root / "conversations.json").write_text(json.dumps(CONVERSATIONS))

    (home / "userdata" / "settings.json").write_text(json.dumps({
        "defaultModelSelection": OPUS,
        "fallbackModelSelection": FABLE,
        "providerInstances": {"claudeAgent": {"driver": "claudeAgent"}, "codex": {"driver": "codex", "enabled": False}},
        "providerModelPreferences": {"claudeAgent": {
            "modelOrder": ["claude-opus-5-5", "claude-sonnet-5-5", "claude-sonnet-5", "claude-sonnet-4-6", "claude-haiku-5-5"],
            "hiddenModels": ["claude-sonnet-5"],
        }},
    }))
    (home / "userdata" / "environment-id").write_text("demo-env")

    executable(bin_dir / "t3", FAKE_T3)
    for name in FAKE_COMMANDS:
        executable(bin_dir / name, f'#!/bin/sh\nprintf "%s\\n" "{name} $*" >> "$DEMO_DIR/commands.log"\n')

    return {
        "DEMO_DIR": str(root),
        "T3CODE_HOME": str(home),
        "T3_BIN": str(bin_dir / "t3"),
        "alfred_workflow_cache": str(cache),
        "alfred_workflow_bundleid": "com.sherifabdlnaby.t3-thread",
        "repo_roots": str(repos),
        "notifications": "1",
        "PATH": f"{bin_dir}:{os.environ['PATH']}",
    }


def roots(env):
    """Project title → workspace root in the demo built with env."""
    repos = Path(env["repo_roots"])
    return {p["title"]: str(repos / p["title"]) for p in PROJECTS} | {"No project": f"{env['T3CODE_HOME']}/scratch"}


if __name__ == "__main__":
    for key, value in make_demo(sys.argv[1]).items():
        print(f"export {key}='{value}'")
