export interface SoundSettings {
  sfxMuted: boolean;
  sfxVol: number;
}

export const DEFAULT_SOUND_SETTINGS: SoundSettings = {
  sfxMuted: false,
  sfxVol: 0.7,
};

/** Reads saved settings, falling back to the default for anything missing or invalid. */
export function parseSoundSettings(raw: string | null): SoundSettings {
  const d = DEFAULT_SOUND_SETTINGS;
  let saved: Partial<Record<keyof SoundSettings, unknown>> = {};
  try {
    saved = JSON.parse(raw ?? "{}") ?? {};
  } catch {
    // Keep the defaults.
  }
  const flag = (v: unknown, fallback: boolean) =>
    typeof v === "boolean" ? v : fallback;
  const volume = (v: unknown, fallback: number) =>
    typeof v === "number" && v >= 0 && v <= 1 ? v : fallback;
  return {
    sfxMuted: flag(saved.sfxMuted, d.sfxMuted),
    sfxVol: volume(saved.sfxVol, d.sfxVol),
  };
}
