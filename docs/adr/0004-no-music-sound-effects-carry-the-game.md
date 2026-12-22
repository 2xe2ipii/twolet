# No music; sound effects carry the game

Twolet has no background music. Players want quiet so they can think of words, so the feel is zen, and sound effects give all the feedback. Two sets of music were tried in December 2026: gentle puzzle-game loops missed the cosy feel, and slow, quiet piano was still too loud.

- **Soft and short**: paper, wood and chime sounds that match the collage look. Chimes share one set of notes (D E F# A B), so overlapping ones stay in tune.
- **Every button clicks**, through one app-wide rule in `client/src/hooks/useAudio.ts`.
- **Sound settings stay within reach** on the home screen, in the Room and during a Match, because nobody can adjust sound while racing.

Sound is a matter of taste: offer two or three samples to listen to before building a new one in.

## Considered Options

- **Puzzle-game loops** (Quiet Library, Bright Tiles): too busy for a game about thinking.
- **Quiet ambient piano** (The Budding of Consciousness, First Light Particles): the calmest music found, and still a distraction.
