# Privacy Policy for JoyDict — AI Dictionary & Translator

Last updated: January 2, 2027

JoyDict ("the extension") is committed to protecting your privacy. JoyDict requires no user account, stores all vocabulary and settings locally on your device, and collects no analytics, telemetry, or advertising data.

## 1. What Data the Extension Handles

JoyDict processes only the data required to provide its language-learning features:

- **Selected text and context:** Words, phrases, or short surrounding sentences that you explicitly highlight or look up on webpages.
- **YouTube subtitle cues:** Caption lines from YouTube videos you actively watch when you enable JoyDict's bilingual subtitle or learning features.
- **Saved vocabulary and preferences:** Words you choose to save to your vocabulary notebook (including optional example sentence, source webpage URL/title, notes, and spaced-repetition review progress), as well as your display and language settings.
- **Optional AI API credentials:** If you choose to enable AI explanations (Bring Your Own Key), your configured AI provider URL, model name, and API key.

JoyDict does **not** collect your browsing history, personal identity information, financial data, health data, location, or background webpage content.

## 2. How Data Is Stored

All settings, saved vocabulary items, flashcard review states, and optional AI API keys are stored **locally on your device** using Chrome's local extension storage (`chrome.storage.local`) and temporary session storage (`chrome.storage.session`). JoyDict does not use `chrome.storage.sync` and does not upload your vocabulary or settings to any developer server.

## 3. Dictionary & Third-Party Services

When you actively trigger a lookup, translation, audio pronunciation, or AI explanation, your browser sends only the relevant word, selected text, or subtitle line to the corresponding service:

- **JoyDict Dictionary API (`api.joydict.com`):** A stateless, read-only edge dictionary service powered by open lexical datasets (Wiktionary/Kaikki, Open English WordNet, Tatoeba, CEFR/JLPT/HSK/TOPIK) and cached community slang. It receives **only** the individual word/short term you look up and your preferred target language — never your browsing history, webpage URL, surrounding context sentences, user identity, or cookies.
- **Wikimedia Commons (`upload.wikimedia.org`):** Used only when you play a dictionary audio pronunciation clip.
- **Google Translate (`translate.googleapis.com`):** Used for instant translations, subtitle translation, and text-to-speech pronunciation directly from your browser. ([Google Privacy Policy](https://policies.google.com/privacy))
- **Datamuse API (`api.datamuse.com`) & Urban Dictionary API (`api.urbandictionary.com`):** Used only as graceful client-side fallbacks if the JoyDict Dictionary API is unavailable.
- **User-configured AI Provider (optional):** Only used if you enter your own API key and request an AI explanation. Supported providers include OpenAI (`api.openai.com`), Google Gemini (`generativelanguage.googleapis.com`), OpenRouter (`openrouter.ai`), DeepSeek (`api.deepseek.com`), Groq (`api.groq.com`), a local server (`localhost` / `127.0.0.1`), or a custom endpoint you explicitly authorize. Your AI key and prompts are sent directly from your browser to your chosen provider and never pass through JoyDict's dictionary API.

## 4. Data Sharing and Sale

- JoyDict **never sells** user data to third parties.
- JoyDict **never shares** user data for advertising, profiling, or creditworthiness purposes.
- JoyDict does not include third-party trackers, cookies, or analytics scripts.

## 5. Data Retention and Deletion

Your saved vocabulary, settings, and optional API key remain solely on your device until you modify or delete them:

- You can edit or delete individual vocabulary items in the JoyDict Side Panel at any time.
- You can clear your API key or reset settings on the JoyDict Options page.
- Uninstalling the extension from Chrome permanently removes all locally stored extension data.

## 6. Changes to This Policy

If JoyDict's data handling practices change in a future release, this policy will be updated with a new "Last updated" date and published alongside the release notes.

## 7. Contact

If you have questions or concerns about this Privacy Policy, please contact:

- Email: hobi2908@gmail.com
- GitHub Issues: https://github.com/bihv/joydict/issues
