import { useEffect, useRef } from "react";

const SPACING = 24; // must match the dot-grid utility's background-size
const LAVENDER = [196, 170, 238] as const;
const LIME = [206, 240, 90] as const;

interface Dot {
  x: number;
  y: number;
  falloff: number; // 1 at the centre of the cluster, fading outwards
  phase: number;
  speed: number;
}
interface Cluster {
  dots: Dot[];
  born: number;
  life: number;
  color: readonly [number, number, number];
}

function spawn(w: number, h: number, now: number): Cluster {
  const cols = Math.ceil(w / SPACING);
  const rows = Math.ceil(h / SPACING);
  const cx = Math.floor(Math.random() * cols);
  const cy = Math.floor(Math.random() * rows);
  const radius = 2 + Math.random() * 3.5;
  const dots: Dot[] = [];
  for (let dx = -Math.ceil(radius); dx <= Math.ceil(radius); dx++) {
    for (let dy = -Math.ceil(radius); dy <= Math.ceil(radius); dy++) {
      const d = Math.hypot(dx, dy);
      if (d > radius || Math.random() < 0.3) continue;
      dots.push({
        x: (cx + dx) * SPACING + SPACING / 2,
        y: (cy + dy) * SPACING + SPACING / 2,
        falloff: 1 - d / (radius + 0.5),
        phase: Math.random() * Math.PI * 2,
        speed: 2 + Math.random() * 4,
      });
    }
  }
  return { dots, born: now, life: 2600 + Math.random() * 2600, color: Math.random() < 0.28 ? LIME : LAVENDER };
}

/** Cluster brightness over its life: fade in, hold, fade out. */
function envelope(t: number): number {
  if (t < 0.2) return t / 0.2;
  if (t > 0.65) return Math.max(0, (1 - t) / 0.35);
  return 1;
}

/**
 * Fixed ambient background: dotted-notebook paper where small clusters of dots
 * light up, flicker and go dark again. Static grid only with reduced motion.
 */
export function Backdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    let clusters: Cluster[] = [];
    let nextSpawn = 0;
    let last = 0;
    let raf = 0;
    const maxClusters = w < 768 ? 3 : 6;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - last < 33) return; // ~30 fps is plenty for a backdrop
      last = now;

      if (now >= nextSpawn && clusters.length < maxClusters) {
        clusters.push(spawn(w, h, now));
        nextSpawn = now + 450 + Math.random() * 900;
      }
      clusters = clusters.filter((c) => now - c.born < c.life);

      ctx.clearRect(0, 0, w, h);
      for (const c of clusters) {
        const env = envelope((now - c.born) / c.life);
        const [r, g, b] = c.color;
        for (const d of c.dots) {
          // Each dot switches on and off on its own beat, like a small LED panel.
          const flicker = Math.sin(now / 1000 * d.speed + d.phase) > -0.2 ? 1 : 0.15;
          const a = env * d.falloff * flicker;
          if (a < 0.02) continue;
          ctx.fillStyle = `rgba(${r},${g},${b},${a * 0.16})`;
          ctx.beginPath();
          ctx.arc(d.x, d.y, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(${r},${g},${b},${Math.min(1, a * 0.95)})`;
          ctx.beginPath();
          ctx.arc(d.x, d.y, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const start = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(frame);
    };
    document.addEventListener("visibilitychange", start);
    start();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", start);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 [mask-image:radial-gradient(ellipse_85%_75%_at_50%_35%,black_35%,transparent_100%)]">
        <div className="absolute inset-0 dot-grid" />
        <canvas ref={canvasRef} className="absolute inset-0 size-full" />
      </div>
      {/* One faint wash of lavender light at the top; no neon orbs. */}
      <div className="absolute -top-64 left-1/2 h-[34rem] w-[70rem] -translate-x-1/2 rounded-full bg-[oklch(0.78_0.115_302/0.07)] blur-[120px]" />
    </div>
  );
}
