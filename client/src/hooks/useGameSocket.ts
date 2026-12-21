import { useEffect, useRef, useState } from "react";
import { socket } from "../socketClient";
import confetti from "canvas-confetti";
import { GAME_MODES, isActiveMatchPhase, isDuelMode } from "../types";
import type {
  ClaimedWord,
  GameMode,
  GameState,
  LogEntry,
  MatchSettings,
  MatchSettingsLimits,
  MaxPlayersByMode,
  Names,
  PendingMatch,
  RematchStatus,
  RoomPlayer,
  Scores,
  ReadyStatus,
} from "../types";

const cleanName = (s: string) => s.trim().replace(/\s+/g, " ").slice(0, 16);

const normalizeWireMode = (mode?: string): GameMode => {
  const upper = String(mode || "")
    .trim()
    .toUpperCase();
  if (upper === "ROYALE") return GAME_MODES.ROYALE;
  if (upper === "DUEL_BLITZ" || upper === "DUELBLITZ" || upper === "BLITZ") {
    return GAME_MODES.DUEL_BLITZ;
  }
  return GAME_MODES.DUEL_SPRINT;
};

export function useGameSocket(
  playerName: string,
  playSfx: (k: "click" | "point" | "win" | "lose") => void,
  toast: (msg: string) => void
) {
  const [state, setState] = useState<GameState>({
    phase: "LOBBY",
    roomCode: "",
    playerKey: "",
    myRole: null,
    names: { p1: "Player 1", p2: "Player 2" },
    scores: { p1: 0, p2: 0 },
    matchWins: { me: 0, opp: 0 },
    readyStatus: { p1: false, p2: false },
    preEndsAt: null,
    pickEndsAt: null,
    roundEndsAt: null,
    resultEndsAt: null,
    activeLetters: [],
    lockedLetter: null,
    claimedWords: [],
    battleLog: [],
    opponentTyping: false,
    roundResult: null,
    matchWord: "",
    matchPoints: null,
    matchWinnerRole: null,
    matchDraw: false,
    matchForfeit: false,
    selfForfeited: false,
    matchPaused: false,
    pausedRemainingMs: null,
    rematchStatus: null,
    pendingMatch: null,
    matchSettings: null,
    settingsLimits: null,
    maxPlayersByMode: null,

    // Unified Room State
    mode: GAME_MODES.DUEL_SPRINT,
    isQuickMatch: false,
    hostKey: null,
    hostId: null,
    roomPlayers: [],
    royalePlayers: [],
    currentRound: 0,
    totalRounds: 0,
  });

  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const playerNameRef = useRef(playerName);
  useEffect(() => {
    playerNameRef.current = playerName;
  }, [playerName]);

  const opponentTypingTimeout = useRef<number | null>(null);

  const updateState = (updates: Partial<GameState>) => {
    stateRef.current = { ...stateRef.current, ...updates };
    setState((prev) => ({ ...prev, ...updates }));
  };

  const clearSession = () => {
    localStorage.removeItem("wr_session");
    const reset: Partial<GameState> = {
      roomCode: "",
      playerKey: "",
      myRole: null,
      phase: "LOBBY",
      names: { p1: "Player 1", p2: "Player 2" },
      scores: { p1: 0, p2: 0 },
      readyStatus: { p1: false, p2: false },
      preEndsAt: null,
      pickEndsAt: null,
      roundEndsAt: null,
      resultEndsAt: null,
      activeLetters: [],
      lockedLetter: null,
      claimedWords: [],
      battleLog: [],
      matchWord: "",
      matchPoints: null,
      matchWinnerRole: null,
      matchDraw: false,
      matchForfeit: false,
      selfForfeited: false,
      matchPaused: false,
      pausedRemainingMs: null,
      roundResult: null,
      rematchStatus: null,
      pendingMatch: null,
      matchSettings: null,
      settingsLimits: null,
      maxPlayersByMode: null,

      // Unified Room Reset
      mode: GAME_MODES.DUEL_SPRINT,
      isQuickMatch: false,
      hostKey: null,
      hostId: null,
      roomPlayers: [],
      royalePlayers: [],
      currentRound: 0,
      totalRounds: 0,
    };
    stateRef.current = { ...stateRef.current, ...reset };
    setState((prev) => ({ ...prev, ...reset }));
  };

  // -------------------------
  // Emits
  // -------------------------

  const createRoom = () =>
    socket.emit("create_room", {
      mode: GAME_MODES.DUEL_SPRINT,
      name: cleanName(playerNameRef.current),
    });

  const createRoyaleRoom = () =>
    socket.emit("create_room", {
      mode: GAME_MODES.ROYALE,
      name: cleanName(playerNameRef.current),
    });

  const joinRoom = (code: string) => {
    socket.emit("join_room", { code, name: playerNameRef.current });
  };

  const updateRoomSettings = (updates: {
    mode?: GameMode;
    settings?: Partial<MatchSettings>;
  }) => {
    const { roomCode } = stateRef.current;
    if (!roomCode) return;
    socket.emit("update_room_settings", { roomCode, ...updates });
  };

  const startMatch = (settings?: Partial<MatchSettings>) => {
    const { roomCode } = stateRef.current;
    if (!roomCode) return;
    socket.emit("start_match", { roomCode, settings });
  };

  const startRoyale = (rounds: number) => {
    socket.emit("start_royale", {
      roomCode: stateRef.current.roomCode,
      config: { totalRounds: rounds },
    });
  };

  // FIX: Explicit leave room action
  const leaveRoom = () => {
    const { roomCode } = stateRef.current;
    if (roomCode) {
      socket.emit("leave_room", { roomCode });
    }
    clearSession();
  };

  const leaveMatch = () => {
    const { roomCode, phase } = stateRef.current;
    if (!roomCode) return;

    if (isActiveMatchPhase(phase)) {
      localStorage.removeItem("wr_session");
      socket.emit("leave_room", { roomCode });
      return;
    }

    leaveRoom();
  };

  const joinQueue = () => socket.emit("join_queue");
  const leaveQueue = () => socket.emit("leave_queue");

  const acceptMatch = () => {
    const pm = stateRef.current.pendingMatch;
    if (pm) socket.emit("accept_match", { matchId: pm.matchId });
  };

  const declineMatch = () => {
    const pm = stateRef.current.pendingMatch;
    if (pm) {
      socket.emit("decline_match", { matchId: pm.matchId });
      updateState({ pendingMatch: null });
    }
  };

  const setName = () => {
    const { roomCode, playerKey } = stateRef.current;
    const name = cleanName(playerNameRef.current);
    if (roomCode && playerKey && name) {
      socket.emit("set_name", { roomCode, playerKey, name });
    }
  };

  const toggleReady = () => {
    const { roomCode, playerKey } = stateRef.current;
    if (!roomCode) return;
    socket.emit("toggle_ready", { roomCode, playerKey });
  };

  const sendReady = toggleReady;

  const returnToLobby = () => {
    const { roomCode, playerKey } = stateRef.current;
    if (!roomCode) return;
    socket.emit("return_to_lobby", { roomCode, playerKey });
  };

  const submitLetter = (l: string) => {
    if (stateRef.current.matchPaused) return;
    const { roomCode, playerKey } = stateRef.current;
    updateState({ lockedLetter: l });
    socket.emit("submit_letter", { roomCode, playerKey, letter: l });
  };

  const submitWord = (w: string) => {
    if (stateRef.current.matchPaused) return;
    const { roomCode, playerKey } = stateRef.current;
    socket.emit("submit_word", { roomCode, playerKey, word: w });
    socket.emit("typing_stop", { roomCode, playerKey });
  };

  const sendTyping = (isTyping: boolean) => {
    const { roomCode, playerKey } = stateRef.current;
    socket.emit(isTyping ? "typing" : "typing_stop", { roomCode, playerKey });
  };

  const requestRematch = () => {
    const { roomCode, playerKey } = stateRef.current;
    socket.emit("request_rematch", { roomCode, playerKey });
  };

  // -------------------------
  // Listeners
  // -------------------------

  useEffect(() => {
    const tryAutoRejoin = () => {
      const raw = localStorage.getItem("wr_session");
      if (!raw) return;
      try {
        const sess = JSON.parse(raw);
        if (sess?.roomCode && sess?.playerKey) socket.emit("rejoin_room", sess);
      } catch {
        // Ignore malformed saved session
      }
    };

    socket.on("connect", tryAutoRejoin);

    const onJoin = ({
      code,
      role,
      playerKey,
      mode,
      hostKey,
      hostId,
      settings,
      isQuickMatch,
    }: {
      code: string;
      role?: "p1" | "p2" | null;
      playerKey: string;
      mode?: string;
      hostKey?: string | null;
      hostId?: string | null;
      settings?: MatchSettings | null;
      isQuickMatch?: boolean;
    }) => {
      const nextMode = normalizeWireMode(mode);
      updateState({
        roomCode: code,
        myRole: role ?? null,
        playerKey,
        pendingMatch: null,
        mode: nextMode,
        ...(hostKey !== undefined ? { hostKey } : {}),
        ...(hostId !== undefined ? { hostId } : {}),
        ...(settings !== undefined ? { matchSettings: settings } : {}),
        ...(typeof isQuickMatch === "boolean" ? { isQuickMatch } : {}),
      });

      localStorage.setItem(
        "wr_session",
        JSON.stringify({ roomCode: code, playerKey })
      );
      setName();
    };

    socket.on("room_created", onJoin);
    socket.on("joined_room", onJoin);
    socket.on("rejoined_room", onJoin);
    socket.on("rejoin_failed", clearSession);

    const isInRoom = () => Boolean(stateRef.current.roomCode);

    socket.on("names_update", (names: Names) => {
      if (!isInRoom()) return;
      updateState({ names });
    });
    socket.on("ready_status", (rs: ReadyStatus) => {
      if (!isInRoom()) return;
      updateState({ readyStatus: rs });
    });

    socket.on(
      "match_found",
      ({ matchId, expiresAt, windowMs }: PendingMatch) => {
        playSfx("point");
        updateState({ pendingMatch: { matchId, expiresAt, windowMs } });
      }
    );

    socket.on("match_cancelled", ({ reason }: { reason: string }) => {
      updateState({ pendingMatch: null });
      toast(reason);
    });

    socket.on(
      "host_update",
      ({
        hostId,
        hostKey,
      }: {
        hostId?: string | null;
        hostKey?: string | null;
      }) => {
        if (!isInRoom()) return;
        const nextPlayers = stateRef.current.roomPlayers.map((p) => ({
          ...p,
          isHost:
            hostKey != null ? p.key === hostKey : p.id === (hostId ?? null),
        }));
        updateState({
          ...(hostId !== undefined ? { hostId } : {}),
          ...(hostKey !== undefined ? { hostKey } : {}),
          roomPlayers: nextPlayers,
          royalePlayers: nextPlayers,
        });
      }
    );

    const applyRoomState = (data: {
      mode?: GameMode;
      isQuickMatch?: boolean;
      hostKey?: string | null;
      hostId?: string | null;
      phase?: GameState["phase"];
      settings?: GameState["matchSettings"];
      settingsLimits?: MatchSettingsLimits | null;
      maxPlayersByMode?: MaxPlayersByMode | null;
      players?: RoomPlayer[];
      round?: number;
      totalRounds?: number;
      letters?: string[];
      claimedWords?: ClaimedWord[];
      draw?: boolean;
      roundEndsAt?: number | null;
      resultEndsAt?: number | null;
      preEndsAt?: number | null;
      pickEndsAt?: number | null;
    }) => {
      if (!isInRoom()) return;
      const nextMode = data.mode
        ? normalizeWireMode(data.mode)
        : stateRef.current.mode;
      const nextPlayers = data.players ?? stateRef.current.roomPlayers;
      const myKey = stateRef.current.playerKey;
      const myIndex = nextPlayers.findIndex((p) => p.key === myKey);
      const me = myIndex >= 0 ? nextPlayers[myIndex] : undefined;
      const isDuel = isDuelMode(nextMode);
      const isQuickMatch =
        typeof data.isQuickMatch === "boolean"
          ? data.isQuickMatch
          : stateRef.current.isQuickMatch;

      let nextPhase: GameState["phase"] = data.phase ?? stateRef.current.phase;
      if (!isQuickMatch) {
        if (nextPhase === "GAME_OVER") {
          nextPhase = me?.inLobby === true ? "LOBBY" : "GAME_OVER";
        } else if (
          stateRef.current.phase === "GAME_OVER" &&
          nextPhase === "LOBBY" &&
          me?.inLobby !== true
        ) {
          nextPhase = "GAME_OVER";
        }
      }

      const isPreMatchLobby = data.phase === "LOBBY";

      updateState({
        mode: nextMode,
        phase: nextPhase,
        ...(typeof data.isQuickMatch === "boolean"
          ? { isQuickMatch: data.isQuickMatch }
          : {}),
        ...(data.hostKey !== undefined ? { hostKey: data.hostKey } : {}),
        ...(data.hostId !== undefined ? { hostId: data.hostId } : {}),
        ...(nextPhase === "LOBBY"
          ? {
              matchForfeit: false,
              selfForfeited: false,
              matchDraw: false,
              matchWord: "",
              matchPoints: null,
              matchWinnerRole: null,
              matchPaused: false,
              pausedRemainingMs: null,
              roundResult: null,
              activeLetters: [],
              lockedLetter: null,
              rematchStatus: null,
              claimedWords: [],
            }
          : {
              ...(Array.isArray(data.claimedWords)
                ? { claimedWords: data.claimedWords }
                : {}),
              ...(typeof data.draw === "boolean"
                ? { matchDraw: data.draw }
                : {}),
            }),
        ...(data.settings !== undefined
          ? { matchSettings: data.settings }
          : {}),
        ...(data.settingsLimits !== undefined
          ? { settingsLimits: data.settingsLimits }
          : {}),
        ...(data.maxPlayersByMode !== undefined
          ? { maxPlayersByMode: data.maxPlayersByMode }
          : {}),
        roomPlayers: nextPlayers,
        royalePlayers: nextPlayers,
        ...(isDuel
          ? {
              ...(isPreMatchLobby
                ? {
                    myRole:
                      myIndex === 0
                        ? "p1"
                        : myIndex === 1
                          ? "p2"
                          : stateRef.current.myRole,
                    names: {
                      p1: nextPlayers[0]?.name ?? "Player 1",
                      p2: nextPlayers[1]?.name ?? "Player 2",
                    },
                  }
                : {}),
              readyStatus: {
                p1: Boolean(nextPlayers[0]?.ready),
                p2: Boolean(nextPlayers[1]?.ready),
              },
            }
          : {}),
        currentRound:
          typeof data.round === "number"
            ? data.round
            : stateRef.current.currentRound,
        totalRounds:
          typeof data.totalRounds === "number"
            ? data.totalRounds
            : typeof data.settings?.rounds === "number"
              ? data.settings.rounds
              : stateRef.current.totalRounds,
        ...(nextPhase !== "LOBBY" && data.letters !== undefined
          ? { activeLetters: data.letters }
          : {}),
        ...(data.roundEndsAt !== undefined
          ? { roundEndsAt: data.roundEndsAt }
          : {}),
        ...(data.resultEndsAt !== undefined
          ? { resultEndsAt: data.resultEndsAt }
          : {}),
        ...(data.preEndsAt !== undefined ? { preEndsAt: data.preEndsAt } : {}),
        ...(data.pickEndsAt !== undefined
          ? { pickEndsAt: data.pickEndsAt }
          : {}),
      });
    };

    socket.on("room_state", applyRoomState);

    socket.on(
      "sync_state",
      (s: {
        mode?: GameMode;
        isQuickMatch?: boolean;
        hostKey?: string | null;
        hostId?: string | null;
        role?: "p1" | "p2" | null;
        phase: GameState["phase"];
        settings?: GameState["matchSettings"];
        settingsLimits?: MatchSettingsLimits | null;
        maxPlayersByMode?: MaxPlayersByMode | null;
        roomPlayers?: RoomPlayer[];
        round?: number;
        totalRounds?: number;
        names?: Names;
        scores?: Scores;
        winningWord?: string | null;
        winningPoints?: number | null;
        winnerRole?: "p1" | "p2" | null;
        draw?: boolean;
        forfeit?: boolean;
        paused?: boolean;
        pausedRemainingMs?: number | null;
        ready?: ReadyStatus;
        preEndsAt: number | null;
        pickEndsAt: number | null;
        roundEndsAt: number | null;
        resultEndsAt: number | null;
        roundResult?: GameState["roundResult"];
        letters?: string[];
        claimedWords?: ClaimedWord[];
        lockedLetter?: string | null;
        rematch: RematchStatus | null;
      }) => {
        if (!isInRoom()) return;
        updateState({
          ...(s.mode ? { mode: normalizeWireMode(s.mode) } : {}),
          ...(typeof s.isQuickMatch === "boolean"
            ? { isQuickMatch: s.isQuickMatch }
            : {}),
          ...(s.hostKey !== undefined ? { hostKey: s.hostKey } : {}),
          ...(s.hostId !== undefined ? { hostId: s.hostId } : {}),
          ...(s.role !== undefined ? { myRole: s.role } : {}),
          phase: s.phase,
          ...(s.settings !== undefined ? { matchSettings: s.settings } : {}),
          ...(s.settingsLimits !== undefined
            ? { settingsLimits: s.settingsLimits }
            : {}),
          ...(s.maxPlayersByMode !== undefined
            ? { maxPlayersByMode: s.maxPlayersByMode }
            : {}),
          ...(s.roomPlayers
            ? { roomPlayers: s.roomPlayers, royalePlayers: s.roomPlayers }
            : {}),
          ...(typeof s.round === "number" ? { currentRound: s.round } : {}),
          ...(typeof s.totalRounds === "number"
            ? { totalRounds: s.totalRounds }
            : {}),
          ...(s.names ? { names: s.names } : {}),
          ...(s.scores ? { scores: s.scores } : {}),
          matchWord: s.winningWord || "",
          matchPoints:
            typeof s.winningPoints === "number" ? s.winningPoints : null,
          matchWinnerRole: s.winnerRole ?? null,
          matchDraw: Boolean(s.draw),
          matchForfeit: Boolean(s.forfeit),
          matchPaused: Boolean(s.paused),
          pausedRemainingMs:
            typeof s.pausedRemainingMs === "number"
              ? s.pausedRemainingMs
              : null,
          ...(s.ready ? { readyStatus: s.ready } : {}),
          preEndsAt: s.preEndsAt,
          pickEndsAt: s.pickEndsAt,
          roundEndsAt: s.roundEndsAt,
          resultEndsAt: s.resultEndsAt,
          roundResult:
            s.phase === "ROUND_RESULT" ? (s.roundResult ?? null) : null,
          activeLetters: s.letters || [],
          ...(Array.isArray(s.claimedWords)
            ? { claimedWords: s.claimedWords }
            : {}),
          ...(s.lockedLetter !== undefined
            ? { lockedLetter: s.lockedLetter }
            : {}),
          rematchStatus: s.rematch,
        });
      }
    );

    socket.on(
      "match_paused",
      ({ remainingMs }: { remainingMs?: number | null } = {}) => {
        if (!isInRoom()) return;
        updateState({
          matchPaused: true,
          pausedRemainingMs:
            typeof remainingMs === "number" ? remainingMs : null,
          opponentTyping: false,
        });
      }
    );

    socket.on(
      "match_resumed",
      ({
        phase,
        endsAt,
      }: { phase?: GameState["phase"]; endsAt?: number | null } = {}) => {
        if (!isInRoom()) return;
        const resumedPhase = phase ?? stateRef.current.phase;
        const deadline = typeof endsAt === "number" ? endsAt : null;
        const updates: Partial<GameState> = {
          matchPaused: false,
          pausedRemainingMs: null,
        };
        if (resumedPhase === "PRE") updates.preEndsAt = deadline;
        else if (resumedPhase === "PICKING") updates.pickEndsAt = deadline;
        else if (resumedPhase === "RACING") updates.roundEndsAt = deadline;
        else if (resumedPhase === "ROUND_RESULT")
          updates.resultEndsAt = deadline;
        updateState(updates);
      }
    );

    socket.on(
      "pre_game",
      ({
        endsAt,
        settings,
      }: {
        endsAt: number | null;
        settings?: GameState["matchSettings"];
      }) => {
        if (!isInRoom()) return;
        updateState({
          phase: "PRE",
          scores: { p1: 0, p2: 0 },
          matchSettings: settings ?? stateRef.current.matchSettings,
          ...(typeof settings?.rounds === "number"
            ? { totalRounds: settings.rounds }
            : {}),
          preEndsAt: endsAt,
          pickEndsAt: null,
          roundEndsAt: null,
          resultEndsAt: null,
          rematchStatus: null,
          roundResult: null,
          matchWord: "",
          matchPoints: null,
          matchWinnerRole: null,
          matchDraw: false,
          matchForfeit: false,
          selfForfeited: false,
          matchPaused: false,
          pausedRemainingMs: null,
          activeLetters: [],
          lockedLetter: null,
          claimedWords: [],
          battleLog: [],
          currentRound: 0,
        });
        setName();
      }
    );

    socket.on(
      "pick_start",
      ({ endsAt, round }: { endsAt: number | null; round?: number }) => {
        if (!isInRoom()) return;
        updateState({
          phase: "PICKING",
          pickEndsAt: endsAt,
          preEndsAt: null,
          roundEndsAt: null,
          resultEndsAt: null,
          activeLetters: [],
          lockedLetter: null,
          claimedWords: [],
          battleLog: [],
          opponentTyping: false,
          ...(typeof round === "number" ? { currentRound: round } : {}),
        });
      }
    );

    socket.on(
      "round_start",
      ({
        letters,
        endsAt,
        round,
        claimedWords,
      }: {
        letters?: string[];
        endsAt: number | null;
        round?: number;
        claimedWords?: ClaimedWord[];
      }) => {
        if (!isInRoom()) return;
        const isRoyale = stateRef.current.mode === "ROYALE";

        updateState({
          phase: "RACING",
          roundEndsAt: endsAt,
          pickEndsAt: null,
          resultEndsAt: null,
          activeLetters: letters || [],
          claimedWords: Array.isArray(claimedWords) ? claimedWords : [],
          roundResult: null,
          battleLog: [],
          opponentTyping: false,
          ...(typeof round === "number" ? { currentRound: round } : {}),
          ...(isRoyale ? { mode: "ROYALE" } : {}),
        });
      }
    );

    socket.on(
      "round_result",
      (payload?: {
        endsAt?: number | null;
        winnerName?: string | null;
        winnerRole?: "p1" | "p2" | null;
        word?: string | null;
        points?: number | null;
        scores?: Scores;
        claimedWords?: ClaimedWord[];
        round?: number;
      }) => {
        if (!isInRoom()) return;
        const endsAt = payload?.endsAt ?? null;

        // Royale Result
        if (
          payload &&
          typeof payload.winnerName !== "undefined" &&
          !payload.scores
        ) {
          updateState({
            mode: "ROYALE",
            phase: "ROUND_RESULT",
            resultEndsAt: endsAt,
            roundEndsAt: null,
            lockedLetter: null,
            roundResult: {
              winnerRole: null,
              winnerName: payload.winnerName,
              word: payload.word || null,
            },
            currentRound:
              typeof payload.round === "number"
                ? payload.round
                : stateRef.current.currentRound,
          });
          playSfx("click");
          return;
        }

        // Duel Sprint / Blitz Result
        const { winnerRole, word, scores, points, claimedWords, round } =
          payload || {};
        updateState({
          phase: "ROUND_RESULT",
          resultEndsAt: endsAt,
          roundEndsAt: null,
          ...(scores ? { scores } : {}),
          ...(Array.isArray(claimedWords) ? { claimedWords } : {}),
          ...(typeof round === "number" ? { currentRound: round } : {}),
          roundResult: {
            winnerRole,
            word,
            points: typeof points === "number" ? points : null,
            ...(Array.isArray(claimedWords) ? { claimedWords } : {}),
            ...(typeof round === "number" ? { round } : {}),
          },
          lockedLetter: null,
        });

        const won = winnerRole === stateRef.current.myRole;
        if (winnerRole) playSfx(won ? "point" : "click");
        else if (stateRef.current.mode === "DUEL_BLITZ") playSfx("click");
      }
    );

    socket.on(
      "match_over",
      (payload?: {
        leaderboard?: Array<{
          id?: string;
          key?: string;
          name: string;
          score: number;
        }>;
        forfeit?: boolean;
        forfeitedRole?: "p1" | "p2" | null;
        draw?: boolean;
        winnerRole?: "p1" | "p2" | null;
        winningWord?: string | null;
        points?: number | null;
        scores?: Scores;
        claimedWords?: ClaimedWord[];
        round?: number;
      }) => {
        if (!isInRoom()) return;
        // Royale Match Over
        if (payload && Array.isArray(payload.leaderboard)) {
          const existingById = new Map(
            stateRef.current.royalePlayers.map((p) => [p.id, p])
          );
          const leaderboardPlayers = payload.leaderboard.map((entry) => {
            const existing = entry.id ? existingById.get(entry.id) : undefined;
            return {
              id: entry.id || entry.key || entry.name,
              key: entry.key,
              name: entry.name,
              score: entry.score,
              isHost: payload.forfeit ? false : Boolean(existing?.isHost),
              connected: existing ? existing.connected : false,
              inLobby: false,
              ready: false,
            };
          });
          updateState({
            mode: "ROYALE",
            phase: "GAME_OVER",
            royalePlayers: leaderboardPlayers,
            matchDraw: Boolean(payload.draw),
            matchForfeit: Boolean(payload.forfeit),
            selfForfeited: Boolean(payload.forfeit),
            preEndsAt: null,
            pickEndsAt: null,
            roundEndsAt: null,
            resultEndsAt: null,
            roundResult: null,
          });
          playSfx("lose");
          return;
        }

        // Duel Sprint / Blitz Match Over
        const {
          winnerRole,
          winningWord,
          scores,
          forfeit,
          forfeitedRole,
          points,
          draw,
          claimedWords,
          round,
        } = payload || {};
        const isDraw = Boolean(draw);
        const won = !isDraw && winnerRole === stateRef.current.myRole;
        const lost = !isDraw && Boolean(winnerRole) && !won;
        const selfForfeited =
          Boolean(forfeit) && forfeitedRole === stateRef.current.myRole;
        playSfx(won ? "win" : isDraw ? "click" : "lose");
        if (won)
          confetti({ particleCount: 180, spread: 75, origin: { y: 0.7 } });

        updateState({
          phase: "GAME_OVER",
          ...(scores ? { scores } : {}),
          ...(Array.isArray(claimedWords) ? { claimedWords } : {}),
          ...(typeof round === "number" ? { currentRound: round } : {}),
          matchWord: winningWord || "",
          matchPoints: typeof points === "number" ? points : null,
          matchWinnerRole: winnerRole ?? null,
          matchDraw: isDraw,
          matchForfeit: Boolean(forfeit),
          selfForfeited,
          matchPaused: false,
          pausedRemainingMs: null,
          preEndsAt: null,
          pickEndsAt: null,
          roundEndsAt: null,
          resultEndsAt: null,
          roundResult: null,
          matchWins: {
            me: stateRef.current.matchWins.me + (won ? 1 : 0),
            opp: stateRef.current.matchWins.opp + (lost ? 1 : 0),
          },
        });
      }
    );

    socket.on(
      "word_claimed",
      ({
        role,
        word,
        points,
        scores,
        claimedWords,
        round,
      }: {
        playerKey?: string;
        role?: "p1" | "p2" | null;
        word: string;
        points: number;
        scores: Scores;
        claimedWords: ClaimedWord[];
        round?: number;
      }) => {
        if (!isInRoom()) return;
        const isMe = role === stateRef.current.myRole;
        if (isMe) playSfx("point");
        else playSfx("click");

        const entry: LogEntry = {
          id: Date.now() + Math.random(),
          text: `${word.toUpperCase()} +${points}`,
          by: isMe ? "me" : "opp",
          isError: false,
        };

        stateRef.current = {
          ...stateRef.current,
          scores,
          claimedWords,
          ...(typeof round === "number" ? { currentRound: round } : {}),
          battleLog: [...stateRef.current.battleLog.slice(-6), entry],
        };
        setState((prev) => ({
          ...prev,
          scores,
          claimedWords,
          ...(typeof round === "number" ? { currentRound: round } : {}),
          battleLog: [...prev.battleLog.slice(-6), entry],
        }));
      }
    );

    socket.on(
      "attempt_failed",
      ({
        playerId,
        text,
        reason,
      }: {
        playerId?: string;
        text?: string;
        reason?: string;
      }) => {
        if (!isInRoom()) return;
        const by: LogEntry["by"] = playerId === socket.id ? "me" : "opp";
        const entry: LogEntry = {
          id: Date.now() + Math.random(),
          text: reason ? `${text} (${reason})` : String(text || ""),
          by,
          isError: true,
          reason,
        };
        setState((prev) => ({
          ...prev,
          battleLog: [...prev.battleLog.slice(-6), entry],
        }));
      }
    );

    socket.on("opponent_typing", ({ typing }: { typing: boolean }) => {
      if (!isInRoom()) return;
      updateState({ opponentTyping: typing });
      if (opponentTypingTimeout.current)
        clearTimeout(opponentTypingTimeout.current);
      if (typing) {
        opponentTypingTimeout.current = window.setTimeout(
          () => updateState({ opponentTyping: false }),
          850
        );
      }
    });

    socket.on("rematch_status", (rematchStatus: RematchStatus) => {
      if (!isInRoom()) return;
      updateState({ rematchStatus });
    });

    socket.on("opponent_joined", () => {
      if (!isInRoom()) return;
      toast("Opponent Joined");
    });
    socket.on("opponent_left", () => {
      if (!isInRoom()) return;
      toast("Opponent Left");
      clearSession();
    });

    socket.on("error_message", (msg: string) => toast(msg));

    // Legacy Royale Updates (reuses applyRoomState)
    socket.on("royale_state_update", (data) =>
      applyRoomState({ ...data, mode: "ROYALE" })
    );

    socket.on(
      "royale_submission",
      (data: {
        playerId: string;
        word: string;
        points: number;
        basePoints?: number;
        lengthBonus?: number;
      }) => {
        if (!isInRoom()) return;
        const player = stateRef.current.royalePlayers?.find(
          (p) => p.id === data.playerId
        );
        const name = player ? player.name : "Unknown";
        const breakdown =
          typeof data.basePoints === "number" &&
          typeof data.lengthBonus === "number" &&
          data.lengthBonus > 0
            ? ` (+${data.points}: ${data.basePoints}+${data.lengthBonus})`
            : ` (+${data.points})`;
        const entry: LogEntry = {
          id: Date.now() + Math.random(),
          text: `${name}: ${data.word.toUpperCase()}${breakdown}`,
          by: "p1",
          isError: false,
        };
        setState((prev) => ({
          ...prev,
          battleLog: [...prev.battleLog.slice(-6), entry],
        }));
      }
    );

    return () => {
      socket.removeAllListeners();
    };
  }, [playSfx, toast]);

  useEffect(() => {
    if (state.roomCode) setName();
  }, [playerName, state.roomCode]);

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
