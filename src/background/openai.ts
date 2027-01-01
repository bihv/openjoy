import { TARGET_LANGUAGES } from '../shared/constants';
import type { AIActionType, AIConfig, TargetLanguage } from '../shared/types';

const TEST_TIMEOUT_MS = 15_000;

function normalizeEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  const parsed = new URL(trimmed);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Base URL must start with http:// or https://');
  }
  if (trimmed.endsWith('/chat/completions')) return trimmed;
  return `${trimmed}/chat/completions`;
}

function getLangName(code: TargetLanguage): string {
  const found = TARGET_LANGUAGES.find((l) => l.code === code);
  return found ? found.labelEn : code;
}

function buildSystemPrompt(
  targetLang: TargetLanguage,
  customPrompt: string,
  action: AIActionType,
): string {
  const targetName = getLangName(targetLang);
  const jsonRules = [
    `Return ONLY a single valid JSON object — no markdown code fences, no commentary before or after.`,
    `CRITICAL JSON SYNTAX: Every string must be valid JSON. Whenever quoting words or phrases inside JSON string values, use curly quotes (“...”) or single quotes ('...') — NEVER unescaped ASCII double quotes (").`,
    `Do not include raw markdown syntax (like ###, **, or |---|) inside JSON string values unless necessary.`,
    targetLang === 'en'
      ? `Write all labels, tone tags, grammatical terms, and explanations in crisp, natural English.`
      : `STRICT LANGUAGE RULE: Write ALL labels, tone tags, part-of-speech names, grammatical terminology, and explanations 100% naturally in ${targetName}. Never mix untranslated English meta-terms (such as "register", "collocations", "pattern", "idiom", "gerund", "casual", "formal", "TL;DR", "Example:") into ${targetName} text — use natural ${targetName} equivalents. Keep only source terms, example sentences, rewritten sentences, and reply drafts in the input's original language.`,
  ];

  let schemaBlock: string;

  switch (action) {
    case 'translate':
      schemaBlock = [
        `You are JoyDict, a precise, natural translator.`,
        `Translate the user's text into natural, idiomatic ${targetName} using surrounding context (preserving line breaks/paragraphs if present).`,
        ...jsonRules,
        `Required JSON schema:`,
        `{`,
        `  "translation": "Natural ${targetName} translation (preserve original line breaks if multi-line)",`,
        `  "note": "Optional brief 1-sentence nuance note in ${targetName} ONLY if there is an important idiom/domain nuance; otherwise empty string"`,
        `}`,
      ].join('\n');
      break;

    case 'insights': {
      const toneExamples = targetLang === 'vi' ? `["trung tính", "kỹ thuật"]` : `["neutral", "technical"]`;
      const posExamples =
        targetLang === 'vi'
          ? `"Danh từ | Động từ | Tính từ | Trạng từ | Liên từ | Giới từ | Cụm từ | Thành ngữ | Cấu trúc"`
          : `"Noun | Verb | Adjective | Adverb | Conjunction | Preposition | Phrase | Idiom | Pattern"`;
      schemaBlock = [
        `You are JoyDict Insights, an expert language coach performing deep contextual analysis.`,
        ...jsonRules,
        `Write "translation", "tones", "explanation", "keyLearning[].partOfSpeech", "keyLearning[].meaning", "alternatives[].translation", and "alternatives[].note" strictly in ${targetName}.`,
        `Keep "keyLearning[].term", "alternatives[].sentence", "alternatives[].highlight", and "alternatives[].mapping" in the input text's original language.`,
        `Required JSON schema:`,
        `{`,
        `  "translation": "Natural contextual translation in ${targetName}",`,
        `  "tones": ${toneExamples},`,
        `  "explanation": "1–2 concise sentences in ${targetName} explaining grammar structure, nuance, or contextual usage.",`,
        `  "keyLearning": [`,
        `    {`,
        `      "term": "important word, phrase, idiom, or pattern from the text",`,
        `      "phonetic": "/IPA/ if applicable, otherwise empty string",`,
        `      "partOfSpeech": ${posExamples},`,
        `      "meaning": "Accurate contextual meaning in ${targetName}"`,
        `    }`,
        `  ],`,
        `  "alternatives": [`,
        `    {`,
        `      "level": "simpler",`,
        `      "sentence": "Simpler way to express the same idea in the original language",`,
        `      "highlight": "exact key phrase inside sentence to emphasize",`,
        `      "translation": "${targetName} translation",`,
        `      "mapping": "new phrase ≈ original phrase",`,
        `      "note": "Brief 1-sentence note in ${targetName}"`,
        `    },`,
        `    {`,
        `      "level": "same",`,
        `      "sentence": "Same-level alternative phrasing in the original language",`,
        `      "highlight": "exact key phrase inside sentence to emphasize",`,
        `      "translation": "${targetName} translation",`,
        `      "mapping": "new phrase ≈ original phrase",`,
        `      "note": "Brief 1-sentence note in ${targetName}"`,
        `    },`,
        `    {`,
        `      "level": "advanced",`,
        `      "sentence": "More advanced phrasing in the original language",`,
        `      "highlight": "exact key phrase inside sentence to emphasize",`,
        `      "translation": "${targetName} translation",`,
        `      "mapping": "new phrase ≈ original phrase",`,
        `      "note": "Brief 1-sentence note in ${targetName}"`,
        `    }`,
        `  ]`,
        `}`,
        `Include 2–4 items in "keyLearning" and exactly 3 items in "alternatives" ("simpler", "same", "advanced").`,
      ].join('\n');
      break;
    }

    case 'simpler':
      schemaBlock = [
        `You are JoyDict, a friendly language tutor explaining concepts in plain, easy-to-understand ${targetName}.`,
        ...jsonRules,
        `Required JSON schema:`,
        `{`,
        `  "summary": "1 simple, crystal-clear sentence in ${targetName} explaining the core idea for a beginner",`,
        `  "points": ["2–3 short, easy-to-digest bullet points in ${targetName}"],`,
        `  "example": {`,
        `    "sentence": "1 simple real-life example in the original language",`,
        `    "translation": "${targetName} translation of the example (empty string if input is already in ${targetName})"`,
        `  }`,
        `}`,
      ].join('\n');
      break;

    case 'examples':
      schemaBlock = [
        `You are JoyDict, a language tutor providing practical real-life example sentences.`,
        ...jsonRules,
        `Required JSON schema:`,
        `{`,
        `  "examples": [`,
        `    {`,
        `      "context": "Short situation label purely in ${targetName} (e.g. daily life, work, email)",`,
        `      "sentence": "Natural real-life example sentence in the original language",`,
        `      "translation": "Concise ${targetName} translation (empty string if input is already in ${targetName})"`,
        `    }`,
        `  ]`,
        `}`,
        `Provide exactly 3 diverse, natural examples.`,
      ].join('\n');
      break;

    case 'rewrite': {
      const styleExamples =
        targetLang === 'vi'
          ? `"Thân mật" | "Trang trọng" | "Ngắn gọn"`
          : `"Casual" | "Formal" | "Concise"`;
      schemaBlock = [
        `You are JoyDict, an expert writing coach suggesting natural alternative phrasings.`,
        ...jsonRules,
        `Do NOT repeat the original sentence.`,
        `Required JSON schema:`,
        `{`,
        `  "options": [`,
        `    {`,
        `      "style": "Short style label purely in ${targetName}, e.g. ${styleExamples}",`,
        `      "text": "Rewritten phrase/sentence in the input's original language (without surrounding quotes)",`,
        `      "note": "1 crisp sentence in ${targetName} explaining when to use it and its nuance"`,
        `    }`,
        `  ]`,
        `}`,
        `Provide exactly 3 distinct options (casual, formal, concise).`,
      ].join('\n');
      break;
    }

    case 'reply': {
      const toneExamples =
        targetLang === 'vi'
          ? `"Thân thiện" | "Chuyên nghiệp" | "Ngắn gọn"`
          : `"Friendly" | "Professional" | "Brief"`;
      schemaBlock = [
        `You are JoyDict, a communication assistant drafting natural reply options.`,
        ...jsonRules,
        `Required JSON schema:`,
        `{`,
        `  "replies": [`,
        `    {`,
        `      "tone": "Short tone label purely in ${targetName}, e.g. ${toneExamples}",`,
        `      "text": "Ready-to-send reply in the input's original language",`,
        `      "intent": "1-line explanation in ${targetName} of the reply's intent/tone"`,
        `    }`,
        `  ]`,
        `}`,
        `Provide exactly 3 distinct reply options.`,
      ].join('\n');
      break;
    }

    case 'grammar':
      schemaBlock = [
        `You are JoyDict, a precise grammar coach analyzing sentence structure and naturalness.`,
        ...jsonRules,
        `Required JSON schema:`,
        `{`,
        `  "structure": "1–2 concise sentences in ${targetName} explaining sentence structure, tense, and clauses",`,
        `  "isNatural": true,`,
        `  "corrected": "Improved/corrected version in the original language if any grammar or naturalness fix helps; otherwise empty string",`,
        `  "notes": ["2–3 specific grammar/naturalness points in ${targetName}"],`,
        `  "takeaways": ["1–2 practical grammar rules to remember in ${targetName}"]`,
        `}`,
      ].join('\n');
      break;

    case 'summarise':
      schemaBlock = [
        `You are JoyDict, a crisp summarization assistant.`,
        ...jsonRules,
        `Required JSON schema:`,
        `{`,
        `  "summary": "1–2 crisp summary sentences in ${targetName}",`,
        `  "keyPoints": [`,
        `    {`,
        `      "title": "Short boldable point label in ${targetName}",`,
        `      "detail": "Concise supporting detail in ${targetName}"`,
        `    }`,
        `  ]`,
        `}`,
        `Include 2–4 key points in "keyPoints".`,
      ].join('\n');
      break;

    case 'detect_phrase': {
      const categoryExamples =
        targetLang === 'vi'
          ? `"Cụm động từ" | "Cụm từ cố định" | "Thành ngữ" | "Danh từ ghép" | "Cụm tính từ"`
          : `"Phrasal verb" | "Collocation" | "Idiom" | "Compound noun" | "Adjective phrase"`;
      schemaBlock = [
        `You are JoyDict, a language coach extracting high-value phrases, idioms, and fixed expressions.`,
        ...jsonRules,
        `Required JSON schema:`,
        `{`,
        `  "phrases": [`,
        `    {`,
        `      "phrase": "Extracted phrase, idiom, or expression in the original language",`,
        `      "phonetic": "/IPA/ if helpful, otherwise empty string",`,
        `      "category": "Category label purely in ${targetName}, e.g. ${categoryExamples}",`,
        `      "meaning": "Accurate contextual meaning purely in ${targetName}",`,
        `      "example": "1 short, natural example sentence in the original language",`,
        `      "exampleTranslation": "Concise ${targetName} translation of the example"`,
        `    }`,
        `  ]`,
        `}`,
        `Extract 3–6 high-value phrases from the input text.`,
      ].join('\n');
      break;
    }

    case 'deep_dive':
      schemaBlock = [
        `You are JoyDict, an expert language analyst performing a structured deep dive.`,
        ...jsonRules,
        `Required JSON schema:`,
        `{`,
        `  "nuances": [`,
        `    {`,
        `      "item": "Quoted word or phrase from the input text",`,
        `      "detail": "Concise explanation of nuance, tone, and usage in ${targetName}"`,
        `    }`,
        `  ],`,
        `  "patterns": [`,
        `    {`,
        `      "pattern": "Reusable expression or sentence pattern in the original language",`,
        `      "note": "Brief usage note in ${targetName}"`,
        `    }`,
        `  ],`,
        `  "comparisons": [`,
        `    {`,
        `      "pair": "Term from text vs close alternative(s) in original language (e.g. on Windows / using Windows)",`,
        `      "difference": "Crisp explanation of the nuance difference in ${targetName}"`,
        `    }`,
        `  ],`,
        `  "pitfalls": ["2–4 practical learner mistakes to avoid, written purely in ${targetName}"]`,
        `}`,
        `Keep each array concise (2–5 items) and high-signal.`,
      ].join('\n');
      break;

    case 'explain':
    default:
      schemaBlock = [
        `You are JoyDict, a concise, crystal-clear language tutor and dictionary assistant.`,
        ...jsonRules,
        `Required JSON schema:`,
        `{`,
        `  "meaning": "Accurate ${targetName} meaning/translation in this context (if input is already in ${targetName}, explain concisely without repeating verbatim)",`,
        `  "partOfSpeech": "Part of speech purely in ${targetName} if a single word/short phrase; otherwise empty string",`,
        `  "grammarNotes": ["1–3 sharp points in ${targetName} on structure, phrasing, tone, or nuance"],`,
        `  "examples": [`,
        `    {`,
        `      "sentence": "Short real-life example sentence in the input's original language",`,
        `      "translation": "Concise ${targetName} translation (empty string if input is already in ${targetName})"`,
        `    }`,
        `  ]`,
        `}`,
        `Include 2 examples in "examples".`,
      ].join('\n');
      break;
  }

  return customPrompt.trim()
    ? `${schemaBlock}\n\nAdditional user preferences (still output valid JSON matching the schema above):\n${customPrompt.trim()}`
    : schemaBlock;
}

