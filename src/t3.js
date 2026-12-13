#!/usr/bin/osascript -l JavaScript
// Alfred Script Filter for T3 Code. The typed text is a message (see parseMessage in shared.js); a project row
// starts a new thread with it, a thread row sends it to that thread. "@<name>" lists every matching project,
// thread and repo. A bare "@" (Tab on "New thread") lists the projects, then the threads; Tab on a project lists
// its threads. "<key> <title> ▸ <text>" is one thread's view. With the mode setting on "window", it opens the window.

ObjC.import("stdlib");

const app = Application.currentApplication();
app.includeStandardAdditions = true;
const root = $.NSFileManager.defaultManager.currentDirectoryPath.js;
eval($.NSString.stringWithContentsOfFileEncodingError(`${root}/shared.js`, $.NSUTF8StringEncoding, null).js);
const t3 = t3Bin();
const SEPARATOR = " ▸ ";
const MATCHES = 30;

function run(argv) {
  const query = (argv[0] || "").trim();
  if (setting("mode", "bar") === "window") {
    // The trigger closes a window that is open, so the keystrokes typed before Alfred's bar closes must not repeat it.
    const opened = `${cacheDir()}/window-opened`;
    if (!$.NSFileManager.defaultManager.fileExistsAtPath(opened) || ageSeconds(opened) > 2) {
      const message = `'${query.replace(/'/g, "'\\''")}'`;
      app.doShellScript(`mkdir -p '${cacheDir()}'; touch '${opened}'; (action=window ./run.sh ${message} >/dev/null 2>&1 &)`);
    }
    return output([{ title: "Opening the T3 Code window", subtitle: "↩ opens it if it does not open on its own", arg: query, variables: { action: "window" } }]);
  }
  let projects, threads, folders, models;
  try {
    ({ projects, threads, folders, models } = readSnapshot(root));
  } catch (e) {
    return output([{ title: "Can't read T3 Code", subtitle: `Check that T3 Code is running, then try again. (${e.message})`, valid: false }]);
  }
  const icons = Object.fromEntries(projects.map((p) => [p.projectId, { path: p.icon }]));
  threads.forEach((t) => (t.icon = icons[t.projectId]));
  if (!setting("show_threads", true)) threads = [];
  if (!setting("repo_search", true)) folders = [];

  const picked = query.match(/^(\S{12}) .*? ▸ ?(.*)$/s);
  if (picked) {
    const thread = threads.find((t) => t.threadId.endsWith(picked[1]));
    if (thread) return output(threadView(thread, parseMessage(picked[2], models), models));
  }

  const msg = parseMessage(query, models);
  if (msg.search !== null) {
    let hits;
    try {
      hits = searchThreads(msg.search);
    } catch (e) {
      return output([{ title: "Can't search the threads' messages", subtitle: `Update this workflow, or check that T3 Code is installed. (${e.message})`, valid: false }]);
    }
    const found = hits
      .map((hit) => {
        const t = threads.find((th) => th.threadId === hit.threadId);
        return t && { ...threadRow(t, msg, models), subtitle: `${t.projectTitle} · ${hit.snippet}` };
      })
      .filter(Boolean)
      .slice(0, MATCHES);
    if (found.length) return output(found);
    const why = msg.search.length < 3 ? "Type 3 or more letters to search the threads' messages" : `No thread's messages contain "${msg.search}"`;
    return output([{ title: why, valid: false }]);
  }

  if (msg.name !== null) {
    const rows = matchName({ projects, folders, threads }, msg.name)
      .flatMap(({ type, item }, i, all) => {
        if (type === "folder") return [folderRow(item, msg, models)];
        if (type === "thread") {
          const first = !msg.name && all[i - 1]?.type === "project";
          return [...(first ? [{ title: "──────────  Recent threads  ──────────", valid: false, icon: { path: "separator.png" } }] : []), threadRow(item, msg, models)];
        }
        const row = projectRow(item, msg, models);
        return [msg.name ? { ...row, title: `New thread in ${row.title}` } : row];
      })
      .slice(0, MATCHES);
    return output(rows.length ? rows : [{ title: `Nothing matches @${msg.name}`, subtitle: "Try another name", valid: false }]);
  }

  return output([
    { ...projectRow(lastProject(projects), msg, models, true), autocomplete: query ? `${query} @` : "@" },
    ...threads.slice(0, setting("threads_shown", 15)).map((t) => threadRow(t, msg, models)),
  ]);
}

function describe(verb, msg, label) {
  return `${verb}${label ? ` (${label})` : ""}: ${msg.text}`;
}

