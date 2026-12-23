import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_SOUND_SETTINGS,
  parseSoundSettings,
} from "../src/utils/soundSettings.ts";

describe("parseSoundSettings", () => {
  it("restores what was saved", () => {
    const saved = { sfxMuted: true, sfxVol: 0 };
    assert.deepEqual(parseSoundSettings(JSON.stringify(saved)), saved);
  });

  it("uses defaults for missing, broken or out-of-range values", () => {
    for (const raw of [
      null,
      "",
      "null",
      "{oops",
      '{"sfxVol":7,"sfxMuted":"no"}',
    ])
      assert.deepEqual(parseSoundSettings(raw), DEFAULT_SOUND_SETTINGS);
  });
});
