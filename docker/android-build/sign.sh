#!/bin/bash
# Signs /staging/app-release.apk and app-release.aab with the key in /signing (read-only), checks the results
# and writes /out/draf.apk and /out/draf.aab. Runs without network access.
# EXPECTED_CERT is the recorded fingerprint: both files must be signed with exactly that key.
# EXPECTED_VERSION and EXPECTED_BUILD are the version name and code that both must have.
set -euo pipefail
tools="$ANDROID_HOME/build-tools/$BUILD_TOOLS"
apk=/tmp/draf.apk
aab=/tmp/draf.aab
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

# Manifest checks from .docs/designs/android-app-v1.md (sections 2 and 9). A dependency can add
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

# Checks what is in the app itself. $1 is an APK file, $2 its name in messages.
check_app() {
  local badging package actual
  badging=$("$tools/aapt2" dump badging "$1")
  grep -qF " versionCode='${EXPECTED_BUILD:?}' versionName='${EXPECTED_VERSION:?}'" <<<"$badging" \
    || fail "The $2 does not have version $EXPECTED_VERSION with build number $EXPECTED_BUILD."
  ! grep -q '^application-debuggable' <<<"$badging" || fail "The $2 is debuggable."

  package=$(sed -n "s/^package: name='\([^']*\)'.*/\1/p" <<<"$badging")
  # androidx adds DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION: private to the app and harmless.
  actual=$("$tools/aapt2" dump permissions "$1" | sed -n "s/^uses-permission[^:]*: name='\([^']*\)'.*/\1/p" \
    | grep -vxF "$package.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION" | sort -u)
  [ "$actual" = "$allowed" ] \
    || fail "The permissions differ from the design (< missing, > not allowed):"$'\n'"$(diff <(echo "$allowed") <(echo "$actual") | grep '^[<>]')"
  node /usr/local/bin/check-manifest.mjs "$tools/aapt2" "$1" || fail "The manifest differs from the design (see above)."
  grep -E '^(package:|native-code:|minSdkVersion|sdkVersion|targetSdkVersion)' <<<"$badging"
}

check_app "$apk" APK

# The AAB is a zip file that is signed like a JAR. First take out the debug signature that Gradle applies.
echo "== App bundle"
unzip -Z1 /staging/app-release.aab > /tmp/names.txt
! grep -qE '^/|(^|/)\.\.(/|$)|["\\]' /tmp/names.txt || fail "The AAB has a file with a name that is not allowed."
[ -z "$(sort /tmp/names.txt | uniq -d)" ] || fail "The AAB has the same file twice."
links=$(unzip -Z /staging/app-release.aab | grep '^l' || true)
[ -z "$links" ] || fail "The AAB has a link in it."
# Another module would not be checked below.
others=$(grep -vE '^(base/|BUNDLE-METADATA/|META-INF/|BundleConfig\.pb$)' /tmp/names.txt || true)
[ -z "$others" ] || fail "The AAB has more than the app itself: $others"
mkdir /tmp/bundle
unzip -q /staging/app-release.aab -d /tmp/bundle
mkdir -p /tmp/bundle/META-INF
find /tmp/bundle/META-INF -maxdepth 1 -type f \
  \( -name 'MANIFEST.MF' -o -name '*.SF' -o -name '*.RSA' -o -name '*.DSA' -o -name '*.EC' \) -delete
(cd /tmp/bundle && find . -type f -printf '"%P"\n' | LC_ALL=C sort > /tmp/files.txt \
  && jar --create --no-manifest --file "$aab" @/tmp/files.txt)
jarsigner -keystore /signing/draf-release.p12 -storetype PKCS12 -storepass:file /signing/password.txt \
  -digestalg SHA-256 -sigalg SHA256withRSA "$aab" draf > /tmp/jarsigner.txt || { cat /tmp/jarsigner.txt >&2; fail "Could not sign the AAB."; }

verified=$(jarsigner -verify "$aab") || fail "The signature of the AAB is not valid."
grep -qx 'jar verified.' <<<"$verified" || fail "The signature of the AAB is not valid."
! grep -qi 'unsigned entries' <<<"$verified" || fail "The AAB has files that are not signed."
signer=$(keytool -printcert -jarfile "$aab" | sed -nE 's/^[[:space:]]*SHA256: ([0-9A-F:]+)$/\1/p' | tr -d ':' | tr 'A-F' 'a-f')
[ "$signer" = "$EXPECTED_CERT" ] || fail "The AAB is signed with ${signer:-an unknown key}, but the recorded key is $EXPECTED_CERT."

files=$(unzip -Z1 "$aab")
grep -q '^base/lib/arm64-v8a/' <<<"$files" || fail "No arm64-v8a libraries in the AAB."
grep -qx 'base/assets/index.android.bundle' <<<"$files" || fail "No embedded JavaScript bundle in the AAB."
# aapt2 cannot read an AAB, so put its manifest and resources in an APK for the same checks.
mkdir /tmp/module
cp -r /tmp/bundle/base/resources.pb /tmp/bundle/base/res /tmp/bundle/base/manifest/AndroidManifest.xml /tmp/module/
(cd /tmp/module && find . -type f -printf '"%P"\n' > /tmp/files.txt && jar --create --no-manifest --file /tmp/module.apk @/tmp/files.txt)
"$tools/aapt2" convert --output-format binary -o /tmp/converted.apk /tmp/module.apk
check_app /tmp/converted.apk AAB

cp "$apk" /out/draf.apk.new
cp "$aab" /out/draf.aab.new
mv -f /out/draf.apk.new /out/draf.apk
mv -f /out/draf.aab.new /out/draf.aab
echo "$cert" > /out/certificate-sha256.txt

grep -E '^(Verifies|Verified using v[234] )' <<<"$certs"
echo "Certificate SHA-256: $cert"
