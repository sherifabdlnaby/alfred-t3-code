"""run.sh: the t3 calls it makes for each row, and what it shows when it is done or fails."""

import unittest

from support import DemoCase


class Start(DemoCase):
    def test_starts_a_thread_in_the_project_and_notifies(self):
        out = self.run_sh("fix the build", action="start", project=self.roots["ios-app"], project_title="ios-app")
        self.assertEqual(out.returncode, 0, out.stdout)
        call = self.t3_calls()[-1]
        self.assertEqual(call[:2], ["thread", "start"])
        self.assertEqual(call[-2:], [self.roots["ios-app"], "fix the build"])
        self.assertIn("Thread started in ios-app", self.commands())

    def test_worktree_bases_on_the_remote_default_branch(self):
        self.run_sh("x", action="start", project=self.roots["payments-api"], project_title="payments-api", worktree="1")
        call = self.t3_calls()[-1]
        self.assertEqual(call[call.index("--worktree") + 1], "origin/main")

    def test_new_project_is_added_first(self):
        repo = f"{self.env['repo_roots']}/design-system"
        self.run_sh("x", action="start", project=repo, project_title="design-system", new_project="1")
        self.assertEqual(self.t3_calls()[0], ["project", "add", repo])
        self.assertEqual(self.t3_calls()[1][:2], ["thread", "start"])

    def test_model_and_options(self):
        self.run_sh(
            "x", action="start", project=self.roots["ios-app"], project_title="ios-app",
            provider="claudeAgent", model="claude-sonnet-5-5", model_options="effort=high,fastMode=true",
        )
        call = self.t3_calls()[-1]
        self.assertIn("--model", call)
        self.assertEqual(call[call.index("--model") + 1], "claude-sonnet-5-5")
        self.assertEqual([call[i + 1] for i, a in enumerate(call) if a == "--option"], ["effort=high", "fastMode=true"])

    def test_open_opens_the_new_thread(self):
        self.run_sh("x", action="start", project=self.roots["ios-app"], project_title="ios-app", open="1")
        self.assertIn("open t3code://app/threads/demo-env/demo%3Anew-thread", self.commands())

    def test_a_t3_command_setting_with_a_tilde_works(self):
        (self.demo / "tools").mkdir()
        (self.demo / "bin" / "t3").rename(self.demo / "tools" / "t3")
        self.run_sh("x", action="start", project=self.roots["ios-app"], project_title="ios-app", HOME=self.demo, T3_BIN="~/tools/t3")
        self.assertEqual(self.t3_calls()[-1][:2], ["thread", "start"])


class Send(DemoCase):
    def test_switches_the_model_before_sending(self):
        self.run_sh("x", action="send", thread="t-refunds", thread_title="Add partial refunds", provider="claudeAgent", model="claude-haiku-5-5")
        configure, send = self.t3_calls()
        self.assertEqual(configure[:2], ["thread", "configure"])
        self.assertEqual(configure[configure.index("--model") + 1], "claude-haiku-5-5")
        self.assertEqual(send[:2], ["thread", "send"])
        self.assertEqual(send[-2:], ["t-refunds", "x"])

    def test_a_message_that_looks_like_a_flag_is_sent_as_the_message(self):
        self.run_sh("--help", action="send", thread="t-refunds", thread_title="Add partial refunds")
        self.assertEqual(self.t3_calls()[-1][-3:], ["--", "t-refunds", "--help"])


class Errors(DemoCase):
    def test_the_notification_names_t3s_reason(self):
        out = self.run_sh("x", action="send", thread="t-refunds", thread_title="x", DEMO_T3_FAIL="The thread was not found.")
        self.assertEqual(out.returncode, 1)
        self.assertIn("The thread was not found.", self.commands())

    def test_a_usage_error_names_the_line_under_its_error_heading(self):
        usage = "DESCRIPTION\n  Start a thread.\n\nUSAGE\n  t3 thread start\n\nERROR\n  Unrecognized flag: --bogus"
        self.run_sh("x", action="start", project=self.roots["ios-app"], project_title="ios-app", DEMO_T3_FAIL=usage)
        self.assertIn("Unrecognized flag: --bogus", self.commands())
        self.assertNotIn("DESCRIPTION", self.commands())

    def test_notifications_off_still_shows_errors(self):
        self.run_sh("x", action="send", thread="t-refunds", thread_title="x", notifications="0", DEMO_T3_FAIL="boom")
        self.assertIn("boom", self.commands())

    def test_notifications_off_hides_success(self):
        self.run_sh("x", action="send", thread="t-refunds", thread_title="x", notifications="0")
        self.assertEqual(self.commands(), "")


class Open(DemoCase):
    def test_opens_the_thread_in_the_app(self):
        self.run_sh("", action="open", thread="t-crash")
        self.assertIn("open t3code://app/threads/demo-env/t-crash", self.commands())


if __name__ == "__main__":
    unittest.main()
