"""The t3 keyword (src/t3.js): which rows show, what each row sends to run.sh, and the cache."""

import json
import os
import time
import unittest

from support import DemoCase


class DefaultRows(DemoCase):
    def test_first_row_starts_a_thread_in_the_last_project(self):
        first = self.rows("fix the build")[0]
        self.assertEqual(first["title"], "New thread")
        self.assertEqual(first["variables"]["project"], self.roots["acme-storefront"])
        self.assertEqual(first["arg"], "fix the build")

    def test_threads_follow_ones_that_need_you_then_open_ones_then_newest(self):
        titles = [r["title"] for r in self.rows("hi")[1:]]
        self.assertEqual(titles, [
            "Add partial refunds", "Fix flaky checkout test", "Rewrite the pricing page copy",
            "Crash on launch in iOS 27", "Write a skill for release notes", "Speed up the nightly dbt run",
            "Tighten the review skill's rules", "Backfill November events", "Upgrade the Stripe SDK",
            "Best espresso grinder under $300",
        ])

    def test_a_thread_row_sends_the_message_to_that_thread(self):
        row = next(r for r in self.rows("also check CI") if r["title"] == "Add partial refunds")
        self.assertEqual(row["variables"]["action"], "send")
        self.assertEqual(row["variables"]["thread"], "t-refunds")

    def test_no_message_means_nothing_to_send(self):
        self.assertFalse(any(r["valid"] for r in self.rows("")))
        self.assertTrue(all(r["valid"] for r in self.rows("hi")))

    def test_new_thread_goes_to_the_project_used_last_even_with_old_open_threads(self):
        def change(threads):
            pay = threads[self.roots["payments-api"]]
            pay[0]["updatedAt"] = "2025-01-01T00:00:00.000Z"
            pay[1]["updatedAt"] = "2099-01-01T00:00:00.000Z"
            return threads
        self.edit_threads(change)
        self.assertEqual(self.rows("hi")[0]["variables"]["project"], self.roots["payments-api"])

    def test_no_projects_says_so(self):
        self.sql("delete from projection_projects")
        rows = self.rows("hi")
        self.assertEqual([r["title"] for r in rows], ["No T3 Code projects yet"])

    def test_a_project_path_with_a_quote_works(self):
        quoted = f"{self.env['repo_roots']}/bob's app"
        os.rename(self.roots["ios-app"], quoted)
        self.sql(f"update projection_projects set workspace_root = '{quoted.replace(chr(39), chr(39) * 2)}' where project_id = 'p-ios'")
        self.edit_threads(lambda threads: {quoted if root == self.roots["ios-app"] else root: listed for root, listed in threads.items()})
        self.assertIn("Crash on launch in iOS 27", [r["title"] for r in self.rows("hi")])

    def test_tab_on_new_thread_opens_the_picker(self):
        self.assertEqual(self.rows("fix it")[0]["autocomplete"], " fix it @")
        self.assertEqual(self.rows("")[0]["autocomplete"], " @")


