import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, ExternalLink, Languages, Loader2 } from 'lucide-react';
import { TARGET_LANGUAGES } from '../shared/constants';
import { t } from '../shared/i18n';
import { requestTextBatchTranslation } from '../shared/lookupClient';
import type { DefinitionResult, DictExpression, TargetLanguage, UILanguage } from '../shared/types';

interface ExternalDictLink {
  label: string;
  href: string;
}

export function getExternalDictLinks(query: string, detectedLang: string): ExternalDictLink[] {
  const cleaned = query.trim();
  if (!cleaned || cleaned.length > 45 || cleaned.split(/\s+/).length > 3) {
    return [];
  }

  const encoded = encodeURIComponent(cleaned);
  const baseLang = detectedLang.toLowerCase().split('-')[0];

  if (baseLang === 'en') {
    return [
      {
        label: 'Oxford',
        href: `https://www.oxfordlearnersdictionaries.com/search/english/?q=${encoded}`,
      },
      {
        label: 'Cambridge',
        href: `https://dictionary.cambridge.org/search/direct/?datasetsearch=english&q=${encoded}`,
      },
      {
        label: 'YouGlish',
        href: `https://youglish.com/pronounce/${encoded}/english`,
      },
    ];
  }

  if (baseLang === 'ja') {
    return [
      { label: 'Jisho', href: `https://jisho.org/search/${encoded}` },
      { label: 'YouGlish', href: `https://youglish.com/pronounce/${encoded}/japanese` },
    ];
  }

  if (baseLang === 'zh') {
    return [
      { label: 'Wiktionary', href: `https://en.wiktionary.org/wiki/${encoded}` },
      { label: 'YouGlish', href: `https://youglish.com/pronounce/${encoded}/chinese` },
    ];
  }

  if (baseLang === 'ko') {
    return [
      { label: 'Naver', href: `https://en.dict.naver.com/#/search?query=${encoded}` },
      { label: 'YouGlish', href: `https://youglish.com/pronounce/${encoded}/korean` },
    ];
  }

  const youglishMap: Record<string, string> = {
    fr: 'french',
    de: 'german',
    es: 'spanish',
  };

  if (youglishMap[baseLang]) {
    return [
      { label: 'Wiktionary', href: `https://en.wiktionary.org/wiki/${encoded}` },
      {
        label: 'YouGlish',
        href: `https://youglish.com/pronounce/${encoded}/${youglishMap[baseLang]}`,
      },
    ];
  }

  return [];
}

interface ExternalDictLinksBarProps {
  query: string;
  detectedLang: string;
  lang: UILanguage;
}

