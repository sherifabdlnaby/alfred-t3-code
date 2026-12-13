#!/usr/bin/osascript -l JavaScript
// Alfred UI: the projects list on the right. "load" fills it, "enter" (→) moves the arrow keys to it and back, and
// "changed" makes the selected project the target of ↩, or goes back when ↑ wrapped past the first project.

ObjC.import("stdlib");

function run(argv) {
  const [event, nav, refJson = "", pickedJson = "", listRefJson = ""] = argv;
  const root = workflowDir();
  eval($.NSString.stringWithContentsOfFileEncodingError(`${root}/shared.js`, $.NSUTF8StringEncoding, null).js);
  const ref = parseRef(refJson);
  const picked = parseRef(pickedJson);
  const back = () =>
    JSON.stringify({
      variables: { nav: "list", target: listRefJson, picked: "" },
      update: { ids: { keys: { text: windowKeys(parseRef(listRefJson)) } } },
      functions: { ids: { projects: "selectnone" } },
    });
  const enter = (functions) =>
    JSON.stringify({
      variables: { nav: "projects", target: refJson, picked: refJson },
      update: { ids: { keys: { text: ["↩ Start", "⌘↩ Start and open", "⇧⌘↩ Worktree", "→ Back"].join("   ") } } },
      ...(functions && { functions: { ids: { projects: functions } } }),
    });

  if (event === "load") return load(root);
  if (event === "enter") return nav === "projects" ? back() : enter("selectfirst");
  if (!ref.uid) return "{}";
  if (nav !== "projects") return enter();
  if (picked.index === 0 && ref.index === ref.count - 1 && ref.count > 1) return back();
  return JSON.stringify({ variables: { target: refJson, picked: refJson } });
}

function load(root) {
  let projects;
  try {
    projects = readSnapshot(root).projects;
  } catch (e) {
    return JSON.stringify({ update: { ids: { notice: { text: "Can't read T3 Code. Check that it is running." } } } });
  }
  const home = $.getenv("HOME");
  const rows = projects.map((p, index) => {
    const label = p.scratch ? "No project" : p.title;
    const where = p.scratch ? "No project" : p.root.replace(home, "~");
    const uid = `project:${p.projectId}`;
    return {
      uid,
      "icon.image": { type: "file", src: p.icon },
      "title.text": label,
      "subtitle.text": where,
      "ref.text": JSON.stringify({ uid, kind: "project", project: p.root, title: p.title, index, count: projects.length }),
    };
  });
  return JSON.stringify({ update: { ids: { projects: { data: { type: "basic", src: rows, select: "" } } } } });
}

function parseRef(text) {
  try {
    return JSON.parse(text);
  } catch (e) {
    return {};
  }
}

function workflowDir() {
  const script = $.NSProcessInfo.processInfo.arguments.js.map((a) => a.js).find((a) => a.endsWith("projects.js"));
  const absolute = script.startsWith("/") ? script : `${$.NSFileManager.defaultManager.currentDirectoryPath.js}/${script}`;
  return $(`${absolute}/../../..`).stringByStandardizingPath.js;
}
