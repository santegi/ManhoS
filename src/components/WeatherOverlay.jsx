import { useEffect, useRef } from 'react';

export const WEATHER_OPTIONS = [
  { id: 'clear', label: 'Clear' },
  { id: 'rain', label: 'Rain' },
  { id: 'snow', label: 'Snow' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'embers', label: 'Embers' },
];

export function WeatherOverlay({ weather, isDark, accent }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (weather === 'clear') return undefined;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return undefined;

    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    let rafId = null;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const count = weather === 'rain' ? 95 : weather === 'snow' ? 65 : weather === 'embers' ? 48 : 3;
    const particles = Array.from({ length: count }).map((_, i) => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      vx: weather === 'rain' ? -1.4 : (Math.random() - 0.5) * 0.7,
      vy:
        weather === 'rain'
          ? 8 + Math.random() * 5
          : weather === 'snow'
          ? 0.8 + Math.random() * 1.4
          : weather === 'embers'
          ? -(0.7 + Math.random() * 1.3)
          : 0,
      size:
        weather === 'rain'
          ? 12 + Math.random() * 10
          : weather === 'snow'
          ? 1.5 + Math.random() * 2.5
          : 1.5 + Math.random() * 2.2,
      alpha: 0.25 + Math.random() * 0.45,
      phase: i * 1.7 + Math.random() * Math.PI,
    }));

    let t = 0;
    const draw = () => {
      t += 0.014;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (weather === 'aurora') {
        particles.forEach((band, idx) => {
          const yCenter = h * (0.18 + idx * 0.14) + Math.sin(t + band.phase) * 28;
          const grad = ctx.createLinearGradient(0, yCenter - 90, w, yCenter + 90);
          grad.addColorStop(0, 'transparent');
          grad.addColorStop(0.35, `${accent}26`);
          grad.addColorStop(0.65, isDark ? 'rgba(56, 189, 248, 0.16)' : 'rgba(14, 165, 233, 0.14)');
          grad.addColorStop(1, 'transparent');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(0, yCenter - 65);
          for (let x = 0; x <= w; x += 60) {
            ctx.lineTo(x, yCenter + Math.sin(x * 0.004 + t + idx) * 26);
          }
          ctx.lineTo(w, yCenter + 110);
          ctx.lineTo(0, yCenter + 110);
          ctx.closePath();
          ctx.fill();
        });
      } else {
        particles.forEach((p) => {
          p.x += p.vx + (weather === 'snow' || weather === 'embers' ? Math.sin(t + p.phase) * 0.4 : 0);
          p.y += p.vy;

          if (p.y > h + 20) {
            p.y = -20;
            p.x = Math.random() * w;
          } else if (p.y < -20) {
            p.y = h + 20;
            p.x = Math.random() * w;
          }
          if (p.x < -20) p.x = w + 20;
          if (p.x > w + 20) p.x = -20;

          ctx.globalAlpha = p.alpha;
          if (weather === 'rain') {
            ctx.strokeStyle = isDark ? 'rgba(186, 230, 253, 0.55)' : 'rgba(2, 132, 199, 0.42)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x + p.vx * 1.4, p.y + p.size);
            ctx.stroke();
          } else if (weather === 'snow') {
            ctx.fillStyle = isDark ? 'rgba(241, 245, 249, 0.72)' : 'rgba(255, 255, 255, 0.88)';
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = idxColor(p.phase, accent);
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
          }
        });
        ctx.globalAlpha = 1;
      }

      rafId = requestAnimationFrame(draw);
    };

    const idxColor = (phase, fallback) =>
      phase % 2 > 1 ? '#fb923c' : fallback || '#facc15';

    rafId = requestAnimationFrame(draw);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [weather, isDark, accent]);

  if (weather === 'clear') return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-10 pointer-events-none"
    />
  );
}
