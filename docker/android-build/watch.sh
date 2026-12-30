#!/bin/bash
# Talks to a watch over Wi-Fi, for scripts/watch.ps1. HOME is a volume with the key that the watch trusts after pairing.
set -euo pipefail
action=$1 address=$2 app=run.draf.app.pr
PATH="$PATH:$ANDROID_HOME/platform-tools"
fail() { echo "ERROR: $*" >&2; exit 1; }

if [ "$action" = pair ]; then
  # Asks for the code on the watch.
  exec adb pair "$address"
fi

# adb also succeeds when it could not connect.
adb connect "$address" || true
[ "$(adb -s "$address" get-state 2>/dev/null)" = device ] \
  || fail "The watch does not answer at $address. Is its screen on, is the port that of the main screen of wireless debugging, and is it paired?"

case "$action" in
  install)
    adb -s "$address" install -r /out/draf-watch.apk
    ;;
  check)
    # The positions stay in this container, which is removed afterwards.
    folder=$(mktemp -d)
    read_file() { adb -s "$address" exec-out "run-as $app sh -c 'if [ -f databases/$1 ]; then cat databases/$1; fi'" > "$folder/$1"; }
    read_file draf.db
    [ "$(head -c 15 "$folder/draf.db")" = 'SQLite format 3' ] || fail "Draf PR has no recordings on this watch."
    read_file draf.db-wal
    node --disable-warning=ExperimentalWarning /scripts/watch-check.mjs "$folder"
    ;;
  *) fail "Unknown action." ;;
esac
