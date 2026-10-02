import { ReactNode } from "react";
import { cn } from "./utils/cn";

export function Panel({
  children,
  className,
  title,
  right,
  rivets = true,
}: {
  children?: ReactNode;
  className?: string;
  title?: ReactNode;
  right?: ReactNode;
  rivets?: boolean;
}) {
  return (
    <div className={cn("panel relative rounded-sm", className)}>
      {rivets && (
        <>
          <span className="rivet absolute top-1.5 left-1.5 h-1.5 w-1.5 rounded-full" />
          <span className="rivet absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full" />
          <span className="rivet absolute bottom-1.5 left-1.5 h-1.5 w-1.5 rounded-full" />
          <span className="rivet absolute bottom-1.5 right-1.5 h-1.5 w-1.5 rounded-full" />
        </>
      )}
      {title && (
        <div className="panel-h flex items-center justify-between px-4 py-2">
          <div className="font-display text-[11px] tracking-widest2 text-flare/90 uppercase engraved">
            {title}
          </div>
          {right && <div className="text-[10px] font-mono text-parch/50">{right}</div>}
        </div>
      )}
      {children}
    </div>
  );
}

export function Btn({
  children,
  onClick: onClickProp,
  disabled,
  tone = "iron",
  className,
  sub,
}: {
  children: ReactNode;
  onClick?: (e: React.MouseEvent) => void;
  disabled?: boolean;
  tone?: "iron" | "ember" | "ghost" | "danger";
  className?: string;
  sub?: string;
}) {
  const tones: Record<string, string> = {
    iron: "from-[#4a3423] to-[#1d130c] border-rust/60 text-parch hover:border-flare/70",
    ember:
      "from-[#8a3d12] to-[#3a1707] border-ember/60 text-flare hover:border-flare shadow-[0_0_22px_-6px_rgba(255,138,61,0.8)]",
    ghost: "from-transparent to-transparent border-parch/20 text-parch/70 hover:text-parch hover:border-parch/40",
    danger: "from-[#5a1a12] to-[#260905] border-blood/70 text-[#f0a08a] hover:border-[#ff8a6a]",
  };
  return (
    <button
      onClick={(e) => onClickProp?.(e)}
      disabled={disabled}
      className={cn(
        "group relative overflow-hidden rounded-sm border bg-gradient-to-b px-4 py-2 font-display text-[11px] tracking-widest2 uppercase transition-all duration-200 active:scale-[0.97]",
        tones[tone],
        disabled && "cursor-not-allowed opacity-35 saturate-0",
        className,
      )}
    >
      <span className="relative z-10 block leading-tight">{children}</span>
      {sub && <span className="relative z-10 mt-0.5 block font-body text-[10px] tracking-normal normal-case opacity-60">{sub}</span>}
      {!disabled && (
        <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/15 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
      )}
    </button>
  );
}

export function Meter({
  value,
  max = 100,
  colour = "#ff8a3d",
  height = 6,
  label,
  right,
  track = "rgba(0,0,0,0.55)",
}: {
  value: number;
  max?: number;
  colour?: string;
  height?: number;
  label?: string;
  right?: string;
  track?: string;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="w-full">
      {(label || right) && (
        <div className="mb-1 flex items-baseline justify-between">
          {label && <span className="font-display text-[9px] tracking-widest2 text-parch/55 uppercase">{label}</span>}
          {right && <span className="font-mono text-[10px] text-parch/80">{right}</span>}
        </div>
      )}
      <div className="relative w-full overflow-hidden rounded-full" style={{ height, background: track, boxShadow: "inset 0 1px 2px rgba(0,0,0,0.8)" }}>
        <div
          className="h-full rounded-full transition-[width] duration-500 ease-out"
          style={{
            width: `${pct}%`,
            background: `linear-gradient(90deg, ${colour}55, ${colour})`,
            boxShadow: `0 0 10px ${colour}90`,
          }}
        />
      </div>
    </div>
  );
}

export function StatRow({ label, value, max = 100, colour = "#e0b06a" }: { label: string; value: number; max?: number; colour?: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-24 shrink-0 font-display text-[9px] tracking-[0.18em] text-parch/55 uppercase">{label}</span>
      <div className="relative h-[7px] flex-1 overflow-hidden rounded-sm bg-black/60">
        <div
          className="h-full transition-[width] duration-700"
          style={{ width: `${Math.min(100, (value / max) * 100)}%`, background: `linear-gradient(90deg,${colour}44,${colour})`, boxShadow: `0 0 8px ${colour}66` }}
        />
        <div className="absolute inset-0 flex justify-between px-[1px] opacity-30">
          {Array.from({ length: 10 }).map((_, i) => (
            <span key={i} className="h-full w-px bg-black" />
          ))}
        </div>
      </div>
      <span className="w-8 shrink-0 text-right font-mono text-[11px] text-parch/90">{value}</span>
    </div>
  );
}

export function Divider({ label }: { label?: string }) {
  return (
    <div className="my-3 flex items-center gap-3">
      <span className="h-px flex-1 bg-gradient-to-r from-transparent to-rust/50" />
      {label && (
        <span className="font-display text-[9px] tracking-widest2 text-flare/60 uppercase engraved">{label}</span>
      )}
      <span className="h-px flex-1 bg-gradient-to-l from-transparent to-rust/50" />
    </div>
  );
}

export function GradePop({ text, colour }: { text: string; colour: string }) {
  return (
    <div
      className="pointer-events-none absolute left-1/2 top-1/2 z-30 -translate-x-1/2 -translate-y-1/2 font-display text-3xl font-black tracking-[0.2em] anim-pop"
      style={{ color: colour, textShadow: `0 0 26px ${colour}, 0 2px 0 #000` }}
    >
      {text}
    </div>
  );
}

export function Rune({ n }: { n: number }) {
  const glyphs = ["ᚠ", "ᚢ", "ᚦ", "ᚨ", "ᚱ", "ᚲ", "ᚷ", "ᚹ", "ᚺ", "ᚾ", "ᛁ", "ᛃ"];
  return <span className="text-flare/50">{glyphs[n % glyphs.length]}</span>;
}

export const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
