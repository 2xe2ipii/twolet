// The real server, except that every random Letter Pair is C and T, so the
// tests know which words will answer it.
const utils = require("../../../server/src/utils");

let next = "T";
utils.randomLetter = () => (next = next === "C" ? "T" : "C");

require("../../../server/src/server");
