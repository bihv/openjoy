import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Download, Search, Upload } from 'lucide-react';
import { t } from '../shared/i18n';
import { isDue, isMastered } from '../shared/srs';
import {
  deleteVocabItem,
  exportVocabCSV,
  exportVocabJSON,
  importVocabItems,
  updateVocabItem,
} from '../shared/storage';
import { SegmentedControl } from '../shared/ui';
import type { UILanguage, VocabItem } from '../shared/types';
import { EditVocabModal } from './EditVocabModal';
import { VocabCard } from './VocabCard';

type FilterType = 'all' | 'due' | 'mastered';

interface NotebookViewProps {
  items: VocabItem[];
  lang: UILanguage;
}

function triggerDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function NotebookView({ items, lang }: NotebookViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterType>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<VocabItem | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const statusTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'due' && !isDue(item)) return false;
      if (filter === 'mastered' && !isMastered(item)) return false;
      if (!q) return true;
      return (
        item.text.toLowerCase().includes(q) ||
        item.translation.toLowerCase().includes(q) ||
        (item.context ?? '').toLowerCase().includes(q) ||
        (item.aiNote ?? '').toLowerCase().includes(q)
      );
    });
  }, [items, filter, search]);

  const flashStatus = (msg: string) => {
    setStatusMsg(msg);
    if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => setStatusMsg(null), 2400);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const count = await importVocabItems(parsed);
      flashStatus(t(lang, 'importSuccess', { count }));
    } catch {
      flashStatus(t(lang, 'importError'));
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    await updateVocabItem(editing.id, {
      text: editing.text.trim(),
      translation: editing.translation.trim(),
      phonetic: editing.phonetic?.trim() || undefined,
      context: editing.context?.trim() || undefined,
      aiNote: editing.aiNote?.trim() || undefined,
    });
    setEditing(null);
  };

  return (
    <div className="space-y-3.5 pb-6">
      {/* Search + Filter */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#86868b]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t(lang, 'notebookSearchPlaceholder')}
            className="apple-input pl-9"
          />
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <SegmentedControl<FilterType>
            size="md"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: t(lang, 'filterAll') },
              { value: 'due', label: t(lang, 'filterDue') },
              { value: 'mastered', label: t(lang, 'filterMastered') },
            ]}
          />

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={items.length === 0}
              onClick={() =>
                triggerDownload(exportVocabCSV(items), 'joydict-vocabulary.csv', 'text/csv;charset=utf-8')
              }
              className="apple-btn-secondary px-2.5 py-1 text-[11.5px]"
            >
              <Download className="h-3 w-3" />
              {t(lang, 'exportCSV')}
            </button>
            <button
              type="button"
              disabled={items.length === 0}
              onClick={() =>
                triggerDownload(exportVocabJSON(items), 'joydict-vocabulary.json', 'application/json')
              }
              className="apple-btn-secondary px-2.5 py-1 text-[11.5px]"
            >
              <Download className="h-3 w-3" />
              {t(lang, 'exportJSON')}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="apple-btn-secondary px-2.5 py-1 text-[11.5px]"
            >
              <Upload className="h-3 w-3" />
              {t(lang, 'importJSON')}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleImportFile(e)}
              className="hidden"
            />
          </div>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-apple-blue/10 dark:bg-apple-blue-dark/20 px-3 py-2 text-[12px] font-medium text-apple-blue dark:text-apple-blue-dark text-center">
          {statusMsg}
        </div>
      )}

      {/* Edit Modal Card */}
      {editing && (
        <EditVocabModal
          item={editing}
          lang={lang}
          onChange={setEditing}
          onCancel={() => setEditing(null)}
          onSubmit={(e) => void handleSaveEdit(e)}
        />
      )}

      {/* Word List */}
      {items.length === 0 ? (
        <div className="apple-card p-8 text-center space-y-2.5">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-apple-blue/10 text-apple-blue dark:text-apple-blue-dark">
            <BookOpen className="h-5 w-5" />
          </div>
          <h3 className="text-[14.5px] font-semibold">{t(lang, 'emptyNotebookTitle')}</h3>
          <p className="text-[12.5px] text-[#86868b] leading-relaxed max-w-[260px] mx-auto">
            {t(lang, 'emptyNotebookDesc')}
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="apple-card p-6 text-center text-[13px] text-[#86868b]">
          {t(lang, 'emptySearchDesc')}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((item) => (
            <VocabCard
              key={item.id}
              item={item}
              lang={lang}
              expanded={expandedId === item.id}
              onToggleExpand={() => setExpandedId(expandedId === item.id ? null : item.id)}
              onEdit={() => setEditing(item)}
              onDelete={() => void deleteVocabItem(item.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
