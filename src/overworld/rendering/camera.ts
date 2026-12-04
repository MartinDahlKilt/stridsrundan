import { HEX_R, ROW_H } from '../world/hex';

/**
 * The map camera: a centre in world units (1 unit = 1 hex across) and a zoom in CSS pixels per unit. Zooming is
 * smooth (exponential easing in log-space) and anchored, so the point under the cursor stays put.
 */
export interface Viewport {
  width: number;
  height: number;
}

export const MIN_ZOOM = 2.2;
export const MAX_ZOOM = 84;

/** Semantic zoom bands (CSS px per hex). */
export const ZOOM_BANDS = {
  strategic: 7,
  regional: 22,
} as const;

export type ZoomBand = 'strategic' | 'regional' | 'tactical';
export const bandOf = (zoom: number): ZoomBand => (zoom < ZOOM_BANDS.strategic ? 'strategic' : zoom < ZOOM_BANDS.regional ? 'regional' : 'tactical');

export class Camera {
  x = 0;
  y = 0;
  zoom = 40;
  private tx = 0;
  private ty = 0;
  private tz = 40;
  private anchor: { sx: number; sy: number; wx: number; wy: number } | null = null;
  readonly worldW: number;
  readonly worldH: number;

  constructor(
    width: number,
    height: number,
    public view: Viewport = { width: 800, height: 600 },
  ) {
    this.worldW = width + 0.5;
    this.worldH = (height - 1) * ROW_H + 2 * HEX_R;
  }

  get targetZoom(): number {
    return this.tz;
  }

  /** Zoom that fits the whole world in the viewport. */
  fitZoom(): number {
    return Math.max(MIN_ZOOM, Math.min(this.view.width / this.worldW, this.view.height / this.worldH) * 0.95);
  }

  private clampZoom(z: number): number {
    return Math.max(Math.min(MIN_ZOOM, this.fitZoom()), Math.min(MAX_ZOOM, z));
  }

  toScreen(wx: number, wy: number): { x: number; y: number } {
    return { x: (wx - this.x) * this.zoom + this.view.width / 2, y: (wy - this.y) * this.zoom + this.view.height / 2 };
  }

  toWorld(sx: number, sy: number): { x: number; y: number } {
    return { x: (sx - this.view.width / 2) / this.zoom + this.x, y: (sy - this.view.height / 2) / this.zoom + this.y };
  }

  /** Visible world rectangle (with a margin in units). */
  visibleRect(margin = 0): { x0: number; y0: number; x1: number; y1: number } {
    const a = this.toWorld(0, 0);
    const b = this.toWorld(this.view.width, this.view.height);
    return { x0: a.x - margin, y0: a.y - margin, x1: b.x + margin, y1: b.y + margin };
  }

  /** Zoom by a factor around a screen point. */
  zoomAt(factor: number, sx: number, sy: number, animate = true): void {
    const p = this.toWorld(sx, sy);
    this.tz = this.clampZoom(this.tz * factor);
    this.anchor = { sx, sy, wx: p.x, wy: p.y };
    if (!animate) {
      this.zoom = this.tz;
      this.applyAnchor();
      this.anchor = null;
    }
  }

  /** Zoom to an absolute level around the viewport centre (or a point). */
  zoomTo(z: number, sx = this.view.width / 2, sy = this.view.height / 2): void {
    this.zoomAt(z / this.tz, sx, sy, true);
  }

  panBy(dx: number, dy: number): void {
    this.anchor = null;
    this.x -= dx / this.zoom;
    this.y -= dy / this.zoom;
    this.clampPos();
    this.tx = this.x;
    this.ty = this.y;
  }

  centerOn(wx: number, wy: number, zoom?: number, animate = true): void {
    this.anchor = null;
    this.tx = wx;
    this.ty = wy;
    if (zoom !== undefined) this.tz = this.clampZoom(zoom);
    if (!animate) {
      this.x = wx;
      this.y = wy;
      this.zoom = this.tz;
      this.clampPos();
    }
  }

  /** Keep a point inside the middle part of the view (follow the party). */
  keepInView(wx: number, wy: number, fraction = 0.3): void {
    const s = this.toScreen(wx, wy);
    const mx = this.view.width * fraction;
    const my = this.view.height * fraction;
    if (s.x < mx || s.x > this.view.width - mx || s.y < my || s.y > this.view.height - my) {
      this.anchor = null;
      this.tx = wx;
      this.ty = wy;
    }
  }

  private applyAnchor(): void {
    if (!this.anchor) return;
    const a = this.anchor;
    this.x = a.wx - (a.sx - this.view.width / 2) / this.zoom;
    this.y = a.wy - (a.sy - this.view.height / 2) / this.zoom;
    this.tx = this.x;
    this.ty = this.y;
  }

  // Let the map edge come to the middle of the screen but no further.
  private cx = (x: number) => Math.max(-0.5, Math.min(this.worldW - 0.5, x));
  private cy = (y: number) => Math.max(-HEX_R, Math.min(this.worldH - HEX_R, y));

  private clampPos(): void {
    this.x = this.cx(this.x);
    this.y = this.cy(this.y);
  }

  /** Advance the animation by dt seconds. Returns true while still moving. */
  update(dt: number): boolean {
    this.tx = this.cx(this.tx);
    this.ty = this.cy(this.ty);
    const k = 1 - Math.exp(-dt * 11);
    const lz = Math.log(this.zoom);
    const ltz = Math.log(this.tz);
    let moving = false;
    if (Math.abs(ltz - lz) > 1e-4) {
      this.zoom = Math.exp(lz + (ltz - lz) * k);
      moving = true;
    } else this.zoom = this.tz;
    if (this.anchor) {
      this.applyAnchor();
      if (!moving) this.anchor = null;
    } else {
      const dx = this.tx - this.x;
      const dy = this.ty - this.y;
      if (Math.abs(dx) * this.zoom > 0.2 || Math.abs(dy) * this.zoom > 0.2) {
        this.x += dx * k;
        this.y += dy * k;
        moving = true;
      } else {
        this.x = this.tx;
        this.y = this.ty;
      }
    }
    this.clampPos();
    return moving;
  }
}
