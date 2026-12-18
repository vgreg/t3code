import { useEffect, useRef } from "react";
import { observeIntersection } from "../../lib/observeIntersection";

// The same thread keeps its skyline across filters, projects and devices.
function paint(ctx: CanvasRenderingContext2D, id: string) {
  let seed = 17;
  for (const char of id) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const width = 768;
  const height = 360;
  const scale = ctx.canvas.width / width;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const hue = [182, 207, 235, 258, 278, 318, 346, 24][Math.floor(random() * 8)]!;
  const sunset = hue > 300 || hue < 60;
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#080f26");
  sky.addColorStop(0.4, `hsl(${hue} 62% 34%)`);
  sky.addColorStop(0.76, `hsl(${sunset ? 30 : hue - 32} 94% 75%)`);
  sky.addColorStop(1, "#0c1324");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  for (let i = 0; i < 280; i++) {
    ctx.fillStyle = `rgba(227,244,255,${random() ** 2})`;
    const size = 0.6 + random() ** 3 * 2;
    ctx.fillRect(random() * width, random() * height * 0.68, size, size);
  }

  const x = width * (0.29 + random() * 0.42);
  const y = height * (0.48 + random() * 0.12);
  const radius = 42 + random() * 58;
  const light = sunset ? 41 : hue - 32;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 3.2);
  glow.addColorStop(0, `hsl(${light} 100% 83% / .95)`);
  glow.addColorStop(1, `hsl(${light} 100% 70% / 0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  const disk = ctx.createLinearGradient(x - radius * 0.5, y - radius, x + radius * 0.4, y + radius);
  disk.addColorStop(0, "#fffbe9");
  disk.addColorStop(0.36, `hsl(${light} 100% 85%)`);
  disk.addColorStop(1, `hsl(${hue} 80% 69% / .4)`);
  ctx.fillStyle = disk;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.fill();
  if (random() > 0.5) {
    const tilt = random() * 0.62 - 0.31;
    for (const scale of [1.63, 1.7, 1.95]) {
      ctx.strokeStyle = "#fff4de91";
      ctx.lineWidth = scale === 1.7 ? 3 : 1;
      ctx.beginPath();
      ctx.ellipse(x, y, radius * scale, radius * scale * 0.18, tilt, -0.95, Math.PI + 0.95);
      ctx.stroke();
    }
  }

  // Fractal ridgelines recede into the haze. Light the slopes facing the sun.
  for (let layer = 0; layer < 6; layer++) {
    const ridge = new Float32Array(513);
    ridge[0] = random() * 72;
    ridge[512] = random() * 72;
    for (let span = 512; span >= 2; span /= 2) {
      for (let left = 0; left < 512; left += span) {
        ridge[left + span / 2] =
          (ridge[left]! + ridge[left + span]!) / 2 + (random() - 0.5) * 4.8 * span ** 0.56;
      }
    }
    const level = 203 + layer * 30;
    const step = width / 512;
    const base = ctx.createLinearGradient(0, level - 100, 0, level + 78);
    base.addColorStop(0, `hsl(${222 + layer} 50% ${28 - layer * 4}%)`);
    base.addColorStop(1, `hsl(${hue} 65% ${68 - layer * 12}%)`);
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let i = 0; i <= 512; i++) {
      const altitude = level + ridge[i]! - (92 * Math.abs(i * step - x)) / width;
      ridge[i] = altitude;
      ctx.lineTo(i * step, altitude);
    }
    ctx.lineTo(width, height);
    ctx.fill();
    ctx.strokeStyle = `hsl(${light} 99% 87% / ${0.42 - layer * 0.075})`;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = `hsl(${light} 95% 80% / ${0.22 - layer * 0.038})`;
    ctx.beginPath();
    for (let i = 2; i < 512; i++) {
      const slope = ridge[i]! - ridge[i - 2]!;
      if (slope * (x - i * step) <= 0) continue;
      ctx.moveTo(i * step, ridge[i]!);
      ctx.lineTo((i - 2) * step, ridge[i - 2]!);
      ctx.lineTo(i * step + 5 * slope, ridge[i]! + random() * 45);
      ctx.closePath();
    }
    ctx.fill();
  }
}

export function TvLandscape({
  id,
  thumbnail = false,
  active = true,
}: {
  id: string;
  thumbnail?: boolean;
  active?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const painted = useRef<string | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- draw only visible thumbnails and keep the last hub frame during the camera transition
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !active || painted.current === id) return;
    const draw = () => {
      const context = canvas.getContext("2d");
      if (context) paint(context, id);
      painted.current = id;
    };
    if (!thumbnail) {
      draw();
      return;
    }
    const stop = observeIntersection(canvas, (entry) => {
      if (entry.isIntersecting) {
        draw();
        stop();
      }
    });
    return stop;
  }, [id, thumbnail, active]);
  return (
    <canvas
      ref={ref}
      width={thumbnail ? 192 : 768}
      height={thumbnail ? 90 : 360}
      aria-hidden="true"
      data-tv={thumbnail ? "thumbnail" : "landscape"}
    />
  );
}
