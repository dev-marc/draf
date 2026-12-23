#!/bin/bash
# Prints the SHA-256 fingerprint of the certificate in /signing. The fingerprint is not secret.
set -euo pipefail
keytool -exportcert -keystore /signing/draf-release.p12 -storetype PKCS12 -alias draf \
  -storepass:file /signing/password.txt | sha256sum | cut -d' ' -f1
