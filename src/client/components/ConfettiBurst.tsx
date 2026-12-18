import { useEffect, useRef } from 'react';

export interface BurstEvent {
  id: number;
  colors?: string[];
  intensity?: 'group' | 'win';
}

interface ConfettiBurstProps {
  event: BurstEvent | null;
}

const ALL_COLORS = ['#FFD600', '#A3E635', '#38BDF8', '#D8B4FE', '#FF3E7F'];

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

export function ConfettiBurst({ event }: ConfettiBurstProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!event || event.id <= 0) return;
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

    const isWin = event.intensity === 'win';
    const palette = event.colors && event.colors.length > 0 ? event.colors : ALL_COLORS;
    const count = isWin ? 92 : 28;
    const originY = isWin ? Math.min(height * 0.34, 300) : Math.min(height * 0.28, 220);

    const particles: Particle[] = [];
    for (let i = 0; i < count; i++) {
      const fromLeft = i % 2 === 0;
      const spreadAngle = isWin
        ? fromLeft
          ? -Math.PI * (0.14 + Math.random() * 0.44)
          : -Math.PI * (0.42 + Math.random() * 0.44)
        : -Math.PI * (0.2 + Math.random() * 0.6);
      const speed = isWin ? 6.5 + Math.random() * 10.5 : 4.5 + Math.random() * 7;
      particles.push({
        x: isWin
          ? fromLeft
            ? width * 0.2 + (Math.random() - 0.5) * 60
            : width * 0.8 + (Math.random() - 0.5) * 60
          : width * 0.5 + (Math.random() - 0.5) * Math.min(width * 0.45, 280),
        y: originY + (Math.random() - 0.5) * 32,
        vx: Math.cos(spreadAngle) * speed,
        vy: Math.sin(spreadAngle) * speed - (isWin ? 2.5 : 1.5),
        w: (isWin ? 6 : 5) + Math.random() * 6,
        h: (isWin ? 4 : 4) + Math.random() * 4.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.28,
        color: palette[i % palette.length],
        alpha: 1,
      });
    }

    let rafId = 0;
    const start = performance.now();
    const fadeStart = isWin ? 1150 : 620;
    const maxDuration = isWin ? 1900 : 1150;

    const tick = (now: number) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, width, height);

      let alive = 0;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.986;
        p.vy += 0.28;
        p.rot += p.vrot;
        if (elapsed > fadeStart) {
          p.alpha = Math.max(0, 1 - (elapsed - fadeStart) / (maxDuration - fadeStart));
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
  }, [event]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-50"
    />
  );
}
