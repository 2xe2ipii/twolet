import { Volume2, VolumeX, Trophy, Clock, LogOut } from "lucide-react";
import { getDuelPerspective } from "../../types";
import type { GameState } from "../../types";
import { isSelfPlayer } from "../../state/roomClient";

export function GameHUD({
  state,
  playerName,
  onSoundOpen,
  onLeaveClick,
  sfxMuted,
  musicMuted,
}: {
  state: GameState;
  playerName: string;
  onSoundOpen: () => void;
  onLeaveClick: () => void;
  sfxMuted: boolean;
  musicMuted: boolean;
}) {
  const controls = (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onSoundOpen();
        }}
        className="p-2.5 bg-[#FFFDF7] text-neutral-900 border-2 border-neutral-900 shadow-[2px_3px_0_rgba(0,0,0,.25)] hover:-translate-y-0.5 active:translate-y-0.5 transition-transform cursor-pointer"
        aria-label="Sound settings"
        title="Sound settings"
      >
        {sfxMuted && musicMuted ? (
          <VolumeX size={18} aria-hidden="true" />
        ) : (
          <Volume2 size={18} aria-hidden="true" />
        )}
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onLeaveClick();
        }}
        className="p-2.5 bg-[#F7B2BD] text-[#7a1030] border-2 border-neutral-900 shadow-[2px_3px_0_rgba(0,0,0,.25)] hover:-translate-y-0.5 active:translate-y-0.5 transition-transform cursor-pointer"
        aria-label="Leave match"
        title="Leave match"
      >
        <LogOut size={18} aria-hidden="true" />
      </button>
    </div>
  );

  // --- ROYALE HUD ---
  if (state.mode === "ROYALE") {
    const sorted = [...state.roomPlayers].sort((a, b) => b.score - a.score);
    const myIndex = sorted.findIndex((p) => isSelfPlayer(state, p));

    const myRank = myIndex !== -1 ? myIndex + 1 : "-";
    const totalPlayers = state.roomPlayers.length;
    const maxRounds = state.matchSettings?.rounds ?? state.totalRounds;

    return (
      <div className="mx-auto w-full max-w-xl px-4 pt-3 pb-1 relative z-20 flex justify-between items-start gap-3">
        <div className="rotate-[-2deg] bg-[#111] text-[#FFE066] px-3 py-1.5 shadow-[3px_4px_0_rgba(0,0,0,.25)] min-w-[84px]">
          <span className="text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1 text-[#FFE066]/90 font-sans whitespace-nowrap">
            <Clock size={11} aria-hidden="true" /> Round
          </span>
          <div className="flex items-baseline gap-1">
            <span className="text-3xl leading-none font-abril tabular-nums">
              {state.currentRound}
            </span>
            <span className="text-xs font-bold text-[#FFE066]/85 font-sans tabular-nums">
              /{maxRounds}
            </span>
          </div>
        </div>

        <div className="pt-1">{controls}</div>

        <div className="rotate-[2deg] bg-[#FFFDF7] text-neutral-900 px-3 py-1.5 shadow-[3px_4px_0_rgba(0,0,0,.25)] min-w-[84px] text-right">
          <span className="text-[11px] font-extrabold uppercase tracking-wider flex items-center justify-end gap-1 text-neutral-600 font-sans whitespace-nowrap">
            <Trophy size={11} aria-hidden="true" /> Rank
          </span>
          <div className="flex items-baseline justify-end gap-1">
            <span
              className={`text-3xl leading-none font-abril tabular-nums ${myIndex === 0 ? "text-[#F25F5C]" : "text-neutral-900"}`}
            >
              #{myRank}
            </span>
            <span className="text-xs font-bold text-neutral-600 font-sans tabular-nums">
              /{totalPlayers}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // --- DUEL (SPRINT & BLITZ) HUD ---
  const { myScore, oppScore, oppName } = getDuelPerspective(state);
  const isBlitz = state.mode === "DUEL_BLITZ";
  const maxRounds = state.matchSettings?.rounds ?? state.totalRounds;
  const scoreToWin = state.matchSettings?.scoreToWin ?? 0;

  return (
    <div className="mx-auto w-full max-w-xl px-4 pt-3 pb-1 relative z-20 flex justify-between items-start gap-2">
      <div className="flex-1 flex justify-start">
        <div className="rotate-[-4deg] bg-[#FFFDF7] px-3 py-1.5 shadow-[3px_4px_0_rgba(0,0,0,.25)] min-w-[74px]">
          <div className="text-[10px] font-black uppercase tracking-widest text-neutral-500 max-w-[90px] truncate">
            {playerName.trim() || "you"}
          </div>
          <div className="text-4xl leading-none text-neutral-900 font-abril tabular-nums">
            {myScore}
          </div>
        </div>
      </div>

      <div className="flex flex-col items-center gap-1.5 pt-1">
        {controls}
        {isBlitz && maxRounds > 0 ? (
          <div className="bg-[#111] text-[#FFE066] border border-neutral-900 px-3 py-1 text-xs font-extrabold uppercase tracking-wider shadow-[2px_3px_0_rgba(0,0,0,.22)] font-sans tabular-nums whitespace-nowrap">
            Round {Math.max(1, state.currentRound)}/{maxRounds}
          </div>
        ) : !isBlitz && scoreToWin > 0 ? (
          <div className="bg-[#111] text-[#FFE066] border border-neutral-900 px-3 py-1 text-xs font-extrabold uppercase tracking-wider shadow-[2px_3px_0_rgba(0,0,0,.22)] font-sans tabular-nums whitespace-nowrap">
            First to {scoreToWin}
          </div>
        ) : null}
      </div>

      <div className="flex-1 flex justify-end">
        <div className="rotate-[4deg] bg-[#F7B2BD] px-3 py-1.5 text-right shadow-[3px_4px_0_rgba(0,0,0,.25)] min-w-[74px]">
          <div className="text-[10px] font-black uppercase tracking-widest text-[#7a1030] max-w-[90px] truncate">
            {oppName}
          </div>
          <div className="text-4xl leading-none text-[#7a1030] font-abril tabular-nums">
            {oppScore}
          </div>
        </div>
      </div>
    </div>
  );
}
