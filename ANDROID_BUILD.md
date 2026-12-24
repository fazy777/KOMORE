# Android build and focus-block setup

## Build

From the repository root:

```powershell
npm ci
npm test -- --runInBand
npx tsc --noEmit
cd android
.\gradlew.bat assembleDebug
```

The debug APK is written to:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

For a standalone APK with the JavaScript bundle included, build the release variant:

```powershell
cd android
.\gradlew.bat assembleRelease
```

Output:

```text
android/app/build/outputs/apk/release/app-release.apk
```

This project's release build currently uses the development debug signing key and is for local testing only, not Play Store distribution.

`android/local.properties` is machine-specific and ignored by Git. Set its SDK path locally, for example:

```properties
sdk.dir=C:\\Users\\YOUR_USER\\AppData\\Local\\Android\\Sdk
```

## Install and run on a connected Android phone

Enable Developer options and USB debugging, connect and authorize the phone, then:

```powershell
adb devices
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell monkey -p com.komoreapp 1
```

## Enable app blocking

1. Open Komore and go to **Offline Toolkit → Blocking**.
2. Select apps/sites and turn on **Enable during focus**.
3. Follow **Open settings** to Android Accessibility settings.
4. Enable **Komore Focus Blocking** and accept Android's disclosure.
5. Return to Komore. Android requires the user to grant this permission manually.

Rules are stored in the native app's private preferences. The bridge sends selected app labels as known package IDs and domain rules. The focus timer persists a wall-clock deadline, and the accessibility service receives that deadline so leaving Komore doesn't stop blocking or reset the timer. App blocking uses accessibility foreground-window events and navigates away from selected apps. Website blocking only checks accessibility nodes that expose common address-bar resource IDs; browser support varies by browser/version and is not guaranteed. A real physical-device QA run is required before relying on blocking.

Task proof launches Android's installed camera app using the system capture intent; Komore does not request the camera permission itself because the external camera app owns the capture. The resulting photo is saved in app-private cache and its URI is stored locally. Camera capture has not been validated on a physical device.

The focus blocker is a user-configured productivity feature, not a security boundary. Android may delay or suppress activity launches, and a user can disable the accessibility service in system settings.

## Verified in this workspace

- TypeScript: `npx tsc --noEmit`
- Jest: `npm test -- --runInBand`
- Android debug build: `cd android; .\gradlew.bat assembleDebug`

At the time this was written no Android device or emulator was attached, so APK installation and live AccessibilityService behavior were not verified.
