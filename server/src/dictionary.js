// What counts as a word, and which Letter Pairs those words can answer.
// The word lists are in server/data; its README says where they come from.
const fs = require("fs");
const path = require("path");
const { FAIR_PAIR_EVERYDAY_ANSWERS } = require("./matchSettings");

const readWords = (file) =>
  fs
    .readFileSync(path.join(__dirname, "../data", file), "utf8")
    .split("\n")
    .map((line) => line.trim().toLowerCase())
    .filter((line) => line && !line.startsWith("#"));

const pairKey = (letter1, letter2) =>
  [letter1.toLowerCase(), letter2.toLowerCase()].sort().join("");

/** For each Letter Pair, the lengths of its Answers, longest first. */
function answerLengthsByPair(words) {
  const lengths = new Map();
  for (const word of words) {
    const key = pairKey(word[0], word[word.length - 1]);
    if (!lengths.has(key)) lengths.set(key, []);
    lengths.get(key).push(word.length);
  }
  for (const list of lengths.values()) list.sort((a, b) => b - a);
  return lengths;
}

const hasAtLeast = (lengths, count, letterPair, minAnswerLength) =>
  (lengths.get(pairKey(...letterPair))?.[count - 1] ?? 0) >= minAnswerLength;

/**
 * A word is real if it is in `words` or `added`, and not in `blocked`. Of
 * those, the ones in `added` or `everyday` are the everyday words.
 */
function buildDictionary({
  words = [],
  added = [],
  blocked = [],
  everyday = [],
}) {
  const realWords = new Set([...words, ...added]);
  for (const word of blocked) realWords.delete(word);
  const everydayWords = new Set(
    [...everyday, ...added].filter((word) => realWords.has(word))
  );

  const allAnswers = answerLengthsByPair(realWords);
  const everydayAnswers = answerLengthsByPair(everydayWords);

  return {
    isWord: (word) => realWords.has(word),

    /** Whether any word at all answers this Letter Pair. */
    hasAnswer: (letterPair, minAnswerLength) =>
      hasAtLeast(allAnswers, 1, letterPair, minAnswerLength),

    /** Whether players can be expected to think of an Answer in time. */
    isFairPair: (letterPair, minAnswerLength) =>
      hasAtLeast(
        everydayAnswers,
        FAIR_PAIR_EVERYDAY_ANSWERS,
        letterPair,
        minAnswerLength
      ),
  };
}

module.exports = {
  readWords,
  buildDictionary,
  ...buildDictionary({
    words: readWords("dictionary-words.txt"),
    added: readWords("added-words.txt"),
    blocked: readWords("blocked-words.txt"),
    everyday: readWords("everyday-words.txt"),
  }),
};
