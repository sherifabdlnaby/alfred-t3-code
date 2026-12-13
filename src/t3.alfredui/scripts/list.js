#!/usr/bin/osascript -l JavaScript
// Alfred UI: fills the list and the footer counts. $1 is the selected row's ref, kept selected. $2 is the composer
// text ("@name" filters the list). $3 "init", when the window opens, also fills the project drop-down.

ObjC.import("stdlib");

const THREADS = 60;

const STYLES = {
  new: { symbol: "plus.circle.fill", tint: "systemPurpleColor" },
  waiting: { symbol: "exclamationmark.bubble.fill", tint: "systemOrangeColor" },
  running: { symbol: "arrow.triangle.2.circlepath.circle.fill", tint: "systemBlueColor" },
  failed: { symbol: "xmark.octagon.fill", tint: "systemRedColor" },
  interrupted: { symbol: "pause.circle.fill", tint: "systemRedColor" },
  done: { symbol: "checkmark.circle.fill", tint: "systemGreenColor" },
  settled: { symbol: "checkmark.circle", tint: "tertiaryLabelColor" },
};

function run(argv) {
  const app = Application.currentApplication();
  app.includeStandardAdditions = true;
  const home = $.getenv("HOME");
  const root = workflowDir();
  eval($.NSString.stringWithContentsOfFileEncodingError(`${root}/shared.js`, $.NSUTF8StringEncoding, null).js);
  const data = readSnapshot(root);
  if (!setting("show_threads", true)) data.threads = [];
  if (!setting("repo_search", true)) data.folders = [];
  const { name } = parseMessage(argv[1] || "", data.models);
  const shown = name === null ? { projects: [], folders: [], threads: data.threads.slice(0, THREADS) } : matchName(data, name);
  const { projects, threads } = data;
  const icons = Object.fromEntries(projects.map((p) => [p.projectId, p.icon]));

  const row = (uid, icon, title, subtitle, style, ref) => ({
    uid,
    "icon.image": icon,
    "title.text": title,
    "subtitle.text": subtitle,
    "statusIcon.image": { type: "symbol", src: style.symbol },
    "statusIcon.contenttintcolour": style.tint,
    "ref.text": JSON.stringify({ uid, ...ref, tint: style.tint }),
  });

  const rows = [
    ...(name === null
      ? [row("new", { type: "symbol", src: "square.and.pencil" }, "New thread", "In the project on the right · ⌘[ ⌘] switch", STYLES.new, { kind: "new" })]
      : []),
    ...shown.projects.map((p) => {
      const where = p.scratch ? "No project" : p.root.replace(home, "~");
      const title = p.scratch ? "No project" : p.title;
      return row(`project:${p.projectId}`, { type: "file", src: p.icon }, title, where, STYLES.new, {
        kind: "project",
        project: p.root,
        title: p.title,
        heading: `New thread in ${title}`,
        where,
      });
    }),
    ...shown.folders.map((f) => {
      const where = f.root.replace(home, "~");
      return row(`folder:${f.root}`, { type: "fileicon", src: f.root }, f.folder, `New project · ${where}`, STYLES.new, {
        kind: "folder",
        project: f.root,
        title: f.folder,
        heading: `New project: ${f.folder}`,
        where,
      });
    }),
    ...shown.threads.map((t) =>
      row(`thread:${t.threadId}`, { type: "file", src: icons[t.projectId] }, t.title, `${t.projectTitle} · ${ago(t.updatedAt)}`, STYLES[t.statusKey], {
        kind: "thread",
        thread: t.threadId,
        title: t.title,
        status: t.status,
        project: t.projectTitle,
        age: ago(t.updatedAt),
      }),
    ),
  ];

  const count = (key) => threads.filter((t) => t.statusKey === key).length;
  const waiting = count("waiting");
  const running = count("running");
  return JSON.stringify({
    update: {
      ids: {
        list: { data: { type: "basic", src: rows, select: selectedUid(argv[0]) } },
        ...(argv[2] === "init" ? { projectPicker: pickerItems(data.projects) } : {}),
        notice: { text: [running && `${running} running`, waiting && `${waiting} need${waiting === 1 ? "s" : ""} you`].filter(Boolean).join("  ·  ") },
      },
    },
  });
}

// Set only when the window opens, so a refresh keeps the project the user picked.
function pickerItems(projects) {
  return {
    items: projects.map((p) => ({ text: p.scratch ? "No project" : p.title, value: p.root })),
    selected: lastProject(projects).root,
  };
}

function selectedUid(ref) {
  try {
    return JSON.parse(ref).uid;
  } catch (e) {
    return "";
  }
}

function ago(iso) {
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h ago`;
  return `${Math.round(minutes / 60 / 24)}d ago`;
}

function workflowDir() {
  const script = $.NSProcessInfo.processInfo.arguments.js.map((a) => a.js).find((a) => a.endsWith("list.js"));
  const absolute = script.startsWith("/") ? script : `${$.NSFileManager.defaultManager.currentDirectoryPath.js}/${script}`;
  return $(`${absolute}/../../..`).stringByStandardizingPath.js;
}
