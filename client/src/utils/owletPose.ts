import type { GameState } from "../types";

export type OwletPose =
  "idle" | "smug" | "panic" | "cheer" | "laugh" | "sulk" | "gloat";

export const OWLET_LINES: Record<OwletPose, string> = {
  idle: "Go on. I dare you.",
  smug: "Two letters. One word. Easy.",
  panic: "TICK TOCK TICK TOCK!!",
  cheer: "TOLD YOU. Genius. Like me.",
  laugh: "HAHA. That's not a word.",
  sulk: "...they got lucky.",
  gloat: "Bow before the Owlet.",
};

const REACTION_WINDOW_MS = 1800;
const PANIC_THRESHOLD_MS = 5000;

export function deriveRacePose({
  timeLeftMs,
  battleLog,
  myRole,
  now,
  iFinished,
}: {
  timeLeftMs: number;
  battleLog: GameState["battleLog"];
  myRole: GameState["myRole"];
  now: number;
  iFinished: boolean;
}): OwletPose {
  const latest = battleLog[battleLog.length - 1];
  if (latest && now - latest.id < REACTION_WINDOW_MS) {
    const isMe = latest.by === "me" || latest.by === myRole;
    if (isMe && latest.isError) return "laugh";
    if (isMe && !latest.isError) return "cheer";
    if (!isMe && !latest.isError) return "sulk";
    if (!isMe && latest.isError) return "smug";
  }
  if (iFinished) return "cheer";
  if (timeLeftMs > 0 && timeLeftMs < PANIC_THRESHOLD_MS) return "panic";
  return "idle";
}
