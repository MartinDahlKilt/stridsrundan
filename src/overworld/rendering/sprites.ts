import type { Site, ThreatKind } from '../world/types';

/**
 * Hand-drawn vector icons for sites, the party and roaming bands. Drawn in screen space every frame at a size that
 * suits the zoom (semantic zoom keeps them readable when the map is far out). `(x, y)` is the base centre,
 * `s` the icon height in pixels.
 */
type Ctx = CanvasRenderingContext2D;

const INK = '#2c1d10';
const STONE = '#d6cab0';
const STONE_D = '#a89c84';
const ROOF = '#9c4a2e';
const THATCH = '#c9a25a';
const WOOD = '#7a5232';

function outline(c: Ctx, s: number) {
  c.strokeStyle = INK;
  c.lineWidth = Math.max(1, s / 26);
  c.lineJoin = 'round';
  c.stroke();
}

function poly(c: Ctx, pts: number[], fill: string, s: number, stroke = true) {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (stroke) outline(c, s);
}

function rect(c: Ctx, x: number, y: number, w: number, h: number, fill: string, s: number) {
  c.beginPath();
  c.rect(x, y, w, h);
  c.fillStyle = fill;
  c.fill();
  outline(c, s);
}

function groundShadow(c: Ctx, x: number, y: number, s: number, w = 0.5) {
  c.fillStyle = 'rgba(20,12,4,0.32)';
  c.beginPath();
  c.ellipse(x, y + s * 0.02, s * w, s * 0.1, 0, 0, Math.PI * 2);
  c.fill();
}

function flag(c: Ctx, x: number, y: number, s: number, color: string, t: number) {
  c.strokeStyle = INK;
  c.lineWidth = Math.max(1, s / 30);
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x, y - s * 0.22);
  c.stroke();
  const wv = Math.sin(t * 4 + x) * s * 0.02;
  poly(c, [x, y - s * 0.22, x + s * 0.16, y - s * 0.19 + wv, x, y - s * 0.14], color, s * 0.6);
}

function tower(c: Ctx, x: number, y: number, w: number, h: number, roof: string, s: number) {
  rect(c, x - w / 2, y - h, w, h, STONE, s);
  poly(c, [x - w * 0.62, y - h, x, y - h - w * 1.1, x + w * 0.62, y - h], roof, s);
  c.fillStyle = INK;
  c.fillRect(x - w * 0.12, y - h * 0.7, w * 0.24, h * 0.16);
}

function house(c: Ctx, x: number, y: number, w: number, h: number, roof: string, s: number) {
  rect(c, x - w / 2, y - h, w, h, '#e2d4b4', s);
  poly(c, [x - w * 0.62, y - h, x, y - h - w * 0.6, x + w * 0.62, y - h], roof, s);
  c.fillStyle = INK;
  c.fillRect(x - w * 0.12, y - h * 0.55, w * 0.24, h * 0.55);
}

function fire(c: Ctx, x: number, y: number, s: number, t: number) {
  const f = 0.85 + Math.sin(t * 13 + x) * 0.1 + Math.sin(t * 7.3) * 0.08;
  const g = c.createRadialGradient(x, y - s * 0.05, 0, x, y - s * 0.05, s * 0.35);
  g.addColorStop(0, 'rgba(255,170,60,0.55)');
  g.addColorStop(1, 'rgba(255,120,30,0)');
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y - s * 0.05, s * 0.35, 0, Math.PI * 2);
  c.fill();
  poly(c, [x - s * 0.06, y, x, y - s * 0.18 * f, x + s * 0.06, y], '#f0a030', s, false);
  poly(c, [x - s * 0.03, y, x, y - s * 0.1 * f, x + s * 0.03, y], '#ffe08a', s, false);
}

function smoke(c: Ctx, x: number, y: number, s: number, t: number, dark = false) {
  for (let k = 0; k < 3; k++) {
    const p = (t * 0.25 + k / 3) % 1;
    c.fillStyle = dark ? `rgba(40,34,30,${0.45 * (1 - p)})` : `rgba(200,196,186,${0.5 * (1 - p)})`;
    c.beginPath();
    c.arc(x + Math.sin(p * 4 + k) * s * 0.06 + p * s * 0.12, y - p * s * 0.5, s * (0.04 + p * 0.07), 0, Math.PI * 2);
    c.fill();
  }
}

