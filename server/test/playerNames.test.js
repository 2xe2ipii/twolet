const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { isNameAllowed } = require("../src/playerNames");

const expectNames = (names, expected) => {
  for (const name of names) assert.equal(isNameAllowed(name), expected, name);
};

describe("Player names", () => {
  it("can't be or contain a blocked word", () => {
    expectNames(["retard", "RETARD", "big retard", "the_retard"], false);
  });

  it("can be a real name that is also on the blocked list", () => {
    expectNames(["Hebe", "Nance", "Hebe Smith"], true);
    expectNames(["hebes"], false);
  });

  it("can't hide a blocked word behind accents, numbers or symbols", () => {
    expectNames(["rétard", "ｒｅｔａｒｄ", "rеtаrd", "re\u200btard"], false);
    expectNames(["r3t4rd", "ret@rd", "f4g", "5pic", "sp1c", "g00k"], false);
    expectNames(["retard123", "123retard", "xx retard!", "fag5"], false);
  });

  it("can't hide a blocked word by spacing it out or repeating letters", () => {
    expectNames(
      ["r e t a r d", "f.a.g", "re-tard", "big f a g", "f 4 g"],
      false
    );
    expectNames(["retaaard", "ffaagg", "f aa g"], false);
  });

  it("can be innocent, even when it looks close to a blocked word", () => {
    expectNames(["Raccoon", "Spicy", "Spice Girl", "Niger", "Retardant"], true);
    expectNames(["Ada", "Player 2", "J R", "Mary-Ann", "Zoë", "李雷"], true);
    expectNames(["900k", "Agent 007", "Ann3", "1337", "???", "😀"], true);
    expectNames(["cracker", "queer", "shit"], true);
  });
});
