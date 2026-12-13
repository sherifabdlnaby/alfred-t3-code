"""The T3 Code window's scripts (src/t3.alfredui/scripts): the list, the preview, and Enter in the message box."""

import json
import time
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
        self.assertIn("Fix flaky checkout test", update["preview"]["text"])
        self.assertNotIn("Add partial refunds", update["preview"]["text"])


class Submit(DemoCase):
    def test_enter_on_a_project_starts_a_thread_there(self):
        ios = next(r for r in ids(self.window("list.js", "", "", "projects"))["list"]["data"]["src"] if r["title.text"] == "ios-app")
        self.window("submit.js", "fix the build", ios["ref.text"], "send")
        call = self.t3_calls()[-1]
        self.assertEqual(call[-2:], [self.roots["ios-app"], "fix the build"])

    def test_send_clears_the_box_and_says_so(self):
        ref = json.dumps({"uid": "thread:t-refunds", "kind": "thread", "thread": "t-refunds", "title": "Add partial refunds"})
        update = ids(self.window("submit.js", "ship it", ref, "send"))
        self.assertEqual(update["composer"]["text"], "")
        self.assertEqual(update["notice"]["text"], "Sent to Add partial refunds.")

    def test_nothing_picked_puts_the_message_back(self):
        update = ids(self.window("submit.js", "keep me @x", "", "send"))
        self.assertEqual(update["composer"]["text"], "keep me @x")
        self.assertEqual(self.t3_calls(), [])


if __name__ == "__main__":
    unittest.main()
