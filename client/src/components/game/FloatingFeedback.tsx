import type { LogEntry } from "../../types";

const FLOAT_DURATION_MS = 1500;

export const FloatingFeedback = ({
  battleLog,
  now,
}: {
  battleLog: LogEntry[];
  now: number;
}) => {
  const words = battleLog
    .filter((entry) => entry.isError && now - entry.id < FLOAT_DURATION_MS)
    .map((entry) => ({
      id: entry.id,
      text: entry.rawText ?? entry.text,
      x: 20 + (((Math.floor(entry.id * 997) % 60) + 60) % 60),
      color: entry.by === "me" ? "text-red-400" : "text-orange-400",
    }));

  return (
    <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
      {words.map((word) => (
        <div
          key={word.id}
          className={`absolute bottom-1/4 ${word.color} font-bold text-2xl animate-float-fade`}
          style={{ left: `${word.x}%` }}
        >
          {word.text}
        </div>
      ))}
    </div>
  );
};
