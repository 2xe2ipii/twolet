import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { Tape } from "./CollagePrimitives";

interface Props {
  sfxMuted: boolean;
  setSfxMuted: (v: boolean) => void;
  musicMuted: boolean;
  setMusicMuted: (v: boolean) => void;
  sfxVol: number;
  setSfxVol: (v: number) => void;
  musicVol: number;
  setMusicVol: (v: number) => void;
  onClose: () => void;
}

export function SoundPanel({ onClose, ...p }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
  }, []);

  const isOutside = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="sound-panel-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = "";
        onClose();
      }}
      onPointerDown={(e) => {
        pressedOutsideRef.current = isOutside(e);
      }}
      onPointerUp={(e) => {
        if (pressedOutsideRef.current && isOutside(e)) {
          dialogRef.current?.close();
        }
        pressedOutsideRef.current = false;
      }}
      onClick={(e) => e.stopPropagation()}
      className="collage-dialog w-full max-w-md"
    >
      <div className="relative bg-[#FFFDF7] border-2 border-neutral-900 shadow-[5px_6px_0_rgba(0,0,0,.35)] p-6 text-neutral-900 rotate-[0.8deg]">
        <Tape className="-top-3 left-6 rotate-[-12deg]" />
        <Tape className="-top-3 right-6 rotate-[14deg]" />

        <div className="flex items-center justify-between mb-5 border-b-2 border-dashed border-neutral-900/20 pb-3">
          <h1
            id="sound-panel-title"
            className="text-xl font-black tracking-wider uppercase font-bungee"
          >
            SOUND
          </h1>
          <button
            type="button"
            autoFocus
            onClick={() => dialogRef.current?.close()}
            aria-label="Close sound settings"
            className="p-1.5 bg-[#111] text-[#FFE066] shadow-[2px_2px_0_rgba(0,0,0,.25)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-6">
          <VolumeControl
            label="Music"
            muted={p.musicMuted}
            vol={p.musicVol}
            onToggle={() => p.setMusicMuted(!p.musicMuted)}
            onChange={p.setMusicVol}
          />
          <VolumeControl
            label="SFX"
            muted={p.sfxMuted}
            vol={p.sfxVol}
            onToggle={() => p.setSfxMuted(!p.sfxMuted)}
            onChange={p.setSfxVol}
          />
        </div>
      </div>
    </dialog>
  );
}

interface VolumeControlProps {
  label: string;
  muted: boolean;
  vol: number;
  onToggle: () => void;
  onChange: (v: number) => void;
}

function VolumeControl({
  label,
  muted,
  vol,
  onToggle,
  onChange,
}: VolumeControlProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="font-bold text-neutral-900 font-typewriter uppercase tracking-wider">
          {label}
        </div>
        <button
          type="button"
          onClick={onToggle}
          className={`px-3 py-1 border-2 border-neutral-900 text-xs font-black tracking-widest shadow-[2px_2px_0_rgba(0,0,0,.2)] cursor-pointer font-rubik-mono ${
            muted
              ? "bg-[#F7B2BD] text-[#7a1030]"
              : "bg-[#70C1B3] text-neutral-900"
          }`}
        >
          {muted ? "OFF" : "ON"}
        </button>
      </div>
      <input
        type="range"
        aria-label={`${label} volume`}
        min={0}
        max={1}
        step={0.01}
        value={vol}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full accent-[#F25F5C] cursor-pointer"
      />
    </div>
  );
}
