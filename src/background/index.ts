import { t } from '../shared/i18n';
import { getSettings, isAIConfigured } from '../shared/storage';
import type {
  AIStreamRequest,
  AIConfig,
  TargetLanguage,
  UILanguage,
  WordExtraKind,
} from '../shared/types';
import { performFastLookup } from './lookup';
import { streamAIExplanation, testAIConnection } from './openai';
import { translateSubtitleBatch } from './translators/google';
import { fetchAudioAsDataUrl, synthesizeGoogleTts } from './tts';
import { fetchFallbackSynonyms, fetchSlangEntries, fetchWordFamily } from './wordExtras';

const CM_LOOKUP_ID = 'joydict-lookup';
const CM_OPEN_PANEL_ID = 'joydict-open-panel';

async function setupContextMenus(lang?: UILanguage): Promise<void> {
  try {
    const settings = lang ? { uiLang: lang } : await getSettings();
    const uiLang = settings.uiLang;

    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create({
      id: CM_LOOKUP_ID,
      title: t(uiLang, 'cmLookup'),
      contexts: ['selection'],
    });
    chrome.contextMenus.create({
      id: CM_OPEN_PANEL_ID,
      title: t(uiLang, 'cmOpenPanel'),
      contexts: ['page', 'selection'],
    });
  } catch (err) {
    console.warn('JoyDict: failed to set up context menus', err);
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void setupContextMenus();
});

chrome.runtime.onStartup.addListener(() => {
  void setupContextMenus();
});

// Keep context menu language synced when user changes UI language
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.joydict_settings) {
    const oldLang = changes.joydict_settings.oldValue?.uiLang;
    const newLang = changes.joydict_settings.newValue?.uiLang;
    if (newLang && newLang !== oldLang) {
      void setupContextMenus(newLang as UILanguage);
    }
  }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab) return;

  if (info.menuItemId === CM_OPEN_PANEL_ID) {
    if (tab.windowId !== undefined) {
      try {
        await chrome.sidePanel.open({ windowId: tab.windowId });
      } catch {
        await chrome.tabs.create({ url: chrome.runtime.getURL('sidepanel.html') });
      }
    }
    return;
  }

  if (info.menuItemId === CM_LOOKUP_ID && info.selectionText && tab.id !== undefined) {
    try {
      await chrome.tabs.sendMessage(tab.id, {
        type: 'JOYDICT_CONTEXT_LOOKUP',
        text: info.selectionText.trim(),
      });
    } catch {
      // Fallback if page blocks content scripts (e.g., Chrome Web Store / PDF).
      // Because `await sendMessage` consumes the user gesture, `sidePanel.open` may reject;
      // fall back cleanly to opening the sidepanel page in a tab.
      try {
        if (tab.windowId !== undefined) {
          await chrome.sidePanel.open({ windowId: tab.windowId });
          return;
        }
      } catch {
        // ignore and open tab fallback below
      }
      await chrome.tabs.create({ url: chrome.runtime.getURL('sidepanel.html') });
    }
  }
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command === 'open-side-panel') {
    if (tab?.windowId !== undefined) {
      await chrome.sidePanel.open({ windowId: tab.windowId });
      return;
    }
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (activeTab?.windowId !== undefined) {
      await chrome.sidePanel.open({ windowId: activeTab.windowId });
    }
  }
});

