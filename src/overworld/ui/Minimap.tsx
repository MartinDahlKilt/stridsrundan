import { useEffect, useRef, useState } from 'react';
import { MAX_ZOOM, MIN_ZOOM, ZOOM_BANDS, bandOf } from '../rendering/camera';
import { MASK_PPU } from '../rendering/fog';
import type { WorldRenderer } from '../rendering/renderer';
import type { OverworldGame } from '../simulation/game';
import { centreOf } from '../world/hex';

const W = 232;

/** The whole world in miniature (fogged like the map), the current view, and the zoom controls. */
export function Minimap({ game, renderer, version }: { game: OverworldGame; renderer: WorldRenderer | null; version: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [zoom, setZoom] = useState(renderer?.camera.zoom ?? 30);
  const ext = renderer?.chunks.worldExtent;
  const H = ext ? Math.round((W * ext.h) / ext.w) : 160;

  useEffect(() => {
    if (!renderer) return;
    const draw = () => {
      const c = canvas.current;
      if (!c) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (c.width !== W * dpr) {
        c.width = W * dpr;
        c.height = H * dpr;
      }
      const g = c.getContext('2d')!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.imageSmoothingEnabled = true;
      g.drawImage(renderer.chunks.worldImage, 0, 0, W, H);
      // Fog: parchment where unexplored.
      const fog = document.createElement('canvas');
      fog.width = W;
      fog.height = H;
      const f = fog.getContext('2d')!;
      f.fillStyle = '#d8c8a0';
      f.fillRect(0, 0, W, H);
      f.globalCompositeOperation = 'destination-in';
      f.imageSmoothingEnabled = true;
      const e = renderer.chunks.worldExtent;
      const sx = W / e.w;
      // The fog mask spans the world extent.
      f.drawImage(renderer.fog.mask, 0, 0, (renderer.fog.mw / MASK_PPU) * sx, (renderer.fog.mh / MASK_PPU) * sx);
      g.drawImage(fog, 0, 0, W, H);
      // View rectangle.
      const r = renderer.camera.visibleRect();
      g.strokeStyle = '#e9c66a';
      g.lineWidth = 1.5;
      g.strokeRect((r.x0 - e.x) * sx, (r.y0 - e.y) * sx, (r.x1 - r.x0) * sx, (r.y1 - r.y0) * sx);
      // The party.
      const p = centreOf(game.world, game.state.party.tile);
      g.fillStyle = '#b8241a';
      g.strokeStyle = '#f3e6c4';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc((p.x - e.x) * sx, (p.y - e.y) * sx, 3.5, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      setZoom(renderer.camera.zoom);
    };
    let pending = false;
    const schedule = () => {
      if (pending) return;
      pending = true;
      setTimeout(() => {
        pending = false;
        draw();
      }, 80);
    };
    draw();
    return renderer.onCamera(schedule);
  }, [renderer, game, H, version]);

  const jump = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!renderer || (e.type === 'pointermove' && e.buttons !== 1)) return;
    const b = e.currentTarget.getBoundingClientRect();
    const ex = renderer.chunks.worldExtent;
    const k = ex.w / W;
    renderer.camera.centerOn(ex.x + (e.clientX - b.left) * k, ex.y + (e.clientY - b.top) * k, undefined, e.type === 'pointerdown');
  };

  const band = bandOf(zoom);
  const pos = (Math.log(zoom) - Math.log(MIN_ZOOM)) / (Math.log(MAX_ZOOM) - Math.log(MIN_ZOOM));
  const setLevel = (z: number) => renderer?.camera.zoomTo(z);

  return (
    <div className="ow-minimap sheet">
      <canvas ref={canvas} style={{ width: W, height: H }} onPointerDown={jump} onPointerMove={jump} title="Click or drag to move the view" />
      <div className="ow-zoom">
        <button className="small" onClick={() => renderer?.camera.zoomAt(1 / 1.6, renderer.camera.view.width / 2, renderer.camera.view.height / 2)} title="Zoom out (−)">
          −
        </button>
        <div className="ow-zoom-track" title={`Zoom: ${zoom.toFixed(0)} px per league`}>
          <div className="ow-zoom-fill" style={{ width: `${Math.max(0, Math.min(1, pos)) * 100}%` }} />
          <span className="ow-zoom-tick" style={{ left: `${((Math.log(ZOOM_BANDS.strategic) - Math.log(MIN_ZOOM)) / (Math.log(MAX_ZOOM) - Math.log(MIN_ZOOM))) * 100}%` }} />
          <span className="ow-zoom-tick" style={{ left: `${((Math.log(ZOOM_BANDS.regional) - Math.log(MIN_ZOOM)) / (Math.log(MAX_ZOOM) - Math.log(MIN_ZOOM))) * 100}%` }} />
        </div>
        <button className="small" onClick={() => renderer?.camera.zoomAt(1.6, renderer.camera.view.width / 2, renderer.camera.view.height / 2)} title="Zoom in (+)">
          +
        </button>
      </div>
      <div className="ow-zoom-presets">
        <button className={`small${band === 'strategic' ? ' on' : ''}`} onClick={() => renderer && setLevel(renderer.camera.fitZoom())} title="The whole world: realms, seas and great landmarks">
          Realm
        </button>
        <button className={`small${band === 'regional' ? ' on' : ''}`} onClick={() => setLevel(14)} title="Regional view: roads, towns, forests and ranges">
          Region
        </button>
        <button
          className={`small${band === 'tactical' ? ' on' : ''}`}
          onClick={() => {
            renderer?.centerOnParty(52);
          }}
          title="Close view around the company (H)"
        >
          Party
        </button>
      </div>
    </div>
  );
}
