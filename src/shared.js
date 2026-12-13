// Loaded with eval by data.js, t3.js and the Alfred UI scripts: where data.js keeps its snapshot, a fast read,
// and how t3.js and the Alfred UI read a message: "@name" filter, "!model", "!effort" and "!fast".

const SNAPSHOT_FRESH_SECONDS = 5;
// data.js writes it into each snapshot. Bump it when the snapshot's shape changes, so a workflow update rebuilds
// the snapshot instead of reading an old one.
const SNAPSHOT_VERSION = 2;

// A Configure Workflow value (Alfred passes them as environment variables), as the type of fallback.
function setting(name, fallback) {
  const value = $.NSProcessInfo.processInfo.environment.objectForKey(name);
  if (value.isNil() || value.js === "") return fallback;
  if (typeof fallback === "boolean") return value.js === "1" || value.js === "true";
  if (typeof fallback === "number") return Number(value.js) || fallback;
  return value.js;
}

// Same variable the t3 CLI reads for its data folder.
function t3Home() {
  return setting("T3CODE_HOME", "") || `${setting("HOME", $.NSHomeDirectory().js)}/.t3`;
}

function t3Bin() {
  return setting("T3_BIN", "") || `${setting("HOME", $.NSHomeDirectory().js)}/.local/bin/t3`;
}

function cacheDir() {
  const value = $.NSProcessInfo.processInfo.environment.objectForKey("alfred_workflow_cache");
  if (!value.isNil()) return value.js;
  return `${setting("HOME", $.NSHomeDirectory().js)}/Library/Caches/com.runningwithcrayons.Alfred/Workflow Data/com.sherifabdlnaby.t3-thread`;
}

// The window's preview of a thread is its latest messages from "t3 thread show", saved with the thread's updatedAt.
// data.js saves them for the threads at the top of the list, and again when a thread's updatedAt changes.
function previewCommand(threadId) {
  return `'${t3Bin()}' thread show --json --messages 6 '${threadId}'`;
}

function previewFile(threadId) {
  return `${cacheDir()}/previews/${threadId.replace(/[^\w-]/g, "_")}.json`;
}

function readPreview(threadId) {
  const text = $.NSString.stringWithContentsOfFileEncodingError(previewFile(threadId), $.NSUTF8StringEncoding, null);
  return text.isNil() ? null : JSON.parse(text.js);
}

function savePreview(threadId, updatedAt, messages) {
  const file = previewFile(threadId);
  $.NSFileManager.defaultManager.createDirectoryAtPathWithIntermediateDirectoriesAttributesError($(file).stringByDeletingLastPathComponent, true, $(), null);
  $(JSON.stringify({ updatedAt, messages })).writeToFileAtomicallyEncodingError(file, true, $.NSUTF8StringEncoding, null);
}

// A stale snapshot gets a fresh mtime before the background rebuild, so the next callers don't start more rebuilds.
function readSnapshot(root) {
  const app = Application.currentApplication();
  app.includeStandardAdditions = true;
  const snapshot = `${cacheDir()}/snapshot.json`;
  const files = $.NSFileManager.defaultManager;
  const build = () => JSON.parse(app.doShellScript(`'${root}/data.js'`));
  if (!files.fileExistsAtPath(snapshot)) return build();

  if (ageSeconds(snapshot) > SNAPSHOT_FRESH_SECONDS) {
    app.doShellScript(`touch '${snapshot}'; ('${root}/data.js' refresh >/dev/null 2>&1 &)`);
    refreshStarted = true;
  }
  const data = JSON.parse($.NSString.stringWithContentsOfFileEncodingError(snapshot, $.NSUTF8StringEncoding, null).js);
  return data.version === snapshotVersion() ? data : build();
}

function snapshotVersion() {
  return SNAPSHOT_VERSION;
}

// data.js keeps this marker file while it rebuilds the snapshot. A marker older than a minute is from a refresh that
// crashed, and is ignored.
function refreshMarker() {
  return `${cacheDir()}/refreshing`;
}

