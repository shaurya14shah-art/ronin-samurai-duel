import { useId } from "react";
import { Archetype, GUARDS, GRIPS, POMMELS } from "./data";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export interface Geom {
  top: string;
  bot: string;
  area: string;
  edge: string;
  hamon: string;
  fuller: string;
  tipX: number;
  minY: number;
  maxY: number;
  height: number;
}

function taperK(a: Archetype, t: number) {
  switch (a.tip) {
    case "kissaki":
      return 1 - 0.4 * Math.pow(t, 1.5);
    case "spear":
      return 1 - 0.9 * Math.pow(t, 1.35);
    case "clip":
      return 1 - 0.28 * Math.pow(t, 1.1) - 0.3 * Math.pow(t, 3);
    case "beard":
      return 0.28 + 0.72 * Math.pow(t, 0.8);
    case "hammer":
      return 0.5 + 0.5 * Math.pow(t, 0.5);
    default:
      return 1 - 0.52 * Math.pow(t, 1.3);
  }
}

/**
 * Builds the parametric outline of a blade (or head) in local cm coordinates,
 * x: 0 = guard/eye, bladeLen = point.  y: centred on 0, curvature applied.
 */
export function bladeGeom(a: Archetype, profile: number[] = [], c = 1): Geom {
  const N = 64;
  const L = a.bladeLen;
  const profAt = (t: number) =>
    profile.length ? profile[clamp(Math.floor(t * profile.length), 0, profile.length - 1)] : 1;

  const top: string[] = [];
  const bot: string[] = [];
  let minY = 999;
  let maxY = -999;

  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const p = profAt(t);
    let hw = (a.width / 2) * taperK(a, t) * (a.edge === "single" ? c : 1) * p;
    if (a.edge === "double") hw *= 0.94;
    if (a.tip === "axe" || a.tip === "hammer") hw = (a.width / 2) * taperK(a, t) * (0.55 + 0.45 * p);
    const yc = -a.sori * Math.pow(t, 1.7);
    if (a.family === "sword" && t > 0.93) {
      const f = (1 - t) / 0.07;
      hw *= clamp(f, 0, 1) ** (a.tip === "kissaki" ? 0.7 : 0.9);
    }
    const spineW = a.edge === "single" ? hw * 0.86 : hw * 0.92;
    top.push(`${i === 0 ? "M" : "L"}${(t * L).toFixed(2)},${(yc - spineW).toFixed(2)}`);
    bot.push(`L${(t * L).toFixed(2)},${(yc + hw).toFixed(2)}`);
    minY = Math.min(minY, yc - spineW, yc + hw);
    maxY = Math.max(maxY, yc - spineW, yc + hw);
  }
  const area = `${top.join(" ")} ${bot.join(" ")} Z`;
  const topPath = top.join(" ");
  const botPath = `M${top[0].slice(1).split(",")[0]},${top[0].slice(1).split(",")[1]} ${bot.join(" ")}`;

  // hamon — wavy temper line running parallel to the edge
  let hamon = "";
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const p = profAt(t);
    let hw = (a.width / 2) * taperK(a, t) * p;
    if (t > 0.93) hw *= clamp((1 - t) / 0.07, 0, 1) ** 0.8;
    const yc = -a.sori * Math.pow(t, 1.7);
    const y = yc + hw * (0.18 + 0.3 * Math.sin(t * 34 + 1.2) * Math.sin(t * 11));
    hamon += `${i === 0 ? "M" : "L"}${(t * L).toFixed(2)},${y.toFixed(2)}`;
  }

  // fuller groove
  let fuller = "";
  if (a.fuller) {
    const pts: string[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = 0.06 + (i / 24) * 0.78;
      let hw = (a.width / 2) * taperK(a, t) * profAt(t);
      if (t > 0.93) hw *= clamp((1 - t) / 0.07, 0, 1) ** 0.8;
      const yc = -a.sori * Math.pow(t, 1.7);
      pts.push(`${i === 0 ? "M" : "L"}${(t * L).toFixed(2)},${(yc - hw * 0.12).toFixed(2)}`);
    }
    fuller = pts.join(" ");
  }

  return {
    top: topPath,
    bot: botPath,
    area,
    edge: botPath,
    hamon,
    fuller,
    tipX: L,
    minY,
    maxY,
    height: maxY - minY,
  };
}

