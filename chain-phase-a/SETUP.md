# Android dev environment setup

`scripts/setup-android-dev.sh` reproduces the machine setup needed to build
`mobile/android` from a clean checkout. It's idempotent — re-running it
skips anything already installed or exported.

## What it does

1. **Installs JDK 21** (`openjdk-21-jdk`) if not already present.
2. **Installs the Android SDK command-line tools** into `~/Android/Sdk/cmdline-tools/latest`
   if not already there.
3. **Installs SDK components** via `sdkmanager`:
   - `platform-tools`
   - `platforms;android-36` (compileSdk)
   - `build-tools;36.0.0`
   - `ndk;27.1.12297006`
4. **Accepts the SDK licenses** non-interactively.
5. **Exports `JAVA_HOME` and `ANDROID_HOME`** (and adds SDK tools to `PATH`)
   in `~/.bashrc`, appending only lines that aren't already there.
6. **Writes `mobile/android/local.properties`** with `sdk.dir` pointing at
   the SDK, since that file is gitignored (machine-specific) and isn't
   committed to the repo.

## Why JDK 21

Gradle 9.3.1 (this project's wrapper version, see
`mobile/android/gradle/wrapper/gradle-wrapper.properties`) needs JDK 21 to
**run** — that's the JVM the Gradle daemon itself executes on.

That's a separate concern from what bytecode version the *project's own
code* compiles to. The Android/React Native Gradle plugins set the app
module's `sourceCompatibility`/`targetCompatibility` to Java 17, so the
compiled app bytecode targets Java 17 regardless of which JDK Gradle is
running on. Running the build tool on a newer JDK than the code's
compile target is normal and expected — it's not a version conflict, and
downgrading the system JDK to 17 to "match" would only break Gradle
itself.

## Manual verification (already run this session)

- `./gradlew tasks` — read-only, confirms Gradle wiring without building.
  Succeeded (`BUILD SUCCESSFUL`) using JDK 21 and the `ANDROID_HOME`
  pointing at `~/Android/Sdk` (platforms `android-36`, build-tools
  `36.0.0`, NDK `27.1.12297006` all present).
- `mobile/android/local.properties` — did not exist in this checkout
  (correctly gitignored); created with `sdk.dir=$ANDROID_HOME` so the
  build doesn't rely solely on the shell environment variable.