// Request/response message router
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') return;

  if (message.type === 'JOYDICT_FAST_LOOKUP') {
    (async () => {
      try {
        const settings = await getSettings();
        const targetLang = (message.targetLang as TargetLanguage) || settings.targetLang;
        const result = await performFastLookup(
          String(message.text ?? ''),
          targetLang,
          settings.translationProvider,
        );
        sendResponse({ ok: true, data: result });
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Lookup error',
        });
      }
    })();
    return true;
  }

  if (message.type === 'JOYDICT_TRANSLATE_SUBTITLES') {
    (async () => {
      try {
        const settings = await getSettings();
        const texts = Array.isArray(message.texts)
          ? message.texts.map((item: unknown) => String(item ?? ''))
          : [];
        const targetLang = (message.targetLang as TargetLanguage) || settings.targetLang;
        const sourceLang = typeof message.sourceLang === 'string' && message.sourceLang.trim()
          ? message.sourceLang.trim()
          : 'auto';
        const translations = await translateSubtitleBatch(texts, targetLang, sourceLang);
        sendResponse({ ok: true, translations });
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Subtitle translation error',
        });
      }
    })();
    return true;
  }

  if (message.type === 'JOYDICT_WORD_EXTRAS') {
    (async () => {
      try {
        const settings = await getSettings();
        const kind = message.kind as WordExtraKind;
        const word = String(message.text ?? '').trim();
        const targetLang = (message.targetLang as TargetLanguage) || settings.targetLang;

        if (kind === 'slang') {
          const data = await fetchSlangEntries(word);
          sendResponse({ ok: true, data });
          return;
        }
        if (kind === 'family') {
          const data = await fetchWordFamily(word, targetLang);
          sendResponse({ ok: true, data });
          return;
        }
        if (kind === 'synonyms') {
          const data = await fetchFallbackSynonyms(word, targetLang);
          sendResponse({ ok: true, data });
          return;
        }
        sendResponse({ ok: false, error: 'Unsupported extra lookup kind' });
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Extra lookup error',
        });
      }
    })();
    return true;
  }

  if (message.type === 'JOYDICT_TEST_AI') {
    (async () => {
      try {
        const config = message.config as AIConfig | undefined;
        if (!config || typeof config !== 'object') {
          sendResponse({ ok: false, error: 'Missing AI configuration' });
          return;
        }
        const result = await testAIConnection(config);
        sendResponse(result);
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Connection test error',
        });
      }
    })();
    return true;
  }

  if (message.type === 'JOYDICT_FETCH_AUDIO') {
    (async () => {
      try {
        const dataUrl = await fetchAudioAsDataUrl(String(message.url ?? ''));
        sendResponse(dataUrl ? { ok: true, dataUrl } : { ok: false });
      } catch {
        sendResponse({ ok: false });
      }
    })();
    return true;
  }

  if (message.type === 'JOYDICT_TTS') {
    (async () => {
      try {
        const res = await synthesizeGoogleTts(
          String(message.text ?? ''),
          typeof message.lang === 'string' ? message.lang : undefined,
        );
        sendResponse(
          res ? { ok: true, audioDataUrls: res.audioDataUrls, lang: res.lang } : { ok: false },
        );
      } catch {
        sendResponse({ ok: false });
      }
    })();
    return true;
  }

  if (message.type === 'JOYDICT_OPEN_SETTINGS') {
    (async () => {
      try {
        await chrome.runtime.openOptionsPage();
      } catch {
        await chrome.tabs.create({ url: chrome.runtime.getURL('options.html') });
      }
      sendResponse({ ok: true });
    })();
    return true;
  }
});

// Long-lived port for real-time AI SSE streaming
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'joydict-ai-stream') return;

  let activeController: AbortController | null = null;
  let disconnected = false;

  const safePost = (payload: unknown) => {
    if (disconnected) return;
    try {
      port.postMessage(payload);
    } catch {
      disconnected = true;
      activeController?.abort();
    }
  };

  port.onDisconnect.addListener(() => {
    disconnected = true;
    activeController?.abort();
  });

  port.onMessage.addListener(async (msg: AIStreamRequest) => {
    if (msg?.type !== 'AI_EXPLAIN') return;

    activeController?.abort();
    const controller = new AbortController();
    activeController = controller;

    try {
      const settings = await getSettings();
      if (!isAIConfigured(settings)) {
        safePost({ type: 'ERROR', code: 'NO_KEY', error: 'AI key not configured' });
        return;
      }

      const fullText = await streamAIExplanation({
        config: settings.ai,
        text: msg.text,
        context: msg.context,
        action: msg.action ?? 'explain',
        targetLang: msg.targetLang ?? settings.targetLang,
        signal: controller.signal,
        onDelta: (delta) => {
          safePost({ type: 'CHUNK', delta });
        },
      });

      safePost({ type: 'DONE', fullText });
    } catch (err) {
      if (controller.signal.aborted || disconnected) return;
      const status = (err as { status?: number })?.status;
      const code = status === 401 || status === 403 ? 'AUTH' : 'API';
      safePost({
        type: 'ERROR',
        code,
        error: err instanceof Error ? err.message : 'AI request failed',
      });
    }
  });
});
