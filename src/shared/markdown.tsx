import React from 'react';

interface ListItem {
  text: string;
  nested: boolean;
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  const normalized = trimmed.replace(/^\|/, '').replace(/\|$/, '');
  const cells = normalized.split('|').map((c) => c.trim());
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function looksLikeTableRow(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith('|') && trimmed.includes('|', 1);
}

/**
 * Lightweight, XSS-safe Markdown renderer for AI streaming responses.
 * Renders headings, bullet lists (including nested bullets), GFM tables,
 * and inline bold, italic, and code spans as pure React nodes.
 */
export function SimpleMarkdown({ content }: { content: string }) {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: ListItem[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul
        key={`${keyPrefix}-ul`}
        className="my-1.5 space-y-1 pl-4 list-disc marker:text-[#86868b]"
      >
        {listItems.map((item, idx) => (
          <li
            key={idx}
            className={
              item.nested
                ? 'ml-3 list-[circle] text-[12.5px] text-[#515154] dark:text-[#b4b4ba] leading-relaxed'
                : 'leading-relaxed'
            }
          >
            {renderInline(item.text)}
          </li>
        ))}
      </ul>,
    );
    listItems = [];
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trimEnd();

    // Detect GFM Markdown table: header row followed by separator row
    if (
      looksLikeTableRow(line) &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      flushList(`t-${i}`);
      const headers = parseTableRow(line);
      const rows: string[][] = [];
      let j = i + 2;
      while (j < lines.length && looksLikeTableRow(lines[j])) {
        if (!isTableSeparatorLine(lines[j])) {
          const parsedRow = parseTableRow(lines[j]);
          // Normalize column count to match headers
          while (parsedRow.length < headers.length) parsedRow.push('');
          rows.push(parsedRow.slice(0, headers.length));
        }
        j += 1;
      }

      blocks.push(
        <div
          key={`tbl-${i}`}
          className="my-2 overflow-x-auto rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white/55 dark:bg-white/[0.03]"
        >
          <table className="w-full border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-black/[0.08] dark:border-white/[0.1] bg-black/[0.035] dark:bg-white/[0.06]">
                {headers.map((header, hIdx) => (
                  <th
                    key={hIdx}
                    className="px-2.5 py-2 font-semibold text-[#1d1d1f] dark:text-white align-top"
                  >
                    {renderInline(header)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {rows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
                >
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`px-2.5 py-2 align-top leading-relaxed ${
                        cIdx === 0
                          ? 'font-medium text-[#1d1d1f] dark:text-[#f5f5f7] whitespace-normal'
                          : 'text-[#3a3a3c] dark:text-[#d1d1d6]'
                      }`}
                    >
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );

      i = j;
      continue;
    }

    // Hide standalone partial table separator row while streaming
    if (isTableSeparatorLine(line)) {
      i += 1;
      continue;
    }

    const bulletMatch = line.match(/^(\s*)[-*•]\s+(.*)$/);
    if (bulletMatch) {
      const indent = bulletMatch[1].length;
      listItems.push({ text: bulletMatch[2], nested: indent >= 2 });
      i += 1;
      continue;
    }

    flushList(`l-${i}`);

    if (!line.trim()) {
      i += 1;
      continue;
    }

    const headingMatch = line.match(/^#{1,3}\s+(.*)$/);
    if (headingMatch) {
      blocks.push(
        <div
          key={`h-${i}`}
          className="mt-2.5 mb-1 text-[12px] font-semibold uppercase tracking-wide text-[#007aff] dark:text-[#0a84ff] first:mt-0"
        >
          {renderInline(headingMatch[1])}
        </div>,
      );
      i += 1;
      continue;
    }

    blocks.push(
      <p key={`p-${i}`} className="my-1 leading-relaxed first:mt-0 last:mb-0">
        {renderInline(line)}
      </p>,
    );
    i += 1;
  }

  flushList('end');

  return <div className="text-[13px] text-[#1d1d1f] dark:text-[#f5f5f7]">{blocks}</div>;
}

function renderInline(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={key++} className="font-semibold text-[#1d1d1f] dark:text-white">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={key++}
          className="rounded-md bg-black/[0.06] dark:bg-white/[0.12] px-1.5 py-0.5 font-mono text-[12px]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={key++} className="italic text-[#48484a] dark:text-[#d1d1d6]">
          {token.slice(1, -1)}
        </em>,
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}
