import { useCallback, useEffect, useState } from "react";
import type { SoundKey } from "../state/roomClient";
import { createSoundEngine } from "../utils/soundEngine";
import { parseSoundSettings } from "../utils/soundSettings";
import type { SoundSettings } from "../utils/soundSettings";

const STORAGE_KEY = "wr_sound";

export function useAudio() {
  const [engine] = useState(createSoundEngine);
  const [settings, setSettings] = useState(() =>
    parseSoundSettings(localStorage.getItem(STORAGE_KEY))
  );
  const { sfxMuted, sfxVol } = settings;

  useEffect(() => {
    engine.setVolume(sfxMuted ? 0 : sfxVol);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  }, [engine, settings, sfxMuted, sfxVol]);

  useEffect(() => () => engine.dispose(), [engine]);

  const armAudio = useCallback(() => engine.start(), [engine]);
  const playSfx = useCallback(
    (key: SoundKey) => void engine.play(key),
    [engine]
  );

  // Every button and slider clicks, without each one having to ask for it.
  // Capture, because some buttons stop their click from travelling further.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target as Element;
      // The hidden submit button is "clicked" by Enter; App handles that sound.
      if (!target.closest('button:not([type="submit"]), input[type="range"]'))
        return;
      armAudio();
      // Wait for the click to take effect, so turning sound on is heard.
      setTimeout(() => playSfx("click"));
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [armAudio, playSfx]);

  const change = (patch: Partial<SoundSettings>) =>
    setSettings((current) => ({ ...current, ...patch }));

  return {
    ...settings,
    setSfxMuted: (v: boolean) => change({ sfxMuted: v }),
    setSfxVol: (v: number) => change({ sfxVol: v }),
    armAudio,
    playSfx,
  };
}
