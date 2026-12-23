// Which names players may use. Everyone in a Room sees them, so they can't
// contain a word from blocked-words.txt, even a disguised one. Only whole words
// count, so "Raccoon" is fine. The README in server/data lists the word files.
const { isWord, readWords } = require("./dictionary");

const realNames = new Set(readWords("allowed-names.txt"));

/** Matches any blocked word, with any of its letters repeated. */
const BLOCKED = new RegExp(
  `^(?:${readWords("blocked-words.txt")
    .filter((word) => !realNames.has(word))
    .map((word) =>
      word.replace(/(.)\1*/g, (run) => `${run[0]}{${run.length},}`)
    )
    .join("|")})$`
);

// Letters from other alphabets that look like ours. Accents need no entry.
const LOOKALIKE_LETTERS = {
  ...{ а: "a", е: "e", о: "o", р: "p", с: "c", у: "y", х: "x", і: "i" },
  ...{ ј: "j", ѕ: "s", к: "k", ο: "o", α: "a", ι: "i", κ: "k", ν: "v" },
  ...{ ρ: "p", ø: "o", ł: "l", ı: "i" },
};

// "1" is missing because it can be an "i" or an "l".
const LETTER_BY_SYMBOL = {
  ...{ 0: "o", 3: "e", 4: "a", 5: "s", 6: "g", 7: "t", 8: "b", 9: "g" },
  ...{ "@": "a", $: "s", "!": "i", "|": "i", "+": "t", "€": "e" },
};

const toPlainLetters = (name) =>
  name
    .normalize("NFKD")
    .replace(/[\p{M}\p{Cf}]/gu, "")
    .toLowerCase()
    .replace(/\p{L}/gu, (letter) => LOOKALIKE_LETTERS[letter] ?? letter);

/** What a word says once its numbers and symbols are read as letters. */
const readings = (word) => {
  if (/^\d{2,}\p{L}*$/u.test(word)) return []; // A number, like "900k"
  const read = word.replace(/[^\p{L}1]/gu, (c) => LETTER_BY_SYMBOL[c] ?? c);
  return [read.replaceAll("1", "i"), read.replaceAll("1", "l")];
};

/** The word, and what is left as numbers and symbols come off its ends. */
const trimmings = (word) => {
  const start = word.search(/\p{L}/u);
  if (start === -1) return [word];
  const end = word.length - word.match(/\P{L}*$/u)[0].length;
  const trimmed = [];
  for (let from = 0; from <= start; from++) {
    for (let to = end; to <= word.length; to++) {
      trimmed.push(word.slice(from, to));
    }
  }
  return trimmed;
};

const isBlockedWord = (word) =>
  // "sp1k3" is "spike", so don't trim it down to something worse.
  !readings(word).some(isWord) &&
  trimmings(word)
    .flatMap(readings)
    .some((reading) => BLOCKED.test(reading));

/** Joins letters that were spaced out, so "big f a g" gives "fag". */
const joinSpacedLetters = (chunks) =>
  chunks
    .map((chunk) => (/^(.)\1*$/u.test(chunk) ? chunk : " "))
    .join("")
    .split(" ");

/** Every way to split a name into words, since symbols can join or separate. */
const wordsIn = (name) => {
  const chunks = name.split(/\s+/);
  return [
    ...joinSpacedLetters(chunks),
    ...chunks.map((chunk) => chunk.replace(/[^\p{L}\p{N}@$!|+€]/gu, "")),
    ...name.split(/[^\p{L}\p{N}@$!|+€]+/u),
    ...name.split(/[^\p{L}\p{N}]+/u),
  ].filter(Boolean);
};

const isNameAllowed = (name) =>
  !wordsIn(toPlainLetters(name)).some(isBlockedWord);

const cleanPlayerName = (name) =>
  String(name || "")
    .trim()
    .slice(0, 16);

/** The name as others will see it, or "" if it is empty or blocked. */
const usablePlayerName = (name) => {
  const clean = cleanPlayerName(name);
  return isNameAllowed(clean) ? clean : "";
};

module.exports = { cleanPlayerName, isNameAllowed, usablePlayerName };
