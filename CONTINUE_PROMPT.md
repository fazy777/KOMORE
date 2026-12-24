# Komore continuation prompt

Paste this prompt into OpenCode from the repository root to continue development:

> Continue Komore from the current repository state. First read `README.md`, `CONTINUE_PROMPT.md`, and run `git status`. This is a React Native TypeScript Android-first project. iOS feature work is out of scope. Preserve existing work and do not rebuild from scratch. Run `npm test -- --runInBand` before changing behavior. Current implemented areas include onboarding/profile persistence, routine logging and analytics, classes/tasks/timetable scheduling, a persistent Pomodoro focus timer with animated progress, local proof flow with Android camera capture, and the offline toolkit for local authentication, reminder preferences, Android blocking settings, and mock calendar sync. Android has an AccessibilityService/native bridge; users must explicitly enable Komore Focus Blocking in Android Accessibility settings and select apps. The running focus session is persisted and the blocker receives a native expiry deadline. Camera capture is delegated to the installed Android camera app and saved locally. Tests and TypeScript passed; the release APK is at `android/app/build/outputs/apk/release/app-release.apk`. No device/emulator is attached, so AccessibilityService and camera behavior still require physical-device QA. Continue Android-first; do not implement iOS. Keep dependencies unchanged unless needed. Never expose or commit secrets. After changes, run tests and summarize files changed and remaining platform limitations.

## Android continuation checklist

1. Verify Java, Android SDK, and `adb`.
2. Configure `android/local.properties` locally (do not commit it).
3. Run `npm install` only if dependencies are missing.
4. Run `npm test -- --runInBand`.
5. Build with `cd android; .\gradlew.bat assembleDebug`.
6. Install only after confirming a device with `adb devices`.
