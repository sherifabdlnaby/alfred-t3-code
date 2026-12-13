#!/usr/bin/osascript -l JavaScript
// Saves T3 Code's projects and threads as snapshot.json in the workflow cache and prints it. Modes: "refresh" saves
// without printing, then saves the previews of the top threads; "preview <threadId> <updatedAt>" saves one preview.
// Projects come from T3 Code's state database because the t3 CLI has no command that lists projects.

ObjC.import("stdlib");

const app = Application.currentApplication();
app.includeStandardAdditions = true;

// Same files, in the same order, that T3 Code checks for a project's icon.
const ICON_FILES = [
  "favicon.svg", "favicon.ico", "favicon.png",
  "public/favicon.svg", "public/favicon.ico", "public/favicon.png",
  "web/public/favicon.svg", "web/public/favicon.ico", "web/public/favicon.png",
  "app/favicon.ico", "app/favicon.png", "app/icon.svg", "app/icon.png", "app/icon.ico",
  "src/favicon.ico", "src/favicon.svg", "src/app/favicon.ico", "src/app/icon.svg", "src/app/icon.png",
  "assets/icon.svg", "assets/icon.png", "assets/logo.svg", "assets/logo.png",
  ".idea/icon.svg", "Resources/AppIcon.icns", "AppIcon.icns",
];

eval($.NSString.stringWithContentsOfFileEncodingError(`${scriptDir()}/shared.js`, $.NSUTF8StringEncoding, null).js);
const t3 = t3Command();
const SCRATCH = `${t3Home()}/scratch`;
const PREVIEWS_SAVED = 20;

function run(argv) {
  const cache = cacheDir();
  const files = $.NSFileManager.defaultManager;
  if (argv[0] === "preview") return savePreviews([{ threadId: argv[1], updatedAt: argv[2] }]), "";
  const marker = refreshMarker();
  files.createDirectoryAtPathWithIntermediateDirectoriesAttributesError(cache, true, $(), null);
  $("").writeToFileAtomicallyEncodingError(marker, true, $.NSUTF8StringEncoding, null);
  let snapshot;
  try {
    snapshot = { version: snapshotVersion(), ...load(cache) };
    $(JSON.stringify(snapshot)).writeToFileAtomicallyEncodingError(`${cache}/snapshot.json`, true, $.NSUTF8StringEncoding, null);
  } finally {
    files.removeItemAtPathError(marker, null);
  }
  if (argv[0] !== "refresh") return JSON.stringify(snapshot);
  savePreviews(snapshot.threads.slice(0, PREVIEWS_SAVED).filter((t) => readPreview(t.threadId)?.updatedAt !== t.updatedAt));
  return "";
}

function savePreviews(threads) {
  if (!threads.length) return;
  const jobs = threads.map((t, i) => `${previewCommand(t.threadId)} > "$dir/${i}" &`).join(" ");
  const outputs = app.doShellScript(`dir=$(mktemp -d); ${jobs} wait; for f in "$dir"/*; do printf '%s ' "\${f##*/}"; tr -d '\\n' < "$f"; echo; done; rm -rf "$dir"`);
  outputs.split(/\r|\n/).forEach((line) => {
    const [, i, json] = line.match(/^(\d+) (.*)$/) || [];
    try {
      savePreview(threads[i].threadId, threads[i].updatedAt, JSON.parse(json).messages);
    } catch (e) {}
  });
}

// The t3 CLI does not report a thread's effort; T3 Code's state database has it for threads that set one.
function threadEfforts() {
  const sql = "select thread_id, model_selection_json from projection_threads where model_selection_json like '%options%'";
  const rows = JSON.parse(app.doShellScript(`/usr/bin/sqlite3 -readonly -json ${shellQuote(`${t3Home()}/userdata/statev2.sqlite`)} ${shellQuote(sql)}`) || "[]");
  const ids = effortOptionIds();
  return Object.fromEntries(
    rows.map((r) => [r.thread_id, (JSON.parse(r.model_selection_json).options || []).find((o) => ids.includes(o.id))?.value]).filter(([, v]) => v),
  );
}

