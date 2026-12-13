#!/usr/bin/osascript -l JavaScript
// Alfred UI: shows the selected row ($1, its ref) in the preview. A thread shows its latest messages, yours quoted,
// from the saved preview when there is one (see readPreview in shared.js).

ObjC.import("stdlib");

function run(argv) {
  eval($.NSString.stringWithContentsOfFileEncodingError(`${workflowDir()}/shared.js`, $.NSUTF8StringEncoding, null).js);
  let ref;
  try {
    ref = JSON.parse(argv[0]);
  } catch (e) {
    return JSON.stringify({ update: { ids: { previewTitle: { text: "" }, previewMeta: { text: "" }, preview: { text: "" } } } });
  }

  const thread = ref.kind === "thread";
  const label = thread ? ref.status : ref.kind === "folder" ? "New project" : "New thread";
  return JSON.stringify({
    update: {
      ids: {
        previewTitle: { text: thread ? ref.title : ref.heading },
        previewMeta: { text: `●  ${label}  ·  ${thread ? `${ref.project}  ·  ${ref.age}` : ref.where}`, colour: ref.tint },
        preview: { behaviour: { mode: "replace", scroll: "end" }, text: thread ? messages(ref) : hints(ref) },
      },
    },
  });
}

function hints(ref) {
  return [
    ref.kind === "folder"
      ? "Type a message and press **↩** to add this folder to T3 Code and start a thread in it."
      : "Type a message and press **↩** to start a thread here. It runs in the background.",
    "**⌘↩** starts it in a new git worktree based on the remote default branch.",
    "**⌥↩** starts it and opens it in T3 Code.",
  ].join("\n\n");
}

function messages(ref) {
  const app = Application.currentApplication();
  app.includeStandardAdditions = true;
  try {
    const saved = readPreview(ref.thread);
    let messages = saved?.messages;
    if (!saved) {
      messages = JSON.parse(app.doShellScript(previewCommand(ref.thread))).messages;
      savePreview(ref.thread, ref.updatedAt, messages);
    } else if (saved.updatedAt !== ref.updatedAt) {
      app.doShellScript(`('${workflowDir()}/data.js' preview '${ref.thread}' '${ref.updatedAt}' >/dev/null 2>&1 &)`);
    }
    const shown = messages
      .filter((m) => m.text)
      .map((m) => (m.role === "user" ? `> ${m.text.replace(/\n/g, "\n> ")}` : m.text));
    return shown.length ? shown.join("\n\n") : "*No messages yet.*";
  } catch (e) {
    return "*Can't load the messages. Check that T3 Code is running.*";
  }
}

function workflowDir() {
  const script = $.NSProcessInfo.processInfo.arguments.js.map((a) => a.js).find((a) => a.endsWith("preview.js"));
  const absolute = script.startsWith("/") ? script : `${$.NSFileManager.defaultManager.currentDirectoryPath.js}/${script}`;
  return $(`${absolute}/../../..`).stringByStandardizingPath.js;
}
