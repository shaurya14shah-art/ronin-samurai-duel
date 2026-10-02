import { useEffect, useRef } from "react";

interface P {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  hue: number;
  grav: number;
  kind: "spark" | "ember" | "smoke";
}

const pool: P[] = [];
const MAX = 900;

export function burst(cx: number, cy: number, count = 18, power = 1, hue = 32) {
  for (let i = 0; i < count; i++) {
    if (pool.length > MAX) break;
    const a = Math.random() * Math.PI * 2;
    const s = (1.5 + Math.random() * 5) * power;
    pool.push({
      x: cx,
      y: cy,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 1.6 * power,
      life: 0,
      max: 380 + Math.random() * 620,
      size: 0.8 + Math.random() * 2.1,
      hue: hue + Math.random() * 26,
      grav: 0.055 + Math.random() * 0.06,
      kind: "spark",
    });
  }
}

export function emberAt(cx: number, cy: number) {
  if (pool.length > MAX) return;
  pool.push({
    x: cx,
    y: cy,
    vx: (Math.random() - 0.5) * 0.5,
    vy: -0.25 - Math.random() * 0.7,
    life: 0,
    max: 2600 + Math.random() * 2400,
    size: 0.7 + Math.random() * 1.5,
    hue: 22 + Math.random() * 22,
    grav: -0.002,
    kind: "ember",
  });
}

export function smokeAt(cx: number, cy: number, power = 1) {
  if (pool.length > MAX) return;
  pool.push({
    x: cx,
    y: cy,
    vx: (Math.random() - 0.5) * 0.7,
    vy: -0.5 - Math.random() * 0.8,
    life: 0,
    max: 1400 + Math.random() * 900,
    size: 8 + Math.random() * 16 * power,
    hue: 20,
    grav: -0.004,
    kind: "smoke",
  });
}

/** Full-screen additive particle layer. */
export default function ParticleLayer({ intensity = 1 }: { intensity?: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const inten = useRef(intensity);
  inten.current = intensity;

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();

    const resize = () => {
      cv.width = window.innerWidth;
      cv.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    const loop = (now: number) => {
      const dt = Math.min(48, now - last);
      last = now;
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.globalCompositeOperation = "lighter";

      // ambient embers rising from the bottom
      if (Math.random() < 0.28 * inten.current) {
        emberAt(Math.random() * cv.width, cv.height + 10);
      }
      if (Math.random() < 0.02 * inten.current) {
        smokeAt(Math.random() * cv.width, cv.height * 0.98, 1);
      }

      for (let i = pool.length - 1; i >= 0; i--) {
        const p = pool[i];
        p.life += dt;
        if (p.life > p.max) {
          pool.splice(i, 1);
          continue;
        }
        p.vy += p.grav * dt * 0.06;
        p.vx *= 0.995;
        p.vy *= 0.998;
        p.x += p.vx * dt * 0.06 * 1.6;
        p.y += p.vy * dt * 0.06 * 1.6;
        const t = p.life / p.max;
        const fade = p.kind === "smoke" ? Math.sin(Math.PI * t) * 0.5 : 1 - t;

        if (p.kind === "smoke") {
          ctx.globalCompositeOperation = "source-over";
          ctx.fillStyle = `rgba(40,26,18,${0.14 * fade})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1 + t * 2.2), 0, Math.PI * 2);
          ctx.fill();
          ctx.globalCompositeOperation = "lighter";
          continue;
        }

        const r = p.size * (p.kind === "ember" ? 1 : 1 - t * 0.5);
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.4);
        g.addColorStop(0, `hsla(${p.hue},100%,${72 - t * 22}%,${0.95 * fade})`);
        g.addColorStop(0.35, `hsla(${p.hue - 8},100%,55%,${0.5 * fade})`);
        g.addColorStop(1, "hsla(20,100%,40%,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      className="pointer-events-none fixed inset-0 z-40"
      style={{ mixBlendMode: "screen" }}
    />
  );
}
