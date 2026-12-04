import { useEffect, useRef } from 'react';
import type { OverworldGame } from '../simulation/game';
import { WorldRenderer, type RenderOptions } from '../rendering/renderer';

interface Props {
  game: OverworldGame;
  /** Paused (hidden behind a battle): the render loop stops. */
  active: boolean;
  options: RenderOptions;
  onRenderer: (r: WorldRenderer | null) => void;
  /** A tile was clicked (shift = add waypoint, double = travel there now). */
  onPick: (tile: number, how: { shift: boolean; double: boolean }) => void;
  onHover: (tile: number) => void;
}

/**
 * The map canvas and its input: drag to pan, wheel / pinch / trackpad to zoom (around the pointer), two-finger
 * scroll on a trackpad pans, click to select, double-click to travel, shift-click for waypoints.
 */
export function MapView({ game, active, options, onRenderer, onPick, onHover }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const rend = useRef<WorldRenderer | null>(null);
  const cb = useRef({ onPick, onHover });
  cb.current = { onPick, onHover };

  useEffect(() => {
    const r = new WorldRenderer(canvas.current!, game);
    rend.current = r;
    const el = wrap.current!;
    const fit = () => r.resize(el.clientWidth, el.clientHeight, window.devicePixelRatio);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    onRenderer(r);
    if (import.meta.env.DEV) (window as unknown as { __owRenderer: WorldRenderer }).__owRenderer = r;
    return () => {
      ro.disconnect();
      r.stop();
      rend.current = null;
      onRenderer(null);
    };
  }, [game]);

  useEffect(() => {
    const r = rend.current;
    if (!r) return;
    r.options = options;
  }, [options]);

  useEffect(() => {
    const r = rend.current;
    if (!r) return;
    if (active) r.start();
    else r.stop();
  }, [active, game]);

  // Pointer input.
  useEffect(() => {
    const el = canvas.current!;
    const pointers = new Map<number, { x: number; y: number }>();
    let drag: { x: number; y: number; moved: boolean } | null = null;
    let pinch: { d: number; cx: number; cy: number } | null = null;
    let hoverTile = -1;
    const local = (e: { clientX: number; clientY: number }) => {
      const b = el.getBoundingClientRect();
      return { x: e.clientX - b.left, y: e.clientY - b.top };
    };
    const pinchInfo = () => {
      const [a, b] = [...pointers.values()];
      return { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
    };
    const down = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      const p = local(e);
      pointers.set(e.pointerId, p);
      if (pointers.size === 2) {
        pinch = pinchInfo();
        drag = null;
      } else drag = { x: p.x, y: p.y, moved: false };
    };
    const move = (e: PointerEvent) => {
      const r = rend.current;
      if (!r) return;
      const p = local(e);
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);
      if (pinch && pointers.size === 2) {
        const now = pinchInfo();
        r.camera.zoomAt(now.d / Math.max(1, pinch.d), now.cx, now.cy, false);
        r.camera.panBy(now.cx - pinch.cx, now.cy - pinch.cy);
        pinch = now;
        return;
      }
      if (drag) {
        const dx = p.x - drag.x;
        const dy = p.y - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) > 4) {
          drag.moved = true;
          el.style.cursor = 'grabbing';
        }
        if (drag.moved) {
          r.camera.panBy(dx, dy);
          drag.x = p.x;
          drag.y = p.y;
        }
        return;
      }
      const t = r.tileAtScreen(p.x, p.y);
      if (t !== hoverTile) {
        hoverTile = t;
        r.hover = t;
        cb.current.onHover(t);
      }
    };
    const up = (e: PointerEvent) => {
      const r = rend.current;
      const wasDrag = drag;
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (pointers.size === 0) {
        el.style.cursor = '';
        drag = null;
        if (r && wasDrag && !wasDrag.moved && e.button === 0) {
          const p = local(e);
          const t = r.tileAtScreen(p.x, p.y);
          if (t >= 0) cb.current.onPick(t, { shift: e.shiftKey, double: false });
        }
      }
    };
    const dbl = (e: MouseEvent) => {
      const r = rend.current;
      if (!r) return;
      const p = local(e);
      const t = r.tileAtScreen(p.x, p.y);
      if (t >= 0) cb.current.onPick(t, { shift: false, double: true });
    };
    const wheel = (e: WheelEvent) => {
      const r = rend.current;
      if (!r) return;
      e.preventDefault();
      const p = local(e);
      const lines = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 400 : 1;
      const dy = e.deltaY * lines;
      const dx = e.deltaX * lines;
      if (e.ctrlKey) {
        // Trackpad pinch (and ctrl+wheel): fine-grained zoom.
        r.camera.zoomAt(Math.exp(-dy * 0.012), p.x, p.y, false);
      } else if (e.deltaMode === 0 && (Math.abs(dx) > 0.5 || (Math.abs(dy) < 40 && !Number.isInteger(dy)))) {
        // Two-finger trackpad scroll pans.
        r.camera.panBy(-dx, -dy);
      } else {
        r.camera.zoomAt(Math.exp(-Math.sign(dy) * Math.min(Math.abs(dy), 240) * 0.0024), p.x, p.y, true);
      }
    };
    const leave = () => {
      const r = rend.current;
      if (r) r.hover = -1;
      hoverTile = -1;
      cb.current.onHover(-1);
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('dblclick', dbl);
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('dblclick', dbl);
      el.removeEventListener('wheel', wheel);
    };
  }, []);

  return (
    <div className="ow-map" ref={wrap}>
      <canvas ref={canvas} className="ow-canvas" aria-label="World map" />
    </div>
  );
}
