import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { CheckCircle2, Eye, EyeOff, Loader2, ShieldCheck, XCircle } from 'lucide-react';
import { AI_PRESETS, getPresetById } from '../shared/constants';
import { t } from '../shared/i18n';
import { saveSettings } from '../shared/storage';
import { ToggleSwitch } from '../shared/ui';
import type { AIConfig, AIProviderPresetId, UILanguage } from '../shared/types';

// Hostnames already declared in manifest.json `host_permissions`
const BUILTIN_HOSTNAMES = new Set([
  'api.openai.com',
  'openrouter.ai',
  'generativelanguage.googleapis.com',
  'api.deepseek.com',
  'api.groq.com',
  'localhost',
  '127.0.0.1',
]);

export interface AIProviderTabHandle {
  save: () => Promise<boolean>;
  discard: () => void;
}

interface AIProviderTabProps {
  aiConfig: AIConfig;
  aiReady: boolean;
  lang: UILanguage;
  onDirtyChange: (dirty: boolean) => void;
}

function isConfigDirty(draft: AIConfig, saved: AIConfig): boolean {
  return (
    draft.preset !== saved.preset ||
    draft.baseUrl.trim() !== saved.baseUrl.trim() ||
    draft.apiKey.trim() !== saved.apiKey.trim() ||
    draft.model.trim() !== saved.model.trim() ||
    draft.customPrompt !== saved.customPrompt ||
    draft.autoExplain !== saved.autoExplain ||
    draft.temperature !== saved.temperature
  );
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const AIProviderTab = forwardRef<AIProviderTabHandle, AIProviderTabProps>(
  function AIProviderTab({ aiConfig, aiReady, lang, onDirtyChange }, ref) {
    const [aiDraft, setAiDraft] = useState(aiConfig);
    const [showKey, setShowKey] = useState(false);
    const [testing, setTesting] = useState(false);
    const [saving, setSaving] = useState(false);
    const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
    const [savedBanner, setSavedBanner] = useState(false);

    const lastSyncedJsonRef = useRef(JSON.stringify(aiConfig));
    const savedTimerRef = useRef<number | null>(null);
    const currentPreset = getPresetById(aiDraft.preset);

    const isDirty = useMemo(() => isConfigDirty(aiDraft, aiConfig), [aiDraft, aiConfig]);

    useEffect(() => {
      onDirtyChange(isDirty);
    }, [isDirty, onDirtyChange]);

    // Only resync draft when saved AI config actually changed (ignore unrelated theme/lang toggles)
    useEffect(() => {
      const serialized = JSON.stringify(aiConfig);
      if (serialized !== lastSyncedJsonRef.current) {
        lastSyncedJsonRef.current = serialized;
        setAiDraft(aiConfig);
      }
    }, [aiConfig]);

    useEffect(() => {
      return () => {
        if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
      };
    }, []);

    const handlePresetChange = (presetId: AIProviderPresetId) => {
      const preset = getPresetById(presetId);
      setAiDraft((prev) => ({
        ...prev,
        preset: presetId,
        baseUrl: preset.baseUrl || prev.baseUrl,
        model: preset.defaultModel || prev.model,
      }));
      setTestResult(null);
    };

    /**
     * Requests optional host permission only for custom (non-built-in) http(s) origins,
     * called directly from the user click handler with no prior await to preserve user gesture.
     */
    const ensureHostPermission = async (baseUrl: string): Promise<boolean> => {
      try {
        const parsed = new URL(baseUrl);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
        if (BUILTIN_HOSTNAMES.has(parsed.hostname)) return true;
        const originPattern = `${parsed.origin}/*`;
        return await chrome.permissions.request({ origins: [originPattern] });
      } catch {
        return false;
      }
    };

    const performSave = useCallback(async (): Promise<boolean> => {
      const url = aiDraft.baseUrl.trim();
      const model = aiDraft.model.trim();
      if (!url || !isValidHttpUrl(url) || !model) {
        setTestResult({ ok: false, msg: t(lang, 'aiValidationError') });
        return false;
      }

      setSaving(true);
      setTestResult(null);
      try {
        const granted = await ensureHostPermission(url);
        if (!granted) {
          setTestResult({ ok: false, msg: t(lang, 'permissionDenied') });
          return false;
        }

        const cleaned: AIConfig = {
          ...aiDraft,
          baseUrl: url,
          apiKey: aiDraft.apiKey.trim(),
          model,
        };
        lastSyncedJsonRef.current = JSON.stringify(cleaned);
        setAiDraft(cleaned);
        await saveSettings({ ai: cleaned });
        onDirtyChange(false);
        setSavedBanner(true);
        if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
        savedTimerRef.current = window.setTimeout(() => setSavedBanner(false), 2400);
        return true;
      } finally {
        setSaving(false);
      }
    }, [aiDraft, lang, onDirtyChange]);

    const discard = useCallback(() => {
      lastSyncedJsonRef.current = JSON.stringify(aiConfig);
      setAiDraft(aiConfig);
      setTestResult(null);
      setSavedBanner(false);
      onDirtyChange(false);
    }, [aiConfig, onDirtyChange]);

    useImperativeHandle(
      ref,
      () => ({
        save: performSave,
        discard,
      }),
      [performSave, discard],
    );

    const handleFormSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      void performSave();
    };

    const handleTestConnection = async () => {
      setTesting(true);
      setTestResult(null);

      const url = aiDraft.baseUrl.trim();
      if (!url || !isValidHttpUrl(url)) {
        setTesting(false);
        setTestResult({ ok: false, msg: t(lang, 'aiValidationError') });
        return;
      }

      const granted = await ensureHostPermission(url);
      if (!granted) {
        setTesting(false);
        setTestResult({ ok: false, msg: t(lang, 'permissionDenied') });
        return;
      }

      try {
        const res = (await chrome.runtime.sendMessage({
          type: 'JOYDICT_TEST_AI',
          config: aiDraft,
        })) as { ok: boolean; error?: string };

        if (res?.ok) {
          setTestResult({ ok: true, msg: t(lang, 'connectionSuccess') });
        } else {
          setTestResult({
            ok: false,
            msg: t(lang, 'connectionFailed', { error: res?.error ?? 'Unknown error' }),
          });
        }
      } catch (err) {
        setTestResult({
          ok: false,
          msg: t(lang, 'connectionFailed', {
            error: err instanceof Error ? err.message : 'Network error',
          }),
        });
      } finally {
        setTesting(false);
      }
    };

    return (
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="text-[11.5px] font-semibold uppercase tracking-wider text-[#86868b]">
            {t(lang, 'settingsAI')}
          </h2>
          <div className="flex items-center gap-2">
            {isDirty && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                {t(lang, 'unsavedBadge')}
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                aiReady
                  ? 'bg-[#34c759]/15 text-[#248a3d] dark:text-[#30d158]'
                  : 'bg-black/[0.06] dark:bg-white/[0.09] text-[#6e6e73] dark:text-[#a1a1a6]'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${aiReady ? 'bg-[#34c759]' : 'bg-[#8e8e93]'}`}
              />
              {aiReady ? t(lang, 'aiStatusConnected') : t(lang, 'aiStatusNotSet')}
            </span>
          </div>
        </div>

        <form onSubmit={handleFormSubmit} className="apple-card p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Provider Preset */}
            <div className="space-y-1.5">
              <label
                htmlFor="joydict-ai-preset"
                className="block text-[12.5px] font-medium text-[#6e6e73] dark:text-[#a1a1a6]"
              >
                {t(lang, 'presetLabel')}
              </label>
              <select
                id="joydict-ai-preset"
                value={aiDraft.preset}
                onChange={(e) => handlePresetChange(e.target.value as AIProviderPresetId)}
                className="apple-input"
              >
                {AI_PRESETS.map((preset) => (
                  <option
                    key={preset.id}
                    value={preset.id}
                    className="bg-white dark:bg-[#232326]"
                  >
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Model */}
            <div className="space-y-1.5">
              <label
                htmlFor="joydict-ai-model"
                className="block text-[12.5px] font-medium text-[#6e6e73] dark:text-[#a1a1a6]"
              >
                {t(lang, 'modelLabel')}
              </label>
              <input
                id="joydict-ai-model"
                type="text"
                required
                value={aiDraft.model}
                onChange={(e) => setAiDraft({ ...aiDraft, model: e.target.value })}
                placeholder={currentPreset.defaultModel || 'gpt-4o-mini'}
                className="apple-input font-mono text-[12.5px]"
              />
            </div>
          </div>

          {/* Base URL */}
          <div className="space-y-1.5">
            <label
              htmlFor="joydict-ai-base-url"
              className="block text-[12.5px] font-medium text-[#6e6e73] dark:text-[#a1a1a6]"
            >
              {t(lang, 'baseUrlLabel')}
            </label>
            <input
              id="joydict-ai-base-url"
              type="url"
              required
              value={aiDraft.baseUrl}
              onChange={(e) => setAiDraft({ ...aiDraft, baseUrl: e.target.value })}
              placeholder="https://api.openai.com/v1"
              className="apple-input font-mono text-[12.5px]"
            />
          </div>

          {/* API Key */}
          <div className="space-y-1.5">
            <label
              htmlFor="joydict-ai-key"
              className="block text-[12.5px] font-medium text-[#6e6e73] dark:text-[#a1a1a6]"
            >
              {t(lang, 'apiKeyLabel')}
            </label>
            <div className="relative">
              <input
                id="joydict-ai-key"
                type={showKey ? 'text' : 'password'}
                value={aiDraft.apiKey}
                onChange={(e) => setAiDraft({ ...aiDraft, apiKey: e.target.value })}
                placeholder={currentPreset.keyPlaceholder}
                autoComplete="off"
                className="apple-input font-mono text-[12.5px] pr-10"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                aria-label={showKey ? t(lang, 'hideApiKey') : t(lang, 'showApiKey')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#86868b] hover:text-[#1d1d1f] dark:hover:text-white"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="flex items-start gap-1.5 text-[11.5px] text-[#86868b] leading-snug pt-0.5">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#34c759]" />
              <span>{t(lang, 'apiKeyHint')}</span>
            </p>
          </div>

          {/* Custom Instructions */}
          <div className="space-y-1.5">
            <label
              htmlFor="joydict-ai-prompt"
              className="block text-[12.5px] font-medium text-[#6e6e73] dark:text-[#a1a1a6]"
            >
              {t(lang, 'customPromptLabel')}
            </label>
            <textarea
              id="joydict-ai-prompt"
              rows={3}
              value={aiDraft.customPrompt}
              onChange={(e) => setAiDraft({ ...aiDraft, customPrompt: e.target.value })}
              placeholder={t(lang, 'customPromptPlaceholder')}
              className="apple-input resize-y text-[12.5px]"
            />
          </div>

          {/* Auto-explain toggle */}
          <div className="flex items-center justify-between gap-4 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
            <div>
              <p className="text-[13.5px] font-medium">{t(lang, 'autoExplainLabel')}</p>
              <p className="text-[12px] text-[#86868b] leading-snug mt-0.5">
                {t(lang, 'autoExplainDesc')}
              </p>
            </div>
            <ToggleSwitch
              size="md"
              checked={aiDraft.autoExplain}
              ariaLabel={t(lang, 'autoExplainLabel')}
              onChange={() => setAiDraft((prev) => ({ ...prev, autoExplain: !prev.autoExplain }))}
            />
          </div>

          {/* Test result */}
          {testResult && (
            <div
              className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-[12.5px] ${
                testResult.ok
                  ? 'bg-[#34c759]/15 text-[#248a3d] dark:text-[#30d158]'
                  : 'bg-red-500/15 text-red-600 dark:text-red-400'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
              )}
              <span className="break-words">{testResult.msg}</span>
            </div>
          )}

          {savedBanner && (
            <div className="rounded-xl bg-apple-blue/10 px-3.5 py-2 text-[12.5px] font-medium text-apple-blue dark:text-apple-blue-dark text-center">
              {t(lang, 'settingsSavedToast')}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={testing || saving}
              onClick={() => void handleTestConnection()}
              className="apple-btn-secondary px-4 py-2"
            >
              {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {testing ? t(lang, 'testingConnection') : t(lang, 'testConnection')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="apple-btn-primary px-5 py-2"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {t(lang, 'saveSettings')}
            </button>
          </div>
        </form>
      </section>
    );
  },
);
