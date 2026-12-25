"use client";
import { useEffect, useRef } from "react";
import { ws } from "./hooks";
import { useFestive } from "./Logo";

type Flake = { x: number; y: number; size: number; speed: number; sway: number; phase: number; turn: number; push: number };

const FRAME_MS = 1000 / 30;
const AREA_PER_FLAKE = 26_000;
const POINTER_REACH = 90;
/** How long after a key press the snow stays faint. */
const CALM_MS = 2_000;

/**
 * Light snow behind the words, and fainter inside a chat. It drifts away from the pointer, and fades while you type or an answer
 * arrives, so it never competes with reading. It never blocks clicks, stops in hidden tabs, and isn't
 * shown to people who ask their device for less motion.
 */
export function Snow() {
  const festive = useFestive();
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const pen = canvas?.getContext("2d");
    if (!festive || !canvas || !pen) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let flakes: Flake[] = [];
    let width = 0, height = 0, frame = 0, last = 0, busyUntil = 0, strength = 0, color = "", colorUntil = 0;
    const pointer = { x: -1_000, y: -1_000 };

    const make = (y: number): Flake => ({
      x: Math.random() * width, y, size: 1.8 + Math.random() ** 1.6 * 5.2, speed: 14 + Math.random() * 22,
      sway: 6 + Math.random() * 14, phase: Math.random() * 6.3, turn: (Math.random() - 0.5) * 0.6, push: 0,
    });
    const resize = () => {
      const sharp = Math.min(devicePixelRatio, 1.5);
      width = innerWidth;
      height = innerHeight;
      canvas.width = width * sharp;
      canvas.height = height * sharp;
      pen.setTransform(sharp, 0, 0, sharp, 0, 0);
      const count = Math.min(70, Math.max(12, Math.round((width * height) / AREA_PER_FLAKE)));
      flakes = Array.from({ length: count }, () => make(Math.random() * height));
    };
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < FRAME_MS) return;
      const seconds = Math.min(0.1, (now - last) / 1000);
      last = now;
      const calm = now < busyUntil || Object.keys(ws.get().running).length > 0;
      strength += ((calm ? 0.25 : location.hash.startsWith("#/chat") ? 0.35 : 1) - strength) * Math.min(1, seconds * 2.5);
      if (canvas.dataset.calm !== String(calm)) canvas.dataset.calm = String(calm);
      // Asking for the color makes the browser recheck the page, so only look now and then.
      if (now > colorUntil) {
        color = getComputedStyle(canvas).color;
        colorUntil = now + 1_000;
      }
      pen.clearRect(0, 0, width, height);
      pen.fillStyle = pen.strokeStyle = color;
      for (const f of flakes) {
        const dx = f.x - pointer.x, dy = f.y - pointer.y;
        const near = Math.hypot(dx, dy);
        if (near < POINTER_REACH) f.push += Math.sign(dx || 1) * (POINTER_REACH - near) * seconds * 6;
        f.push *= 1 - Math.min(1, seconds * 1.8);
        f.phase += seconds;
        f.y += f.speed * seconds;
        f.x += (Math.cos(f.phase * 0.7) * f.sway + f.push) * seconds;
        if (f.y > height + 8) Object.assign(f, make(-8));
        if (f.x < -10) f.x = width + 8;
        if (f.x > width + 10) f.x = -8;
        pen.globalAlpha = strength * (0.45 + (f.size / 7) * 0.45);
        if (f.size < 3) {
          pen.beginPath();
          pen.arc(f.x, f.y, f.size * 0.7, 0, 6.3);
          pen.fill();
          continue;
        }
        // Bigger flakes get six arms with small branches.
        pen.lineWidth = 1.1;
        pen.beginPath();
        for (let arm = 0; arm < 6; arm++) {
          const angle = (arm * Math.PI) / 3 + f.phase * f.turn;
          const cos = Math.cos(angle), sin = Math.sin(angle), r = f.size * 1.25;
          pen.moveTo(f.x, f.y);
          pen.lineTo(f.x + cos * r, f.y + sin * r);
          for (const side of [-0.6, 0.6]) {
            pen.moveTo(f.x + cos * r * 0.55, f.y + sin * r * 0.55);
            pen.lineTo(f.x + cos * r * 0.55 + Math.cos(angle + side) * r * 0.35, f.y + sin * r * 0.55 + Math.sin(angle + side) * r * 0.35);
          }
        }
        pen.stroke();
      }
    };
    const start = () => {
      cancelAnimationFrame(frame);
      pen.clearRect(0, 0, width, height);
      if (!still.matches) frame = requestAnimationFrame(draw);
    };
    const onMove = (e: PointerEvent) => Object.assign(pointer, e.pointerType === "mouse" ? { x: e.clientX, y: e.clientY } : { x: -1_000, y: -1_000 });
    const onKey = () => { busyUntil = performance.now() + CALM_MS; };
    resize();
    start();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("keydown", onKey);
    still.addEventListener("change", start);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("keydown", onKey);
      still.removeEventListener("change", start);
    };
  }, [festive]);
  return festive ? <canvas ref={ref} aria-hidden data-testid="snow" className="pointer-events-none fixed inset-0 -z-10 size-full text-[var(--snow)]" /> : null;
}
