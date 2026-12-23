const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { MODES } = require("../src/constants");
const {
  FAIR_PAIR_EVERYDAY_ANSWERS,
  buildMatchSettings,
} = require("../src/matchSettings");
const { MATCH_MODES, MATCH_PHASES, createMatch, act } = require("../src/match");
const dictionary = require("../src/dictionary");

const { buildDictionary } = dictionary;

function attempt(mode, letters, word) {
  const settings = buildMatchSettings(MODES[mode]);
  const rest = [...letters];
  const deps = { randomLetter: () => rest.shift() };
  const players = [
    { key: "alice", name: "Alice" },
    { key: "bob", name: "Bob" },
  ];
  let { match } = createMatch(MATCH_MODES[mode], settings, players, 0);
  let now = settings.countdownMs;
  ({ match } = act(match, { type: "Wake" }, now, deps));
  if (match.phase === MATCH_PHASES.PICK) {
    now += settings.pickMs;
    ({ match } = act(match, { type: "Wake" }, now, deps));
  }
  assert.equal(match.phase, MATCH_PHASES.RACE);
  assert.deepEqual(match.letterPair, letters);
  const action = { type: "Attempt", playerKey: "alice", word };
  return act(match, action, now + 1).effects.messages[0];
}

describe("Our own words in a Match", () => {
  for (const mode of ["DUEL", "DUEL_BLITZ", "ROYALE"]) {
    it(`count when added (${mode})`, () => {
      const message = attempt(mode, ["D", "L"], "doomscroll");
      assert.notEqual(message.type, "AttemptFailed");
    });

    it(`are not a word when blocked (${mode})`, () => {
      const message = attempt(mode, ["R", "D"], "retard");
      assert.equal(message.type, "AttemptFailed");
      assert.equal(message.payload.reason, "Not a word");
    });
  }
});

describe("The word lists", () => {
  const expectWords = (words, expected) => {
    for (const word of words) {
      assert.equal(dictionary.isWord(word), expected, word);
    }
  };

  it("include newer words, and every spelling", () => {
    expectWords(["selfie", "emoji", "wifi", "bitcoin"], true);
    expectWords(["color", "colour", "realize", "realise", "cheque"], true);
  });

  it("block slurs, but not ordinary swearing or innocent words", () => {
    expectWords(["retards", "retarded", "faggot", "faggots"], false);
    expectWords(["cracker", "queer", "shit", "bastard"], true);
    expectWords(["raccoon", "retardant", "coonhound", "spice"], true);
  });

  it("do not count the notes in their files as words", () => {
    expectWords(["#", "# disability", ""], false);
  });
});

describe("Which Letter Pairs have an Answer", () => {
  it("counts added words", () => {
    const { hasAnswer } = buildDictionary({ added: ["chatbot"] });
    assert.equal(hasAnswer(["C", "T"], 7), true);
    assert.equal(hasAnswer(["C", "T"], 8), false);
  });

  it("ignores blocked words, even ones we also added", () => {
    const { isWord, hasAnswer } = buildDictionary({
      words: ["cat", "carrot"],
      added: ["chatbot"],
      blocked: ["carrot", "chatbot"],
    });
    assert.equal(isWord("chatbot"), false);
    assert.equal(hasAnswer(["C", "T"], 3), true);
    assert.equal(hasAnswer(["C", "T"], 4), false);
  });
});

describe("Which Letter Pairs are fair", () => {
  // One everyday Answer short of a Fair Pair.
  const nearlyEnough = ["cat", "coat", "cent", "cost", "cart", "chat"].slice(
    0,
    FAIR_PAIR_EVERYDAY_ANSWERS - 1
  );
  const isFair = (lists) => buildDictionary(lists).isFairPair(["C", "T"], 3);

  it("counts added words as everyday words", () => {
    const lists = { words: nearlyEnough, everyday: nearlyEnough };
    assert.equal(isFair(lists), false);
    assert.equal(isFair({ ...lists, added: ["chatbot"] }), true);
  });

  it("counts a word once when it is both added and everyday", () => {
    const [word] = nearlyEnough;
    const lists = { words: nearlyEnough, everyday: nearlyEnough };
    assert.equal(isFair({ ...lists, added: [word] }), false);
  });

  it("ignores blocked everyday words", () => {
    const words = [...nearlyEnough, "carrot"];
    assert.equal(isFair({ words, everyday: words }), true);
    assert.equal(
      isFair({ words, everyday: words, blocked: ["carrot"] }),
      false
    );
  });

  it("ignores everyday words that are not in the dictionary", () => {
    const everyday = [...nearlyEnough, "carrot"];
    assert.equal(isFair({ words: nearlyEnough, everyday }), false);
  });

  it("follows the real word lists", () => {
    // "photobomb" is the fifth everyday Answer to B + P this long.
    assert.equal(dictionary.isFairPair(["B", "P"], 7), true);
    // Names like "jordan" no longer make J + N fair.
    assert.equal(dictionary.isFairPair(["J", "N"], 5), false);
  });
});