function anchorBadge(c: Ctx, x: number, y: number, s: number) {
  const r = s * 0.15;
  c.fillStyle = '#2f5f7a';
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
  outline(c, s);
  c.strokeStyle = '#f3e6c4';
  c.lineWidth = Math.max(1, s / 22);
  c.beginPath();
  c.moveTo(x, y - r * 0.6);
  c.lineTo(x, y + r * 0.55);
  c.moveTo(x - r * 0.4, y - r * 0.25);
  c.lineTo(x + r * 0.4, y - r * 0.25);
  c.moveTo(x - r * 0.55, y + r * 0.15);
  c.quadraticCurveTo(x, y + r * 0.85, x + r * 0.55, y + r * 0.15);
  c.stroke();
}

export interface SiteLook {
  realmColor: string;
  /** Hostile site defeated (drawn burnt out). */
  cleared: boolean;
  /** Only heard of, not yet seen: drawn as a faint sketch. */
  rumoured: boolean;
  /** Animation time in seconds. */
  t: number;
}

export function drawSiteIcon(c: Ctx, site: Site, x: number, y: number, s: number, look: SiteLook): void {
  c.save();
  if (look.rumoured) c.globalAlpha = 0.55;
  else if (look.cleared) c.globalAlpha = 0.7;
  groundShadow(c, x, y, s, site.kind === 'village' || site.kind === 'outpost' || site.kind === 'wizardTower' ? 0.3 : 0.48);
  const t = look.t;
  const col = look.realmColor;
  switch (site.kind) {
    case 'city': {
      rect(c, x - s * 0.46, y - s * 0.3, s * 0.92, s * 0.3, STONE, s);
      for (let k = -4; k <= 4; k += 2) rect(c, x + k * s * 0.05 - s * 0.03, y - s * 0.35, s * 0.06, s * 0.05, STONE, s);
      tower(c, x - s * 0.4, y, s * 0.16, s * 0.48, ROOF, s);
      tower(c, x + s * 0.4, y, s * 0.16, s * 0.48, ROOF, s);
      tower(c, x, y - s * 0.05, s * 0.24, s * 0.66, col, s);
      flag(c, x, y - s * 0.97, s, col, t);
      c.fillStyle = INK;
      c.beginPath();
      c.arc(x, y - s * 0.1, s * 0.07, Math.PI, 0);
      c.lineTo(x + s * 0.07, y);
      c.lineTo(x - s * 0.07, y);
      c.fill();
      break;
    }
    case 'town':
    case 'port':
      if (site.culture === 'dwarves') {
        house(c, x - s * 0.22, y, s * 0.3, s * 0.26, '#6f7884', s);
        house(c, x + s * 0.18, y, s * 0.34, s * 0.34, '#6f7884', s);
        smoke(c, x + s * 0.25, y - s * 0.55, s, t);
      } else {
        house(c, x - s * 0.28, y, s * 0.28, s * 0.26, ROOF, s);
        house(c, x + s * 0.28, y, s * 0.26, s * 0.22, THATCH, s);
        house(c, x, y - s * 0.04, s * 0.32, s * 0.36, ROOF, s);
        flag(c, x, y - s * 0.6, s * 0.9, col, t);
      }
      c.strokeStyle = WOOD;
      c.lineWidth = Math.max(1, s / 18);
      c.beginPath();
      c.moveTo(x - s * 0.48, y + s * 0.02);
      c.lineTo(x + s * 0.48, y + s * 0.02);
      c.stroke();
      break;
    case 'village':
      if (site.culture === 'elves') {
        elvenTower(c, x, y, s * 0.85, t);
      } else {
        house(c, x - s * 0.15, y, s * 0.3, s * 0.22, THATCH, s);
        house(c, x + s * 0.2, y + s * 0.02, s * 0.24, s * 0.18, THATCH, s);
        smoke(c, x - s * 0.1, y - s * 0.45, s, t);
      }
      break;
    case 'elvenHaven':
      elvenTower(c, x - s * 0.18, y, s, t);
      elvenTower(c, x + s * 0.2, y + s * 0.03, s * 0.75, t + 1);
      c.strokeStyle = '#e8e2cc';
      c.lineWidth = Math.max(1, s / 20);
      c.beginPath();
      c.moveTo(x - s * 0.15, y - s * 0.4);
      c.quadraticCurveTo(x, y - s * 0.5, x + s * 0.17, y - s * 0.32);
      c.stroke();
      break;
    case 'dwarfHold': {
      poly(c, [x - s * 0.55, y, x - s * 0.1, y - s * 0.75, x + s * 0.05, y - s * 0.6, x + s * 0.2, y - s * 0.82, x + s * 0.58, y], '#8d8478', s);
      poly(c, [x - s * 0.55, y, x - s * 0.1, y - s * 0.75, x - s * 0.02, y], '#b3a996', s, false);
      rect(c, x - s * 0.18, y - s * 0.34, s * 0.36, s * 0.34, '#6f655a', s);
      c.fillStyle = '#1e1610';
      c.beginPath();
      c.arc(x, y - s * 0.17, s * 0.11, Math.PI, 0);
      c.lineTo(x + s * 0.11, y);
      c.lineTo(x - s * 0.11, y);
      c.fill();
      c.fillStyle = `rgba(255,170,60,${0.55 + Math.sin(t * 3) * 0.15})`;
      c.fillRect(x - s * 0.05, y - s * 0.12, s * 0.1, s * 0.12);
      flag(c, x + s * 0.2, y - s * 0.82, s * 0.8, col, t);
      break;
    }
    case 'mine':
      poly(c, [x - s * 0.42, y, x, y - s * 0.4, x + s * 0.42, y], '#8a7c66', s);
      c.fillStyle = '#1e1610';
      c.beginPath();
      c.arc(x, y - s * 0.08, s * 0.1, Math.PI, 0);
      c.lineTo(x + s * 0.1, y);
      c.lineTo(x - s * 0.1, y);
      c.fill();
      c.strokeStyle = WOOD;
      c.lineWidth = Math.max(1, s / 16);
      c.beginPath();
      c.moveTo(x - s * 0.12, y);
      c.lineTo(x - s * 0.12, y - s * 0.2);
      c.lineTo(x + s * 0.12, y - s * 0.2);
      c.lineTo(x + s * 0.12, y);
      c.stroke();
      break;
    case 'outpost':
      tower(c, x, y, s * 0.2, s * 0.6, ROOF, s);
      flag(c, x, y - s * 0.82, s, col, t);
      break;
    case 'ruin': {
      const moss = '#9aa088';
      rect(c, x - s * 0.36, y - s * 0.5, s * 0.1, s * 0.5, moss, s);
      poly(c, [x - s * 0.12, y, x - s * 0.12, y - s * 0.62, x - s * 0.06, y - s * 0.55, x - s * 0.02, y - s * 0.68, x - s * 0.02, y], STONE_D, s);
      rect(c, x + s * 0.14, y - s * 0.3, s * 0.1, s * 0.3, moss, s);
      poly(c, [x - s * 0.42, y - s * 0.5, x - s * 0.08, y - s * 0.6, x - s * 0.06, y - s * 0.53, x - s * 0.42, y - s * 0.44], STONE, s);
      rect(c, x + s * 0.26, y - s * 0.1, s * 0.22, s * 0.1, STONE_D, s);
      break;
    }
    case 'barrow':
      c.beginPath();
      c.ellipse(x, y, s * 0.46, s * 0.3, 0, Math.PI, 0);
      c.fillStyle = '#6f8a4a';
      c.fill();
      outline(c, s);
      c.fillStyle = '#1e1610';
      c.fillRect(x - s * 0.06, y - s * 0.14, s * 0.12, s * 0.14);
      for (const dx of [-0.38, 0.3, 0.44]) rect(c, x + dx * s - s * 0.03, y - s * 0.26, s * 0.06, s * 0.24, STONE_D, s);
      break;
    case 'wizardTower': {
      poly(c, [x - s * 0.12, y, x - s * 0.08, y - s * 0.72, x + s * 0.08, y - s * 0.72, x + s * 0.12, y], '#cfc8bc', s);
      poly(c, [x - s * 0.13, y - s * 0.72, x, y - s * 1.0, x + s * 0.13, y - s * 0.72], '#34406e', s);
      c.fillStyle = `rgba(255,220,120,${0.7 + Math.sin(t * 2) * 0.2})`;
      c.fillRect(x - s * 0.03, y - s * 0.55, s * 0.06, s * 0.08);
      const pulse = 0.6 + Math.sin(t * 2.4) * 0.25;
      const g = c.createRadialGradient(x, y - s * 1.02, 0, x, y - s * 1.02, s * 0.22);
      g.addColorStop(0, `rgba(220,230,255,${pulse})`);
      g.addColorStop(1, 'rgba(160,180,255,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y - s * 1.02, s * 0.22, 0, Math.PI * 2);
      c.fill();
      break;
    }
    case 'orcCamp':
      poly(c, [x - s * 0.45, y, x - s * 0.25, y - s * 0.34, x - s * 0.05, y], '#6e5638', s);
      poly(c, [x + s * 0.05, y, x + s * 0.27, y - s * 0.42, x + s * 0.49, y], '#5e4a30', s);
      if (!look.cleared) fire(c, x, y, s, t);
      c.strokeStyle = '#2a1e14';
      c.lineWidth = Math.max(1, s / 16);
      c.beginPath();
      for (const dx of [-0.52, -0.3, 0.32, 0.54]) {
        c.moveTo(x + dx * s, y + s * 0.02);
        c.lineTo(x + dx * s + s * 0.03, y - s * 0.2);
      }
      c.stroke();
      flag(c, x + s * 0.27, y - s * 0.42, s * 0.9, '#8a1f1a', t);
      break;
    case 'stronghold': {
      const dark = '#2e2826';
      poly(c, [x - s * 0.55, y, x - s * 0.55, y - s * 0.42, x - s * 0.45, y - s * 0.52, x - s * 0.35, y - s * 0.42, x - s * 0.35, y - s * 0.3, x + s * 0.35, y - s * 0.3, x + s * 0.35, y - s * 0.42, x + s * 0.45, y - s * 0.52, x + s * 0.55, y - s * 0.42, x + s * 0.55, y], dark, s);
      poly(c, [x - s * 0.16, y - s * 0.3, x - s * 0.16, y - s * 0.8, x - s * 0.06, y - s * 0.7, x, y - s * 1.0, x + s * 0.06, y - s * 0.7, x + s * 0.16, y - s * 0.8, x + s * 0.16, y - s * 0.3], '#3a3230', s);
      if (!look.cleared) {
        c.fillStyle = `rgba(230,70,30,${0.75 + Math.sin(t * 5) * 0.15})`;
        c.fillRect(x - s * 0.03, y - s * 0.62, s * 0.06, s * 0.08);
        c.fillRect(x - s * 0.08, y - s * 0.14, s * 0.16, s * 0.14);
        c.fillRect(x - s * 0.47, y - s * 0.3, s * 0.05, s * 0.06);
        c.fillRect(x + s * 0.42, y - s * 0.3, s * 0.05, s * 0.06);
      }
      smoke(c, x + s * 0.05, y - s * 1.0, s * 1.3, t, true);
      break;
    }
    case 'banditCamp':
      poly(c, [x - s * 0.4, y, x - s * 0.15, y - s * 0.38, x + s * 0.1, y], '#5a5a36', s);
      if (!look.cleared) fire(c, x + s * 0.28, y, s * 0.8, t);
      c.strokeStyle = '#3a2a1a';
      c.lineWidth = Math.max(1, s / 18);
      c.beginPath();
      c.moveTo(x + s * 0.12, y - s * 0.35);
      c.lineTo(x + s * 0.44, y);
      c.moveTo(x + s * 0.44, y - s * 0.35);
      c.lineTo(x + s * 0.12, y);
      c.stroke();
      break;
    case 'academy': {
      // A walled monastery: a hall with a sweeping roof and a bell tower.
      rect(c, x - s * 0.42, y - s * 0.28, s * 0.84, s * 0.28, STONE, s);
      poly(c, [x - s * 0.5, y - s * 0.28, x - s * 0.2, y - s * 0.5, x + s * 0.2, y - s * 0.5, x + s * 0.5, y - s * 0.28], '#5a3b2a', s);
      tower(c, x + s * 0.28, y - s * 0.02, s * 0.14, s * 0.55, '#5a3b2a', s);
      c.strokeStyle = INK;
      c.lineWidth = Math.max(1, s / 18);
      c.beginPath();
      c.moveTo(x - s * 0.12, y - s * 0.55);
      c.lineTo(x - s * 0.12, y - s * 0.75);
      c.moveTo(x - s * 0.2, y - s * 0.68);
      c.lineTo(x - s * 0.04, y - s * 0.68);
      c.moveTo(x - s * 0.2, y - s * 0.75);
      c.lineTo(x - s * 0.04, y - s * 0.6);
      c.stroke();
      break;
    }
    case 'ferry':
      c.strokeStyle = '#5b7f92';
      c.lineWidth = Math.max(1, s / 22);
      c.beginPath();
      c.moveTo(x - s * 0.4, y + s * 0.02);
      c.quadraticCurveTo(x - s * 0.2, y - s * 0.04, x, y + s * 0.02);
      c.quadraticCurveTo(x + s * 0.2, y + s * 0.08, x + s * 0.4, y + s * 0.02);
      c.stroke();
      poly(c, [x - s * 0.3, y - s * 0.12, x + s * 0.3, y - s * 0.12, x + s * 0.22, y - s * 0.02, x - s * 0.22, y - s * 0.02], WOOD, s);
      rect(c, x + s * 0.32, y - s * 0.4, s * 0.05, s * 0.4, WOOD, s);
      break;
  }
  if (site.port && (site.kind === 'city' || site.kind === 'town' || site.kind === 'village' || site.kind === 'elvenHaven' || site.kind === 'port')) anchorBadge(c, x + s * 0.48, y - s * 0.08, s);
  if (look.cleared && site.hostile) {
    smoke(c, x - s * 0.1, y - s * 0.3, s, t);
    c.strokeStyle = 'rgba(40,20,10,0.8)';
    c.lineWidth = Math.max(1.5, s / 12);
    c.beginPath();
    c.moveTo(x - s * 0.2, y - s * 0.5);
    c.lineTo(x + s * 0.2, y - s * 0.1);
    c.moveTo(x + s * 0.2, y - s * 0.5);
    c.lineTo(x - s * 0.2, y - s * 0.1);
    c.stroke();
  }
  if (look.rumoured) {
    c.globalAlpha = 1;
    c.strokeStyle = 'rgba(60,40,20,0.7)';
    c.setLineDash([3, 3]);
    c.lineWidth = 1;
    c.beginPath();
    c.arc(x, y - s * 0.35, s * 0.62, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
  }
  c.restore();
}

function elvenTower(c: Ctx, x: number, y: number, s: number, t: number) {
  const g = c.createRadialGradient(x, y - s * 0.5, 0, x, y - s * 0.5, s * 0.5);
  g.addColorStop(0, `rgba(255,240,180,${0.28 + Math.sin(t * 1.5) * 0.08})`);
  g.addColorStop(1, 'rgba(255,240,180,0)');
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y - s * 0.5, s * 0.5, 0, Math.PI * 2);
  c.fill();
  poly(c, [x - s * 0.1, y, x - s * 0.06, y - s * 0.7, x + s * 0.06, y - s * 0.7, x + s * 0.1, y], '#efe9d8', s);
  c.fillStyle = 'rgba(80,110,140,0.8)';
  c.fillRect(x - s * 0.02, y - s * 0.5, s * 0.04, s * 0.09);
  c.beginPath();
  c.ellipse(x, y - s * 0.8, s * 0.13, s * 0.17, 0, 0, Math.PI * 2);
  c.fillStyle = '#7fa860';
  c.fill();
  outline(c, s);
  c.fillStyle = '#e8cf6e';
  c.beginPath();
  c.arc(x, y - s * 0.93, s * 0.025, 0, Math.PI * 2);
  c.fill();
}

// ---------------------------------------------------------------------------
// The party and the bands
// ---------------------------------------------------------------------------

export interface PartyLook {
  color: string;
  aboard: boolean;
  /** Member roles for the little figures (tactical zoom). */
  figures: ('caster' | 'archer' | 'fighter')[];
  t: number;
}

export function drawParty(c: Ctx, x: number, y: number, s: number, look: PartyLook): void {
  c.save();
  if (look.aboard) {
    groundShadow(c, x, y, s, 0.5);
    const bob = Math.sin(look.t * 2) * s * 0.03;
    poly(c, [x - s * 0.48, y - s * 0.16 + bob, x + s * 0.48, y - s * 0.16 + bob, x + s * 0.32, y + bob, x - s * 0.34, y + bob], '#6b4a2c', s);
    c.strokeStyle = INK;
    c.lineWidth = Math.max(1, s / 20);
    c.beginPath();
    c.moveTo(x, y - s * 0.16 + bob);
    c.lineTo(x, y - s * 0.95 + bob);
    c.stroke();
    poly(c, [x + s * 0.03, y - s * 0.9 + bob, x + s * 0.38, y - s * 0.28 + bob, x + s * 0.03, y - s * 0.25 + bob], '#efe4c6', s);
    poly(c, [x + s * 0.03, y - s * 0.62 + bob, x + s * 0.24, y - s * 0.5 + bob, x + s * 0.03, y - s * 0.48 + bob], look.color, s, false);
    flag(c, x, y - s * 0.95 + bob, s * 0.9, look.color, look.t);
    c.restore();
    return;
  }
  groundShadow(c, x, y, s, 0.42);
  const n = look.figures.length;
  if (n && s >= 30) {
    // Little painted miniatures around the standard.
    look.figures.forEach((f, k) => {
      const a = Math.PI * (0.15 + (0.7 * (k + 0.5)) / n);
      const fx = x - Math.cos(a) * s * 0.34;
      const fy = y + Math.sin(a) * s * 0.08 - s * 0.02;
      const col = f === 'caster' ? '#5d3fa3' : f === 'archer' ? '#3c6e2f' : '#2c4f8f';
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(fx - s * 0.06, fy);
      c.lineTo(fx - s * 0.04, fy - s * 0.17);
      c.lineTo(fx + s * 0.04, fy - s * 0.17);
      c.lineTo(fx + s * 0.06, fy);
      c.closePath();
      c.fill();
      outline(c, s * 0.7);
      c.fillStyle = '#e8c9a0';
      c.beginPath();
      c.arc(fx, fy - s * 0.22, s * 0.045, 0, Math.PI * 2);
      c.fill();
      outline(c, s * 0.7);
    });
  }
  // The company's standard.
  c.strokeStyle = '#3a2614';
  c.lineWidth = Math.max(1.5, s / 14);
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x, y - s);
  c.stroke();
  const t = look.t;
  const w1 = Math.sin(t * 3.1) * s * 0.04;
  const w2 = Math.sin(t * 3.1 + 1.3) * s * 0.05;
  c.beginPath();
  c.moveTo(x, y - s);
  c.quadraticCurveTo(x + s * 0.25, y - s + w1, x + s * 0.5, y - s * 0.96 + w2);
  c.lineTo(x + s * 0.38, y - s * 0.82 + w2 * 0.5);
  c.lineTo(x + s * 0.5, y - s * 0.66 + w2);
  c.quadraticCurveTo(x + s * 0.25, y - s * 0.7 + w1, x, y - s * 0.66);
  c.closePath();
  c.fillStyle = look.color;
  c.fill();
  outline(c, s);
  // Emblem: a white star.
  c.fillStyle = '#f7efdc';
  c.beginPath();
  const sx = x + s * 0.2;
  const sy = y - s * 0.83 + w1 * 0.6;
  for (let k = 0; k < 10; k++) {
    const r = k % 2 ? s * 0.035 : s * 0.08;
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    c[k ? 'lineTo' : 'moveTo'](sx + Math.cos(a) * r, sy + Math.sin(a) * r);
  }
  c.closePath();
  c.fill();
  c.fillStyle = '#e9c66a';
  c.beginPath();
  c.arc(x, y - s * 1.02, s * 0.05, 0, Math.PI * 2);
  c.fill();
  outline(c, s);
  c.restore();
}

