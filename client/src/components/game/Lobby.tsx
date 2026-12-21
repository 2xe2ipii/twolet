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
import { GAME_MODES, isDuelMode } from "../../types";
import type {
  GameMode,
  GameState,
  MatchSettings,
  SettingRange,
} from "../../types";
import { socket } from "../../socketClient";

interface Props {
  playerName: string;
  setPlayerName: (n: string) => void;
  state: GameState;
  onCreate: () => void;
  createRoyaleRoom: () => void;
  onJoin: (code: string) => void;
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
  const [inputCode, setInputCode] = useState("");
  const [queueStarted, setQueueStarted] = useState(false);
  const [queueTime, setQueueTime] = useState(0);
  const [offerNow, setOfferNow] = useState(() => Date.now());
  const [acceptedMatchId, setAcceptedMatchId] = useState<string | null>(null);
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

  // --- MATCH OFFER OVERLAY (Quick Match · Duel Sprint) ---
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
            <div className="text-[10px] font-black tracking-[0.25em] uppercase text-slate-400">
              Quick Match · Duel Sprint
            </div>
            <h2 className="text-3xl font-black italic text-emerald-500 dark:text-emerald-400 tracking-tighter">
              MATCH OFFER
            </h2>
            <p className="text-slate-500 text-sm font-bold tracking-widest uppercase">
              Accept to start Countdown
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
    const isRoyale = state.mode === GAME_MODES.ROYALE;
    const isBlitz = state.mode === GAME_MODES.DUEL_BLITZ;
    const isDuelSprint = isDuelMode(state.mode) && !isBlitz;
    const isHost =
      Boolean(state.hostKey && state.hostKey === state.playerKey) ||
      Boolean(state.hostId && state.hostId === socket.id);
    const settings = state.matchSettings;
    const limits = state.settingsLimits;
    const duelMaxPlayers = state.maxPlayersByMode?.[GAME_MODES.DUEL_SPRINT];
    const duelDisabled =
      duelMaxPlayers != null && connectedPlayers.length > duelMaxPlayers;
    const minPlayers = settings?.minPlayers;
    const maxPlayers =
      settings?.maxPlayers ?? state.maxPlayersByMode?.[state.mode];
    const hasEnoughPlayers =
      minPlayers != null && connectedPlayers.length >= minPlayers;
    const underMaxPlayers =
      maxPlayers != null && connectedPlayers.length <= maxPlayers;
    const allInLobby = connectedPlayers.every((p) => p.inLobby !== false);
    const allReady = connectedPlayers.every((p) => p.ready);
    const canStart =
      hasEnoughPlayers && underMaxPlayers && allInLobby && allReady;

    let startDisabledReason = "";
    if (minPlayers != null && !hasEnoughPlayers) {
      startDisabledReason = `Need at least ${minPlayers} players (${connectedPlayers.length}/${minPlayers})`;
    } else if (maxPlayers != null && !underMaxPlayers) {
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
      range: SettingRange | undefined,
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
        {isHost && range ? (
          <input
            type="range"
            aria-label={label}
            min={range.min}
            max={range.max}
            step={step}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            className={`w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer ${accentRange}`}
          />
        ) : null}
      </div>
    );

