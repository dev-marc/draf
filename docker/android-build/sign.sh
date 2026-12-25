#!/bin/bash
# Signs /staging/app-release.apk with the key in /signing (read-only), checks the result
# and writes /out/draf.apk. Runs without network access.
# EXPECTED_CERT is the recorded fingerprint: the APK must be signed with exactly that key.
# EXPECTED_VERSION and EXPECTED_BUILD are the version name and code that the APK must have.
set -euo pipefail
tools="$ANDROID_HOME/build-tools/$BUILD_TOOLS"
apk=/tmp/draf.apk
fail() { echo "ERROR: $*" >&2; exit 1; }
[[ "${EXPECTED_CERT:-}" =~ ^[0-9a-f]{64}$ ]] || fail "EXPECTED_CERT is not a SHA-256 fingerprint."

# apksigner replaces the debug signature that the Expo template applies.
"$tools/zipalign" -P 16 -f 4 /staging/app-release.apk /tmp/aligned.apk
"$tools/apksigner" sign --ks /signing/draf-release.p12 --ks-type PKCS12 --ks-key-alias draf \
  --ks-pass file:/signing/password.txt --out "$apk" /tmp/aligned.apk

"$tools/zipalign" -c -P 16 4 "$apk" || fail "APK is not aligned."
certs=$("$tools/apksigner" verify --verbose --print-certs "$apk")
cert=$(grep -oiE 'certificate SHA-256 digest: [0-9a-f]{64}' <<<"$certs" | head -1 | grep -oE '[0-9a-f]{64}$') \
  || fail "Could not read the signing certificate."
[ "$cert" = "$EXPECTED_CERT" ] || fail "The APK is signed with $cert, but the recorded key is $EXPECTED_CERT."

files=$(unzip -Z1 "$apk")
grep -q '^lib/arm64-v8a/' <<<"$files" || fail "No arm64-v8a libraries in the APK."
grep -qx 'assets/index.android.bundle' <<<"$files" || fail "No embedded JavaScript bundle in the APK."
badging=$("$tools/aapt2" dump badging "$apk")
grep -qF " versionCode='${EXPECTED_BUILD:?}' versionName='${EXPECTED_VERSION:?}'" <<<"$badging" \
  || fail "The APK does not have version $EXPECTED_VERSION with build number $EXPECTED_BUILD."
! grep -q '^application-debuggable' <<<"$badging" || fail "The APK is debuggable."

# Manifest checks from .docs/design/android-app-v1.md (sections 2 and 9). A dependency can add
# permissions, so the list must match exactly. Change it together with the design.
allowed=$(sort <<'LIST'
android.permission.ACCESS_COARSE_LOCATION
android.permission.ACCESS_FINE_LOCATION
android.permission.ACCESS_NETWORK_STATE
android.permission.FOREGROUND_SERVICE
android.permission.FOREGROUND_SERVICE_LOCATION
android.permission.INTERNET
android.permission.POST_NOTIFICATIONS
android.permission.VIBRATE
LIST
)
package=$(sed -n "s/^package: name='\([^']*\)'.*/\1/p" <<<"$badging")
# androidx adds DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION: private to the app and harmless.
actual=$("$tools/aapt2" dump permissions "$apk" | sed -n "s/^uses-permission[^:]*: name='\([^']*\)'.*/\1/p" \
  | grep -vxF "$package.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION" | sort -u)
[ "$actual" = "$allowed" ] \
  || fail "The permissions differ from the design (< missing, > not allowed):"$'\n'"$(diff <(echo "$allowed") <(echo "$actual") | grep '^[<>]')"
node /usr/local/bin/check-manifest.mjs "$tools/aapt2" "$apk" || fail "The manifest differs from the design (see above)."

cp "$apk" /out/draf.apk.new
mv -f /out/draf.apk.new /out/draf.apk
echo "$cert" > /out/certificate-sha256.txt

grep -E '^(package:|native-code:|minSdkVersion|sdkVersion|targetSdkVersion)' <<<"$badging"
grep -E '^(Verifies|Verified using v[234] )' <<<"$certs"
echo "Certificate SHA-256: $cert"
