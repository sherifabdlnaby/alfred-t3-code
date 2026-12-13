#!/usr/bin/osascript -l JavaScript
// Alfred UI: fills the list and the footer counts.

ObjC.import("stdlib");

const STYLES = {
  new: { symbol: "plus.circle.fill", tint: "systemPurpleColor" },
  project: { symbol: "folder.fill", tint: "systemPurpleColor" },
  waiting: { symbol: "exclamationmark.bubble.fill", tint: "systemOrangeColor" },
  running: { symbol: "arrow.triangle.2.circlepath.circle.fill", tint: "systemBlueColor" },
  failed: { symbol: "xmark.octagon.fill", tint: "systemRedColor" },
  done: { symbol: "checkmark.circle.fill", tint: "systemGreenColor" },
  settled: { symbol: "checkmark.circle", tint: "tertiaryLabelColor" },
};
const PULL_REQUEST_STYLES = {
  open: { symbol: "arrow.triangle.pull", tint: "systemGreenColor" },
  merged: { symbol: "arrow.triangle.merge", tint: "systemPurpleColor" },
  closed: { symbol: "arrow.triangle.pull", tint: "systemRedColor" },
};

function run(argv) {
  const [selected = "", composer = "", currentMode = "", event = ""] = argv;
  const app = Application.currentApplication();
  app.includeStandardAdditions = true;
  const home = $.getenv("HOME");
  const root = workflowDir();
  eval($.NSString.stringWithContentsOfFileEncodingError(`${root}/shared.js`, $.NSUTF8StringEncoding, null).js);
  let data;
  try {
    data = readSnapshot(root);
  } catch (e) {
    return JSON.stringify({ update: { ids: { list: { data: { type: "basic", src: [] } }, notice: { text: "Can't read T3 Code. Check that it is running." } } } });
  }
  if (!setting("show_threads", true)) data.threads = [];
  if (!setting("repo_search", true)) data.folders = [];
  const { projects } = data;
  const threads = data.threads.slice(0, setting("threads_shown", 15));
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
    "prIcon.hidden": true,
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
  const separator = { uid: "separator", "prIcon.hidden": true, "title.text": "──────────  Recent threads  ──────────", "title.colour": "secondaryLabelColor", "subtitle.text": "", "ref.text": "" };
  const folderRow = (f) =>
    row(`folder:${f.root}`, { type: "fileicon", src: f.root }, f.folder, `New project · ${f.root.replace(home, "~")}`, STYLES.new, {
      kind: "folder",
      project: f.root,
      title: f.folder,
      heading: `New project: ${f.folder}`,
      where: f.root.replace(home, "~"),
    });
  const threadRow = (t) => ({
    ...row(`thread:${t.threadId}`, { type: "file", src: icons[t.projectId] }, t.title, `${t.projectTitle} · ${ago(t.updatedAt)}`, STYLES[t.statusKey], {
      kind: "thread",
      thread: t.threadId,
      title: t.title,
      status: t.status,
      project: t.projectTitle,
      age: ago(t.updatedAt),
      updatedAt: t.updatedAt,
      pullRequest: t.pullRequest?.url,
    }),
    ...(t.pullRequest && pullRequestIcon(PULL_REQUEST_STYLES[t.pullRequest.state])),
  });
  const pullRequestIcon = (style) => ({ "prIcon.hidden": false, "prIcon.image": { type: "symbol", src: style.symbol }, "prIcon.contenttintcolour": style.tint });

  let rows;
  let select = parseRef(selected).uid;
  const projectOf = (view) => projects.find((p) => view.startsWith("project:") && p.root === view.slice("project:".length));
  const opened = projectOf(mode);
  if (opened) {
    rows = [
      projectRow(opened, "project", `New thread in ${label(opened)}`, where(opened), STYLES.new),
      ...data.threads.filter((t) => t.projectId === opened.projectId).map(threadRow),
    ];
    if (event === "tab") select = `project:${opened.projectId}`;
  } else if (mode === "projects") {
    rows = [
      ...projects.map((p) => projectRow(p, "project", label(p), `${where(p)} · ⇥ its threads`, STYLES.project)),
      separator,
      ...threads.map(threadRow),
    ];
    if (event === "tab" && projects.length) select = `project:${(projectOf(currentMode) || projects[0]).projectId}`;
  } else if (search !== null) {
    const byId = Object.fromEntries(data.threads.map((t) => [t.threadId, t]));
    rows = searchThreads(search)
      .filter((hit) => byId[hit.threadId])
      .map((hit) => ({ ...threadRow(byId[hit.threadId]), "subtitle.text": `${byId[hit.threadId].projectTitle} · ${hit.snippet}` }));
  } else if (name !== null) {
    rows = matchName(data, name).flatMap(({ type, item }, i, all) => {
      if (type === "folder") return [folderRow(item)];
      if (type === "thread") return [...(!name && all[i - 1]?.type === "project" ? [separator] : []), threadRow(item)];
      return [projectRow(item, "project", name ? `New thread in ${label(item)}` : label(item), where(item), STYLES.new)];
    });
  } else {
    const last = lastProject(projects);
    rows = [...(last ? [projectRow(last, "new", "New thread", `In ${label(last)} · ⇥ other projects`, STYLES.new)] : []), ...threads.map(threadRow)];
  }

  const count = (key) => data.threads.filter((t) => t.statusKey === key).length;
  const waiting = count("waiting");
  const running = count("running");
  const counts = [running && `${running} working`, waiting && `${waiting} awaiting input`].filter(Boolean).join("  ·  ");
  const notice = projects.length ? counts : "No T3 Code projects yet. Add one in T3 Code.";
  return JSON.stringify({
    ...(event === "tab" && { variables: { mode } }),
    update: {
      ids: {
        list: { data: { type: "basic", src: rows, select } },
        notice: { text: notice },
      },
    },
  });
}

function nextMode(mode, selected) {
  if (mode === "" || mode.startsWith("project:")) return "projects";
  const ref = parseRef(selected);
  return ref.kind === "project" ? `project:${ref.project}` : "";
}

function parseRef(text) {
  try {
    return JSON.parse(text);
  } catch (e) {
    return {};
  }
}

function workflowDir() {
  const script = $.NSProcessInfo.processInfo.arguments.js.map((a) => a.js).find((a) => a.endsWith("list.js"));
  const absolute = script.startsWith("/") ? script : `${$.NSFileManager.defaultManager.currentDirectoryPath.js}/${script}`;
  return $(`${absolute}/../../..`).stringByStandardizingPath.js;
}
