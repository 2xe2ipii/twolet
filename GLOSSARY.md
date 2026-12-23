# Twolet

A real-time multiplayer word race: given two letters, players race to type a word that starts with one and ends with the other.

## Language

### Play

**Letter Pair**:
The two **End Letters** of a **Round**. A word answers the pair if it starts with one **End Letter** and ends with the other, in either order.

**Fair Pair**:
A **Letter Pair** with enough everyday **Answers** that players can be expected to think of one in time. A **Royale** only deals **Fair Pairs**; a **Duel** allows any pair with at least one **Answer**, and otherwise goes back to **Pick**.

**End Letter**:
Either letter of a **Letter Pair**.
_Avoid_: P1/P2 letter (P1/P2 name players)

**Round**:
One **Letter Pair**, raced once, ending when it is won or time runs out.

**Match**:
A whole contest made of **Rounds**, from its first **Round** until a winner is decided.
_Avoid_: Game (reserve "Twolet"/"the game" for the product itself)

**Attempt**:
Any word a player submits during a **Race**, valid or not.

**Answer**:
An **Attempt** that is long enough, is a real word, and fits the **Letter Pair**.

**Points**:
What a player earns in a single **Round**.

**Score**:
A player's running total of **Points** across a **Match**.

**Match Settings**:
The numbers that shape one **Match**: how long each phase lasts, how long an **Answer** must be, how many **Rounds** are played or what **Score** wins, and how **Points** are awarded. Fixed when the **Match** starts.
_Avoid_: Rules (the letter rules aren't numbers), config

### Modes

**Duel**:
A **Match** between exactly two players, in which each picks one **End Letter** during **Pick**. Played as either **Sprint** or **Blitz**.
_Avoid_: 1v1, Classic

**Sprint**:
A **Duel** style where the first **Answer** ends the **Round** and earns **Points** based on word length, played to a target **Score**.

**Blitz**:
A **Duel** style where both players submit as many distinct **Answers** as they can before the **Race** clock runs out, with each word claimed by the first player to submit it, played over a fixed number of **Rounds**.

**Royale**:
A **Match** among many players over a fixed number of **Rounds**, with **Points** awarded by **Finish** order plus word length.

**Finish**:
A player answering the **Letter Pair** in a **Royale** **Round**; each player can Finish at most once per **Round**. Other players see that someone has Finished, but not their word until **Round Result**, so nobody can copy an **Answer**.

**Host**:
The player in a **Room** who configures **Match Settings** and starts each **Match**; passes to another player if they leave.

### Phases

**Countdown**:
The get-ready pause before a **Match**'s first **Round**.
_Avoid_: Pre

**Pick**:
The **Duel** phase in which each player chooses one **End Letter**.

**Race**:
The phase in which players type against the clock to answer the **Letter Pair**.
_Avoid_: Racing

**Round Result**:
The pause after a **Round** that shows who won it and with what word.

**Match Over**:
The phase after a **Match** has been decided. The result, leaderboard and **Match Settings** stay as they were when the **Match** ended, whoever leaves or joins the **Room** afterwards.
_Avoid_: Game Over

### Identity

**Owlet**:
Twolet's mascot, a cocky baby owl that acts as the logo and as each player's own sidekick, reacting to that player's play.
_Avoid_: Mascot (as a name), Twolet (for the character)

### Getting into a Match

**Room**:
The container that players join by code and that holds them across **Matches**.
_Avoid_: Lobby (for the container)

**Lobby**:
The phase in which a **Room** is waiting for its next **Match** to start, while players mark themselves ready and the **Host** configures **Match Settings**.

**Quick Match**:
Getting into a **Duel** without a code via the queue, using a fixed set of **Match Settings** with no **Host** or **Lobby**.

**Searching**:
Waiting in the queue for a **Match Offer**. Creating or joining a **Room** ends it, and leaving that **Room** doesn't start it again.
_Avoid_: Queuing

**Match Offer**:
A pairing proposed by the queue to two players, which each must accept or decline before a **Room** is created. It falls through if either player declines, disconnects or doesn't answer in time; anyone who accepted, or whose opponent declined or disconnected, goes back to **Searching** at the front of the queue.
_Avoid_: Match (for the pairing), pending match

**Rematch**:
A new **Duel** after a **Quick Match**, started once both players request it, with no **Lobby** in between.

**Return to Lobby**:
A player leaving **Match Over** to go back to their **Room**'s **Lobby** to wait for the next **Match**.
_Avoid_: Rematch (for a Room)

**Rejoin**:
A disconnected player returning to their own place in a **Match**, in progress or at **Match Over**. During a **Match** their place is held for a short grace period; in a **Duel** the **Match** pauses while it is held.

**Forfeit**:
Giving up a **Match** by leaving it on purpose, or by failing to **Rejoin** in time. In a **Duel** the other player wins at once; in a **Royale** the player stops playing and can no longer win: they keep their **Score** on the leaderboard but rank below everyone who stayed, and the **Match** ends if only one player is left.
_Avoid_: Quit, abandon
