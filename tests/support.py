"""A TestCase that runs the workflow's scripts against a fresh demo T3 (see demo.py) and reads what they did."""

import json
import os
import plistlib
import subprocess
import tempfile
import time
import unittest
from pathlib import Path

from demo import SRC, make_demo, roots


def alfred_settings():
    """Every Configure Workflow setting at its default, as Alfred passes them to scripts (checkboxes as 1 or 0)."""
    config = plistlib.loads((SRC / "info.plist").read_bytes())["userconfigurationconfig"]
    value = lambda v: ("1" if v else "0") if isinstance(v, bool) else str(v)
    return {c["variable"]: value(c["config"]["default"]) for c in config}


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
        merged = {**os.environ, **self.env, **{k: str(v) for k, v in env.items() if v is not None}}
        for key in [k for k, v in env.items() if v is None]:
            merged.pop(key, None)
        return subprocess.run(cmd, cwd=cwd, env=merged, capture_output=True, text=True, timeout=60)

    def t3(self, query, **env):
        """The t3 Script Filter's JSON for query."""
        out = self._run(["./t3.js", query], **env)
        self.assertEqual(out.returncode, 0, out.stderr)
        return json.loads(out.stdout)

    def t3_and_its_background_jobs(self, query, **env):
        """The t3 Script Filter's rows, once t3.js and every job it started in the background have exited."""
        merged = {**os.environ, **self.env, **{k: str(v) for k, v in env.items()}}
        proc = subprocess.Popen(["./t3.js", query], cwd=SRC, env=merged, stdout=subprocess.PIPE, text=True, start_new_session=True)
        out, _ = proc.communicate(timeout=60)
        deadline = time.time() + 30
        while time.time() < deadline:
            try:
                os.killpg(proc.pid, 0)
            except ProcessLookupError:
                break
            time.sleep(0.05)
        return json.loads(out)["items"]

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

    def wait_for_refresh(self):
        marker = self.snapshot.parent / "refreshing"
        deadline = time.time() + 30
        time.sleep(0.2)
        while marker.exists() and time.time() < deadline:
            time.sleep(0.05)
