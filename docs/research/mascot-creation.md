# Mascot creation for Twolet: research notes

Researched 2026-12-21. Sources are listed at the end. Where a claim rests only on a secondary source, a search-result snippet, or my own judgment, it is marked **[secondary]**, **[snippet]** or **[judgment]**.

## TL;DR

- **Design the shape first.** Duolingo's own write-up of the Duo redesign says the silhouette was "the most important part." Valve validated Team Fortress 2 characters by checking they read in pure black silhouette. Simple geometry also pays off in animation: Duolingo says making Duo "more or less a cylinder with wings" cut animation and illustration time "drastically." ([Duolingo](https://blog.duolingo.com/reshaping-duo/), [Valve/SIGGRAPH](https://www.advances.realtimerendering.com/s2007/Mitchell-IllustrativeRenderingInTF2(Siggraph07%20Course%20Notes).pdf), [Apple Developer](https://developer.apple.com/news/?id=e2e1faj4))
- **Twolet needs about 6 to 8 reaction states, not dozens.** Before 2018 Duo had only two states, happy and crying. Duolingo added more emotions to make him a game-style character. [judgment] For a commentator, the list is: idle, thinking, panic, cheer, laugh, gloat, plus a logo pose and a blink.
- **Use Rive for the commentator.** Duolingo's own engineering blog says it uses Rive state machines for character animation, with files small enough for Android, iOS and the web. Lottie is the main alternative, but it is a playback format first; interactivity comes from the newer dotLottie state machines. Plain SVG plus CSS is the cheapest option for the static logo. ([Duolingo](https://blog.duolingo.com/world-character-visemes), [Rive docs](https://rive.app/docs/editor/state-machine/state-machine), [dotLottie docs](https://docs.lottiefiles.com/en/format/dotlottie/interactivity/state-machines))
- **Pure AI output is not copyrightable in the US. Prompts alone do not count as authorship.** The US Copyright Office's Part 2 report (Jan 2025) says this, and the Supreme Court declined to hear *Thaler* in March 2026. Small edits on top of AI output were also held "too minor" in *Zarya of the Dawn*. Because the mascot doubles as the logo, draw or substantially redraw it yourself. Treat AI as a moodboard or sketch helper only. ([USCO](https://www.copyright.gov/newsnet/2025/1060.html), [Zarya decision](https://www.copyright.gov/docs/zarya-of-the-dawn.pdf))
- **Do not use an owl.** Duolingo holds a US registered design mark for an owl "with large eyes, a beak, and three half circle feathers on the chest" (Reg. 7139567). "Twolet" already contains "owlet," and USPTO likelihood-of-confusion analysis turns on overall "commercial impression." Bookworms are also taken (Lex, PopCap/EA). ([USPTO TSDR](https://tsdr.uspto.gov/statusview/sn90157420), [USPTO](https://www.uspto.gov/trademarks/search/likelihood-confusion))

---

## 1. Process from concept to final art

### 1.1 Design brief

There is no single canonical brief format. Duolingo's posts show what a brief needs to settle:

- **Fixed constraints up front.** In the Duo reshape, color and species were not up for change. The aim was a "single consistent design" across every platform. ([Duolingo: Reshaping Duo](https://blog.duolingo.com/reshaping-duo/))
- **A role, not just a look.** Duolingo calls Duo a coach. **[snippet]** This appears in search snippets of Duolingo's design hub; the original page now redirects to [blog.duolingo.com/hub/design](https://blog.duolingo.com/hub/design). Its World Characters were chosen to match product tone, which "continually walks the line between authentic and outrageous." Fantasy figures were rejected as "too far removed" from the product. ([Duolingo: Building character](https://blog.duolingo.com/building-character/))
- **Visual language shared with the brand.** New characters reused Duo's traits: simple geometry, big eyes, distinctive body shape and detached feet. ([Duolingo: Building character](https://blog.duolingo.com/building-character/))

**Twolet brief, drafted from the above [judgment]:**

| Field | Twolet answer |
|---|---|
| Role | Trash-talking commentator and race announcer, not a teacher. |
| Tone | Competitive, silly, a little smug, never mean. |
| Must read at | 32 px app icon and about 64 to 96 px in the game HUD on a phone. |
| Fixed | One of the four paper directions, a 1 to 3 color palette, and a species with no famous-mascot collision (see 4.4). |
| Letter tie-in | The body or a prop can hold two letters. Think mail, ink, folding, or a creature that can make letter shapes. |
| Required states | Listed in 1.4. |

### 1.2 Silhouette tests

- Duolingo: "The most important part of Duo's reshaping was, obviously, Duo's shape/silhouette… if the overall shape is not appealing, then the details within that shape can't compliment it successfully." They iterated for months and reviewed daily. Drafts went to vector once a direction was promising. ([Duolingo: Reshaping Duo](https://blog.duolingo.com/reshaping-duo/))
- Valve (TF2): the nine classes "were carefully designed to be very distinct from one another." Valve says that showing the characters read "even with no internal detail was used to validate the character design during the concept phase." ([Mitchell, Francke, Eng, SIGGRAPH 2007 course notes](https://www.advances.realtimerendering.com/s2007/Mitchell-IllustrativeRenderingInTF2(Siggraph07%20Course%20Notes).pdf))
- Simple shapes are cheaper to animate. Duolingo's Tyler Murphy: "His wings are just half circles hiding behind the body… He's more or less a cylinder with wings, and that made the animation and illustration time go down drastically." ([Apple Developer: The evolution of the Duolingo owl](https://developer.apple.com/news/?id=e2e1faj4))

**Practical test [judgment].** Fill each thumbnail solid black and shrink it to 32 px. Put it next to an owl and a worm silhouette. If it is not identifiable, or it looks like one of them, iterate.

### 1.3 Model sheets and turnarounds

- A model sheet shows a character from several angles, poses and expressions. It keeps many artists "on model." **[secondary]** ([Wikipedia: Model sheet](https://en.wikipedia.org/wiki/Model_sheet))
- Disney's Character Model Department ran from late 1937 to 1941. It made reference models that were "distributed and tracked" because they "were used by many animators." ([D23, Disney's official fan club](https://d23.com/walt-disney-and-the-creation-of-the-character-model-department/))
- Duolingo chose a slight quarter-turn as Duo's "best angle" after fixing the shape. ([Duolingo: Reshaping Duo](https://blog.duolingo.com/reshaping-duo/))

**For a solo dev [judgment]:** a full 5-view turnaround is mostly for 3D or multi-artist teams. A flat 2D web mascot needs a front view, a three-quarter "hero" view, and maybe a side view, plus proportion notes such as head:body ratio and eye spacing. The main value is keeping yourself consistent across months, and keeping any AI or commissioned helper on model.

### 1.4 Expression sheets and how many poses

- Duolingo's Tyler Murphy on Duo before the 2018 redesign: "we had two versions of this owl all over the place: happy state and crying state. He didn't have the full spectrum of emotions like you'd see in a videogame… Duo was closer to the Twitter bird, where you only see him in one version, posture, and expression." ([Apple Developer](https://developer.apple.com/news/?id=e2e1faj4))
- Duolingo's World Characters each have a unique animation for correct answers, plus mid-lesson animations for streaks. ([Duolingo: Building character](https://blog.duolingo.com/building-character/))
- Lily, the video-call character: "eight different head animations and eight body animations that dynamically combine." That gives more than 64 idle variations, so the idle loop never repeats noticeably. The Rive file is "under a megabyte." ([Rive blog](https://rive.app/blog/duolingo-s-ai-powered-video-call-brings-lily-to-life))
- Duolingo's lip-sync system uses "20+ mouths" (visemes). Twolet has no speech, so this is out of scope. ([Duolingo: World character visemes](https://blog.duolingo.com/world-character-visemes))

No primary source gives a "typical" pose count for app mascots. **[judgment]** Twolet's events map to this minimum set:

| State | Trigger in Twolet | Notes |
|---|---|---|
| Logo / neutral | App icon, splash, header | Static SVG. |
| Idle (+ blink) | Lobby, waiting | Loop. Blink on a random timer to avoid robotic repetition. |
| Thinking / watching | Round running, timer comfortable | Optional. Can be idle with eyes tracking. |
| Panic | Timer under about 5 s | Intensity can scale with time left. A number input in Rive does this. |
| Cheer | Valid word submitted | Short one-shot, then back to idle. |
| Laugh / mock | Invalid word | One-shot. Keep it playful. |
| Gloat | Match end, winner | Hold pose. Can carry the winner's name. |
| Sulk (optional) | Match end, you lost | Gives the loser a laugh too. |

That is 6 required states plus 2 optional ones. Design all of them first as a static expression sheet, in the same three-quarter view, before animating anything.

---

## 2. Who makes them

### 2.1 Self-drawn

This option gives the clearest copyright position. The work is entirely human-authored, so it is protectable under the human-authorship rule in 2.3. It also fits the paper direction: hand-cut or hand-drawn shapes scanned in, then vectorized. Vectorizing is mechanical and does not create a new authorship question. **[judgment]**

### 2.2 Commissioned illustrators

Cost data from first-party marketplace pages. Both Upwork and Fiverr returned HTTP 403 to direct fetches, so these figures come from search snippets of their own pages. **[snippet]**

- **Upwork:** graphic designers range "$15 to $150 an hour" with an average around $25/hr. The illustrator band is $15 to $45/hr, and the visual-designer median is $30 to $60/hr. Upwork notes that logo designers often quote a flat rate. ([Upwork: graphic designer cost](https://www.upwork.com/hire/graphic-designers/cost/), [Upwork: logo designer cost](https://www.upwork.com/hire/logo-designers/cost/))
- **Fiverr:** logo design ranges "$20 to upwards of $2,500." The graphic-design guide tiers are under $55, $55 to $125, and $125 and up. The mascot-logo hire page cites an average of about $54 per job, and mascot gigs start around $10 to $50. ([Fiverr: logo design costs](https://www.fiverr.com/resources/guides/graphic-design/logo-design-costs), [Fiverr: graphic design cost](https://www.fiverr.com/resources/guides/graphic-design/graphic-design-cost), [Fiverr: mascot logo design](https://www.fiverr.com/hire/mascot-logo-design))
- **Other places to find artists:** Dribbble has a services marketplace for mascot designers ([Dribbble](https://dribbble.com/services/search/mascot-designer-for-hire)). Rive has a marketplace of community files, including character rigs ([Rive marketplace example](https://rive.app/marketplace/15790-29762-interactive-duolingo-character/)).

**Caveat [judgment].** The low marketplace figures are for a single logo image. A logo plus a 6 to 8 state expression sheet plus a Rive rig is a much larger job. When commissioning, ask for these in writing:

- a full copyright assignment, or a work-for-hire clause where valid;
- the source files (vector or `.riv`);
- a statement that no generative AI was used, which keeps the copyright clean per 2.3.

### 2.3 AI image generation

**Consistency problem.** Tool vendors acknowledge it in their own docs:

- OpenAI's image-generation guide, under Limitations: the model "may occasionally struggle to maintain visual consistency for recurring characters or brand elements across multiple generations." It also notes that it "can still struggle with precise text placement," which matters for a letter-themed mascot. It does support reference-image edits and transparent PNG/WebP output. ([OpenAI API docs](https://developers.openai.com/api/docs/guides/image-generation))
- Midjourney added a consistency feature, Omni Reference (V7, which costs 2x GPU time), after the earlier `--cref` character reference. Newer docs describe an Edit model taking up to 4 reference images. **[snippet]** The docs returned 403 to direct fetches. ([Midjourney: Omni Reference](https://docs.midjourney.com/hc/en-us/articles/36285124473997), [Midjourney: character reference / Edit](https://docs.midjourney.com/docs/character-reference))
- Even with reference features, the output is raster. You would still need to redraw it as vector or Rive shapes to animate it. **[judgment]**

**Copyright position (US):**

- **USCO Part 2 report (Jan 29, 2025):** AI outputs are protectable "only where a human author has determined sufficient expressive elements." That can include human work "perceptible in an AI output" or human "creative arrangements or modifications of the output," "but not the mere provision of prompts." Using AI as a tool "does not bar copyrightability." ([USCO NewsNet 1060](https://www.copyright.gov/newsnet/2025/1060.html), [USCO AI hub](https://copyright.gov/ai/))
- **Zarya of the Dawn (Feb 21, 2023):** Midjourney images "are not the product of human authorship." The author's own edits to Zarya's lips and mouth were "too minor and imperceptible to supply the necessary creativity." Edited AI material is registrable only if the new work has a "sufficient amount of original authorship." ([USCO letter](https://www.copyright.gov/docs/zarya-of-the-dawn.pdf))
- **Registration guidance (Mar 16, 2023):** applicants must disclose AI-generated material in works they register. ([USCO policy statement](https://www.copyright.gov/ai/ai_policy_guidance.pdf))
- ***Thaler v. Perlmutter*:** the D.C. Circuit upheld the human-authorship requirement in 2025. The Supreme Court denied certiorari on March 2, 2026 (No. 25-449). ([Supreme Court docket](https://www.supremecourt.gov/docket/docketfiles/html/public/25-449.html))
- **Trademark is separate.** The USPTO treats a logo as a trademark that "identifies your goods or services." That protection comes from use in commerce, not from authorship. ([USPTO](https://www.uspto.gov/trademarks/basics/trademark-patent-copyright)) Copyright is still what lets you stop someone copying the mascot artwork onto unrelated merch, or building a lookalike character. **[judgment]**

**Tool terms of service:**

- **OpenAI:** you "retain your ownership rights in Input," and OpenAI assigns "all our right, title, and interest, if any, in and to Output." Output "may not be unique and other users may receive similar output," and the assignment "does not extend to other users' output." ([OpenAI Terms of Use](https://openai.com/policies/row-terms-of-use/)) The "if any" matters: OpenAI cannot hand over a copyright that USCO says does not exist.
- **Midjourney:** a company earning more than $1,000,000 USD a year must hold a Pro or Mega plan to own its Assets or use them commercially. **[snippet]** The page returned 403 to direct fetches. The commonly quoted ownership line is "You own all Assets You create… to the fullest extent possible under applicable law." That wording is **[secondary]** and was not verified on the official page. ([Midjourney ToS](https://docs.midjourney.com/docs/terms-of-service), [Midjourney: Using images commercially](https://docs.midjourney.com/hc/en-us/articles/27870375276557-Using-Images-Commercially))
- **Adobe Firefly:** outputs may generally be used commercially, except from beta features Adobe marks as non-commercial. Adobe's 2023 additional terms state "the Output may not be protectable by Intellectual Property Rights" and that output "may not be unique." Firefly's first commercial model was trained on Adobe Stock, openly licensed and public-domain content. IP indemnification is an Enterprise add-on. **[snippet]** for the user-guidelines wording. ([Adobe Gen AI User Guidelines](https://www.adobe.com/uk/legal/licenses-terms/adobe-gen-ai-user-guidelines.html), [Adobe Gen AI Additional Terms 2023 (PDF)](https://adobe.com/content/dam/cc/en/legal/servicetou/Adobe-Generative-AI-Additional-Terms_en_US_20230908.pdf), [Adobe Firefly FAQ](https://helpx.adobe.com/firefly/faq.html), [Firefly for business](https://business.adobe.com/si/products/firefly-business/firefly-ai-approach.html))

**Net [judgment].** For a mascot that is also the logo, AI-generated art you can't copyright, that others may get near-duplicates of, and that drifts between generations is a poor foundation. AI is fine for moodboards and silhouette brainstorming. The final shapes should be drawn by you or a hired artist.

---

## 3. Formats for a web app

### 3.1 Runtime sizes (measured)

Method: I downloaded the files from unpkg on 2026-12-21 and gzipped them with `gzip -9`. Real Brotli transfer would be somewhat smaller. The npm "unpacked size" figures include every build variant, so they overstate what ships.

| Runtime | File | Raw | gzip |
|---|---|---|---|
| Rive `@rive-app/canvas-lite` 2.61.0 | `rive.wasm` | 940 KB | 387 KB |
| | `rive.js` | 515 KB | 125 KB |
| Rive `@rive-app/canvas` 2.61.0 | `rive.wasm` | 2.44 MB | 1.02 MB |
| Rive `@rive-app/webgl2` 2.61.0 | `rive.wasm` | 2.87 MB | 1.19 MB |
| | `rive.js` | 717 KB | 167 KB |
| `lottie-web` 5.13.0 | `lottie.min.js` | 306 KB | 76 KB |
| | `lottie_light.min.js` | 168 KB | 46 KB |
| `@lottiefiles/dotlottie-web` 0.84.0 | `dotlottie-player.wasm` | 1.23 MB | 492 KB |

The React wrappers (`@rive-app/react-canvas-lite`, `@rive-app/react-webgl2`) are about 51 KB unpacked on top of the core packages. Version numbers come from `npm view`.

### 3.2 Format by format

**SVG (+ CSS or a small JS animation library)**
- Zero runtime cost. It is accessible via `<title>` and `role="img"`, sharp at any size, and themeable with CSS variables. In Vite it can be inlined as a React component.
- This is the right format for the logo, favicon and app icon. It also works for simple reactions such as a squash/stretch bounce, a shake on wrong answers, or swapping between pre-drawn expression SVGs.
- Downside: complex blended character motion means hand-writing animation code. **[judgment]**

**Sprite sheets (PNG/WebP + CSS `steps()`)**
- CSS `steps()` "divides the input time into a specified number of intervals that are equal in length." Driving `background-position` with it gives frame-by-frame playback with no JS runtime. ([MDN: steps()](https://developer.mozilla.org/en-US/docs/Web/CSS/easing-function/steps))
- Fits a hand-made paper look: you can photograph real cut-paper frames, and stop-motion jitter is on-brand.
- Cost: every frame of every state is a bitmap, so you need 2x/3x assets for phones. There is no blending between states. **[judgment]**

**Lottie / dotLottie**
- lottie-web renders "After Effects animations natively on Web, Android and iOS." Files are exported as JSON via the Bodymovin plugin. There are `svg`, `canvas` and `html` renderers. Image sequences, video and audio are unsupported, and inverted masks are expensive. ([lottie-web README](https://github.com/airbnb/lottie-web))
- Classic Lottie is a timeline-playback format. Interactivity now lives in **dotLottie state machines**: inputs (numeric, string, boolean, events), states, transitions and guards, stored in the `.lottie` archive's `s/` directory. "The machine is always in exactly one state at a time." ([dotLottie state machines](https://docs.lottiefiles.com/en/format/dotlottie/interactivity/state-machines)) The web player exposes methods such as `stateMachineLoad` and `stateMachineSetBooleanInput` ([dotlottie-web wiki](https://github.com/lottiefiles/dotlottie-web/wiki/State-Machines)).
- Authoring normally requires After Effects, a paid Adobe subscription. **[judgment]**
- Choose it if you already animate in AE. The smallest pure-JS runtime of the animated options is `lottie_light`.

**Rive**
- A state machine connects "your timelines with logic." Layers play one state each, and several layers play simultaneously. Older files use Inputs (boolean/number/trigger), and the docs now say "Use data binding for new work." ([Rive: State machine](https://rive.app/docs/editor/state-machine/state-machine))
- This model fits Twolet directly. Put panic, cheer and laugh on one layer and blink or idle on another. The timer value drives panic intensity and a trigger fires cheer. **[judgment]**
- React uses `useRive({ src, stateMachines, autoplay })`. Values are set via view-model hooks, and the canvas sizes itself to its container. ([Rive: React](https://rive.app/docs/runtimes/react/react))
- Renderer choice: `webgl2` gives full Rive Renderer features but is the largest. `canvas` is smaller and better for multiple instances. `canvas-lite` is "the smallest" with reduced features: no Rive Text, Layouts, Scripting or Audio. ([Rive: Choose a renderer](https://rive.app/docs/runtimes/choose-a-renderer/overview), [Rive: Web JS](https://rive.app/docs/runtimes/web/web-js))
- WASM loads from unpkg by default. You can self-host it via `RuntimeLoader.setWasmUrl`, but "the rive.wasm file version must match" the package version. Preload with `<link rel="preload">`. ([Rive: Preloading WASM](https://rive.app/docs/runtimes/react/preloading-wasm))
- Runtimes are open source under MIT ([rive-wasm on GitHub](https://github.com/rive-app/rive-wasm)). Editor pricing: on the Free plan you can ship, but exports "play a Rive splash screen." The $9 Cadet plan removes it. ([Rive pricing](https://rive.app/pricing))
- First-party proof at scale: Duolingo says it chose Rive because files were "small enough to run on Android, iOS, and the Web." It uses the State Machine to control "which animation states play… and how they blend." ([Duolingo: World character visemes](https://blog.duolingo.com/world-character-visemes))

### 3.3 Tradeoffs for Twolet specifically

| | SVG + CSS | Sprite sheet | Lottie / dotLottie | Rive (canvas-lite) |
|---|---|---|---|---|
| Runtime added | 0 | 0 | 46 to 76 KB gz JS, or about 490 KB gz WASM for dotLottie | about 510 KB gz (WASM + JS) |
| Reactive states with blending | Manual | No | Yes (dotLottie SM) | Yes (core feature) |
| Authoring tool cost | Free (Figma, Inkscape, hand) | Free | After Effects | Free with splash, $9/mo without |
| Paper / collage look | Good | Best (real scans) | Good | Good (vector + image meshes) |
| Logo use | Yes | No | No | No (export SVG separately) |

**[judgment]** Twolet is a multiplayer game on phones, so lazy-load the Rive runtime after the lobby screen renders. Keep the SVG logo in the main bundle. Honor `prefers-reduced-motion`, which detects a setting to "minimize the amount of non-essential motion" because animation "can trigger discomfort for those with vestibular motion disorders" ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)). In reduced-motion mode, swap to static expression frames.

---

## 4. What makes mascots iconic

### 4.1 Duolingo's Duo (first-party)

- **Fixed identity, evolving form.** Species and color were locked during the redesign. Only shape and cosmetic details changed. ([Duolingo: Reshaping Duo](https://blog.duolingo.com/reshaping-duo/))
- **Silhouette and simplicity.** The silhouette was the top priority. The "cylinder with wings" simplification made Duo cheap to animate and let him appear "in more places throughout the app." ([Duolingo](https://blog.duolingo.com/reshaping-duo/), [Apple Developer](https://developer.apple.com/news/?id=e2e1faj4))
- **Emotional range.** Duolingo moved deliberately from two states to "the full spectrum of emotions like you'd see in a videogame." ([Apple Developer](https://developer.apple.com/news/?id=e2e1faj4))
- **A personality people can meme.** The crying-Duo email "spawned a meme." Ryan Sims: "People meme-ified Duo as this thing that will hunt you down if you don't do your Spanish lesson." ([Apple Developer](https://developer.apple.com/news/?id=e2e1faj4)) The 2025 "death of Duo" stunt shows the persona can carry marketing on its own. **[secondary]** ([NPR](https://npr.org/2025/02/26/nx-s1-5309785/duolingo-owl-mascot-lives))
- **Animation in Rive.**
  - Duolingo's engineering blog describes the Rive State Machine driving World Character mouths alongside body animations. ([Duolingo](https://blog.duolingo.com/world-character-visemes))
  - Rive's case study on Lily covers combinatorial idle animations and a file under 1 MB. Duolingo also hires "creative technologists" who combine animation and engineering. ([Rive blog](https://rive.app/blog/duolingo-s-ai-powered-video-call-brings-lily-to-life))
  - Neither first-party post names Duo himself as a Rive asset. The general claim that "Duolingo characters run on Rive" is backed first-party only for World Characters and Lily.
- **A consistent world.** The World Characters reuse Duo's design traits, including big eyes, simple geometry and detached feet. ([Duolingo: Building character](https://blog.duolingo.com/building-character/))

### 4.2 Bookworm Adventures' Lex

First-party material on Lex's design is thin.

- PopCap's senior producer Tysen Henderson describes the game as "a whimsical adventure involving a heroic worm named Lex." Its humor works on multiple levels, with "'inside' references." ([Game Developer](https://www.gamedeveloper.com/game-platforms/analysis-the-fun-of-language-development-with-i-bookworm-adventures-i-)) This is an interview, so it is first-party speech in a secondary outlet.
- A GDC session, "Bookworm Adventures Post-Mortem" (Tysen Henderson, Jeff Weinstein), exists in the GDC Vault, but I could not access its content. ([GDC Vault](https://www.gdcvault.com/play/1019226/contactUs))
- **[secondary]** Lex was voiced by PopCap co-founder and CCO Jason Kapalka. EA removed the game from digital storefronts in 2016. ([Wikipedia](https://en.wikipedia.org/wiki/Bookworm_Adventures)) A Gamezebo piece on Lex's origin returned 403. ([Gamezebo](https://www.gamezebo.com/news/lexs-big-adventure-how-the-bookworm-busted-out/))

**Takeaway [judgment].** Lex works because the animal is a pun on the activity ("bookworm" is someone who loves words). Twolet's mascot should carry the same kind of one-step pun on its own mechanic: two letters, racing, and sending words.

### 4.3 Applying this to Twolet [judgment]

What the sources have in common:

1. a fixed, simple, testable silhouette;
2. one locked color identity;
3. a clear role and attitude (coach for Duo, hero for Lex, heckler-commentator for Twolet);
4. an emotional range wide enough to react to every game event;
5. a pun or idea that explains why this animal.

### 4.4 Collision risk with famous mascots

- **Owl. Avoid.**
  - Duolingo, Inc. holds US Reg. No. 7139567 (registered Aug 15, 2023) for a design mark described as "an owl with large eyes, a beak, and three half circle feathers on the chest." ([USPTO TSDR](https://tsdr.uspto.gov/statusview/sn90157420))
  - That specific registration is for "stuffed and plush toys" (Class 28). Third-party databases list related owl-design filings, e.g. stickers, Serial 90157399. **[secondary]** ([Trademark Elite](https://www.trademarkelite.com/trademark/trademark-detail/90157399/mark))
  - I did not verify a registration in software or education classes. Duolingo's unregistered rights from use in the app are not covered by the USPTO search either.
  - The USPTO says marks conflict when they share "a dominant design element" and "convey the same overall visual commercial impression." Relatedness of goods matters, for example goods "sold to the same purchasers." ([USPTO: Likelihood of confusion](https://www.uspto.gov/trademarks/search/likelihood-confusion))
  - Duolingo is a gamified word app, Twolet is a word game, and "Twolet" contains "owlet." An owl mascot, especially a green one, invites confusion claims and reads as derivative. **[judgment]** This is not legal advice.
- **Bookworm / worm.** This is Lex's territory (PopCap/EA), and it was your stated reference. A worm is a direct echo. **[judgment]**
- **Pigeon.** It fits the postal theme. However, Mo Willems' Pigeon is a major licensed picture-book character with its own company, Hidden Pigeon Company. ([Hachette](https://www.hachettebookgroup.com/articles/hidden-pigeon-company-expands-partnership-with-union-square-co)) A pigeon is usable if it doesn't share that simple-outline, big-eyed, bus-obsessed look. **[judgment]**
- **Check before committing.** Search USPTO design codes and app stores for the chosen animal plus "word game." The design code for owls was 03.15.07 in the Duolingo record above. **[judgment]**

**Candidate animals that pun on the mechanic [judgment]:**

| Animal | Pun or fit | Paper direction | Collision notes |
|---|---|---|---|
| Snail ("snail mail") | Comic contrast: a slow animal hosting a speed race. Panic is very funny on a snail. | Postal | Check mail and delivery brands. |
| Octopus / squid | Ink, many arms typing, can hold two letters. | Doodle (ink) | Many generic uses, no dominant word-game owner known. |
| Paper-crane-style bird or origami frog | The body is folded paper and can unfold into letters. | Folded paper | Avoid owl-shaped origami. |
| Two-headed or twin creature | "Two" letters, with one head per letter. Arguing heads make natural commentary. | Collage | Distinctive. Harder to read at 32 px. |

---

## 5. Recommendations for a solo dev (ordered)

1. **Choose the paper direction first.** It decides the format: real cut-paper scans push toward sprites or SVG, while flat vector collage or doodle pushes toward Rive. Lock 1 to 3 brand colors, and not Duolingo green.
2. **Choose a non-owl, non-worm animal with a one-step pun on the game.** Snail mail or a two-headed creature fit the competitive, silly tone. Run a quick USPTO and app-store check on it.
3. **Write the one-page brief from 1.1.** Thumbnail 20 to 30 silhouettes by hand. AI is acceptable here as a moodboard aid only. Run the black-fill test at 32 px and pick the one that survives.
4. **Draw the final character yourself, or commission it with a written copyright assignment and a no-AI clause.** Build a front plus three-quarter model sheet and the 6 to 8 state expression sheet from 1.4 as static vectors. This keeps the logo copyrightable under USCO guidance.
5. **Ship the static version first.** Use an SVG logo, plus expression swaps with CSS squash/shake on game events. This costs nothing in bundle size and lets you playtest whether the commentary is funny.
6. **Then animate in Rive using `@rive-app/react-canvas-lite`.**
   - One state machine, with a reactions layer (panic driven by a number input or view-model property for time left; cheer, laugh and gloat as triggers) and an idle/blink layer.
   - Lazy-load and self-host the version-matched WASM.
   - Pay $9 a month for Cadet only once you ship, to remove the splash screen.
7. **Respect `prefers-reduced-motion` and keep reactions short (under about 1 s).** The mascot should never block the input or the timer during a race.

---

## Sources

**Duolingo and Rive (first-party)**
- Duolingo, "Reshaping Duo": https://blog.duolingo.com/reshaping-duo/
- Duolingo, "Building character": https://blog.duolingo.com/building-character/
- Duolingo, "World character visemes": https://blog.duolingo.com/world-character-visemes
- Duolingo design hub: https://blog.duolingo.com/hub/design
- Apple Developer, "The evolution of the Duolingo owl" (interviews with Duolingo staff): https://developer.apple.com/news/?id=e2e1faj4
- Rive blog, Duolingo's video call and Lily: https://rive.app/blog/duolingo-s-ai-powered-video-call-brings-lily-to-life

**Character design references**
- Valve, Mitchell, Francke and Eng, "Illustrative Rendering in Team Fortress 2," SIGGRAPH 2007 course notes: https://www.advances.realtimerendering.com/s2007/Mitchell-IllustrativeRenderingInTF2(Siggraph07%20Course%20Notes).pdf
- D23, "Walt Disney and the Creation of the Character Model Department": https://d23.com/walt-disney-and-the-creation-of-the-character-model-department/
- Wikipedia, "Model sheet" [secondary]: https://en.wikipedia.org/wiki/Model_sheet

**Bookworm Adventures**
- Game Developer, Bookworm Adventures interview with Tysen Henderson: https://www.gamedeveloper.com/game-platforms/analysis-the-fun-of-language-development-with-i-bookworm-adventures-i-
- GDC Vault, "Bookworm Adventures Post-Mortem": https://www.gdcvault.com/play/1019226/contactUs
- Wikipedia, "Bookworm Adventures" [secondary]: https://en.wikipedia.org/wiki/Bookworm_Adventures
- Gamezebo, Lex origin piece (not accessible): https://www.gamezebo.com/news/lexs-big-adventure-how-the-bookworm-busted-out/

**US Copyright Office and courts**
- USCO, AI initiative hub: https://copyright.gov/ai/
- USCO, NewsNet 1060, Part 2 report release: https://www.copyright.gov/newsnet/2025/1060.html
- USCO, Part 2 report: https://www.copyright.gov/ai/Copyright-and-Artificial-Intelligence-Part-2-Copyrightability-Report.pdf
- USCO, AI registration guidance (2023): https://www.copyright.gov/ai/ai_policy_guidance.pdf
- USCO, Zarya of the Dawn decision: https://www.copyright.gov/docs/zarya-of-the-dawn.pdf
- Supreme Court docket 25-449 (*Thaler v. Perlmutter*): https://www.supremecourt.gov/docket/docketfiles/html/public/25-449.html

**USPTO and trademark records**
- USPTO, trademark vs. copyright: https://www.uspto.gov/trademarks/basics/trademark-patent-copyright
- USPTO, likelihood of confusion: https://www.uspto.gov/trademarks/search/likelihood-confusion
- USPTO TSDR, Serial 90157420 (Duolingo owl design mark): https://tsdr.uspto.gov/statusview/sn90157420
- Trademark Elite, Serial 90157399 [secondary]: https://www.trademarkelite.com/trademark/trademark-detail/90157399/mark

**AI tool documentation and terms**
- OpenAI, image generation guide: https://developers.openai.com/api/docs/guides/image-generation
- OpenAI, Terms of Use: https://openai.com/policies/row-terms-of-use/
- Midjourney, Terms of Service [snippet]: https://docs.midjourney.com/docs/terms-of-service
- Midjourney, Using images commercially [snippet]: https://docs.midjourney.com/hc/en-us/articles/27870375276557-Using-Images-Commercially
- Midjourney, Omni Reference [snippet]: https://docs.midjourney.com/hc/en-us/articles/36285124473997
- Midjourney, character reference / Edit [snippet]: https://docs.midjourney.com/docs/character-reference
- Adobe, Generative AI User Guidelines: https://www.adobe.com/uk/legal/licenses-terms/adobe-gen-ai-user-guidelines.html
- Adobe, Generative AI Additional Terms (2023): https://adobe.com/content/dam/cc/en/legal/servicetou/Adobe-Generative-AI-Additional-Terms_en_US_20230908.pdf
- Adobe, Firefly FAQ: https://helpx.adobe.com/firefly/faq.html
- Adobe, Firefly for business: https://business.adobe.com/si/products/firefly-business/firefly-ai-approach.html

**Illustrator marketplaces**
- Upwork, graphic designer cost [snippet]: https://www.upwork.com/hire/graphic-designers/cost/
- Upwork, logo designer cost [snippet]: https://www.upwork.com/hire/logo-designers/cost/
- Fiverr, logo design costs [snippet]: https://www.fiverr.com/resources/guides/graphic-design/logo-design-costs
- Fiverr, graphic design cost [snippet]: https://www.fiverr.com/resources/guides/graphic-design/graphic-design-cost
- Fiverr, mascot logo design [snippet]: https://www.fiverr.com/hire/mascot-logo-design
- Dribbble, mascot designer services: https://dribbble.com/services/search/mascot-designer-for-hire

**Rive docs**
- State machine: https://rive.app/docs/editor/state-machine/state-machine
- React runtime: https://rive.app/docs/runtimes/react/react
- Web JS runtime: https://rive.app/docs/runtimes/web/web-js
- Choosing a renderer: https://rive.app/docs/runtimes/choose-a-renderer/overview
- Preloading WASM: https://rive.app/docs/runtimes/react/preloading-wasm
- Pricing: https://rive.app/pricing
- rive-wasm on GitHub: https://github.com/rive-app/rive-wasm
- Marketplace example: https://rive.app/marketplace/15790-29762-interactive-duolingo-character/

**Lottie docs**
- lottie-web README: https://github.com/airbnb/lottie-web
- dotLottie state machines: https://docs.lottiefiles.com/en/format/dotlottie/interactivity/state-machines
- dotlottie-web wiki, state machines: https://github.com/lottiefiles/dotlottie-web/wiki/State-Machines

**Web platform**
- MDN, `steps()`: https://developer.mozilla.org/en-US/docs/Web/CSS/easing-function/steps
- MDN, `prefers-reduced-motion`: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion

**Other mascots**
- Hachette, Hidden Pigeon Company: https://www.hachettebookgroup.com/articles/hidden-pigeon-company-expands-partnership-with-union-square-co
- NPR, Duo's return after the 2025 stunt [secondary]: https://npr.org/2025/02/26/nx-s1-5309785/duolingo-owl-mascot-lives

**Measured data**
- Runtime sizes: unpkg.com downloads of the package versions listed in 3.1, gzipped locally on 2026-12-21.
