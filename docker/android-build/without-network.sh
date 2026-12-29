#!/bin/bash
# Runs a command on GitHub's machine without network access, as the same user: without-network.sh <command>
set -euo pipefail
# sudo keeps the environment, but not PATH.
exec sudo --preserve-env unshare --net -- sudo --preserve-env --user "$(id -un)" -- env "PATH=$PATH" "HOME=$HOME" bash -c '
  # At most the header: there is no way out.
  [ "$(wc -l < /proc/net/route)" -le 1 ] || { echo "ERROR: there is still a network." >&2; exit 1; }
  exec "$@"' without-network "$@"