    const msRangeToSeconds = (
      range: SettingRange | undefined
    ): SettingRange | undefined =>
      range
        ? {
            min: Math.round(range.min / 1000),
            max: Math.round(range.max / 1000),
          }
        : undefined;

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
                {duelDisabled && duelMaxPlayers != null && (
                  <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                    Max {duelMaxPlayers} players for Duel
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 bg-slate-100 dark:bg-slate-800/60 p-1 rounded-xl gap-1">
                <button
                  type="button"
                  disabled={!isHost || duelDisabled}
                  onClick={() =>
                    onUpdateRoomSettings({ mode: GAME_MODES.DUEL_SPRINT })
                  }
                  className={`py-2.5 rounded-lg flex items-center justify-center gap-1.5 text-xs font-black tracking-wide transition ${
                    isDuelSprint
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
                  onClick={() =>
                    onUpdateRoomSettings({ mode: GAME_MODES.DUEL_BLITZ })
                  }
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
                  onClick={() =>
                    onUpdateRoomSettings({ mode: GAME_MODES.ROYALE })
                  }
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
                Players (
                {maxPlayers != null
                  ? `${connectedPlayers.length}/${maxPlayers}`
                  : connectedPlayers.length}
                )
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
                      limits?.scoreToWin,
                      1,
                      " pts",
                      (v) => updateNumericSetting("scoreToWin", v)
                    )}
                  {settings.rounds !== null &&
                    renderSettingRow(
                      "Rounds",
                      settings.rounds,
                      limits?.rounds,
                      1,
                      "",
                      (v) => updateNumericSetting("rounds", v)
                    )}
                  {renderSettingRow(
                    "Min Answer Length",
                    settings.minAnswerLength,
                    limits?.minAnswerLength,
                    1,
                    " letters",
                    (v) => updateNumericSetting("minAnswerLength", v)
                  )}
                  {renderSettingRow(
                    "Countdown",
                    Math.round(settings.countdownMs / 1000),
                    msRangeToSeconds(limits?.countdownMs),
                    1,
                    "s",
                    (v) => updateNumericSetting("countdownMs", v * 1000)
                  )}
                  {settings.pickMs !== null &&
                    renderSettingRow(
                      "Pick",
                      Math.round(settings.pickMs / 1000),
                      msRangeToSeconds(limits?.pickMs),
                      1,
                      "s",
                      (v) => updateNumericSetting("pickMs", v * 1000)
                    )}
                  {renderSettingRow(
                    "Race",
                    Math.round(settings.raceMs / 1000),
                    msRangeToSeconds(limits?.raceMs),
                    5,
                    "s",
                    (v) => updateNumericSetting("raceMs", v * 1000)
                  )}
                  {renderSettingRow(
                    "Round Result",
                    Math.round(settings.roundResultMs / 1000),
                    msRangeToSeconds(limits?.roundResultMs),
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

  // --- HOME SCREEN (Room-first entry, secondary Quick Match) ---
  return (
    <div className="h-full flex items-start justify-center p-4 pt-16 md:pt-28">
      <div className="w-full max-w-md relative">
        <div className="absolute -top-10 right-4 flex items-center gap-2 text-slate-500/80">
          <Users size={16} />
          <span className="font-bold font-mono text-sm">{onlineCount}</span>
        </div>

        <div className="rounded-[2rem] border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 backdrop-blur px-6 py-8 shadow-2xl relative overflow-hidden transition-colors">
          <div className="text-center space-y-5 relative z-10">
            <div className="space-y-4">
              <h1 className="text-6xl md:text-7xl font-black italic tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-cyan-400 leading-none pb-2">
                TWOLET
              </h1>
              <input
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Your Name"
                aria-label="Your Name"
                className="w-full bg-white dark:bg-slate-800/70 border-2 border-slate-200 dark:border-slate-700 rounded-2xl p-4 text-center font-black text-lg focus:border-emerald-500 outline-none text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600 transition-colors"
              />
            </div>

            {/* Primary Hero: Create Room & Join by Code */}
            <div className="space-y-3">
              <button
                type="button"
                onClick={onCreate}
                className="w-full py-5 rounded-2xl font-black text-xl bg-emerald-500 hover:bg-emerald-400 text-white shadow-lg shadow-emerald-500/20 dark:shadow-emerald-900/30 transition active:scale-[0.99] flex items-center justify-center gap-2.5"
              >
                <Plus size={22} /> CREATE ROOM
              </button>

              <button
                type="button"
                onClick={createRoyaleRoom}
                className="w-full py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/60 text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/40 flex items-center justify-center gap-2 transition"
              >
                <Crown size={14} /> Create Royale Room
              </button>

              <div className="grid grid-cols-[1fr_auto] gap-2 pt-1">
                <input
                  value={inputCode}
                  onChange={(e) => setInputCode(e.target.value.toUpperCase())}
                  placeholder="ROOM CODE"
                  aria-label="Room code"
                  className="w-full bg-white dark:bg-slate-800/70 border-2 border-slate-200 dark:border-slate-700 rounded-2xl p-4 text-center font-mono text-xl uppercase focus:border-emerald-500 outline-none text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => onJoin(inputCode)}
                  disabled={!inputCode.trim()}
                  className="px-6 rounded-2xl font-black bg-slate-900 text-white dark:bg-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-40 disabled:bg-slate-200 disabled:dark:bg-slate-800 disabled:text-slate-400 transition"
                >
                  JOIN
                </button>
              </div>
            </div>

            {/* Subtle Divider */}
            <div className="flex items-center gap-3 pt-2">
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-slate-400 dark:text-slate-500">
                or
              </span>
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            </div>

            {/* Secondary Low-Profile: Quick Match (Duel Sprint only) */}
            <div className="pt-1">
              {isQueuing ? (
                <div className="rounded-xl border border-emerald-500/30 bg-slate-50 dark:bg-slate-800/40 px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-left">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    <div>
                      <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        Searching Duel Sprint...
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                        {formatTime(queueTime)}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onLeaveQueue();
                      setQueueStarted(false);
                      setQueueTime(0);
                    }}
                    className="text-[11px] font-bold uppercase tracking-wider text-slate-500 hover:text-red-500 dark:text-slate-400 dark:hover:text-red-400 transition"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onQueue();
                    setQueueTime(0);
                    setQueueStarted(true);
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800/60 px-4 py-3 flex items-center justify-between text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition"
                >
                  <span className="flex items-center gap-2 text-xs font-bold">
                    <Swords size={15} className="text-emerald-500/80" />
                    Quick Match · Duel Sprint
                  </span>
                  <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">
                    No Lobby · Fixed settings
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