interface Props {
  arch: Archetype;
  profile?: number[];
  colour?: string;
  hot?: number;
  parts?: { guard: string; grip: string; pommel: string } | null;
  guardColour?: string;
  guardAccent?: string;
  gripColour?: string;
  gripAccent?: string;
  pommelColour?: string;
  balance?: number;
  hamon?: number;
  polish?: number;
  flip?: boolean;
  className?: string;
  showBalance?: boolean;
  steelOnly?: boolean;
  engraving?: string;
  ghost?: boolean;
  ghostColour?: string;
}

export default function WeaponRender({
  arch,
  profile = [],
  colour = "#b9bcc0",
  hot = 0,
  parts = null,
  guardColour = "#3a352f",
  guardAccent = "#c8a05a",
  gripColour = "#1d1a17",
  gripAccent = "#c2a05a",
  pommelColour = "#2a2320",
  balance = 0.5,
  hamon = 0.6,
  polish = 0.6,
  flip = false,
  className = "",
  showBalance = false,
  steelOnly = false,
  engraving = "",
  ghost = false,
  ghostColour = "#ffb45c",
}: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const g = bladeGeom(arch, profile);
  const total = arch.reach;
  const handle = steelOnly ? 0 : total - arch.bladeLen;
  const pad = steelOnly ? 6 : handle + 8;
  const sori = arch.sori;
  const h = Math.max(g.height + sori + pad * 2, 22);
  const w = total + pad * 2;
  const midY = h / 2 + sori / 2;
  const off = `translate(${pad},${midY})`;

  const gripLen = handle * 0.68;
  const pommelLen = handle - gripLen;
  const gripW = Math.max(2.1, arch.width * 0.62);

  const glow = clamp(hot, 0, 1);

  if (ghost)
    return (
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className={className}
        style={{ overflow: "visible", transform: flip ? "scaleX(-1)" : undefined }}
      >
        <g transform={off}>
          <path
            d={g.area}
            fill="none"
            stroke={ghostColour}
            strokeWidth={0.26}
            strokeDasharray="1.3 1"
            opacity="0.85"
          />
          <path d={g.hamon} fill="none" stroke={ghostColour} strokeWidth={0.14} opacity="0.4" />
        </g>
      </svg>
    );

  return (
    <svg
      viewBox={`${-pad} 0 ${w} ${h}`}
      className={className}
      style={{ overflow: "visible", transform: flip ? "scaleX(-1)" : undefined }}
    >
      <defs>
        <linearGradient id={`steel${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#20242a" />
          <stop offset="26%" stopColor={colour} stopOpacity="0.85" />
          <stop offset="58%" stopColor="#f2f6fa" stopOpacity={0.35 + polish * 0.5} />
          <stop offset="82%" stopColor={colour} stopOpacity="0.95" />
          <stop offset="100%" stopColor="#12151a" />
        </linearGradient>
        <linearGradient id={`hot${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2b0d02" />
          <stop offset="35%" stopColor="#c33c05" />
          <stop offset="70%" stopColor="#ffb03a" />
          <stop offset="100%" stopColor="#fff2c4" />
        </linearGradient>
        <linearGradient id={`sheen${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#fff" stopOpacity="0" />
          <stop offset="45%" stopColor="#fff" stopOpacity="0.85" />
          <stop offset="55%" stopColor="#fff" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`grip${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#000" stopOpacity="0.55" />
          <stop offset="45%" stopColor="#fff" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.6" />
        </linearGradient>
        <filter id={`blur${uid}`} x="-30%" y="-160%" width="160%" height="420%">
          <feGaussianBlur stdDeviation="1.1" />
        </filter>
        <filter id={`glowf${uid}`} x="-50%" y="-300%" width="200%" height="700%">
          <feGaussianBlur stdDeviation="3.4" />
        </filter>
        <clipPath id={`clip${uid}`}>
          <path d={g.area} transform={off} />
        </clipPath>
      </defs>

      {/* ground shadow */}
      <ellipse
        cx={w / 2}
        cy={h - 1}
        rx={total * 0.42}
        ry={2.4}
        fill="#000"
        opacity="0.5"
        filter={`url(#blur${uid})`}
      />

      <g transform={off}>
        {/* ------- grip / hilt (behind the guard) ------- */}
        {!steelOnly && handle > 0 && (
          <g>
            {(() => {
              const gx = -gripLen;
              const rh = gripW / 2;
              return (
                <>
                  <rect
                    x={gx}
                    y={-rh}
                    width={gripLen}
                    height={rh * 2}
                    rx={rh * 0.45}
                    fill={gripColour}
                  />
                  <rect
                    x={gx}
                    y={-rh}
                    width={gripLen}
                    height={rh * 2}
                    rx={rh * 0.45}
                    fill={`url(#grip${uid})`}
                  />
                  {(() => {
                    const marks: React.ReactNode[] = [];
                    const shape = parts ? GRIPS.find((p) => p.id === parts.grip)?.shape ?? "leather" : "leather";
                    const step = shape === "ito" ? 2.1 : shape === "wire" ? 1.1 : 1.5;
                    const n = Math.max(2, Math.floor(gripLen / step));
                    for (let i = 0; i < n; i++) {
                      const x = gx + 0.5 + i * step;
                      if (shape === "ito")
                        marks.push(
                          <path
                            key={i}
                            d={`M${x},${-rh} L${x + step * 0.72},${rh} M${x + step * 0.72},${-rh} L${x},${rh}`}
                            stroke={gripAccent}
                            strokeWidth={0.42}
                            opacity={0.85}
                          />,
                        );
                      else if (shape === "wire")
                        marks.push(
                          <path
                            key={i}
                            d={`M${x},${-rh} L${x + step * 0.5},${rh} M${x + step * 0.5},${-rh} L${x},${rh}`}
                            stroke={gripAccent}
                            strokeWidth={0.22}
                            opacity={0.9}
                          />,
                        );
                      else if (shape === "bone")
                        marks.push(
                          <circle key={i} cx={x} cy={0} r={0.28} fill={gripAccent} opacity={0.35} />,
                        );
                      else
                        marks.push(
                          <line key={i} x1={x} y1={-rh} x2={x} y2={rh} stroke={gripAccent} strokeWidth={shape === "cord" ? 0.34 : 0.24} opacity={0.65} />,
                        );
                    }
                    return marks;
                  })()}
                </>
              );
            })()}

            {/* pommel */}
            {(() => {
              const px = -handle;
              const pr = Math.max(1.8, arch.width * 0.55);
              const c = pommelColour;
              const shape = parts ? POMMELS.find((p) => p.id === parts.pommel)?.shape ?? "disc" : "cap";
              const cx = px + pommelLen * 0.45;
              if (shape === "kashira" || shape === "cap")
                return (
                  <g>
                    <rect x={px} y={-gripW / 2} width={pommelLen} height={gripW} rx={0.7} fill={c} />
                    <rect x={px} y={-gripW / 2} width={pommelLen} height={gripW} rx={0.7} fill={`url(#grip${uid})`} />
                  </g>
                );
              if (shape === "wheel")
                return (
                  <g>
                    {[0, 45, 90, 135].map((r) => (
                      <line
                        key={r}
                        x1={cx - Math.cos((r * Math.PI) / 180) * pr}
                        y1={-Math.sin((r * Math.PI) / 180) * pr}
                        x2={cx + Math.cos((r * Math.PI) / 180) * pr}
                        y2={Math.sin((r * Math.PI) / 180) * pr}
                        stroke={c}
                        strokeWidth={0.7}
                      />
                    ))}
                    <circle cx={cx} cy={0} r={pr} fill="none" stroke={c} strokeWidth={1.5} />
                  </g>
                );
              if (shape === "crown")
                return (
                  <g>
                    <path
                      d={`M${px},${pr} L${px + pommelLen * 0.3},${-pr} L${cx},${pr * 0.2} L${px + pommelLen},${-pr} L${px + pommelLen},${pr} Z`}
                      fill={c}
                    />
                    <circle cx={cx} cy={pr * 0.35} r={0.6} fill="#fff" opacity="0.35" />
                  </g>
                );
              if (shape === "spike")
                return (
                  <g>
                    <path d={`M${px + pommelLen},0 L${px},${-pr} L${px + pommelLen * 0.45},${0} L${px},${pr} Z`} fill={c} />
                    <path d={`M${px + pommelLen},0 L${px},${-pr} L${px + pommelLen * 0.45},${0} Z`} fill="#fff" opacity="0.14" />
                  </g>
                );
              if (shape === "ring")
                return <circle cx={cx} cy={0} r={pr * 0.85} fill="none" stroke={c} strokeWidth={0.9} />;
              return (
                <g>
                  <circle cx={cx} cy={0} r={pr} fill={c} />
                  <circle cx={cx} cy={0} r={pr * 0.5} fill="none" stroke="#000" strokeOpacity="0.45" strokeWidth="0.5" />
                  <circle cx={cx - pr * 0.25} cy={-pr * 0.3} r={pr * 0.32} fill="#fff" opacity="0.18" />
                </g>
              );
            })()}

            {/* guard */}
            {(() => {
              const c = guardColour;
              const acc = guardAccent;
              const ry = Math.max(2.6, arch.width * 1.35);
              if (arch.family !== "sword")
                return (
                  <g>
                    <rect x={-2.6} y={-gripW * 0.62} width={2.6} height={gripW * 1.24} fill={c} />
                    <rect x={-2.6} y={-gripW * 0.62} width={2.6} height={gripW * 1.24} fill={`url(#grip${uid})`} />
                    <rect x={-2.2} y={-gripW * 0.5} width={0.6} height={gripW} fill={acc} opacity="0.35" />
                    <rect x={-3.4} y={-gripW * 0.34} width={1} height={gripW * 0.68} fill={c} opacity="0.8" />
                  </g>
                );
              const shape = parts ? GUARDS.find((p) => p.id === parts.guard)?.shape ?? "cross" : "cross";
              const shade = <rect x={-ry} y={-ry} width={ry * 2} height={ry * 2} fill={`url(#grip${uid})`} />;
              switch (shape) {
                case "disc":
                case "tsuba":
                  return (
                    <g>
                      <ellipse cx={0} cy={0} rx={0.95} ry={ry} fill={c} />
                      <ellipse cx={0} cy={0} rx={0.95} ry={ry} fill={`url(#grip${uid})`} />
                      <ellipse cx={0} cy={0} rx={0.5} ry={ry * 0.7} fill="none" stroke={acc} strokeOpacity="0.5" strokeWidth="0.3" />
                    </g>
                  );
                case "none":
                  return <rect x={-0.4} y={-gripW / 1.6} width={0.9} height={gripW / 0.8} fill={c} opacity="0.7" />;
                case "bar":
                  return (
                    <g>
                      <rect x={-0.5} y={-ry * 0.7} width={1.3} height={ry * 1.4} rx={0.5} fill={c} />
                      <rect x={-ry * 0.75} y={-0.45} width={ry * 1.5} height={0.9} rx={0.45} fill={c} />
                      {shade}
                    </g>
                  );
                case "shell":
                  return (
                    <g>
                      <path d={`M0,${-gripW / 2} a${ry * 0.55},${ry * 0.55} 0 0 1 0,${gripW} Z`} fill={c} />
                      <ellipse cx={-ry * 0.35} cy={0} rx={ry * 0.42} ry={ry * 0.6} fill={c} />
                      <ellipse cx={-ry * 0.35} cy={0} rx={ry * 0.42} ry={ry * 0.6} fill={`url(#grip${uid})`} />
                      <ellipse cx={-ry * 0.35} cy={0} rx={ry * 0.28} ry={ry * 0.42} fill="none" stroke={acc} strokeOpacity="0.55" strokeWidth="0.3" />
                    </g>
                  );
                case "swept":
                  return (
                    <g>
                      <rect x={-0.5} y={-ry} width={1.3} height={ry * 2} rx={0.5} fill={c} />
                      <path
                        d={`M0,${-ry} C${-ry * 1.3},${-ry * 0.9} ${-ry * 1.3},${-ry * 0.2} ${-gripLen * 0.45},${-ry * 0.1}`}
                        fill="none"
                        stroke={c}
                        strokeWidth={0.75}
                      />
                      <path
                        d={`M0,${ry} C${-ry * 1.3},${ry * 0.9} ${-ry * 1.3},${ry * 0.2} ${-gripLen * 0.45},${ry * 0.1}`}
                        fill="none"
                        stroke={c}
                        strokeWidth={0.75}
                      />
                      <circle cx={-ry * 0.62} cy={0} r={ry * 0.32} fill="none" stroke={acc} strokeOpacity="0.7" strokeWidth="0.35" />
                      {shade}
                    </g>
                  );
                default:
                  return (
                    <g>
                      <rect x={-0.5} y={-ry} width={1.4} height={ry * 2} rx={0.6} fill={c} />
                      <rect x={-ry * 0.95} y={-0.55} width={ry * 1.9} height={1.1} rx={0.55} fill={c} />
                      <rect x={-ry * 0.95} y={-0.62} width={ry * 1.9} height={0.3} rx={0.15} fill={acc} opacity="0.5" />
                      {shade}
                    </g>
                  );
              }
            })()}
          </g>
        )}

        {/* ------- the steel ------- */}
        <g>
          <path d={g.area} fill={`url(#steel${uid})`} stroke="#0b0d10" strokeWidth={0.22} />
          {g.fuller && (
            <path
              d={g.fuller}
              fill="none"
              stroke="#000"
              strokeOpacity="0.45"
              strokeWidth={Math.max(0.7, arch.width * 0.22)}
              strokeLinecap="round"
            />
          )}
          {/* edge highlight */}
          <path d={g.edge} fill="none" stroke="#fff" strokeOpacity={0.28 + polish * 0.45} strokeWidth={0.34} />
          {/* hamon */}
          {hamon > 0.05 && (
            <g clipPath={`url(#clip${uid})`}>
              <path
                d={g.hamon}
                fill="none"
                stroke="#dfe9f2"
                strokeOpacity={0.16 + hamon * 0.4}
                strokeWidth={Math.max(0.8, arch.width * 0.42)}
                filter={`url(#blur${uid})`}
              />
              <path d={g.hamon} fill="none" stroke="#ffffff" strokeOpacity={0.12 + hamon * 0.3} strokeWidth={0.3} />
            </g>
          )}
          {engraving && (
            <text
              x={arch.bladeLen * 0.16}
              y={-arch.sori * 0.3 - arch.width * 0.06}
              fontSize={Math.max(1.6, arch.width * 0.5)}
              fill="#000"
              opacity="0.45"
              fontFamily="Cinzel, serif"
              letterSpacing="0.1"
            >
              {engraving.slice(0, 18)}
            </text>
          )}
          {/* heat glow */}
          {glow > 0.01 && (
            <g clipPath={`url(#clip${uid})`}>
              <path
                d={g.area}
                fill={`url(#hot${uid})`}
                opacity={glow * 0.95}
                className={glow > 0.35 ? "anim-flicker" : undefined}
                style={{ mixBlendMode: "screen" }}
              />
              <path d={g.area} fill="#ff7b2a" opacity={glow * 0.5} filter={`url(#glowf${uid})`} />
            </g>
          )}
          {/* moving polish sheen */}
          {polish > 0.55 && (
            <g clipPath={`url(#clip${uid})`}>
              <rect
                x={-10}
                y={g.minY - 6}
                width={8}
                height={g.height + 12}
                fill={`url(#sheen${uid})`}
                opacity="0.5"
                className="anim-sweep"
                style={{ animationDuration: "4.5s" }}
              />
            </g>
          )}
        </g>

        {/* ------- balance marker ------- */}
        {showBalance && (
          <g>
            <line
              x1={balance * arch.bladeLen}
              y1={g.minY - 5}
              x2={balance * arch.bladeLen}
              y2={g.maxY + 5}
              stroke="#ffd479"
              strokeWidth={0.3}
              strokeDasharray="1.2 1"
            />
            <circle cx={balance * arch.bladeLen} cy={g.maxY + 6} r={1.1} fill="#ffd479" />
          </g>
        )}
      </g>
    </svg>
  );
}


