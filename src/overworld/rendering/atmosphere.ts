import { perlin } from '../generation/noise';
import type { Weather } from '../simulation/weather';
import type { Camera } from './camera';

/**
 * Mood: time-of-day light (warm dawns and dusks, deep blue nights with a pool of firelight around the company),
 * drifting cloud shadows, mist banks, and weather particles – rain, snow, dust, and ash over the blighted lands –
 * finished with a vignette. Everything here is screen-space and cheap; it is drawn every frame.
 */
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  a: number;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** How dark it is (0 day … 1 deep night) and how warm the light is, for an hour of the day (float). */
export function lightAt(hour: number): { dark: number; warm: number } {
  const dark = hour < 12 ? 1 - smooth(4, 7.5, hour) : smooth(18.5, 22, hour);
  const warm = Math.max(0, 1 - Math.abs(hour - 6.5) / 2) + Math.max(0, 1 - Math.abs(hour - 19) / 2.2);
  return { dark, warm: Math.min(1, warm) };
}

function cloudTile(seed: number, soft: boolean): HTMLCanvasElement {
  const N = 256;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const img = g.createImageData(N, N);
  const n = perlin(seed);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = x / N;
      const v = y / N;
      const f = (a: number, b: number) => n(a * 4, b * 4) * 0.65 + n(a * 9 + 3, b * 9) * 0.35;
      const t = f(u, v) * (1 - u) * (1 - v) + f(u - 1, v) * u * (1 - v) + f(u, v - 1) * (1 - u) * v + f(u - 1, v - 1) * u * v;
      const a = soft ? smooth(-0.25, 0.5, t) : smooth(0.0, 0.45, t);
      const o = (y * N + x) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = soft ? 255 : 30;
      img.data[o + 3] = a * 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

export class Atmosphere {
  private clouds: HTMLCanvasElement;
  private mist: HTMLCanvasElement;
  private cloudPattern: CanvasPattern | null = null;
  private mistPattern: CanvasPattern | null = null;
  private night: HTMLCanvasElement | null = null;
  private sky: HTMLCanvasElement | null = null;
  private vignette: HTMLCanvasElement | null = null;
  private particles: Particle[] = [];
  private kind = '';

  constructor(seed: number) {
    this.clouds = cloudTile(seed + 11, false);
    this.mist = cloudTile(seed + 12, true);
  }

  /** Cloud shadows and mist, anchored to the world and drifting with the wind (half-resolution buffer). */
  drawSky(c: CanvasRenderingContext2D, cam: Camera, t: number, weather: Weather): void {
    const z = cam.zoom;
    const overcast = weather.kind === 'overcast' || weather.kind === 'storm' || weather.kind === 'rain' || weather.kind === 'snow' || weather.kind === 'ash';
    const cloudA = (overcast ? 0.2 : 0.11) * smooth(4.5, 9, z);
    const mistA = (weather.kind === 'mist' ? 0.38 * weather.intensity : weather.kind === 'dust' ? 0.35 : weather.kind === 'ash' ? 0.2 : 0) * smooth(4, 14, z);
    if (cloudA <= 0.01 && mistA <= 0.01) return;
    const half = 0.5;
    const bw = Math.ceil(cam.view.width * half);
    const bh = Math.ceil(cam.view.height * half);
    if (!this.sky || this.sky.width !== bw || this.sky.height !== bh) {
      this.sky = document.createElement('canvas');
      this.sky.width = bw;
      this.sky.height = bh;
      this.cloudPattern = null;
      this.mistPattern = null;
    }
    const b = this.sky.getContext('2d')!;
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.globalAlpha = 1;
    b.globalCompositeOperation = 'source-over';
    b.clearRect(0, 0, bw, bh);
    if (cloudA > 0.01) {
      this.cloudPattern ??= b.createPattern(this.clouds, 'repeat');
      const k = (z * half * 30) / this.clouds.width;
      const o = cam.toScreen(t * 0.35, t * 0.12);
      this.cloudPattern!.setTransform(new DOMMatrix([k, 0, 0, k, o.x * half, o.y * half]));
      b.globalAlpha = cloudA;
      b.fillStyle = this.cloudPattern!;
      b.fillRect(0, 0, bw, bh);
    }
    if (mistA > 0.01) {
      b.globalAlpha = mistA;
      if (weather.kind === 'dust' || weather.kind === 'ash') {
        b.fillStyle = weather.kind === 'dust' ? 'rgba(214,170,110,0.35)' : 'rgba(90,70,60,0.3)';
        b.fillRect(0, 0, bw, bh);
      }
      this.mistPattern ??= b.createPattern(this.mist, 'repeat');
      const k = (z * half * 14) / this.mist.width;
      const o = cam.toScreen(t * 0.6, -t * 0.08);
      this.mistPattern!.setTransform(new DOMMatrix([k, 0, 0, k, o.x * half, o.y * half]));
      b.fillStyle = this.mistPattern!;
      b.fillRect(0, 0, bw, bh);
    }
    c.save();
    c.imageSmoothingEnabled = true;
    c.drawImage(this.sky, 0, 0, cam.view.width, cam.view.height);
    c.restore();
  }

  /** Darkness, warm tints and the firelight around the party. */
  drawLight(c: CanvasRenderingContext2D, cam: Camera, dpr: number, hour: number, party: { x: number; y: number; radius: number } | null, t: number): void {
    const { dark, warm } = lightAt(hour);
    const vw = cam.view.width;
    const vh = cam.view.height;
    if (warm > 0.02) {
      c.save();
      c.globalCompositeOperation = 'soft-light';
      c.fillStyle = `rgba(255,${hour < 12 ? 150 : 120},${hour < 12 ? 90 : 80},${0.3 * warm})`;
      c.fillRect(0, 0, vw, vh);
      c.restore();
    }
    if (dark > 0.02) {
      const bw = Math.ceil(vw * dpr);
      const bh = Math.ceil(vh * dpr);
      if (!this.night || this.night.width !== bw || this.night.height !== bh) {
        this.night = document.createElement('canvas');
        this.night.width = bw;
        this.night.height = bh;
      }
      const n = this.night.getContext('2d')!;
      n.setTransform(dpr, 0, 0, dpr, 0, 0);
      n.globalCompositeOperation = 'source-over';
      n.clearRect(0, 0, vw, vh);
      n.fillStyle = `rgba(8,14,40,${0.62 * dark})`;
      n.fillRect(0, 0, vw, vh);
      if (party) {
        const flicker = 1 + Math.sin(t * 9) * 0.02 + Math.sin(t * 5.3) * 0.02;
        const r = party.radius * flicker;
        const g = n.createRadialGradient(party.x, party.y, r * 0.15, party.x, party.y, r);
        g.addColorStop(0, 'rgba(0,0,0,0.85)');
        g.addColorStop(0.6, 'rgba(0,0,0,0.45)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        n.globalCompositeOperation = 'destination-out';
        n.fillStyle = g;
        n.fillRect(party.x - r, party.y - r, r * 2, r * 2);
      }
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(this.night, 0, 0);
      c.restore();
      if (party) {
        const r = party.radius * 0.45;
        const g = c.createRadialGradient(party.x, party.y, 0, party.x, party.y, r);
        g.addColorStop(0, `rgba(255,170,80,${0.22 * dark})`);
        g.addColorStop(1, 'rgba(255,140,60,0)');
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = g;
        c.fillRect(party.x - r, party.y - r, r * 2, r * 2);
        c.restore();
      }
    }
  }

  /** Falling rain, snow, ash or blowing dust (screen space, fades out when zoomed far out). */
  drawWeather(c: CanvasRenderingContext2D, cam: Camera, dt: number, weather: Weather): void {
    const vw = cam.view.width;
    const vh = cam.view.height;
    const fade = smooth(5, 16, cam.zoom);
    const want =
      fade <= 0
        ? 0
        : Math.round(
            (weather.kind === 'rain' ? 300 : weather.kind === 'storm' ? 420 : weather.kind === 'snow' ? 160 : weather.kind === 'ash' ? 120 : weather.kind === 'dust' ? 140 : 0) *
              weather.intensity *
              Math.min(1, (vw * vh) / (1400 * 900)),
          );
    if (this.kind !== weather.kind) {
      this.kind = weather.kind;
      this.particles = [];
    }
    const spawn = (): Particle => {
      const k = weather.kind;
      if (k === 'rain' || k === 'storm') return { x: Math.random() * (vw + 200) - 100, y: Math.random() * vh, vx: -120 - (k === 'storm' ? 200 : 0), vy: 900, r: 1, a: 0.55 };
      if (k === 'snow') return { x: Math.random() * vw, y: Math.random() * vh, vx: -20, vy: 40 + Math.random() * 40, r: 1 + Math.random() * 2, a: 0.8 };
      if (k === 'ash') return { x: Math.random() * vw, y: Math.random() * vh, vx: 15, vy: 18 + Math.random() * 20, r: 1 + Math.random() * 1.8, a: 0.7 };
      return { x: Math.random() * vw, y: Math.random() * vh, vx: 380 + Math.random() * 200, vy: 20, r: 1, a: 0.3 };
    };
    while (this.particles.length < want) this.particles.push(spawn());
    if (this.particles.length > want) this.particles.length = want;
    if (!want) return;
    c.save();
    c.globalAlpha = fade;
    const k = weather.kind;
    c.lineCap = 'round';
    for (const p of this.particles) {
      p.x += p.vx * dt + (k === 'snow' || k === 'ash' ? Math.sin(p.y * 0.02) * 10 * dt : 0);
      p.y += p.vy * dt;
      if (p.y > vh + 10 || p.x < -110 || p.x > vw + 110) {
        Object.assign(p, spawn());
        if (k === 'dust') p.x = -50;
        else p.y = -10;
      }
      if (k === 'rain' || k === 'storm') {
        c.strokeStyle = `rgba(214,226,240,${p.a})`;
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(p.x, p.y);
        c.lineTo(p.x + p.vx * 0.018, p.y + p.vy * 0.018);
        c.stroke();
      } else if (k === 'dust') {
        c.strokeStyle = `rgba(222,190,130,${p.a})`;
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(p.x, p.y);
        c.lineTo(p.x + 14, p.y + 1);
        c.stroke();
      } else {
        c.fillStyle = k === 'snow' ? `rgba(250,250,255,${p.a})` : Math.random() < 0.02 ? 'rgba(240,120,50,0.9)' : `rgba(70,64,60,${p.a})`;
        c.beginPath();
        c.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        c.fill();
      }
    }
    if (k === 'storm' && Math.random() < 0.004) {
      c.globalAlpha = 0.25 * fade;
      c.fillStyle = '#eef3ff';
      c.fillRect(0, 0, vw, vh);
    }
    c.restore();
  }

  drawVignette(c: CanvasRenderingContext2D, cam: Camera): void {
    const vw = Math.ceil(cam.view.width);
    const vh = Math.ceil(cam.view.height);
    if (!this.vignette || this.vignette.width !== vw || this.vignette.height !== vh) {
      this.vignette = document.createElement('canvas');
      this.vignette.width = vw;
      this.vignette.height = vh;
      const g = this.vignette.getContext('2d')!;
      const r = Math.hypot(vw, vh) / 2;
      const grad = g.createRadialGradient(vw / 2, vh / 2, r * 0.45, vw / 2, vh / 2, r);
      grad.addColorStop(0, 'rgba(30,18,6,0)');
      grad.addColorStop(1, 'rgba(30,18,6,0.62)');
      g.fillStyle = grad;
      g.fillRect(0, 0, vw, vh);
    }
    c.drawImage(this.vignette, 0, 0, vw, vh);
  }
}
