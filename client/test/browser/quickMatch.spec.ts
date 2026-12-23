import { all, pickLetters, test, WINNING_ANSWER } from "./player.ts";
import type { Player } from "./player.ts";

const QUICK_MATCH = "Quick Match · Duel Sprint Solo queue";

async function winInOneRound(winner: Player, loser: Player) {
  await pickLetters([
    [winner, "c"],
    [loser, "y"],
  ]);
  await all([winner, loser], (p) => p.hearsTicks("Countdown"));
  await winner.submits(WINNING_ANSWER);
  await winner.seesMatchOver("win", "YOU WIN");
  await loser.seesMatchOver("lose", "WINNER", winner);
  await all([winner, loser], (p) => p.ignoresRaceTicks());
}

// Everything about the queue is in one test: the server has a single queue, so
// two of these at once would pair up each other's players.
test("Quick Match: Searching, Match Offers and Rematch", async ({
  openPlayers,
}) => {
  const [ada, bea] = await openPlayers("Ada", "Bea");
  const both = [ada, bea];

  await ada.click(QUICK_MATCH);
  await ada.seesText("Searching Duel Sprint...");
  await ada.screenshot("searching");
  await ada.click("Cancel");

  // Creating a Room ends the search, so Bea has nobody to be paired with.
  await ada.click(QUICK_MATCH);
  await ada.createsRoom("Duel Sprint");
  await bea.click(QUICK_MATCH);
  await bea.seesText("Searching Duel Sprint...");
  await ada.click("Leave room");

  await bea.losesConnection();
  await bea.seesText("You lost connection, so your search ended.");
  await bea.screenshot("search-ended");

  const getMatchOffer = async () => {
    await all(both, (p) => p.sees("MATCH OFFER"));
    await all(both, (p) => p.hears("match"));
  };

  await all(both, (p) => p.click(QUICK_MATCH));
  await getMatchOffer();
  await bea.screenshot("match-offer");
  await bea.click("DECLINE");
  await ada.seesText("Opponent declined. Searching again...");

  // From here on Ada never presses Quick Match, but is still Searching.
  await ada.seesText("Searching Duel Sprint...");
  await ada.screenshot("searching-again");
  await bea.click(QUICK_MATCH);
  await getMatchOffer();
  await bea.losesConnection();
  await Promise.all([
    ada.seesText("Opponent disconnected. Searching again..."),
    bea.seesText("You lost connection, so the Match Offer was cancelled."),
  ]);

  await bea.click(QUICK_MATCH);
  await getMatchOffer();
  await ada.click("ACCEPT");
  await Promise.all([
    ada.seesText("Opponent didn't answer. Searching again..."),
    bea.seesText("Match Offer expired. Press Quick Match to search again."),
  ]);
  await bea.screenshot("offer-expired");

  await bea.click(QUICK_MATCH);
  await getMatchOffer();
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
