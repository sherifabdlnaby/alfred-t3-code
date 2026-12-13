#!/usr/bin/osascript -l JavaScript
// Alfred UI: shows the selected row in the preview.

ObjC.import("stdlib");

function run(argv) {
  eval($.NSString.stringWithContentsOfFileEncodingError(`${workflowDir()}/shared.js`, $.NSUTF8StringEncoding, null).js);
  const [refJson, nav] = argv;
  if (nav === "projects") return "{}";
  let ref;
  try {
    ref = JSON.parse(refJson);
  } catch (e) {
    return JSON.stringify({ variables: { target: "" }, update: { ids: { previewTitle: { text: "" }, previewMeta: { text: "" }, preview: { text: "" } } } });
  }

  const thread = ref.kind === "thread";
  const keys = thread
    ? ["↩ Send", "⌘↩ Send and open", ref.pullRequest && "⌘P Open PR", "→ Projects"]
    : ["↩ Start", "⌘↩ Start and open", "⇧⌘↩ Worktree", "→ Projects"];
  return JSON.stringify({
    variables: { target: refJson },
    update: {
      ids: {
        keys: { text: keys.filter(Boolean).join("   ") },
        previewTitle: { text: thread ? ref.title : ref.heading },
        previewMeta: { text: thread ? [ref.status, ref.age].filter(Boolean).join("  ·  ") : "", colour: ref.tint },
        preview: { behaviour: { mode: "replace", scroll: "end" }, text: thread ? messages(ref) : "" },
      },
    },
  });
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
      app.doShellScript(`(${shellQuote(`${workflowDir()}/data.js`)} preview ${shellQuote(ref.thread)} ${shellQuote(ref.updatedAt)} >/dev/null 2>&1 &)`);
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
