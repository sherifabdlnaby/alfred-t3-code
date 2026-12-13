#!/usr/bin/osascript -l JavaScript
// Alfred UI: acts on the composer text ($1, read with parseMessage) and the selected row ($2, its ref) through
// the workflow's run.sh. A "?" message waits and shows the reply in the preview.
// $3 is the mode: send (↩), worktree (⌘↩), open (⌥↩) or openthread (⌘O). $4 is the project in the drop-down,
// used by the New thread row.

function run(argv) {
  const [composer, refJson, mode, pickedProject] = argv;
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

  let env;
  if (mode === "openthread") {
    if (ref.kind !== "thread") return notice("⌘O opens a thread. Pick a thread first.");
    env = { action: "open", thread: ref.thread };
  } else if (!text.trim()) {
    return notice("Type a message first.", composer);
  } else if (ref.kind === "new" || ref.kind === "project" || ref.kind === "folder") {
    if (ref.kind === "new") {
      const picked = data.projects.find((p) => p.root === pickedProject) || lastProject(data.projects);
      Object.assign(ref, { project: picked.root, title: picked.title });
    }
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
  const refreshed = JSON.parse(app.doShellScript(`${quote(`${root}/t3.alfredui/scripts/list.js`)} ${quote(refJson)}`));
  refreshed.update.ids.composer = { text: "" };
  refreshed.variables = { query: "" };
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
