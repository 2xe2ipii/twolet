import { test as base, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { readdirSync } from "node:fs";
import { recordConnections } from "./connections.ts";
import { recordSounds } from "./soundLog.ts";
import type { SoundKey } from "../../src/state/roomClient.ts";

const SOUND_COUNT = readdirSync("public/sfx").filter((f) =>
  f.endsWith(".wav")
).length;

/** Worth enough Points to reach the default Score to win in one Round. */
export const WINNING_ANSWER = "counterrevolutionary";

/** The last seconds that tick, when the clock runs all the way down. */
const TICKS = { Countdown: 3, Race: 5 };

const MODE_BUTTONS = {
  "Duel Sprint":
    "Duel Sprint 2 players First valid word wins the round. Race to the target score.",
  "Duel Blitz":
    "Duel Blitz 2 players Shared word pool. Claim as many words as you can before time runs out.",
  Royale:
    "Royale 2–10 players Everyone races at once. Points by finish order plus word length.",
};

/** How each result must look (the Owlet) and sound. */
const RESULTS = {
  win: { owlet: "gloat", sound: "win" },
  lose: { owlet: "sulk", sound: "lose" },
  draw: { owlet: "smug", sound: "round" },
} as const;

/** One person at their own browser, playing through what is on screen. */
export class Player {
  readonly page: Page;
  readonly name: string;
  private readonly screenshotDir: string;
  private screenshots = 0;
  private soundsHeard = 0;
  private ticksHeard = 0;

  constructor(page: Page, name: string, screenshotDir: string) {
    this.page = page;
    this.name = name;
    this.screenshotDir = screenshotDir;
  }

  // --- Screen ---

  async screenshot(screen: string) {
    const n = String(++this.screenshots).padStart(2, "0");
    await this.page.screenshot({
      path: `${this.screenshotDir}/${this.name}-${n}-${screen}.png`,
    });
  }

  /** Waits for a cut-out heading, or anything else with this exact label. */
  async sees(label: string) {
    await expect(
      this.page.getByLabel(label, { exact: true }),
      `${this.name} sees "${label}"`
    ).toBeVisible();
  }

  /** A word in cut-out letters, with every letter on the screen. */
  async seesWholeWord(word: string) {
    const label = word.toUpperCase();
    await this.sees(label);
    const cutOff = await this.page
      .getByLabel(label, { exact: true })
      .evaluate((el) =>
        [...el.querySelectorAll("span")]
          .filter((tile) => {
            const { left, right } = tile.getBoundingClientRect();
            return left < 0 || right > window.innerWidth;
          })
          .map((tile) => tile.textContent)
      );
    expect(cutOff, `letters of ${label} off ${this.name}'s screen`).toEqual([]);
  }

  async seesText(text: string | RegExp) {
    await expect(
      this.page.getByText(text, { exact: true }),
      `${this.name} sees "${text}"`
    ).toBeVisible();
  }

  /** Clicks a button by its full name. Every button must make the click sound. */
  async click(button: string) {
    await this.page.getByRole("button", { name: button, exact: true }).click();
    await this.hears("click");
  }

  /** The Royale leaderboard on screen, top to bottom, like ["#1 Ada"]. */
  async seesStandings(expected: string[]) {
    await expect
      .poll(
        async () => {
          const text = await this.page.locator("body").innerText();
          return [...text.matchAll(/(#\d+)\s+([A-Z][a-z]+)/g)].map(
            ([, rank, name]) => `${rank} ${name}`
          );
        },
        { message: `standings on ${this.name}'s screen` }
      )
      .toEqual(expected);
  }

  async seesHudRank(rank: string) {
    const box = this.page
      .locator("div")
      .filter({ has: this.page.getByText("Rank", { exact: true }) })
      .last();
    await expect(box, `${this.name}'s rank in the HUD`).toHaveText(
      `Rank${rank}`
    );
  }

  // --- Sound ---

  private soundLog() {
    return this.page.evaluate(() => window.soundLog);
  }

  /**
   * The next sounds must be exactly these. Sounds left over fail the next
   * check, or the end of the test. Ticks run on the clock while other things
   * happen, so `hearsTicks` checks those.
   */
  async hears(...expected: SoundKey[]) {
    await expect
      .poll(
        async () =>
          (await this.soundLog()).played
            .filter((s) => s !== "tick")
            .slice(this.soundsHeard, this.soundsHeard + expected.length),
        { message: `sounds ${this.name} hears`, intervals: [50] }
      )
      .toEqual(expected);
    this.soundsHeard += expected.length;
  }

  private async countTicks() {
    return (await this.soundLog()).played.filter((s) => s === "tick").length;
  }

  /**
   * Call once these phases have run out of time. The shortest Race ticks from
   * its first moment, so a Royale's Countdown and first Race go together.
   */
  async hearsTicks(...phases: Array<keyof typeof TICKS>) {
    const ticks = (await this.countTicks()) - this.ticksHeard;
    expect(
      ticks,
      `ticks ${this.name} hears during ${phases.join(" and ")}`
    ).toBe(phases.reduce((sum, phase) => sum + TICKS[phase], 0));
    this.ticksHeard += ticks;
  }

  /** For a Race that was won early, where the number of ticks is down to luck. */
  async ignoresRaceTicks() {
    const ticks = await this.countTicks();
    expect(
      ticks - this.ticksHeard,
      `ticks ${this.name} hears during a Race`
    ).toBeLessThanOrEqual(TICKS.Race);
    this.ticksHeard = ticks;
  }

  async expectNothingLeftToHear() {
    const { played, running } = await this.soundLog();
    expect(
      played.filter((s) => s !== "tick").slice(this.soundsHeard),
      `sounds ${this.name} should not have heard`
    ).toEqual([]);
    expect(
      played.filter((s) => s === "tick").length - this.ticksHeard,
      `ticks ${this.name} should not have heard`
    ).toBe(0);
    expect(running, `${this.name}'s sound is on`).toBe(true);
  }

  // --- Getting into a Match ---

  async arrives() {
    await this.page.goto("/", { waitUntil: "domcontentloaded" });
    await this.page.getByLabel("Your Name", { exact: true }).fill(this.name);
    // The first click starts loading the sounds; it may be too early to hear.
    await this.page
      .getByRole("button", { name: "Sound settings", exact: true })
      .click();
    await expect
      .poll(async () => (await this.soundLog()).loaded, {
        message: `sounds ${this.name} has loaded`,
      })
      .toBe(SOUND_COUNT);
    this.soundsHeard = (await this.soundLog()).played.length;
    await this.page
      .getByRole("button", { name: "Close sound settings", exact: true })
      .click();
    await this.hears("click");
  }

  /** Cuts the connection to the server. The game reconnects by itself. */
  async losesConnection() {
    const cut = () =>
      this.page.evaluate(() => {
        const open = window.webSockets.filter(
          (ws) => ws.readyState === WebSocket.OPEN
        );
        open.forEach((ws) => ws.close());
        return open.length;
      });
    await expect
      .poll(cut, { message: `${this.name}'s connection is cut` })
      .toBe(1);
  }

  /** Returns the code to share, taken from the clipboard. */
  async createsRoom(mode: keyof typeof MODE_BUTTONS) {
    await this.click("Create Room pick a mode · get a code");
    await this.screenshot("mode-picker");
    await this.click(MODE_BUTTONS[mode]);
    await this.click("Copy room code");
    await this.seesText("Code Copied");
    const code = await this.page.evaluate(() => navigator.clipboard.readText());
    await this.seesText(code);
    return code;
  }

  async joinsRoom(code: string) {
    await this.page.getByLabel("Room code", { exact: true }).fill(code);
    await this.click("JOIN");
    await this.seesText(code);
  }

  async opensSettings() {
    await this.page.getByRole("button", { name: /^Match Settings / }).click();
    await this.hears("click");
  }

  /** Match Settings sliders carry the server's limits, so "min" needs no number. */
  async changesSetting(label: string, value: number | "min") {
    const slider = this.page.getByRole("slider", { name: label, exact: true });
    const target =
      value === "min" ? await slider.getAttribute("min") : String(value);
    await slider.fill(target!);
    await expect(slider).toHaveValue(target!);
  }

  // --- Playing ---

  private async readyToType() {
    await expect(this.page.locator("form input")).toBeFocused();
  }

  async picks(letter: string) {
    await this.sees("PICK A LETTER");
    await this.readyToType();
    await this.page.keyboard.press(letter);
    await this.hears("click");
  }

  async seesRace() {
    await this.seesText("✂ - - - cut a word - - -");
  }

  async submits(word: string) {
    await this.seesRace();
    await this.readyToType();
    await this.page.keyboard.type(word);
    await this.seesWholeWord(word);
    await this.page.keyboard.press("Enter");
    await this.hears(...[...word].map(() => "type" as const), "click");
  }

  async leavesMatch() {
    await this.click("Leave match");
    await this.sees("Leave the Match? You'll forfeit.");
    await this.screenshot("leave-confirm");
    await this.click("Leave");
  }

  /**
   * Checks that this player's end screen and end sound tell the same result.
   * `winner` is the name to expect under the heading, where there is one.
   */
  async seesMatchOver(
    result: keyof typeof RESULTS,
    heading: string,
    winner?: Player
  ) {
    const { owlet, sound } = RESULTS[result];
    await this.sees(heading);
    if (winner) {
      const nameUnderHeading = this.page
        .getByLabel(heading, { exact: true })
        .locator("xpath=../following-sibling::*[1]");
      await expect(nameUnderHeading).toHaveText(winner.name);
    }
    await expect(
      this.page.getByRole("img", { name: `Owlet, ${owlet}`, exact: true })
    ).toBeVisible();
    await this.hears(sound);
    await this.screenshot(`match-over-${result}`);
  }
}

/** Both players pick at once: the Pick is short, and there is no setting for it. */
export const pickLetters = (picks: Array<[Player, string]>) =>
  Promise.all(picks.map(([player, letter]) => player.picks(letter)));

/** Everyone does the same thing at the same time. */
export const all = <T>(players: Player[], act: (p: Player) => Promise<T>) =>
  Promise.all(players.map(act));

export const test = base.extend<{
  /** Opens a separate browser for each name and brings them to the home screen. */
  openPlayers: (...names: string[]) => Promise<Player[]>;
}>({
  openPlayers: async ({ browser }, provide, testInfo) => {
    const players: Player[] = [];
    const errors: string[] = [];

    await provide(async (...names) => {
      const opened = await Promise.all(
        names.map(async (name) => {
          const context = await browser.newContext();
          await context.addInitScript(recordSounds);
          await context.addInitScript(recordConnections);
          const page = await context.newPage();
          page.on("pageerror", (e) => errors.push(`${name}: ${e.stack ?? e}`));
          const player = new Player(page, name, testInfo.outputDir);
          await player.arrives();
          return player;
        })
      );
      players.push(...opened);
      return opened;
    });

    expect(errors, "uncaught page errors").toEqual([]);
    if (testInfo.status === testInfo.expectedStatus) {
      await all(players, (p) => p.expectNothingLeftToHear());
    }
    await Promise.all(players.map((p) => p.page.context().close()));
  },
});
