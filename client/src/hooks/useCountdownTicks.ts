import { useEffect } from "react";

/** Calls onTick once a second for the last `seconds` before `endsAt`. */
export function useCountdownTicks(
  endsAt: number | null,
  seconds: number,
  onTick: () => void
) {
  useEffect(() => {
    if (!endsAt) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (let s = seconds; s >= 1; s--) {
      const delay = endsAt - s * 1000 - Date.now();
      // Allow for the message arriving slightly late, or the first tick is lost.
      if (delay > -300) timers.push(setTimeout(onTick, Math.max(0, delay)));
    }
    return () => timers.forEach(clearTimeout);
  }, [endsAt, seconds, onTick]);
}
