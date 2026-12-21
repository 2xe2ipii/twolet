# Coding Standards

Judgement-call rules enforced during `/code-review`. Mechanical checks (formatting, types, tests) live in pre-commit hooks and CI.

## Domain vocabulary

Use `GLOSSARY.md` terms in all new modules, tests, types, and local variables (`Duel`, `Royale`, `Match Settings`, `Countdown`, `Pick`, `Race`, `Round Result`, `Match Over`, `Match Offer`, `Rejoin`, `Forfeit`, `Rounds`, `Points`, `Score`, `Answer`, `Attempt`).

Keep legacy wire names (`1v1`, `pre_game`, `round_start`, etc.) strictly at the socket/protocol boundary until the client protocol is reworked.

## Single source of truth for game numbers

Define every number that shapes a Match only in `server/src/matchSettings.js` defaults, and every server-wide timing window (`REJOIN_GRACE_MS`, `MATCH_OFFER_WINDOW_MS`) only in `server/src/constants.js`. Read these values from the Match's settings (on server and client) rather than repeating literals.

## React state derivation

Derive display values (timers, progress ratios, counts) during render from props, state, and clock ticks rather than mirroring props or deadlines into extra state via `useEffect`.
