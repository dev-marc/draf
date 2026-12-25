# syntax=docker/dockerfile:1
# Toolchain for building the Draf Android APK. Contains no app code and no signing key.
# Versions follow Expo SDK 58 / React Native 0.88.2:
#   react-native/gradle/libs.versions.toml (compileSdk, buildTools, ndkVersion).
# Build tools 36.0.0 and CMake 3.22.1 are the Android Gradle Plugin default, used by library modules.
# When Expo is upgraded, check these again.

FROM eclipse-temurin:17-jdk-jammy@sha256:163b4478e9f04b27dfa6e0c598fe27727b7bf79b75acd2638cff9d264c258735 AS jdk

FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202

ENV LANG=C.UTF-8 \
    JAVA_HOME=/opt/java/openjdk \
    ANDROID_HOME=/opt/android-sdk
ENV PATH=$JAVA_HOME/bin:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH

COPY --from=jdk /opt/java/openjdk /opt/java/openjdk

RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl git unzip \
 && rm -rf /var/lib/apt/lists/*

# Google lists only a SHA-1 for this file, in https://dl.google.com/android/repository/repository2-3.xml.
# The SHA-256 was computed from a download that matched that SHA-1 and size.
ARG CMDLINE_TOOLS=17093898
ARG CMDLINE_TOOLS_SHA256=c71a5ad028f8cd0ed744b0876beb0007f93d082a7ba3e215685bb2b6420da9d3
RUN curl -fsSL -o /tmp/tools.zip "https://dl.google.com/android/repository/commandlinetools-linux-${CMDLINE_TOOLS}_latest.zip" \
 && echo "${CMDLINE_TOOLS_SHA256}  /tmp/tools.zip" | sha256sum -c - \
 && mkdir -p "$ANDROID_HOME/cmdline-tools" \
 && unzip -q /tmp/tools.zip -d "$ANDROID_HOME/cmdline-tools" \
 && mv "$ANDROID_HOME/cmdline-tools/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest" \
 && rm /tmp/tools.zip

ENV BUILD_TOOLS=37.0.0
# The owner accepted Google's Android SDK licences for this image (decision of 2026-12-23).
# sdkmanager runs Google's Android CLI, which reads its default options from .androidrc.
RUN echo '--no-metrics' > /root/.androidrc \
 && yes | sdkmanager --install \
      "platform-tools" \
      "platforms;android-37.0" \
      "build-tools;${BUILD_TOOLS}" \
      "build-tools;36.0.0" \
      "ndk;27.1.12297006" \
      "cmake;3.22.1" \
 && chmod -R a+rX "$ANDROID_HOME" \
 && rm -rf /root/.android /root/.cache

# CRLF is stripped because a Windows checkout may add it.
COPY build.sh sign.sh create-keystore.sh fingerprint.sh check-manifest.mjs sbom.mjs libraries.gradle /usr/local/bin/
RUN sed -i 's/\r$//' /usr/local/bin/*.sh /usr/local/bin/*.mjs && chmod 755 /usr/local/bin/*.sh

# Builds run without root. The SDK stays read-only, so a missing component fails the
# build instead of being downloaded unnoticed each time: add it to the list above.
RUN mkdir -p /cache/npm /cache/gradle /work && chown -R node:node /cache /work
ENV npm_config_cache=/cache/npm \
    GRADLE_USER_HOME=/cache/gradle \
    EXPO_NO_TELEMETRY=1 \
    CI=1
USER node
WORKDIR /work
CMD ["build.sh"]