export function ExternalDictLinksBar({ query, detectedLang, lang }: ExternalDictLinksBarProps) {
  const externalLinks = getExternalDictLinks(query, detectedLang);
  if (externalLinks.length === 0) return null;

  return (
    <div className="flex items-center flex-wrap gap-1.5 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
      <span className="text-[11px] font-medium text-[#6e6e73] dark:text-[#8e8e93] mr-0.5">
        {t(lang, 'moreDictionariesLabel')}:
      </span>
      {externalLinks.map((link) => (
        <a
          key={link.label}
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-md bg-black/[0.05] dark:bg-white/[0.08] hover:bg-[#007aff]/12 dark:hover:bg-[#0a84ff]/20 px-2 py-0.5 text-[11px] font-medium text-[#515154] dark:text-[#d1d1d6] hover:text-[#0066d6] dark:hover:text-[#409cff] transition-colors"
        >
          <span>{link.label}</span>
          <ExternalLink className="h-2.5 w-2.5 opacity-70" />
        </a>
      ))}
    </div>
  );
}

interface DefinitionTabProps {
  loading: boolean;
  definitions: DefinitionResult | null | undefined;
  nativeDefinitions?: DefinitionResult | null | undefined;
  expressions?: DictExpression[];
  etymology?: string;
  usageNotes?: string[];
  query: string;
  detectedLang: string;
  targetLang: TargetLanguage;
  lang: UILanguage;
  onSelectWord?: (word: string) => void;
}

export function DefinitionTab({
  loading,
  definitions,
  nativeDefinitions,
  expressions,
  etymology,
  usageNotes,
  query,
  detectedLang,
  targetLang,
  lang,
  onSelectWord,
}: DefinitionTabProps) {
  const hasEn = Boolean(definitions && definitions.meanings.length > 0);
  const hasNative = Boolean(nativeDefinitions && nativeDefinitions.meanings.length > 0);
  const [defMode, setDefMode] = useState<'en' | 'native'>(hasEn ? 'en' : 'native');
  const [showTranslated, setShowTranslated] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [translatedMap, setTranslatedMap] = useState<Record<string, string>>({});
  const translateReqIdRef = useRef(0);

  useEffect(() => {
    setDefMode(hasEn ? 'en' : 'native');
  }, [query, hasEn]);

  useEffect(() => {
    translateReqIdRef.current += 1;
    setShowTranslated(false);
    setTranslating(false);
    setTranslatedMap({});
  }, [query, targetLang]);

  const visibleExpressions = useMemo(() => (expressions ?? []).slice(0, 8), [expressions]);

  const translatableTexts = useMemo(() => {
    const texts: string[] = [];
    if (definitions) {
      for (const m of definitions.meanings) {
        for (const d of m.definitions) {
          if (d.definition.trim()) texts.push(d.definition.trim());
        }
      }
    }
    for (const expr of visibleExpressions) {
      if (expr.definition?.trim()) texts.push(expr.definition.trim());
    }
    if (etymology?.trim()) texts.push(etymology.trim());
    for (const note of usageNotes ?? []) {
      if (note.trim()) texts.push(note.trim());
    }
    return texts;
  }, [definitions, visibleExpressions, etymology, usageNotes]);

  const canTranslate = targetLang !== 'en' && translatableTexts.length > 0;
  const targetLangMeta = TARGET_LANGUAGES.find((item) => item.code === targetLang);
  const targetLangLabel = targetLangMeta
    ? lang === 'vi'
      ? targetLangMeta.labelVi
      : targetLangMeta.labelEn
    : targetLang.toUpperCase();

  const handleToggleTranslate = async () => {
    if (translating) return;
    if (showTranslated) {
      setShowTranslated(false);
      return;
    }
    const missing = translatableTexts.filter((txt) => !translatedMap[txt]);
    if (missing.length === 0) {
      setShowTranslated(true);
      return;
    }
    const reqId = ++translateReqIdRef.current;
    setTranslating(true);
    try {
      const next = await requestTextBatchTranslation(translatableTexts, targetLang, 'en');
      if (reqId !== translateReqIdRef.current) return;
      setTranslatedMap((prev) => ({ ...prev, ...next }));
      setShowTranslated(true);
    } finally {
      if (reqId === translateReqIdRef.current) {
        setTranslating(false);
      }
    }
  };

  const resolveTranslated = (raw?: string): string => {
    if (!raw) return '';
    if (!showTranslated) return raw;
    return translatedMap[raw.trim()] || raw;
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-6 justify-center text-[13px] text-[#6e6e73] dark:text-[#a1a1a6]">
        <Loader2 className="h-4 w-4 animate-spin text-[#007aff] dark:text-[#409cff]" />
        <span>{t(lang, 'loading')}</span>
      </div>
    );
  }

  const activeDefinitions = defMode === 'native' && hasNative ? nativeDefinitions : definitions;

  if (!activeDefinitions || activeDefinitions.meanings.length === 0) {
    return (
      <div className="space-y-3">
        <div className="rounded-xl bg-black/[0.04] dark:bg-white/[0.06] px-4 py-5 text-center space-y-1.5">
          <BookOpen className="mx-auto h-5 w-5 text-[#86868b]" />
          <p className="text-[12.5px] text-[#6e6e73] dark:text-[#a1a1a6]">
            {t(lang, 'noDefinitionsFound')}
          </p>
        </div>
        <ExternalDictLinksBar query={query} detectedLang={detectedLang} lang={lang} />
      </div>
    );
  }

  const exprKindLabel = (kind: DictExpression['kind']) => {
    if (kind === 'phrasal_verb') return t(lang, 'exprKindPhrasalVerb');
    if (kind === 'idiom') return t(lang, 'exprKindIdiom');
    return t(lang, 'exprKindCollocation');
  };

  return (
    <div className="space-y-3">
      {/* Top toolbar: Dual-definition switcher + on-demand Translate to targetLang */}
      {((hasEn && hasNative) || canTranslate) && (
        <div className="flex items-center justify-between gap-2 flex-wrap">
          {hasEn && hasNative ? (
            <div className="inline-flex rounded-lg bg-black/[0.05] dark:bg-white/[0.07] p-0.5 text-[11.5px] font-medium">
              <button
                type="button"
                onClick={() => setDefMode('en')}
                className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                  defMode === 'en'
                    ? 'bg-white dark:bg-white/15 text-[#1d1d1f] dark:text-white shadow-sm'
                    : 'text-[#6e6e73] dark:text-[#a1a1a6] hover:text-[#1d1d1f] dark:hover:text-white'
                }`}
              >
                {t(lang, 'defLangEnglish')}
              </button>
              <button
                type="button"
                onClick={() => setDefMode('native')}
                className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                  defMode === 'native'
                    ? 'bg-white dark:bg-white/15 text-[#1d1d1f] dark:text-white shadow-sm'
                    : 'text-[#6e6e73] dark:text-[#a1a1a6] hover:text-[#1d1d1f] dark:hover:text-white'
                }`}
              >
                {t(lang, 'defLangNative')}
              </button>
            </div>
          ) : (
            <span />
          )}

          {canTranslate && (
            <button
              type="button"
              onClick={() => void handleToggleTranslate()}
              disabled={translating}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                showTranslated
                  ? 'bg-[#007aff]/12 dark:bg-[#0a84ff]/20 text-[#0066d6] dark:text-[#409cff]'
                  : 'bg-black/[0.045] dark:bg-white/[0.07] text-[#515154] dark:text-[#c7c7cc] hover:bg-[#007aff]/10 dark:hover:bg-[#0a84ff]/18 hover:text-[#0066d6] dark:hover:text-[#409cff]'
              }`}
            >
              {translating ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Languages className="h-3 w-3" />
              )}
              <span>
                {translating
                  ? t(lang, 'translatingToTarget')
                  : showTranslated
                    ? t(lang, 'showOriginal')
                    : t(lang, 'translateToTarget', { lang: targetLangLabel })}
              </span>
            </button>
          )}
        </div>
      )}

      {activeDefinitions.meanings.map((meaning, mIdx) => (
        <div key={mIdx} className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#d97706] dark:text-[#ffb340] shrink-0">
              {meaning.partOfSpeech}
            </span>
            {meaning.localizedPartOfSpeech &&
              meaning.localizedPartOfSpeech.toLowerCase() !== meaning.partOfSpeech.toLowerCase() && (
                <span className="text-[11px] text-[#86868b] shrink-0">
                  {meaning.localizedPartOfSpeech}
                </span>
              )}
            <span
              aria-hidden="true"
              className="h-px flex-1 bg-black/[0.07] dark:bg-white/[0.08]"
            />
          </div>

          <ol className="space-y-2 pl-4 list-decimal marker:text-[#6e6e73] dark:marker:text-[#a1a1a6] text-[13px]">
            {meaning.definitions.map((def, dIdx) => (
              <li key={dIdx} className="leading-snug text-[#1d1d1f] dark:text-[#f5f5f7]">
                {def.register && def.register.length > 0 && (
                  <span className="inline-flex flex-wrap gap-1 mr-1.5 align-middle">
                    {def.register.slice(0, 3).map((reg) => (
                      <span
                        key={reg}
                        className="rounded-full border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium leading-none text-amber-700 dark:text-amber-300"
                      >
                        {reg}
                      </span>
                    ))}
                  </span>
                )}
                <span>
                  {defMode === 'en' ? resolveTranslated(def.definition) : def.definition}
                </span>
                {def.example && (
                  <p className="mt-0.5 text-[12px] italic text-[#6e6e73] dark:text-[#a1a1a6]">
                    “{def.example}”
                  </p>
                )}
              </li>
            ))}
          </ol>
        </div>
      ))}

      {/* Phrasal Verbs, Idioms & Collocations */}
      {visibleExpressions.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6e6e73] dark:text-[#a1a1a6]">
            {t(lang, 'expressionsLabel')}
          </span>
          <div className="space-y-1.5">
            {visibleExpressions.map((expr, idx) => (
              <div
                key={`${expr.phrase}-${idx}`}
                className="rounded-lg bg-black/[0.03] dark:bg-white/[0.05] px-2.5 py-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectWord?.(expr.phrase)}
                    className={`text-left text-[12.5px] font-medium text-[#1d1d1f] dark:text-[#f5f5f7] ${
                      onSelectWord
                        ? 'hover:text-[#0066d6] dark:hover:text-[#409cff] cursor-pointer'
                        : 'cursor-default'
                    }`}
                  >
                    {expr.phrase}
                  </button>
                  <span className="shrink-0 rounded bg-black/[0.06] dark:bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-[#6e6e73] dark:text-[#a1a1a6]">
                    {exprKindLabel(expr.kind)}
                  </span>
                </div>
                {expr.definition && (
                  <p className="mt-0.5 text-[11.5px] text-[#6e6e73] dark:text-[#98989f] leading-snug">
                    {resolveTranslated(expr.definition)}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Etymology & Usage Notes */}
      {(etymology || (usageNotes && usageNotes.length > 0)) && (
        <div className="space-y-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
          {etymology && (
            <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.05] px-3 py-2 space-y-0.5">
              <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#6e6e73] dark:text-[#a1a1a6]">
                {t(lang, 'etymologyLabel')}
              </span>
              <p className="text-[12px] text-[#515154] dark:text-[#c7c7cc] leading-relaxed">
                {resolveTranslated(etymology)}
              </p>
            </div>
          )}
          {usageNotes && usageNotes.length > 0 && (
            <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.05] px-3 py-2 space-y-1">
              <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#6e6e73] dark:text-[#a1a1a6]">
                {t(lang, 'usageNotesLabel')}
              </span>
              <ul className="space-y-1 text-[12px] text-[#515154] dark:text-[#c7c7cc] leading-relaxed">
                {usageNotes.map((note, idx) => (
                  <li key={idx}>• {resolveTranslated(note)}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <ExternalDictLinksBar query={query} detectedLang={detectedLang} lang={lang} />
    </div>
  );
}
