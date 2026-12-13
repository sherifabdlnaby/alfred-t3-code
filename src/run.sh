#!/bin/bash
# Runs the row picked in t3.js or the Alfred UI with the message in $1, from environment variables: $action (start,
# send, open), $project or $thread, $new_project, $worktree, $provider, $model, $model_options (k=v,k=v), $ask,
# $print_reply and $open.
# shellcheck disable=SC2154 # Alfred passes the row's variables and Configure Workflow values as environment

t3="${T3_BIN:-$HOME/.local/bin/t3}"

notify() {
  [[ $notifications == 0 ]] && return
  osascript -e 'on run argv' -e 'display notification (item 2 of argv) with title (item 1 of argv)' -e 'end run' "$1" "$2"
}

# Shows t3's own reason (the line after its ERROR heading) when there is one, else the hint in $3.
fail() {
  printf '%s\n' "$2" >&2
  reason=$(printf '%s\n' "$2" | awk '/^ERROR/ { getline; sub(/^ +/, ""); print; exit }')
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
wait_args=()
[[ -n $ask ]] && wait_args=(--wait)

case $action in
  start)
    if [[ -n $new_project ]]; then
      out=$("$t3" project add "$project" 2>&1) ||
        fail "Could not add the T3 project" "$out" "Check that T3 Code is running, then try again."
    fi
    args=(--json --generate-title "${model_args[@]}" "${wait_args[@]}")
    if [[ -n $worktree ]]; then
      base=$(git -C "$project" symbolic-ref --short refs/remotes/origin/HEAD 2>/dev/null) ||
        fail "Could not start T3 thread" "" "This project has no remote default branch. Start the thread without ⌘."
      args+=(--worktree "$base")
    fi
    out=$("$t3" thread start "${args[@]}" "$project" "$1" 2>&1) ||
      fail "Could not start T3 thread" "$out" "Check that T3 Code is running, then try again."
    thread=$(printf '%s' "$out" | plutil -extract threadId raw -o - -)
    title="Thread started in $project_title"
    ;;
  send)
    if ((${#model_args[@]})); then
      out=$("$t3" thread configure "${model_args[@]}" "$thread" 2>&1) ||
        fail "Could not switch the thread's model" "$out" "Check the !model and !effort tokens, then try again."
    fi
    out=$("$t3" thread send --json "${wait_args[@]}" "$thread" "$1" 2>&1) ||
      fail "Could not send to T3 thread" "$out" "Check that T3 Code is running, then try again."
    title="Sent to $thread_title"
    ;;
  open)
    open_thread "$thread"
    exit
    ;;
esac

("$(dirname "$0")/data.js" refresh >/dev/null 2>&1 &)

if [[ -n $ask ]]; then
  reply=$(printf '%s' "$out" | plutil -extract reply raw -o - - 2>/dev/null)
  [[ -z $reply ]] && reply="The agent finished with no reply. Open the thread in T3 Code to see why."
  if [[ -n $print_reply ]]; then
    printf '%s\n' "$reply"
    exit
  fi
  printf '%s' "$reply" | pbcopy
  osascript -e 'on run argv' -e 'tell application id "com.runningwithcrayons.Alfred" to run trigger "answer" in workflow (item 1 of argv) with argument (item 2 of argv)' -e 'end run' "$alfred_workflow_bundleid" "$reply"
  notify "Answer ready (copied)" "$1"
elif [[ -n $open ]]; then
  open_thread "$thread"
else
  notify "$title" "$1"
fi