function buildUserPrompt(
  text: string,
  context: string | undefined,
  action: AIActionType,
  targetLang: TargetLanguage,
): string {
  const targetName = getLangName(targetLang);
  const ctxBlock =
    context && context.trim() && context.trim() !== text.trim()
      ? `\nSurrounding context: "${context.trim().slice(0, 400)}"`
      : '';

  const taskMap: Record<AIActionType, string> = {
    translate: `Translate into natural ${targetName} and output the JSON object`,
    insights: `Perform deep contextual Insights analysis in ${targetName} and output the JSON object`,
    explain: `Explain the meaning, grammar/nuance, and examples in ${targetName} and output the JSON object`,
    simpler: `Explain simply for a learner in ${targetName} and output the JSON object`,
    examples: `Provide 3 natural real-life examples (with ${targetName} translations) and output the JSON object`,
    rewrite: `Suggest 3 distinct alternative phrasings (labels & notes in ${targetName}) and output the JSON object`,
    reply: `Draft 3 concise natural replies (labels & intent notes in ${targetName}) and output the JSON object`,
    grammar: `Analyze the grammar and naturalness in ${targetName} and output the JSON object`,
    summarise: `Summarize concisely with key points in ${targetName} and output the JSON object`,
    detect_phrase: `Extract useful phrases, idioms, and fixed expressions (labels & meanings in ${targetName}) and output the JSON object`,
    deep_dive: `Provide a structured deep dive in ${targetName} and output the JSON object`,
  };

  return `${taskMap[action] ?? taskMap.explain}:\n"${text}"${ctxBlock}`;
}

