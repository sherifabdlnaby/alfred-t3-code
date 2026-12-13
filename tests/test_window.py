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
        self.assertIn("No T3 Code projects", ids(actions)["notice"]["text"])

    def test_a_thread_with_an_open_pull_request_shows_a_green_icon(self):
        rows = {r["title.text"]: r for r in self.rows("", "")}
        self.assertEqual(rows["Add partial refunds"]["prIcon.contenttintcolour"], "#6EE7B7")
        self.assertNotIn("PR", rows["Add partial refunds"]["subtitle.text"])
        self.assertTrue(rows["Crash on launch in iOS 27"]["prIcon.hidden"])


class Projects(DemoCase):
    def project_refs(self):
        return {r["title.text"]: r["ref.text"] for r in ids(self.window("projects.js", "load"))["projects"]["data"]["src"]}

    def test_the_projects_list_shows_every_project_with_none_selected(self):
        projects = ids(self.window("projects.js", "load"))["projects"]["data"]
        self.assertEqual([r["title.text"] for r in projects["src"]], [
            "acme-storefront", "payments-api", "ios-app", "skills", "data-pipeline", "No project",
        ])
        self.assertEqual(projects["select"], "")

    def test_right_arrow_on_new_thread_moves_to_the_projects(self):
        new = json.dumps({"uid": "new:p-store", "kind": "new"})
        actions = self.window("projects.js", "enter", "list", new)
        self.assertEqual(actions["variables"]["nav"], "projects")
        self.assertTrue(ids(actions)["projects"]["focus"])
        self.assertEqual(actions["functions"]["ids"]["projects"], "selectfirst")

    def test_right_arrow_on_a_thread_does_nothing(self):
        self.assertEqual(self.window("projects.js", "enter", "list", json.dumps({"uid": "thread:t-crash", "kind": "thread"})), {})

    def test_right_arrow_on_a_project_row_does_nothing(self):
        pay = json.dumps({"uid": "project:p-pay", "kind": "project", "project": self.roots["payments-api"]})
        self.assertEqual(self.window("projects.js", "enter", "list", pay), {})

    def test_a_project_is_the_target_only_while_the_arrows_are_in_its_list(self):
        ios = self.project_refs()["ios-app"]
        self.assertEqual(self.window("projects.js", "changed", "projects", ios)["variables"]["target"], ios)
        self.assertEqual(self.window("projects.js", "changed", "list", ios), {})

    def test_the_thread_list_leaves_the_target_alone_while_the_arrows_are_in_the_projects(self):
        self.assertEqual(self.window("preview.js", json.dumps({"kind": "thread", "thread": "t-crash"}), "projects"), {})

    def test_enter_on_a_picked_project_starts_a_thread_there(self):
        update = ids(self.window("submit.js", "fix the build", self.project_refs()["ios-app"], "send"))
        self.assertEqual(self.t3_calls()[-1][-2:], [self.roots["ios-app"], "fix the build"])
        self.assertIn("ios-app", update["notice"]["text"])


