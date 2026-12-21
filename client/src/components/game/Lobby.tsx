import {
  Copy,
  Users,
  LogOut,
  Swords,
  Crown,
  Play,
  Plus,
  Zap,
} from "lucide-react";
import { useState, useEffect } from "react";
import type { GameMode, GameState, MatchSettings } from "../../types";
import { socket } from "../../socketClient";

interface Props {
  playerName: string;
  setPlayerName: (n: string) => void;
  state: GameState;
  onCreate: () => void;
  createRoyaleRoom: () => void;
  onJoin: (code: string) => void;
  onJoinRoyale: () => void;
  onQueue: () => void;
  onLeaveQueue: () => void;
  onReady: () => void;
  onCopy: () => void;
  onAccept: () => void;
  onDecline: () => void;
  onUpdateRoomSettings: (updates: {
    mode?: GameMode;
    settings?: Partial<MatchSettings>;
  }) => void;
  onStartMatch: () => void;
  onStartRoyale: (rounds: number) => void;
  onLeaveRoom: () => void;
}

export function Lobby({
  playerName,
  setPlayerName,
  state,
  onCreate,
  createRoyaleRoom,
  onJoin,
  onJoinRoyale,
  onQueue,
  onLeaveQueue,
  onReady,
  onCopy,
  onAccept,
  onDecline,
  onUpdateRoomSettings,
  onStartMatch,
  onLeaveRoom,
}: Props) {
  const [tab, setTab] = useState<"1V1" | "ROYALE">("1V1");
  const [inputCode, setInputCode] = useState("");
  const [queueStarted, setQueueStarted] = useState(false);
  const [queueTime, setQueueTime] = useState(0);
  const [offerNow, setOfferNow] = useState(() => Date.now());
  const [acceptedMatchId, setAcceptedMatchId] = useState<string | null>(null);
  const [isJoining, setIsJoining] = useState(false);
  const [onlineCount, setOnlineCount] = useState(0);

  const hasAccepted = Boolean(
    state.pendingMatch && acceptedMatchId === state.pendingMatch.matchId
  );
  const isQueuing = queueStarted && !state.pendingMatch && !state.roomCode;

  useEffect(() => {
    const onCount = (c: number) => setOnlineCount(c);
    socket.on("online_count", onCount);
    socket.emit("request_online_count");
    return () => {
      socket.off("online_count", onCount);
    };
  }, []);

  useEffect(() => {
    const resetJoin = () => setIsJoining(false);
    socket.on("error_message", resetJoin);
    socket.on("joined_room", resetJoin);
    return () => {
      socket.off("error_message", resetJoin);
      socket.off("joined_room", resetJoin);
    };
  }, []);

  useEffect(() => {
    if (!isQueuing) return;
    const i = window.setInterval(() => setQueueTime((t) => t + 1), 1000);
    return () => clearInterval(i);
  }, [isQueuing]);

  useEffect(() => {
    if (!state.pendingMatch) return;
    const end = state.pendingMatch.expiresAt;
    const i = setInterval(() => {
      const now = Date.now();
      setOfferNow(now);
      if (now >= end) clearInterval(i);
    }, 100);
    return () => clearInterval(i);
  }, [state.pendingMatch]);

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  const handleJoinRoyaleRandom = () => {
    if (isJoining) return;
    setIsJoining(true);
    onJoinRoyale();
    setTimeout(() => setIsJoining(false), 3000);
  };

  // --- MATCH FOUND OVERLAY (High Contrast) ---
  if (state.pendingMatch) {
    const rawRemainingMs = Math.max(0, state.pendingMatch.expiresAt - offerNow);
    const offerRemainingMs =
      state.pendingMatch.windowMs > 0
        ? Math.min(state.pendingMatch.windowMs, rawRemainingMs)
        : rawRemainingMs;
    const offerTimeLeft = Math.ceil(offerRemainingMs / 1000);
    const offerProgress =
      state.pendingMatch.windowMs > 0
        ? Math.max(
            0,
            Math.min(1, offerRemainingMs / state.pendingMatch.windowMs)
          )
        : 0;

    return (
      <div className="fixed inset-0 z-50 bg-slate-100/90 dark:bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 transition-colors">
        <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl p-8 text-center space-y-8 shadow-2xl animate-in zoom-in-95">
          <div className="space-y-2">
            <h2 className="text-3xl font-black italic text-emerald-500 dark:text-emerald-400 tracking-tighter">
              MATCH FOUND
            </h2>
            <p className="text-slate-500 text-sm font-bold tracking-widest uppercase">
              Accept to play
            </p>
          </div>
          <div className="relative w-32 h-32 mx-auto flex items-center justify-center">
            <svg className="absolute inset-0 w-full h-full -rotate-90">
              <circle
                cx="64"
                cy="64"
                r="60"
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeWidth="8"
                fill="none"
              />
              <circle
                cx="64"
                cy="64"
                r="60"
                stroke="#10b981"
                strokeWidth="8"
                fill="none"
                strokeDasharray="377"
                strokeDashoffset={377 * (1 - offerProgress)}
                className="transition-[stroke-dashoffset] duration-200 linear"
              />
            </svg>
            <span className="text-4xl font-black text-slate-900 dark:text-white">
              {offerTimeLeft}
            </span>
          </div>
          {!hasAccepted ? (
            <div className="grid grid-cols-2 gap-4">
              <button
                onClick={onDecline}
                className="py-4 rounded-xl border-2 border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-300 font-black hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-white transition"
              >
                DECLINE
              </button>
              <button
                onClick={() => {
                  if (state.pendingMatch)
                    setAcceptedMatchId(state.pendingMatch.matchId);
                  setQueueStarted(false);
                  setQueueTime(0);
                  onAccept();
                }}
                className="py-4 rounded-xl bg-emerald-500 text-white font-black hover:bg-emerald-400 shadow-lg shadow-emerald-500/20 dark:shadow-emerald-900/40 transition active:scale-95"
              >
                ACCEPT
              </button>
            </div>
          ) : (
            <div className="py-4 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-emerald-500 dark:text-emerald-400 font-black tracking-widest animate-pulse">
              WAITING...
            </div>
          )}
        </div>
      </div>
    );
  }

  // --- UNIFIED ROOM LOBBY ---
  if (state.roomCode) {
    const players = state.roomPlayers;
    const connectedPlayers = players.filter((p) => p.connected);
    const isRoyale = state.mode === "ROYALE";
    const isBlitz = state.mode === "DUEL_BLITZ";
    const isHost =
      Boolean(state.hostKey && state.hostKey === state.playerKey) ||
      Boolean(state.hostId && state.hostId === socket.id);
    const settings = state.matchSettings;
    const duelDisabled = connectedPlayers.length >= 3;
    const minPlayers = settings?.minPlayers ?? 2;
    const maxPlayers = settings?.maxPlayers ?? (isRoyale ? 10 : 2);
    const hasEnoughPlayers = connectedPlayers.length >= minPlayers;
    const underMaxPlayers = connectedPlayers.length <= maxPlayers;
    const allInLobby = connectedPlayers.every((p) => p.inLobby !== false);
    const allReady = connectedPlayers.every((p) => p.ready);
    const canStart =
      hasEnoughPlayers && underMaxPlayers && allInLobby && allReady;

    let startDisabledReason = "";
    if (!hasEnoughPlayers) {
      startDisabledReason = `Need at least ${minPlayers} players (${connectedPlayers.length}/${minPlayers})`;
    } else if (!underMaxPlayers) {
      startDisabledReason = `Too many players (${connectedPlayers.length}/${maxPlayers})`;
    } else if (!allInLobby) {
      const count = connectedPlayers.filter((p) => p.inLobby === false).length;
      startDisabledReason = `Waiting for ${count} ${count === 1 ? "player" : "players"} to return to Lobby`;
    } else if (!allReady) {
      const count = connectedPlayers.filter((p) => !p.ready).length;
      startDisabledReason = `Waiting for ${count} ${count === 1 ? "player" : "players"} to ready up`;
    }

    const me = players.find(
      (p) => p.key === state.playerKey || p.id === socket.id
    );
    const meReady = Boolean(me?.ready);

    const updateNumericSetting = (key: keyof MatchSettings, value: number) => {
      if (!Number.isFinite(value)) return;
      onUpdateRoomSettings({ settings: { [key]: value } });
    };

    const accentText = isRoyale
      ? "text-purple-600 dark:text-purple-400"
      : "text-emerald-600 dark:text-emerald-400";
    const accentBadge = isRoyale
      ? "bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400"
      : "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400";
    const accentBtn = isRoyale
      ? "bg-purple-600 hover:bg-purple-500 text-white shadow-purple-500/30 dark:shadow-purple-900/40"
      : "bg-emerald-500 hover:bg-emerald-400 text-white shadow-emerald-500/20 dark:shadow-emerald-900/30";
    const accentRange = isRoyale ? "accent-purple-500" : "accent-emerald-500";

    const renderSettingRow = (
      label: string,
      value: number,
      min: number,
      max: number,
      step: number,
      unit: string,
      onChange: (nextVal: number) => void
    ) => (
      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {label}
          </span>
          <span className={`font-mono font-black tabular-nums ${accentText}`}>
            {value}
            {unit}
          </span>
        </div>
        {isHost ? (
          <input
            type="range"
            aria-label={label}
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            className={`w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer ${accentRange}`}
          />
        ) : null}
      </div>
    );

    return (
      <div className="h-full flex items-start justify-center p-4 pt-14 md:pt-20">
        <div className="w-full max-w-2xl rounded-[2rem] border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 backdrop-blur px-6 py-7 shadow-2xl space-y-5 flex flex-col max-h-[85vh] transition-colors">
          {/* Header */}
          <div className="shrink-0 flex items-center justify-between border-b border-slate-200 dark:border-white/5 pb-4">
            <div className="flex items-center gap-3">
              <div className={`p-3 rounded-xl ${accentBadge}`}>
                {isRoyale ? <Crown size={24} /> : <Swords size={24} />}
              </div>
              <div>
                <div className="text-[10px] font-black tracking-widest uppercase text-slate-500">
                  {isRoyale
                    ? "ROYALE ROOM"
                    : isBlitz
                      ? "DUEL BLITZ ROOM"
                      : "DUEL SPRINT ROOM"}
                </div>
                <div className="text-2xl font-black text-slate-900 dark:text-white">
                  CODE:{" "}
                  <span className={`font-mono tracking-wider ${accentText}`}>
                    {state.roomCode}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onCopy}
                aria-label="Copy room code"
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
              >
                <Copy size={20} />
              </button>
              <button
                type="button"
                onClick={onLeaveRoom}
                aria-label="Leave room"
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400 hover:bg-red-500/10 hover:text-red-500 dark:hover:text-red-400 transition"
              >
                <LogOut size={20} />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto space-y-5 pr-1 custom-scrollbar">
            {/* Mode Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Mode
                </span>
                {duelDisabled && (
                  <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                    Max 2 players for Duel
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 bg-slate-100 dark:bg-slate-800/60 p-1 rounded-xl gap-1">
                <button
                  type="button"
                  disabled={!isHost || duelDisabled}
                  onClick={() => onUpdateRoomSettings({ mode: "1v1" })}
                  className={`py-2.5 rounded-lg flex items-center justify-center gap-1.5 text-xs font-black tracking-wide transition ${
                    state.mode === "1v1"
                      ? "bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow"
                      : "text-slate-400"
                  } ${
                    isHost && !duelDisabled
                      ? "hover:text-emerald-500 cursor-pointer"
                      : "opacity-60 cursor-not-allowed"
                  }`}
                >
                  <Swords size={14} /> Duel Sprint
                </button>
                <button
                  type="button"
                  disabled={!isHost || duelDisabled}
                  onClick={() => onUpdateRoomSettings({ mode: "DUEL_BLITZ" })}
                  className={`py-2.5 rounded-lg flex items-center justify-center gap-1.5 text-xs font-black tracking-wide transition ${
                    isBlitz
                      ? "bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow"
                      : "text-slate-400"
                  } ${
                    isHost && !duelDisabled
                      ? "hover:text-emerald-500 cursor-pointer"
                      : "opacity-60 cursor-not-allowed"
                  }`}
                >
                  <Zap size={14} /> Duel Blitz
                </button>
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() => onUpdateRoomSettings({ mode: "ROYALE" })}
                  className={`py-2.5 rounded-lg flex items-center justify-center gap-1.5 text-xs font-black tracking-wide transition ${
                    isRoyale
                      ? "bg-white dark:bg-slate-700 text-purple-600 dark:text-purple-400 shadow"
                      : "text-slate-400"
                  } ${
                    isHost
                      ? "hover:text-purple-500 cursor-pointer"
                      : "opacity-80 cursor-default"
                  }`}
                >
                  <Crown size={14} /> Royale
                </button>
              </div>
            </div>

            {/* Players */}
            <div className="space-y-2">
              <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Players ({connectedPlayers.length}/{maxPlayers})
              </div>
              <div className="space-y-2">
                {players.map((p) => {
                  const isMe = p.key === state.playerKey || p.id === socket.id;
                  const playerIsHost =
                    p.isHost ||
                    Boolean(state.hostKey && p.key === state.hostKey);
                  return (
                    <div
                      key={p.key || p.id || p.name}
                      className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/50"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black ${
                            playerIsHost
                              ? "bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400"
                              : "bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-300"
                          }`}
                        >
                          {playerIsHost ? (
                            <Crown size={14} />
                          ) : (
                            p.name.charAt(0).toUpperCase()
                          )}
                        </div>
                        <span
                          className={`font-bold ${isMe ? accentText : "text-slate-700 dark:text-slate-300"}`}
                        >
                          {p.name} {isMe && "(YOU)"}
                        </span>
                        {playerIsHost && (
                          <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300">
                            Host
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full ${
                          !p.connected
                            ? "bg-slate-200 dark:bg-slate-700 text-slate-400 dark:text-slate-500"
                            : p.inLobby === false
                              ? "bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300"
                              : p.ready
                                ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                                : "bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {!p.connected
                          ? "Disconnected"
                          : p.inLobby === false
                            ? "On Match Over"
                            : p.ready
                              ? "Ready"
                              : "Not Ready"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Match Settings */}
            {settings && (
              <div className="bg-slate-50 dark:bg-slate-800/30 rounded-2xl p-4 border border-slate-200 dark:border-slate-700/50 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Match Settings
                  </span>
                  {!isHost && (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Host controls
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {settings.scoreToWin !== null &&
                    renderSettingRow(
                      "Score to Win",
                      settings.scoreToWin,
                      1,
                      100,
                      1,
                      " pts",
                      (v) => updateNumericSetting("scoreToWin", v)
                    )}
                  {settings.rounds !== null &&
                    renderSettingRow(
                      "Rounds",
                      settings.rounds,
                      1,
                      30,
                      1,
                      "",
                      (v) => updateNumericSetting("rounds", v)
                    )}
                  {renderSettingRow(
                    "Min Answer Length",
                    settings.minAnswerLength,
                    3,
                    10,
                    1,
                    " letters",
                    (v) => updateNumericSetting("minAnswerLength", v)
                  )}
                  {renderSettingRow(
                    "Countdown",
                    Math.round(settings.countdownMs / 1000),
                    1,
                    10,
                    1,
                    "s",
                    (v) => updateNumericSetting("countdownMs", v * 1000)
                  )}
                  {settings.pickMs !== null &&
                    renderSettingRow(
                      "Pick",
                      Math.round(settings.pickMs / 1000),
                      2,
                      30,
                      1,
                      "s",
                      (v) => updateNumericSetting("pickMs", v * 1000)
                    )}
                  {renderSettingRow(
                    "Race",
                    Math.round(settings.raceMs / 1000),
                    5,
                    120,
                    5,
                    "s",
                    (v) => updateNumericSetting("raceMs", v * 1000)
                  )}
                  {renderSettingRow(
                    "Round Result",
                    Math.round(settings.roundResultMs / 1000),
                    1,
                    15,
                    1,
                    "s",
                    (v) => updateNumericSetting("roundResultMs", v * 1000)
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Footer actions */}
          <div className="shrink-0 pt-4 border-t border-slate-200 dark:border-white/5 space-y-3">
            <button
              type="button"
              onClick={onReady}
              className={`w-full py-2.5 rounded-xl font-black text-sm transition cursor-pointer ${
                meReady
                  ? "bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700"
                  : isRoyale
                    ? "bg-purple-50 dark:bg-purple-500/10 border border-purple-500/40 text-purple-600 dark:text-purple-400 hover:bg-purple-100 dark:hover:bg-purple-500/20"
                    : "bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-500/20"
              }`}
            >
              {meReady ? "Cancel Ready" : "Ready"}
            </button>

            {isHost ? (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={onStartMatch}
                  disabled={!canStart}
                  className={`w-full py-4 rounded-xl font-black text-xl shadow-lg transition flex items-center justify-center gap-2 ${
                    !canStart
                      ? "bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed border border-slate-200 dark:border-slate-700"
                      : accentBtn
                  }`}
                >
                  <Play size={20} fill="currentColor" /> START MATCH
                </button>
                {!canStart && startDisabledReason && (
                  <p className="text-center text-xs font-bold text-slate-500 dark:text-slate-400">
                    {startDisabledReason}
                  </p>
                )}
              </div>
            ) : (
              <div className="text-center text-slate-400 dark:text-slate-500 font-bold uppercase tracking-widest text-xs py-2">
                {startDisabledReason || "Waiting for Host to start..."}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // --- MAIN MENU ---
  return (
    <div className="h-full flex items-start justify-center p-4 pt-20 md:pt-32">
      <div className="w-full max-w-md relative">
        <div className="absolute -top-10 right-4 flex items-center gap-2 text-slate-500/80">
          <Users size={16} />
          <span className="font-bold font-mono text-sm">{onlineCount}</span>
        </div>

        <div className="rounded-[2rem] border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 backdrop-blur px-6 py-8 shadow-2xl relative overflow-hidden transition-colors">
          <div className="text-center space-y-4 relative z-10">
            <div className="space-y-4">
              <h1 className="text-6xl md:text-7xl font-black italic tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-cyan-400 leading-none pb-2">
                LETTERS
              </h1>
              <input
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Your Name"
                className="w-full bg-white dark:bg-slate-800/70 border-2 border-slate-200 dark:border-slate-700 rounded-2xl p-4 text-center font-black text-lg focus:border-emerald-500 outline-none text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600 transition-colors"
              />
            </div>

            <div className="grid grid-cols-[1fr_auto] gap-2">
              <input
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value.toUpperCase())}
                placeholder="ROOM CODE"
                className="w-full bg-white dark:bg-slate-800/70 border-2 border-slate-200 dark:border-slate-700 rounded-2xl p-4 text-center font-mono text-xl uppercase focus:border-emerald-500 outline-none text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600 transition-colors"
              />
              <button
                onClick={() => onJoin(inputCode)}
                disabled={!inputCode.trim()}
                className="px-6 rounded-2xl font-black bg-slate-200 dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 text-slate-400 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 hover:text-slate-600 dark:hover:text-white disabled:opacity-50 transition"
              >
                GO
              </button>
            </div>

            <div className="h-px bg-slate-200 dark:bg-slate-800 w-full my-2" />

            <div className="grid grid-cols-2 bg-slate-100 dark:bg-slate-800/50 p-1.5 rounded-2xl gap-1">
              <button
                onClick={() => {
                  setTab("1V1");
                  if (isQueuing) {
                    onLeaveQueue();
                    setQueueStarted(false);
                    setQueueTime(0);
                  }
                }}
                className={`py-3 rounded-xl flex items-center justify-center gap-2 text-xs font-black tracking-wide transition ${
                  tab === "1V1"
                    ? "bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow"
                    : "text-slate-400 hover:text-emerald-500 dark:hover:text-emerald-400"
                }`}
              >
                <Swords size={16} /> CLASSIC 1v1
              </button>

              <button
                onClick={() => {
                  setTab("ROYALE");
                }}
                className={`py-3 rounded-xl flex items-center justify-center gap-2 text-xs font-black tracking-wide transition ${
                  tab === "ROYALE"
                    ? "bg-white dark:bg-slate-700 text-purple-600 dark:text-purple-400 shadow"
                    : "text-slate-400 hover:text-purple-500 dark:hover:text-purple-400"
                }`}
              >
                <Crown size={16} /> ROYALE
              </button>
            </div>

            {tab === "1V1" && (
              <div className="animate-in slide-in-from-right-4 fade-in duration-300">
                {isQueuing ? (
                  <div className="py-8 flex flex-col items-center justify-center space-y-4">
                    <div className="relative flex items-center justify-center w-24 h-24">
                      <div className="absolute inset-0 bg-emerald-500/20 rounded-full animate-ping opacity-75"></div>
                      <div className="absolute inset-2 bg-white dark:bg-slate-900 rounded-full flex items-center justify-center border border-emerald-500/30 z-10">
                        <span className="font-mono font-black text-xl text-emerald-500 dark:text-emerald-400 tracking-wider">
                          {formatTime(queueTime)}
                        </span>
                      </div>
                    </div>
                    <div className="space-y-3 text-center">
                      <div className="text-xs font-black tracking-[0.4em] uppercase text-emerald-600/80 dark:text-emerald-500/80 animate-pulse">
                        Searching
                      </div>
                      <button
                        onClick={() => {
                          onLeaveQueue();
                          setQueueStarted(false);
                          setQueueTime(0);
                        }}
                        className="text-[10px] font-bold text-slate-400 hover:text-slate-700 dark:hover:text-white transition uppercase tracking-widest border-b border-transparent hover:border-slate-400"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 mt-4">
                    <button
                      onClick={() => {
                        onQueue();
                        setQueueTime(0);
                        setQueueStarted(true);
                      }}
                      className="py-6 rounded-2xl font-black text-lg bg-emerald-500 hover:bg-emerald-400 text-white shadow-lg shadow-emerald-500/20 dark:shadow-emerald-900/20 transition flex flex-col items-center gap-2"
                    >
                      <Swords size={24} /> FIND MATCH
                    </button>
                    <button
                      onClick={onCreate}
                      className="py-6 rounded-2xl font-black text-lg bg-slate-200 dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-600 dark:text-white transition flex flex-col items-center gap-2"
                    >
                      <Plus
                        size={24}
                        className="text-slate-400 dark:text-slate-400"
                      />{" "}
                      CREATE 1v1
                    </button>
                  </div>
                )}
              </div>
            )}

            {tab === "ROYALE" && (
              <div className="space-y-3 mt-4 animate-in slide-in-from-right-4 fade-in duration-300">
                <button
                  onClick={handleJoinRoyaleRandom}
                  disabled={isJoining}
                  className="w-full py-4 rounded-2xl font-black text-xl bg-purple-600 hover:bg-purple-500 text-white shadow-lg shadow-purple-500/30 dark:shadow-purple-900/30 transition flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-wait"
                >
                  {isJoining ? (
                    "JOINING..."
                  ) : (
                    <>
                      <Users size={24} /> JOIN RANDOM LOBBY
                    </>
                  )}
                </button>
                <button
                  onClick={createRoyaleRoom}
                  className="w-full py-3 rounded-2xl font-bold text-lg bg-slate-100 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-800 text-purple-600 dark:text-purple-300 hover:text-purple-700 dark:hover:text-purple-200 flex items-center justify-center gap-2 transition"
                >
                  <Crown size={20} /> CREATE ROYALE LOBBY
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
