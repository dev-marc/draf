#!/bin/bash
# Tests the watch app in $REPO/src/watch and builds the test app "Draf PR" for a watch. Writes draf-watch.apk, the test results and the
# drawn screens to $STAGING. The folders below are those of the Docker image; GitHub has its own.
# The published watch app comes in step 3 of intent 048. This never uses the real signing key.
set -euo pipefail
REPO=${REPO:-/repo} STAGING=${STAGING:-/staging} WORK=${WORK:-/work}
# The public test key of the Expo template, so that the test apps on the watch and the phone have the same key. Everyone has it.
EXPECTED_CERT=fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c
fail() { echo "ERROR: $*" >&2; exit 1; }

[[ "${DRAF_VERSION:-}" =~ ^(local|[0-9]+\.[0-9]+\.[0-9]+)$ ]] || fail "DRAF_VERSION is not a version."
[[ "${DRAF_BUILD:-}" =~ ^[1-9][0-9]*$ ]] || fail "DRAF_BUILD is not a build number."

mkdir -p "$WORK/watch" "$WORK/key"
cd "$WORK/key"
expo=$(node -p 'require(process.argv[1]).packages["node_modules/expo"].version' "$REPO/src/app/package-lock.json")
npm pack "expo@$expo" --silent >/dev/null
tar -xzf "expo-$expo.tgz" package/template.tgz
tar -xzOf package/template.tgz package/android/app/debug.keystore > debug.keystore
export DRAF_TEST_KEY="$WORK/key/debug.keystore" DRAF_RULES="$REPO/tests/fixtures/synthetic/watch-rules.txt"

cd "$WORK/watch"
tar -C "$REPO/src/watch" --exclude=./.gradle --exclude=./.kotlin --exclude=./build --exclude=./app/build -cf - . | tar -xf -

status=0
sh ./gradlew :app:testDebugUnitTest :app:lintDebug :app:assembleDebug --continue \
  -PdrafVersion="$DRAF_VERSION" -PdrafBuild="$DRAF_BUILD" --no-daemon --build-cache --console=plain || status=$?
rm -rf "$STAGING/screens" "$STAGING/test-results"
if [ -d app/build/screens ]; then cp -r app/build/screens "$STAGING/screens"; fi
if [ -d app/build/test-results/testDebugUnitTest ]; then cp -r app/build/test-results/testDebugUnitTest "$STAGING/test-results"; fi
[ "$status" -eq 0 ] || fail "Testing or building the watch app failed."

apk=app/build/outputs/apk/debug/app-debug.apk
tools="$ANDROID_HOME/build-tools/$BUILD_TOOLS"
certs=$("$tools/apksigner" verify --print-certs "$apk")
grep -qi "certificate SHA-256 digest: $EXPECTED_CERT" <<<"$certs" || fail "The APK is not signed with the public test key."
badging=$("$tools/aapt2" dump badging "$apk")
grep -qF "package: name='run.draf.app.pr' versionCode='$DRAF_BUILD' versionName='$DRAF_VERSION'" <<<"$badging" || fail "The APK has the wrong name or version."

# A package can add permissions, so the list must match exactly. Without INTERNET, the watch app cannot send anything.
allowed=$(sort <<'LIST'
android.permission.ACCESS_COARSE_LOCATION
android.permission.ACCESS_FINE_LOCATION
android.permission.FOREGROUND_SERVICE
android.permission.FOREGROUND_SERVICE_LOCATION
android.permission.POST_NOTIFICATIONS
android.permission.WAKE_LOCK
LIST
)
actual=$("$tools/aapt2" dump permissions "$apk" | sed -n "s/^uses-permission[^:]*: name='\([^']*\)'.*/\1/p" \
  | grep -vxF 'run.draf.app.pr.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION' | sort -u)
[ "$actual" = "$allowed" ] || fail "The permissions differ (< missing, > not allowed):"$'\n'"$(diff <(echo "$allowed") <(echo "$actual") | grep '^[<>]')"
cp "$apk" "$STAGING/draf-watch.apk"
grep -E '^(package:|minSdkVersion|sdkVersion|targetSdkVersion)' <<<"$badging"
