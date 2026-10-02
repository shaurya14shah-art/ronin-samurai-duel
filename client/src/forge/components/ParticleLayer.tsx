import { useEffect, useRef } from "react";

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  hue: number;
  alpha: number;
}

export const burst = (cx: number, cy: number, count: number, speed: number, maxSize: number) => {
  window.dispatchEvent(new CustomEvent("forge-particle-burst", {
    detail: { cx, cy, count, speed, maxSize }
  }));
};

export default function ParticleLayer() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const animationRef = useRef<number>();
  const lastTimeRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d")!;
    let width = 0;
    let height = 0;

    const resize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    const handleBurst = (e: CustomEvent) => {
      const { cx, cy, count, speed, maxSize } = e.detail;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = speed * (0.5 + Math.random() * 0.5);
        particlesRef.current.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd - 1.5,
          life: 0,
          maxLife: 1.5 + Math.random() * 1.5,
          size: maxSize * (0.3 + Math.random() * 0.7),
          hue: 20 + Math.random() * 30,
          alpha: 1,
        });
      }
    };
    window.addEventListener("forge-particle-burst", handleBurst as EventListener);

    const animate = (time: number) => {
      const dt = (time - lastTimeRef.current) / 1000;
      lastTimeRef.current = time;

      ctx.clearRect(0, 0, width, height);

      const ambient = particlesRef.current.filter(p => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 9.8 * dt * 0.3;
        p.vx *= 0.99;
        p.life += dt;
        const t = p.life / p.maxLife;
        p.alpha = 1 - t;
        if (t < 0.3) p.alpha = t / 0.3;
        return t < 1;
      });
      particlesRef.current = ambient;

      for (const p of ambient) {
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = `hsl(${p.hue}, 100%, 60%)`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - p.life / p.maxLife), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      animationRef.current = requestAnimationFrame(animate);
    };

    animationRef.current = requestAnimationFrame(animate);

    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("forge-particle-burst", handleBurst as EventListener);
      cancelAnimationFrame(animationRef.current!);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-[-1]"
      style={{ width: "100%", height: "100%" }}
    />
  );
}