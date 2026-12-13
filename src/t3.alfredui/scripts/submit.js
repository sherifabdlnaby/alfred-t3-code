#!/usr/bin/osascript -l JavaScript
// Alfred UI: acts on the composer text and the selected row through the workflow's run.sh.

function run(argv) {
  const [composer, refJson, mode] = argv;
  const app = Application.currentApplication();
  app.includeStandardAdditions = true;
  const root = workflowDir();
  eval($.NSString.stringWithContentsOfFileEncodingError(`${root}/shared.js`, $.NSUTF8StringEncoding, null).js);
  const runSh = (env, text) =>
    app.doShellScript(`${Object.entries(env).map(([k, v]) => `${k}=${shellQuote(v)}`).join(" ")} ${shellQuote(`${root}/run.sh`)} ${shellQuote(text)}`);

  const ref = parseRef(refJson);
  if (!ref.kind) return notice("Pick a project or a thread first.", composer);

  if (mode === "pr") {
    if (!ref.pullRequest) return notice("⌘P opens a thread's pull request. Pick a thread that has one.");
    runSh({ action: "open_url", url: ref.pullRequest }, "");
    return "";
  }
  if (mode === "worktree" && ref.kind === "thread") return notice("⇧⌘↩ starts a thread in a new worktree. Pick New thread or a project.", composer);

  let data;
  try {
    data = readSnapshot(root);
  } catch (e) {
    return notice("Can't read T3 Code. Check that it is running, then press ↩ again.", composer);
  }
  const msg = parseMessage(composer, data.models);
  if (mode === "open" && ref.kind === "thread" && !msg.text.trim()) {
    runSh({ action: "open", thread: ref.thread }, "");
    return notice("", composer);
  }
  if (!msg.text.trim()) return notice("Type a message first.", composer);

  let env;
  if (ref.kind === "thread") {
    env = { action: "send", thread: ref.thread, thread_title: ref.title };
  } else {
    env = {
      action: "start",
      project: ref.project,
      project_title: ref.title,
      new_project: ref.kind === "folder" ? "1" : "",
      worktree: mode === "worktree" ? "1" : "",
    };
  }
  if (mode === "open") env.open = "1";
  const base =
    ref.kind === "thread"
      ? data.threads.find((t) => t.threadId === ref.thread)?.modelSelection
      : data.projects.find((p) => p.root === ref.project)?.modelSelection;
  const { run } = runFor(msg, base || data.models.default, data.models);
  if ((msg.effort || msg.fast) && !run.model) return notice("Add a !model token. There is no model to set the effort or fast mode on.", composer);
  Object.assign(env, run, { notifications: "0", in_window: "1" });

  try {
    runSh(env, msg.text);
  } catch (e) {
    const what = env.action === "start" ? "Can't start the thread" : "Can't send the message";
    return notice(`${what}: ${e.message.split(/[\r\n]+/).filter(Boolean).pop()} Check that T3 Code is running, then press ↩ again.`, composer);
  }

  const done = env.action === "start" ? `Started a thread in ${ref.title}.` : `Sent to ${ref.title}.`;
  try {
    app.doShellScript(`${shellQuote(`${root}/data.js`)} >/dev/null`);
    const refreshed = JSON.parse(app.doShellScript(`${shellQuote(`${root}/t3.alfredui/scripts/list.js`)} ${shellQuote(refJson)}`));
    const { src, select } = refreshed.update.ids.list.data;
    const target = src.find((r) => r.uid === select)?.["ref.text"] || "";
    refreshed.variables = { query: "", nav: "list", target };
    Object.assign(refreshed.update.ids, { notice: { text: done }, keys: { text: windowFooterKeys(parseRef(target)) }, composer: { focus: true } });
    refreshed.functions = { ids: { projects: "selectnone" } };
    return JSON.stringify(refreshed);
  } catch (e) {
    return notice(done);
  }
}

// ui.json clears the composer before it runs this script, so a message that was not sent goes back into it.
function notice(text, message) {
  const ids = { notice: { text } };
  if (message !== undefined) ids.composer = { text: message };
  return JSON.stringify({ update: { ids } });
}

function workflowDir() {
  const script = $.NSProcessInfo.processInfo.arguments.js.map((a) => a.js).find((a) => a.endsWith("submit.js"));
  const absolute = script.startsWith("/") ? script : `${$.NSFileManager.defaultManager.currentDirectoryPath.js}/${script}`;
  return $(`${absolute}/../../..`).stringByStandardizingPath.js;
}