class Side(DemoCase):
    def refs(self):
        return {r["title.text"]: r["ref.text"] for r in ids(self.window("list.js", "", ""))["list"]["data"]["src"]}

    def test_a_thread_shows_its_details(self):
        update = ids(self.window("preview.js", self.refs()["Add partial refunds"], "list"))
        self.assertFalse(update["threadPane"]["hidden"])
        self.assertTrue(update["projectsPane"]["hidden"])
        self.assertEqual(update["previewTitle"]["text"], "Add partial refunds")
        self.assertTrue(update["detailStatus"]["text"].startswith("Awaiting Input"))
        self.assertEqual(update["detailModel"]["text"], "fable-5-2")
        self.assertEqual(update["detailPr"]["text"], "#41 open")
        self.assertEqual(update["detailPrIcon"]["contenttintcolour"], "#6EE7B7")

    def test_a_thread_shows_its_provider_logo(self):
        icon = ids(self.window("preview.js", self.refs()["Crash on launch in iOS 27"], "list"))["detailModelIcon"]
        self.assertTrue(icon["image"]["src"].endswith("/providers/codex.png"))

    def test_a_provider_with_no_logo_shows_a_generic_icon(self):
        ref = json.loads(self.refs()["Crash on launch in iOS 27"]) | {"driver": "someNewAgent"}
        icon = ids(self.window("preview.js", json.dumps(ref), "list"))["detailModelIcon"]
        self.assertEqual(icon["image"], {"type": "symbol", "src": "cpu"})

    def test_a_thread_with_no_pull_request_hides_it(self):
        update = ids(self.window("preview.js", self.refs()["Crash on launch in iOS 27"], "list"))
        self.assertTrue(update["detailPr"]["hidden"])

    def test_a_thread_shows_its_last_messages_and_says_there_are_more(self):
        text = ids(self.window("preview.js", self.refs()["Fix flaky checkout test"], "list"))["preview"]["text"]
        paragraphs = text.split("\n\n")
        self.assertEqual(len(paragraphs), 4)
        self.assertIn("Earlier messages", paragraphs[0])
        self.assertNotIn("Checkout is flaky again.", text)
        self.assertIn("> Why does checkout fail on CI?", text)

    def test_a_short_thread_shows_every_message_with_no_more_line(self):
        ref = json.loads(self.refs()["Crash on launch in iOS 27"])
        previews = self.snapshot.parent / "previews"
        previews.mkdir(parents=True, exist_ok=True)
        (previews / "t-crash.json").write_text(json.dumps({"updatedAt": ref["updatedAt"], "messages": [{"role": "user", "text": "It crashes."}]}))
        self.assertEqual(ids(self.window("preview.js", json.dumps(ref), "list"))["preview"]["text"], "> It crashes.")

    def test_a_long_message_is_cut_at_a_word(self):
        ref = json.loads(self.refs()["Crash on launch in iOS 27"])
        previews = self.snapshot.parent / "previews"
        previews.mkdir(parents=True, exist_ok=True)
        long = "word " * 100
        (previews / "t-crash.json").write_text(json.dumps({"updatedAt": ref["updatedAt"], "messages": [{"role": "assistant", "text": long}]}))
        text = ids(self.window("preview.js", json.dumps(ref), "list"))["preview"]["text"]
        self.assertTrue(text.endswith("word…"))
        self.assertLess(len(text), len(long))

    def test_a_thread_shows_its_saved_messages_and_updates_them_in_the_background(self):
        self.build_snapshot()
        thread = next(t for t in json.loads(self.snapshot.read_text())["threads"] if t["threadId"] == "t-checkout")
        ref = json.loads(self.refs()[thread["title"]])
        loads = self.preview_loads()
        self.window("preview.js", json.dumps({**ref, "updatedAt": thread["updatedAt"]}), "list")
        self.assertEqual(self.preview_loads(), loads)

        update = ids(self.window("preview.js", json.dumps({**ref, "updatedAt": "2099-01-01T00:00:00Z"}), "list"))
        self.assertIn("> Why does checkout fail on CI?", update["preview"]["text"])
        self.assertEqual(self.preview_loads(), loads + 1)

    def test_works_when_alfred_passes_no_t3_command(self):
        home = self.demo / "home"
        (home / ".local" / "bin").mkdir(parents=True)
        (home / ".local" / "bin" / "t3").symlink_to(self.env["T3_BIN"])
        update = ids(self.window("preview.js", self.refs()["Fix flaky checkout test"], "list", T3_BIN=None, HOME=home))
        self.assertIn("> Why does checkout fail on CI?", update["preview"]["text"])

    def test_new_thread_shows_the_projects_and_the_start_keys(self):
        update = ids(self.window("preview.js", self.refs()["New thread"], "list"))
        self.assertTrue(update["threadPane"]["hidden"])
        self.assertFalse(update["projectsPane"]["hidden"])
        self.assertIn("⇧⌘↩ Worktree", update["keys"]["text"])

    def test_a_project_row_names_the_project_with_no_details(self):
        rows = {r["title.text"]: r["ref.text"] for r in ids(self.window("list.js", "", "go @pay"))["list"]["data"]["src"]}
        update = ids(self.window("preview.js", rows["New thread in payments-api"], "list"))
        self.assertEqual(update["previewTitle"]["text"], "New thread in payments-api")
        self.assertTrue(update["detailStatus"]["hidden"])
        self.assertTrue(update["projectsPane"]["hidden"])

    def test_a_repo_row_names_the_new_project(self):
        rows = {r["title.text"]: r["ref.text"] for r in ids(self.window("list.js", "", "go @design"))["list"]["data"]["src"]}
        self.assertEqual(ids(self.window("preview.js", rows["design-system"], "list"))["previewTitle"]["text"], "New project: design-system")

    def test_the_recent_threads_row_clears_the_target_and_the_keys(self):
        actions = self.window("preview.js", "", "list")
        self.assertEqual(actions["variables"]["target"], "")
        self.assertEqual(ids(actions)["keys"]["text"], "")

    def test_open_pr_key_shows_only_for_a_thread_with_one(self):
        refs = self.refs()
        self.assertIn("⌘P Open PR", ids(self.window("preview.js", refs["Add partial refunds"], "list"))["keys"]["text"])
        self.assertNotIn("⌘P", ids(self.window("preview.js", refs["Crash on launch in iOS 27"], "list"))["keys"]["text"])


