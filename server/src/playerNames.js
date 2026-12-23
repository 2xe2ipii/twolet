// Which names players may use. Everyone in a Room sees them, so they can't
// contain a word from blocked-words.txt, even a disguised one. Only whole words
// count, so "Raccoon" is fine. The README in server/data lists the word files.
const { isWord, readWords } = require("./dictionary");

const allowedNames = new Set(readWords("allowed-names.txt"));

/** Matches any blocked word, with any of its letters repeated. */
const BLOCKED_WORD = new RegExp(
  `^(?:${readWords("blocked-words.txt")
    .filter((word) => !allowedNames.has(word))
    .map((word) =>
      word.replace(/(.)\1*/g, (run) => `${run[0]}{${run.length},}`)
    )
    .join("|")})$`
);

// Letters that look like ours but aren't. Accents need no entry.
const LOOKALIKE_LETTERS = {
  ...{ а: "a", е: "e", о: "o", р: "p", с: "c", у: "y", х: "x", і: "i" },
  ...{ ј: "j", ѕ: "s", к: "k", ο: "o", α: "a", ι: "i", κ: "k", ν: "v" },
  ...{ ρ: "p", ø: "o", ł: "l", ı: "i", ɡ: "g", ƒ: "f", ᴀ: "a", ʙ: "b" },
  ...{ ᴄ: "c", ᴅ: "d", ᴇ: "e", ɢ: "g", ʜ: "h", ɪ: "i", ᴊ: "j", ᴋ: "k" },
  ...{ ʟ: "l", ᴍ: "m", ɴ: "n", ᴏ: "o", ᴘ: "p", ʀ: "r", ᴛ: "t", ᴜ: "u" },
  ...{ ᴡ: "w", ʏ: "y", ᴢ: "z" },
};

// "1" is missing because it can be an "i" or an "l".
const LETTER_BY_DIGIT = {
  0: "o",
  3: "e",
  4: "a",
  5: "s",
  6: "g",
  7: "t",
  8: "b",
  9: "g",
};
const LETTER_BY_SYMBOL = {
  "@": "a",
  $: "s",
  "!": "i",
  "¡": "i",
  "|": "i",
  "+": "t",
  "€": "e",
};
const LETTER_SYMBOLS = Object.keys(LETTER_BY_SYMBOL).join("");
const NEVER_A_LETTER = new RegExp(`[^\\p{L}\\p{N}${LETTER_SYMBOLS}]+`, "gu");

/** Letters in filled circles and squares, like 🅵, which NFKD leaves alone. */
const unboxLetter = (boxed) =>
  String.fromCharCode(97 + ((boxed.codePointAt(0) - 0x1f150) % 32));

const toPlainLetters = (name) =>
  name
    .normalize("NFKD")
    .replace(/[\p{M}\p{Cf}\p{Default_Ignorable_Code_Point}]/gu, "")
    .replace(/[\u{1f150}-\u{1f169}\u{1f170}-\u{1f189}]/gu, unboxLetter)
    .toLowerCase()
    .replace(/\p{L}/gu, (letter) => LOOKALIKE_LETTERS[letter] ?? letter);

/** What a word says once its numbers and symbols are read as letters. */
const readings = (word) => {
  if (/^\d{2,}\p{L}?$/u.test(word)) return []; // A number, like "900k"
  const read = word.replace(
    /[^\p{L}1]/gu,
    (c) => LETTER_BY_DIGIT[c] ?? LETTER_BY_SYMBOL[c] ?? c
  );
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

const isBlockedWord = (word) => {
  const [, letters, ending] = word.match(/^(\p{L}+)(\P{L}+)$/u) ?? [];
  if (letters) {
    if (BLOCKED_WORD.test(letters)) return true;
    // "Sam80" ends in a number, and "boon9" is a word without its "9".
    const isNumber = /^\d{2,}$/.test(ending) && !/^(.)\1*$/.test(ending);
    if (isNumber || isWord(letters)) return false;
  }
  // "sp1k3" is "spike", so don't trim it down to something worse.
  if (readings(word).some(isWord)) return false;
  return trimmings(word)
    .flatMap(readings)
    .some((reading) => BLOCKED_WORD.test(reading));
};

/** Every word that spaced-out letters could spell: "a f a g" gives "fag". */
const wordsFromSpacedLetters = (chunks) => {
  const words = [];
  for (let from = 0; from < chunks.length; from++) {
    let word = "";
    for (const chunk of chunks.slice(from)) {
      if (!/^(.)\1*$/u.test(chunk)) break;
      word += chunk;
      words.push(word);
    }
  }
  return words;
};

/** Every way to split a name into words, since symbols can join or separate. */
const wordsIn = (name) => {
  const chunks = name.split(/\s+/);
  return [
    ...wordsFromSpacedLetters(chunks),
    ...chunks.map((chunk) => chunk.replace(NEVER_A_LETTER, "")),
    ...name.split(NEVER_A_LETTER),
    ...name.split(/[^\p{L}\p{N}]+/u),
  ].filter(Boolean);
};

const isNameAllowed = (name) =>
  !wordsIn(toPlainLetters(name)).some(isBlockedWord);

/** The name as others will see it, or "" if it is empty or blocked. */
const usablePlayerName = (name) => {
  const clean = String(name || "")
    .trim()
    .slice(0, 16);
  return isNameAllowed(clean) ? clean : "";
};

module.exports = { isNameAllowed, usablePlayerName };
