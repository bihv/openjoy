export type UILanguage = 'en' | 'vi';

export type ThemeMode = 'system' | 'light' | 'dark';

export type TriggerMode = 'pill' | 'instant' | 'alt';

export type TargetLanguage = 'vi' | 'en' | 'ja' | 'ko' | 'zh' | 'fr' | 'de' | 'es';

export type TranslationProviderId = 'google';

export type AIProviderPresetId =
  | 'openai'
  | 'gemini'
  | 'openrouter'
  | 'deepseek'
  | 'groq'
  | 'ollama'
  | 'custom';

export interface AIConfig {
  preset: AIProviderPresetId;
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  autoExplain: boolean;
  customPrompt: string;
}

export type SupportedVideoSiteId = 'youtube';

export type UpcomingVideoSiteId = 'netflix' | 'udemy' | 'coursera' | 'vimeo' | 'ted';

export type VideoSiteId = SupportedVideoSiteId | UpcomingVideoSiteId;

export type VideoSiteSettings = Record<SupportedVideoSiteId, boolean>;

export type VideoSiteFeatureKey = 'dualSubtitles' | 'transcript' | 'shadowing' | 'quiz';

export interface VideoSiteIntegrationDef {
  id: VideoSiteId;
  name: string;
  domain: string;
  status: 'supported' | 'coming_soon';
  brandColor: string;
  features: VideoSiteFeatureKey[];
}

export interface SubtitleSettings {
  enabled: boolean;
  showLearningPanel: boolean;
  showPrimary: boolean;
  showSecondary: boolean;
  blurSecondary: boolean;
  primaryFontSize: number;
  secondaryFontSize: number;
  primaryColor: string;
  secondaryColor: string;
  backgroundOpacity: number;
  positionX: number;
  positionY: number;
  hoverPause: boolean;
  autoPauseCue: boolean;
  hideNativeCaptions: boolean;
  shortcutsEnabled: boolean;
  secondaryLang: 'auto' | TargetLanguage;
  autoRecordShadowing: boolean;
}

export interface UserSettings {
  enabled: boolean;
  uiLang: UILanguage;
  targetLang: TargetLanguage;
  translationProvider: TranslationProviderId;
  theme: ThemeMode;
  triggerMode: TriggerMode;
  doubleClickWord: boolean;
  ai: AIConfig;
  subtitle: SubtitleSettings;
  videoSites: VideoSiteSettings;
}

export interface DictionaryDefinition {
  definition: string;
  example?: string;
  register?: string[];
  synonyms?: string[];
  reverseTranslations?: string[];
}

export interface DictionaryMeaning {
  partOfSpeech: string;
  localizedPartOfSpeech?: string;
  definitions: DictionaryDefinition[];
}

/** Bilingual dictionary entries returned by the active translation provider. */
export interface DictionaryResult {
  word: string;
  phonetic?: string;
  audioUrl?: string;
  provider: TranslationProviderId;
  meanings: DictionaryMeaning[];
}

/** Monolingual definitions & examples shown in the dedicated Definition tab. */
export interface DefinitionResult {
  word: string;
  sourceLang?: string;
  meanings: DictionaryMeaning[];
}

export interface WordExample {
  text: string;
  /** Optional raw highlight segments from provider (safe tokenized rendering). */
  highlight?: string;
  translation?: string;
}

export interface DictPhonetic {
  text: string;
  accent?: string;
  system?: 'ipa' | 'reading' | 'romanization';
  audioUrl?: string;
}

export interface DictWordLevel {
  system: 'CEFR' | 'JLPT' | 'HSK' | 'TOPIK';
  value: string;
}

export interface DictExpression {
  phrase: string;
  kind: 'phrasal_verb' | 'idiom' | 'collocation';
  definition?: string;
}

export interface SynonymGroup {
  partOfSpeech: string;
  localizedPartOfSpeech?: string;
  register?: string;
  words: string[];
}

export interface SlangEntry {
  word: string;
  definition: string;
  example?: string;
  thumbsUp: number;
  thumbsDown: number;
  source?: 'wiktionary' | 'urbandictionary';
}

export interface WordFamilyNode {
  word: string;
  partOfSpeech: string;
  localizedPartOfSpeech?: string;
}

export interface WordFamilyTree {
  root: WordFamilyNode;
  children: WordFamilyNode[];
}

export type WordExtraKind = 'slang' | 'family' | 'synonyms';