class Submit(DemoCase):
    def thread_ref(self, title):
        return next(r for r in ids(self.window("list.js", "", ""))["list"]["data"]["src"] if r["title.text"] == title)["ref.text"]

    def test_send_says_so_in_the_window_only(self):
        update = ids(self.window("submit.js", "ship it", self.thread_ref("Add partial refunds"), "send"))
        self.assertEqual(self.t3_calls()[-1][-2:], ["t-refunds", "ship it"])
        self.assertIn("Add partial refunds", update["notice"]["text"])
        self.assertNotIn("display notification", self.commands())

    def test_cmd_enter_on_a_thread_sends_then_opens_it(self):
        self.window("submit.js", "ship it", self.thread_ref("Crash on launch in iOS 27"), "open")
        self.assertEqual(self.t3_calls()[-1][-2:], ["t-crash", "ship it"])
        self.assertIn("open t3code://app/threads/demo-env/t-crash", self.commands())

    def test_cmd_enter_with_no_message_only_opens_the_thread(self):
        self.window("submit.js", "", self.thread_ref("Crash on launch in iOS 27"), "open")
        self.assertIn("open t3code://app/threads/demo-env/t-crash", self.commands())
        self.assertEqual(self.t3_calls(), [])

    def test_cmd_enter_on_a_search_hit_with_no_message_opens_it(self):
        self.window("submit.js", "?checkout", self.thread_ref("Fix flaky checkout test"), "open")
        self.assertIn("open t3code://app/threads/demo-env/t-checkout", self.commands())
        self.assertEqual(self.t3_calls(), [])

    def test_worktree_key_on_a_project_starts_a_thread_in_a_worktree(self):
        pay = next(r for r in ids(self.window("list.js", "", "go @pay"))["list"]["data"]["src"] if r["title.text"] == "New thread in payments-api")
        self.window("submit.js", "fix it", pay["ref.text"], "worktree")
        self.assertIn("--worktree", self.t3_calls()[-1])

    def test_a_failed_start_shows_the_reason_in_the_window_only(self):
        store = next(r for r in ids(self.window("list.js", "", ""))["list"]["data"]["src"] if r["title.text"] == "New thread")
        update = ids(self.window("submit.js", "fix it", store["ref.text"], "worktree"))
        self.assertIn("no remote default branch", update["notice"]["text"])
        self.assertEqual(update["composer"]["text"], "fix it")
        self.assertNotIn("display notification", self.commands())

    def test_worktree_key_on_a_thread_sends_nothing(self):
        update = ids(self.window("submit.js", "draft", self.thread_ref("Crash on launch in iOS 27"), "worktree"))
        self.assertEqual(update["composer"]["text"], "draft")
        self.assertEqual(self.t3_calls(), [])

    def test_send_refreshes_the_list(self):
        update = ids(self.window("submit.js", "ship it", self.thread_ref("Add partial refunds"), "send"))
        self.assertEqual(update["list"]["data"]["select"], "thread:t-refunds")

    def test_a_send_from_the_projects_list_targets_the_selected_thread_list_row(self):
        ios = next(r for r in ids(self.window("projects.js", "load"))["projects"]["data"]["src"] if r["title.text"] == "ios-app")
        actions = self.window("submit.js", "fix the build", ios["ref.text"], "send")
        self.assertEqual(actions["variables"]["nav"], "list")
        self.assertEqual(json.loads(actions["variables"]["target"])["kind"], "new")
        self.assertTrue(ids(actions)["composer"]["focus"])

    def test_effort_with_no_model_to_change_says_so(self):
        (self.demo / "t3-home" / "userdata" / "settings.json").unlink()
        ref = next(r for r in ids(self.window("list.js", "", ""))["list"]["data"]["src"] if r["title.text"] == "New thread")["ref.text"]
        update = ids(self.window("submit.js", "go !high", ref, "send"))
        self.assertIn("!model", update["notice"]["text"])
        self.assertEqual(update["composer"]["text"], "go !high")
        self.assertEqual(self.t3_calls(), [])

    def test_cmd_p_opens_the_threads_pull_request(self):
        self.window("submit.js", "", self.thread_ref("Add partial refunds"), "pr")
        self.assertIn("open https://github.com/acme/payments-api/pull/41", self.commands())

    def test_cmd_p_on_a_thread_with_no_pull_request_says_so(self):
        update = ids(self.window("submit.js", "", self.thread_ref("Crash on launch in iOS 27"), "pr"))
        self.assertIn("pull request", update["notice"]["text"])
        self.assertNotIn("open https://", self.commands())

    def test_nothing_picked_puts_the_message_back(self):
        update = ids(self.window("submit.js", "keep me @x", "", "send"))
        self.assertEqual(update["composer"]["text"], "keep me @x")
        self.assertEqual(self.t3_calls(), [])


if __name__ == "__main__":
    unittest.main()
