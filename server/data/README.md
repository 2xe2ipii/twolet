# Word lists

A word is real if it is in `dictionary-words.txt` or `added-words.txt`, and not in `blocked-words.txt`. `server/src/dictionary.js` applies these rules when the server starts.

| File                   | Holds                                                      | Edit by hand?  |
| ---------------------- | ---------------------------------------------------------- | -------------- |
| `added-words.txt`      | Words the dictionary is missing                            | Yes            |
| `blocked-words.txt`    | Slurs, rejected as "Not a word"                            | Yes            |
| `allowed-names.txt`    | Blocked words that are fine in a player's name             | Yes            |
| `dictionary-words.txt` | The dictionary                                             | No, rebuild it |
| `everyday-words.txt`   | Common words, which decide which **Letter Pairs** are fair | No             |

To add or block a word, edit that one file. The rules for what belongs in it are at the top.

## Player names

A player's name can't contain a blocked word, even one disguised with accents, look-alike numbers and symbols, spaces or repeated letters. Only whole words count, so "Raccoon" is fine, but a slur stuck to other letters gets through. `server/src/playerNames.js` applies these rules.

If a blocked word is also a real name, like "Hebe", add it to `allowed-names.txt`. It still isn't a word in a **Match**.

## Dictionary

`dictionary-words.txt` comes from [SCOWL](https://github.com/en-wl/wordlist) (now called ESDB), size 80, with American, British and Canadian spellings. Its copyright notice is in `dictionary-copyright.txt` and must stay in the repo.

To rebuild it (needs Python 3 and `make`), run this from the root of this repo:

```sh
repo="$PWD"
git clone https://github.com/en-wl/wordlist.git /tmp/scowl
cd /tmp/scowl
git checkout 92f7c7b7943e0f51d29a267cb5f402d5ed78f28b
make
./scowl word-list 80 A,B,Z,C 5 --deaccent --wo-poses=abbr --categories= \
  | grep -E '^[a-z]{3,}$' | LC_ALL=C sort -u > "$repo/server/data/dictionary-words.txt"
```

That gives 196,990 words. Words of 1 or 2 letters are left out because no **Answer** can be that short. For a newer version, check out a later commit, and copy the part of its `Copyright` file above the first `===` into `dictionary-copyright.txt`.

## Everyday words

`everyday-words.txt` decides which **Letter Pairs** are fair to deal in a **Royale**. It does not decide what counts as a word: any in it that are not real words are ignored. Added words count as everyday words too.

It holds the 20,000 most common words in film and TV subtitles, keeping only those of 3 or more letters that were in the dictionary we used before SCOWL.

Adapted from `content/2018/en/en_50k.txt` in [FrequencyWords](https://github.com/hermitdave/FrequencyWords) by Hermit Dave, and shared under the same licence, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
