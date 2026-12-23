# Logo and sound tooling for Twolet: research notes

Researched 2026-12-22. This builds on [mascot-creation.md](mascot-creation.md) and does not repeat it.

How claims are marked: **[secondary]** means it rests on a third-party article. **[judgment]** means it is my opinion. **[not verified]** means I looked and could not confirm it. Unmarked claims come from the linked page, repo or API. I read many of those pages through a tool that summarises them, so re-check exact licence wording before relying on it. I installed nothing, tried no generator, and listened to no audio.

## TL;DR

- **Logo: let Claude draw it as SVG, look at rendered pictures of it, and revise.** Add the free `logo-design` skill for structure. Start with the owl's head only, 8 to 10 ideas, judged at 16 and 32 px.
- **Mascot redesign: only if those drawings look stiff.** Then use an image model for character ideas (about $0.03 a picture), choose one, and have Claude rebuild it as separate, movable SVG parts. Do not ship the traced picture as it comes.
- **Music: use a CC0 (public domain) loop pack.** _Puzzle Loops Vol. 1_ is free, has about two minutes per loop, and includes a calm track and a bouncy one.
- **Sound effects: free CC0 packs first, plus paper, tape and scissors sounds recorded on a phone.** Pay for AI sounds only to fill gaps.
- **The repo is public, and that affects audio.** Many "royalty-free" packs forbid sharing the files themselves, and committing them to a public repo does that. CC0 avoids the problem. The current `bg.mp3` has the same problem, but worse, if it is a Pokemon song.
- **Claude can see pictures but cannot hear.** It can judge a logo draft. You have to judge the sound.

---

## Part A. Logo and mascot

### A1. What the current Owlet looks like small

I rendered the existing component in headless Chrome at several sizes. This is one look by me, not a user test.

- At 150 px and up it reads well: a grumpy, characterful owl.
- At 32 px it is still an owl, but the stripes, tape, belly marks and rough edges turn to noise.
- At 16 px it is a brown smudge. Shrinking the full character will not give a favicon.
- In solid black, idle pose, it is close to a plain egg with two tiny tufts. The head fluff, which carries the "baby" idea, nearly disappears.
- Smug and laugh hide the wings behind the body, so those poses have almost no outline of their own.
- The belly has small curved feather marks. Duolingo's registered owl mark is described as having "large eyes, a beak, and three half circle feathers on the chest" (see the earlier report, section on trademarks). **Drop those marks from the logo and preferably the mascot. [judgment]**

So the shape needs work before the detail does: bigger tufts or fluff, one lopsided feature, and a cocky eyelid that survives at small size.

### A2. What people report

First-hand accounts are few, and most are by people promoting their own skill. I found no before/after account of a paper-collage mascot made with Claude Code.

