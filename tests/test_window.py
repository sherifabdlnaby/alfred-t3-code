"""The T3 Code window's scripts (src/t3.alfredui/scripts): the list, the preview, and Enter in the message box."""

import json
import time
import unittest

from support import DemoCase


def ids(actions):
    return actions["update"]["ids"]


class List(DemoCase):
    def rows(self, *args, **env):
        return ids(self.window("list.js", *args, **env))["list"]["data"]["src"]

    def test_new_thread_in_the_last_project_then_threads(self):
        rows = self.rows("", "")
        self.assertEqual(rows[0]["title.text"], "New thread")
        self.assertEqual(json.loads(rows[0]["ref.text"])["project"], self.roots["acme-storefront"])
        self.assertEqual(rows[1]["title.text"], "Add partial refunds")

    def titles(self, actions):
        return [r["title.text"] for r in ids(actions)["list"]["data"]["src"]]

    def test_tab_lists_projects_then_recent_threads(self):
        actions = self.window("list.js", "", "", "", "tab")
        self.assertEqual(actions["variables"]["mode"], "projects")
        self.assertEqual(self.titles(actions)[:5], ["acme-storefront", "payments-api", "ios-app", "No project", "──────────  Recent threads  ──────────"])

    def test_tab_on_a_project_lists_its_threads_and_tab_goes_back(self):
        pay = json.dumps({"uid": "project:p-pay", "kind": "project", "project": self.roots["payments-api"]})
        opened = self.window("list.js", pay, "", "projects", "tab")
        self.assertEqual(self.titles(opened), ["New thread in payments-api", "Add partial refunds", "Upgrade the Stripe SDK"])
        back = self.window("list.js", "", "", opened["variables"]["mode"], "tab")
        self.assertEqual(back["variables"]["mode"], "projects")
        self.assertEqual(ids(back)["list"]["data"]["select"], ids(opened)["list"]["data"]["select"])

    def test_tab_on_a_thread_in_the_projects_goes_back(self):
        thread = json.dumps({"uid": "thread:t-crash", "kind": "thread"})
        back = self.window("list.js", thread, "", "projects", "tab")
        self.assertEqual(back["variables"]["mode"], "")
        self.assertEqual(self.titles(back)[0], "New thread")

    def test_keeps_the_selected_row(self):
        ref = json.dumps({"uid": "thread:t-crash"})
        self.assertEqual(ids(self.window("list.js", ref, ""))["list"]["data"]["select"], "thread:t-crash")

    def test_at_name_lists_the_project_then_its_threads(self):
        titles = [r["title.text"] for r in self.rows("", "deploy @pay")]
        self.assertEqual(titles, ["New thread in payments-api", "Add partial refunds", "Upgrade the Stripe SDK"])

    def test_threads_shown(self):
        self.assertEqual(len(self.rows("", "", threads_shown="2")), 3)

    def test_no_projects_lists_no_new_thread_row(self):
        self.sql("delete from projection_projects")
        actions = self.window("list.js", "", "")
        self.assertEqual(ids(actions)["list"]["data"]["src"], [])
        self.assertEqual(ids(actions)["notice"]["text"], "No T3 Code projects yet. Add one in T3 Code.")
        self.assertEqual([r["uid"] for r in self.rows("", "", "projects")], ["separator"])

    def test_a_thread_with_an_open_pull_request_shows_a_green_icon(self):
        rows = {r["title.text"]: r for r in self.rows("", "")}
        self.assertEqual(rows["Add partial refunds"]["prIcon.contenttintcolour"], "systemGreenColor")
        self.assertNotIn("PR", rows["Add partial refunds"]["subtitle.text"])
        self.assertTrue(rows["Crash on launch in iOS 27"]["prIcon.hidden"])

    def test_footer_counts(self):
        self.assertEqual(ids(self.window("list.js", "", ""))["notice"]["text"], "1 working  ·  1 awaiting input")


