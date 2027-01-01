import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Mic,
  Play,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { t } from '../../shared/i18n';
import type { UILanguage } from '../../shared/types';
import { ToggleSwitch } from '../../shared/ui';
import type { AnchorRect } from '../selection';
import {
  compareSpeechToTarget,
  mapTrackLangToSpeechLocale,
  type SpeechComparisonResult,
} from './speechDiff';
import { formatTimestamp } from './subtitleParser';
import type { SubtitleCue } from './types';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

interface ShadowingTabProps {
  cues: SubtitleCue[];
  activeCueIndex: number;
  primaryLangCode?: string;
  autoRecord: boolean;
  lang: UILanguage;
  onToggleAutoRecord: () => void;
  onPlayOriginalCue: (cue: SubtitleCue, onFinished?: () => void) => void;
  onPauseVideo: () => void;
  onExplainCue: (cue: SubtitleCue, rect: AnchorRect) => void;
}

export function ShadowingTab({
  cues,
  activeCueIndex,
  primaryLangCode,
  autoRecord,
  lang,
  onToggleAutoRecord,
  onPlayOriginalCue,
  onPauseVideo,
  onExplainCue,
}: ShadowingTabProps) {
  const [cuePos, setCuePos] = useState<number>(() => Math.max(0, activeCueIndex));
  const [blurPrompt, setBlurPrompt] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isPlayingMine, setIsPlayingMine] = useState(false);
  const [spokenText, setSpokenText] = useState('');
  const [comparison, setComparison] = useState<SpeechComparisonResult | null>(null);
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const playbackAudioRef = useRef<HTMLAudioElement | null>(null);
  const recordingUrlRef = useRef<string | null>(null);

  const speechSupported = Boolean(getSpeechRecognitionCtor());

  useEffect(() => {
    if (cues.length === 0) {
      setCuePos(0);
      return;
    }
    setCuePos((prev) => Math.min(prev, cues.length - 1));
  }, [cues]);

  const currentCue = cues[cuePos] ?? null;

  const stopRecordingInternal = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((tr) => tr.stop());
      mediaStreamRef.current = null;
    }
    setIsRecording(false);
  }, []);

  const stopPlaybackMine = useCallback(() => {
    if (playbackAudioRef.current) {
      playbackAudioRef.current.pause();
      playbackAudioRef.current.currentTime = 0;
      playbackAudioRef.current = null;
    }
    setIsPlayingMine(false);
  }, []);

  const clearRecordingUrl = useCallback(() => {
    if (recordingUrlRef.current) {
      URL.revokeObjectURL(recordingUrlRef.current);
      recordingUrlRef.current = null;
    }
    setRecordingUrl(null);
  }, []);

  // Reset attempt when moving to another cue
  useEffect(() => {
    stopRecordingInternal();
    stopPlaybackMine();
    clearRecordingUrl();
    setSpokenText('');
    setComparison(null);
    setMicError(null);
  }, [currentCue?.id, stopRecordingInternal, stopPlaybackMine, clearRecordingUrl]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      stopRecordingInternal();
      stopPlaybackMine();
      clearRecordingUrl();
    };
  }, [stopRecordingInternal, stopPlaybackMine, clearRecordingUrl]);

  const startRecording = useCallback(async () => {
    if (!currentCue) return;
    stopPlaybackMine();
    clearRecordingUrl();
    onPauseVideo();
    setMicError(null);
    setSpokenText('');
    setComparison(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      chunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        if (chunksRef.current.length > 0) {
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          const url = URL.createObjectURL(blob);
          recordingUrlRef.current = url;
          setRecordingUrl(url);
        }
      };

      recorder.start();
      setIsRecording(true);

      // Start live Web Speech API recognition in parallel when available
      const SpeechCtor = getSpeechRecognitionCtor();
      if (SpeechCtor) {
        try {
          const rec = new SpeechCtor();
          rec.lang = mapTrackLangToSpeechLocale(primaryLangCode);
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = (ev) => {
            let full = '';
            for (let i = 0; i < ev.results.length; i += 1) {
              const alt = ev.results[i]?.[0]?.transcript ?? '';
              full += (full ? ' ' : '') + alt.trim();
            }
            const clean = full.trim();
            setSpokenText(clean);
            if (clean) {
              setComparison(compareSpeechToTarget(currentCue.text, clean));
            }
          };
          rec.onerror = () => {
            // Keep MediaRecorder audio recording alive even if Web Speech API errors
          };
          rec.start();
          recognitionRef.current = rec;
        } catch {
          // Audio recording still works without SpeechRecognition
        }
      }
    } catch {
      setMicError(t(lang, 'shadowMicDenied'));
      setIsRecording(false);
    }
  }, [currentCue, primaryLangCode, lang, stopPlaybackMine, clearRecordingUrl, onPauseVideo]);

  const handleListenOriginal = useCallback(() => {
    if (!currentCue) return;
    stopRecordingInternal();
    stopPlaybackMine();
    onPlayOriginalCue(currentCue, () => {
      if (autoRecord) {
        void startRecording();
      }
    });
  }, [currentCue, autoRecord, onPlayOriginalCue, startRecording, stopRecordingInternal, stopPlaybackMine]);

  const handleTogglePlayMine = () => {
    if (!recordingUrl) return;
    if (isPlayingMine) {
      stopPlaybackMine();
      return;
    }
    onPauseVideo();
    const audio = new Audio(recordingUrl);
    playbackAudioRef.current = audio;
    setIsPlayingMine(true);
    audio.onended = () => {
      setIsPlayingMine(false);
      playbackAudioRef.current = null;
    };
    audio.onerror = () => {
      setIsPlayingMine(false);
      playbackAudioRef.current = null;
    };
    void audio.play().catch(() => setIsPlayingMine(false));
  };

  // Convenience shortcut 'R' while Shadowing tab is open (outside text inputs)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        if (isRecording) stopRecordingInternal();
        else void startRecording();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isRecording, startRecording, stopRecordingInternal]);

  if (!currentCue) {
    return (
      <div className="flex flex-col items-center justify-center h-full px-6 py-10 text-center text-[#86868b]">
        <p className="text-[13px] font-medium">{t(lang, 'videoNoCaptions')}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Top navigation & toggles */}
      <div className="shrink-0 px-3 py-2.5 border-b border-black/[0.06] dark:border-white/[0.08] space-y-2">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setCuePos((p) => (p > 0 ? p - 1 : cues.length - 1))}
              title={t(lang, 'shadowPrevCue')}
              className="p-1.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.1] dark:hover:bg-white/[0.14] transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 py-0.5 rounded-md bg-black/[0.06] dark:bg-white/[0.09] font-mono text-[11px]">
              {formatTimestamp(currentCue.start)} · {cuePos + 1}/{cues.length}
            </span>
            <button
              type="button"
              onClick={() => setCuePos((p) => (p < cues.length - 1 ? p + 1 : 0))}
              title={t(lang, 'shadowNextCue')}
              className="p-1.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.1] dark:hover:bg-white/[0.14] transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setBlurPrompt((v) => !v)}
              title={t(lang, 'shadowBlurPrompt')}
              className={`p-1.5 rounded-lg transition-colors ${
                blurPrompt
                  ? 'bg-[#007AFF]/15 text-[#007AFF]'
                  : 'bg-black/[0.05] dark:bg-white/[0.08] text-[#86868b]'
              }`}
            >
              {blurPrompt ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                onExplainCue(currentCue, {
                  left: r.left,
                  top: r.top,
                  right: r.right,
                  bottom: r.bottom,
                  width: r.width,
                  height: r.height,
                });
              }}
              title={t(lang, 'videoAIExplainLine')}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#007AFF]/10 hover:bg-[#007AFF] text-[#007AFF] hover:text-white text-[11px] font-medium transition-colors"
            >
              <Sparkles className="w-3 h-3" />
              <span>AI</span>
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11.5px]">
          <span className="text-[#6e6e73] dark:text-[#a1a1a6]">{t(lang, 'shadowAutoRecord')}</span>
          <ToggleSwitch
            checked={autoRecord}
            ariaLabel={t(lang, 'shadowAutoRecord')}
            onChange={onToggleAutoRecord}
          />
        </div>
      </div>

      {/* Main Shadowing Studio Body */}
      <div className="joydict-scroll flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
        {/* Sample Sentence Card */}
        <div className="rounded-2xl p-3.5 joydict-glass-card space-y-2">
          {comparison ? (
            <p className="text-[14.5px] leading-relaxed font-semibold flex flex-wrap gap-1">
              {comparison.words.map((w, idx) => (
                <span
                  key={idx}
                  className={`px-1 rounded ${
                    w.matched
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {w.text}
                </span>
              ))}
            </p>
          ) : (
            <p
              className={`text-[14.5px] leading-relaxed font-semibold text-[#1d1d1f] dark:text-[#f5f5f7] transition-[filter] ${
                blurPrompt ? 'blur-[5px] hover:blur-none cursor-pointer' : ''
              }`}
            >
              {currentCue.text}
            </p>
          )}

          {currentCue.translation && (
            <p className="text-[12.5px] leading-snug text-[#6e6e73] dark:text-[#a1a1a6]">
              {currentCue.translation}
            </p>
          )}
        </div>

        {/* Accuracy & Live Transcript Card */}
        {isRecording && (
          <div className="flex items-center gap-2 rounded-xl px-3 py-2 bg-rose-500/12 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-[12px] font-medium">
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
            <span>{t(lang, 'shadowRecording')}</span>
          </div>
        )}

        {comparison && (
          <div className="rounded-xl p-3 joydict-glass-card space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] font-semibold text-[#86868b]">
                {t(lang, 'shadowAccuracy')}
              </span>
              <span
                className={`text-[15px] font-bold ${
                  comparison.accuracy >= 80
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : comparison.accuracy >= 50
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {comparison.accuracy}%
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-black/[0.07] dark:bg-white/[0.1] overflow-hidden">
              <div
                style={{ width: `${comparison.accuracy}%` }}
                className={`h-full rounded-full transition-all duration-200 ${
                  comparison.accuracy >= 80
                    ? 'bg-emerald-500'
                    : comparison.accuracy >= 50
                      ? 'bg-amber-500'
                      : 'bg-rose-500'
                }`}
              />
            </div>
            {spokenText && (
              <div className="pt-1">
                <p className="text-[10.5px] uppercase tracking-wider text-[#86868b]">
                  {t(lang, 'shadowYourSpeech')}
                </p>
                <p className="text-[12.5px] text-[#1d1d1f] dark:text-[#e5e5ea] italic">
                  “{spokenText}”
                </p>
              </div>
            )}
          </div>
        )}

        {micError && (
          <div className="rounded-xl px-3 py-2 bg-rose-500/12 border border-rose-500/25 text-[12px] text-rose-700 dark:text-rose-300">
            {micError}
          </div>
        )}

        {!speechSupported && (
          <p className="text-[11.5px] text-[#86868b] leading-snug">
            {t(lang, 'shadowSpeechUnsupported')}
          </p>
        )}

        {!isRecording && !comparison && !micError && (
          <p className="text-[12px] text-[#86868b] leading-snug">{t(lang, 'shadowSpeakHint')}</p>
        )}
      </div>

      {/* Bottom Action Bar: Listen Original / Record / Play My Recording */}
      <div className="shrink-0 px-3 py-2.5 border-t border-black/[0.06] dark:border-white/[0.08] grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={handleListenOriginal}
          className="inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl bg-black/[0.06] dark:bg-white/[0.09] hover:bg-black/[0.11] dark:hover:bg-white/[0.15] text-[12px] font-semibold transition-colors"
        >
          <Volume2 className="w-3.5 h-3.5 text-[#007AFF]" />
          <span className="truncate">{t(lang, 'shadowListenOriginal')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (isRecording) stopRecordingInternal();
            else void startRecording();
          }}
          className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-white text-[12px] font-semibold shadow-sm transition-colors ${
            isRecording
              ? 'bg-rose-600 hover:bg-rose-700'
              : 'bg-[#007AFF] hover:bg-[#0066D6]'
          }`}
        >
          {isRecording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          <span className="truncate">
            {isRecording ? t(lang, 'shadowStopRecord') : t(lang, 'shadowRecord')}
          </span>
        </button>

        <button
          type="button"
          disabled={!recordingUrl}
          onClick={handleTogglePlayMine}
          className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-[12px] font-semibold transition-colors ${
            recordingUrl
              ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300'
              : 'bg-black/[0.04] dark:bg-white/[0.05] text-[#86868b] opacity-50 cursor-not-allowed'
          }`}
        >
          {isPlayingMine ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          <span className="truncate">
            {isPlayingMine ? t(lang, 'shadowStopMine') : t(lang, 'shadowPlayMine')}
          </span>
        </button>
      </div>
    </div>
  );
}
