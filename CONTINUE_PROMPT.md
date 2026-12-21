# Komore continuation prompt

Paste this prompt into OpenCode from the repository root to continue development:

> Continue Komore from the current repository state. First read `README.md`, `CONTINUE_PROMPT.md`, and run `git status`. This is a React Native TypeScript Android-first project. iOS feature work is out of scope. Preserve existing work and do not rebuild from scratch. Run `npm test -- --runInBand` before changing behavior. Current implemented areas include onboarding/profile persistence, routine logging and analytics, classes/tasks/timetable scheduling, focus timer, local proof flow, and the offline toolkit for local authentication, reminder preferences, blocking settings, and mock calendar sync. The current tests should pass. Next priorities are to improve these offline features, add focused tests, then implement Android-only native integrations when the Android SDK/device are available. Do not install dependencies without asking first because disk space is limited. Never expose or commit secrets. After changes, run tests and summarize files changed and remaining platform limitations.

## Android continuation checklist

1. Verify Java, Android SDK, and `adb`.
2. Configure `android/local.properties` locally (do not commit it).
3. Run `npm install` only if dependencies are missing.
4. Run `npm test -- --runInBand`.
5. Build with `cd android; .\gradlew.bat assembleDebug`.
6. Install only after confirming a device with `adb devices`.
