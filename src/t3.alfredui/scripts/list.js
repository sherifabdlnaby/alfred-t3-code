#!/usr/bin/osascript -l JavaScript
// Alfred UI: fills the list and the footer counts. $1 is the selected row's ref, kept selected. $2 is the composer
// text ("@name" filters the list). $3 is the window's view: "" (New thread and threads), "projects" (projects, then
// threads) or "project:<root>" (one project's threads). $4 "tab" moves between the views.

ObjC.import("stdlib");

const THREADS = 60;

const STYLES = {
  new: { symbol: "plus.circle.fill", tint: "systemPurpleColor" },
  project: { symbol: "folder.fill", tint: "systemPurpleColor" },
  waiting: { symbol: "exclamationmark.bubble.fill", tint: "systemOrangeColor" },
  running: { symbol: "arrow.triangle.2.circlepath.circle.fill", tint: "systemBlueColor" },
  failed: { symbol: "xmark.octagon.fill", tint: "systemRedColor" },
  interrupted: { symbol: "pause.circle.fill", tint: "systemRedColor" },
  done: { symbol: "checkmark.circle.fill", tint: "systemGreenColor" },
  settled: { symbol: "checkmark.circle", tint: "tertiaryLabelColor" },
};

function run(argv) {
  const [selected = "", composer = "", currentMode = "", event = ""] = argv;
  const app = Application.currentApplication();
  app.includeStandardAdditions = true;
  const home = $.getenv("HOME");
  const root = workflowDir();
  eval($.NSString.stringWithContentsOfFileEncodingError(`${root}/shared.js`, $.NSUTF8StringEncoding, null).js);
  const data = readSnapshot(root);
  if (!setting("show_threads", true)) data.threads = [];
  if (!setting("repo_search", true)) data.folders = [];
  const { projects, threads } = data;
  const icons = Object.fromEntries(projects.map((p) => [p.projectId, p.icon]));
  const mode = event === "tab" ? nextMode(currentMode, selected) : currentMode;
  const { name, search } = parseMessage(composer, data.models);

  const row = (uid, icon, title, subtitle, style, ref) => ({
    uid,
    "icon.image": icon,
    "title.text": title,
    "subtitle.text": subtitle,
    "statusIcon.image": { type: "symbol", src: style.symbol },
    "statusIcon.contenttintcolour": style.tint,
    "ref.text": JSON.stringify({ uid, ...ref, tint: style.tint }),
  });
  const label = (p) => (p.scratch ? "No project" : p.title);
  const where = (p) => (p.scratch ? "No project" : p.root.replace(home, "~"));
  const projectRow = (p, kind, title, subtitle, style) =>
    row(`${kind}:${p.projectId}`, { type: "file", src: p.icon }, title, subtitle, style, {
      kind,
      project: p.root,
      title: p.title,
      heading: `New thread in ${label(p)}`,
      where: where(p),
    });
  const separator = { uid: "separator", "title.text": "──────────  Recent threads  ──────────", "title.colour": "secondaryLabelColor", "subtitle.text": "", "ref.text": "" };
  const folderRow = (f) =>
    row(`folder:${f.root}`, { type: "fileicon", src: f.root }, f.folder, `New project · ${f.root.replace(home, "~")}`, STYLES.new, {
      kind: "folder",
      project: f.root,
      title: f.folder,
      heading: `New project: ${f.folder}`,
      where: f.root.replace(home, "~"),
    });
  const threadRow = (t) =>
    row(`thread:${t.threadId}`, { type: "file", src: icons[t.projectId] }, t.title, [t.projectTitle, ago(t.updatedAt), pullRequestLabel(t)].filter(Boolean).join(" · "), STYLES[t.statusKey], {
      kind: "thread",
      thread: t.threadId,
      title: t.title,
      status: t.status,
      project: t.projectTitle,
      age: ago(t.updatedAt),
      updatedAt: t.updatedAt,
    });

  let rows;
  let select = selectedUid(selected);
  const projectOf = (view) => projects.find((p) => view.startsWith("project:") && p.root === view.slice("project:".length));
  const opened = projectOf(mode);
  if (opened) {
    rows = [
      projectRow(opened, "project", `New thread in ${label(opened)}`, where(opened), STYLES.new),
      ...threads.filter((t) => t.projectId === opened.projectId).map(threadRow),
    ];
    if (event === "tab") select = `project:${opened.projectId}`;
  } else if (mode === "projects") {
    rows = [
      ...projects.map((p) => projectRow(p, "project", label(p), `${where(p)} · ⇥ its threads`, STYLES.project)),
      separator,
      ...threads.slice(0, THREADS).map(threadRow),
    ];
    if (event === "tab") select = `project:${(projectOf(currentMode) || projects[0]).projectId}`;
  } else if (search !== null) {
    const byId = Object.fromEntries(threads.map((t) => [t.threadId, t]));
    rows = searchThreads(search)
      .filter((hit) => byId[hit.threadId])
      .slice(0, THREADS)
      .map((hit) => ({ ...threadRow(byId[hit.threadId]), "subtitle.text": `${byId[hit.threadId].projectTitle} · ${hit.snippet}` }));
  } else if (name !== null) {
    rows = matchName(data, name).flatMap(({ type, item }, i, all) => {
      if (type === "folder") return [folderRow(item)];
      if (type === "thread") return [...(!name && all[i - 1]?.type === "project" ? [separator] : []), threadRow(item)];
      return [projectRow(item, "project", name ? `New thread in ${label(item)}` : label(item), where(item), STYLES.new)];
    });
  } else {
    const last = lastProject(projects);
    rows = [projectRow(last, "new", "New thread", `In ${label(last)} · ⇥ other projects`, STYLES.new), ...threads.slice(0, THREADS).map(threadRow)];
  }

  const count = (key) => threads.filter((t) => t.statusKey === key).length;
  const waiting = count("waiting");
  const running = count("running");
  const notice = [running && `${running} running`, waiting && `${waiting} need${waiting === 1 ? "s" : ""} you`].filter(Boolean).join("  ·  ");
  return JSON.stringify({
    variables: { mode },
    update: {
      ids: {
        list: { data: { type: "basic", src: rows, select } },
        notice: { text: notice },
      },
    },
  });
}

// ⇥ from the default view opens the projects; on a project, its threads; from a project's threads, back to the
// projects; on anything else in the projects view, back to the default view.
function nextMode(mode, selected) {
  if (mode === "") return "projects";
  if (mode.startsWith("project:")) return "projects";
  try {
    const ref = JSON.parse(selected);
    if (ref.kind === "project") return `project:${ref.project}`;
  } catch (e) {}
  return "";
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
