// The real server, except that every random Letter Pair is C and T. About one
// random pair in fifty has no Answer, which would fail a Royale test by luck.
const utils = require("../../../server/src/utils");

let next = "T";
utils.randomLetter = () => (next = next === "C" ? "T" : "C");

require("../../../server/src/server");
