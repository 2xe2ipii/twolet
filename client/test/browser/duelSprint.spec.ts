import { all, pickLetters, test, WINNING_ANSWER } from "./player.ts";

test("Duel Sprint from creating a Room to Match Over", async ({
  openPlayers,
}) => {
  const [ada, bea] = await openPlayers("Ada", "Bea");
  const both = [ada, bea];

  await ada.screenshot("home");
  await ada.click("Sound settings");
  await ada.screenshot("sound-settings");
  await ada.click("Close sound settings");
  const code = await ada.createsRoom("Duel Sprint");
  await bea.joinsRoom(code);
  await ada.opensSettings();
  await ada.changesSetting("Race Time", 10);
  await ada.screenshot("lobby-host-settings");
  await bea.screenshot("lobby-guest");
  await all(both, (p) => p.click("Mark Ready ✓"));
  await ada.click("START MATCH");

  await all(both, (p) => p.sees("GET READY"));
  await ada.screenshot("countdown");
  await all(both, (p) => p.sees("PICK A LETTER"));
  await all(both, (p) => p.hearsTicks("Countdown"));

  // Round 1: nobody answers.
  await ada.picks("c");
  await Promise.all([ada.screenshot("pick-locked"), bea.screenshot("pick")]);
  await bea.picks("t");
  await all(both, (p) => p.seesRace());
  await ada.screenshot("race");
  await all(both, (p) => p.sees("NO WINNER"));
  await all(both, (p) => p.hears("round"));
  await all(both, (p) => p.hearsTicks("Race"));
  await ada.screenshot("round-result-time-up");

  // Round 2: Ada misses, then scores.
  await pickLetters([
    [ada, "c"],
    [bea, "t"],
  ]);
  await ada.submits("cxt");
  await ada.hears("wrong");
  await ada.screenshot("race-rejected-attempt");
  await ada.submits("cat");
  await all(both, (p) => p.sees("CAT"));
  await ada.hears("point");
  await bea.hears("rival");
  await all(both, (p) => p.ignoresRaceTicks());
  await ada.screenshot("round-result-won");
  await bea.screenshot("round-result-lost");

  // Round 3: nothing fits B + Q, so both pick again. Then one long Answer takes
  // Bea past the Score to win.
  await pickLetters([
    [ada, "b"],
    [bea, "q"],
  ]);
  await all(both, (p) => p.seesText("No word fits B + Q. Pick again!"));
  await ada.screenshot("pick-again");
  await pickLetters([
    [ada, "c"],
    [bea, "y"],
  ]);
  await bea.submits(WINNING_ANSWER);
  await bea.seesMatchOver("win", "YOU WIN");
  await ada.seesMatchOver("lose", "WINNER", bea);
  await all(both, (p) => p.seesWholeWord(WINNING_ANSWER));
  await all(both, (p) => p.ignoresRaceTicks());
});
