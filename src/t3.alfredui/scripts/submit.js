#!/usr/bin/osascript -l JavaScript
// Alfred UI: acts on the composer text ($1, read with parseMessage) and the selected row ($2, its ref) through
// the workflow's run.sh. A "?" message waits and shows the reply in the preview.
// $3 is the mode: send (↩), worktree (⌘↩), open (⌥↩) or openthread (⌘O). $4 is the project New thread uses.
// ↩ on a row of the project list picks that project for New thread and keeps the message.

function run(argv) {
  const [composer, refJson, mode, newProject] = argv;
  const app = Application.currentApplication();
  app.includeStandardAdditions = true;
  const root = workflowDir();
  eval($.NSString.stringWithContentsOfFileEncodingError(`${root}/shared.js`, $.NSUTF8StringEncoding, null).js);
  const data = readSnapshot(root);
  const msg = parseMessage(composer, data.models);
  const { text } = msg;
  if (msg.ask && !setting("ask_enabled", true)) return notice("Asking with ? is off in Configure Workflow.", composer);

  let ref;
  try {
    ref = JSON.parse(refJson);
  } catch (e) {
    return notice("Pick a project or a thread first.", composer);
  }

  const list = (args) => JSON.parse(app.doShellScript(`${quote(`${root}/t3.alfredui/scripts/list.js`)} ${args.map(quote).join(" ")}`));
  if (ref.kind === "pick") {
    const picked = list([JSON.stringify({ uid: `new:${ref.uid.split(":")[1]}` }), composer, "", ref.project]);
    picked.update.ids.composer = { text: composer };
    picked.update.ids.notice = { text: `New thread goes to ${ref.title}.` };
    return JSON.stringify(picked);
  }

  let env;
  if (mode === "openthread") {
    if (ref.kind !== "thread") return notice("⌘O opens a thread. Pick a thread first.");
    env = { action: "open", thread: ref.thread };
  } else if (!text.trim()) {
    return notice("Type a message first.", composer);
  } else if (ref.kind === "new" || ref.kind === "project" || ref.kind === "folder") {
    env = {
      action: "start",
      project: ref.project,
      project_title: ref.title,
      new_project: ref.kind === "folder" ? "1" : "",
      worktree: mode === "worktree" ? "1" : "",
    };
  } else {
    env = { action: "send", thread: ref.thread, thread_title: ref.title };
  }
  if (mode === "open") env.open = "1";
  const project = data.projects.find((p) => p.root === ref.project);
  const base =
    ref.kind === "thread"
      ? data.threads.find((t) => t.threadId === ref.thread)?.modelSelection
      : project?.modelSelection || data.models.default;
  Object.assign(env, runFor(msg, base || data.models.default, data.models).run, msg.ask ? { print_reply: "1" } : {});

  const assignments = Object.entries(env).map(([k, v]) => `${k}=${quote(v)}`).join(" ");
  let reply;
  try {
    reply = app.doShellScript(`${assignments} ${quote(`${root}/run.sh`)} ${quote(text)}`);
  } catch (e) {
    return notice(`Could not send: ${e.message.split("\n").pop()} Check that T3 Code is running, then press ↩ again.`, composer);
  }
  if (env.action === "open") return "";

  const done = env.action === "start" ? `Started a thread in ${ref.title}.` : `Sent to ${ref.title}.`;
  app.doShellScript(`${quote(`${root}/data.js`)} refresh`);
  const refreshed = list([refJson, "", "", newProject || ""]);
  refreshed.update.ids.composer = { text: "" };
  refreshed.variables.query = "";
  refreshed.update.ids.notice = { text: msg.ask ? `Answer from ${ref.title}:` : done };
  if (msg.ask) refreshed.update.ids.preview = { behaviour: { mode: "replace", scroll: "start" }, text: reply };
  return JSON.stringify(refreshed);
}

// ui.json clears the composer before running this script, so a message that was not sent goes back into it.
function notice(text, message) {
  const ids = { notice: { text } };
  if (message !== undefined) ids.composer = { text: message };
  return JSON.stringify({ update: { ids } });
}

function quote(s) {
  return `'${String(s).replace(/'/g, "'\\''")}'`;
}

function workflowDir() {
  const script = $.NSProcessInfo.processInfo.arguments.js.map((a) => a.js).find((a) => a.endsWith("submit.js"));
  const absolute = script.startsWith("/") ? script : `${$.NSFileManager.defaultManager.currentDirectoryPath.js}/${script}`;
  return $(`${absolute}/../../..`).stringByStandardizingPath.js;
}
