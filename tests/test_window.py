"""The T3 Code window's scripts (src/t3.alfredui/scripts): the list, the preview, and Enter in the message box."""

import json
import unittest

from support import DemoCase


def ids(actions):
    return actions["update"]["ids"]


class List(DemoCase):
    def test_new_thread_then_threads(self):
        rows = ids(self.window("list.js", "", ""))["list"]["data"]["src"]
        self.assertEqual(rows[0]["title.text"], "New thread")
        self.assertEqual(rows[1]["title.text"], "Fix flaky checkout test")

    def test_project_dropdown_is_filled_once_with_the_last_project_selected(self):
        first = ids(self.window("list.js", "", "", "init"))["projectPicker"]
        self.assertEqual(first["selected"], self.roots["acme-storefront"])
        self.assertEqual([i["text"] for i in first["items"]], ["acme-storefront", "payments-api", "ios-app", "No project"])
        self.assertNotIn("projectPicker", ids(self.window("list.js", "", "")))

    def test_keeps_the_selected_row(self):
        ref = json.dumps({"uid": "thread:t-crash"})
        self.assertEqual(ids(self.window("list.js", ref, ""))["list"]["data"]["select"], "thread:t-crash")

    def test_at_name_in_the_message_box_filters(self):
        rows = ids(self.window("list.js", "", "deploy @kube"))["list"]["data"]["src"]
        self.assertEqual([r["title.text"] for r in rows], ["kubernetes-charts"])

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

    def test_new_thread_names_the_project_in_the_dropdown(self):
        update = ids(self.window("preview.js", json.dumps({"kind": "new", "tint": "x"}), "payments-api"))
        self.assertIn("in payments-api", update["previewMeta"]["text"])


class Submit(DemoCase):
    def test_new_thread_starts_in_the_dropdown_project(self):
        self.window("submit.js", "fix the build", json.dumps({"uid": "new", "kind": "new"}), "send", self.roots["ios-app"])
        call = self.t3_calls()[-1]
        self.assertEqual(call[:2], ["thread", "start"])
        self.assertEqual(call[-2:], [self.roots["ios-app"], "fix the build"])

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
