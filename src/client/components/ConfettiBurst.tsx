import { useEffect, useRef } from 'react';

interface ConfettiBurstProps {
  trigger: number;
}

const COLORS = ['#FFD600', '#A3E635', '#38BDF8', '#D8B4FE', '#FF5C8D'];

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  vrot: number;
  color: string;
  alpha: number;
}

export function ConfettiBurst({ trigger }: ConfettiBurstProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (trigger <= 0) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const originY = Math.min(height * 0.36, 320);
    const particles: Particle[] = [];
    const count = 78;

    for (let i = 0; i < count; i++) {
      const fromLeft = i % 2 === 0;
      const spreadAngle = fromLeft
        ? -Math.PI * (0.15 + Math.random() * 0.42)
        : -Math.PI * (0.43 + Math.random() * 0.42);
      const speed = 6 + Math.random() * 10;
      particles.push({
        x: fromLeft ? width * 0.22 + (Math.random() - 0.5) * 60 : width * 0.78 + (Math.random() - 0.5) * 60,
        y: originY + (Math.random() - 0.5) * 40,
        vx: Math.cos(spreadAngle) * speed,
        vy: Math.sin(spreadAngle) * speed - 2.5,
        w: 6 + Math.random() * 6,
        h: 4 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.26,
        color: COLORS[i % COLORS.length],
        alpha: 1,
      });
    }

    let rafId = 0;
    const start = performance.now();
    const maxDuration = 1850;

    const tick = (now: number) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, width, height);

      let alive = 0;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.988;
        p.vy += 0.28;
        p.rot += p.vrot;
        if (elapsed > 1100) {
          p.alpha = Math.max(0, 1 - (elapsed - 1100) / (maxDuration - 1100));
        }
        if (p.alpha > 0.01 && p.y < height + 30) {
          alive += 1;
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          ctx.restore();
        }
      }

      if (alive > 0 && elapsed < maxDuration) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, width, height);
    };
  }, [trigger]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-50"
    />
  );
}
