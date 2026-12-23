import { useCallback, useState, useEffect, useRef } from "react";
import { useGameSocket } from "./hooks/useGameSocket";
import { isNameBlocked } from "./state/roomClient";
import { isActiveMatchPhase } from "./types";
import { useAudio } from "./hooks/useAudio";
import { useCountdownTicks } from "./hooks/useCountdownTicks";
import { ToastContainer } from "./components/ui/Toast";
import { useToast } from "./hooks/useToast";
import { useOffline } from "./hooks/useOffline";
import { SoundButton } from "./components/ui/SoundButton";
import { SoundPanel } from "./components/ui/SoundPanel";
import { GameHUD } from "./components/game/GameHUD";
import { Lobby } from "./components/game/Lobby";
import { Picking } from "./components/game/Picking";
import { Racing } from "./components/game/Racing";
import { RoundResult } from "./components/game/RoundResult";
import { GameOver } from "./components/game/GameOver";
import { Tape } from "./components/ui/CollagePrimitives";

export default function App() {
  const [playerName, setPlayerName] = useState(
    () => localStorage.getItem("wr_name") || ""
  );
  useEffect(() => {
    if (playerName) localStorage.setItem("wr_name", playerName);
  }, [playerName]);

  const { playSfx, armAudio, ...audioProps } = useAudio();
  const { toasts, addToast } = useToast();
  const offline = useOffline();

  const {
    state,
    createRoom,
    joinRoom,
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
  const leaveDialogRef = useRef<HTMLDialogElement>(null);

  const globalInput = inputState.phase === state.phase ? inputState.text : "";
  const setGlobalInput = (text: string) =>
    setInputState({ phase: state.phase, text });

  const inActiveMatch = isActiveMatchPhase(state.phase);

  const playTick = useCallback(() => playSfx("tick"), [playSfx]);
  useCountdownTicks(
    state.phase === "PRE" && !state.matchPaused ? state.preEndsAt : null,
    3,
    playTick
  );
  useCountdownTicks(
    state.phase === "RACING" && !state.matchPaused ? state.roundEndsAt : null,
    5,
    playTick
  );

  const isLeaveConfirmOpen = showLeaveConfirm && inActiveMatch;

  useEffect(() => {
    const dialog = leaveDialogRef.current;
    if (!dialog) return;
    if (isLeaveConfirmOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isLeaveConfirmOpen]);

  // Focus management
  useEffect(() => {
    const needsKeyboard =
      (state.phase === "PRE" ||
        state.phase === "PICKING" ||
        state.phase === "RACING") &&
      !isLeaveConfirmOpen &&
      !showSound &&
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
  }, [state.phase, isLeaveConfirmOpen, showSound, state.matchPaused]);

  // Buttons click by themselves (see useAudio); the keyboard asks for its sounds.
  const playKey = (sound: "click" | "type") => {
    armAudio();
    playSfx(sound);
  };

  const handleGlobalChange = (val: string) => {
    if (state.matchPaused) return;
    if (state.phase === "PICKING") {
      const char = val.slice(-1).toUpperCase();
      if (/^[A-Z]$/.test(char)) {
        playKey("click");
        submitLetter(char);
        setGlobalInput("");
        return;
      }
    }

    if (state.phase === "RACING") {
      const next = val.toUpperCase();
      if (next.length > globalInput.length) playKey("type");
      setGlobalInput(next);
      sendTyping(next.length > 0);
    }
  };

  const handleGlobalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (state.matchPaused) return;
    if (state.phase === "RACING" && globalInput.trim()) {
      playKey("click");
      submitWord(globalInput.trim());
      setGlobalInput("");
    }
  };

  const ensureFocus = () => {
    if (isLeaveConfirmOpen || showSound || state.matchPaused) return;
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

  const nameBlocked = isNameBlocked(state, playerName);

  const requireName = () => {
    if (!playerName.trim()) {
      addToast("Type your name first!");
      return false;
    }
    if (nameBlocked) {
      addToast("Pick another name!");
      return false;
    }
    return true;
  };

  return (
    <div
      onClick={ensureFocus}
      className="fixed inset-0 kraft-board text-neutral-900 font-sans overflow-hidden flex flex-col"
    >
      <ToastContainer toasts={toasts} />

      {offline && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[9999] w-[92vw] max-w-sm px-4 py-2.5 bg-[#FFE066] text-neutral-900 border-2 border-neutral-900 shadow-[3px_4px_0_rgba(0,0,0,.3)] text-sm font-bold text-center pointer-events-none"
        >
          Waking Twolet up... this can take a minute.
        </div>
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
          onBlur={() => {
            const activePhases = ["PRE", "PICKING", "RACING"];
            if (
              activePhases.includes(state.phase) &&
              !isLeaveConfirmOpen &&
              !showSound &&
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

      <dialog
        ref={leaveDialogRef}
        aria-labelledby="leave-confirm-title"
        onClose={() => {
          if (leaveDialogRef.current) leaveDialogRef.current.returnValue = "";
          setShowLeaveConfirm(false);
        }}
        onClick={(e) => e.stopPropagation()}
        className="collage-dialog max-w-sm"
      >
        <div className="relative bg-[#FFFDF7] border-2 border-neutral-900 p-6 shadow-[5px_6px_0_rgba(0,0,0,.35)] rotate-[-1deg] space-y-5 text-center">
          <Tape className="-top-3 left-1/2 -translate-x-1/2 rotate-[3deg]" />
          <h1
            id="leave-confirm-title"
            className="text-xl font-black text-neutral-900 font-typewriter pt-1"
          >
            Leave the Match? You&apos;ll forfeit.
          </h1>
          <div className="flex gap-3">
            <button
              type="button"
              autoFocus
              onClick={() => setShowLeaveConfirm(false)}
              className="flex-1 py-3 bg-[#FFE066] text-neutral-900 font-black text-sm uppercase tracking-wider shadow-[3px_4px_0_rgba(0,0,0,.25)] active:translate-y-0.5 font-rubik-mono cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmLeave}
              className="flex-1 py-3 bg-[#F25F5C] text-white font-black text-sm uppercase tracking-wider shadow-[3px_4px_0_rgba(0,0,0,.25)] active:translate-y-0.5 font-rubik-mono cursor-pointer"
            >
              Leave
            </button>
          </div>
        </div>
      </dialog>

      {state.phase !== "LOBBY" && (
        <div className="shrink-0 z-[110] w-full">
          <GameHUD
            state={state}
            playerName={playerName}
            onSoundOpen={() => setShowSound(true)}
            onLeaveClick={handleHudLeaveClick}
            sfxMuted={audioProps.sfxMuted}
          />
        </div>
      )}

      {state.matchPaused && inActiveMatch && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-0 top-20 z-[105] flex justify-center px-4 pointer-events-none"
        >
          <div className="relative bg-[#FFE066] text-neutral-900 border-2 border-neutral-900 px-5 py-2 text-sm font-black uppercase tracking-wider shadow-[3px_4px_0_rgba(0,0,0,.28)] rotate-[-1.5deg] font-sans">
            Opponent reconnecting...
          </div>
        </div>
      )}

      <div className="flex-1 relative w-full flex flex-col justify-start min-h-0">
        {state.phase === "LOBBY" && (
          <div className="h-full overflow-y-auto w-full">
            <Lobby
              playerName={playerName}
              setPlayerName={setPlayerName}
              state={state}
              soundButton={
                <SoundButton
                  muted={audioProps.sfxMuted}
                  onOpen={() => setShowSound(true)}
                />
              }
              onCreate={(mode) => requireName() && createRoom(mode)}
              nameBlocked={nameBlocked}
              canCreate={Boolean(playerName.trim()) && !nameBlocked}
              onRequireName={() => requireName()}
              onJoin={(code) => requireName() && !!code && joinRoom(code)}
              onQueue={() => requireName() && joinQueue()}
              onLeaveQueue={leaveQueue}
              onReady={toggleReady}
              onUpdateRoomSettings={updateRoomSettings}
              onStartMatch={() => startMatch()}
              onStartRoyale={startRoyale}
              onAccept={acceptMatch}
              onDecline={declineMatch}
              onCopy={async () => {
                if (!state.roomCode) return;
                await navigator.clipboard.writeText(state.roomCode);
                addToast("Code Copied");
              }}
              onLeaveRoom={leaveRoom}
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
          <div className="h-full overflow-y-auto w-full">
            <GameOver
              state={state}
              onRematch={requestRematch}
              onReturnToLobby={returnToLobby}
              onLeaveRoom={leaveRoom}
            />
          </div>
        )}
      </div>

      {state.phase === "ROUND_RESULT" && <RoundResult state={state} />}
    </div>
  );
}
