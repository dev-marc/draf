#!/bin/bash
# Builds the release APK from /src (read-only) and writes it to /staging.
# This container never gets the signing key: npm and Gradle run third-party code.
set -euo pipefail

[ -f /src/package-lock.json ] || { echo "ERROR: package-lock.json is missing in the app folder." >&2; exit 1; }

echo "== Copying sources"
mkdir -p /work/app
cd /work/app
tar -C /src --exclude=./node_modules --exclude=./android --exclude=./ios --exclude=./.expo --exclude=./.git -cf - . | tar -xf -

echo "== npm ci"
npm ci --no-audit --no-fund

echo "== expo prebuild"
npx --no-install expo prebuild --platform android --clean --no-install

echo "== Gradle release build (arm64-v8a)"
cd android
sh ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a \
  --no-daemon --build-cache --console=plain

shopt -s nullglob
apks=(app/build/outputs/apk/release/*.apk)
[ "${#apks[@]}" -eq 1 ] || { echo "ERROR: expected one release APK, found ${#apks[@]}: ${apks[*]}" >&2; exit 1; }
cp "${apks[0]}" /staging/app-release.apk
