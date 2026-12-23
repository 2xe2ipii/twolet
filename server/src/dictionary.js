// What counts as a word, and which Letter Pairs those words can answer.
const fs = require("fs");
const path = require("path");
const { FAIR_PAIR_EVERYDAY_ANSWERS } = require("./matchSettings");

const readWords = (file) =>
  fs
    .readFileSync(file, "utf8")
    .split("\n")
    .map((word) => word.trim())
    .filter(Boolean);

// Read check-word's list ourselves: its own check() runs the player's text as
// a regular expression, so symbols could match any word or crash the server.
const dictionary = new Set(
  readWords(require.resolve("check-word/words/en.txt"))
);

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

const allAnswers = answerLengthsByPair(dictionary);
const everydayAnswers = answerLengthsByPair(
  readWords(path.join(__dirname, "../data/everyday-words.txt"))
);

const hasAtLeast = (lengths, count, letterPair, minAnswerLength) =>
  (lengths.get(pairKey(...letterPair))?.[count - 1] ?? 0) >= minAnswerLength;

const isWord = (word) => dictionary.has(word);

/** Whether any word at all answers this Letter Pair. */
const hasAnswer = (letterPair, minAnswerLength) =>
  hasAtLeast(allAnswers, 1, letterPair, minAnswerLength);

/** Whether players can be expected to think of an Answer in time. */
const isFairPair = (letterPair, minAnswerLength) =>
  hasAtLeast(
    everydayAnswers,
    FAIR_PAIR_EVERYDAY_ANSWERS,
    letterPair,
    minAnswerLength
  );

module.exports = { isWord, hasAnswer, isFairPair };
