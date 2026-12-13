# StarkStudy

An offline-first mobile flashcard and spaced-repetition app built with **Expo**, **React Native**, and **TypeScript**, featuring a serverless one-tap remote deck sync.

## Background

A few years ago, I spent time preparing for general-studies exams and accumulated a sprawling folder of old revision materials—scattered HTML flashcard exports, CSV decks, quote banks, and topic summaries. Long after closing that chapter, I stumbled across the archived files and decided to turn them into a focused mobile engineering project rather than letting the archive gather dust.

**StarkStudy** is the result: a clean, zero-backend spaced-repetition app designed around fast recall, nested topic trees, and a simple GitHub-hosted JSON sync mechanism so decks can be archived, shared, or extended without standing up a server.

## Features

- **SM-2 Spaced Repetition**: Four-grade recall scheduling (`Again`, `Hard`, `Good`, `Easy`) with adaptive ease factors, daily new-card caps, and in-session re-queuing of lapsed cards.
- **Nested Subject & Folder Tree**: Unlimited folder nesting across five top-level decks (`GS1`, `GS2`, `GS3`, `GS4`, `Essay`) with per-folder due counts, mastery bars, and quick subtopic navigation.
- **One-Tap Deck Sync**: Pulls versioned deck updates directly from a remote JSON URL (defaulting to this repository's `content/pack.json`). Merges new and updated cards non-destructively—local review schedules, streaks, stars, custom cards, and local edits are always preserved.
- **Full-Text Search & Filtering**: Instantly search across folder names, card questions, answers, and tags, with subject filter chips.
- **Focused Study Tools**:
  - Tap anywhere on a card to flip
  - Star/bookmark high-yield cards and drill starred or weak cards
  - Instant **Undo** during sessions
  - Practice/cram mode for any folder or subject even when nothing is scheduled
  - Add individual cards, bulk-paste (`Q:`/`A:` or `question | answer`), or create/rename/delete folders
- **Dual Themes**: Switch between **Midnight Dark** and **Warm Paper Light** modes anytime.
- **Offline-First Storage**: Persists locally via `expo-file-system` on Android/iOS and `localStorage` on web—no accounts, no tracking, no required server.

## Tech Stack

- **Framework**: Expo SDK 58 + React Native + Expo Router
- **Language**: TypeScript (strict mode)
- **Icons**: `@expo/vector-icons` (Ionicons)
- **Scheduling**: Custom SM-2 engine (`src/data/scheduler.ts`)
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

## Updating or Customizing the Deck

The compiled flashcard archive lives in [`content/pack.json`](./content/pack.json) (and is also bundled into [`src/content/pack.json`](./src/content/pack.json) for offline first launch).

To publish new or updated decks:

1. Add or update source deck files (or drop JSON decks into `content/incoming/`).
2. Rebuild the versioned pack:
   ```bash
   npm run build-pack
   ```
3. Push the updated `content/pack.json` to GitHub.
4. In the app, tap **Sync** on the home screen (or **Check & sync updates** in **Progress**) to pull the latest version automatically.

You can also point the app at any custom JSON pack URL from **Progress → Study material sync → Source**.

## License

MIT
