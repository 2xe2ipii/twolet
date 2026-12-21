import { useState, useEffect, useRef } from "react";
import { useGameSocket } from "./hooks/useGameSocket";
import { isActiveMatchPhase } from "./types";
import { useAudio } from "./hooks/useAudio";
import { ToastContainer } from "./components/ui/Toast";
import { useToast } from "./hooks/useToast";
import { SoundPanel } from "./components/ui/SoundPanel";
import { GameHUD } from "./components/game/GameHUD";
import { Lobby } from "./components/game/Lobby";
import { Picking } from "./components/game/Picking";
import { Racing } from "./components/game/Racing";
import { RoundResult } from "./components/game/RoundResult";
import { GameOver } from "./components/game/GameOver";
import { Moon, Sun } from "lucide-react";

export default function App() {
  const [theme, setTheme] = useState(
    () => localStorage.getItem("wr_theme") || "dark"
  );

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(theme);
    localStorage.setItem("wr_theme", theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  const [playerName, setPlayerName] = useState(
    () => localStorage.getItem("wr_name") || ""
  );
  useEffect(() => {
    if (playerName) localStorage.setItem("wr_name", playerName);
  }, [playerName]);

  const { playSfx, armAudio, ...audioProps } = useAudio();
  const { toasts, addToast } = useToast();

  const {
    state,
    createRoom,
    createRoyaleRoom,
    joinRoom,
    joinRoyale,
    updateRoomSettings,
    startMatch,
    startRoyale,
    joinQueue,
    leaveQueue,
    toggleReady,
    returnToLobby,
    submitLetter,
    submitWord,
    sendTyping,
    requestRematch,
    acceptMatch,
    declineMatch,
    leaveRoom,
    leaveMatch,
  } = useGameSocket(playerName, playSfx, addToast);

  const [showSound, setShowSound] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [inputState, setInputState] = useState<{
    phase: typeof state.phase;
    text: string;
  }>({
    phase: state.phase,
    text: "",
  });
  const inputRef = useRef<HTMLInputElement>(null);

  const globalInput = inputState.phase === state.phase ? inputState.text : "";
  const setGlobalInput = (text: string) =>
    setInputState({ phase: state.phase, text });

  const inActiveMatch = isActiveMatchPhase(state.phase);
  const isLeaveConfirmOpen = showLeaveConfirm && inActiveMatch;

  // Focus management
  useEffect(() => {
    const needsKeyboard =
      (state.phase === "PRE" ||
        state.phase === "PICKING" ||
        state.phase === "RACING") &&
      !isLeaveConfirmOpen &&
      !state.matchPaused;

    if (needsKeyboard) {
      const t = setTimeout(() => inputRef.current?.focus(), 10);
      const i = setInterval(() => {
        if (document.activeElement !== inputRef.current) {
          inputRef.current?.focus();
        }
      }, 500);
      return () => {
        clearTimeout(t);
        clearInterval(i);
      };
    } else {
      inputRef.current?.blur();
    }
  }, [state.phase, isLeaveConfirmOpen, state.matchPaused]);

  const wrap = (fn: () => void) => {
    armAudio();
    playSfx("click");
    fn();
  };

  const handleGlobalChange = (val: string) => {
    if (state.matchPaused) return;
    if (state.phase === "PICKING") {
      const char = val.slice(-1).toUpperCase();
      if (/^[A-Z]$/.test(char)) {
        wrap(() => submitLetter(char));
        setGlobalInput("");
        return;
      }
    }

    if (state.phase === "RACING") {
      const next = val.toUpperCase();
      setGlobalInput(next);
      sendTyping(next.length > 0);
    }
  };

  const handleGlobalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (state.matchPaused) return;
    if (state.phase === "RACING" && globalInput.trim()) {
      wrap(() => submitWord(globalInput.trim()));
      setGlobalInput("");
    }
  };

  const ensureFocus = () => {
    if (isLeaveConfirmOpen || state.matchPaused) return;
    if (["PRE", "PICKING", "RACING"].includes(state.phase)) {
      inputRef.current?.focus();
    }
  };

  const handleHudLeaveClick = () => {
    if (inActiveMatch) {
      setShowLeaveConfirm(true);
    } else {
      leaveRoom();
    }
  };

  const handleConfirmLeave = () => {
    setShowLeaveConfirm(false);
    leaveMatch();
  };

  const requireName = () => {
    if (!playerName.trim()) {
      alert("Enter name");
      return false;
    }
    return true;
  };

  return (
    <div
      onClick={ensureFocus}
      className="fixed inset-0 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-sans overflow-hidden flex flex-col transition-colors duration-300"
    >
      <ToastContainer toasts={toasts} />

      {/* Theme Toggle - Hidden during game */}
      {state.phase === "LOBBY" && (
        <button
          onClick={toggleTheme}
          className="fixed top-4 right-4 z-[100] p-2 rounded-full bg-white/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 shadow-sm hover:scale-105 transition"
        >
          {theme === "dark" ? (
            <Sun size={20} className="text-amber-400" />
          ) : (
            <Moon size={20} className="text-slate-600" />
          )}
        </button>
      )}

      <form
        onSubmit={handleGlobalSubmit}
        className="fixed top-0 left-0 w-px h-px opacity-0 overflow-hidden pointer-events-none"
      >
        <input
          ref={inputRef}
          value={globalInput}
          onChange={(e) => handleGlobalChange(e.target.value)}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck="false"
          style={{ fontSize: "16px" }}
          // --- FIX: Force Focus on Blur during game ---
          onBlur={() => {
            const activePhases = ["PRE", "PICKING", "RACING"];
            if (
              activePhases.includes(state.phase) &&
              !isLeaveConfirmOpen &&
              !state.matchPaused
            ) {
              setTimeout(() => inputRef.current?.focus(), 0);
            }
          }}
        />
        <button type="submit" />
      </form>

      {showSound && (
        <SoundPanel onClose={() => setShowSound(false)} {...audioProps} />
      )}

      {isLeaveConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[200] bg-black/50 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 shadow-2xl space-y-5 text-center">
            <p className="text-base font-bold text-slate-900 dark:text-white">
              Leave the Match? You&apos;ll forfeit
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => wrap(() => setShowLeaveConfirm(false))}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => wrap(handleConfirmLeave)}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white font-bold text-sm hover:bg-red-700 transition"
              >
                Leave
              </button>
            </div>
          </div>
        </div>
      )}

      {state.phase !== "LOBBY" && (
        <div className="shrink-0 z-[110] w-full bg-white/80 dark:bg-slate-950/80 backdrop-blur-md border-b border-slate-200 dark:border-white/5 transition-colors">
          <GameHUD
            state={state}
            onSoundOpen={() => wrap(() => setShowSound(true))}
            onLeaveClick={() => wrap(handleHudLeaveClick)}
            sfxMuted={audioProps.sfxMuted}
            musicMuted={audioProps.musicMuted}
          />
        </div>
      )}

      {state.matchPaused && inActiveMatch && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-0 top-20 z-[105] flex justify-center px-4 pointer-events-none"
        >
          <div className="rounded-xl bg-slate-900/90 dark:bg-slate-100/90 text-white dark:text-slate-900 px-5 py-2.5 text-sm font-bold shadow-lg">
            Opponent reconnecting...
          </div>
        </div>
      )}

      <div className="flex-1 relative w-full flex flex-col justify-start min-h-0">
        {state.phase === "LOBBY" && (
          <div className="h-full overflow-y-auto w-full pt-10">
            <Lobby
              playerName={playerName}
              setPlayerName={setPlayerName}
              state={state}
              onCreate={() => requireName() && wrap(createRoom)}
              createRoyaleRoom={() => requireName() && wrap(createRoyaleRoom)}
              onJoin={(code) =>
                requireName() && !!code && wrap(() => joinRoom(code))
              }
              onJoinRoyale={() => requireName() && wrap(() => joinRoyale())}
              onQueue={() => requireName() && wrap(joinQueue)}
              onLeaveQueue={() => wrap(leaveQueue)}
              onReady={() => wrap(toggleReady)}
              onUpdateRoomSettings={updateRoomSettings}
              onStartMatch={() => wrap(() => startMatch())}
              onStartRoyale={(rounds) => wrap(() => startRoyale(rounds))}
              onAccept={() => wrap(acceptMatch)}
              onDecline={() => wrap(declineMatch)}
              onCopy={() =>
                wrap(async () => {
                  if (!state.roomCode) return;
                  await navigator.clipboard.writeText(state.roomCode);
                  addToast("Code Copied");
                })
              }
              onLeaveRoom={() => wrap(leaveRoom)}
            />
          </div>
        )}

        {(state.phase === "PRE" || state.phase === "PICKING") && (
          <Picking state={state} />
        )}

        {state.phase === "RACING" && (
          <Racing state={state} currentInput={globalInput} />
        )}

        {state.phase === "GAME_OVER" && (
          <div className="h-full overflow-y-auto w-full pt-10">
            <GameOver
              state={state}
              onRematch={() => wrap(requestRematch)}
              onReturnToLobby={() => wrap(returnToLobby)}
              onLeaveRoom={() => wrap(leaveRoom)}
            />
          </div>
        )}
      </div>

      {state.phase === "ROUND_RESULT" && <RoundResult state={state} />}
    </div>
  );
}