| Account                                                                                                                                        | What happened                                                                                                                                                 | Lesson                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| [App icon, 20 iterations](https://neonwatty.com/posts/foil-icon-design-claude-code/) (skill author)                                            | 119 SVG files. Twelve refinements of one idea were a dead end. Six concepts with very different briefs broke the deadlock. Curved geometry was the hard part. | Explore widely before refining. Restart rather than polish a weak idea.                     |
| [Two product logos](https://neonwatty.com/posts/logo-designer-skill-claude-code/) (same author)                                                | About 6 and 17 iterations. Checks at 64, 32 and 16 px caught a vanishing clock and a line that was too thin.                                                  | Check small sizes from round one.                                                           |
| [Service logo, 300+ options](https://github.com/thanks2music/jarvis/pull/35) (one developer, Nov 2026)                                         | Image models plus hand-written SVG gave "nothing usable". Building from outlined real typefaces in Figma worked in two rounds.                                | More options do not fix a weak brief. Build lettering from real fonts.                      |
| [Dental clinic logo](https://www.androidauthority.com/using-claude-logo-design-disaster-3717711/) (journalist, Oct 2026)                       | Two days of prompting. Jagged curves, badly thickened letters, wrong sign dimensions. A designer fixed it in about an hour.                                   | Smooth organic curves are the weak spot.                                                    |
| [Eight mascots turned into moving SVG](https://github.com/Daadk3/Saiflow/pull/111) (Claude Code, Nov 2026)                                     | PNG art was traced into separate body, eye, arm and prop parts, then animated with CSS. The PR reports 97 to 99% match to the originals.                      | The best evidence for a hybrid route. Fake 3D turns looked like "a board" and were removed. |
| [Icon and mascot ideas via Nano Banana](https://dev.to/mkdev/unlimited-image-generation-with-nano-banana-pro-and-custom-claude-code-skill-afm) | More than 100 iterations and about $45. The author was happy with the result.                                                                                 | Image models are good for ideas. Set a budget.                                              |

Two other signals:

- Anthropic says its own Claude Design product "doesn't have an image model" and is [a poor fit for logo design](https://claude.com/blog/how-the-product-designer-who-built-claude-design-uses-it-to-explore-ideas-before-building-them). The same post recommends asking for ten options, then remixing the best parts.
- Developer Simon Willison's long-running SVG drawing test found Claude Fable 5.1 at maximum effort gave the [best result he had seen from Anthropic](https://simonwillison.net/2026/Sep/1/claude-fable-5-1/), for $3.30, but with less "flair" than Gemini 3.7 Flash. That is one drawing test, not a logo test.

**Why this project suits hand-written SVG better than most. [judgment]** The failures above are about smooth, precise curves. Cut paper is made of flat shapes with slightly wonky edges, which is what Claude draws most reliably.

### A3. The four routes compared

| Route                                                          | Good                                                             | Bad                                                                                          | Fit                     |
| -------------------------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ----------------------- |
| **1. Claude writes SVG, renders, looks, revises**              | Free. Clean, small, editable. Drops into the existing component. | Can look stiff or generic. Organic curves need many rounds.                                  | **Best start**          |
| **2. Image model, then automatic trace**                       | Rich character quickly                                           | Traces give merged shapes with no movable wing or eyelid. Texture becomes hundreds of paths. | Poor on its own         |
| **3. Native SVG models** (Recraft, Quiver)                     | Real vector output                                               | Another account. Parts are unlikely to match the seven-pose structure. **[judgment]**        | Runner-up               |
| **4. Hybrid: image model for ideas, Claude rebuilds in parts** | Best character, still animatable                                 | More steps, small cost, needs your eye                                                       | **Best for a redesign** |

For seven poses, the rule is the same in every route: one fixed body, with swappable wings, eyes, brows and beak. `Owlet.tsx` already works this way. Generating seven separate pictures would lose consistency.

### A4. Tools, checked at the source

GitHub numbers are from the GitHub API on 2026-12-22.

**Skills (instructions Claude follows)**

| Skill                                                                               | Facts                                                                                                                                                                                                          | Verdict                                          |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| [kaankiziltug/logo-design-skill](https://github.com/kaankiziltug/logo-design-skill) | 9,813 stars, created Sept 2026, last push 7 Dec 2026, MIT. Free, no key. Renders with installed Chrome. Makes three concepts, tests at 64/32/16 px, stops for your choice, then exports favicon and app icons. | **Install**                                      |
| [neonwatty/logo-designer-skill](https://github.com/neonwatty/logo-designer-skill)   | 234 stars, last push 28 Nov 2026, MIT. Interview, 3 to 5 concepts, refine, export.                                                                                                                             | Good backup. Lighter.                            |
| [luongnv89/skills](https://github.com/luongnv89/skills) logo-designer               | 152 stars for the whole collection, active, MIT                                                                                                                                                                | Not needed as well                               |
| [op7418/logo-generator-skill](https://github.com/op7418/logo-generator-skill)       | 2,460 stars, no push since 15 Apr 2026, no licence detected. Dot and line patterns, plus Gemini showcase images.                                                                                               | Skip. Wrong style.                               |
| [Abhiramdadi17/Mascot-skill](https://github.com/Abhiramdadi17/Mascot-skill)         | 0 stars. Fixed body with swappable limbs.                                                                                                                                                                      | Skip. Sound idea, but the Owlet already does it. |

About the recommended skill:

- I searched its scripts for network calls. The skill's own scripts showed none. Only the maintainer's traffic tools, outside the skill folder, use the network. This was a keyword search, not a security audit.
- I looked at two of its sample mascot sheets, a [bakery lark](https://github.com/kaankiziltug/logo-design-skill/blob/main/docs/images/loafwright-concepts.png) and a [vet's cat-dog](https://github.com/kaankiziltug/logo-design-skill/blob/main/docs/images/bramble-vet-concepts.png). They are clean and readable but plain and corporate. **Expect structure from it, not charm.**
- It favours one or two colours, black first, with no filters. That is right for the icon and too strict for the full sticker version. Tell it so.
- It has a library of 1,400+ real brand logos. Use it to avoid lookalikes. Those marks belong to their owners and are not covered by the MIT licence.

Install, typed inside Claude Code:

```
/plugin marketplace add kaankiziltug/logo-design-skill
/plugin install logo-design@logo-design-skill
```

**Image and vector generators**

| Tool                                                                      | Output                                                | Cost seen                                                                                                     | Setup                                      | Notes                                                                                                                                                                                                      |
| ------------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Gemini Nano Banana 3](https://aistudio.google.com/docs/image-generation) | PNG with real transparency, up to 14 reference images | [$0.0336 per 1K image, no free API tier](https://aistudio.google.com/docs/pricing)                            | Google API key with billing                | **Best choice if you need an image model.** Released 8 Dec 2026, so little is proven.                                                                                                                      |
| [Recraft](https://www.recraft.ai/docs/mcp-reference/getting-started)      | Real SVG, also PNG                                    | [API: $0.08 per vector, $0.30 Pro; tracing $0.01 to $0.04](https://www.recraft.ai/docs/api-reference/pricing) | Official hosted MCP, browser login, no key | On the [free plan Recraft owns the images, they are public, and commercial use is not licensed](https://www.recraft.ai/pricing). MCP uses plan credits, not API units. Paid plan price **[not verified]**. |
| [Quiver Arrow 2.5](https://docs.quiver.ai/developers/models)              | Real SVG from text, picture or SVG                    | [Free: about 4 a week, no commercial licence. Go: $8 a month](https://quiver.ai/pricing/)                     | Account; hosted MCP **[secondary]**        | Interesting. I found no independent logo results.                                                                                                                                                          |
| OpenAI images                                                             | PNG                                                   | About $0.05 medium, $0.21 high for gpt-image-2 **[secondary]**                                                | API key                                    | No advantage here over Gemini                                                                                                                                                                              |
| Ideogram, Flux, fal, Replicate                                            | Mostly raster                                         | Not checked                                                                                                   | Keys                                       | Not researched in depth. They add choice, not a missing ability.                                                                                                                                           |

**A warning about "Nano Banana 3 makes SVG".** It does have a [layered SVG mode](https://aistudio.google.com/docs/image-generation). Early reviews found live text, but the artwork was often [bitmap pictures wrapped in an SVG file](https://www.orcarouter.ai/blog/nano-banana-3-svg-layered-output) **[secondary]**. One test file was [11.8 MB](https://renoise.ai/blog/nano-banana-3-review) **[secondary]**. Do not choose it for its SVG.

**Tracing and editing**

- [VTracer](https://github.com/visioncortex/vtracer): free, MIT, 7,833 stars, version 1.0.0 released 30 Nov 2026. [PyPI](https://pypi.org/project/vtracer/) has a ready-made Mac build, so `uv` can run it without a separate install. Handles colour. Use it only as a tracing guide.
- Potrace is made for black-and-white shapes. It could trace a silhouette, but VTracer covers that.
- **Figma MCP:** the Starter plan gets [20 calls a month](https://developers.figma.com/docs/figma-mcp-server/rate-limits-access/), though some writing tools are exempt. Useful for someone who already uses Figma. For you it is another program to learn.

**Old names to avoid:** the local [recraft-ai/mcp-recraft-server](https://github.com/recraft-ai/mcp-recraft-server) is archived and marked deprecated. Many guides still recommend it. Use the hosted address, `https://mcp.recraft.ai/mcp`. I also found many "Nano Banana" skills and Gemini image MCPs with 0 to 74 stars. A short script calling Google directly is safer than handing one of those your key.

### A5. The logo set to make

These are four related drawings, not one drawing resized.

1. **Icon (16 to 64 px).** Head only. Two big eyes with one lowered lid, a beak, and an uneven tuft. Three flat colours, a thick cream sticker edge, no texture, tape, stripes or shadow. If 16 px still fails, draw a separate version for it.
2. **App icon (180 px and up).** The same head on a kraft or solid background, with a little texture allowed.
3. **Wordmark.** "twolet" in ransom-note letters. Build it from real font outlines and cut the paper shapes around them. The game already uses Abril Fatface, Bungee, Rubik Mono One and Special Elite. Check each font's licence for logo use. Consider making "owlet" subtly stand out inside the name.
4. **Lockup.** Head plus wordmark, one wide and one stacked. Add a one-colour version to prove the shape works.

File set, following [Evil Martians' favicon guide](https://evilmartians.com/chronicles/how-to-favicon-in-2021-six-files-that-fit-most-needs): `favicon.ico` at 32 px, `icon.svg`, `apple-touch-icon.png` at 180 px. If the game becomes installable, add 192 px, 512 px, and a 512 px "maskable" icon with the art inside the central 409 px circle.

Small existing bug: `client/index.html` labels `icon.png` as an SVG. Fix it when the new icon goes in.

### A6. Recommended logo session

1. Install the skill. Give it the two ADRs, the palette, `Owlet.tsx` and the faults listed in A1.
2. Ask for 8 to 10 head ideas from deliberately different angles: letter-shaped owl, torn-paper silhouette, one-eyed smirk, owl peeking over a letter, owl made of two letter scraps, and so on. Override the skill's default of three.
3. See them all on one page: large, 32 px, 16 px, in black, and on kraft, white and dark backgrounds. Compare the black shapes with Duo's.
4. You pick two. Claude remixes them. You pick one.
5. **Decision point.** If none has charm, spend about $1 on roughly 30 Nano Banana 3 pictures, using the best draft as a reference. Pick one and have Claude rebuild it in SVG parts.
6. Finish the icon first, then the wordmark and lockup. Update the seven poses last, so the mascot matches the logo.

Stop after about three rounds on any one idea. The accounts above suggest a fresh idea beats a thirteenth tweak.

---

## Part B. Sound

### B1. The licence point that decides most of this

The GitHub repo is **public**. A file in `client/public` can be downloaded by anyone, from the repo as a file and from the live game.

- **CC0:** fine. No credit needed, and sharing the file is allowed.
- **CC BY:** fine if you credit the author.
- **"Royalty-free, do not redistribute":** normally fine inside a game, but putting the raw file in a public repo may break the terms. **[judgment]** Ask the seller, or keep the files out of the repo.
- **Current `bg.mp3`:** origin unknown and possibly Pokemon music. Being non-commercial does not give you permission. Remove it. Deleting the file leaves it in git history, so decide whether to clean that too.

### B2. Music candidates

I checked licences and descriptions, not how they sound.

| Candidate                                                                               | Licence on its page                                    | Why consider it                                                                                                                                                                                                 |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **[Puzzle Loops Vol. 1](https://yema7582.itch.io/puzzle-loops-vol1)**                   | CC0, no credit, free                                   | **First choice.** Four loops of about 2 min, WAV and OGG. _Bright Tiles_ (108 BPM, "brighter and bouncier") for races. _Quiet Library_ (76 BPM, no drums) for menus. Made with code, so it may sound synthetic. |
| [Tiny Puzzle BGM Loops Vol. 1](https://yema7582.itch.io/tiny-puzzle-bgm-vol1)           | CC0 per the [author's page](https://yema7582.itch.io/) | More variety from the same author                                                                                                                                                                               |
| [Ukulele Forest](https://opengameart.org/content/ukulele-forest-beginning-loop-and-end) | CC0                                                    | Ukulele with a start, loop and end. The loop file is only 112 KB, so it is probably short.                                                                                                                      |
| [Cozy Music Lite](https://hiimspaceyyy.itch.io/cozy-music-lite)                         | Free for games, no credit, **no redistribution**       | Best structure: every track has a matching "calm" version without the melody. Each is about 55 s. Has the public-repo problem.                                                                                  |
| [Cozy Cafe Music](https://hiimspaceyyy.itch.io/cozy-cafe-music)                         | Same terms. $2.99, on sale at $2.09                    | Lists ukulele, marimba and pizzicato, the closest match to "papery". Same problem.                                                                                                                              |
| [Incompetech](https://incompetech.com/music/royalty-free/faq.html) (Kevin MacLeod)      | CC BY 4.0, credit required                             | Large, playful catalogue, but the well-known tracks are overused. I did not verify a specific track.                                                                                                            |

[Pixabay](https://pixabay.com/service/license-summary/) needs no credit but bans passing files on unchanged. Its summary does not mention games.

**AI music**

| Service                                                             | Terms and cost                                                                                                                                                                                                                                       | Verdict                                                                                                        |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| [Google Lyria 4](https://aistudio.google.com/docs/music-generation) | $0.10 per request, paid tier only. Up to 5 min. Can edit sections and single instruments. [Google claims no ownership of output](https://aistudio.google.com/docs/terms). Adds an inaudible watermark and asks you to tell users it is AI-generated. | **Best AI fallback**, especially if you already have a Google key for the logo. No promise of a seamless loop. |
| [ElevenLabs Music](https://elevenlabs.io/music-terms)               | Free plan: no downloads, credit required. Starter and up: small "Indie Games" allowed, no credit. [Starter is $6 a month](https://elevenlabs.io/pricing).                                                                                            | Good second choice, if you subscribe for sound effects                                                         |
| [Suno](https://suno.com/terms)                                      | Free is personal, non-commercial only. Paid rights cover only properly downloaded songs. The terms do not mention games.                                                                                                                             | Skip. More conditions, no clear benefit.                                                                       |

AI music has the same US copyright weakness as AI art (see the earlier report). For a hobby game this matters little, except that you could not easily stop others copying it.

### B3. Sound-effect sources

| Source                                                                              | Terms                                                                     | Use for                                                                                          |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| **Your own phone**                                                                  | You own it                                                                | **Tape rip, scissors, paper tear, stamp thump, pencil tap.** Fits the look better than any pack. |
| [Kenney Interface Sounds](https://opengameart.org/content/interface-sounds)         | CC0, 100 OGG files, volume already evened out                             | Clicks, confirms, errors                                                                         |
| [Kenney 50 RPG sounds](https://opengameart.org/content/50-rpg-sound-effects)        | CC0                                                                       | Book and cloth sounds                                                                            |
| [400 Sounds Pack](https://ci.itch.io/400-sounds-pack)                               | CC0, 400 plus 96 extra, WAV                                               | Card and board sounds, chimes                                                                    |
| [Freesound](https://freesound.org/help/faq/)                                        | Differs per sound: CC0, BY or BY-NC. Free login.                          | Gaps. Filter to CC0.                                                                             |
| [Handcrafted Paper UI](https://soundshmyak.itch.io/handcrafted-paper-ui-sound-pack) | Royalty-free, no redistribution, 11 WAVs, price unclear                   | Good theme, but the public-repo problem                                                          |
| [Sonniss GDC bundles](https://sonniss.com/gameaudiogdc/)                            | Royalty-free, no raw redistribution                                       | Skip. 23.5 GB for the 2024 bundle alone.                                                         |
| [SFXMint](https://github.com/sfxmint/sfxmint-mcp)                                   | CC0, AI-made or synthesised. Has an MCP. Free account: 3 downloads a day. | Convenient, but only 14 stars. Try the website first.                                            |

**Owl hoots:** two Freesound recordings show CC0 on their pages: [HOOT.wav](https://freesound.org/s/454842/), a tawny owl, and [a great horned owl](https://freesound.org/people/Sclolex/sounds/363472/). Other popular ones are not CC0: [this one](https://freesound.org/s/338908/) is non-commercial, and [this one](https://freesound.org/s/202917/) needs credit. Real adult owls may sound spooky rather than cheeky. A person doing a silly "hoo", pitched up, may suit the Owlet better. **[judgment]**

**AI sound effects:** [ElevenLabs](https://elevenlabs.io/docs/overview/capabilities/sound-effects) makes clips up to 30 s, with a loop option. Its pricing page lists [about 200 credits each, with 10,000 free credits a month](https://elevenlabs.io/pricing). Commercial use depends on the plan. One Claude Code project shipped [16 clips for about $0.20](https://github.com/Arachnid/ore-war/pull/168), and a person approved them by ear. ElevenLabs' [official skills](https://github.com/elevenlabs/skills) (643 stars, updated Dec 2026) include one for sound effects. They need an API key.

- The old local [elevenlabs-mcp](https://github.com/elevenlabs/elevenlabs-mcp) is archived and deprecated. The [hosted replacement's page](https://elevenlabs.io/docs/agents-platform/operate/hosted-mcp) does not mention sound effects.
- Another project gave up on ElevenLabs after repeatedly using the [wrong kind of key](https://github.com/paryardalani/ParJump/pull/5) and switched to code-made sounds.

**Code-made sounds:** [ZzFX](https://github.com/KilledByAPixel/ZzFX) (MIT) and [jsfxr](https://github.com/chr15m/jsfxr) (public domain) are free and tiny but sound like retro arcade games. They clash with paper. Plain Web Audio is still handy for a soft countdown tick. [Tone.js](https://github.com/Tonejs/Tone.js) is a music-making toolkit and more than you need.

### B4. Proposed sound list

| Moment             | Sound                                        | Source             | Notes                                            |
| ------------------ | -------------------------------------------- | ------------------ | ------------------------------------------------ |
| Button click       | Paper tap or pencil tick                     | Record / Kenney    | Very short and quiet                             |
| Typing             | Soft typewriter or paper tick                | Record / Kenney    | 3 to 5 variants, very quiet, separate off switch |
| Valid word         | Stamp thump plus a small chime               | Record + 400 pack  | The most satisfying sound in the game            |
| Rejected word      | Short paper crumple                          | Record             | Funny, not punishing                             |
| Opponent scores    | Tape rip or paper slide                      | Record             | Quieter than your own point                      |
| Countdown 3-2-1-go | Three wood taps, then scissors snip          | Record / 400 pack  |                                                  |
| Last seconds       | Soft tick, once a second                     | Web Audio / Kenney | Lower the music a little                         |
| Round win          | Two rising notes and a happy hoot            | Pack + owl         | Under 1.5 s                                      |
| Round lose         | Falling notes and a deflated hoot            | Pack + owl         | Under 1.5 s                                      |
| Match win          | Longer jingle, paper confetti, gloating hoot | Pack / AI          | 2 to 4 s                                         |
| Match lose         | Slow paper tear and a snicker                | Record / AI        | 2 to 3 s                                         |
| Owl reactions      | 4 to 6 hoots: smug, panic, laugh, sulk       | Record / Freesound | Do not play one every time                       |

Start with six: click, valid, rejected, countdown, match win, match lose. At present only `point.mp3` exists, and at 4.6 s it is too long for a sound that repeats. **[judgment]**

### B5. Playing it well in a browser

- **Autoplay.** Browsers block sound until the player interacts. Start or resume audio [inside a click](https://developer.chrome.com/blog/autoplay/). The current `armAudio` already follows this idea.
- **Looping.** MP3 files carry a little silence at the start, which can cause a hiccup at each repeat. The fix is to load the music through Web Audio and loop it there. MP3 [may still need its loop points adjusted](https://jakearchibald.com/2016/sounds-fun/). OGG avoids most of that.
- **Format.** Use OGG Vorbis. [Safari has supported it fully since 18.4](https://caniuse.com/ogg-vorbis). Older iPhones need an MP3 or M4A copy as a fallback.
- **Size. [judgment]** Aim for about 1 MB per music track and well under 50 KB per effect. The current track is 2.3 MB at 128 kbps.
- **Library or not.** [Howler](https://github.com/goldfire/howler.js) is popular (25,501 stars, MIT) but was last pushed in Nov 2025. Plain Web Audio is enough for two tracks and a dozen effects, and it gives direct control of fades. **Use plain Web Audio. [judgment]**
- **Menu and race.** Fade between a calm track and a lively one. Dip the music briefly under important sounds.
- **Loop fatigue.** One game-audio writer advises that music last as long as a play session, and warns that [three to five repeats risk fatigue](https://gamedeveloper.com/audio/rethinking-the-audio-loop-in-games). His cheap fixes are to loop about three times and then fade to silence, or to drop the melody on some repeats. For Twolet: alternate two tracks, leave gaps, and keep the default volume low.
- **Controls.** Keep the separate music and effects volumes, and remember the player's choice between visits. The current hook does not save it.

### B6. Can Claude judge the sound?

**No.** Anthropic's [model page](https://platform.claude.com/docs/en/models/overview) lists text and image input only. Claude can:

- check length, loudness, clipping, silence and file size
- draw a waveform and look for a jump at the loop point
- write prompts, name files, track licences and wire everything up

It cannot tell you whether a track is cosy, a hoot is funny, or a loop is annoying.

[Gemini can take audio input](https://aistudio.google.com/docs/audio), including non-speech sounds, but reduces it to low-quality mono first. It could help sort many clips. I found no evidence that it judges musical taste reliably.

**You need to listen**, ideally by playing three real matches with each candidate, on laptop speakers and on headphones. A simple page with play buttons, like the logo comparison page, would make this easy.

---

## What changed since the earlier report

- It says that even with reference features, image-model output is raster and must be redrawn. **That is now too broad.** Recraft and Quiver output real vectors. Redrawing in parts is still needed for animation, so the advice mostly stands.
- It recommends Rive. Its [prices still hold](https://rive.app/pricing) (free with a splash screen, $9 a month without). Rive now also has a command-line tool that coding agents can use. The Owlet already works in SVG and CSS, so I see no reason to switch for this job.
- "Do not use an owl" was overruled in ADR 0001 for a small friends-only game. That ADR says to revisit if the game goes public. Public hosting would be the time to do so.

## Decisions for the owner

1. **Logo only, or mascot redesign too?** I suggest logo first, then update the mascot to match.
2. **Is a small Google API bill acceptable?** It is only needed if Claude's own drawings lack charm.
3. **Will you record paper sounds?** It is the cheapest way to get a distinctive result.
4. **Will the repo stay public?** This decides whether non-CC0 packs are practical.
5. **Is AI-made music acceptable to you**, if the CC0 tracks do not suit?
6. **What should happen to `bg.mp3`**, including in git history?

## Not verified

- How any music or sound actually sounds, and whether any loop is truly seamless.
- Output quality of Recraft, Quiver or Nano Banana 3 on this owl.
- Recraft's paid plan prices, and OpenAI's prices on its own site.
- Whether Recraft's MCP offers every vector model, or ElevenLabs' hosted MCP offers sound effects.
- Whether the PNG art in the eight-mascot example was AI-made.
- The full licence files inside the itch.io downloads. Read them after downloading.
- kenney.nl refused my request, so its licence was checked on Kenney's OpenGameArt uploads.
- Reddit accounts. My searches did not surface useful ones.
