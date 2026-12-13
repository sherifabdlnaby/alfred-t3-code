#!/usr/bin/osascript -l JavaScript
// Alfred UI: fills the list.

ObjC.import("stdlib");

function run(argv) {
  const [selected = "", composer = ""] = argv;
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
  const { name, search } = parseMessage(composer, data.models);

  const row = (uid, icon, title, subtitle, style, ref) => ({
    uid,
    "icon.image": icon,
    "title.text": title,
    "title.tooltip": title,
    "subtitle.text": subtitle,
    "statusIcon.hidden": !style,
    ...(style && { "statusIcon.image": { type: "symbol", src: style.symbol }, "statusIcon.contenttintcolour": style.tint }),
    "prIcon.hidden": true,
    "ref.text": JSON.stringify({ uid, ...ref }),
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
  const separator = {
    uid: "separator",
    "icon.image": null,
    "title.text": "Recent threads",
    "title.colour": "tertiaryLabelColor",
    "subtitle.text": "",
    "statusIcon.hidden": true,
    "prIcon.hidden": true,
    "ref.text": "",
  };
  const folderRow = (f) =>
    row(`folder:${f.root}`, { type: "fileicon", src: f.root }, f.folder, `New project · ${f.root.replace(home, "~")}`, statusStyle("new"), {
      kind: "folder",
      project: f.root,
      title: f.folder,
      heading: `New project: ${f.folder}`,
      where: f.root.replace(home, "~"),
    });
  const threadRow = (t) => ({
    ...row(`thread:${t.threadId}`, { type: "file", src: icons[t.projectId] }, t.title, `${t.projectTitle} · ${ago(t.updatedAt)}`, statusStyle(t.statusKey), {
      kind: "thread",
      thread: t.threadId,
      title: t.title,
      status: t.status,
      project: t.projectTitle,
      age: ago(t.updatedAt),
      updatedAt: t.updatedAt,
      statusKey: t.statusKey,
      model: modelName(t.modelSelection),
      effort: t.effort,
      pullRequest: t.pullRequest?.url,
      pullRequestNumber: t.pullRequest?.number,
      pullRequestState: t.pullRequest?.state,
    }),
    ...(t.pullRequest && pullRequestIcon(pullRequestStyle(t.pullRequest.state))),
  });
  const pullRequestIcon = (style) => ({ "prIcon.hidden": false, "prIcon.image": { type: "symbol", src: style.symbol }, "prIcon.contenttintcolour": style.tint });

  let rows;
  let select = parseRef(selected).uid;
  if (search !== null) {
    const byId = Object.fromEntries(data.threads.map((t) => [t.threadId, t]));
    rows = searchThreads(search)
      .filter((hit) => byId[hit.threadId])
      .map((hit) => ({ ...threadRow(byId[hit.threadId]), "subtitle.text": `${byId[hit.threadId].projectTitle} · ${hit.snippet}` }));
  } else if (name !== null) {
    rows = matchName(data, name).flatMap(({ type, item }, i, all) => {
      if (type === "folder") return [folderRow(item)];
      if (type === "thread") return [...(!name && all[i - 1]?.type === "project" ? [separator] : []), threadRow(item)];
      return [projectRow(item, "project", name ? `New thread in ${label(item)}` : label(item), where(item), statusStyle("new"))];
    });
  } else {
    const last = lastProject(projects);
    rows = [...(last ? [projectRow(last, "new", "New thread", `In ${label(last)} · → other projects`, statusStyle("new"))] : []), ...threads.map(threadRow)];
  }

  const notice = projects.length ? "" : "No T3 Code projects yet. Add one in T3 Code.";
  return JSON.stringify({
    update: {
      ids: {
        list: { data: { type: "basic", src: rows, select } },
        notice: { text: notice },
      },
    },
  });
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
