import indonesianWordsJson from "./data/indonesian_1k.json";
import englishWordsJson from "./data/english_1k.json";
import codeWordsJson from "./data/code_words.json";
import quotesIdJson from "./data/quotes_id.json";
import quotesEnJson from "./data/quotes_en.json";
import type { LanguageCode, TextMode } from "@/db/schema";

interface WordlistFile {
  name: string;
  words: string[];
}

interface QuoteEntry {
  text: string;
  source?: string;
  length?: number;
  id?: number;
}

interface QuotesFile {
  language: string;
  quotes: QuoteEntry[];
}

const WORDLISTS: Record<LanguageCode, string[]> = {
  id: (indonesianWordsJson as WordlistFile).words.filter(Boolean),
  en: (englishWordsJson as WordlistFile).words.filter(Boolean),
  code: (codeWordsJson as WordlistFile).words.filter(Boolean),
};

const QUOTES: Record<"id" | "en", QuoteEntry[]> = {
  id: (quotesIdJson as QuotesFile).quotes.filter((q) => q.text?.trim()),
  en: (quotesEnJson as QuotesFile).quotes.filter((q) => q.text?.trim()),
};

const PUNCTUATION_ENDINGS = [".", ",", ",", "!", "?", ";", ":"];

export function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export interface GenerateWordsOptions {
  language: LanguageCode;
  textMode: TextMode;
  durationSec: number;
  customText?: string | null;
  includePunctuation?: boolean;
  includeNumbers?: boolean;
  seed?: number;
}

function sanitizeTokens(text: string): string[] {
  return text
    .replace(/\r?\n+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

export function generateTypingWords(options: GenerateWordsOptions): string[] {
  const {
    language,
    textMode,
    durationSec,
    customText,
    includePunctuation = false,
    includeNumbers = false,
    seed = Math.floor(Math.random() * 1_000_000_000),
  } = options;

  const rand = mulberry32(seed);
  // Ensure even ultra-fast typists (~240 WPM = 4 words/sec) never run out of words
  const targetWordCount = Math.max(90, Math.min(600, Math.ceil(durationSec * 4.5)));

  if (textMode === "CUSTOM" && customText && customText.trim().length > 0) {
    const baseTokens = sanitizeTokens(customText);
    if (baseTokens.length > 0) {
      const result: string[] = [];
      while (result.length < targetWordCount) {
        result.push(...baseTokens);
      }
      return result.slice(0, targetWordCount);
    }
  }

  if (textMode === "QUOTE") {
    const quotePool = language === "id" ? QUOTES.id : QUOTES.en;
    if (quotePool.length > 0) {
      const result: string[] = [];
      let guard = 0;
      while (result.length < targetWordCount && guard < 40) {
        const picked = quotePool[Math.floor(rand() * quotePool.length)];
        const tokens = sanitizeTokens(picked.text);
        result.push(...tokens);
        guard++;
      }
      return result.slice(0, targetWordCount);
    }
  }

  const pool = WORDLISTS[language] ?? WORDLISTS.id;
  const words: string[] = [];
  let prev = "";
  let capitalizeNext = includePunctuation;

  for (let i = 0; i < targetWordCount; i++) {
    if (includeNumbers && i > 0 && rand() < 0.08) {
      const num = Math.floor(rand() * 990) + 10;
      words.push(String(num));
      prev = String(num);
      capitalizeNext = false;
      continue;
    }

    let word = pool[Math.floor(rand() * pool.length)];
    let tries = 0;
    while (word === prev && tries < 5) {
      word = pool[Math.floor(rand() * pool.length)];
      tries++;
    }
    prev = word;

    if (includePunctuation && language !== "code") {
      if (capitalizeNext && word.length > 0) {
        word = word.charAt(0).toUpperCase() + word.slice(1);
        capitalizeNext = false;
      }
      if (rand() < 0.14) {
        const punct =
          PUNCTUATION_ENDINGS[Math.floor(rand() * PUNCTUATION_ENDINGS.length)];
        word = `${word}${punct}`;
        if (punct === "." || punct === "!" || punct === "?") {
          capitalizeNext = true;
        }
      }
    }

    words.push(word);
  }

  return words;
}
