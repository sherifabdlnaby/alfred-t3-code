#!/usr/bin/osascript -l JavaScript
// Alfred UI: → shows the projects in place of the preview, and → again hides them.

ObjC.import("stdlib");

function run(argv) {
  const [nav] = argv;
  const back = { variables: { nav: "list" }, update: { ids: { projects: { hidden: true }, previewPane: { hidden: false } } } };
  if (nav === "projects") return JSON.stringify(back);

  const root = workflowDir();
  eval($.NSString.stringWithContentsOfFileEncodingError(`${root}/shared.js`, $.NSUTF8StringEncoding, null).js);
  let projects;
  try {
    projects = readSnapshot(root).projects;
  } catch (e) {
    return JSON.stringify({ update: { ids: { notice: { text: "Can't read T3 Code. Check that it is running." } } } });
  }
  if (!projects.length) return JSON.stringify({ update: { ids: { notice: { text: "No T3 Code projects yet. Add one in T3 Code." } } } });

  const home = $.getenv("HOME");
  const rows = projects.map((p) => {
    const label = p.scratch ? "No project" : p.title;
    const where = p.scratch ? "No project" : p.root.replace(home, "~");
    const uid = `project:${p.projectId}`;
    return {
      uid,
      "icon.image": { type: "file", src: p.icon },
      "title.text": label,
      "subtitle.text": where,
      "ref.text": JSON.stringify({ uid, kind: "project", project: p.root, title: p.title, heading: `New thread in ${label}`, where }),
    };
  });
  const first = lastProject(projects);
  return JSON.stringify({
    variables: { nav: "projects" },
    update: {
      ids: {
        projects: { hidden: false, data: { type: "basic", src: rows, select: first && `project:${first.projectId}` } },
        previewPane: { hidden: true },
        keys: { text: ["↩ Start", "⌘↩ Start and open", "⇧⌘↩ Worktree", "→ Back"].join("   ") },
      },
    },
  });
}

function workflowDir() {
  const script = $.NSProcessInfo.processInfo.arguments.js.map((a) => a.js).find((a) => a.endsWith("projects.js"));
  const absolute = script.startsWith("/") ? script : `${$.NSFileManager.defaultManager.currentDirectoryPath.js}/${script}`;
  return $(`${absolute}/../../..`).stringByStandardizingPath.js;
}