let refreshStarted = false;

function refreshing() {
  const marker = refreshMarker();
  return refreshStarted || ($.NSFileManager.defaultManager.fileExistsAtPath(marker) && ageSeconds(marker) < 60);
}

function ageSeconds(path) {
  return -$.NSFileManager.defaultManager.attributesOfItemAtPathError(path, null).fileModificationDate.timeIntervalSinceNow;
}

const EFFORTS = ["none", "low", "medium", "high", "xhigh", "max", "ultrathink"];
// The option id each provider driver takes for effort, from `t3 thread start --help` and T3 Code's catalog.
const EFFORT_OPTION = { claudeAgent: "effort", codex: "reasoningEffort", cursor: "reasoning", opencode: "variant" };

function resolveModel(word, models) {
  const w = word.toLowerCase();
  const usable = models.known.filter((m) => models.drivers[m.instanceId] && !models.hidden.includes(m.model));
  const exact = usable.find((m) => m.model.toLowerCase() === w);
  if (exact) return exact;
  const version = (id) => (id.match(/\d+/g) || []).map(Number);
  const newer = (a, b) => {
    const [va, vb] = [version(a.model), version(b.model)];
    for (let i = 0; i < Math.max(va.length, vb.length); i++) if ((va[i] ?? -1) !== (vb[i] ?? -1)) return (vb[i] ?? -1) - (va[i] ?? -1);
    return 0;
  };
  return usable.filter((m) => m.model.toLowerCase().split(/[-/.]/).includes(w)).sort(newer)[0] || null;
}

function parseMessage(query, models) {
  let text = query;
  let name = null;
  const at = text.match(/(?:^|\s)@(\S*)/);
  if (at) {
    name = at[1];
    text = text.replace(at[0], " ");
  }

  let model = null;
  let effort = null;
  let fast = false;
  text = text.replace(/(?:^|\s)!([\w./-]+)/g, (token, word) => {
    const w = word.toLowerCase();
    const found = models && resolveModel(w, models);
    if (EFFORTS.includes(w)) effort = w;
    else if (w === "fast") fast = true;
    else if (found) model = found;
    else return token;
    return " ";
  });

  return { text: text.trim(), name, model, effort, fast };
}

function runFor(msg, base, models) {
  const run = {};
  if (!msg.model && !msg.effort && !msg.fast) return { run, label: "" };
  const selection = msg.model || base;
  const driver = models?.drivers?.[selection.instanceId] || selection.instanceId;
  const options = [msg.effort && `${EFFORT_OPTION[driver] || "effort"}=${msg.effort}`, msg.fast && "fastMode=true"].filter(Boolean);
  Object.assign(run, { provider: selection.instanceId, model: selection.model, model_options: options.join(",") });
  const name = selection.model.split("/").pop().replace(/^claude-/, "");
  return { run, label: [name, msg.effort, msg.fast && "fast"].filter(Boolean).join(" · ") };
}

// Relies on data.js sorting projects by newest thread activity, with "No project" last.
function lastProject(projects) {
  return projects.find((p) => !p.scratch) || projects[0];
}

function matchName({ projects, folders, threads }, name) {
  const bare = (s) => s.toLowerCase().replace(/^\./, "");
  const has = (...fields) => fields.some((f) => bare(f).includes(bare(name)));
  const matched = projects.filter((p) => has(p.title, p.folder));
  const repos = folders.filter((f) => has(f.folder)).map((item) => ({ type: "folder", item }));
  if (!name) return [...matched.map((item) => ({ type: "project", item })), ...threads.map((item) => ({ type: "thread", item }))];

  const ids = new Set(matched.map((p) => p.projectId));
  return [
    ...matched.flatMap((p) => [
      { type: "project", item: p },
      ...threads.filter((t) => t.projectId === p.projectId).map((item) => ({ type: "thread", item })),
    ]),
    ...repos,
    ...threads.filter((t) => !ids.has(t.projectId) && has(t.title)).map((item) => ({ type: "thread", item })),
  ];
}
