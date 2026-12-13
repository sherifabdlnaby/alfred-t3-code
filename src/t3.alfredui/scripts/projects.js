#!/usr/bin/osascript -l JavaScript
// Alfred UI: the projects list on the right. "load" fills it; "changed" makes the selected project the target of ↩
// while the arrow keys are in that list.

ObjC.import("stdlib");

function run(argv) {
  const [event, nav, refJson = ""] = argv;
  if (event === "changed") return nav === "projects" && refJson ? JSON.stringify({ variables: { target: refJson } }) : "{}";

  const root = workflowDir();
  eval($.NSString.stringWithContentsOfFileEncodingError(`${root}/shared.js`, $.NSUTF8StringEncoding, null).js);
  let projects;
  try {
    projects = readSnapshot(root).projects;
  } catch (e) {
    return JSON.stringify({ update: { ids: { notice: { text: "Can't read T3 Code. Check that it is running." } } } });
  }
  const home = $.getenv("HOME");
  const rows = projects.map((p) => {
    const label = p.scratch ? "No project" : p.title;
    const uid = `project:${p.projectId}`;
    return {
      uid,
      "icon.image": { type: "file", src: p.icon },
      "title.text": label,
      "subtitle.text": p.scratch ? "No project" : p.root.replace(home, "~"),
      "ref.text": JSON.stringify({ uid, kind: "project", project: p.root, title: p.title }),
    };
  });
  return JSON.stringify({ update: { ids: { projects: { data: { type: "basic", src: rows, select: "" } } } } });
}

function workflowDir() {
  const script = $.NSProcessInfo.processInfo.arguments.js.map((a) => a.js).find((a) => a.endsWith("projects.js"));
  const absolute = script.startsWith("/") ? script : `${$.NSFileManager.defaultManager.currentDirectoryPath.js}/${script}`;
  return $(`${absolute}/../../..`).stringByStandardizingPath.js;
}
