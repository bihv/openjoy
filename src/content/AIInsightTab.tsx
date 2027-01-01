import { useMemo, useState } from 'react';
import { BookmarkCheck, CheckCircle2, Settings, Sparkles } from 'lucide-react';
import { t, type I18nKey } from '../shared/i18n';
import { parseGrammarProgressive } from '../shared/insights';
import { StructuredAIView } from '../shared/StructuredAIView';
import type { AIActionType, UILanguage } from '../shared/types';

interface AIInsightTabProps {
  context?: string;
  loading: boolean;
  content: string;
  error: string | null;
  noKey: boolean;
  action: AIActionType;
  lang: UILanguage;
  onRunAction: (action: AIActionType) => void;
  onSaveNote: () => void;
  onOpenSettings: () => void;
}

const ACTION_LABEL_MAP: Partial<Record<AIActionType, I18nKey>> = {
  explain: 'aiActionExplain',
  simpler: 'aiActionSimpler',
  examples: 'aiActionExamples',
  rewrite: 'aiActionRewrite',
  reply: 'aiActionReply',
  grammar: 'aiActionGrammar',
  summarise: 'aiActionSummarise',
  detect_phrase: 'aiActionDetectPhrase',
  deep_dive: 'aiActionDeepDive',
};

const FOLLOW_UP_ACTIONS: ReadonlyArray<readonly [AIActionType, I18nKey]> = [
  ['simpler', 'aiActionSimpler'],
  ['examples', 'aiActionExamples'],
  ['rewrite', 'aiActionRewrite'],
  ['grammar', 'aiActionGrammar'],
];

export function AIInsightTab({
  context,
  loading,
  content,
  error,
  noKey,
  action,
  lang,
  onRunAction,
  onSaveNote,
  onOpenSettings,
}: AIInsightTabProps) {
  const [contextExpanded, setContextExpanded] = useState(false);
  const activeActionLabelKey = ACTION_LABEL_MAP[action];
  const grammarStatusNatural = useMemo(() => {
    if (action !== 'grammar') return false;
    const parsed = parseGrammarProgressive(content);
    return Boolean(parsed && !parsed.corrected && parsed.isNatural);
  }, [action, content]);

  if (noKey) {
    return (
      <div className="rounded-xl bg-black/[0.04] dark:bg-white/[0.07] p-4 text-center space-y-2.5">
        <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-[#007aff]/15 text-[#0066d6] dark:text-[#409cff]">
          <Sparkles className="h-4 w-4" />
        </div>
        <div className="space-y-1">
          <p className="text-[13.5px] font-semibold text-[#1d1d1f] dark:text-white">
            {t(lang, 'aiNoKeyTitle')}
          </p>
          <p className="text-[12px] text-[#515154] dark:text-[#b4b4ba] leading-relaxed">
            {t(lang, 'aiNoKeyDesc')}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#007aff] dark:bg-[#0a84ff] px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:brightness-105 transition-all cursor-pointer"
        >
          <Settings className="h-3.5 w-3.5" />
          {t(lang, 'openSettingsBtn')}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Active action badge + inline grammar verdict status */}
      {activeActionLabelKey && action !== 'explain' && (
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#007aff]/10 dark:bg-[#0a84ff]/18 px-2.5 py-0.5 text-[11px] font-semibold text-[#0066d6] dark:text-[#409cff]">
            <Sparkles className="h-3 w-3" />
            {t(lang, activeActionLabelKey)}
          </span>
          {grammarStatusNatural && (
            <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>{t(lang, 'aiSecNatural')}</span>
            </span>
          )}
        </div>
      )}

      {/* Context Pill */}
      {context && (
        <button
          type="button"
          onClick={() => setContextExpanded((v) => !v)}
          className="w-full text-left rounded-xl bg-black/[0.04] dark:bg-white/[0.07] hover:bg-black/[0.06] dark:hover:bg-white/10 px-3 py-2 transition-colors cursor-pointer"
        >
          <p
            className={`text-[11.5px] leading-relaxed text-[#515154] dark:text-[#d1d1d6] break-words ${
              contextExpanded ? '' : 'line-clamp-2'
            }`}
          >
            <span className="font-semibold text-[#6e6e73] dark:text-[#a1a1a6] mr-1">
              {t(lang, 'contextLabel')}:
            </span>
            “{context}”
          </p>
        </button>
      )}

      {error && (
        <div className="rounded-xl bg-red-500/10 px-3 py-2.5 text-[12.5px] text-red-600 dark:text-red-400 space-y-2">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => onRunAction(action)}
            className="text-[12px] font-semibold underline cursor-pointer"
          >
            {t(lang, 'retry')}
          </button>
        </div>
      )}

      {!error && (
        <StructuredAIView
          action={action}
          content={content}
          loading={loading}
          lang={lang}
          hideGrammarStatus={grammarStatusNatural}
        />
      )}

      {/* Follow-up action pills & save AI note */}
      {!loading && content && (
        <div className="pt-2 border-t border-black/[0.08] dark:border-white/10 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {FOLLOW_UP_ACTIONS.map(([act, key]) => (
              <button
                key={act}
                type="button"
                onClick={() => onRunAction(act)}
                className={`rounded-lg px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer ${
                  action === act
                    ? 'bg-[#007aff]/15 text-[#0066d6] dark:bg-[#0a84ff]/20 dark:text-[#409cff]'
                    : 'bg-black/[0.06] dark:bg-white/10 text-[#48484a] dark:text-[#e5e5ea] hover:bg-black/10 dark:hover:bg-white/15'
                }`}
              >
                {t(lang, key)}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onSaveNote}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#007aff]/10 dark:bg-[#0a84ff]/15 hover:bg-[#007aff]/15 dark:hover:bg-[#0a84ff]/25 px-3 py-1.5 text-[12px] font-medium text-[#0066d6] dark:text-[#409cff] transition-colors cursor-pointer"
          >
            <BookmarkCheck className="h-3.5 w-3.5" />
            <span>{t(lang, 'aiSaveNote')}</span>
          </button>
        </div>
      )}
    </div>
  );
}