class Preview(DemoCase):
    def test_a_thread_shows_its_messages(self):
        ref = json.dumps({"kind": "thread", "thread": "t-checkout", "title": "Fix flaky checkout test", "status": "Running",
                          "project": "acme-storefront", "age": "2m ago", "tint": "systemBlueColor"})
        update = ids(self.window("preview.js", ref))
        self.assertEqual(update["previewTitle"]["text"], "Fix flaky checkout test")
        self.assertIn("> Why does checkout fail on CI?", update["preview"]["text"])

    def test_works_when_alfred_passes_no_t3_command(self):
        home = self.demo / "home"
        (home / ".local" / "bin").mkdir(parents=True)
        (home / ".local" / "bin" / "t3").symlink_to(self.env["T3_BIN"])
        ref = json.dumps({"kind": "thread", "thread": "t-checkout", "title": "x", "status": "Running", "project": "p", "age": "now", "tint": "x"})
        update = ids(self.window("preview.js", ref, T3_BIN=None, HOME=home))
        self.assertIn("> Why does checkout fail on CI?", update["preview"]["text"])

    def test_a_thread_shows_its_saved_preview_and_updates_it_in_the_background(self):
        self.build_snapshot()
        thread = json.loads(self.snapshot.read_text())["threads"][0]
        loads = self.preview_loads()
        ref = {"kind": "thread", "thread": thread["threadId"], "title": "x", "status": "s", "project": "p", "age": "now", "tint": "x"}
        self.window("preview.js", json.dumps({**ref, "updatedAt": thread["updatedAt"]}))
        self.assertEqual(self.preview_loads(), loads)

        update = ids(self.window("preview.js", json.dumps({**ref, "updatedAt": "2099-01-01T00:00:00Z"})))
        self.assertIn("> Why does checkout fail on CI?", update["preview"]["text"])
        deadline = time.time() + 10
        while self.preview_loads() == loads and time.time() < deadline:
            time.sleep(0.05)
        self.assertEqual(self.preview_loads(), loads + 1)

    def test_new_thread_names_its_project(self):
        new = ids(self.window("list.js", "", ""))["list"]["data"]["src"][0]["ref.text"]
        update = ids(self.window("preview.js", new))
        self.assertEqual(update["previewTitle"]["text"], "New thread in acme-storefront")
        self.assertEqual(update["preview"]["text"], "")
        self.assertIn("⇧⌘↩ Start in a worktree", update["keys"]["text"])

    def test_the_footer_shows_open_pr_only_for_a_thread_with_one(self):
        rows = {r["title.text"]: r["ref.text"] for r in ids(self.window("list.js", "", ""))["list"]["data"]["src"]}
        self.assertIn("⌘P Open PR", ids(self.window("preview.js", rows["Add partial refunds"]))["keys"]["text"])
        self.assertNotIn("⌘P", ids(self.window("preview.js", rows["Crash on launch in iOS 27"]))["keys"]["text"])


class Submit(DemoCase):
    def test_enter_on_a_project_starts_a_thread_there(self):
        ios = next(r for r in ids(self.window("list.js", "", "", "projects"))["list"]["data"]["src"] if r["title.text"] == "ios-app")
        self.window("submit.js", "fix the build", ios["ref.text"], "send")
        call = self.t3_calls()[-1]
        self.assertEqual(call[-2:], [self.roots["ios-app"], "fix the build"])

    def thread_ref(self, title):
        return next(r for r in ids(self.window("list.js", "", ""))["list"]["data"]["src"] if r["title.text"] == title)["ref.text"]

    def test_send_says_so_in_the_window_only(self):
        update = ids(self.window("submit.js", "ship it", self.thread_ref("Add partial refunds"), "send"))
        self.assertEqual(self.t3_calls()[-1][-2:], ["t-refunds", "ship it"])
        self.assertEqual(update["notice"]["text"], "Sent to Add partial refunds.")
        self.assertNotIn("display notification", self.commands())

    def test_cmd_enter_on_a_thread_sends_then_opens_it(self):
        self.window("submit.js", "ship it", self.thread_ref("Crash on launch in iOS 27"), "open")
        self.assertEqual(self.t3_calls()[-1][-2:], ["t-crash", "ship it"])
        self.assertIn("open t3code://app/threads/demo-env/t-crash", self.commands())

    def test_cmd_enter_with_no_message_only_opens_the_thread(self):
        self.window("submit.js", "", self.thread_ref("Crash on launch in iOS 27"), "open")
        self.assertIn("open t3code://app/threads/demo-env/t-crash", self.commands())
        self.assertEqual(self.t3_calls(), [])

    def test_worktree_key_on_a_thread_sends_nothing(self):
        update = ids(self.window("submit.js", "draft", self.thread_ref("Crash on launch in iOS 27"), "worktree"))
        self.assertEqual(update["composer"]["text"], "draft")
        self.assertEqual(self.t3_calls(), [])

    def test_send_refreshes_the_list(self):
        update = ids(self.window("submit.js", "ship it", self.thread_ref("Add partial refunds"), "send"))
        self.assertEqual(update["list"]["data"]["select"], "thread:t-refunds")

    def test_effort_with_no_model_to_change_says_so(self):
        (self.demo / "t3-home" / "userdata" / "settings.json").unlink()
        ref = next(r for r in ids(self.window("list.js", "", ""))["list"]["data"]["src"] if r["title.text"] == "New thread")["ref.text"]
        update = ids(self.window("submit.js", "go !high", ref, "send"))
        self.assertEqual(update["notice"]["text"], "Add a !model token to set the effort.")
        self.assertEqual(self.t3_calls(), [])

    def test_cmd_p_opens_the_threads_pull_request(self):
        self.window("submit.js", "", self.thread_ref("Add partial refunds"), "pr")
        self.assertIn("open https://github.com/acme/payments-api/pull/41", self.commands())

    def test_nothing_picked_puts_the_message_back(self):
        update = ids(self.window("submit.js", "keep me @x", "", "send"))
        self.assertEqual(update["composer"]["text"], "keep me @x")
        self.assertEqual(self.t3_calls(), [])


if __name__ == "__main__":
    unittest.main()
