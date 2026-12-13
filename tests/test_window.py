"""The T3 Code window's scripts (src/t3.alfredui/scripts): the thread list, the projects list, the footer, and Enter."""

import json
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

    def test_a_thread_with_an_open_pull_request_shows_a_green_icon(self):
        rows = {r["title.text"]: r for r in self.rows("", "")}
        self.assertEqual(rows["Add partial refunds"]["prIcon.contenttintcolour"], "systemGreenColor")
        self.assertNotIn("PR", rows["Add partial refunds"]["subtitle.text"])
        self.assertTrue(rows["Crash on launch in iOS 27"]["prIcon.hidden"])


class Projects(DemoCase):
    def project_refs(self):
        return {r["title.text"]: r["ref.text"] for r in ids(self.window("projects.js", "load"))["projects"]["data"]["src"]}

    def test_the_projects_list_shows_every_project_with_none_selected(self):
        projects = ids(self.window("projects.js", "load"))["projects"]["data"]
        self.assertEqual([r["title.text"] for r in projects["src"]], ["acme-storefront", "payments-api", "ios-app", "No project"])
        self.assertEqual(projects["select"], "")

    def test_right_arrow_moves_to_the_projects_and_back(self):
        entered = self.window("projects.js", "enter", "list")
        self.assertEqual(entered["variables"]["nav"], "projects")
        self.assertEqual(entered["functions"]["ids"]["projects"], "selectfirst")
        self.assertEqual(self.window("selected.js", json.dumps({"kind": "thread", "thread": "t-crash"}), "projects"), {})
        new = json.dumps({"uid": "new:p-store", "kind": "new"})
        back = self.window("projects.js", "enter", "projects", "", "", new)
        self.assertEqual(back["variables"], {"nav": "list", "target": new, "picked": ""})
        self.assertEqual(back["functions"]["ids"]["projects"], "selectnone")

    def test_picking_a_project_makes_it_the_target(self):
        refs = self.project_refs()
        actions = self.window("projects.js", "changed", "projects", refs["ios-app"], refs["payments-api"])
        self.assertEqual(actions["variables"]["target"], refs["ios-app"])

    def test_up_on_the_first_project_goes_back(self):
        refs = self.project_refs()
        back = self.window("projects.js", "changed", "projects", refs["No project"], refs["acme-storefront"], "")
        self.assertEqual(back["variables"]["nav"], "list")
        down = self.window("projects.js", "changed", "projects", refs["acme-storefront"], refs["No project"], "")
        self.assertEqual(down["variables"]["target"], refs["acme-storefront"])

    def test_enter_on_a_picked_project_starts_a_thread_there(self):
        update = ids(self.window("submit.js", "fix the build", self.project_refs()["ios-app"], "send"))
        self.assertEqual(self.t3_calls()[-1][-2:], [self.roots["ios-app"], "fix the build"])
        self.assertEqual(update["notice"]["text"], "Started a thread in ios-app.")


class Footer(DemoCase):
    def test_new_thread_shows_the_start_keys(self):
        new = ids(self.window("list.js", "", ""))["list"]["data"]["src"][0]["ref.text"]
        self.assertIn("⇧⌘↩ Worktree", ids(self.window("selected.js", new, "list"))["keys"]["text"])

    def test_open_pr_shows_only_for_a_thread_with_one(self):
        rows = {r["title.text"]: r["ref.text"] for r in ids(self.window("list.js", "", ""))["list"]["data"]["src"]}
        self.assertIn("⌘P Open PR", ids(self.window("selected.js", rows["Add partial refunds"], "list"))["keys"]["text"])
        self.assertNotIn("⌘P", ids(self.window("selected.js", rows["Crash on launch in iOS 27"], "list"))["keys"]["text"])


class Submit(DemoCase):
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
