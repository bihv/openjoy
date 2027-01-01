import React, { useId } from 'react';

interface BrandIconProps {
  className?: string;
}

/**
 * Official JoyDict minimalist glyph (open "O" ring + 4-point AI spark) matching
 * the extension icon in `scripts/generate-icons.mjs`. Renders crisp at any DPI
 * inside Shadow DOM without needing web_accessible_resources.
 */
export function JoyDictGlyph({ className = 'h-4 w-4' }: BrandIconProps) {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Open ring "O" with crisp top-right quadrant gap */}
      <path
        d="M 65 52.5 A 17 17 0 1 1 48 35.5"
        stroke="currentColor"
        strokeWidth="10.5"
        strokeLinecap="butt"
      />
      {/* 4-point AI spark nestled in the top-right break */}
      <path
        d="M 66 21 Q 68.4 32.1 79.5 34.5 Q 68.4 36.9 66 48 Q 63.6 36.9 52.5 34.5 Q 63.6 32.1 66 21 Z"
        fill="currentColor"
      />
    </svg>
  );
}

/**
 * Full official JoyDict app icon (Apple squircle with vibrant blue-to-indigo gradient
 * and white open-ring + 4-point spark glyph).
 */
export function JoyDictAppIcon({ className = 'h-5 w-5' }: BrandIconProps) {
  const gradId = useId();
  const sheenId = useId();

  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={gradId} x1="15%" y1="5%" x2="85%" y2="95%">
          <stop offset="0%" stopColor="#1488FF" />
          <stop offset="100%" stopColor="#5856D6" />
        </linearGradient>
        <linearGradient id={sheenId} x1="50%" y1="0%" x2="50%" y2="55%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="92" height="92" rx="22" fill={`url(#${gradId})`} />
      <rect x="4" y="4" width="92" height="92" rx="22" fill={`url(#${sheenId})`} />
      <rect
        x="4.75"
        y="4.75"
        width="90.5"
        height="90.5"
        rx="21.25"
        stroke="#FFFFFF"
        strokeOpacity="0.18"
        strokeWidth="1.5"
      />
      <path
        d="M 65 52.5 A 17 17 0 1 1 48 35.5"
        stroke="#FFFFFF"
        strokeWidth="10.5"
        strokeLinecap="butt"
      />
      <path
        d="M 66 21 Q 68.4 32.1 79.5 34.5 Q 68.4 36.9 66 48 Q 63.6 36.9 52.5 34.5 Q 63.6 32.1 66 21 Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

interface ToggleSwitchProps {
  checked: boolean;
  onChange: () => void;
  ariaLabel?: string;
  size?: 'sm' | 'md';
}

export function ToggleSwitch({
  checked,
  onChange,
  ariaLabel,
  size = 'sm',
}: ToggleSwitchProps) {
  const trackSize = size === 'md' ? 'h-[26px] w-[46px]' : 'h-[24px] w-[42px]';
  const thumbSize = size === 'md' ? 'h-[22px] w-[22px]' : 'h-[20px] w-[20px]';
  const thumbTranslate =
    size === 'md'
      ? checked
        ? 'translate-x-[22px]'
        : 'translate-x-[2px]'
      : checked
        ? 'translate-x-[20px]'
        : 'translate-x-[2px]';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onChange}
      className={`relative inline-flex ${trackSize} shrink-0 items-center rounded-full transition-colors duration-200 ${
        checked
          ? 'bg-[#34c759] dark:bg-[#30d158]'
          : 'bg-black/[0.16] dark:bg-white/[0.18]'
      }`}
    >
      <span
        className={`inline-block ${thumbSize} transform rounded-full bg-white shadow-sm transition-transform duration-200 ${thumbTranslate}`}
      />
    </button>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
}

interface SegmentedControlProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  fullWidth?: boolean;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  fullWidth = false,
  size = 'sm',
  className = '',
}: SegmentedControlProps<T>) {
  const containerRadius = size === 'xs' ? 'rounded-lg' : size === 'sm' ? 'rounded-lg' : 'rounded-xl';
  const itemClass =
    size === 'xs'
      ? 'rounded-md px-2 py-0.5 text-[10.5px] font-semibold uppercase'
      : size === 'sm'
        ? 'rounded-[7px] px-2 py-1 text-[11px] font-medium'
        : fullWidth
          ? 'rounded-[9px] px-1.5 py-1.5 text-[12px] font-medium'
          : 'rounded-[9px] px-2.5 py-1.5 text-[12px] font-medium';

  return (
    <div
      className={`${
        fullWidth ? 'grid' : 'inline-flex'
      } ${containerRadius} bg-black/[0.06] dark:bg-black/35 border border-black/[0.04] dark:border-white/[0.06] p-0.5 ${className}`}
      style={fullWidth ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` } : undefined}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`${itemClass} whitespace-nowrap truncate transition-all cursor-pointer ${
              active
                ? 'bg-white dark:bg-[#48484a] text-[#1d1d1f] dark:text-white shadow-sm dark:ring-1 dark:ring-white/10'
                : 'text-[#515154] dark:text-[#a1a1a6] hover:text-[#1d1d1f] dark:hover:text-white'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

interface FormattedTextProps {
  text: string;
  className?: string;
  multiLineClassName?: string;
  trailing?: React.ReactNode;
}

/**
 * Renders plain or multi-line/multi-paragraph text while preserving both
 * single line breaks (\n) and paragraph breaks (\n\n) with clear visual rhythm.
 */
export function FormattedText({
  text,
  className = '',
  multiLineClassName,
  trailing,
}: FormattedTextProps) {
  const normalized = text.replace(/\r\n?/g, '\n');

  if (!normalized.includes('\n')) {
    return (
      <p className={`break-words ${className}`}>
        {normalized}
        {trailing}
      </p>
    );
  }

  const paragraphs = normalized.split(/\n{2,}/);

  return (
    <div className={`space-y-2.5 break-words ${multiLineClassName ?? className}`}>
      {paragraphs.map((para, pIdx) => {
        const lines = para.split('\n');
        const isLastParagraph = pIdx === paragraphs.length - 1;
        return (
          <div key={pIdx} className="space-y-1">
            {lines.map((line, lIdx) => {
              const isVeryLast = isLastParagraph && lIdx === lines.length - 1;
              return (
                <p key={lIdx} className="min-h-[1em]">
                  {line}
                  {isVeryLast ? trailing : null}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