function projectRow(p, msg, models, isDefault = false) {
  const valid = msg.text.length > 0;
  const name = p.scratch ? "No project" : p.title;
  const { run, label } = runFor(msg, p.modelSelection || models.default, models);
  const row = (verb, empty, extra) => ({
    subtitle: valid ? describe(verb, msg, label) : empty,
    arg: msg.text,
    valid,
    variables: { action: "start", project: p.root, project_title: p.title, ...run, ...extra },
  });
  const verb = isDefault ? `Start in ${name}` : "New thread here";
  const empty = isDefault ? `In ${name} · Tab: other projects` : "New thread here";
  return {
    title: isDefault ? "New thread" : name,
    icon: { path: p.icon },
    autocomplete: `${msg.text} @${p.folder}`,
    ...row(verb, empty, {}),
    mods: {
      cmd: row(`${verb}, in a new worktree`, empty, { worktree: "1" }),
      alt: row(`${verb}, and open it`, empty, { open: "1" }),
    },
  };
}

function folderRow(f, msg, models) {
  const valid = msg.text.length > 0;
  const { run, label } = runFor(msg, models.default, models);
  const row = (verb, extra) => ({
    subtitle: valid ? describe(verb, msg, label) : `New project: add ${f.root.replace($.getenv("HOME"), "~")} to T3 Code`,
    arg: msg.text,
    valid,
    variables: { action: "start", project: f.root, project_title: f.folder, new_project: "1", ...run, ...extra },
  });
  return {
    title: f.folder,
    icon: { type: "fileicon", path: f.root },
    ...row("New project: add to T3 Code and start", {}),
    mods: {
      cmd: row("New project: add, start in a new worktree", { worktree: "1" }),
      alt: row("New project: add, start and open", { open: "1" }),
    },
  };
}

function threadRow(t, msg, models) {
  const info = [t.status, t.projectTitle, ago(t.updatedAt), pullRequestLabel(t)].filter(Boolean).join(" · ");
  const valid = msg.text.length > 0;
  const { run, label } = runFor(msg, t.modelSelection, models);
  return {
    title: t.title,
    subtitle: valid ? `${describe("Send", msg, label)}  ·  ${info}` : info,
    icon: t.icon,
    arg: msg.text,
    valid,
    autocomplete: `${key(t)} ${t.title}${SEPARATOR}${msg.text}`,
    variables: { ...sendVars(t), ...run },
    mods: {
      cmd: openRow(t),
      alt: { subtitle: "Send and open the thread", arg: msg.text, valid, variables: { ...sendVars(t), ...run, open: "1" } },
      ...(t.pullRequest && {
        ctrl: { subtitle: `Open ${pullRequestLabel(t)}`, arg: "", valid: true, variables: { action: "open_url", url: t.pullRequest.url } },
      }),
    },
  };
}

function threadView(thread, msg, models) {
  const rows = [{ ...threadRow(thread, msg, models), title: `Send to ${thread.title}`, autocomplete: undefined }];
  if (!msg.text) rows[0].subtitle = `${thread.status}. Type a message`;

  const reply = latestReply(thread);
  if (reply) {
    rows.push({
      title: reply.split("\n").find((l) => l.trim()) || reply,
      subtitle: "Latest reply. ⌘L shows all of it",
      icon: thread.icon,
      valid: false,
      text: { largetype: reply, copy: reply },
      mods: { cmd: openRow(thread) },
    });
  }
  return rows;
}

function latestReply(thread) {
  try {
    const out = JSON.parse(app.doShellScript(`'${t3}' thread show --json --messages 5 '${thread.threadId}'`));
    const replies = out.messages.filter((m) => m.role === "assistant" && m.text);
    return replies.length ? replies[replies.length - 1].text : "";
  } catch (e) {
    return "";
  }
}

function openRow(t) {
  return { subtitle: "Open the thread in T3 Code", arg: "", valid: true, variables: { ...sendVars(t), action: "open" } };
}

function sendVars(t) {
  return { action: "send", thread: t.threadId, thread_title: t.title, link: t.link };
}

const key = (t) => t.threadId.slice(-12);

function ago(iso) {
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h ago`;
  return `${Math.round(minutes / 60 / 24)}d ago`;
}

// While data.js rebuilds the snapshot, Alfred runs this again in half a second, so fresh data shows without a keystroke.
function output(items) {
  return JSON.stringify({ strictmods: true, iconresize: "fit", ...(refreshing() ? { rerun: 0.5 } : {}), items });
}