function load(cache) {
  const sql =
    "select project_id, title, workspace_root, updated_at, default_model_selection_json from projection_projects " +
    "where deleted_at is null and archived_at is null";
  const rows = JSON.parse(
    app.doShellScript(`/usr/bin/sqlite3 -readonly -json ${shellQuote(`${t3Home()}/userdata/statev2.sqlite`)} ${shellQuote(sql)}`) || "[]",
  );

  const titles = Object.fromEntries(rows.map((p) => [p.project_id, p.title]));
  const efforts = threadEfforts();
  // One file per project: parallel writes into one pipe interleave once an output passes the pipe's atomic size.
  const jobs = rows.map((p, i) => `${t3} thread list --json --project ${shellQuote(p.workspace_root)} > "$dir/${i}" &`).join(" ");
  const lists = app.doShellScript(
    `dir=$(mktemp -d); ${jobs} wait; for f in $(ls "$dir" | sort -n); do cat "$dir/$f"; echo; done; rm -rf "$dir"`,
  );
  const threads = lists
    .split(/\r|\n/)
    .filter(Boolean)
    .flatMap((l) => JSON.parse(l))
    .filter((t) => titles[t.projectId])
    .map((t) => ({
      threadId: t.threadId,
      title: t.title,
      link: t.link,
      projectId: t.projectId,
      projectTitle: titles[t.projectId],
      modelSelection: { instanceId: t.providerInstanceId, model: t.model },
      effort: efforts[t.threadId] || "",
      ...statusOf(t),
      settled: t.settled,
      updatedAt: t.updatedAt,
      pullRequest: pullRequestOf(t),
    }))
    .sort((a, b) => waits(b) - waits(a) || a.settled - b.settled || b.updatedAt.localeCompare(a.updatedAt));

  const lastActive = (p) =>
    threads.filter((t) => t.projectId === p.project_id).reduce((last, t) => (t.updatedAt > last ? t.updatedAt : last), p.updated_at);
  const projects = rows
    .map((p) => ({
      projectId: p.project_id,
      title: p.title,
      root: p.workspace_root,
      folder: p.workspace_root.split("/").pop(),
      scratch: p.workspace_root === SCRATCH,
      icon: projectIcon(p, cache) || `${scriptDir()}/icon.png`,
      modelSelection: p.default_model_selection_json ? JSON.parse(p.default_model_selection_json) : null,
      lastActive: lastActive(p),
    }))
    .sort((a, b) => a.scratch - b.scratch || b.lastActive.localeCompare(a.lastActive));

  const known = new Set(rows.map((p) => p.workspace_root));
  const roots = setting("repo_roots", "~/code")
    .split(",")
    .map((r) => shellQuote(homePath(r.trim())))
    .join(" ");
  const folders = app
    .doShellScript(`find ${roots} -maxdepth 3 -name .git -not -path '*/.worktrees/*' 2>/dev/null; true`)
    .split(/\r|\n/)
    .filter(Boolean)
    .map((git) => git.replace(/\/\.git$/, ""))
    .filter((root) => !known.has(root))
    .map((root) => ({ root, folder: root.split("/").pop() }));

  return { projects, threads, folders, models: models(threads, projects) };
}

function models(threads, projects) {
  const text = $.NSString.stringWithContentsOfFileEncodingError(`${t3Home()}/userdata/settings.json`, $.NSUTF8StringEncoding, null);
  const settings = text.isNil() ? {} : JSON.parse(text.js);
  const drivers = {};
  for (const [id, instance] of Object.entries(settings.providerInstances || {})) {
    if (instance.enabled !== false) drivers[id] = instance.driver || id;
  }
  const preferences = settings.providerModelPreferences || {};
  const extra = setting("extra_models", "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.includes(":"))
    .map((s) => ({ instanceId: s.slice(0, s.indexOf(":")), model: s.slice(s.indexOf(":") + 1) }));
  const known = [
    ...extra,
    settings.defaultModelSelection,
    settings.fallbackModelSelection,
    ...Object.entries(preferences).flatMap(([instanceId, p]) => (p.modelOrder || []).map((model) => ({ instanceId, model }))),
    ...projects.map((p) => p.modelSelection),
    ...threads.map((t) => t.modelSelection),
  ].filter((m) => m && m.instanceId && m.model);
  const unique = [...new Map(known.map((m) => [`${m.instanceId}:${m.model}`, m])).values()];
  return {
    default: settings.defaultModelSelection,
    drivers,
    hidden: Object.values(preferences).flatMap((p) => p.hiddenModels || []),
    known: unique.map(({ instanceId, model }) => ({ instanceId, model })),
  };
}

// Alfred does not draw SVG icons, so sips renders each one to a PNG in the workflow cache. It writes a file of its
// own and renames it into place, because two refreshes can render the same icon at once.
function projectIcon(project, cache) {
  const files = $.NSFileManager.defaultManager;
  const found = ICON_FILES.map((f) => `${project.workspace_root}/${f}`).find((f) => files.fileExistsAtPath(f));
  if (!found || !found.endsWith(".svg")) return found;

  const dir = `${cache}/icons/${project.project_id}`;
  const png = `${dir}/icon.png`;
  app.doShellScript(
    `png=${shellQuote(png)}; svg=${shellQuote(found)}; mkdir -p ${shellQuote(dir)} && { [ "$png" -nt "$svg" ] || { sips -s format png "$svg" --out "$png.$$.png" >/dev/null && mv -f "$png.$$.png" "$png"; }; }`,
  );
  return png;
}

const waits = (t) => t.statusKey === "waiting";

function pullRequestOf(t) {
  const prs = t.pullRequests || [];
  const pr = prs.find((p) => p.state === "open") || prs[prs.length - 1];
  return pr ? { number: pr.number, url: pr.url, state: pr.state } : null;
}

// T3 Code sidebar words (resolveThreadStatusPill in apps/web/src/components/Sidebar.logic.ts).
function statusOf(t) {
  if (t.waitingForInput) return { status: "Awaiting Input", statusKey: "waiting" };
  if (t.status === "running" || t.status === "waiting") return { status: "Working", statusKey: "running" };
  if (t.settled) return { status: "", statusKey: "settled" };
  if (t.status === "failed") return { status: "Failed", statusKey: "failed" };
  return { status: "Completed", statusKey: "done" };
}

function scriptDir() {
  const script = $.NSProcessInfo.processInfo.arguments.js.map((a) => a.js).find((a) => a.endsWith("data.js"));
  const absolute = script.startsWith("/") ? script : `${$.NSFileManager.defaultManager.currentDirectoryPath.js}/${script}`;
  return $(absolute).stringByStandardizingPath.stringByDeletingLastPathComponent.js;
}
