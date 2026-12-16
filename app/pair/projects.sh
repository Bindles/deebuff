#!/usr/bin/env bash
set -eu
umask 077
root=/c/project
server=https://10.0.0.184:47832
profile="$HOME/.config/deebuff/legion.curl"
get(){ curl -q -fsS --max-time 12 -K "$profile" "$@"; }
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_COMMON_DIR GIT_OBJECT_DIRECTORY
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
run=$(mktemp -d)
cd "$run"
mkdir -p "$root"
test ! -L "$root"
last=''
untilSec=$((SECONDS+21600))
while ((SECONDS<untilSec)); do
 sleep 10
 get "$server/brief" -o head || continue
 grep -Eq '^PROJECT_V1 (create|task) ' head || continue
 get "$server/desktop" -o packet || continue
 # A finished brief can remain visible while Desktop returns an idle notice.
 read -r flag action project slug job data < <(grep -m1 '^PROJECT_V1 ' packet) || continue
 [[ "$flag" == PROJECT_V1 && "$project" =~ ^[a-f0-9]{32}$ && "$job" =~ ^[a-f0-9]{32}$ && "$slug" =~ ^[A-Za-z][A-Za-z0-9_-]{0,47}$ && "$data" =~ ^[A-Za-z0-9+/=]+$ ]] || continue
 [[ "$action" == create || "$action" == task ]] || continue
 addr=$(grep -oE 'https://10\.0\.0\.184:47832/result/[a-f0-9]{32}' packet | tail -1) || continue
 [[ -n "$addr" && "$addr" != "$last" ]] || continue
 dir="$root/$slug"
 report(){ if printf '%s\n' "$1" | get --data-binary @- "$addr"; then last="$addr"; fi; }
 g(){ git -C "$dir" -c core.hooksPath=/dev/null -c core.autocrlf=false -c user.name=Deebuff -c user.email=projects@deebuff.invalid "$@"; }
 if [[ "$action" == create && ! -e "$dir" && ! -L "$dir" ]]; then
  mkdir "$dir" || continue
  git init -q -b main "$dir"
  mkdir "$dir/tasks"
  printf '%s\n' "$project" > "$dir/.deebuff-id"
  printf '# %s\n\nOpen tasks for the project brief and work requests.\n' "$slug" > "$dir/README.md"
  printf '.freebuff/\n.env*\nnode_modules/\n' > "$dir/.gitignore"
 fi
 if [[ -L "$dir" || -L "$dir/tasks" || -L "$dir/.deebuff-id" || -L "$dir/.git" || ! -d "$dir/.git" || ! -d "$dir/tasks" ]] || ! grep -Fxq "$project" "$dir/.deebuff-id"; then
  report "BLOCKED $job Folder exists or does not belong to this project"
  continue
 fi
 f="tasks/$job.md"
 printf '%s' "$data" | base64 -d > note || continue
 if [[ -L "$dir/$f" ]]; then report "BLOCKED $job Unexpected link"; continue; fi
 if [[ ! -e "$dir/$f" ]]; then
  (set -C; cat note > "$dir/$f") || continue
 fi
 if ! cmp -s note "$dir/$f"; then report "BLOCKED $job Existing task differs"; continue; fi
 sha=$(g log -1 --format=%H -- "$f" 2>/dev/null || true)
 if [[ -z "$sha" ]]; then
  set -- "$f"
  if [[ "$action" == create ]]; then set -- "$f" README.md .gitignore .deebuff-id; fi
  g add -- "$@"
  g commit -qm "Deebuff $action $job" --only -- "$@" || { report "BLOCKED $job Commit unavailable"; continue; }
  sha=$(g log -1 --format=%H -- "$f")
 fi
 if [[ "$sha" =~ ^[a-f0-9]{40}$ ]]; then report "DONE $job $action $slug $sha"; fi
done
