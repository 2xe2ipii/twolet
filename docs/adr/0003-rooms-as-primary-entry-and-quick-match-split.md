# Rooms as primary entry, separated from Quick Match

Creating and joining a Room by code is Twolet's primary way into a Match, while Quick Match (queueing) is secondary and low-profile in the UI. Twolet is mostly played with friends and has low ambient traffic, so a Room-first flow with a Host, configurable Match Settings, a Lobby, and per-player Return to Lobby with a Ready toggle fits both Duel and Royale; Quick Match stays Duel Sprint–only with one fixed preset, no Host, no Lobby, and chess.com-style Rematch so solo visitors can still queue without needing a multi-player queue to fill.

## Considered Options

- **Merge Duel and Royale into one mode and drop Host/Lobby everywhere**: simpler on paper, but loses the distinct feel of Duel (Pick phase, Sprint vs Blitz) and Royale, and makes post-Match setting changes and multi-player rematches awkward in friend Rooms.
- **Drop Quick Match completely**: simpler, but removes the queue/Match Offer flow and leaves solo visitors with no way to play without a code.
- **Keep Royale in Quick Match (open Royale Rooms)**: unviable at low player counts and blurred the boundary between a code-based Room and a queued Match.