export interface FastLookupResult {
  query: string;
  lemma?: string;
  isSingleWord: boolean;
  provider?: TranslationProviderId;
  lexicalSource?: 'joydict-dict' | 'provider';
  detectedLang: string;
  targetLang: string;
  translation: string;
  phonetic?: string;
  phonetics?: DictPhonetic[];
  level?: DictWordLevel;
  freqRank?: number;
  alternatives?: string[];
  dictionary?: DictionaryResult | null;
  definitions?: DefinitionResult | null;
  nativeDefinitions?: DefinitionResult | null;
  examples?: WordExample[];
  synonyms?: SynonymGroup[];
  antonyms?: SynonymGroup[];
  wordFamily?: WordFamilyTree | null;
  slang?: SlangEntry[];
  expressions?: DictExpression[];
  etymology?: string;
  usageNotes?: string[];
  error?: string;
}

export type SRSRating = 'again' | 'hard' | 'good' | 'easy';

export interface SRSState {
  interval: number; // days
  repetitions: number;
  easeFactor: number;
  dueAt: number; // epoch ms
  lastReviewedAt?: number;
}

export interface VocabItem {
  id: string;
  text: string;
  detectedLang?: string;
  phonetic?: string;
  audioUrl?: string;
  partOfSpeech?: string;
  translation: string;
  definitions?: string[];
  context?: string;
  sourceUrl?: string;
  sourceTitle?: string;
  aiNote?: string;
  createdAt: number;
  updatedAt: number;
  srs: SRSState;
}

export type AIActionType =
  | 'explain'
  | 'translate'
  | 'insights'
  | 'simpler'
  | 'examples'
  | 'rewrite'
  | 'reply'
  | 'grammar'
  | 'summarise'
  | 'detect_phrase'
  | 'deep_dive';

export interface InsightKeyLearningItem {
  term: string;
  phonetic?: string;
  partOfSpeech?: string;
  meaning: string;
}

export type InsightAlternativeLevel = 'simpler' | 'same' | 'advanced';

export interface InsightAlternative {
  level: InsightAlternativeLevel;
  sentence: string;
  highlight?: string;
  translation: string;
  mapping?: string;
  note: string;
}

export interface InsightsData {
  translation: string;
  tones: string[];
  explanation: string;
  keyLearning: InsightKeyLearningItem[];
  alternatives: InsightAlternative[];
}

export interface RewriteOption {
  style: string;
  text: string;
  note: string;
}

export interface RewriteData {
  options: RewriteOption[];
}

export interface DetectedPhraseItem {
  phrase: string;
  phonetic?: string;
  category?: string;
  meaning: string;
  example?: string;
  exampleTranslation?: string;
}

export interface DetectedPhrasesData {
  phrases: DetectedPhraseItem[];
}

export interface AITranslateData {
  translation: string;
  note?: string;
}

export interface AIExampleItem {
  sentence: string;
  translation?: string;
  context?: string;
}

export interface AIExplainData {
  meaning: string;
  partOfSpeech?: string;
  grammarNotes: string[];
  examples: AIExampleItem[];
}

export interface AISimplerData {
  summary: string;
  points: string[];
  example?: AIExampleItem;
}

export interface AIExamplesData {
  examples: AIExampleItem[];
}

export interface AIReplyOption {
  tone: string;
  text: string;
  intent: string;
}

export interface AIReplyData {
  replies: AIReplyOption[];
}

export interface AIGrammarData {
  structure: string;
  isNatural?: boolean;
  corrected?: string;
  notes: string[];
  takeaways: string[];
}

export interface AISummaryPoint {
  title?: string;
  detail: string;
}

export interface AISummariseData {
  summary: string;
  keyPoints: AISummaryPoint[];
}

export interface AIDeepDiveNuance {
  item: string;
  detail: string;
}

export interface AIDeepDivePattern {
  pattern: string;
  note: string;
}

export interface AIDeepDiveComparison {
  pair: string;
  difference: string;
}

export interface AIDeepDiveData {
  nuances: AIDeepDiveNuance[];
  patterns: AIDeepDivePattern[];
  comparisons: AIDeepDiveComparison[];
  pitfalls: string[];
}

export interface AIStreamRequest {
  type: 'AI_EXPLAIN';
  text: string;
  context?: string;
  action: AIActionType;
  targetLang: TargetLanguage;
}

export interface AIStreamChunkMessage {
  type: 'CHUNK';
  delta: string;
}

export interface AIStreamDoneMessage {
  type: 'DONE';
  fullText: string;
}

export interface AIStreamErrorMessage {
  type: 'ERROR';
  error: string;
  code?: 'NO_KEY' | 'AUTH' | 'NETWORK' | 'API';
}

export type AIStreamResponse = AIStreamChunkMessage | AIStreamDoneMessage | AIStreamErrorMessage;
