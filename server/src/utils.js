// utils.js
const fs = require("fs");
const { MATCH_SETTINGS_LIMITS } = require("./matchSettings");

// Read check-word's list ourselves: its own check() runs the player's text as
// a regular expression, so symbols could match any word or crash the server.
const words = new Set(
  fs
    .readFileSync(require.resolve("check-word/words/en.txt"), "utf8")
    .split("\n")
    .map((word) => word.trim())
    .filter(Boolean)
);

const normalizeCode = (code) =>
  String(code || "")
    .trim()
    .toUpperCase();

const randId = (len = 16) =>
  Math.random()
    .toString(36)
    .slice(2, 2 + len) +
  Math.random()
    .toString(36)
    .slice(2, 2 + len);

const randomLetter = () =>
  String.fromCharCode(65 + Math.floor(Math.random() * 26));

const generateRoomCode = (existingRooms) => {
  let code = "";
  do {
    code = Math.random().toString(36).substring(2, 6).toUpperCase();
  } while (existingRooms[code]);
  return code;
};

const validateMove = (word, letter1, letter2, minLength) => {
  const floor = MATCH_SETTINGS_LIMITS.minAnswerLength.min;
  const effectiveMinLength = Math.max(floor, minLength || floor);
  const cleanWord = String(word || "")
    .trim()
    .toLowerCase();

  if (cleanWord.length < effectiveMinLength) {
    return { isValid: false, reason: `Min ${effectiveMinLength} chars` };
  }

  if (!words.has(cleanWord)) {
    return { isValid: false, reason: "Not a word" };
  }

  const a = String(letter1 || "").toLowerCase();
  const b = String(letter2 || "").toLowerCase();

  const matches =
    (cleanWord.startsWith(a) && cleanWord.endsWith(b)) ||
    (cleanWord.startsWith(b) && cleanWord.endsWith(a));

  if (!matches) {
    return { isValid: false, reason: "Wrong letters" };
  }

  return { isValid: true, cleanWord };
};

module.exports = {
  normalizeCode,
  randId,
  randomLetter,
  generateRoomCode,
  validateMove,
};
