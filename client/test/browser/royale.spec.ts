import { all, test } from "./player.ts";

// The Letter Pair in a Royale is always C and T here (see server.cjs).

test("Royale from creating a Room to Match Over, then a Draw", async ({
  openPlayers,
}) => {
  const [ada, bea, cal] = await openPlayers("Ada", "Bea", "Cal");
  const everyone = [ada, bea, cal];

  const code = await ada.createsRoom("Royale");
  await bea.joinsRoom(code);
  await cal.joinsRoom(code);
  await ada.opensSettings();
  await ada.changesSetting("Race Time", 10);
  await ada.changesSetting("Rounds", 2);
  await ada.screenshot("lobby-host-settings");
  await all(everyone, (p) => p.click("Mark Ready ✓"));
  await ada.click("START MATCH");
  await all(everyone, (p) => p.sees("GET READY"));

  // Round 1: Ada finishes first and Bea second, but Cal never does.
  await all(everyone, (p) => p.seesRace());
  await ada.submits("cat");
  await ada.hears("point");
  await all([bea, cal], (p) => p.hears("rival"));
  await bea.submits("cut");
  await bea.hears("point");
  await all([ada, cal], (p) => p.hears("rival"));
  await cal.submits("cxt");
  await cal.hears("wrong");
  await cal.screenshot("race");
  await all(everyone, (p) => p.sees("LEADERBOARD"));
  await all(everyone, (p) => p.hears("round"));
  await all(everyone, (p) => p.hearsTicks("Countdown", "Race"));
  await all(everyone, (p) => p.seesStandings(["#1 Ada", "#2 Bea", "#3 Cal"]));
  await ada.screenshot("round-result");

  // Round 2: everyone finishes, which ends the Race early.
  await ada.submits("cost");
  await ada.hears("point");
  await all([bea, cal], (p) => p.hears("rival"));
  await bea.submits("cot");
  await bea.hears("point");
  await all([ada, cal], (p) => p.hears("rival"));
  await cal.submits("chat");
  await all([ada, bea], (p) => p.hears("rival"));
  await cal.hears("point");
  await ada.seesMatchOver("win", "WINNER", ada);
  await all([bea, cal], (p) => p.seesMatchOver("lose", "WINNER", ada));
  await all(everyone, (p) => p.seesStandings(["#1 Ada", "#2 Bea", "#3 Cal"]));

  await all(everyone, (p) => p.ignoresRaceTicks());

  // A second Match in the same Room, where nobody scores.
  await all(everyone, (p) => p.click("Return to Lobby"));
  await ada.opensSettings();
  await ada.changesSetting("Race Time", "min");
  await ada.changesSetting("Rounds", "min");
  await all(everyone, (p) => p.click("Mark Ready ✓"));
  await ada.click("START MATCH");
  await all(everyone, (p) => p.seesRace());
  await all(everyone, (p) => p.seesMatchOver("draw", "DRAW"));
  await all(everyone, (p) => p.hearsTicks("Countdown", "Race"));
});

test("The leader of a Royale leaves mid-Match", async ({ openPlayers }) => {
  const [ada, bea, cal] = await openPlayers("Ada", "Bea", "Cal");
  const everyone = [ada, bea, cal];
  const stayed = [bea, cal];

  const code = await ada.createsRoom("Royale");
  await bea.joinsRoom(code);
  await cal.joinsRoom(code);
  await ada.opensSettings();
  await ada.changesSetting("Race Time", 10);
  await ada.changesSetting("Rounds", 2);
  await all(everyone, (p) => p.click("Mark Ready ✓"));
  await ada.click("START MATCH");

  // Ada takes a lead that nobody passes, then leaves during the Race.
  await all(everyone, (p) => p.seesRace());
  await all(everyone, (p) => p.hearsTicks("Countdown"));
  await ada.submits("commencement");
  await ada.hears("point");
  await all(stayed, (p) => p.hears("rival"));
  await ada.seesHudRank("#1/3");
  await all(stayed, (p) => p.seesHudRank("#2/3"));
  await ada.leavesMatch();
  await ada.seesMatchOver("lose", "YOU LEFT");
  await ada.ignoresRaceTicks();
  await ada.seesStandings(["#1 Bea", "#1 Cal", "#3 Ada"]);

  // Everyone who stayed now ranks above Ada, whatever their Score.
  await all(stayed, (p) => p.seesHudRank("#1/3"));
  await bea.submits("cat");
  await bea.hears("point");
  await cal.hears("rival");
  await cal.seesHudRank("#2/3");
  await cal.submits("cut");
  await cal.hears("point", "round");
  await bea.hears("rival", "round");
  await all(stayed, (p) => p.sees("LEADERBOARD"));
  await all(stayed, (p) => p.seesStandings(["#1 Bea", "#2 Cal", "#3 Ada"]));
  await bea.screenshot("round-result-leader-left");

  // Nobody answers the last Round, so Ada still has the highest Score.
  await all(stayed, (p) => p.ignoresRaceTicks());
  await bea.seesMatchOver("win", "WINNER", bea);
  await cal.seesMatchOver("lose", "WINNER", bea);
  await all(stayed, (p) => p.hearsTicks("Race"));
  await all(stayed, (p) => p.seesStandings(["#1 Bea", "#2 Cal", "#3 Ada"]));
});
