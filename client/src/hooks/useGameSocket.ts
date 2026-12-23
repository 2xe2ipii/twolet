import { useCallback, useEffect, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { socket } from "../socketClient";
import { GAME_MODES } from "../types";
import type { GameMode, GameState, MatchSettings } from "../types";
import {
  applyPlayerAction,
  applyServerEvent,
  createInitialRoomState,
} from "../state/roomClient";
import type {
  PlayerAction,
  RoomClientEffect,
  ServerWireEvent,
  SoundKey,
} from "../state/roomClient";

const SESSION_STORAGE_KEY = "wr_session";

/** Long enough that "Spicy" isn't checked while it is still "Spic". */
const NAME_CHECK_DELAY_MS = 300;

function readSavedSession(): { roomCode: string; playerKey: string } | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.roomCode && parsed?.playerKey) {
      return { roomCode: parsed.roomCode, playerKey: parsed.playerKey };
    }
  } catch {
    // Ignore malformed saved session
  }
  return null;
}

export function useGameSocket(
  playerName: string,
  playSfx: (k: SoundKey) => void,
  toast: (msg: string) => void
) {
  const [state, setState] = useState<GameState>(createInitialRoomState);

  // The newest state, set only where setState is called. Copying the rendered
  // state back here would erase a message that arrived since that render.
  const stateRef = useRef(state);

  const playerNameRef = useRef(playerName);
  useEffect(() => {
    playerNameRef.current = playerName;
  }, [playerName]);

  const opponentTypingTimeout = useRef<number | null>(null);

  const runEffects = useCallback(
    (effects: RoomClientEffect[], onTypingTimeout: () => void) => {
      for (const effect of effects) {
        switch (effect.type) {
          case "emit":
            if (effect.payload !== undefined) {
              socket.emit(effect.event, effect.payload);
            } else {
              socket.emit(effect.event);
            }
            break;
          case "playSfx":
            playSfx(effect.sound);
            break;
          case "toast":
            toast(effect.message);
            break;
          case "confetti":
            confetti({ particleCount: 180, spread: 75, origin: { y: 0.7 } });
            break;
          case "saveSession":
            localStorage.setItem(
              SESSION_STORAGE_KEY,
              JSON.stringify({
                roomCode: effect.roomCode,
                playerKey: effect.playerKey,
              })
            );
            break;
          case "clearSession":
            localStorage.removeItem(SESSION_STORAGE_KEY);
            break;
          case "cancelTypingClear":
            if (opponentTypingTimeout.current !== null) {
              clearTimeout(opponentTypingTimeout.current);
              opponentTypingTimeout.current = null;
            }
            break;
          case "scheduleTypingClear":
            opponentTypingTimeout.current = window.setTimeout(
              onTypingTimeout,
              effect.delayMs
            );
            break;
        }
      }
    },
    [playSfx, toast]
  );

  const dispatchServerEvent = useCallback(
    (event: ServerWireEvent) => {
      const { state: nextState, effects } = applyServerEvent(
        stateRef.current,
        event,
        {
          playerName: playerNameRef.current,
          savedSession:
            event.type === "connect" ? readSavedSession() : undefined,
        }
      );
      stateRef.current = nextState;
      setState(nextState);
      runEffects(effects, () => {
        const res = applyServerEvent(stateRef.current, {
          type: "opponent_typing_timeout",
        });
        stateRef.current = res.state;
        setState(res.state);
      });
    },
    [runEffects]
  );

  const dispatchAction = useCallback(
    (action: PlayerAction) => {
      const { state: nextState, effects } = applyPlayerAction(
        stateRef.current,
        action
      );
      if (nextState !== stateRef.current) {
        stateRef.current = nextState;
        setState(nextState);
      }
      runEffects(effects, () => {});
    },
    [runEffects]
  );

  // -------------------------
  // Outgoing player actions
  // -------------------------

  const createRoom = (mode: GameMode = GAME_MODES.DUEL_SPRINT) =>
    dispatchAction({
      type: "createRoom",
      mode,
      playerName: playerNameRef.current,
    });

  const createRoyaleRoom = () =>
    dispatchAction({
      type: "createRoom",
      mode: GAME_MODES.ROYALE,
      playerName: playerNameRef.current,
    });

  const joinRoom = (code: string) =>
    dispatchAction({
      type: "joinRoom",
      code,
      playerName: playerNameRef.current,
    });

  const updateRoomSettings = (updates: {
    mode?: GameMode;
    settings?: Partial<MatchSettings>;
  }) => dispatchAction({ type: "updateRoomSettings", ...updates });

  const startMatch = (settings?: Partial<MatchSettings>) =>
    dispatchAction({ type: "startMatch", settings });

  const startRoyale = (rounds: number) =>
    dispatchAction({ type: "startRoyale", totalRounds: rounds });

  const leaveRoom = () => dispatchAction({ type: "leaveRoom" });
  const leaveMatch = () => dispatchAction({ type: "leaveMatch" });
  const joinQueue = () =>
    dispatchAction({ type: "joinQueue", playerName: playerNameRef.current });
  const leaveQueue = () => dispatchAction({ type: "leaveQueue" });
  const acceptMatch = () => dispatchAction({ type: "acceptMatch" });
  const declineMatch = () => dispatchAction({ type: "declineMatch" });
  const toggleReady = () => dispatchAction({ type: "toggleReady" });
  const sendReady = toggleReady;
  const returnToLobby = () => dispatchAction({ type: "returnToLobby" });
  const submitLetter = (letter: string) =>
    dispatchAction({ type: "submitLetter", letter });
  const submitWord = (word: string) =>
    dispatchAction({ type: "submitWord", word });
  const sendTyping = (isTyping: boolean) =>
    dispatchAction({ type: "sendTyping", isTyping });
  const requestRematch = () => dispatchAction({ type: "requestRematch" });

  // -------------------------
  // Incoming Socket.IO events
  // -------------------------

  useEffect(() => {
    const onConnect = () =>
      dispatchServerEvent({ type: "connect", socketId: socket.id ?? null });

    socket.on("connect", onConnect);
    socket.on("disconnect", () => dispatchServerEvent({ type: "disconnect" }));
    if (socket.connected) {
      onConnect();
    } else {
      socket.emit("request_online_count");
    }

    socket.on("online_count", (count: number) =>
      dispatchServerEvent({ type: "online_count", count })
    );
    socket.on("room_created", (payload) =>
      dispatchServerEvent({ type: "room_created", payload })
    );
    socket.on("joined_room", (payload) =>
      dispatchServerEvent({ type: "joined_room", payload })
    );
    socket.on("rejoined_room", (payload) =>
      dispatchServerEvent({ type: "rejoined_room", payload })
    );
    socket.on("rejoin_failed", () =>
      dispatchServerEvent({ type: "rejoin_failed" })
    );
    socket.on("name_checked", (payload) =>
      dispatchServerEvent({ type: "name_checked", payload })
    );
    socket.on("names_update", (payload) =>
      dispatchServerEvent({ type: "names_update", payload })
    );
    socket.on("ready_status", (payload) =>
      dispatchServerEvent({ type: "ready_status", payload })
    );
    socket.on("match_found", (payload) =>
      dispatchServerEvent({ type: "match_found", payload })
    );
    socket.on("match_cancelled", (payload) =>
      dispatchServerEvent({ type: "match_cancelled", payload })
    );
    socket.on("host_update", (payload) =>
      dispatchServerEvent({ type: "host_update", payload })
    );
    socket.on("room_state", (payload) =>
      dispatchServerEvent({ type: "room_state", payload })
    );
    socket.on("royale_state_update", (payload) =>
      dispatchServerEvent({ type: "royale_state_update", payload })
    );
    socket.on("sync_state", (payload) =>
      dispatchServerEvent({ type: "sync_state", payload })
    );
    socket.on("match_paused", (payload) =>
      dispatchServerEvent({ type: "match_paused", payload })
    );
    socket.on("match_resumed", (payload) =>
      dispatchServerEvent({ type: "match_resumed", payload })
    );
    socket.on("pre_game", (payload) =>
      dispatchServerEvent({ type: "pre_game", payload })
    );
    socket.on("pick_start", (payload) =>
      dispatchServerEvent({ type: "pick_start", payload })
    );
    socket.on("round_start", (payload) =>
      dispatchServerEvent({ type: "round_start", payload })
    );
    socket.on("round_result", (payload) =>
      dispatchServerEvent({ type: "round_result", payload })
    );
    socket.on("match_over", (payload) =>
      dispatchServerEvent({ type: "match_over", payload })
    );
    socket.on("word_claimed", (payload) =>
      dispatchServerEvent({ type: "word_claimed", payload })
    );
    socket.on("attempt_failed", (payload) =>
      dispatchServerEvent({ type: "attempt_failed", payload })
    );
    socket.on("opponent_typing", (payload) =>
      dispatchServerEvent({ type: "opponent_typing", payload })
    );
    socket.on("rematch_status", (payload) =>
      dispatchServerEvent({ type: "rematch_status", payload })
    );
    socket.on("opponent_joined", () =>
      dispatchServerEvent({ type: "opponent_joined" })
    );
    socket.on("opponent_left", () =>
      dispatchServerEvent({ type: "opponent_left" })
    );
    socket.on("error_message", (message: string) =>
      dispatchServerEvent({ type: "error_message", message })
    );
    socket.on("royale_submission", (payload) =>
      dispatchServerEvent({ type: "royale_submission", payload })
    );

    return () => {
      if (opponentTypingTimeout.current !== null) {
        clearTimeout(opponentTypingTimeout.current);
        opponentTypingTimeout.current = null;
      }
      socket.removeAllListeners();
    };
  }, [dispatchServerEvent]);

  useEffect(() => {
    if (state.roomCode) {
      dispatchAction({ type: "setName", playerName });
    }
  }, [playerName, state.roomCode, dispatchAction]);

  useEffect(() => {
    const id = setTimeout(
      () => dispatchAction({ type: "checkName", playerName }),
      NAME_CHECK_DELAY_MS
    );
    return () => clearTimeout(id);
  }, [playerName, dispatchAction]);

  return {
    state,
    createRoom,
    createRoyaleRoom,
    joinRoom,
    updateRoomSettings,
    startMatch,
    startRoyale,
    leaveRoom,
    leaveMatch,
    joinQueue,
    leaveQueue,
    acceptMatch,
    declineMatch,
    sendReady,
    toggleReady,
    returnToLobby,
    submitLetter,
    submitWord,
    sendTyping,
    requestRematch,
  };
}
