# syntax=docker/dockerfile:1
# Toolchain for building the Draf Android APK. Contains no app code and no signing key.
# Only for building on a PC: GitHub installs the same tools on its own machine, with .github/actions/android-tools.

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

ENV BUILD_TOOLS=37.0.0
# CRLF is stripped because a Windows checkout may add it.
COPY install-sdk.sh /tmp/
RUN sed -i 's/\r$//' /tmp/install-sdk.sh && bash /tmp/install-sdk.sh build \
 && chmod -R a+rX "$ANDROID_HOME" \
 && rm -rf /root/.android /root/.cache /tmp/install-sdk.sh

COPY build.sh build-watch.sh watch.sh sign.sh create-keystore.sh fingerprint.sh check-manifest.mjs sbom.mjs libraries.gradle /usr/local/bin/
RUN sed -i 's/\r$//' /usr/local/bin/*.sh /usr/local/bin/*.mjs && chmod 755 /usr/local/bin/*.sh

# Builds run without root. The SDK stays read-only, so a missing component fails the
# build instead of being downloaded unnoticed each time: add it to install-sdk.sh.
RUN mkdir -p /cache/npm /cache/gradle /cache/adb /work && chown -R node:node /cache /work
ENV npm_config_cache=/cache/npm \
    GRADLE_USER_HOME=/cache/gradle \
    EXPO_NO_TELEMETRY=1 \
    CI=1
USER node
WORKDIR /work
CMD ["build.sh"]
