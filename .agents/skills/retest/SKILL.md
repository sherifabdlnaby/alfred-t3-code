---
name: retest
description: Re-test the workflow against the installed T3 Code, Alfred and macOS, and update the tested versions in the README.
disable-model-invocation: true
metadata:
  version: "0.1.0"
---

# retest

Prove the workflow still works with what is installed now, then record it. The README's "Tested with" line changes only when every step passes.

Commands here are the usual call, not the tools' full surface; read `--help` when one does not fit.

1. **Versions.** One read, saved for the report and the table:

   ```sh
   mkdir -p build
   { sw_vers -productVersion
     /usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "/Applications/Alfred 6.app/Contents/Info.plist"
     ~/.local/bin/t3 --version
     mise --version; } | tee build/versions.txt
   ```

2. **Tests.** `mise run test`. They use the made-up T3 in `tests/demo.py`, so they prove the workflow's own logic, not T3 compatibility.

3. **The t3 commands the workflow calls.** For each `t3` subcommand that a file under `src/` calls (e.g. `thread start`, `thread list`, `thread show`), run its `--help` and confirm every flag those files pass still exists. A missing or renamed flag is a failure.

4. **T3 Code's database.** Check each table and column that the SQL in `src/data.js` and `src/shared.js` names is still there, with
   `sqlite3 -readonly ~/.t3/userdata/statev2.sqlite '.schema <table>'`. Also check the `settings.json` keys `data.js` reads (e.g. `defaultModelSelection`) still exist.

5. **Real data.** `mise run bench`. Its "real" table runs the scripts against the installed T3 Code; a failure or a run that returns no projects is a failure. Note the cached `t3` time in the report.

6. **Record.** All passed: update the versions in the README's "Tested with" line from `build/versions.txt`. A failure: leave the line, and report the step, the version that changed, and what broke.

Do not commit; report the diff.

## Compatibility

Needs: macOS, mise, T3 Code installed with its `t3` command, Alfred 6.
Hosts: Claude Code CLI on the Mac that runs the workflow yes. Linux, cloud, or sandbox no (no osascript, no T3 Code app).
