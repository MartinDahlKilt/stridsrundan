import { isElf } from '../adapters/character';
import { stepHours, travelOpts } from '../simulation/movement';
import type { OverworldGame } from '../simulation/game';
import { HEX_R, centreOf, hexCorner, tileAtPoint } from '../world/hex';
import { START_HOUR, type Site } from '../world/types';
import { Atmosphere } from './atmosphere';
import { Camera, ZOOM_BANDS } from './camera';
import { ChunkCache, LODS, ORIGIN_X, ORIGIN_Y, lodFor } from './chunks';
import { FogLayer } from './fog';
import { drawParty, drawSiteIcon, drawThreat } from './sprites';

/**
 * The overworld renderer: one canvas, a requestAnimationFrame loop, and layers drawn back to front –
 * painted ground (LOD chunks over the whole-world image), political wash, cloud shadows, fog of war, time-of-day
 * light, the planned route, sites, labels, bands, the party, weather and a vignette.
 */
export interface RenderOptions {
  political: boolean;
  grid: boolean;
  weather: boolean;
  follow: boolean;
}

interface Label {
  text: string;
  x: number;
  y: number;
  font: string;
  color: string;
  halo: string;
  priority: number;
  spacing?: number;
  alpha?: number;
}

/** Painted layers survive the component being unmounted (switching app sections), keyed by world. */
const LAYERS = new WeakMap<object, { chunks: ChunkCache; fog: FogLayer; atmos: Atmosphere }>();

const SHOW_AT_STRATEGIC = new Set(['city', 'dwarfHold', 'elvenHaven', 'stronghold']);
const MAJOR_NAMES = new Set(['city', 'town', 'port', 'dwarfHold', 'elvenHaven', 'stronghold', 'wizardTower']);

export class WorldRenderer {
  readonly camera: Camera;
  chunks: ChunkCache;
  fog: FogLayer;
  atmos: Atmosphere;
  options: RenderOptions = { political: true, grid: true, weather: true, follow: true };
  hover = -1;
  /** Route preview for the hovered tile (tiles, excluding the start), and the tile it was planned from. */
  preview: number[] | null = null;
  previewFrom = -1;
  /** Milliseconds a one-hex step is animated over. */
  stepMs = 150;
  private dpr = 1;
  private raf = 0;
  private last = 0;
  private t = 0;
  private partyFrom = { x: 0, y: 0 };
  private partyTo = { x: 0, y: 0 };
  private partyStart = 0;
  private lastPartyTile = -1;
  private shownTime = 0;
  private realmAnchors: { fog: number; list: { x: number; y: number; name: string; color: string }[] } = { fog: -1, list: [] };
  private cameraListeners = new Set<() => void>();
  private lastCam = '';

  constructor(
    private readonly canvas: HTMLCanvasElement,
    public game: OverworldGame,
  ) {
    const w = game.world;
    this.camera = new Camera(w.width, w.height);
    let layers = LAYERS.get(w);
    if (!layers) {
      const chunks = new ChunkCache(w);
      layers = { chunks, fog: new FogLayer(w, chunks.field), atmos: new Atmosphere(w.seed) };
      LAYERS.set(w, layers);
    }
    this.chunks = layers.chunks;
    this.fog = layers.fog;
    this.atmos = layers.atmos;
    this.fog.invalidate();
    const p = centreOf(w, game.state.party.tile);
    this.partyFrom = this.partyTo = p;
    this.lastPartyTile = game.state.party.tile;
    this.shownTime = game.state.time;
    const cam = game.state.camera;
    if (cam) this.camera.centerOn(cam.x, cam.y, cam.zoom, false);
    else this.camera.centerOn(p.x, p.y, 34, false);
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    // Hidden (display: none behind a battle): keep the last size.
    if (cssW < 2 || cssH < 2) return;
    this.dpr = Math.min(2, dpr || 1);
    this.canvas.width = Math.max(1, Math.round(cssW * this.dpr));
    this.canvas.height = Math.max(1, Math.round(cssH * this.dpr));
    this.camera.view = { width: cssW, height: cssH };
  }

