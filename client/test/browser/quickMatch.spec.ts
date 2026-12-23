import { all, pickLetters, test } from "./player.ts";
import type { Player } from "./player.ts";

const QUICK_MATCH = "Quick Match · Duel Sprint Solo queue";

/** Long enough to reach the Score to win in one Round. */
const WINNING_ANSWER = "counterrevolutionary";

async function winInOneRound(winner: Player, loser: Player) {
  await pickLetters([
    [winner, "c"],
    [loser, "y"],
  ]);
  await all([winner, loser], (p) => p.hearsTicks("Countdown"));
  await winner.submits(WINNING_ANSWER);
  await winner.seesMatchOver("win", "YOU WIN");
  await loser.seesMatchOver("lose", "WINNER");
  await all([winner, loser], (p) => p.ignoresRaceTicks());
}

// Everything about the queue is in one test: the server has a single queue, so
// two of these at once would pair up each other's players.
test("Quick Match: Decline, Accept and Rematch", async ({ openPlayers }) => {
  const [ada, bea] = await openPlayers("Ada", "Bea");
  const both = [ada, bea];

  await ada.click(QUICK_MATCH);
  await ada.seesText("Searching Duel Sprint...");
  await ada.screenshot("searching");
  await ada.click("Cancel");

  await all(both, (p) => p.click(QUICK_MATCH));
  await all(both, (p) => p.sees("MATCH OFFER"));
  await all(both, (p) => p.hears("match"));
  await bea.screenshot("match-offer");
  await bea.click("DECLINE");
  await ada.seesText("Opponent declined");

  // The offer took both out of the queue, so both can join it again.
  await all(both, (p) => p.click(QUICK_MATCH));
  await all(both, (p) => p.sees("MATCH OFFER"));
  await all(both, (p) => p.hears("match"));
  await ada.click("ACCEPT");
  await ada.seesText("WAITING FOR RIVAL...");
  await ada.screenshot("match-offer-accepted");
  await bea.click("ACCEPT");
  await winInOneRound(ada, bea);

  await ada.click("REMATCH");
  await ada.seesText("Waiting for opponent...");
  await bea.seesText("Ada wants a rematch!");
  await bea.screenshot("rematch-requested");
  await bea.click("REMATCH");
  await winInOneRound(bea, ada);
});
