#!/bin/bash
# Signs app-release.apk and app-release.aab in $STAGING with the key in $SIGNING, checks the results and writes draf.apk and
# draf.aab to $OUT. Runs without network access. The folders below are those of the Docker image; GitHub has its own.
# EXPECTED_CERT is the recorded fingerprint: both files must be signed with exactly that key.
# EXPECTED_VERSION and EXPECTED_BUILD are the version name and code that both must have.
# With SIGN_AS=pr it makes "Draf PR" instead, with the public test key that build.sh put in $STAGING.
set -euo pipefail
STAGING=${STAGING:-/staging} SIGNING=${SIGNING:-/signing} OUT=${OUT:-/out}
scripts=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
tools="$ANDROID_HOME/build-tools/$BUILD_TOOLS"
fail() { echo "ERROR: $*" >&2; exit 1; }
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
apk="$work/draf.apk"
aab="$work/draf.aab"

if [ "${SIGN_AS:-}" = pr ]; then
  EXPECTED_PACKAGE=run.draf.app.pr EXPECTED_NAME='Draf PR'
  # The same for every Android project made from this template, so everyone has this key.
  EXPECTED_CERT=fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c
  keystore="$STAGING/debug.keystore" type=JKS alias=androiddebugkey password="$work/password.txt"
  echo android > "$password"
else
  EXPECTED_PACKAGE=run.draf.app EXPECTED_NAME=Draf
  keystore="$SIGNING/draf-release.p12" type=PKCS12 alias=draf password="$SIGNING/password.txt"
fi
[[ "${EXPECTED_CERT:-}" =~ ^[0-9a-f]{64}$ ]] || fail "EXPECTED_CERT is not a SHA-256 fingerprint."

# apksigner replaces the debug signature that the Expo template applies.
"$tools/zipalign" -P 16 -f 4 "$STAGING/app-release.apk" "$work/aligned.apk"
"$tools/apksigner" sign --ks "$keystore" --ks-type "$type" --ks-key-alias "$alias" \
  --ks-pass "file:$password" --out "$apk" "$work/aligned.apk"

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
  [ "$package" = "$EXPECTED_PACKAGE" ] || fail "The $2 is $package, not $EXPECTED_PACKAGE."
  grep -qxF "application-label:'$EXPECTED_NAME'" <<<"$badging" || fail "The $2 is not called $EXPECTED_NAME."
  # androidx adds DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION: private to the app and harmless.
  actual=$("$tools/aapt2" dump permissions "$1" | sed -n "s/^uses-permission[^:]*: name='\([^']*\)'.*/\1/p" \
    | grep -vxF "$package.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION" | sort -u)
  [ "$actual" = "$allowed" ] \
    || fail "The permissions differ from the design (< missing, > not allowed):"$'\n'"$(diff <(echo "$allowed") <(echo "$actual") | grep '^[<>]')"
  node "$scripts/check-manifest.mjs" "$tools/aapt2" "$1" "$EXPECTED_PACKAGE" || fail "The manifest differs from the design (see above)."
  grep -E '^(package:|native-code:|minSdkVersion|sdkVersion|targetSdkVersion)' <<<"$badging"
}

check_app "$apk" APK

# The AAB is a zip file that is signed like a JAR. First take out the debug signature that Gradle applies.
echo "== App bundle"
unzip -Z1 "$STAGING/app-release.aab" > "$work/names.txt"
! grep -qE '^/|(^|/)\.\.(/|$)|["\\]' "$work/names.txt" || fail "The AAB has a file with a name that is not allowed."
[ -z "$(sort "$work/names.txt" | uniq -d)" ] || fail "The AAB has the same file twice."
links=$(unzip -Z "$STAGING/app-release.aab" | grep '^l' || true)
[ -z "$links" ] || fail "The AAB has a link in it."
# Another module would not be checked below.
others=$(grep -vE '^(base/|BUNDLE-METADATA/|META-INF/|BundleConfig\.pb$)' "$work/names.txt" || true)
[ -z "$others" ] || fail "The AAB has more than the app itself: $others"
mkdir "$work/bundle"
unzip -q "$STAGING/app-release.aab" -d "$work/bundle"
mkdir -p "$work/bundle/META-INF"
find "$work/bundle/META-INF" -maxdepth 1 -type f \
  \( -name 'MANIFEST.MF' -o -name '*.SF' -o -name '*.RSA' -o -name '*.DSA' -o -name '*.EC' \) -delete
(cd "$work/bundle" && find . -type f -printf '"%P"\n' | LC_ALL=C sort > "$work/files.txt" \
  && jar --create --no-manifest --file "$aab" @"$work/files.txt")
jarsigner -keystore "$keystore" -storetype "$type" -storepass:file "$password" \
  -digestalg SHA-256 -sigalg SHA256withRSA "$aab" "$alias" > "$work/jarsigner.txt" || { cat "$work/jarsigner.txt" >&2; fail "Could not sign the AAB."; }

verified=$(jarsigner -verify "$aab") || fail "The signature of the AAB is not valid."
grep -qx 'jar verified.' <<<"$verified" || fail "The signature of the AAB is not valid."
! grep -qi 'unsigned entries' <<<"$verified" || fail "The AAB has files that are not signed."
signer=$(keytool -printcert -jarfile "$aab" | sed -nE 's/^[[:space:]]*SHA256: ([0-9A-F:]+)$/\1/p' | tr -d ':' | tr 'A-F' 'a-f')
[ "$signer" = "$EXPECTED_CERT" ] || fail "The AAB is signed with ${signer:-an unknown key}, but the recorded key is $EXPECTED_CERT."

files=$(unzip -Z1 "$aab")
grep -q '^base/lib/arm64-v8a/' <<<"$files" || fail "No arm64-v8a libraries in the AAB."
grep -qx 'base/assets/index.android.bundle' <<<"$files" || fail "No embedded JavaScript bundle in the AAB."
# aapt2 cannot read an AAB, so put its manifest and resources in an APK for the same checks.
mkdir "$work/module"
cp -r "$work/bundle/base/resources.pb" "$work/bundle/base/res" "$work/bundle/base/manifest/AndroidManifest.xml" "$work/module/"
(cd "$work/module" && find . -type f -printf '"%P"\n' > "$work/files.txt" && jar --create --no-manifest --file "$work/module.apk" @"$work/files.txt")
"$tools/aapt2" convert --output-format binary -o "$work/converted.apk" "$work/module.apk"
check_app "$work/converted.apk" AAB

cp "$apk" "$OUT/draf.apk.new"
cp "$aab" "$OUT/draf.aab.new"
mv -f "$OUT/draf.apk.new" "$OUT/draf.apk"
mv -f "$OUT/draf.aab.new" "$OUT/draf.aab"
echo "$cert" > "$OUT/certificate-sha256.txt"

grep -E '^(Verifies|Verified using v[234] )' <<<"$certs"
echo "Certificate SHA-256: $cert"
