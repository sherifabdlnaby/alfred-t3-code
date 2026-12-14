"""A TestCase that runs the workflow's scripts against a fresh demo T3 (see demo.py) and reads what they did."""

import json
import os
import subprocess
import tempfile
import time
import unittest
from pathlib import Path

from demo import SRC, make_demo, roots


class DemoCase(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.env = make_demo(self._tmp.name)
        self.roots = roots(self.env)
        self.demo = Path(self.env["DEMO_DIR"])
        self.snapshot = Path(self.env["alfred_workflow_cache"]) / "snapshot.json"

    def tearDown(self):
        self._tmp.cleanup()

    def _run(self, cmd, cwd=SRC, **env):
        """Runs cmd and waits for it and every job it started in the background, such as a snapshot refresh."""
        merged = {**os.environ, **self.env, **{k: str(v) for k, v in env.items() if v is not None}}
        for key in [k for k, v in env.items() if v is None]:
            merged.pop(key, None)
        proc = subprocess.Popen(cmd, cwd=cwd, env=merged, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, start_new_session=True)
        out, err = proc.communicate(timeout=60)
        deadline = time.time() + 30
        while time.time() < deadline:
            try:
                os.killpg(proc.pid, 0)
            except (ProcessLookupError, PermissionError):  # PermissionError: the group id now belongs to another user
                break
            time.sleep(0.05)
        else:
            raise AssertionError(f"{cmd[0]} left background jobs running for 30 s")
        return subprocess.CompletedProcess(cmd, proc.returncode, out, err)

    def t3(self, query, **env):
        """The t3 Script Filter's JSON for query, in Alfred's bar unless env sets mode."""
        out = self._run(["./t3.js", query], **{"mode": "bar", **env})
        self.assertEqual(out.returncode, 0, out.stderr)
        return json.loads(out.stdout)

    def rows(self, query, **env):
        return self.t3(query, **env)["items"]

    def window(self, script, *args, **env):
        """An Alfred UI script's JSON actions."""
        out = self._run([str(SRC / "t3.alfredui" / "scripts" / script), *args], cwd=self._tmp.name, **env)
        self.assertEqual(out.returncode, 0, out.stderr)
        return json.loads(out.stdout) if out.stdout.strip() else {}

    def run_sh(self, message, **env):
        return self._run(["./run.sh", message], **env)

    def t3_calls(self):
        """Every call the fake t3 got that changes something (not "thread list" or "thread show"), as argument lists."""
        return [c for c in self.t3_reads_and_calls() if c[:2] != ["thread", "show"]]

    def preview_loads(self):
        """How many times the fake t3 got "thread show"."""
        return len([c for c in self.t3_reads_and_calls() if c[:2] == ["thread", "show"]])

    def t3_reads_and_calls(self):
        log = self.demo / "t3.log"
        return [json.loads(line) for line in log.read_text().splitlines()] if log.exists() else []

    def commands(self):
        """Every osascript / open call run.sh made."""
        log = self.demo / "commands.log"
        return log.read_text() if log.exists() else ""

    def build_snapshot(self):
        out = self._run(["./data.js", "refresh"])
        self.assertEqual(out.returncode, 0, out.stderr)

    def make_stale(self):
        old = time.time() - 3600
        os.utime(self.snapshot, (old, old))

    def edit_threads(self, change):
        """Calls change with the fake t3's threads, a list per project root, and saves what it returns."""
        path = self.demo / "threads.json"
        path.write_text(json.dumps(change(json.loads(path.read_text()))))

    def sql(self, statement):
        subprocess.run(["/usr/bin/sqlite3", f"{self.env['T3CODE_HOME']}/userdata/statev2.sqlite", statement], check=True)
