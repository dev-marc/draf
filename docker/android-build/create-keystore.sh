#!/bin/bash
# Creates the release keystore in /signing, using the password file already there.
set -euo pipefail
[ ! -e /signing/draf-release.p12 ] || { echo "ERROR: a keystore already exists." >&2; exit 1; }
keytool -genkeypair -keystore /signing/draf-release.p12 -storetype PKCS12 -alias draf \
  -storepass:file /signing/password.txt \
  -keyalg RSA -keysize 4096 -sigalg SHA256withRSA -validity 36500 -dname "CN=Draf"
