import { useEffect, useState } from "react";
import { getDuelPerspective } from "../../types";
import type { GameState } from "../../types";
import { isSelfPlayer } from "../../state/roomClient";
import { Owlet } from "../ui/Owlet";
import { OWLET_LINES, deriveRacePose } from "../../utils/owletPose";
import {
  Cutout,
  FuseTimer,
  Ransom,
  Tape,
  TornBubble,
} from "../ui/CollagePrimitives";

export function Racing({
  state,
  currentInput,
}: {
  state: GameState;
  currentInput: string;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 50);
    return () => clearInterval(i);
  }, []);

  const isBlitz = state.mode === "DUEL_BLITZ";
  const isRoyale = state.mode === "ROYALE";
  const { oppName } = getDuelPerspective(state);

  const raceMs = state.matchSettings?.raceMs;
  const remaining = state.matchPaused
    ? (state.pausedRemainingMs ?? 0)
    : state.roundEndsAt
      ? Math.max(0, state.roundEndsAt - now)
      : 0;
  const ratio = raceMs ? Math.max(0, Math.min(1, remaining / raceMs)) : 0;
  const low = remaining > 0 && remaining < 5000;

  const minAnswerLength = state.matchSettings?.minAnswerLength;
  const typedLength = currentInput.trim().length;
  const meetsMinLength =
    minAnswerLength != null && typedLength >= minAnswerLength;
  const potentialDuelPoints =
    minAnswerLength != null && meetsMinLength
      ? 1 + (typedLength - minAnswerLength)
      : 0;
  const potentialLengthBonus =
    minAnswerLength != null && meetsMinLength
      ? typedLength - minAnswerLength
      : 0;

  const activePlayers = isRoyale
    ? state.roomPlayers.filter((p) => p.connected)
    : [];
  const mePlayer = isRoyale
    ? state.roomPlayers.find((p) => isSelfPlayer(state, p))
    : undefined;

  const owletPose = deriveRacePose({
    timeLeftMs: remaining,
    battleLog: state.battleLog,
    now,
    iFinished: Boolean(mePlayer?.finishedRound),
  });

  const latestDuplicate = isBlitz
    ? [...state.battleLog]
        .reverse()
        .find(
          (entry) =>
            entry.isError &&
            entry.reason === "Already claimed" &&
            now - entry.id < 2500
        )
    : undefined;

  const recentAttempts = isRoyale
    ? state.battleLog.slice(-4)
    : state.battleLog.slice(-4);

  return (
    <div className="h-full w-full relative overflow-y-auto flex flex-col items-center px-4 pb-6">
      {/* Owlet sticker + torn bubble (kept near top so mobile keyboards never hide it) */}
      <div className="shrink-0 flex items-center justify-center -mt-2">
        <Owlet pose={owletPose} size={low ? 88 : 78} />
        <div className="-ml-2 -mt-3 max-w-[170px]">
          <TornBubble tail="left" text={OWLET_LINES[owletPose]} tilt={2} />
        </div>
      </div>

      {/* Torn-paper fuse timer */}
      <div className="w-full max-w-lg shrink-0 mt-2">
        <FuseTimer ratio={ratio} urgent={low} />
      </div>

      {/* The Letter Pair, ransom style */}
      <div className="shrink-0 mt-5 md:mt-7 flex items-center justify-center gap-6 md:gap-8">
        {state.activeLetters.map((l, i) => (
          <div key={i} className="relative">
            <Cutout
              ch={l}
              index={i + 3}
              size="text-6xl md:text-7xl"
              pad="px-4 py-3 md:px-5 md:py-4"
            />
            <Tape
              className={`${i ? "-right-4" : "-left-4"} -top-3 ${i ? "rotate-[30deg]" : "rotate-[-30deg]"}`}
            />
          </div>
        ))}
      </div>

      {/* Live typed word as ransom cut-outs */}
      <div className="shrink-0 mt-6 md:mt-7 flex flex-col items-center gap-2 w-full max-w-xl">
        <div className="flex min-h-[60px] w-full items-center justify-center px-2">
          {currentInput ? (
            <Ransom
              text={currentInput}
              className="text-center"
              singleLine={currentInput.length <= 16}
              maxSize="2.25rem"
              minSize="0.85rem"
              size="text-xl sm:text-2xl"
            />
          ) : (
            <span className="border-b-2 border-dashed border-neutral-800 px-6 pb-1 text-base sm:text-lg font-bold text-neutral-700 font-typewriter whitespace-nowrap">
              ✂ - - - cut a word - - -
            </span>
          )}
        </div>

        {/* Points / min-length / duplicate stamp */}
        <div className="h-6 flex items-center justify-center gap-2">
          {latestDuplicate ? (
            <span className="text-xs font-black uppercase tracking-wider px-2.5 py-0.5 bg-[#FFE066] text-neutral-900 border border-neutral-900 shadow-[2px_2px_0_rgba(0,0,0,.2)] font-sans">
              Already claimed:{" "}
              {latestDuplicate.text
                .replace(/\s*\(Already claimed\)$/i, "")
                .toUpperCase()}
            </span>
          ) : minAnswerLength != null && meetsMinLength ? (
            <span className="text-xs font-black uppercase tracking-wider px-2.5 py-0.5 bg-[#70C1B3] text-neutral-900 shadow-[2px_2px_0_rgba(0,0,0,.2)] font-sans tabular-nums">
              {isRoyale
                ? `Length bonus: +${potentialLengthBonus}`
                : `+${potentialDuelPoints} ${potentialDuelPoints === 1 ? "PT" : "PTS"}`}
            </span>
          ) : minAnswerLength != null ? (
            <span className="text-xs font-bold uppercase tracking-widest text-neutral-700 font-sans">
              Min {minAnswerLength} letters
            </span>
          ) : null}
        </div>
      </div>

      {/* Royale player scraps */}
      {isRoyale && activePlayers.length > 0 && (
        <div className="shrink-0 mt-4 flex flex-wrap justify-center gap-2 max-w-xl">
          {activePlayers.map((p, i) => {
            const isFinished = p.finishedRound;
            const pts = p.roundPoints ?? 0;
            const hasBonus =
              typeof p.roundBasePoints === "number" &&
              typeof p.roundLengthBonus === "number" &&
              p.roundLengthBonus > 0;
            return (
              <div
                key={p.id || p.key || p.name}
                className={`px-2.5 py-1 text-xs font-black uppercase shadow-[2px_2px_0_rgba(0,0,0,.2)] flex items-center gap-1.5 ${
                  isFinished
                    ? "bg-[#70C1B3] text-neutral-900"
                    : "bg-[#FFFDF7]/85 text-neutral-700"
                }`}
                style={{ transform: `rotate(${(i % 3) - 1}deg)` }}
              >
                <span className="truncate max-w-[90px]">{p.name}</span>
                {isFinished && (
                  <span className="font-mono tabular-nums">
                    ✓ +{pts}
                    {hasBonus && (
                      <span className="opacity-75 ml-0.5">
                        ({p.roundBasePoints}+{p.roundLengthBonus})
                      </span>
                    )}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Live Shared Claimed-Word Feed (Duel Blitz) */}
      {isBlitz && (
        <div className="shrink-0 mt-4 w-full max-w-lg bg-[#FFFDF7]/90 border-2 border-neutral-900 px-3.5 py-2.5 shadow-[3px_4px_0_rgba(0,0,0,.22)] space-y-2">
          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-neutral-600 font-sans">
            <span>Claimed Words</span>
            <span className="tabular-nums">{state.claimedWords.length}</span>
          </div>
          {state.claimedWords.length === 0 ? (
            <div className="text-xs font-bold text-neutral-500 text-center py-1 font-sans">
              Be the first to claim a word!
            </div>
          ) : (
            <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto custom-scrollbar">
              {[...state.claimedWords].reverse().map((claim, idx) => {
                const claimedByMe = claim.role
                  ? claim.role === state.myRole
                  : claim.playerKey === state.playerKey;
                return (
                  <span
                    key={`${claim.word}-${idx}`}
                    // eslint-disable-next-line no-restricted-syntax -- claimed words are cut-out scraps
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-black shadow-[2px_2px_0_rgba(0,0,0,.18)] font-typewriter ${
                      claimedByMe
                        ? "bg-[#FFE066] text-neutral-900"
                        : "bg-[#F7B2BD] text-[#7a1030]"
                    }`}
                    style={{
                      transform: `rotate(${idx % 2 === 0 ? -1.5 : 1.5}deg)`,
                    }}
                  >
                    <span className="uppercase">{claim.word}</span>
                    <span className="text-[10px] opacity-70">
                      {claimedByMe ? "you" : oppName}
                    </span>
                    <span className="font-mono text-[10px] tabular-nums">
                      +{claim.points}
                    </span>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Recent attempts as slapped-on sticky notes */}
      {recentAttempts.length > 0 && (
        <div className="shrink-0 mt-5 flex flex-wrap justify-center gap-3 max-w-xl">
          {recentAttempts.map((a, i) => {
            const isMe = a.by === "me";
            return (
              <div
                key={a.id}
                className={`relative px-3 py-1.5 text-sm font-bold shadow-[2px_3px_0_rgba(0,0,0,.22)] font-typewriter ${
                  isMe
                    ? "bg-[#FFE066] text-neutral-900"
                    : "bg-[#F7B2BD] text-[#7a1030]"
                }`}
                style={{
                  transform: `rotate(${(i % 2 ? 1 : -1) * (2.5 + (i % 3))}deg)`,
                }}
              >
                {!isRoyale && (
                  <span className="mr-1.5 text-[10px] uppercase opacity-65">
                    {isMe ? "you" : oppName}
                  </span>
                )}
                <span>{a.text}</span>
                {a.isError && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center justify-center text-4xl font-black text-[#E4572E]/75"
                  >
                    ✗
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
