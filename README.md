# StarkStudy

An offline-first mobile flashcard and spaced-repetition app built with **Expo**, **React Native**, and **TypeScript**, featuring a serverless one-tap remote deck sync.

## Background

A few years ago, I spent time preparing for general-studies exams and accumulated a sprawling folder of old revision materials—scattered HTML flashcard exports, CSV decks, quote banks, and topic summaries. Long after closing that chapter, I stumbled across the archived files and decided to turn them into a focused mobile engineering project rather than letting the archive gather dust.

**StarkStudy** is the result: a clean, zero-backend spaced-repetition app designed around fast recall, nested topic trees, and a simple GitHub-hosted JSON sync mechanism so decks can be archived, shared, or extended without standing up a server.

## Features

**Memory**
- **FSRS-6 scheduling**: every card has a stability and a difficulty, and comes back when its chance of recall reaches your target (90% by default). Progress saved by the older SM-2 version is converted on first launch.
- **Exam-aware**: set your Prelims and Mains dates and no card is scheduled past the next one. New cards can be paced to finish a month early.
- **Recall before reveal**: say how sure you are, then check. Insights shows how often "I know it" was true.
- **Point checklists**: list answers become tickable points, and the grade is suggested from the share you recalled.
- **Memory hooks**: write your own cue for a card. Cards missed four times or more ask for one.

**Sessions**
- **Study all / Shuffle all** at every level: whole subject, topic or subtopic.
- **Custom sessions**: choose cards (due, all, new, weak, fading, past questions, starred), order (shuffle, mixed topics, most forgotten first, in order), paper (Prelims or Mains) and size.
- **Practice only** mode that leaves the schedule alone, exact **undo**, and **resume** for unfinished runs.

**Exam practice**
- **Prelims sprint**: timed four-option papers at 72 seconds a question, +2 and −0.67, with advice on what to attempt. Uses real past questions where the deck has their options; other questions are built from cards in the same topic.
- **Mains answer writing**: 7 or 11 minute timer, then score your answer against the model points.

**Coach**
- A daily plan, one piece of advice, a review forecast, the shakiest topics, and measured retention against your target.
- **Focus folders** that supply each day's new cards first.

**No-nonsense mode** (Android build only)
- Full screen, with Do Not Disturb letting nothing through while the app is open: no calls, messages, banners or alarms. Turn it on in Settings and allow Do Not Disturb access once.
- Your own Do Not Disturb setup returns when you leave the app. It needs the APK, because the native code in `modules/no-nonsense` is not part of Expo Go.

**Library and data**
- Answers drafted by AI (all of Geography) are labelled on the card until you mark them checked; **Practice → AI answers to check** lists them.
- Unlimited nested folders, full-text search, single or bulk card entry.
- One-tap deck sync from a JSON URL. Your progress, stars, hooks and edits are never overwritten.
- Offline, no account. Backup and restore to a file from Settings.
- Two themes: Slate (dark) and Paper (light).

## Tech Stack

- **Framework**: Expo SDK 58 + React Native + Expo Router
- **Language**: TypeScript (strict mode)
- **Icons**: `@expo/vector-icons` (Ionicons)
- **Scheduling**: FSRS-6 (`src/data/scheduler.ts`)
- **Sync**: Non-destructive JSON pack merger (`src/data/sync.ts`)

## Getting Started

```bash
npm install
npm start
```

Run on a specific platform:

```bash
npm run android   # Android emulator or device via Expo Go
npm run web       # Local web preview
```

Check a change:

```bash
npm test           # Scheduler, sessions, coach and question logic
npm run typecheck
```

## Ubuntu App

`desktop/` wraps the web build in a small GTK app with a **Lock me in** button. A locked session runs StarkStudy alone on its own virtual terminal, inside the [cage](https://github.com/cage-kiosk/cage) kiosk compositor, for 25 to 180 minutes. Your desktop keeps running, out of reach, until the time is up or you type the sentence to leave early.

```bash
npm ci
npx expo export -p web --output-dir dist/web
desktop/build-deb.sh
sudo apt install ./dist/starkstudy_1.0.0_all.deb
```

It needs Ubuntu with systemd. Remove it with `sudo apt remove starkstudy`. Restarting the computer always ends a locked session.

## Rebuilding from a Clean Checkout

The repository holds source only. Everything below is generated, ignored by git, and safe to delete to free disk space (`node_modules/` alone is over 500 MB).

| Path | What it is | How to rebuild |
|---|---|---|
| `node_modules/` | Dependencies, at the versions in `package-lock.json` | `npm ci` |
| `.expo/`, `expo-env.d.ts` | Expo cache and generated types | `npm start` |
| `dist/` | Static web build | `npx expo export -p web` |
| `android/` | Native Android project, generated from `app.json` | `npx expo prebuild -p android` |

You need Node.js 22. Run `npm ci` first, because every other step depends on it:

```bash
npm ci
npm test
npm run typecheck
npm start
```

`content/pack.json` and `src/content/pack.json` are committed, so you only need `npm run build-pack` after changing a deck.

### Android APK

The easiest way is to let GitHub build it, with no Android tools on your machine. Push a version tag that has not been used yet and the APK is attached to the matching release:

```bash
git tag v1.2.0
git push origin v1.2.0
```

You can also run the **Android APK** workflow by hand from the Actions tab.

To build locally you need Java 21 and the Android SDK, with `ANDROID_HOME` set. The build downloads several GB of Gradle and NDK files:

```bash
npm ci
npx expo prebuild -p android --no-install
cd android
NODE_ENV=production ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

The APK is written to `android/app/build/outputs/apk/release/app-release.apk`.

### Free the space again

Run this from the project folder:

```bash
rm -rf node_modules dist .expo android expo-env.d.ts
```

## Updating or Customizing the Deck

The compiled flashcard archive lives in [`content/pack.json`](./content/pack.json) (and is also bundled into [`src/content/pack.json`](./src/content/pack.json) for offline first launch).

To publish new or updated decks:

1. Add or update source deck files (or drop JSON decks into `content/incoming/`).
   Answers for cards that have none can go in `content/drafts/*.txt`; they are tagged as AI-written.
2. Rebuild the versioned pack:
   ```bash
   npm run build-pack
   ```
3. Push the updated `content/pack.json` to GitHub.
4. In the app, tap **Sync** on the home screen (or **Sync now** in **Settings**) to pull the latest version automatically.

You can also point the app at any custom JSON pack URL from **Settings → Study material → Change source**.

## License

MIT
