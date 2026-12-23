import type { SoundKey } from "../../src/state/roomClient.ts";

export interface SoundLog {
  /** The name of every sound started, oldest first. */
  played: string[];
  /** How many sounds have finished loading. */
  loaded: number;
  /** Whether the browser is letting the page make sound at all. */
  running: boolean;
}

declare global {
  interface Window {
    soundLog: SoundLog;
  }
}

export type Sound = SoundKey;

/**
 * Runs in the page before the game loads. Follows each sound file from its
 * download to the moment it plays, so sounds are known by name.
 */
export function recordSounds() {
  const log: SoundLog = { played: [], loaded: 0, running: false };
  window.soundLog = log;

  const nameOfFile = new WeakMap<ArrayBuffer, string>();
  const nameOfSound = new WeakMap<AudioBuffer, string>();

  const readFile = Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer = async function () {
    const file = await readFile.call(this);
    const name = /\/sfx\/(\w+)\.wav$/.exec(this.url)?.[1];
    if (name) nameOfFile.set(file, name);
    return file;
  };

  const decode = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = async function (file) {
    const sound = await decode.call(this, file);
    nameOfSound.set(sound, nameOfFile.get(file) ?? "unknown");
    log.loaded++;
    return sound;
  };

  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    const name = this.buffer && nameOfSound.get(this.buffer);
    log.played.push(name ?? "unknown");
    log.running = this.context.state === "running";
    return start.apply(this, args);
  };
}