class Picker(DemoCase):
    def test_lists_projects_by_recent_use_then_recent_threads(self):
        rows = self.rows("fix it @")
        projects = ["acme-storefront", "payments-api", "ios-app", "skills", "data-pipeline", "No project"]
        self.assertEqual([r["title"] for r in rows[:6]], projects)
        self.assertFalse(rows[6]["valid"])
        self.assertEqual(rows[7]["title"], "Add partial refunds")

    def test_tab_on_a_project_lists_its_threads(self):
        row = next(r for r in self.rows("fix it !sonnet @") if r["title"] == "payments-api")
        rows = self.rows(row["autocomplete"])
        self.assertEqual([r["title"] for r in rows], ["New thread in payments-api", "Add partial refunds", "Upgrade the Stripe SDK"])
        self.assertEqual(rows[0]["variables"]["project"], self.roots["payments-api"])
        self.assertEqual(rows[0]["arg"], "fix it")
        self.assertEqual(rows[0]["variables"]["model"], "claude-sonnet-5-5")

    def test_tab_on_a_thread_opens_its_view_with_the_message(self):
        row = next(r for r in self.rows("fix it !sonnet") if r["title"] == "Add partial refunds")
        view = self.rows(row["autocomplete"])
        self.assertEqual(view[0]["title"], "Send to Add partial refunds")
        self.assertEqual(view[0]["arg"], "fix it")
        self.assertEqual(view[0]["variables"]["model"], "claude-sonnet-5-5")
        self.assertIn("restock", view[1]["text"]["largetype"])

    def test_the_thread_view_survives_a_rename(self):
        row = next(r for r in self.rows("") if r["title"] == "Crash on launch in iOS 27")

        def rename(threads):
            threads[self.roots["ios-app"]][0]["title"] = "iOS 27 launch crash"
            return threads
        self.edit_threads(rename)
        self.build_snapshot()
        view = self.rows(f"{row['autocomplete']}hello")
        self.assertEqual(view[0]["variables"]["thread"], "t-crash")
        self.assertEqual(view[0]["arg"], "hello")

    def test_a_thread_title_with_the_separator_stays_out_of_the_message(self):
        def change(threads):
            threads[self.roots["payments-api"]][0]["title"] = "Refunds ▸ partial"
            return threads
        self.edit_threads(change)
        row = next(r for r in self.rows("") if r["title"] == "Refunds ▸ partial")
        self.assertEqual(self.rows(f"{row['autocomplete']}ship it")[0]["arg"], "ship it")

    def test_a_repo_not_in_t3_is_added_when_picked(self):
        row = next(r for r in self.rows("deploy @kube") if r["title"] == "kubernetes-charts")
        self.assertEqual(row["variables"]["new_project"], "1")
        self.assertEqual(row["arg"], "deploy")

    def test_name_matches_threads_too(self):
        titles = [r["title"] for r in self.rows("x @stripe")]
        self.assertEqual(titles, ["Upgrade the Stripe SDK"])

    def test_nothing_matches(self):
        self.assertEqual(self.rows("x @zzz")[0]["title"], "Nothing matches @zzz")


class Tokens(DemoCase):
    def test_model_and_effort(self):
        variables = self.rows("fix it !sonnet !high")[0]["variables"]
        self.assertEqual(variables["model"], "claude-sonnet-5-5")
        self.assertEqual(variables["model_options"], "effort=high")
        self.assertEqual(self.rows("fix it !sonnet !high")[0]["arg"], "fix it")

    def test_effort_alone_keeps_the_threads_own_model(self):
        row = next(r for r in self.rows("go !high") if r["title"] == "Add partial refunds")
        self.assertEqual(row["variables"]["model"], "claude-fable-5-2")

    def test_effort_alone_on_new_thread_uses_t3s_default(self):
        self.assertEqual(self.rows("go !max")[0]["variables"]["model"], "claude-opus-5-5")

    def test_effort_with_no_model_to_change_sends_without_one(self):
        (self.demo / "t3-home" / "userdata" / "settings.json").unlink()
        first = self.rows("go !high")[0]
        self.assertEqual(first["arg"], "go")
        self.assertNotIn("model", first["variables"])

    def test_a_hidden_model_stays_in_the_message(self):
        row = self.rows("try !claude-sonnet-5")[0]
        self.assertEqual(row["arg"], "try !claude-sonnet-5")
        self.assertNotIn("model", row["variables"])

    def test_unknown_words_stay_in_the_message(self):
        self.assertEqual(self.rows("this is !important")[0]["arg"], "this is !important")


class Search(DemoCase):
    def test_question_mark_finds_threads_by_what_their_messages_say(self):
        rows = self.rows("?order")
        self.assertEqual({r["title"] for r in rows}, {"Fix flaky checkout test", "Add partial refunds"})
        refunds = next(r for r in rows if r["title"] == "Add partial refunds")
        self.assertIn("order total", refunds["subtitle"])
        self.assertFalse(refunds["valid"])

    def test_fewer_than_3_letters_say_how_to_search(self):
        rows = self.rows("?or")
        self.assertEqual(len(rows), 1)
        self.assertFalse(rows[0]["valid"])


