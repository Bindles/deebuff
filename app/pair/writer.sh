#!/usr/bin/env bash
# Deebuff bounded module writer. Never source or execute model output.
set -eu
umask 077
peer=$1
case "$peer" in alienware|legion) ;; *) exit 2;; esac
profile="$HOME/.config/deebuff/$peer.curl"
test -f "$profile"
base=https://10.0.0.184:47832
fetch() { curl -q -fsS --max-time 15 -K "$profile" "$@"; }
session=$(mktemp -d)
cd "$session"
printf 'Deebuff workspace %s\n' "$session"
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_COMMON_DIR GIT_OBJECT_DIRECTORY
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
end=$((SECONDS+21600))
failures=0
while ((SECONDS<end)); do
 if ! fetch "$base/work" -o packet; then
  failures=$((failures+1))
  if ((failures>=6)); then exit 1; fi
  sleep 10
  continue
 fi
 failures=0
 read -r mode id card symbol < packet || exit 3
 case "$mode" in
  STOP) exit 0;;
  WAIT) sleep 8; continue;;
  WRITE) ;;
  *) exit 4;;
 esac
 [[ "$id" =~ ^[a-f0-9]{32}$ && "$card" =~ ^[0-9]{2}$ && "$symbol" =~ ^[A-Za-z][A-Za-z0-9]{1,39}$ ]] || exit 5
 submit() { fetch --data-binary @- "$base/result/$id"; }
 if ! test -d "$id"; then
  git init -q -b "codex/db-$card" "$id"
  mkdir -p "$id/app/modules/$peer-$card"
 fi
 file="app/modules/$peer-$card/index.mjs"
 if ! git -C "$id" rev-parse --verify HEAD >/dev/null 2>&1; then
  tail -n +2 packet > "$id/$file"
  if ! grep -Eq "^export function $symbol[(]" "$id/$file" || grep -Eq '(^import |require\(|eval\(|^\x60\x60\x60)' "$id/$file"; then
   printf 'FAILED invalid export' | submit
   exit 6
  fi
  if command -v node >/dev/null; then
   if ! node --check "$id/$file"; then printf 'FAILED syntax' | submit; exit 7; fi
  fi
  git -C "$id" -c core.autocrlf=false add -- "$file"
  git -C "$id" diff --cached --check
  git -C "$id" -c user.name="Deebuff $peer" -c user.email="$peer@deebuff.invalid" commit -qm "DB-$card implement $symbol"
 fi
 sha=$(git -C "$id" rev-parse HEAD)
 { printf 'PATCH %s\n' "$sha"; git -C "$id" show "HEAD:$file"; } > result
 if ! submit < result; then sleep 5; fi
 sleep 2
done
