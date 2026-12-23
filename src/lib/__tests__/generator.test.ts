import { describe, expect, it } from "vitest";
import { generateTypingWords } from "../words/generator";

describe("generateTypingWords", () => {
  it("produces identical word sequences when given the same seed", () => {
    const a = generateTypingWords({
      language: "id",
      textMode: "WORDS",
      durationSec: 30,
      seed: 4242,
      includePunctuation: true,
      includeNumbers: true,
    });
    const b = generateTypingWords({
      language: "id",
      textMode: "WORDS",
      durationSec: 30,
      seed: 4242,
      includePunctuation: true,
      includeNumbers: true,
    });
    expect(a.length).toBeGreaterThanOrEqual(90);
    expect(a).toEqual(b);
  });

  it("supports custom text mode and loops cleanly to cover timed tests", () => {
    const words = generateTypingWords({
      language: "id",
      textMode: "CUSTOM",
      durationSec: 15,
      customText: "cepat tepat menang",
    });
    expect(words.slice(0, 6)).toEqual([
      "cepat",
      "tepat",
      "menang",
      "cepat",
      "tepat",
      "menang",
    ]);
  });

  it("generates quotes in Indonesian and English", () => {
    const idQuote = generateTypingWords({
      language: "id",
      textMode: "QUOTE",
      durationSec: 30,
      seed: 7,
    });
    const enQuote = generateTypingWords({
      language: "en",
      textMode: "QUOTE",
      durationSec: 30,
      seed: 7,
    });
    expect(idQuote.length).toBeGreaterThanOrEqual(90);
    expect(enQuote.length).toBeGreaterThanOrEqual(90);
    expect(idQuote).not.toEqual(enQuote);
  });
});
