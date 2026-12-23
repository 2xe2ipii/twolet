import type { SoundKey } from "../state/roomClient";

const SFX_KEYS: SoundKey[] = [
  "click",
  "type",
  "tick",
  "point",
  "rival",
  "wrong",
  "round",
  "match",
  "win",
  "lose",
];

// A sound that finishes loading later than this would feel out of place.
const MAX_LATE_MS = 400;

/**
 * Plays the sound effects. Uses Web Audio because iPhones ignore the volume of
 * <audio>, and quick typing needs overlapping sounds.
 */
export function createSoundEngine() {
  let ctx: AudioContext | null = null;
  let gain: GainNode | null = null;
  let volume = 0;
  const sounds = new Map<SoundKey, Promise<AudioBuffer | null>>();

  async function load(audio: AudioContext, key: SoundKey) {
    try {
      const res = await fetch(`/sfx/${key}.wav`);
      if (!res.ok) return null;
      return await audio.decodeAudioData(await res.arrayBuffer());
    } catch {
      return null; // The game is fully playable without sound.
    }
  }

  return {
    /** Call from a click or key press: browsers block sound until then. */
    start() {
      if (!ctx) {
        ctx = new AudioContext();
        gain = ctx.createGain();
        gain.gain.value = volume;
        gain.connect(ctx.destination);
        for (const key of SFX_KEYS) sounds.set(key, load(ctx, key));
      }
      if (ctx.state !== "running") ctx.resume().catch(() => {});
    },
    async play(key: SoundKey) {
      const askedAt = performance.now();
      const buffer = await sounds.get(key);
      if (!ctx || !gain || !buffer) return;
      if (performance.now() - askedAt > MAX_LATE_MS) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      // Slightly different each time, so fast typing doesn't sound like a machine.
      if (key === "type")
        source.playbackRate.value = 0.92 + Math.random() * 0.16;
      source.connect(gain);
      source.start();
    },
    setVolume(next: number) {
      volume = next;
      if (ctx) gain?.gain.setTargetAtTime(next, ctx.currentTime, 0.03);
    },
    dispose() {
      ctx?.close().catch(() => {});
      ctx = gain = null;
      sounds.clear();
    },
  };
}
