import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from './i18n';
import { isAIConfigured } from './storage';
import type {
  AIActionType,
  AIStreamResponse,
  TargetLanguage,
  UILanguage,
  UserSettings,
} from './types';

export interface StartAIStreamParams {
  text: string;
  context?: string;
  action?: AIActionType;
  targetLang?: TargetLanguage;
  settings: UserSettings;
}

/**
 * Shared React hook for streaming OpenAI-compatible responses over a Chrome runtime Port.
 * Handles cancellation, unexpected port disconnects, and unmount cleanup safely.
 */
export function useAIStream(uiLang: UILanguage) {
  const [loading, setLoading] = useState(false);
  const [content, setContent] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [noKey, setNoKey] = useState(false);
  const [action, setAction] = useState<AIActionType>('explain');

  const portRef = useRef<chrome.runtime.Port | null>(null);
  const uiLangRef = useRef<UILanguage>(uiLang);
  uiLangRef.current = uiLang;

  const stop = useCallback(() => {
    if (portRef.current) {
      try {
        portRef.current.disconnect();
      } catch {
        // ignore if port already disconnected
      }
      portRef.current = null;
    }
    setLoading(false);
  }, []);

  const reset = useCallback(() => {
    stop();
    setContent('');
    setError(null);
    setNoKey(false);
    setAction('explain');
  }, [stop]);

  useEffect(() => stop, [stop]);

  const start = useCallback(
    ({
      text,
      context,
      action: nextAction = 'explain',
      targetLang,
      settings,
    }: StartAIStreamParams) => {
      stop();
      setAction(nextAction);
      setError(null);
      setNoKey(false);
      setContent('');

      if (!isAIConfigured(settings)) {
        setNoKey(true);
        return;
      }

      setLoading(true);
      let settled = false;

      try {
        const port = chrome.runtime.connect({ name: 'joydict-ai-stream' });
        portRef.current = port;

        port.onMessage.addListener((msg: AIStreamResponse) => {
          if (portRef.current !== port) return;
          if (msg.type === 'CHUNK') {
            setContent((prev) => prev + msg.delta);
          } else if (msg.type === 'DONE') {
            settled = true;
            setContent(msg.fullText);
            setLoading(false);
          } else if (msg.type === 'ERROR') {
            settled = true;
            setLoading(false);
            if (msg.code === 'NO_KEY') {
              setNoKey(true);
            } else {
              setError(msg.error);
            }
          }
        });

        port.onDisconnect.addListener(() => {
          if (portRef.current !== port) return;
          portRef.current = null;
          setLoading(false);
          if (!settled) {
            setError(t(uiLangRef.current, 'aiStreamInterrupted'));
          }
        });

        port.postMessage({
          type: 'AI_EXPLAIN',
          text,
          context,
          action: nextAction,
          targetLang: targetLang ?? settings.targetLang,
        });
      } catch (err) {
        portRef.current = null;
        setLoading(false);
        setError(err instanceof Error ? err.message : 'Connection failed');
      }
    },
    [stop],
  );

  return {
    loading,
    content,
    error,
    noKey,
    action,
    start,
    stop,
    reset,
  };
}
