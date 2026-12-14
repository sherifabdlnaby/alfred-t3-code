#!/usr/bin/osascript -l JavaScript
// Alfred Script Filter for T3 Code.

const app = Application.currentApplication();
app.includeStandardAdditions = true;
const root = $.NSFileManager.defaultManager.currentDirectoryPath.js;
eval($.NSString.stringWithContentsOfFileEncodingError(`${root}/shared.js`, $.NSUTF8StringEncoding, null).js);
const SEPARATOR = " ▸ ";
const MATCHES = 30;
const WINDOW_REOPEN_GUARD_SECONDS = 2;

function run(argv) {
  const query = (argv[0] || "").trim();
  if (setting("mode", "window") === "window") {
    // The trigger closes a window that is open, so the keystrokes typed before Alfred's bar closes must not repeat it.
    const opened = `${cacheDir()}/window-opened`;
    if (!$.NSFileManager.defaultManager.fileExistsAtPath(opened) || ageSeconds(opened) > WINDOW_REOPEN_GUARD_SECONDS) {
      app.doShellScript(`mkdir -p ${shellQuote(cacheDir())}; touch ${shellQuote(opened)}; (action=window ./run.sh ${shellQuote(query)} >/dev/null 2>&1 &)`);
    }
    return output([{ title: "Opening the Alfred Window", subtitle: "↩ opens it if it does not open on its own", arg: query, variables: { action: "window" } }]);
  }
  let projects, threads, folders, models;
  try {
    ({ projects, threads, folders, models } = readSnapshot(root));
  } catch (e) {
    return output([{ title: "Can't read T3 Code", subtitle: "Check that T3 Code is running, then try again. ⌘L shows the error.", valid: false, text: { largetype: e.message } }]);
  }
  const icons = Object.fromEntries(projects.map((p) => [p.projectId, { path: p.icon }]));
  threads.forEach((t) => (t.icon = icons[t.projectId]));
  if (!setting("show_threads", true)) threads = [];
  if (!setting("repo_search", true)) folders = [];

  const picked = threads.find((t) => query.startsWith(`${key(t)} `) && query.includes(SEPARATOR.trimEnd()));
  if (picked) {
    const written = `${key(picked)} ${picked.title}${SEPARATOR.trimEnd()}`;
    // Tab wrote the title the thread had then; T3 Code may have renamed it since.
    const text = query.startsWith(written) ? query.slice(written.length) : query.slice(query.indexOf(SEPARATOR.trimEnd()) + SEPARATOR.trimEnd().length);
    return output(threadView(picked, parseMessage(text, models), models));
  }

  const msg = parseMessage(query, models);
  if (msg.search !== null) {
    let hits;
    try {
      hits = searchThreads(msg.search);
    } catch (e) {
      return output([{ title: "Can't search the threads' messages", subtitle: "Update this workflow, or check that T3 Code is installed. ⌘L shows the error.", valid: false, text: { largetype: e.message } }]);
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
    return output(rows.length ? rows : [{ title: `Nothing matches @${msg.name}`, valid: false }]);
  }

  if (!projects.length) {
    const how = folders.length ? "Add a project in T3 Code, or type @ and a repo name" : "Add a project in T3 Code";
    return output([{ title: "No T3 Code projects yet", subtitle: how, valid: false }]);
  }
  return output([
    { ...projectRow(lastProject(projects), msg, models, true), autocomplete: afterKeyword(query ? `${query} @` : "@") },
    ...threads.slice(0, setting("threads_shown", 15)).map((t) => threadRow(t, msg, models)),
  ]);
}

// Alfred writes an autocomplete right after the keyword, and the keyword takes no space of its own.
function afterKeyword(text) {
  return ` ${text}`;
}

function describe(verb, msg, label) {
  return `${verb}${label ? ` (${label})` : ""}: ${msg.text}`;
}

function projectRow(p, msg, models, isDefault = false) {
  const valid = msg.text.length > 0;
  const name = projectLabel(p);
  const { run, label } = runFor(msg, p.modelSelection || models.default, models);
  const row = (verb, empty, extra) => ({
    subtitle: valid ? describe(verb, msg, label) : empty,
    arg: msg.text,
    valid,
    variables: { action: "start", project: p.root, ...run, ...extra },
  });
  const verb = isDefault ? `Start in ${name}` : "New thread here";
  const empty = isDefault ? `In ${name} · ⇥ other projects` : "New thread here";
  return {
    title: isDefault ? "New thread" : name,
    icon: { path: p.icon },
    autocomplete: afterKeyword(`${msg.rest} @${p.folder}`.trimStart()),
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
    subtitle: valid ? describe(verb, msg, label) : `New project: add ${displayPath(f.root)} to T3 Code`,
    arg: msg.text,
    valid,
    variables: { action: "start", project: f.root, new_project: "1", ...run, ...extra },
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
    autocomplete: afterKeyword(`${key(t)} ${t.title}${SEPARATOR}${msg.rest}`),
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
  if (!msg.text) rows[0].subtitle = [thread.status, "Type a message"].filter(Boolean).join(". ");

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
    const out = JSON.parse(app.doShellScript(previewCommand(thread.threadId)));
    const replies = out.messages.filter((m) => m.role === "assistant" && m.text);
    return replies.length ? replies[replies.length - 1].text : "";
  } catch (e) {
    return "";
  }
}

function pullRequestLabel(t) {
  return t.pullRequest ? `PR #${t.pullRequest.number} ${t.pullRequest.state}` : "";
}

function openRow(t) {
  return { subtitle: "Open the thread in T3 Code", arg: "", valid: true, variables: { ...sendVars(t), action: "open" } };
}

function sendVars(t) {
  return { action: "send", thread: t.threadId };
}

const key = (t) => t.threadId.slice(-12);

function output(items) {
  return JSON.stringify({ strictmods: true, iconresize: "fit", ...(refreshing() ? { rerun: 0.5 } : {}), items });
}