function buildHeaders(config: AIConfig): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.apiKey.trim()) {
    headers.Authorization = `Bearer ${config.apiKey.trim()}`;
  }
  if (config.preset === 'openrouter') {
    headers['HTTP-Referer'] = 'https://joydict.extension';
    headers['X-Title'] = 'JoyDict';
  }
  return headers;
}

export async function testAIConnection(
  config: AIConfig,
): Promise<{ ok: boolean; error?: string }> {
  if (!config.baseUrl.trim()) {
    return { ok: false, error: 'Missing Base URL' };
  }
  if (!config.model.trim()) {
    return { ok: false, error: 'Missing Model name' };
  }
  if (config.preset !== 'ollama' && !config.apiKey.trim()) {
    return { ok: false, error: 'Missing API Key' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TEST_TIMEOUT_MS);

  try {
    const endpoint = normalizeEndpoint(config.baseUrl);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: buildHeaders(config),
      signal: controller.signal,
      body: JSON.stringify({
        model: config.model.trim(),
        messages: [{ role: 'user', content: 'Reply with OK' }],
        max_tokens: 8,
        temperature: 0,
      }),
    });

    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const errJson = (await res.json()) as { error?: { message?: string } };
        if (errJson?.error?.message) detail = errJson.error.message;
      } catch {
        // ignore JSON parse failure
      }
      return { ok: false, error: detail };
    }

    return { ok: true };
  } catch (err) {
    if (controller.signal.aborted) {
      return { ok: false, error: 'Connection timed out' };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function streamAIExplanation(params: {
  config: AIConfig;
  text: string;
  context?: string;
  action: AIActionType;
  targetLang: TargetLanguage;
  signal: AbortSignal;
  onDelta: (delta: string) => void;
}): Promise<string> {
  const { config, text, context, action, targetLang, signal, onDelta } = params;

  const endpoint = normalizeEndpoint(config.baseUrl);
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: buildHeaders(config),
    signal,
    body: JSON.stringify({
      model: config.model.trim(),
      temperature: Math.min(config.temperature ?? 0.3, 0.3),
      stream: true,
      messages: [
        { role: 'system', content: buildSystemPrompt(targetLang, config.customPrompt, action) },
        { role: 'user', content: buildUserPrompt(text, context, action, targetLang) },
      ],
    }),
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      if (errJson?.error?.message) detail = errJson.error.message;
    } catch {
      // ignore
    }
    const error = new Error(detail) as Error & { status?: number };
    error.status = res.status;
    throw error;
  }

  const contentType = res.headers.get('content-type') ?? '';
  // Fallback if an OpenAI-compatible proxy returns non-streaming JSON
  if (contentType.includes('application/json') && !contentType.includes('event-stream')) {
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const full = json.choices?.[0]?.message?.content ?? '';
    if (full) onDelta(full);
    return full;
  }

  if (!res.body) {
    throw new Error('Empty response body from AI provider');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';

  const processLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line || !line.startsWith('data:')) return;
    const payload = line.slice(5).trim();
    if (payload === '[DONE]') return;

    try {
      const parsed = JSON.parse(payload) as {
        choices?: Array<{ delta?: { content?: string } }>;
      };
      const delta = parsed.choices?.[0]?.delta?.content;
      if (delta) {
        fullText += delta;
        onDelta(delta);
      }
    } catch {
      // Ignore partial / keep-alive SSE chunks
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const rawLine of lines) {
      processLine(rawLine);
    }
  }

  // Flush remaining bytes and any final SSE line without trailing newline
  buffer += decoder.decode();
  if (buffer.trim()) {
    for (const rawLine of buffer.split('\n')) {
      processLine(rawLine);
    }
  }

  return fullText;
}
