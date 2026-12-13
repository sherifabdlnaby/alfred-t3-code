#!/usr/bin/osascript -l JavaScript
// Alfred UI: the right side for the row selected in the thread list. A thread shows its details and latest messages;
// New thread shows the projects, and a project or repo row shows its name and folder. The row also becomes the target of ↩ and sets the footer keys.

const MESSAGES_SHOWN = 3;
const MESSAGE_CHARACTERS = 280;
const DETAILS = ["detailStatusIcon", "detailStatus", "detailModelIcon", "detailModel", "detailPrIcon", "detailPr"];

function run(argv) {
  const [refJson, nav] = argv;
  if (nav === "projects") return "{}";
  eval($.NSString.stringWithContentsOfFileEncodingError(`${workflowDir()}/shared.js`, $.NSUTF8StringEncoding, null).js);
  const ref = parseRef(refJson);
  if (!ref.kind) return JSON.stringify({ variables: { target: "" }, update: { ids: { keys: { text: "" }, threadPane: { hidden: true }, projectsPane: { hidden: false } } } });

  const ids = { keys: { text: windowFooterKeys(ref) } };
  if (ref.kind === "new") {
    Object.assign(ids, { threadPane: { hidden: true }, projectsPane: { hidden: false } });
  } else if (ref.kind !== "thread") {
    const hide = Object.fromEntries(DETAILS.map((id) => [id, { hidden: true }]));
    Object.assign(ids, hide, {
      threadPane: { hidden: false },
      projectsPane: { hidden: true },
      previewTitle: { text: ref.heading },
      preview: { text: ref.where },
    });
  } else {
    const status = statusStyle(ref.statusKey);
    const pr = pullRequestStyle(ref.pullRequestState);
    Object.assign(ids, {
      threadPane: { hidden: false },
      projectsPane: { hidden: true },
      previewTitle: { text: ref.title },
      detailStatusIcon: { hidden: false, image: { type: "symbol", src: status.symbol }, contenttintcolour: status.tint },
      detailStatus: { hidden: false, text: [ref.status || "Settled", ago(ref.updatedAt)].join(" · ") },
      detailModelIcon: providerIcon(ref.driver),
      detailModel: { hidden: false, text: ref.model },
      detailPrIcon: { hidden: !pr, ...(pr && { image: { type: "symbol", src: pr.symbol }, contenttintcolour: pr.tint }) },
      detailPr: { text: pr ? `#${ref.pullRequestNumber} ${ref.pullRequestState}` : "", hidden: !pr },
      preview: { behaviour: { mode: "replace", scroll: "end" }, text: messages(ref) },
    });
  }
  return JSON.stringify({ variables: { target: refJson }, update: { ids, relayout: true } });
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
    const all = messages.filter((m) => m.text);
    if (!all.length) return "*No messages yet.*";
    const shown = all.slice(-MESSAGES_SHOWN).map((m) => {
      const text = m.text.length > MESSAGE_CHARACTERS ? `${m.text.slice(0, MESSAGE_CHARACTERS).replace(/\s+\S*$/, "")}…` : m.text;
      return m.role === "user" ? `> ${text.replace(/\n/g, "\n> ")}` : text;
    });
    const more = all.length > MESSAGES_SHOWN ? ["*⋯ Earlier messages are in T3 Code.*"] : [];
    return [...more, ...shown].join("\n\n");
  } catch (e) {
    return "*Can't load the messages. Check that T3 Code is running.*";
  }
}

// T3 Code's provider logos, named by driver. A driver with no logo shows a generic chip.
function providerIcon(driver) {
  const logo = `${workflowDir()}/providers/${driver}.png`;
  if (!$.NSFileManager.defaultManager.fileExistsAtPath(logo)) {
    return { hidden: false, image: { type: "symbol", src: "cpu" }, contenttintcolour: "secondaryLabelColor" };
  }
  return { hidden: false, image: { type: "file", src: logo }, contenttintcolour: null };
}

function workflowDir() {
  const script = $.NSProcessInfo.processInfo.arguments.js.map((a) => a.js).find((a) => a.endsWith("preview.js"));
  const absolute = script.startsWith("/") ? script : `${$.NSFileManager.defaultManager.currentDirectoryPath.js}/${script}`;
  return $(`${absolute}/../../..`).stringByStandardizingPath.js;
}
