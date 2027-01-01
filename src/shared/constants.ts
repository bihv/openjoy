import type {
  AIProviderPresetId,
  SubtitleSettings,
  SupportedVideoSiteId,
  TargetLanguage,
  TranslationProviderId,
  UILanguage,
  UserSettings,
  VideoSiteIntegrationDef,
  VideoSiteSettings,
} from './types';

export interface TranslationProviderOption {
  id: TranslationProviderId;
  label: string;
}

export const TRANSLATION_PROVIDERS: TranslationProviderOption[] = [
  { id: 'google', label: 'Google Translate' },
];

declare const __JOYDICT_DICT_API_URL__: string | undefined;

export const DICT_API_BASE_URL: string = (
  typeof __JOYDICT_DICT_API_URL__ === 'string' && __JOYDICT_DICT_API_URL__.trim()
    ? __JOYDICT_DICT_API_URL__.trim()
    : 'https://api.joydict.com'
).replace(/\/+$/, '');

export const DICT_API_SUPPORTED_LANGS = new Set<string>([
  'en',
  'vi',
  'ja',
  'ko',
  'zh',
  'fr',
  'de',
  'es',
]);

export function getTranslationProviderLabel(id?: TranslationProviderId): string {
  const found = TRANSLATION_PROVIDERS.find((p) => p.id === id);
  return found ? found.label : TRANSLATION_PROVIDERS[0].label;
}

export interface AIProviderPreset {
  id: AIProviderPresetId;
  label: string;
  baseUrl: string;
  defaultModel: string;
  requiresKey: boolean;
  keyPlaceholder: string;
}

export const AI_PRESETS: AIProviderPreset[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    requiresKey: true,
    keyPlaceholder: 'sk-...',
  },
  {
    id: 'gemini',
    label: 'Google Gemini (OpenAI API)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    requiresKey: true,
    keyPlaceholder: 'AIza...',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    requiresKey: true,
    keyPlaceholder: 'sk-or-...',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    requiresKey: true,
    keyPlaceholder: 'sk-...',
  },
  {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    requiresKey: true,
    keyPlaceholder: 'gsk_...',
  },
  {
    id: 'ollama',
    label: 'Ollama (Local)',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'llama3.2',
    requiresKey: false,
    keyPlaceholder: 'ollama (optional)',
  },
  {
    id: 'custom',
    label: 'Custom OpenAI-Compatible',
    baseUrl: '',
    defaultModel: '',
    requiresKey: true,
    keyPlaceholder: 'sk-...',
  },
];

export const TARGET_LANGUAGES: { code: TargetLanguage; labelEn: string; labelVi: string }[] = [
  { code: 'vi', labelEn: 'Vietnamese', labelVi: 'Tiếng Việt' },
  { code: 'en', labelEn: 'English', labelVi: 'Tiếng Anh' },
  { code: 'ja', labelEn: 'Japanese', labelVi: 'Tiếng Nhật' },
  { code: 'ko', labelEn: 'Korean', labelVi: 'Tiếng Hàn' },
  { code: 'zh', labelEn: 'Chinese (Simplified)', labelVi: 'Tiếng Trung' },
  { code: 'fr', labelEn: 'French', labelVi: 'Tiếng Pháp' },
  { code: 'de', labelEn: 'German', labelVi: 'Tiếng Đức' },
  { code: 'es', labelEn: 'Spanish', labelVi: 'Tiếng Tây Ban Nha' },
];

export function detectDefaultUILang(): UILanguage {
  try {
    const navLang =
      (typeof chrome !== 'undefined' && chrome.i18n?.getUILanguage?.()) ||
      (typeof navigator !== 'undefined' && navigator.language) ||
      'en';
    return navLang.toLowerCase().startsWith('vi') ? 'vi' : 'en';
  } catch {
    return 'en';
  }
}

export const SUBTITLE_COLOR_PRESETS = [
  '#ffffff',
  '#f5e6a8',
  '#ffd60a',
  '#7dd3fc',
  '#86efac',
  '#f9a8d4',
] as const;

export const DEFAULT_SUBTITLE_SETTINGS: SubtitleSettings = {
  enabled: true,
  showLearningPanel: true,
  showPrimary: true,
  showSecondary: true,
  blurSecondary: false,
  primaryFontSize: 22,
  secondaryFontSize: 17,
  primaryColor: '#ffffff',
  secondaryColor: '#f5e6a8',
  backgroundOpacity: 0.72,
  positionX: 50,
  positionY: 84,
  hoverPause: true,
  autoPauseCue: false,
  hideNativeCaptions: true,
  shortcutsEnabled: true,
  secondaryLang: 'auto',
  autoRecordShadowing: false,
};

export const DEFAULT_VIDEO_SITE_SETTINGS: VideoSiteSettings = {
  youtube: true,
};

export const VIDEO_SITE_INTEGRATIONS: readonly VideoSiteIntegrationDef[] = [
  {
    id: 'youtube',
    name: 'YouTube',
    domain: 'youtube.com',
    status: 'supported',
    brandColor: '#FF0000',
    features: ['dualSubtitles', 'transcript', 'shadowing', 'quiz'],
  },
  {
    id: 'netflix',
    name: 'Netflix',
    domain: 'netflix.com',
    status: 'coming_soon',
    brandColor: '#E50914',
    features: ['dualSubtitles', 'transcript'],
  },
  {
    id: 'udemy',
    name: 'Udemy',
    domain: 'udemy.com',
    status: 'coming_soon',
    brandColor: '#A435F0',
    features: ['dualSubtitles', 'transcript'],
  },
  {
    id: 'coursera',
    name: 'Coursera',
    domain: 'coursera.org',
    status: 'coming_soon',
    brandColor: '#0056D2',
    features: ['dualSubtitles', 'transcript'],
  },
  {
    id: 'vimeo',
    name: 'Vimeo',
    domain: 'vimeo.com',
    status: 'coming_soon',
    brandColor: '#1AB7EA',
    features: ['dualSubtitles', 'transcript'],
  },
  {
    id: 'ted',
    name: 'TED',
    domain: 'ted.com',
    status: 'coming_soon',
    brandColor: '#E62B1E',
    features: ['dualSubtitles', 'transcript', 'shadowing'],
  },
] as const;

export function isSupportedVideoSiteId(siteId: string): siteId is SupportedVideoSiteId {
  return Object.prototype.hasOwnProperty.call(DEFAULT_VIDEO_SITE_SETTINGS, siteId);
}

export function isVideoSiteActive(settings: UserSettings, siteId: string): boolean {
  if (!settings.enabled) return false;
  if (!isSupportedVideoSiteId(siteId)) return false;
  return Boolean(settings.videoSites[siteId]);
}

export function countEnabledVideoSites(settings: UserSettings): number {
  return Object.values(settings.videoSites).filter(Boolean).length;
}

export const DEFAULT_SETTINGS: UserSettings = {
  enabled: true,
  uiLang: detectDefaultUILang(),
  targetLang: 'vi',
  translationProvider: 'google',
  theme: 'system',
  triggerMode: 'pill',
  doubleClickWord: true,
  ai: {
    preset: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: '',
    model: 'gpt-4o-mini',
    temperature: 0.3,
    autoExplain: false,
    customPrompt: '',
  },
  subtitle: DEFAULT_SUBTITLE_SETTINGS,
  videoSites: DEFAULT_VIDEO_SITE_SETTINGS,
};

export function getPresetById(id: AIProviderPresetId): AIProviderPreset {
  return AI_PRESETS.find((p) => p.id === id) ?? AI_PRESETS[0];
}
