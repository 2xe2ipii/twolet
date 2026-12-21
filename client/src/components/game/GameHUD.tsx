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
      >
        {sfxMuted && musicMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onLeaveClick();
        }}
        className="px-3 py-2 bg-[#111] text-[#FFE066] border-2 border-neutral-900 shadow-[2px_3px_0_rgba(0,0,0,.25)] hover:-translate-y-0.5 active:translate-y-0.5 transition-transform flex items-center gap-1.5 text-xs font-black uppercase tracking-wider font-typewriter cursor-pointer"
      >
        <LogOut size={14} />
        <span>Leave</span>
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
      <div className="w-full px-4 pt-3 pb-1 relative z-20 flex justify-between items-start gap-3">
        <div className="rotate-[-3deg] bg-[#111] text-[#FFE066] px-3 py-1.5 shadow-[3px_4px_0_rgba(0,0,0,.25)] min-w-[84px]">
          <span className="text-[9px] font-black uppercase tracking-widest flex items-center gap-1 opacity-80 font-typewriter">
            <Clock size={10} /> Round
          </span>
          <div className="flex items-baseline gap-1">
            <span className="text-3xl leading-none font-abril">
              {state.currentRound}
            </span>
            <span className="text-xs font-bold opacity-70 font-typewriter">
              /{maxRounds}
            </span>
          </div>
        </div>

        <div className="pt-1">{controls}</div>

        <div className="rotate-[3deg] bg-[#FFFDF7] text-neutral-900 px-3 py-1.5 shadow-[3px_4px_0_rgba(0,0,0,.25)] min-w-[84px] text-right">
          <span className="text-[9px] font-black uppercase tracking-widest flex items-center justify-end gap-1 text-neutral-500 font-typewriter">
            <Trophy size={10} /> Rank
          </span>
          <div className="flex items-baseline justify-end gap-1">
            <span
              className={`text-3xl leading-none font-abril ${myIndex === 0 ? "text-[#F25F5C]" : "text-neutral-900"}`}
            >
              #{myRank}
            </span>
            <span className="text-xs font-bold text-neutral-500 font-typewriter">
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

  return (
    <div className="w-full px-4 pt-3 pb-1 relative z-20 flex justify-between items-start gap-2">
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
        {isBlitz && maxRounds > 0 && (
          <div className="rotate-[1.5deg] bg-[#111] text-[#FFE066] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest shadow-[2px_3px_0_rgba(0,0,0,.2)] font-typewriter tabular-nums">
            Round {Math.max(1, state.currentRound)}/{maxRounds}
          </div>
        )}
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