  start(): void {
    if (this.raf) return;
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      this.frame(now);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  onCamera(fn: () => void): () => void {
    this.cameraListeners.add(fn);
    return () => this.cameraListeners.delete(fn);
  }

  tileAtScreen(sx: number, sy: number): number {
    const p = this.camera.toWorld(sx, sy);
    return tileAtPoint(this.game.world, p.x, p.y);
  }

  centerOnParty(zoom?: number): void {
    const p = centreOf(this.game.world, this.game.state.party.tile);
    this.camera.centerOn(p.x, p.y, zoom);
  }

  /** Where the party is drawn right now (animated between hexes). */
  partyPos(): { x: number; y: number } {
    const k = Math.min(1, (performance.now() - this.partyStart) / this.stepMs);
    const e = k * k * (3 - 2 * k);
    return { x: this.partyFrom.x + (this.partyTo.x - this.partyFrom.x) * e, y: this.partyFrom.y + (this.partyTo.y - this.partyFrom.y) * e };
  }

  // -------------------------------------------------------------------------------------------------------

  private frame(now: number): void {
    if (this.camera.view.width < 2 || this.camera.view.height < 2) return;
    const dt = Math.min(0.1, this.last ? (now - this.last) / 1000 : 0);
    this.last = now;
    this.t += dt;
    const g = this.game;
    const cam = this.camera;
    const w = g.world;

    // Party movement animation and following.
    if (g.state.party.tile !== this.lastPartyTile) {
      const to = centreOf(w, g.state.party.tile);
      const jump = this.lastPartyTile < 0 || Math.hypot(to.x - this.partyTo.x, to.y - this.partyTo.y) > 2.5;
      this.partyFrom = jump ? to : this.partyPos();
      this.partyTo = to;
      this.partyStart = performance.now();
      this.lastPartyTile = g.state.party.tile;
      if (jump) cam.centerOn(to.x, to.y);
    }
    const pp = this.partyPos();
    // Stand beside the town, not on top of its icon.
    if (g.siteAt(g.state.party.tile) && !g.state.party.aboard && performance.now() - this.partyStart >= this.stepMs) pp.x += 0.42;
    if (this.options.follow && performance.now() - this.partyStart < this.stepMs * 2) cam.keepInView(pp.x, pp.y, 0.28);
    cam.update(dt);
    // Game time shown eases towards the real game time (smooth dusk during travel).
    this.shownTime += (g.state.time - this.shownTime) * Math.min(1, dt * 4);
    if (Math.abs(g.state.time - this.shownTime) > 30) this.shownTime = g.state.time;

    const camKey = `${cam.x.toFixed(2)},${cam.y.toFixed(2)},${cam.zoom.toFixed(2)}`;
    if (camKey !== this.lastCam) {
      this.lastCam = camKey;
      for (const fn of this.cameraListeners) fn();
    }

    this.fog.update(g.state.explored, g.visible, g.fogVersion);
    const c = this.canvas.getContext('2d')!;
    const dpr = this.dpr;
    const vw = cam.view.width;
    const vh = cam.view.height;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    // Beyond the edge of the world: blank parchment, like the unexplored map.
    c.fillStyle = '#d8c79c';
    c.fillRect(0, 0, vw, vh);

    this.drawTerrain(c);
    if (this.options.political) {
      const z = cam.zoom;
      const a = z < ZOOM_BANDS.strategic ? 0.5 : z < ZOOM_BANDS.regional ? 0.5 * (1 - (z - ZOOM_BANDS.strategic) / (ZOOM_BANDS.regional - ZOOM_BANDS.strategic)) : 0;
      this.fog.drawRealms(c, cam, a);
    }
    const weather = g.weather();
    if (this.options.weather) this.atmos.drawSky(c, cam, this.t, weather);
    if (this.options.grid && cam.zoom >= 30) this.drawGrid(c);
    this.fog.draw(c, cam, dpr);
    const hour = (((this.shownTime + START_HOUR) % 24) + 24) % 24;
    const sight = g.sight().radius;
    const ps = cam.toScreen(pp.x, pp.y);
    this.atmos.drawLight(c, cam, dpr, hour, { x: ps.x, y: ps.y, radius: (sight + 1.2) * cam.zoom }, this.t);

    this.drawRoute(c);
    this.drawSitesAndLabels(c);
    this.drawThreats(c);
    this.drawPartyToken(c, ps.x, ps.y);
    if (this.options.weather) this.atmos.drawWeather(c, cam, dt, weather);
    this.atmos.drawVignette(c, cam);
  }

  private drawTerrain(c: CanvasRenderingContext2D): void {
    const cam = this.camera;
    const ch = this.chunks;
    const we = ch.worldExtent;
    const tl = cam.toScreen(we.x, we.y);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = cam.zoom < 6 ? 'high' : 'medium';
    const underlay = () => c.drawImage(ch.worldImage, tl.x, tl.y, we.w * cam.zoom, we.h * cam.zoom);

    const lod = lodFor(cam.zoom * this.dpr);
    if (lod === 0) {
      underlay();
      ch.clearQueue();
      return;
    }
    const S = LODS[lod].size;
    const r = cam.visibleRect(0.5);
    const maxCx = Math.ceil(we.w / S) - 1;
    const maxCy = Math.ceil(we.h / S) - 1;
    const cx0 = Math.max(0, Math.floor((r.x0 - ORIGIN_X) / S));
    const cx1 = Math.min(maxCx, Math.floor((r.x1 - ORIGIN_X) / S));
    const cy0 = Math.max(0, Math.floor((r.y0 - ORIGIN_Y) / S));
    const cy1 = Math.min(maxCy, Math.floor((r.y1 - ORIGIN_Y) / S));
    const midX = (cam.x - ORIGIN_X) / S - 0.5;
    const midY = (cam.y - ORIGIN_Y) / S - 0.5;
    ch.clearQueue();
    // The whole-world image is only needed under chunks that aren't painted yet (or past the map edge).
    let complete = cx0 * S + ORIGIN_X <= r.x0 && cy0 * S + ORIGIN_Y <= r.y0 && (cx1 + 1) * S + ORIGIN_X >= r.x1 && (cy1 + 1) * S + ORIGIN_Y >= r.y1;
    for (let cy = cy0; cy <= cy1 && complete; cy++) for (let cx = cx0; cx <= cx1 && complete; cx++) if (!ch.peek(lod, cx, cy)) complete = false;
    if (!complete) underlay();
    const blit = (canvas: HTMLCanvasElement, x: number, y: number, size: number) => {
      const a = cam.toScreen(x, y);
      const b = cam.toScreen(x + size, y + size);
      const x0 = Math.floor(a.x);
      const y0 = Math.floor(a.y);
      c.drawImage(canvas, x0, y0, Math.ceil(b.x) - x0, Math.ceil(b.y) - y0);
    };
    const ready: [HTMLCanvasElement, number, number, number][] = [];
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const got = ch.get(lod, cx, cy);
        if (got) {
          ready.push([got.canvas, got.x, got.y, got.size]);
          continue;
        }
        ch.request(lod, cx, cy, Math.hypot(cx - midX, cy - midY));
        if (lod === 2) {
          // Fall back to the coarser chunk underneath while this one is painted.
          const f = ch.peek(1, Math.floor((cx * LODS[2].size) / LODS[1].size), Math.floor((cy * LODS[2].size) / LODS[1].size));
          if (f) blit(f.canvas, f.x, f.y, f.size);
        }
      }
    }
    for (const [canvas, x, y, size] of ready) blit(canvas, x, y, size);
    ch.build(ready.length ? 9 : 16);
  }

  private hexPath(c: CanvasRenderingContext2D, tile: number): void {
    const cc = centreOf(this.game.world, tile);
    c.beginPath();
    for (let k = 0; k < 6; k++) {
      const p = hexCorner(cc.x, cc.y, k);
      const s = this.camera.toScreen(p.x, p.y);
      if (k) c.lineTo(s.x, s.y);
      else c.moveTo(s.x, s.y);
    }
    c.closePath();
  }

  private drawGrid(c: CanvasRenderingContext2D): void {
    const cam = this.camera;
    const w = this.game.world;
    const r = cam.visibleRect(1);
    const alpha = Math.min(0.14, (cam.zoom - 30) / 120);
    c.save();
    c.strokeStyle = `rgba(40,28,14,${alpha})`;
    c.lineWidth = 1;
    c.beginPath();
    const y0 = Math.max(0, Math.floor(r.y0 / (Math.sqrt(3) / 2)));
    const y1 = Math.min(w.height - 1, Math.ceil(r.y1 / (Math.sqrt(3) / 2)));
    const x0 = Math.max(0, Math.floor(r.x0));
    const x1 = Math.min(w.width - 1, Math.ceil(r.x1));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const cc = centreOf(w, y * w.width + x);
        // Three edges per hex cover the whole grid.
        for (let k = 0; k < 3; k++) {
          const a = hexCorner(cc.x, cc.y, k);
          const b = hexCorner(cc.x, cc.y, k + 1);
          const sa = cam.toScreen(a.x, a.y);
          const sb = cam.toScreen(b.x, b.y);
          c.moveTo(sa.x, sa.y);
          c.lineTo(sb.x, sb.y);
        }
      }
    }
    c.stroke();
    c.restore();
  }

  private drawRoute(c: CanvasRenderingContext2D): void {
    const g = this.game;
    const cam = this.camera;
    const w = g.world;
    const p = g.state.party;
    const line = (tiles: number[], color: string, width: number, dash: number[]) => {
      if (!tiles.length) return;
      c.beginPath();
      const s0 = cam.toScreen(this.partyPos().x, this.partyPos().y);
      c.moveTo(s0.x, s0.y);
      for (const t of tiles) {
        const cc = centreOf(w, t);
        const s = cam.toScreen(cc.x, cc.y);
        c.lineTo(s.x, s.y);
      }
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.setLineDash([]);
      c.strokeStyle = 'rgba(30,18,8,0.55)';
      c.lineWidth = width + 2.5;
      c.stroke();
      c.setLineDash(dash);
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
      c.setLineDash([]);
    };
    c.save();
    if (this.hover >= 0 && g.state.explored[this.hover]) {
      this.hexPath(c, this.hover);
      c.strokeStyle = 'rgba(233,198,106,0.9)';
      c.lineWidth = 2;
      c.stroke();
    }
    if (this.preview && this.preview.length && !p.route.length && this.previewFrom === p.tile) line(this.preview, 'rgba(243,230,196,0.85)', 2, [2, 6]);
    if (p.route.length) {
      const zw = Math.max(2.5, Math.min(5, cam.zoom / 12));
      line(p.route, '#e9c66a', zw, [zw * 1.2, zw * 1.6]);
      // Camp markers every ~10 hours of travel, and the destination banner.
      const o = travelOpts(g.state, g.state.party.members.some((m) => g.sheetOf(m) && isElf(g.sheetOf(m)!)));
      let hours = 0;
      let mark = 10;
      let prev = p.tile;
      p.route.forEach((t, k) => {
        hours += stepHours(w, prev, t, o, k === p.route.length - 1) ?? 0;
        prev = t;
        if (hours >= mark && k < p.route.length - 1) {
          mark += 10;
          const cc = centreOf(w, t);
          const s = cam.toScreen(cc.x, cc.y);
          c.fillStyle = '#2c1d10';
          c.beginPath();
          c.arc(s.x, s.y, zw + 1.5, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = '#f3e6c4';
          c.beginPath();
          c.arc(s.x, s.y, zw - 0.5, 0, Math.PI * 2);
          c.fill();
        }
      });
      const end = centreOf(w, p.route[p.route.length - 1]);
      const s = cam.toScreen(end.x, end.y);
      c.strokeStyle = '#2c1d10';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(s.x, s.y);
      c.lineTo(s.x, s.y - 18);
      c.stroke();
      c.fillStyle = '#e9c66a';
      c.beginPath();
      c.moveTo(s.x, s.y - 18);
      c.lineTo(s.x + 11, s.y - 14);
      c.lineTo(s.x, s.y - 10);
      c.closePath();
      c.fill();
      c.stroke();
      c.font = '600 12px "EB Garamond", Georgia, serif';
      const days = hours / 24;
      const label = hours < 24 ? `${Math.round(hours)} h` : `${days.toFixed(1)} days`;
      c.lineWidth = 3;
      c.strokeStyle = 'rgba(243,230,196,0.9)';
      c.strokeText(label, s.x + 13, s.y - 6);
      c.fillStyle = '#2c1d10';
      c.fillText(label, s.x + 13, s.y - 6);
    }
    for (const t of p.waypoints) {
      const cc = centreOf(w, t);
      const s = cam.toScreen(cc.x, cc.y);
      c.fillStyle = 'rgba(233,198,106,0.9)';
      c.strokeStyle = '#2c1d10';
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(s.x, s.y, 5, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
    c.restore();
  }

  private siteSize(s: Site): number {
    const z = this.camera.zoom;
    const small = s.kind === 'village' || s.kind === 'barrow' || s.kind === 'mine' || s.kind === 'ferry' || s.kind === 'outpost';
    const base = z < ZOOM_BANDS.strategic ? 15 : z < ZOOM_BANDS.regional ? 13 + (z - ZOOM_BANDS.strategic) * 0.45 : Math.min(60, Math.max(22, z * 0.78));
    const big = s.kind === 'city' || s.kind === 'stronghold' || s.kind === 'dwarfHold' || s.kind === 'elvenHaven' ? 1.2 : 1;
    return base * (small ? 0.8 : 1) * big;
  }

  private drawSitesAndLabels(c: CanvasRenderingContext2D): void {
    const g = this.game;
    const cam = this.camera;
    const w = g.world;
    const z = cam.zoom;
    const labels: Label[] = [];
    const vw = cam.view.width;
    const vh = cam.view.height;
    const capitals = new Set(w.realms.map((r) => r.capital));

    // Geography labels (anchor tile must be explored).
    for (const r of w.regions) {
      if (!g.state.explored[r.anchor]) continue;
      const min = z < ZOOM_BANDS.strategic ? 220 : z < ZOOM_BANDS.regional ? 45 : 0;
      if (r.size < min || (r.kind === 'plains' && z > 30)) continue;
      const cc = centreOf(w, r.anchor);
      const s = cam.toScreen(cc.x, cc.y);
      if (s.x < -200 || s.y < -50 || s.x > vw + 200 || s.y > vh + 50) continue;
      const water = r.kind === 'sea' || r.kind === 'lake';
      const size = Math.round(Math.max(12, Math.min(water ? 22 : 18, 10 + Math.log2(r.size) * (z < ZOOM_BANDS.strategic ? 0.9 : 1.1))));
      labels.push({
        text: r.name,
        x: s.x,
        y: s.y,
        font: `italic ${size}px "EB Garamond", Georgia, serif`,
        color: water ? 'rgba(220,236,240,0.9)' : 'rgba(54,36,18,0.85)',
        halo: water ? 'rgba(20,40,60,0.55)' : 'rgba(243,230,196,0.55)',
        priority: 40 + Math.min(30, r.size / 50),
        spacing: water ? 3 : 1,
      });
    }

    // Realm names when zoomed out, over the explored part of each realm.
    if (z < 15) {
      const fade = z < ZOOM_BANDS.strategic ? 1 : 1 - (z - ZOOM_BANDS.strategic) / 8;
      for (const a of this.realmLabelAnchors()) {
        const s = cam.toScreen(a.x, a.y);
        labels.push({
          text: a.name.toUpperCase(),
          x: s.x,
          y: s.y,
          font: `700 ${Math.round(Math.max(12, Math.min(22, z * 2.6)))}px Cinzel, Georgia, serif`,
          color: a.color,
          halo: 'rgba(243,230,196,0.75)',
          priority: 100,
          spacing: 4,
          alpha: Math.max(0, fade),
        });
      }
    }

    // Sites.
    const drawn: { s: Site; x: number; y: number; size: number; memory: boolean }[] = [];
    for (const s of w.sites) {
      if (!g.siteKnown(s)) continue;
      if (z < ZOOM_BANDS.strategic && !SHOW_AT_STRATEGIC.has(s.kind) && !capitals.has(s.id)) continue;
      if (z < 11 && (s.kind === 'ferry' || s.kind === 'barrow' || s.kind === 'mine')) continue;
      const cc = centreOf(w, s.tile);
      const p = cam.toScreen(cc.x, cc.y);
      const size = this.siteSize(s);
      if (p.x < -size * 2 || p.y < -size * 2 || p.x > vw + size * 2 || p.y > vh + size * 2) continue;
      drawn.push({ s, x: p.x, y: p.y + Math.min(size * 0.42, HEX_R * z * 0.9), size, memory: !g.visible[s.tile] });
    }
    drawn.sort((a, b) => a.y - b.y);
    for (const d of drawn) {
      const st = g.state.sites[d.s.id] ?? {};
      const rumoured = !g.state.explored[d.s.tile];
      c.save();
      if (d.memory && !rumoured) c.globalAlpha = 0.88;
      drawSiteIcon(c, d.s, d.x, d.y, d.size, {
        realmColor: d.s.realm >= 0 ? w.realms[d.s.realm].color : '#6b3f17',
        cleared: !!st.cleared,
        rumoured,
        t: this.t,
      });
      c.restore();
      const important = capitals.has(d.s.id) || d.s.kind === 'city' || d.s.kind === 'stronghold';
      const named = important || (z >= ZOOM_BANDS.strategic && MAJOR_NAMES.has(d.s.kind)) || z >= ZOOM_BANDS.regional;
      if (named) {
        const fs = important ? Math.round(Math.min(15, 11 + z * 0.08)) : 13;
        labels.push({
          text: d.s.name,
          x: d.x,
          y: d.y + fs + 3,
          font: important ? `600 ${fs}px Cinzel, Georgia, serif` : `600 ${fs}px "EB Garamond", Georgia, serif`,
          color: d.s.hostile && !st.cleared ? '#7a1a12' : '#2c1d10',
          halo: 'rgba(243,230,196,0.88)',
          priority: important ? 90 : d.s.hostile ? 70 : MAJOR_NAMES.has(d.s.kind) ? 60 : 30,
        });
      }
    }
    this.placeLabels(c, labels);
  }

  /** Centroid of the explored tiles of each realm (recomputed when the fog changes). */
  private realmLabelAnchors() {
    const g = this.game;
    if (this.realmAnchors.fog === g.fogVersion) return this.realmAnchors.list;
    const w = g.world;
    const sum = w.realms.map(() => ({ x: 0, y: 0, n: 0 }));
    for (let i = 0; i < w.realm.length; i++) {
      const k = w.realm[i];
      if (k < 0 || !g.state.explored[i]) continue;
      const cc = centreOf(w, i);
      sum[k].x += cc.x;
      sum[k].y += cc.y;
      sum[k].n++;
    }
    const list = w.realms
      .map((r, k) => ({ r, s: sum[k] }))
      .filter(({ s }) => s.n >= 12)
      .map(({ r, s }) => ({ x: s.x / s.n, y: s.y / s.n, name: r.name, color: shadeHex(r.color, 0.7) }));
    this.realmAnchors = { fog: g.fogVersion, list };
    return list;
  }

  private placeLabels(c: CanvasRenderingContext2D, labels: Label[]): void {
    labels.sort((a, b) => b.priority - a.priority);
    const placed: { x0: number; y0: number; x1: number; y1: number }[] = [];
    c.save();
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    for (const l of labels) {
      if ((l.alpha ?? 1) <= 0.02) continue;
      c.font = l.font;
      const ctxWithSpacing = c as CanvasRenderingContext2D & { letterSpacing?: string };
      ctxWithSpacing.letterSpacing = `${l.spacing ?? 0}px`;
      const m = c.measureText(l.text);
      const h = parseInt(/(\d+)px/.exec(l.font)?.[1] ?? '12', 10);
      const box = { x0: l.x - m.width / 2 - 3, y0: l.y - h, x1: l.x + m.width / 2 + 3, y1: l.y + 4 };
      if (placed.some((p) => p.x0 < box.x1 && p.x1 > box.x0 && p.y0 < box.y1 && p.y1 > box.y0)) continue;
      placed.push(box);
      c.globalAlpha = l.alpha ?? 1;
      c.lineJoin = 'round';
      c.lineWidth = 3.5;
      c.strokeStyle = l.halo;
      c.strokeText(l.text, l.x, l.y);
      c.fillStyle = l.color;
      c.fillText(l.text, l.x, l.y);
    }
    c.restore();
  }

  private drawThreats(c: CanvasRenderingContext2D): void {
    const g = this.game;
    const cam = this.camera;
    const size = Math.max(16, Math.min(40, cam.zoom * 0.6));
    for (const t of g.visibleThreats()) {
      const cc = centreOf(g.world, t.tile);
      const s = cam.toScreen(cc.x, cc.y);
      drawThreat(c, t.kind, s.x, s.y + size * 0.35, size, t.hunting, this.t);
    }
  }

  private drawPartyToken(c: CanvasRenderingContext2D, x: number, y: number): void {
    const g = this.game;
    const size = Math.max(24, Math.min(58, this.camera.zoom * 0.85));
    const figures = g.state.party.members.map((m) => {
      const s = g.sheetOf(m);
      if (s?.magic) return 'caster' as const;
      if (s && Object.keys(s.skills).some((k) => /bow|Bow|crossbow|sling/.test(k)) && s.profession === 'ranger') return 'archer' as const;
      return 'fighter' as const;
    });
    drawParty(c, x, y + size * 0.3, size, { color: g.state.party.banner, aboard: g.state.party.aboard, figures, t: this.t });
  }
}

function shadeHex(hex: string, k: number): string {
  const r = Math.round(parseInt(hex.slice(1, 3), 16) * k);
  const g = Math.round(parseInt(hex.slice(3, 5), 16) * k);
  const b = Math.round(parseInt(hex.slice(5, 7), 16) * k);
  return `rgb(${r},${g},${b})`;
}
