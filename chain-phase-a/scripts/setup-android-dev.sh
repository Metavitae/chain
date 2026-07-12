#!/usr/bin/env bash
# Reproduces the Android dev environment for Chain's mobile/android build
# from scratch on a fresh Debian/ChromeOS-container machine. Idempotent:
# safe to re-run, skips anything already installed/exported.
set -euo pipefail

ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
CMDLINE_TOOLS_VERSION="11076708" # matches cmdline-tools "latest" as of this setup
COMPILE_SDK="36"
BUILD_TOOLS="36.0.0"
NDK_VERSION="27.1.12297006"
SHELL_RC="$HOME/.bashrc"

echo "==> Installing JDK 21"
# Gradle 9.x (this project's wrapper version) requires JDK 21 to *run*.
# That is independent of what bytecode version the project's own code
# compiles to (see SETUP.md) -- the build tool's runtime JDK and the
# app's compileOptions sourceCompatibility/targetCompatibility are two
# separate settings that don't need to match.
if ! command -v javac >/dev/null 2>&1 || ! javac -version 2>&1 | grep -q "21\."; then
  sudo apt-get update
  sudo apt-get install -y openjdk-21-jdk
else
  echo "    JDK 21 already installed, skipping."
fi

JAVA_HOME_PATH="/usr/lib/jvm/java-21-openjdk-amd64"

echo "==> Installing Android SDK command-line tools"
if [ ! -d "$ANDROID_HOME/cmdline-tools/latest" ]; then
  mkdir -p "$ANDROID_HOME/cmdline-tools"
  TMP_ZIP="$(mktemp -d)/cmdline-tools.zip"
  curl -fsSL -o "$TMP_ZIP" \
    "https://dl.google.com/android/repository/commandlinetools-linux-${CMDLINE_TOOLS_VERSION}_latest.zip"
  unzip -q "$TMP_ZIP" -d "$ANDROID_HOME/cmdline-tools"
  mv "$ANDROID_HOME/cmdline-tools/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest"
  rm -rf "$(dirname "$TMP_ZIP")"
else
  echo "    cmdline-tools already present, skipping download."
fi

SDKMANAGER="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"

echo "==> Installing SDK components (compileSdk $COMPILE_SDK, build-tools $BUILD_TOOLS, NDK $NDK_VERSION)"
JAVA_HOME="$JAVA_HOME_PATH" "$SDKMANAGER" --sdk_root="$ANDROID_HOME" \
  "platform-tools" \
  "platforms;android-${COMPILE_SDK}" \
  "build-tools;${BUILD_TOOLS}" \
  "ndk;${NDK_VERSION}"

echo "==> Accepting SDK licenses"
yes | JAVA_HOME="$JAVA_HOME_PATH" "$SDKMANAGER" --sdk_root="$ANDROID_HOME" --licenses >/dev/null

echo "==> Exporting JAVA_HOME / ANDROID_HOME"
add_export_once() {
  local line="$1"
  grep -qxF "$line" "$SHELL_RC" 2>/dev/null || echo "$line" >> "$SHELL_RC"
}
add_export_once "export JAVA_HOME=\"$JAVA_HOME_PATH\""
add_export_once "export ANDROID_HOME=\"$HOME/Android/Sdk\""
add_export_once "export PATH=\"\$PATH:\$ANDROID_HOME/platform-tools:\$ANDROID_HOME/cmdline-tools/latest/bin\""

echo "==> Writing mobile/android/local.properties"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
echo "sdk.dir=$ANDROID_HOME" > "$REPO_ROOT/mobile/android/local.properties"

echo "==> Done. Run 'source $SHELL_RC' or start a new shell, then:"
echo "    cd mobile/android && ./gradlew tasks"