const THREAT_COLORS: Record<ThreatKind, string> = {
  orcWarband: '#8a1f1a',
  goblinRaiders: '#5f6a1e',
  bandits: '#6b4a2a',
  troll: '#5e5a52',
  cultists: '#4a2a6a',
};

export function drawThreat(c: Ctx, kind: ThreatKind, x: number, y: number, s: number, hunting: boolean, t: number): void {
  c.save();
  if (hunting) {
    const p = 0.5 + Math.sin(t * 5) * 0.3;
    const g = c.createRadialGradient(x, y - s * 0.45, s * 0.2, x, y - s * 0.45, s * 0.8);
    g.addColorStop(0, `rgba(220,40,20,${0.45 * p})`);
    g.addColorStop(1, 'rgba(220,40,20,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y - s * 0.45, s * 0.8, 0, Math.PI * 2);
    c.fill();
  }
  groundShadow(c, x, y, s, 0.3);
  // A war-shield.
  c.beginPath();
  c.moveTo(x - s * 0.3, y - s * 0.85);
  c.lineTo(x + s * 0.3, y - s * 0.85);
  c.lineTo(x + s * 0.3, y - s * 0.45);
  c.quadraticCurveTo(x + s * 0.28, y - s * 0.1, x, y);
  c.quadraticCurveTo(x - s * 0.28, y - s * 0.1, x - s * 0.3, y - s * 0.45);
  c.closePath();
  c.fillStyle = THREAT_COLORS[kind];
  c.fill();
  c.strokeStyle = '#1a120a';
  c.lineWidth = Math.max(1.2, s / 14);
  c.stroke();
  c.strokeStyle = '#f0e0c0';
  c.fillStyle = '#f0e0c0';
  c.lineWidth = Math.max(1, s / 14);
  const cx = x;
  const cy = y - s * 0.48;
  c.beginPath();
  switch (kind) {
    case 'orcWarband':
      c.moveTo(cx - s * 0.15, cy - s * 0.18);
      c.lineTo(cx + s * 0.15, cy + s * 0.18);
      c.moveTo(cx + s * 0.15, cy - s * 0.18);
      c.lineTo(cx - s * 0.15, cy + s * 0.18);
      c.stroke();
      break;
    case 'goblinRaiders':
      c.moveTo(cx, cy - s * 0.22);
      c.lineTo(cx, cy + s * 0.2);
      c.stroke();
      c.beginPath();
      c.moveTo(cx - s * 0.07, cy - s * 0.1);
      c.lineTo(cx, cy - s * 0.25);
      c.lineTo(cx + s * 0.07, cy - s * 0.1);
      c.fill();
      break;
    case 'bandits':
      c.moveTo(cx, cy - s * 0.22);
      c.lineTo(cx, cy + s * 0.1);
      c.moveTo(cx - s * 0.1, cy + s * 0.04);
      c.lineTo(cx + s * 0.1, cy + s * 0.04);
      c.moveTo(cx, cy + s * 0.04);
      c.lineTo(cx, cy + s * 0.2);
      c.stroke();
      break;
    case 'troll':
      c.arc(cx, cy - s * 0.04, s * 0.12, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.moveTo(cx - s * 0.04, cy + s * 0.06);
      c.lineTo(cx - s * 0.1, cy + s * 0.22);
      c.stroke();
      break;
    case 'cultists':
      c.moveTo(cx, cy - s * 0.22);
      c.quadraticCurveTo(cx + s * 0.16, cy, cx, cy + s * 0.18);
      c.quadraticCurveTo(cx - s * 0.16, cy, cx, cy - s * 0.22);
      c.fill();
      break;
  }
  c.restore();
}
