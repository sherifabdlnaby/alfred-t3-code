"""The T3 Code window's scripts (src/t3.alfredui/scripts): the list, the preview, and Enter in the message box."""

import json
import unittest

from support import DemoCase


def ids(actions):
    return actions["update"]["ids"]


class List(DemoCase):
    def rows(self, *args):
        return ids(self.window("list.js", *args))["list"]["data"]["src"]

    def test_new_thread_in_the_last_project_then_threads(self):
        rows = self.rows("", "")
        self.assertEqual(rows[0]["title.text"], "New thread")
        self.assertEqual(json.loads(rows[0]["ref.text"])["project"], self.roots["acme-storefront"])
        self.assertEqual(rows[1]["title.text"], "Fix flaky checkout test")

    def test_tab_switches_to_the_project_list_and_back(self):
        actions = self.window("list.js", "", "", "", "", "tab")
        self.assertEqual(actions["variables"]["mode"], "projects")
        titles = [r["title.text"] for r in actions["update"]["ids"]["list"]["data"]["src"]]
        self.assertEqual(titles, ["acme-storefront", "payments-api", "ios-app", "No project"])
        back = self.window("list.js", "", "", "projects", "", "tab")
        self.assertEqual(back["variables"]["mode"], "")
        self.assertEqual(back["update"]["ids"]["list"]["data"]["src"][0]["title.text"], "New thread")

    def test_new_thread_follows_the_picked_project(self):
        rows = self.rows("", "", "", self.roots["ios-app"])
        self.assertEqual(rows[0]["subtitle.text"], "In ios-app · ⇥ to change")

    def test_keeps_the_selected_row(self):
        ref = json.dumps({"uid": "thread:t-crash"})
        self.assertEqual(ids(self.window("list.js", ref, ""))["list"]["data"]["select"], "thread:t-crash")

    def test_at_name_lists_the_project_then_its_threads(self):
        titles = [r["title.text"] for r in self.rows("", "deploy @pay")]
        self.assertEqual(titles, ["New thread in payments-api", "Add partial refunds", "Upgrade the Stripe SDK"])

    def test_footer_counts(self):
        self.assertEqual(ids(self.window("list.js", "", ""))["notice"]["text"], "1 running  ·  1 needs you")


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

    def test_new_thread_names_its_project(self):
        new = ids(self.window("list.js", "", "", "", self.roots["payments-api"]))["list"]["data"]["src"][0]["ref.text"]
        update = ids(self.window("preview.js", new))
        self.assertEqual(update["previewTitle"]["text"], "New thread in payments-api")


class Submit(DemoCase):
    def test_new_thread_starts_in_its_project(self):
        new = ids(self.window("list.js", "", "", "", self.roots["ios-app"]))["list"]["data"]["src"][0]["ref.text"]
        self.window("submit.js", "fix the build", new, "send", self.roots["ios-app"])
        call = self.t3_calls()[-1]
        self.assertEqual(call[:2], ["thread", "start"])
        self.assertEqual(call[-2:], [self.roots["ios-app"], "fix the build"])

    def test_picking_a_project_keeps_the_message_and_sends_nothing(self):
        pick = ids(self.window("list.js", "", "", "projects", ""))["list"]["data"]["src"][1]["ref.text"]
        actions = self.window("submit.js", "fix the build", pick, "send", "")
        self.assertEqual(actions["variables"]["newProject"], self.roots["payments-api"])
        self.assertEqual(actions["variables"]["mode"], "")
        self.assertEqual(actions["update"]["ids"]["composer"]["text"], "fix the build")
        self.assertEqual(actions["update"]["ids"]["list"]["data"]["src"][0]["subtitle.text"], "In payments-api · ⇥ to change")
        self.assertEqual(self.t3_calls(), [])

    def test_send_clears_the_box_and_says_so(self):
        ref = json.dumps({"uid": "thread:t-refunds", "kind": "thread", "thread": "t-refunds", "title": "Add partial refunds"})
        update = ids(self.window("submit.js", "ship it", ref, "send", ""))
        self.assertEqual(update["composer"]["text"], "")
        self.assertEqual(update["notice"]["text"], "Sent to Add partial refunds.")

    def test_nothing_picked_puts_the_message_back(self):
        update = ids(self.window("submit.js", "keep me @x", "", "send", ""))
        self.assertEqual(update["composer"]["text"], "keep me @x")
        self.assertEqual(self.t3_calls(), [])

    def test_ask_shows_the_reply_in_the_preview(self):
        ref = json.dumps({"uid": "thread:t-refunds", "kind": "thread", "thread": "t-refunds", "title": "Add partial refunds"})
        update = ids(self.window("submit.js", "?why", ref, "send", ""))
        self.assertEqual(update["preview"]["text"], "Demo reply.")


if __name__ == "__main__":
    unittest.main()
