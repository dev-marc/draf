#!/bin/bash
# Installs the Android SDK in $ANDROID_HOME, for the image on a PC and for GitHub's machines.
#   install-sdk.sh build  everything for building the app
#   install-sdk.sh sign   only what sign.sh needs
# Versions follow Expo SDK 58 / React Native 0.88.2:
#   react-native/gradle/libs.versions.toml (compileSdk, buildTools, ndkVersion).
# Build tools 36.0.0 and CMake 3.22.1 are the Android Gradle Plugin default, used by library modules.
# When Expo is upgraded, check these again.
set -euo pipefail
: "${ANDROID_HOME:?}" "${BUILD_TOOLS:?}"

packages=("build-tools;$BUILD_TOOLS")
case "${1:-}" in
  build) packages+=("platform-tools" "platforms;android-37.0" "build-tools;36.0.0" "ndk;27.1.12297006" "cmake;3.22.1") ;;
  sign) ;;
  *) echo "Use: install-sdk.sh build or sign." >&2; exit 2 ;;
esac

# Google lists only a SHA-1 for this file, in https://dl.google.com/android/repository/repository2-3.xml.
# The SHA-256 was computed from a download that matched that SHA-1 and size.
tools=17093898
checksum=c71a5ad028f8cd0ed744b0876beb0007f93d082a7ba3e215685bb2b6420da9d3
folder=$(mktemp -d)
trap 'rm -rf "$folder"' EXIT
curl -fsSL --retry 3 -o "$folder/tools.zip" "https://dl.google.com/android/repository/commandlinetools-linux-${tools}_latest.zip"
echo "$checksum  $folder/tools.zip" | sha256sum --check --strict -
mkdir -p "$ANDROID_HOME/cmdline-tools"
unzip -q "$folder/tools.zip" -d "$ANDROID_HOME/cmdline-tools"
mv "$ANDROID_HOME/cmdline-tools/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest"

# The owner accepted Google's Android SDK licences for these builds (decision of 2026-12-23).
# sdkmanager runs Google's Android CLI, which reads its default options from .androidrc.
echo '--no-metrics' > "$HOME/.androidrc"
# "yes" always ends with an error when sdkmanager stops reading.
(yes || true) | "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" --install "${packages[@]}"
[ -x "$ANDROID_HOME/build-tools/$BUILD_TOOLS/aapt2" ] || { echo "ERROR: the build tools are missing." >&2; exit 1; }
