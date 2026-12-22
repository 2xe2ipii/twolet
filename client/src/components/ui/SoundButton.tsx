import { Volume2, VolumeX } from "lucide-react";

export function SoundButton({
  muted,
  onOpen,
}: {
  muted: boolean;
  onOpen: () => void;
}) {
  const Icon = muted ? VolumeX : Volume2;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      className="p-2.5 bg-[#FFFDF7] text-neutral-900 border-2 border-neutral-900 shadow-[2px_3px_0_rgba(0,0,0,.25)] hover:-translate-y-0.5 active:translate-y-0.5 transition-transform cursor-pointer"
      aria-label="Sound settings"
      title="Sound settings"
    >
      <Icon size={18} aria-hidden="true" />
    </button>
  );
}
