#!/bin/bash
# Runs a command on GitHub's machine without network access, as the same user: without-network.sh <command>
set -euo pipefail
# The newer sudo of Ubuntu 26.04 cannot keep the environment, so it goes through a file that only this user can read.
environment=$(mktemp)
export -p > "$environment"
exec sudo unshare --net -- sudo --user "$(id -un)" -- bash -c '
  set -euo pipefail
  source "$0"
  rm "$0"
  # At most the header: there is no way out.
  [ "$(wc -l < /proc/net/route)" -le 1 ] || { echo "ERROR: there is still a network." >&2; exit 1; }
  exec "$@"' "$environment" "$@"
