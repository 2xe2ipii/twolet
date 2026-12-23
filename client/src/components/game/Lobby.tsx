import {
  ChevronDown,
  ChevronUp,
  Copy,
  Crown,
  LogOut,
  Play,
  SlidersHorizontal,
  Swords,
  Users,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { GAME_MODES } from "../../types";
import {
  getRoomStartEligibility,
  isHostPlayer,
  isSelfPlayer,
} from "../../state/roomClient";
import type {
  GameMode,
  GameState,
  MatchSettings,
  SettingRange,
} from "../../types";
import twoletName from "../../assets/owlet/name.svg";
import { Owlet } from "../ui/Owlet";
import { OWLET_LINES } from "../../utils/owletPose";
import {
  FuseTimer,
  PaperCard,
  Ransom,
  Tape,
  TornBubble,
} from "../ui/CollagePrimitives";

interface Props {
  playerName: string;
  setPlayerName: (n: string) => void;
  state: GameState;
  soundButton: ReactNode;
  onCreate: (mode: GameMode) => void;
  nameBlocked: boolean;
  canCreate: boolean;
  onRequireName: () => boolean;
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

const MODE_OPTIONS: Array<{
  mode: GameMode;
  title: string;
  subtitle: string;
  players: string;
  bg: string;
  titleColor: string;
  subtitleColor: string;
  badgeClass: string;
}> = [
  {
    mode: GAME_MODES.DUEL_SPRINT,
    title: "Duel Sprint",
    subtitle: "First valid word wins the round. Race to the target score.",
    players: "2 players",
    bg: "bg-[#D63F3C]",
    titleColor: "text-white",
    subtitleColor: "text-white/95",
    badgeClass: "bg-[#FFFDF7] text-neutral-900 border border-neutral-900",
  },
  {
    mode: GAME_MODES.DUEL_BLITZ,
    title: "Duel Blitz",
    subtitle:
      "Shared word pool. Claim as many words as you can before time runs out.",
    players: "2 players",
    bg: "bg-[#1F6E90]",
    titleColor: "text-white",
    subtitleColor: "text-white/95",
    badgeClass: "bg-[#FFFDF7] text-neutral-900 border border-neutral-900",
  },
  {
    mode: GAME_MODES.ROYALE,
    title: "Royale",
    subtitle:
      "Everyone races at once. Points by finish order plus word length.",
    players: "2–10 players",
    bg: "bg-[#111]",
    titleColor: "text-[#FFE066]",
    subtitleColor: "text-[#FFFDF7]",
    badgeClass: "bg-[#FFE066] text-neutral-900 border border-neutral-900",
  },
];

export function Lobby({
  playerName,
  setPlayerName,
  state,
  soundButton,
  onCreate,
  nameBlocked,
  canCreate,
  onRequireName,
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
  const [queueTime, setQueueTime] = useState(0);
  const [offerNow, setOfferNow] = useState(() => Date.now());
  const [acceptedMatchId, setAcceptedMatchId] = useState<string | null>(null);
  const [showModePicker, setShowModePicker] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const modeDialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideModeRef = useRef(false);

  const hasAccepted = Boolean(
    state.pendingMatch && acceptedMatchId === state.pendingMatch.matchId
  );
  const isSearching = state.inQueue && !state.roomCode;

  useEffect(() => {
    const dialog = modeDialogRef.current;
    if (!dialog) return;
    if (showModePicker && !state.roomCode) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [showModePicker, state.roomCode]);

  useEffect(() => {
    if (!isSearching) return;
    const i = window.setInterval(() => setQueueTime((t) => t + 1), 1000);
    return () => clearInterval(i);
  }, [isSearching]);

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
      <div className="fixed inset-0 z-50 bg-neutral-950/60 flex items-center justify-center p-4">
        <PaperCard
          tilt={-1}
          className="w-full max-w-sm border-neutral-900 p-7 text-center space-y-6"
        >
          <Tape className="-top-3 left-6 rotate-[-14deg]" />
          <Tape className="-top-3 right-6 rotate-[16deg]" />

          <div className="space-y-2">
            <div className="text-[10px] font-black tracking-[0.25em] uppercase text-neutral-500 font-sans">
              Quick Match · Duel Sprint
            </div>
            <div>
              <Ransom text="MATCH OFFER" singleLine maxSize="1.75rem" />
            </div>
            <p className="text-neutral-600 text-xs font-bold tracking-widest uppercase font-sans">
              Accept to start Countdown
            </p>
          </div>

          <div className="flex items-center justify-center gap-3">
            <Owlet pose={hasAccepted ? "cheer" : "panic"} size={92} />
            <div className="text-6xl font-abril text-neutral-900 tabular-nums leading-none">
              {offerTimeLeft}s
            </div>
          </div>

          <FuseTimer ratio={offerProgress} urgent={offerTimeLeft <= 3} />

          {!hasAccepted ? (
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={onDecline}
                className="py-3.5 bg-[#F7B2BD] text-[#7a1030] font-black text-sm shadow-[3px_4px_0_rgba(0,0,0,.25)] active:translate-y-0.5 font-rubik-mono cursor-pointer"
              >
                DECLINE
              </button>
              <button
                type="button"
                onClick={() => {
                  if (state.pendingMatch)
                    setAcceptedMatchId(state.pendingMatch.matchId);
                  onAccept();
                }}
                className="py-3.5 bg-[#70C1B3] text-neutral-900 font-black text-sm shadow-[3px_4px_0_rgba(0,0,0,.25)] active:translate-y-0.5 font-rubik-mono cursor-pointer"
              >
                ACCEPT
              </button>
            </div>
          ) : (
            <div className="py-3.5 bg-[#FFE066] text-neutral-900 font-black tracking-widest font-sans shadow-[2px_3px_0_rgba(0,0,0,.2)] animate-pulse">
              WAITING FOR RIVAL...
            </div>
          )}
        </PaperCard>
      </div>
    );
  }

  // --- UNIFIED ROOM LOBBY ---
  if (state.roomCode) {
    const players = state.roomPlayers;
    const connectedPlayers = players.filter((p) => p.connected);
    const isRoyale = state.mode === GAME_MODES.ROYALE;
    const isBlitz = state.mode === GAME_MODES.DUEL_BLITZ;
    const isHost = isHostPlayer(state);
    const settings = state.matchSettings;
    const limits = state.settingsLimits;
    const minPlayers = settings?.minPlayers;
    const maxPlayers =
      settings?.maxPlayers ?? state.maxPlayersByMode?.[state.mode];
    const { canStart, disabledReason: startDisabledReason } =
      getRoomStartEligibility(connectedPlayers, minPlayers, maxPlayers);

    const me = players.find((p) => isSelfPlayer(state, p));
    const meReady = Boolean(me?.ready);

    const updateNumericSetting = (key: keyof MatchSettings, value: number) => {
      if (!Number.isFinite(value)) return;
      onUpdateRoomSettings({ settings: { [key]: value } });
    };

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
          <span className="font-bold uppercase tracking-wider text-neutral-700 font-sans">
            {label}
          </span>
          <span className="font-mono font-black tabular-nums bg-[#FFE066] px-1.5 py-0.5 text-neutral-900">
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
            className="w-full h-1.5 accent-[#F25F5C] cursor-pointer"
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

    const settingsSummary = settings
      ? [
          settings.scoreToWin !== null
            ? `${settings.scoreToWin} pts`
            : settings.rounds !== null
              ? `${settings.rounds} rounds`
              : null,
          `${settings.minAnswerLength}+ letters`,
          `${Math.round(settings.raceMs / 1000)}s race`,
        ]
          .filter(Boolean)
          .join(" · ")
      : "";

    return (
      <div className="min-h-full flex flex-col items-center gap-5 p-4 pb-10">
        <div className="w-full max-w-lg">{soundButton}</div>
        <PaperCard className="w-full max-w-lg border-neutral-900 px-5 sm:px-7 py-6 space-y-5 flex flex-col max-h-[88vh]">
          <Tape className="-top-3 left-8 rotate-[-12deg]" />
          <Tape className="-top-3 right-8 rotate-[15deg]" />

          {/* Header: Mode badge + Room Code + Copy/Leave */}
          <div className="shrink-0 flex items-center justify-between border-b-2 border-dashed border-neutral-900/20 pb-4 gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`p-2.5 border-2 border-neutral-900 shadow-[2px_3px_0_rgba(0,0,0,.2)] rotate-[-3deg] shrink-0 ${
                  isRoyale
                    ? "bg-[#111] text-[#FFE066]"
                    : isBlitz
                      ? "bg-[#247BA0] text-white"
                      : "bg-[#F25F5C] text-white"
                }`}
              >
                {isRoyale ? (
                  <Crown size={22} />
                ) : isBlitz ? (
                  <Zap size={22} />
                ) : (
                  <Swords size={22} />
                )}
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="text-[11px] font-black tracking-widest uppercase text-neutral-600 font-sans">
                  {isRoyale ? "Royale" : isBlitz ? "Duel Blitz" : "Duel Sprint"}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-black uppercase tracking-widest text-neutral-500">
                    CODE
                  </span>
                  <span className="bg-[#111] text-[#FFE066] px-2.5 py-0.5 text-xl sm:text-2xl font-black tracking-[0.25em] font-typewriter shadow-[2px_2px_0_rgba(0,0,0,.2)]">
                    {state.roomCode}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onCopy}
                aria-label="Copy room code"
                className="p-2.5 bg-[#FFE066] text-neutral-900 border-2 border-neutral-900 shadow-[2px_3px_0_rgba(0,0,0,.2)] active:translate-y-0.5 cursor-pointer"
              >
                <Copy size={18} />
              </button>
              <button
                type="button"
                onClick={onLeaveRoom}
                aria-label="Leave room"
                className="p-2.5 bg-[#F7B2BD] text-[#7a1030] border-2 border-neutral-900 shadow-[2px_3px_0_rgba(0,0,0,.2)] active:translate-y-0.5 cursor-pointer"
              >
                <LogOut size={18} />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto space-y-5 pr-1 custom-scrollbar">
            {/* Players */}
            <div className="space-y-2">
              <div className="text-[10px] font-black uppercase tracking-widest text-neutral-500 font-sans">
                Players (
                {maxPlayers != null
                  ? `${connectedPlayers.length}/${maxPlayers}`
                  : connectedPlayers.length}
                )
              </div>
              <div className="space-y-2">
                {players.map((p, idx) => {
                  const isMe = isSelfPlayer(state, p);
                  const playerIsHost =
                    p.isHost ||
                    Boolean(state.hostKey && p.key === state.hostKey);
                  return (
                    <div
                      key={p.key || p.id || p.name}
                      className={`flex items-center justify-between px-3.5 py-2.5 border-2 border-neutral-900 shadow-[2px_3px_0_rgba(0,0,0,.18)] ${
                        isMe ? "bg-[#FFE066]/45" : "bg-white"
                      }`}
                      style={{
                        transform: `rotate(${idx % 2 === 0 ? -0.4 : 0.4}deg)`,
                      }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-7 h-7 border-2 border-neutral-900 flex items-center justify-center text-xs font-black shrink-0 ${
                            playerIsHost
                              ? "bg-[#FFE066] text-neutral-900"
                              : "bg-[#D8C3A0] text-neutral-900"
                          }`}
                        >
                          {playerIsHost ? (
                            <Crown size={13} />
                          ) : (
                            p.name.charAt(0).toUpperCase()
                          )}
                        </div>
                        <span className="font-bold text-neutral-900 truncate font-typewriter">
                          {p.name} {isMe && "(YOU)"}
                        </span>
                        {playerIsHost && (
                          <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 bg-[#111] text-[#FFE066] shrink-0">
                            Host
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 border border-neutral-900/30 shrink-0 ${
                          !p.connected
                            ? "bg-neutral-200 text-neutral-500"
                            : p.inLobby === false
                              ? "bg-[#FFE066] text-neutral-900"
                              : p.ready
                                ? "bg-[#70C1B3] text-neutral-900"
                                : "bg-[#F7B2BD]/60 text-[#7a1030]"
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

            {/* Collapsible Match Settings (hidden by default; 3 core gameplay settings) */}
            {settings && (
              <div className="border-2 border-dashed border-neutral-900/30 bg-[#D8C3A0]/30">
                <button
                  type="button"
                  onClick={() => setShowSettings((open) => !open)}
                  aria-expanded={showSettings}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[#D8C3A0]/45 transition-colors"
                >
                  <span className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-neutral-800 font-sans whitespace-nowrap shrink-0">
                    <SlidersHorizontal size={14} />
                    Match Settings
                  </span>
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="text-[11px] font-bold text-neutral-600 font-sans truncate">
                      {settingsSummary}
                    </span>
                    {showSettings ? (
                      <ChevronUp
                        size={16}
                        className="shrink-0 text-neutral-700"
                      />
                    ) : (
                      <ChevronDown
                        size={16}
                        className="shrink-0 text-neutral-700"
                      />
                    )}
                  </span>
                </button>

                {showSettings && (
                  <div className="px-4 pb-4 pt-2 border-t-2 border-dashed border-neutral-900/20 space-y-3">
                    {!isHost && (
                      <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 font-sans">
                        Only the Host can change settings
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
                        "Min Length",
                        settings.minAnswerLength,
                        limits?.minAnswerLength,
                        1,
                        " letters",
                        (v) => updateNumericSetting("minAnswerLength", v)
                      )}
                      {renderSettingRow(
                        "Race Time",
                        Math.round(settings.raceMs / 1000),
                        msRangeToSeconds(limits?.raceMs),
                        5,
                        "s",
                        (v) => updateNumericSetting("raceMs", v * 1000)
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer actions */}
          <div className="shrink-0 pt-4 border-t-2 border-dashed border-neutral-900/20 space-y-3">
            <button
              type="button"
              onClick={onReady}
              className={`w-full py-2.5 border-2 border-neutral-900 font-black text-sm uppercase tracking-wider shadow-[3px_3px_0_rgba(0,0,0,.2)] active:translate-y-0.5 cursor-pointer font-typewriter ${
                meReady
                  ? "bg-neutral-200 text-neutral-700"
                  : "bg-[#70C1B3] text-neutral-900"
              }`}
            >
              {meReady ? "Cancel Ready" : "Mark Ready ✓"}
            </button>

            {isHost ? (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={onStartMatch}
                  disabled={!canStart}
                  className={`w-full py-4 border-2 border-neutral-900 font-black text-xl shadow-[4px_5px_0_rgba(0,0,0,.28)] flex items-center justify-center gap-2 font-bungee ${
                    !canStart
                      ? "bg-neutral-200 text-neutral-400 cursor-not-allowed shadow-none"
                      : isRoyale
                        ? "bg-[#111] text-[#FFE066] active:translate-y-0.5 cursor-pointer"
                        : isBlitz
                          ? "bg-[#247BA0] text-white active:translate-y-0.5 cursor-pointer"
                          : "bg-[#F25F5C] text-white active:translate-y-0.5 cursor-pointer"
                  }`}
                >
                  <Play size={20} fill="currentColor" /> START MATCH
                </button>
                {!canStart && startDisabledReason && (
                  <p className="text-center text-xs font-bold text-neutral-600 font-sans">
                    {startDisabledReason}
                  </p>
                )}
              </div>
            ) : (
              <div className="text-center text-neutral-600 font-bold uppercase tracking-widest text-xs py-2 font-sans">
                {startDisabledReason || "Waiting for Host to start..."}
              </div>
            )}
          </div>
        </PaperCard>
      </div>
    );
  }

  const isOutsideModeDialog = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = modeDialogRef.current;
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  };

  // --- HOME SCREEN ---
  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col items-center gap-5 px-5 pb-14 pt-5 relative">
      {/* Top utility row */}
      <div className="flex w-full items-center justify-between">
        {soundButton}
        <div className="rotate-[2deg] bg-[#FFFDF7] border-2 border-neutral-900 px-3 py-1 shadow-[2px_3px_0_rgba(0,0,0,.2)] flex items-center gap-1.5 text-neutral-900">
          <span className="h-2 w-2 rounded-full bg-[#70C1B3] border border-neutral-900" />
          <Users size={13} />
          <span className="font-bold font-sans text-xs tabular-nums">
            {state.onlineCount} online
          </span>
        </div>
      </div>

      {/* Cut-out title */}
      <div className="relative w-full pt-1 text-center">
        <h1>
          <img src={twoletName} alt="Twolet" className="mx-auto w-72" />
        </h1>
      </div>

      {/* Owlet + attached speech bubble */}
      <div className="flex items-center justify-center">
        <Owlet pose={isSearching ? "panic" : "smug"} size={128} />
        <div className="-ml-3 -mt-6 max-w-[165px]">
          <TornBubble
            tail="left"
            tilt={-2}
            text={isSearching ? "Finding a worthy rival..." : OWLET_LINES.smug}
          />
        </div>
      </div>

      {/* Organized Play Card: Name + Create Room + Join by Code */}
      <PaperCard className="w-full border-neutral-900 p-5 space-y-4">
        <Tape className="-top-3 left-6 rotate-[-12deg]" />
        <Tape className="-top-3 right-6 rotate-[14deg]" />

        {/* Name input */}
        <label className="block">
          <span className="mb-1.5 block text-[11px] font-black uppercase tracking-widest text-neutral-600 font-sans">
            Your Name
          </span>
          <input
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value.slice(0, 16))}
            placeholder="TYPE IT"
            aria-label="Your Name"
            aria-invalid={nameBlocked}
            aria-describedby={nameBlocked ? "name-blocked" : undefined}
            className="w-full bg-neutral-900 px-4 py-3 text-lg font-black uppercase tracking-[0.2em] text-white placeholder:text-neutral-500 outline-none shadow-[3px_3px_0_rgba(0,0,0,.22)] font-rubik-mono"
            style={{ textShadow: "0 1px 0 #555" }}
          />
          {nameBlocked && (
            <span
              id="name-blocked"
              role="alert"
              className="mt-2 inline-block bg-[#F7B2BD] text-[#7a1030] px-2.5 py-1 text-sm font-black font-sans"
            >
              Pick another name
            </span>
          )}
        </label>

        {/* Primary CTA: Create Room (opens mode picker) */}
        <button
          type="button"
          onClick={() => {
            if (!canCreate) {
              onRequireName();
              return;
            }
            setShowModePicker(true);
          }}
          className="w-full bg-[#F25F5C] border-2 border-neutral-900 py-3.5 text-white shadow-[4px_4px_0_rgba(0,0,0,.28)] active:translate-y-0.5 transition-transform cursor-pointer"
        >
          <span className="text-2xl font-abril block leading-tight">
            Create Room
          </span>
          <span className="block text-[11px] font-bold uppercase tracking-widest opacity-90 mt-0.5">
            pick a mode · get a code
          </span>
        </button>

        {/* Compact divider inside card */}
        <div className="flex items-center gap-2.5">
          <div className="h-px flex-1 border-b-2 border-dashed border-neutral-900/20" />
          <span className="text-[10px] font-black uppercase tracking-[0.2em] text-neutral-500 font-sans">
            or join by code
          </span>
          <div className="h-px flex-1 border-b-2 border-dashed border-neutral-900/20" />
        </div>

        {/* Paired Join by Code row */}
        <div className="flex gap-2">
          <input
            value={inputCode}
            onChange={(e) =>
              setInputCode(e.target.value.toUpperCase().slice(0, 6))
            }
            placeholder="CODE"
            aria-label="Room code"
            className="min-w-0 flex-1 bg-white border-2 border-neutral-900 px-3 py-2.5 text-center text-xl font-black tracking-[0.3em] uppercase outline-none shadow-[2px_3px_0_rgba(0,0,0,.18)] font-typewriter placeholder:text-neutral-400"
          />
          <button
            type="button"
            onClick={() => inputCode.trim() && onJoin(inputCode.trim())}
            disabled={!inputCode.trim()}
            className="bg-[#FFE066] text-neutral-900 border-2 border-neutral-900 px-5 font-black shadow-[2px_3px_0_rgba(0,0,0,.22)] active:translate-y-0.5 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed font-rubik-mono"
          >
            JOIN
          </button>
        </div>
      </PaperCard>

      {/* Secondary Low-Profile: Quick Match (Duel Sprint only) */}
      <div className="w-full">
        {isSearching ? (
          <div className="bg-[#FFFDF7] border-2 border-neutral-900 px-4 py-3 shadow-[3px_4px_0_rgba(0,0,0,.2)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-left">
              <span className="w-2.5 h-2.5 bg-[#F25F5C] animate-pulse shrink-0" />
              <div>
                <div className="text-xs font-black text-neutral-900 font-sans uppercase">
                  Searching Duel Sprint...
                </div>
                <div className="text-[11px] font-mono text-neutral-600 tabular-nums">
                  {formatTime(queueTime)}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onLeaveQueue();
              }}
              className="px-2.5 py-1 bg-[#F7B2BD] text-[#7a1030] text-[11px] font-black uppercase tracking-wider cursor-pointer"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (!canCreate) {
                onRequireName();
                return;
              }
              onQueue();
              setQueueTime(0);
            }}
            className="w-full border-2 border-dashed border-neutral-900/35 bg-[#FFFDF7]/65 hover:bg-[#FFFDF7] px-4 py-2.5 flex items-center justify-between text-neutral-800 shadow-[2px_3px_0_rgba(0,0,0,.1)] transition cursor-pointer"
          >
            <span className="flex items-center gap-2 text-xs font-black font-sans">
              <Swords size={14} className="text-[#247BA0]" />
              Quick Match · Duel Sprint
            </span>
            <span className="text-[10px] font-bold text-neutral-600 uppercase tracking-wider whitespace-nowrap shrink-0">
              Solo queue
            </span>
          </button>
        )}
      </div>

      {/* Mode Picker Modal (Create Room -> Choose Mode -> Enter Room) */}
      <dialog
        ref={modeDialogRef}
        aria-labelledby="pick-mode-title"
        onClose={() => {
          if (modeDialogRef.current) modeDialogRef.current.returnValue = "";
          setShowModePicker(false);
        }}
        onPointerDown={(e) => {
          pressedOutsideModeRef.current = isOutsideModeDialog(e);
        }}
        onPointerUp={(e) => {
          if (pressedOutsideModeRef.current && isOutsideModeDialog(e)) {
            modeDialogRef.current?.close();
          }
          pressedOutsideModeRef.current = false;
        }}
        onClick={(e) => e.stopPropagation()}
        className="collage-dialog max-w-md"
      >
        <div className="relative bg-[#FFFDF7] border-2 border-neutral-900 shadow-[5px_6px_0_rgba(0,0,0,.35)] p-6 space-y-5">
          <Tape className="-top-3 left-8 rotate-[-12deg]" />
          <Tape className="-top-3 right-8 rotate-[14deg]" />

          <div className="flex items-center justify-between border-b-2 border-dashed border-neutral-900/20 pb-3">
            <h1
              id="pick-mode-title"
              className="text-xl font-black uppercase tracking-wider text-neutral-900 font-bungee"
            >
              Choose a Mode
            </h1>
            <button
              type="button"
              autoFocus
              onClick={() => modeDialogRef.current?.close()}
              aria-label="Close mode picker"
              className="p-1.5 bg-[#111] text-[#FFE066] shadow-[2px_2px_0_rgba(0,0,0,.25)] cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          <div className="space-y-3">
            {MODE_OPTIONS.map((opt) => (
              <button
                key={opt.mode}
                type="button"
                onClick={() => {
                  setShowModePicker(false);
                  onCreate(opt.mode);
                }}
                className={`w-full text-left p-4 border-2 border-neutral-900 shadow-[3px_4px_0_rgba(0,0,0,.25)] active:translate-y-0.5 hover:-translate-y-0.5 transition-transform cursor-pointer ${opt.bg}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-xl font-abril tracking-wide flex items-center gap-2 ${opt.titleColor}`}
                  >
                    {opt.mode === GAME_MODES.ROYALE ? (
                      <Crown size={18} aria-hidden="true" />
                    ) : opt.mode === GAME_MODES.DUEL_BLITZ ? (
                      <Zap size={18} aria-hidden="true" />
                    ) : (
                      <Swords size={18} aria-hidden="true" />
                    )}
                    {opt.title}
                  </span>
                  <span
                    className={`text-[11px] font-extrabold uppercase tracking-wider px-2 py-0.5 font-sans whitespace-nowrap shrink-0 ${opt.badgeClass}`}
                  >
                    {opt.players}
                  </span>
                </div>
                <p
                  className={`mt-1.5 text-sm font-medium font-sans leading-snug ${opt.subtitleColor}`}
                >
                  {opt.subtitle}
                </p>
              </button>
            ))}
          </div>
        </div>
      </dialog>
    </div>
  );
}
