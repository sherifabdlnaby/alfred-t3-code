#!/bin/bash
# Script Filter for "t3ui". Alfred shows a window only after an action, so this fires the workflow's "window"
# External Trigger as soon as the keyword matches. Enter on the row opens it too.
# shellcheck disable=SC2154 # Alfred passes the row's variables and Configure Workflow values as environment

if [[ $window == 0 ]]; then
  printf '%s\n' '{"items":[{"title":"The T3 Code window is off","subtitle":"Turn it on in Configure Workflow","valid":false,"icon":{"path":"icon.png"}}]}'
  exit
fi

osascript -e "tell application id \"com.runningwithcrayons.Alfred\" to run trigger \"window\" in workflow \"$alfred_workflow_bundleid\"" >/dev/null 2>&1 &

printf '%s\n' '{"items":[{"title":"Opening the T3 Code window","subtitle":"↩ opens it if it does not open on its own","arg":"","icon":{"path":"icon.png"}}]}'
