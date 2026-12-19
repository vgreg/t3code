import { useEffect, useRef } from "react";
import { observeIntersection } from "../../lib/observeIntersection";

// Sky, horizon, sun, neon and atmospheric haze, from midnight blue to ultraviolet.
const districts = [
  ["#111855", "#0cb7c7", "#ff7284", "#21f8ff", "#3c4789"],
  ["#25124d", "#c82ab1", "#ffa648", "#73ffff", "#743dac"],
  ["#102948", "#197a98", "#ffb545", "#ff5855", "#0e5971"],
  ["#271252", "#5e49c0", "#39faff", "#ff4da3", "#6046af"],
  ["#15113d", "#fa4b80", "#ffdc68", "#43daff", "#892568"],
  ["#211249", "#6455ca", "#ff4ec7", "#36f8de", "#4040aa"],
] as const;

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
  const [night, horizon, sun, neon, haze] = districts[Math.floor(random() * districts.length)]!;
  const x = width * (0.31 + random() * 0.41);
  const y = 117 + random() * 46;
  const radius = 64 + random() * 45;
  const box = (color: string | CanvasGradient, left: number, top: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(left, top, w, h);
  };
  const glow = (cx: number, cy: number, size: number, color: string) => {
    const light = ctx.createRadialGradient(cx, cy, 0, cx, cy, size);
    light.addColorStop(0, color);
    light.addColorStop(1, color.slice(0, 7) + "00");
    box(light, cx - size, cy - size, size * 2, size * 2);
  };
  const sky = ctx.createLinearGradient(0, 0, 0, 280);
  sky.addColorStop(0, night);
  sky.addColorStop(0.67, horizon);
  sky.addColorStop(1, sun);
  box(sky, 0, 0, width, height);
  glow(x, y, radius * 2.6, sun + "c9");
  for (let i = 0; i < 165; i++)
    box("#ffffff87", random() * width, random() * 152, random() * 2, 1.2);

  // Widening gaps at the base leave the horizon visible through the disk.
  const disk = ctx.createLinearGradient(0, y - radius, 0, y + radius);
  disk.addColorStop(0, "#ffffdd");
  disk.addColorStop(0.71, sun);
  disk.addColorStop(1, sun + "25");
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.clip();
  box(disk, x - radius, y - radius, 2 * radius, radius * 0.8);
  for (let row = 0; row < 11; row++) {
    box(
      disk,
      x - radius,
      y - radius * 0.2 + row * radius * 0.118,
      2 * radius,
      radius * (0.112 - row * 0.009),
    );
  }
  ctx.restore();
  for (let i = 0; i < 42; i++) {
    box(
      i % 3 ? night + "21" : "#ffffff2c",
      random() * 930 - 160,
      65 + random() * 138,
      random() * 168,
      random() * 3,
    );
  }

  // The skyline descends into an illuminated valley in front of the sun.
  for (let layer = 0; layer < 3; layer++) {
    const near = layer === 2;
    const size = [14, 29, 67][layer]!;
    for (let left = -random() * size; left < width;) {
      const w = size * (0.54 + random());
      const distance = Math.min(1, Math.abs(left + w / 2 - x) / 260);
      const top = 212 + 42 * layer - random() * 56 - distance * (32 + 30 * layer + random() * 117);
      const base = near ? "#090d25" : layer === 1 ? "#15123d" : night + "8c";
      const lit = left < x ? left + w * 0.69 : left;
      const edge = left < x ? left + w - 2 : left;
      const accent = random() < 0.5 ? neon : sun;
      const inset = w * (0.2 + random() * 0.25);
      const mast = top - 9 - random() * 38;
      box(base, left + inset, mast, 1.6, top - mast);
      box(accent, left + inset - 1, mast, 3, 2);
      box(base, left + inset * 0.7, top - w * 0.23, w * 0.52, w * 0.27);
      box(base, left, top, w, height - top);
      box(haze + "73", lit, top, w * 0.31, height - top);
      box(sun + "a2", edge, top, 1.5, 55);
      if (near && random() < 0.58) {
        box(base, left - 6, top + 10, w + 12, 14);
        box(accent, left - 6, top + 11, w + 12, 2);
        box(base, left - 3, top + 28, w + 6, 4);
      }
      if (layer > 0) {
        const gap = near ? 9 : 6;
        for (let floor = top + 8; floor < 320; floor += gap) {
          if (random() < 0.35) continue;
          const color = random() > 0.67 ? accent + "bd" : "#92affe52";
          for (let col = left + 4; col < left + w - gap; col += gap) {
            if (random() < 0.61) box(color, col, floor, gap * 0.6, near ? 3 : 2);
          }
        }
      }
      if (near && top < 225) {
        const sign = left + (left < x ? w * 0.72 : w * 0.12);
        const length = 35 + random() * 68;
        box(base, sign - 3, top + 9, 14, length + 10);
        box(accent, sign, top + 13, 8, length);
        for (let stripe = 0; stripe < length; stripe += 9) {
          box(base, sign, top + 13 + stripe, random() * 11, 2);
        }
        glow(sign + 4, top + 13 + length * 0.5, length * 0.65, accent + "61");
        glow(left + inset, mast, 13, accent + "85");
      }
      left += w + random() * 6;
    }
    if (layer === 1) {
      const tower = x + (x < width / 2 ? 1 : -1) * (128 + random() * 80);
      const roof = 46 + random() * 65;
      const body = "#13122f";
      box(body, tower - 2, roof - 41, 4, 43);
      box(neon, tower - 2, roof - 41, 4, 4);
      glow(tower, roof - 39, 16, neon + "c0");
      if (random() < 0.5) {
        box(body, tower - 9, roof - 8, 18, 235);
        box(neon, tower - 4, roof, 2, 126);
        for (const [offset, size] of [
          [0, 15],
          [21, 38],
          [38, 28],
        ] as const) {
          ctx.beginPath();
          ctx.ellipse(tower, roof + offset, size, 6, 0, 0, Math.PI * 2);
          ctx.fillStyle = body;
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = neon;
          ctx.stroke();
        }
        glow(tower, roof + 25, 54, neon + "66");
      } else {
        for (let i = 0; i < 5; i++) {
          const left = tower - 5 - i * 12;
          const top = roof + i * 14;
          box(body, left, top, 13, 240);
          box(neon, left, top, 2, 67);
          box(sun, left + 4, top + 7, 8, 2);
        }
      }
    }
    if (!near) {
      const fog = ctx.createLinearGradient(0, 60, 0, 270);
      fog.addColorStop(0, haze + "00");
      fog.addColorStop(1, haze + "ee");
      box(fog, 0, 0, width, height);
      glow(x, 247, 211, horizon + "b0");
    }
  }

  const slope = 140 * random() - 70;
  const span = (level: number, sag: number, weight: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(0, level - slope);
    ctx.quadraticCurveTo(width / 2, level + sag, width, level + slope);
    ctx.lineWidth = weight;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  span(248, 0, 13, "#080b21");
  span(244, 0, 2.5, neon);
  span(251, 0, 1, sun);
  for (let left = 75; left < width; left += 187)
    box("#080b21", left, 248 + ((2 * left) / width - 1) * slope, 14, 140);
  span(133 + random() * 40, 130, 2, "#0d0d27");
  span(142, 158, 1.25, "#0d0d27");
  for (let left = 0; left < width; left += 30) box("#070a1d", left, 270 + random() * 65, 34, 96);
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