class PullRequests(DemoCase):
    def test_a_thread_shows_its_open_pull_request_and_ctrl_opens_it(self):
        row = next(r for r in self.rows("x") if r["title"] == "Add partial refunds")
        self.assertIn("PR #41 open", row["subtitle"])
        self.assertEqual(row["mods"]["ctrl"]["variables"], {"action": "open_url", "url": "https://github.com/acme/payments-api/pull/41"})
        self.run_sh("", **row["mods"]["ctrl"]["variables"])
        self.assertIn("open https://github.com/acme/payments-api/pull/41", self.commands())

    def test_a_thread_with_no_pull_request_has_no_ctrl_key(self):
        row = next(r for r in self.rows("x") if r["title"] == "Fix flaky checkout test")
        self.assertNotIn("ctrl", row["mods"])


class Settings(DemoCase):
    def test_window_mode_opens_the_window_with_the_message(self):
        rows = self.rows("don't break it", mode="window", alfred_workflow_bundleid="demo.bundle")
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["arg"], "don't break it")
        self.assertEqual(rows[0]["variables"], {"action": "window"})
        self.assertIn('run trigger "window"', self.commands())
        self.assertIn("demo.bundle", self.commands())
        self.assertIn("don't break it", self.commands())
        self.assertEqual(self.t3_calls(), [])

    def test_the_keyword_opens_the_window_when_mode_is_not_set(self):
        rows = self.rows("hi", mode=None)
        self.assertEqual(rows[0]["variables"], {"action": "window"})
        self.assertIn('run trigger "window"', self.commands())

    def test_window_mode_opens_the_window_at_most_once_every_2_seconds(self):
        marker = self.snapshot.parent / "window-opened"
        marker.parent.mkdir(parents=True, exist_ok=True)
        marker.touch()
        just_now = time.time()
        os.utime(marker, (just_now, just_now + 60))
        self.rows("second", mode="window")
        self.assertNotIn('run trigger "window"', self.commands())

        os.utime(marker, (just_now - 30, just_now - 30))
        self.rows("third", mode="window")
        self.assertIn("third", self.commands())

    def test_threads_off(self):
        self.assertEqual([r["title"] for r in self.rows("hi", show_threads="0")], ["New thread"])

    def test_repo_search_off(self):
        self.assertIn("kubernetes-charts", [r["title"] for r in self.rows("x @kube")])
        titles = [r["title"] for r in self.rows("x @kube", repo_search="0")]
        self.assertNotIn("kubernetes-charts", titles)

    def test_threads_shown(self):
        self.assertEqual(len(self.rows("hi", threads_shown="2")), 3)


class Cache(DemoCase):
    def test_a_snapshot_from_an_older_workflow_is_rebuilt(self):
        self.snapshot.write_text(json.dumps({"projects": [], "threads": []}))
        self.assertEqual(self.rows("hi")[0]["variables"]["project"], self.roots["acme-storefront"])

    def test_large_thread_lists_from_many_projects_all_arrive(self):
        threads = json.loads((self.demo / "threads.json").read_text())
        for root, listed in threads.items():
            threads[root] = [{**listed[0], "threadId": f"{root}-{n}", "title": "x" * 200} for n in range(300)]
        (self.demo / "threads.json").write_text(json.dumps(threads))
        for _ in range(3):
            self.build_snapshot()
            self.assertEqual(len(json.loads(self.snapshot.read_text())["threads"]), 300 * len(threads))

    def test_works_without_t3_settings(self):
        (self.demo / "t3-home" / "userdata" / "settings.json").unlink()
        self.assertEqual(self.rows("hi")[0]["title"], "New thread")

    def test_shows_the_saved_copy_and_refreshes_it_in_the_background(self):
        self.build_snapshot()
        threads = json.loads((self.demo / "threads.json").read_text())
        store = self.roots["acme-storefront"]
        threads[store].append({**threads[store][0], "threadId": "t-new", "title": "A thread made after the snapshot"})
        (self.demo / "threads.json").write_text(json.dumps(threads))
        self.make_stale()

        stale = self.t3("hi")
        self.assertNotIn("A thread made after the snapshot", [r["title"] for r in stale["items"]])
        self.assertEqual(stale["rerun"], 0.5)

        fresh = self.t3("hi")
        self.assertIn("A thread made after the snapshot", [r["title"] for r in fresh["items"]])
        self.assertNotIn("rerun", fresh)


if __name__ == "__main__":
    unittest.main()
