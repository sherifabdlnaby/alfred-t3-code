#!/bin/bash
# Runs the action of the row picked in t3.js or the Alfred UI. $1 is the message; the row's variables come in as
# environment variables.
# shellcheck disable=SC2154 # set by Alfred

t3="${T3_BIN:-$HOME/.local/bin/t3}"
t3="${t3/#\~/$HOME}"
[[ -n $T3CODE_HOME ]] && export T3CODE_HOME="${T3CODE_HOME/#\~/$HOME}"

notify() {
  [[ $notifications == 0 ]] && return
  osascript -e 'on run argv' -e 'display notification (item 2 of argv) with title (item 1 of argv)' -e 'end run' "$1" "$2"
}

# Shows t3's own reason when there is one, else the hint in $3, and prints it as the last line of stderr for the window.
# A usage error puts the reason under an ERROR heading; other errors are one line.
fail() {
  reason=$(printf '%s\n' "$2" | awk '/^ERROR/ { getline; sub(/^ +/, ""); print; exit }')
  [[ -z $reason ]] && reason=$(printf '%s\n' "$2" | head -n 1)
  printf '%s\n%s\n' "$2" "${reason:-$3}" >&2
  [[ $in_window == 1 ]] ||
    osascript -e 'on run argv' -e 'display notification (item 2 of argv) with title (item 1 of argv)' -e 'end run' "$1" "${reason:-$3}"
  exit 1
}

open_thread() {
  open "t3code://app/threads/$(<"${T3CODE_HOME:-$HOME/.t3}/userdata/environment-id")/${1//:/%3A}"
}

model_args=()
if [[ -n $provider ]]; then
  model_args=(--provider "$provider" --model "$model")
  IFS=, read -r -a options <<<"$model_options"
  for option in "${options[@]}"; do model_args+=(--option "$option"); done
fi

case $action in
  start)
    start_stderr=$(mktemp)
    trap 'rm -f "$start_stderr"' EXIT
    if [[ -n $new_project ]]; then
      out=$("$t3" project add "$project" 2>&1) ||
        fail "Can't add the project" "$out" "Check that T3 Code is running, then try again."
    fi
    args=(--json --generate-title "${model_args[@]}")
    if [[ -n $worktree ]]; then
      base=$(git -C "$project" symbolic-ref --short refs/remotes/origin/HEAD 2>/dev/null) ||
        fail "Can't start the thread" "" "This project has no remote default branch. Start the thread without a worktree."
      args+=(--worktree "$base")
    fi
    out=$("$t3" thread start "${args[@]}" -- "$project" "$1" 2>"$start_stderr") ||
      fail "Can't start the thread" "$(<"$start_stderr")" "Check that T3 Code is running, then try again."
    thread=$(printf '%s' "$out" | plutil -extract threadId raw -o - -)
    title="Thread started in $project_title"
    ;;
  send)
    if ((${#model_args[@]})); then
      out=$("$t3" thread configure "${model_args[@]}" "$thread" 2>&1) ||
        fail "Can't change the model" "$out" "Check the !model and !effort tokens, then try again."
    fi
    out=$("$t3" thread send --json -- "$thread" "$1" 2>&1) ||
      fail "Can't send the message" "$out" "Check that T3 Code is running, then try again."
    title="Sent to $thread_title"
    ;;
  open)
    open_thread "$thread"
    exit
    ;;
  open_url)
    open "$url"
    exit
    ;;
  window) # Alfred opens a UI window only from an action, so this runs the workflow's "window" External Trigger.
    osascript -e 'on run argv' -e 'tell application id "com.runningwithcrayons.Alfred" to run trigger "window" in workflow (item 1 of argv) with argument (item 2 of argv)' -e 'end run' "$alfred_workflow_bundleid" "$1"
    exit
    ;;
esac

("$(dirname "$0")/data.js" refresh >/dev/null 2>&1 &)

if [[ -n $open ]]; then
  open_thread "$thread"
else
  notify "$title" "$1"
fi
