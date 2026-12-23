import { all, pickLetters, test } from "./player.ts";

test("A player leaves a Duel mid-Match", async ({ openPlayers }) => {
  const [ada, bea] = await openPlayers("Ada", "Bea");
  const both = [ada, bea];

  await bea.joinsRoom(await ada.createsRoom("Duel Sprint"));
  await all(both, (p) => p.click("Mark Ready ✓"));
  await ada.click("START MATCH");
  await pickLetters([
    [ada, "c"],
    [bea, "t"],
  ]);
  await all(both, (p) => p.seesRace());
  await all(both, (p) => p.hearsTicks("Countdown"));

  await ada.leavesMatch();
  await ada.seesMatchOver("lose", "WINNER", bea);
  await bea.seesMatchOver("win", "YOU WIN");
  await all(both, (p) => p.seesText("BY FORFEIT"));

  await ada.click("Back to Home");
  await ada.sees("Your Name");
});
