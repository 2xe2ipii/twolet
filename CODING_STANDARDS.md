# Coding Standards

Judgement-call rules enforced during `/code-review`. Mechanical checks (formatting, ESLint including `react-hooks/set-state-in-effect`, types, tests) live in `npm run check`, pre-commit hooks, and CI.

## Domain vocabulary

Use `GLOSSARY.md` terms in all new modules, tests, types, and local variables (`Duel`, `Royale`, `Match Settings`, `Countdown`, `Pick`, `Race`, `Round Result`, `Match Over`, `Match Offer`, `Rejoin`, `Forfeit`, `Rounds`, `Points`, `Score`, `Answer`, `Attempt`).

Keep legacy wire names (`1v1`, `pre_game`, `round_start`, etc.) strictly at the socket/protocol boundary until the client protocol is reworked.

## Match module boundary

All Match rules (phase transitions, scoring, leaderboard ordering, grace expiry, and forfeit conditions) live in `server/src/match.js`. `server/src/roomManager.js` and `server/src/socket.js` only translate wire messages into Match actions, manage the single wake timer per Room, and deliver returned effects.

The one client copy is `rankRoyalePlayers` (`client/src/state/roomClient.ts`), which orders players on screens during a Match. Keep it in step with `buildLeaderboard` in `match.js`.

## Single source of truth for game numbers

Define every number that shapes a Match only in `server/src/matchSettings.js` defaults/limits, and every server-wide timing window (`REJOIN_GRACE_MS`, `MATCH_OFFER_WINDOW_MS`) only in `server/src/constants.js`. Read these values from the Match's settings/limits in runtime code (server and client) and in behavioral/clamping tests rather than repeating literals; keep concrete spec literals only in `server/test/matchSettings.test.js` default-value assertions so default tests remain non-tautological.

## One Match result on the client

The client works out each Match's result once, in `getMatchResult` (`client/src/state/roomClient.ts`). Screens, sounds and the Owlet's pose all read it, so they always agree on who won.

At Match Over, everything about the finished Match (result, leaderboard, names, mode, Match Settings) comes from values fixed when it ended. The Room's live state (`roomPlayers`, the Host's current setup) answers only who is here now.
