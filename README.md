<div align="center">

<img src="public/icons/icon-128.png" alt="JoyDict logo" width="88" height="88" />

# JoyDict

**Instant dictionary lookup, bilingual YouTube subtitles, BYOK AI insights, and spaced-repetition flashcards — right inside Chrome.**

[![Version](https://img.shields.io/badge/version-1.1.0-007AFF?style=flat-square)](https://github.com/bihv/joydict/releases)
[![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-34C759?style=flat-square)](public/manifest.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square)](tsconfig.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-5856D6?style=flat-square)](LICENSE)

[Website](https://joydict.com) · [Privacy Policy](PRIVACY.md) · [Report Bug](https://github.com/bihv/joydict/issues) · [Feature Request](https://github.com/bihv/joydict/issues)

</div>

---

JoyDict turns everyday reading and YouTube watching into a calm, distraction-free language-learning workflow. Highlight any word or phrase on any webpage to see translations, structured definitions, proficiency tags, natural pronunciation, and optional context-aware AI breakdowns — then save cards straight to a local SM-2 flashcard notebook in Chrome's Side Panel.

<p align="center">
  <img src="store-assets/screenshot-1-lookup.png" alt="Instant lookup and dictionary popover on any webpage" width="49%" />
  <img src="store-assets/screenshot-2-ai-insights.png" alt="Context-aware BYOK AI explanations" width="49%" />
  <br />
  <img src="store-assets/screenshot-3-youtube.png" alt="YouTube bilingual subtitles, transcript, shadowing, and quiz studio" width="49%" />
  <img src="store-assets/screenshot-4-sidepanel.png" alt="Spaced-repetition vocabulary notebook in Chrome Side Panel" width="49%" />
</p>

## Features

- **Instant Lookup & Rich Dictionary** — Highlight text or double-click a word on any webpage to open a Shadow DOM-isolated floating popover with translations, IPA phonetics, proficiency badges (`CEFR`, `JLPT`, `HSK`, `TOPIK`), part-of-speech definitions, examples, synonyms, word families, and slang.
- **Natural Audio Pronunciation** — One-click pronunciation playback powered by Wikimedia Commons audio with automatic TTS fallback.
- **Context-Aware AI Insights (BYOK)** — Stream structured contextual breakdowns (meaning in context, tone/register, idioms, grammar, key vocabulary extraction, and simpler/same/advanced alternatives) directly from your own cloud or local AI provider.
- **YouTube Bilingual Learning Studio** — Watch YouTube with draggable dual subtitles, clickable caption words, hover-to-pause, synced interactive transcript, listening fill-in-the-blank quizzes, and shadowing practice with live speech comparison.
- **Spaced-Repetition Vocabulary Notebook** — Save words with their original sentence context and source link (including timestamped YouTube URLs), review flashcards with the **SM-2** algorithm in Chrome's Side Panel (`Alt+Shift+O`), and import/export via JSON or CSV.
- **Bilingual UI & Adaptive Theme** — Full English and Vietnamese interface, 8 target languages (`vi`, `en`, `ja`, `ko`, `zh`, `fr`, `de`, `es`), and automatic Light/Dark mode.

> [!NOTE]
> **No account or API key required.** Instant lookup, translation, definitions, audio pronunciation, YouTube dual subtitles, and the flashcard notebook all work out of the box. AI explanations are completely optional (Bring Your Own Key).

## Installation

### From Source (Developer Mode)

**Prerequisites:** [Node.js](https://nodejs.org/) 20+ and [pnpm](https://pnpm.io/) 10+.

```bash
git clone https://github.com/bihv/joydict.git
cd joydict
pnpm install
pnpm build
```

Then load the built extension in Chrome (or any Chromium-based browser such as Edge, Brave, or Arc):

1. Open `chrome://extensions`.
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select the generated `dist/` directory.

## Usage

### Everyday Browsing

- **Highlight text** on any webpage to reveal the quick lookup trigger (or switch to instant auto-popup / double-click word lookup in Settings).
- **Right-click** any selection and choose **Look up with JoyDict**, or open the Side Panel anytime with `Alt+Shift+O` (customizable at `chrome://extensions/shortcuts`).
- Click the **star** icon on any lookup card to save the word with its surrounding sentence and source URL to your notebook.

### YouTube Keyboard Shortcuts

When watching a YouTube video with captions enabled:

| Key | Action |
| --- | --- |
| `A` | Jump to previous subtitle cue |
| `D` | Jump to next subtitle cue |
| `S` | Repeat current subtitle cue |
| `W` | Toggle or temporarily reveal secondary translation |
| `Q` | Toggle auto-pause at the end of each cue |

### Optional AI Configuration (BYOK)

Open **JoyDict Settings → AI Provider** to connect any OpenAI-compatible API. Your API key is stored locally in `chrome.storage.local` and requests go directly from your browser to your chosen provider.

| Provider Preset | Default Endpoint | Default Model | API Key |
| --- | --- | --- | --- |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` | Required |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-2.5-flash` | Required |
| OpenRouter | `https://openrouter.ai/api/v1` | `openai/gpt-4o-mini` | Required |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` | Required |
| Groq | `https://api.groq.com/openai/v1` | `llama-3.3-70b-versatile` | Required |
| Ollama (Local) | `http://localhost:11434/v1` | `llama3.2` | Optional |
| Custom Endpoint | User-defined OpenAI-compatible URL | User-defined | Optional / Required |

> [!TIP]
> For fully offline AI explanations, run [Ollama](https://ollama.com/) locally and choose the **Ollama (Local)** preset — no external API key needed.

## Architecture & Project Structure

JoyDict is built with **React 18**, **TypeScript**, **Tailwind CSS**, and a 3-pass **Vite** build (`scripts/build.mjs`) tailored for Manifest V3:

1. **Extension Pages & Service Worker** — Bundles `popup.html`, `sidepanel.html`, `options.html`, and `src/background/index.ts`.
2. **Isolated Content Script (`content.js`)** — Self-contained IIFE mounting into a Shadow DOM with a custom PostCSS `rem → px` transform so host page typography never distorts the popover or subtitle UI.
3. **MAIN-World YouTube Bridge (`youtube-main.js`)** — Lightweight `document_start` script on `youtube.com` that captures caption track metadata for interactive subtitles.

```text
├── public/
│   ├── manifest.json          # Chrome Extension Manifest V3
│   ├── icons/                 # Generated 16, 48, 128px squircle icons
│   └── _locales/              # Chrome extension i18n (en, vi)
├── scripts/
│   ├── build.mjs              # 3-pass Vite build + Shadow DOM rem-to-px pipeline
│   └── generate-icons.mjs     # Procedural PNG icon generator
├── src/
│   ├── background/            # Service worker: dictionary API, translation, TTS, AI SSE streaming
│   ├── content/               # Floating lookup popover, selection trigger, AI insights window
│   │   └── video/             # YouTube dual subtitles, transcript, shadowing, quiz engine
│   ├── options/               # Full-page Settings UI (General, Lookup, Subtitles, AI, Integrations)
│   ├── popup/                 # Toolbar quick lookup & controls
│   ├── sidepanel/             # SM-2 flashcard review & searchable vocabulary notebook
│   ├── shared/                # Types, constants, storage, i18n, SM-2 SRS, streaming parsers
│   └── styles/                # Tailwind CSS & Shadow DOM styles
└── store-assets/              # Screenshots and promotional graphics
```

## Development

```bash
# Watch mode with sourcemaps (rebuilds into dist/ on change)
pnpm dev

# Type-check without emitting
pnpm typecheck

# Production build (regenerates icons, type-checks, bundles dist/)
pnpm build

# Regenerate extension icons only
pnpm icons
```

### Pointing to a Custom Dictionary API

By default, JoyDict queries the stateless dictionary API at `https://api.joydict.com` (with automatic fallbacks to Google Translate, Datamuse, and Urban Dictionary). To test against a self-hosted or local dictionary server, override `JOYDICT_DICT_API_URL` at build time:

```bash
JOYDICT_DICT_API_URL=http://localhost:8787 pnpm build
```

## Privacy

JoyDict is built privacy-first:

- **100% local storage** — Vocabulary cards, SRS schedules, preferences, and optional API keys stay on your device via `chrome.storage.local` (no `chrome.storage.sync`, no user accounts).
- **Zero tracking** — No analytics, telemetry, cookies, or advertising scripts.
- **Minimal on-demand requests** — Only the word or text you actively look up, translate, or explain is sent to the corresponding service.

See [PRIVACY.md](PRIVACY.md) for the complete privacy policy.
