// Code that data.js, t3.js and the Alfred UI scripts load with eval. A const here stays inside the eval, so callers use functions.

const SNAPSHOT_FRESH_SECONDS = 5;
// data.js writes it into each snapshot. Bump it when the snapshot's shape changes, so a workflow update rebuilds
// the snapshot instead of reading an old one.
const SNAPSHOT_VERSION = 5;

function setting(name, fallback) {
  const value = $.NSProcessInfo.processInfo.environment.objectForKey(name);
  if (value.isNil() || value.js === "") return fallback;
  if (typeof fallback === "boolean") return value.js === "1" || value.js === "true";
  if (typeof fallback === "number") return Number(value.js) || fallback;
  return value.js;
}

function homePath(path) {
  return path.replace(/^~(?=\/|$)/, setting("HOME", $.NSHomeDirectory().js));
}

// Same variable the t3 CLI reads for its data folder.
function t3Home() {
  return homePath(setting("T3CODE_HOME", "~/.t3"));
}

function t3Command() {
  return `T3CODE_HOME=${shellQuote(t3Home())} ${shellQuote(homePath(setting("T3_BIN", "~/.local/bin/t3")))}`;
}

function cacheDir() {
  const value = $.NSProcessInfo.processInfo.environment.objectForKey("alfred_workflow_cache");
  if (!value.isNil()) return value.js;
  return `${setting("HOME", $.NSHomeDirectory().js)}/Library/Caches/com.runningwithcrayons.Alfred/Workflow Data/com.sherifabdlnaby.t3-thread`;
}

// The window's preview of a thread is its latest messages from "t3 thread show", saved with the thread's updatedAt.
function previewCommand(threadId) {
  return `${t3Command()} thread show --json --messages 6 -- ${shellQuote(threadId)}`;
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

function readSnapshot(root) {
  const app = Application.currentApplication();
  app.includeStandardAdditions = true;
  const snapshot = `${cacheDir()}/snapshot.json`;
  const files = $.NSFileManager.defaultManager;
  const build = () => JSON.parse(app.doShellScript(shellQuote(`${root}/data.js`)));
  if (!files.fileExistsAtPath(snapshot)) return build();

  if (ageSeconds(snapshot) > SNAPSHOT_FRESH_SECONDS) {
    claimRefresh(snapshot);
    app.doShellScript(`(${shellQuote(`${root}/data.js`)} refresh >/dev/null 2>&1 &)`);
    refreshStarted = true;
  }
  const data = JSON.parse($.NSString.stringWithContentsOfFileEncodingError(snapshot, $.NSUTF8StringEncoding, null).js);
  return data.version === snapshotVersion() ? data : build();
}

// A fresh mtime makes the snapshot look fresh to the next callers, so they don't start more rebuilds.
function claimRefresh(snapshot) {
  $.NSFileManager.defaultManager.setAttributesOfItemAtPathError($({ NSFileModificationDate: $.NSDate.date }), snapshot, null);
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
  const rest = text.trim();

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

  text = text.trim();
  const search = text.startsWith("?") ? text.slice(1).trim() : null;
  return { text: search === null ? text : "", rest, name, search, model, effort, fast };
}

function shellQuote(s) {
  return `'${String(s).replace(/'/g, "'\\''")}'`;
}

// Reads the full-text index T3 Code keeps for its own search. Its trigram tokenizer needs 3 or more characters.
function searchThreads(words) {
  if (words.length < 3) return [];
  const literal = (s) => `'${s.replace(/'/g, "''")}'`;
  const sql =
    "with hits as (select m.thread_id as id, json_extract(m.payload_json, '$.text') as t from orchestration_v2_message_search s " +
    "join orchestration_v2_projection_messages m on m.rowid = s.rowid " +
    `where orchestration_v2_message_search match ${literal(`"${words.replace(/"/g, '""')}"`)} order by rank limit 300) ` +
    `select id, substr(t, max(1, instr(lower(t), lower(${literal(words)})) - 30), 100) as snippet from hits`;
  const app = Application.currentApplication();
  app.includeStandardAdditions = true;
  const rows = JSON.parse(
    app.doShellScript(`/usr/bin/sqlite3 -readonly -json ${shellQuote(`${t3Home()}/userdata/statev2.sqlite`)} ${shellQuote(sql)}`) || "[]",
  );
  const seen = new Set();
  return rows
    .filter((r) => !seen.has(r.id) && seen.add(r.id))
    .map((r) => ({ threadId: r.id, snippet: (r.snippet || "").replace(/\s+/g, " ").trim() }));
}

function ago(iso) {
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h ago`;
  return `${Math.round(minutes / 60 / 24)}d ago`;
}

function pullRequestLabel(t) {
  return t.pullRequest ? `PR #${t.pullRequest.number} ${t.pullRequest.state}` : "";
}

function runFor(msg, base, models) {
  const run = {};
  if (!msg.model && !msg.effort && !msg.fast) return { run, label: "" };
  const selection = msg.model || base;
  if (!selection) return { run, label: "needs a !model token" };
  const driver = models?.drivers?.[selection.instanceId] || selection.instanceId;
  const options = [msg.effort && `${EFFORT_OPTION[driver] || "effort"}=${msg.effort}`, msg.fast && "fastMode=true"].filter(Boolean);
  Object.assign(run, { provider: selection.instanceId, model: selection.model, model_options: options.join(",") });
  return { run, label: [modelName(selection), msg.effort, msg.fast && "fast"].filter(Boolean).join(" · ") };
}

function modelName(selection) {
  return selection.model.split("/").pop().replace(/^claude-/, "");
}

function effortOptionIds() {
  return Object.values(EFFORT_OPTION);
}

// Alfred UI symbols and colours for a row's status (by statusKey, or "new" and "project") and for a pull request state.
function statusStyle(key) {
  return {
    new: { symbol: "plus.circle.fill", tint: "systemPurpleColor" },
    project: { symbol: "folder.fill", tint: "systemPurpleColor" },
    waiting: { symbol: "exclamationmark.bubble.fill", tint: "systemOrangeColor" },
    running: { symbol: "arrow.triangle.2.circlepath.circle.fill", tint: "systemBlueColor" },
    failed: { symbol: "xmark.octagon.fill", tint: "systemRedColor" },
    done: { symbol: "checkmark.circle.fill", tint: "systemGreenColor" },
    settled: { symbol: "checkmark.circle", tint: "tertiaryLabelColor" },
  }[key];
}

function pullRequestStyle(state) {
  return {
    open: { symbol: "arrow.triangle.pull", tint: "systemGreenColor" },
    merged: { symbol: "arrow.triangle.merge", tint: "systemPurpleColor" },
    closed: { symbol: "arrow.triangle.pull", tint: "systemRedColor" },
  }[state];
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

// The Alfred UI window's footer: the keys for the selected row.
function windowKeys(ref) {
  if (ref.kind === "thread") return ["↩ Send", "⌘↩ Send and open", ref.pullRequest && "⌘P Open PR", "→ Projects"].filter(Boolean).join("   ");
  return ["↩ Start", "⌘↩ Start and open", "⇧⌘↩ Worktree", "→ Projects"].join("   ");
}
