#!/bin/bash
# Builds the release APK and the app bundle for Google Play (AAB) from /src (read-only). Writes them to /staging,
# with their list of packages (SBOM).
# DRAF_VERSION, DRAF_BUILD and, for a pull request, DRAF_PR end up in the app.
# This container never gets the signing key: npm and Gradle run third-party code.
set -euo pipefail

[[ "${DRAF_VERSION:-}" =~ ^(local|[0-9]+\.[0-9]+\.[0-9]+)$ ]] || { echo "ERROR: DRAF_VERSION is not a version." >&2; exit 1; }
[[ "${DRAF_BUILD:-}" =~ ^[1-9][0-9]*$ ]] || { echo "ERROR: DRAF_BUILD is not a build number." >&2; exit 1; }
[[ "${DRAF_PR:-}" =~ ^([1-9][0-9]*)?$ ]] || { echo "ERROR: DRAF_PR is not a pull request number." >&2; exit 1; }
[ -f /src/package-lock.json ] || { echo "ERROR: package-lock.json is missing in the app folder." >&2; exit 1; }

echo "== Copying sources"
mkdir -p /work/app
cd /work/app
tar -C /src --exclude=./node_modules --exclude=./android --exclude=./ios --exclude=./.expo --exclude=./.git -cf - . | tar -xf -

echo "== Version $DRAF_VERSION, build $DRAF_BUILD${DRAF_PR:+, pull request $DRAF_PR}"
cat > src/version.ts <<TS
export const VERSION: string = '$DRAF_VERSION';
export const BUILD: number = $DRAF_BUILD;
export const PULL_REQUEST: number | null = ${DRAF_PR:-null};
TS

echo "== npm ci"
npm ci --no-audit --no-fund

echo "== expo prebuild"
npx --no-install expo prebuild --platform android --clean --no-install

echo "== Gradle release build (arm64-v8a)"
cd android
export LIBRARIES=/work/libraries.txt
sh ./gradlew :app:assembleRelease :app:bundleRelease :app:listLibraries --init-script /usr/local/bin/libraries.gradle \
  -PreactNativeArchitectures=arm64-v8a \
  --no-daemon --build-cache --console=plain

shopt -s nullglob
apks=(app/build/outputs/apk/release/*.apk)
[ "${#apks[@]}" -eq 1 ] || { echo "ERROR: expected one release APK, found ${#apks[@]}: ${apks[*]}" >&2; exit 1; }
cp "${apks[0]}" /staging/app-release.apk
bundles=(app/build/outputs/bundle/release/*.aab)
[ "${#bundles[@]}" -eq 1 ] || { echo "ERROR: expected one release AAB, found ${#bundles[@]}: ${bundles[*]}" >&2; exit 1; }
cp "${bundles[0]}" /staging/app-release.aab

echo "== SBOM"
node /usr/local/bin/sbom.mjs /src/package-lock.json "$LIBRARIES" "$DRAF_VERSION" > /staging/sbom.cdx.json
