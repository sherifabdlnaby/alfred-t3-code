#!/usr/bin/osascript -l JavaScript
// Alfred UI: the row selected in the thread list becomes the target of ↩ and sets the footer keys.

function run(argv) {
  const [refJson, nav] = argv;
  if (nav === "projects") return "{}";
  eval($.NSString.stringWithContentsOfFileEncodingError(`${workflowDir()}/shared.js`, $.NSUTF8StringEncoding, null).js);
  let ref;
  try {
    ref = JSON.parse(refJson);
  } catch (e) {
    return JSON.stringify({ variables: { target: "" } });
  }
  return JSON.stringify({ variables: { target: refJson }, update: { ids: { keys: { text: windowKeys(ref) } } } });
}

function workflowDir() {
  const script = $.NSProcessInfo.processInfo.arguments.js.map((a) => a.js).find((a) => a.endsWith("selected.js"));
  const absolute = script.startsWith("/") ? script : `${$.NSFileManager.defaultManager.currentDirectoryPath.js}/${script}`;
  return $(`${absolute}/../../..`).stringByStandardizingPath.js;
}
