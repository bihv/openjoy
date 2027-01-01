import type {
  DictionaryMeaning,
  SynonymGroup,
  TargetLanguage,
  TranslationProviderId,
  WordExample,
} from '../../shared/types';

export interface TranslationProviderOutput {
  translation: string;
  detectedLang: string;
  phonetic?: string;
  alternatives: string[];
  /** Bilingual dictionary meanings returned directly by this translation provider. */
  bilingualMeanings: DictionaryMeaning[];
  /** Monolingual definitions & examples (shown in the dedicated Definition tab). */
  definitions: DictionaryMeaning[];
  /** Example sentences (shown in the Examples tab). */
  examples: WordExample[];
  /** Synonym groups by part of speech (shown in the Synonyms tab). */
  synonyms: SynonymGroup[];
  isSingleSegment: boolean;
}

export interface TranslationProvider {
  readonly id: TranslationProviderId;
  lookup(text: string, targetLang: TargetLanguage): Promise<TranslationProviderOutput>;
}

const POS_LOCALIZATION: Record<string, Record<string, string>> = {
  vi: {
    noun: 'danh từ',
    verb: 'động từ',
    adjective: 'tính từ',
    adverb: 'trạng từ',
    pronoun: 'đại từ',
    preposition: 'giới từ',
    conjunction: 'liên từ',
    interjection: 'thán từ',
    exclamation: 'thán từ',
    determiner: 'từ hạn định',
    article: 'mạo từ',
    numeral: 'số từ',
    abbreviation: 'viết tắt',
  },
  ja: {
    noun: '名詞',
    verb: '動詞',
    adjective: '形容詞',
    adverb: '副詞',
    pronoun: '代名詞',
    preposition: '前置詞',
    conjunction: '接続詞',
    interjection: '間投詞',
    exclamation: '感嘆詞',
    determiner: '限定詞',
    article: '冠詞',
    numeral: '数詞',
  },
  ko: {
    noun: '명사',
    verb: '동사',
    adjective: '형용사',
    adverb: '부사',
    pronoun: '대명사',
    preposition: '전치사',
    conjunction: '접속사',
    interjection: '감탄사',
    exclamation: '감탄사',
    determiner: '한정사',
    article: '관사',
    numeral: '수사',
  },
  zh: {
    noun: '名词',
    verb: '动词',
    adjective: '形容词',
    adverb: '副词',
    pronoun: '代词',
    preposition: '介词',
    conjunction: '连词',
    interjection: '感叹词',
    exclamation: '感叹词',
    determiner: '限定词',
    article: '冠词',
    numeral: '数词',
  },
  fr: {
    noun: 'nom',
    verb: 'verbe',
    adjective: 'adjectif',
    adverb: 'adverbe',
    pronoun: 'pronom',
    preposition: 'préposition',
    conjunction: 'conjonction',
    interjection: 'interjection',
    exclamation: 'exclamation',
    determiner: 'déterminant',
    article: 'article',
  },
  de: {
    noun: 'Substantiv',
    verb: 'Verb',
    adjective: 'Adjektiv',
    adverb: 'Adverb',
    pronoun: 'Pronomen',
    preposition: 'Präposition',
    conjunction: 'Konjunktion',
    interjection: 'Interjektion',
    exclamation: 'Ausruf',
    determiner: 'Artikelwort',
    article: 'Artikel',
  },
  es: {
    noun: 'sustantivo',
    verb: 'verbo',
    adjective: 'adjetivo',
    adverb: 'adverbio',
    pronoun: 'pronombre',
    preposition: 'preposición',
    conjunction: 'conjunción',
    interjection: 'interjección',
    exclamation: 'exclamación',
    determiner: 'determinante',
    article: 'artículo',
  },
};

export function localizePartOfSpeech(pos: string, targetLang: string): string {
  const baseLang = targetLang.toLowerCase().split('-')[0];
  return POS_LOCALIZATION[baseLang]?.[pos.toLowerCase()] ?? pos;
}

export function normalizeTranslatedText(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[^\S\n]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
