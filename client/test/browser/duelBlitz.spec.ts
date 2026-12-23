import { all, pickLetters, test } from "./player.ts";

test("Duel Blitz from creating a Room to Match Over, then a Draw", async ({
  openPlayers,
}) => {
  const [ada, bea] = await openPlayers("Ada", "Bea");
  const both = [ada, bea];

  await bea.joinsRoom(await ada.createsRoom("Duel Blitz"));
  await ada.opensSettings();
  await ada.changesSetting("Race Time", 10);
  await ada.changesSetting("Rounds", 2);
  await ada.screenshot("lobby-host-settings");
  await all(both, (p) => p.click("Mark Ready ✓"));
  await ada.click("START MATCH");

  // Round 1: both claim words, and Bea tries one that is already claimed.
  await all(both, (p) => p.sees("PICK A LETTER"));
  await all(both, (p) => p.hearsTicks("Countdown"));
  await pickLetters([
    [ada, "c"],
    [bea, "t"],
  ]);
  await ada.submits("coat");
  await ada.hears("point");
  await bea.hears("rival");
  await bea.submits("coat");
  await bea.hears("wrong");
  await bea.submits("cut");
  await bea.hears("point");
  await ada.hears("rival");
  await bea.screenshot("race-claimed-words");
  await all(both, (p) => p.sees("ROUND SUMMARY"));
  await all(both, (p) => p.hears("round"));
  await all(both, (p) => p.hearsTicks("Race"));
  await ada.screenshot("round-result");

  // Round 2: nobody answers, so Ada stays ahead.
  await pickLetters([
    [ada, "c"],
    [bea, "t"],
  ]);
  await ada.seesMatchOver("win", "YOU WIN");
  await bea.seesMatchOver("lose", "WINNER", ada);
  await all(both, (p) => p.hearsTicks("Race"));

  // A second Match in the same Room, where nobody scores.
  await all(both, (p) => p.click("Return to Lobby"));
  await ada.opensSettings();
  await ada.changesSetting("Race Time", "min");
  await ada.changesSetting("Rounds", "min");
  await all(both, (p) => p.click("Mark Ready ✓"));
  await ada.click("START MATCH");
  await all(both, (p) => p.sees("PICK A LETTER"));
  await all(both, (p) => p.hearsTicks("Countdown"));
  await pickLetters([
    [ada, "c"],
    [bea, "t"],
  ]);
  await all(both, (p) => p.seesMatchOver("draw", "DRAW"));
  await all(both, (p) => p.hearsTicks("Race"));
});
