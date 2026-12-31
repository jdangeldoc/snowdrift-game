import type { SpriteBank } from '../sprites';
import {
  Snow3DField,
  type BonusAudioEvents,
  type BonusGame,
  type BonusHudInfo,
  type BonusInput,
} from './bonusTypes';

type RailHazardKind = 'drift' | 'icicle' | 'switch';

interface RailHazard {
  id: number;
  z: number;
  kind: RailHazardKind;
  side: -1 | 0 | 1; // 0 = center rail, -1/+1 = switch side
  cleared: boolean;
  hit: boolean;
}

const ROUTE_END = 1000;

export class TrainBonusGame implements BonusGame {
  readonly id = 'train' as const;

  private snow3d = new Snow3DField(240);
  private hazards: RailHazard[] = [];
  private sparks: Array<{ x: number; y: number; vx: number; vy: number; color: string; life: number }> = [];

  private dist = 0;
  private mph = 56;
  private armor = 3;
  private score = 0;
  private time = 0;
  private shake = 0;
  private popupText = '';
  private popupTimer = 0;
  private finished = false;
  private failed = false;
  private pendingAudio: { chime?: boolean; thud?: boolean; whoosh?: boolean } = {};

  constructor() {
    this.reset();
  }

  reset(): void {
    this.dist = 0;
    this.mph = 56;
    this.armor = 3;
    this.score = 0;
    this.time = 0;
    this.shake = 0;
    this.sparks = [];
    this.finished = false;
    this.failed = false;
    this.pendingAudio = {};
    this.hazards = [];
    let id = 1;
    const kinds: RailHazardKind[] = ['drift', 'icicle', 'switch'];
    for (let z = 110; z < ROUTE_END - 80; z += 78) {
      const kind = kinds[(id - 1) % 3];
      this.hazards.push({
        id: id++,
        z: z + Math.random() * 16,
        kind,
        side: kind === 'switch' ? (id % 2 === 0 ? 1 : -1) : 0,
        cleared: false,
        hit: false,
      });
    }
    this.popupText = '🚂 Click / Tap Snowdrifts, Hanging Icicles & Red Switches ahead of the train!';
    this.popupTimer = 4.0;
  }

  private projectHazard(hz: RailHazard, w: number, h: number): { sx: number; sy: number; scale: number } | null {
    const zRel = hz.z - this.dist;
    if (zRel <= 2 || zRel > 130) return null;
    const horizonY = h * 0.4;
    const persp = 1 / (0.14 + zRel * 0.055);
    const groundY = horizonY + (h - horizonY) * (1 / (1 + zRel * 0.11));
    const sx = w * 0.5 + hz.side * persp * 95;
    const sy = hz.kind === 'icicle' ? horizonY + (groundY - horizonY) * 0.28 : groundY - persp * 12;
    return { sx, sy, scale: persp };
  }

  onActionClick(x: number, y: number, width: number, height: number): void {
    if (this.finished) return;
    // Clear the nearest visible hazard within generous click/tap radius (or nearest approaching hazard on Space!)
    let best: { hz: RailHazard; sx: number; sy: number } | null = null;
    let bestDist = Infinity;

    for (const hz of this.hazards) {
      if (hz.cleared || hz.hit) continue;
      const proj = this.projectHazard(hz, width, height);
      if (!proj) continue;
      const d = Math.hypot(proj.sx - x, proj.sy - y);
      const hitRad = Math.max(85, proj.scale * 38);
      if (d < hitRad && d < bestDist) {
        best = { hz, sx: proj.sx, sy: proj.sy };
        bestDist = d;
      }
    }

    // Also allow Spacebar (center click) to clear the closest approaching hazard within 70m!
    if (!best && Math.hypot(x - width * 0.5, y - height * 0.5) < 10) {
      const next = this.hazards.find((hz) => !hz.cleared && !hz.hit && hz.z - this.dist > 2 && hz.z - this.dist < 75);
      if (next) {
        const proj = this.projectHazard(next, width, height);
        if (proj) best = { hz: next, sx: proj.sx, sy: proj.sy };
      }
    }

    if (best) {
      best.hz.cleared = true;
      const pts = best.hz.kind === 'switch' ? 400 : 320;
      this.score += pts;
      this.mph = Math.min(74, this.mph + 2.5);
      this.pendingAudio.chime = true;
      this.pendingAudio.whoosh = true;
      this.popupText =
        best.hz.kind === 'switch'
          ? `🟢 TRACK SWITCH FLIPPED! +${pts}`
          : best.hz.kind === 'icicle'
            ? `🧊 ICICLE SHATTERED! +${pts}`
            : `💨 RAIL DRIFT BLASTED! +${pts}`;
      this.popupTimer = 1.4;

      for (let k = 0; k < 20; k++) {
        this.sparks.push({
          x: best.sx,
          y: best.sy,
          vx: (Math.random() - 0.5) * 260,
          vy: -80 - Math.random() * 170,
          color: best.hz.kind === 'switch' ? '#34d399' : best.hz.kind === 'icicle' ? '#7dd3fc' : '#ffffff',
          life: 0.65,
        });
      }
    }
  }

  update(dt: number, input: BonusInput, width: number, height: number): BonusAudioEvents {
    this.time += dt;
    if (this.popupTimer > 0) this.popupTimer = Math.max(0, this.popupTimer - dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 22);

    const audio: BonusAudioEvents = {
      windLevel: 0.45,
      scrapeLevel: 0,
      engineLevel: this.finished ? 0.1 : 0.48,
      fireCrackle: 0,
      chime: this.pendingAudio.chime,
      thud: this.pendingAudio.thud,
      whoosh: this.pendingAudio.whoosh,
    };
    this.pendingAudio = {};

    this.snow3d.update(dt, this.finished ? 0.15 : 1.55, Math.sin(this.time * 0.7) * 0.25, 0.2);

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 320 * dt;
      if (s.life <= 0) this.sparks.splice(i, 1);
    }

    if (this.finished) return audio;

    // Sweeping cursor swiftly over rail snowdrifts also blasts them clear!
    if (input.pointerSpeed > 180) {
      for (const hz of this.hazards) {
        if (hz.cleared || hz.hit || hz.kind !== 'drift') continue;
        const proj = this.projectHazard(hz, width, height);
        if (proj && Math.hypot(proj.sx - input.pointerX, proj.sy - input.pointerY) < 72) {
          this.onActionClick(proj.sx, proj.sy, width, height);
        }
      }
    }

    this.mph = Math.min(72, this.mph + dt * 1.1);
    this.dist += this.mph * 0.56 * dt;
    this.score += this.mph * dt * 4.5;

    // Check collisions when train reaches an uncleared hazard
    for (const hz of this.hazards) {
      if (hz.cleared || hz.hit) continue;
      if (hz.z <= this.dist + 5) {
        hz.hit = true;
        this.armor--;
        this.mph = Math.max(38, this.mph - 16);
        this.shake = 15;
        audio.thud = true;
        this.popupText =
          hz.kind === 'switch'
            ? '💥 MISSED RED SWITCH! Train jolted!'
            : hz.kind === 'icicle'
              ? '💥 ICICLE SMASHED CAB GLASS!'
              : '💥 SLAMMED INTO RAIL SNOWDRIFT!';
        this.popupTimer = 2.2;
        if (this.armor <= 0) {
          this.finished = true;
          this.failed = true;
        }
      }
    }

    if (!this.failed && this.dist >= ROUTE_END) {
      this.dist = ROUTE_END;
      this.finished = true;
      this.failed = false;
      this.score += 1500 + this.armor * 300;
      audio.chime = true;
    }

    return audio;
  }

  render(ctx: CanvasRenderingContext2D, w: number, h: number, sprites: SpriteBank): void {
    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 2 : 0;
    const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 2 : 0;
    const horizonY = h * 0.4;

    ctx.save();
    ctx.translate(sx, sy);

    // 1. Starry Midnight Mountain Sky
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 20);
    sky.addColorStop(0, '#070f21');
    sky.addColorStop(1, '#1b3556');
    ctx.fillStyle = sky;
    ctx.fillRect(-20, -20, w + 40, horizonY + 40);

    // Snowy alpine valley ground
    const gnd = ctx.createLinearGradient(0, horizonY, 0, h);
    gnd.addColorStop(0, '#b5c8dc');
    gnd.addColorStop(1, '#eef5fc');
    ctx.fillStyle = gnd;
    ctx.fillRect(-20, horizonY, w + 40, h - horizonY + 20);

    // 2. Perspective Railroad Ballast, Wooden Ties & Gleaming Steel Rails
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(w * 0.46, horizonY);
    ctx.lineTo(w * 0.54, horizonY);
    ctx.lineTo(w * 0.82, h);
    ctx.lineTo(w * 0.18, h);
    ctx.closePath();
    ctx.fill();

    // Animated wooden railroad ties rushing toward cab
    for (let s = 1; s <= 26; s++) {
      const zRel = ((s * 5 - (this.dist % 5)) + 130) % 130;
      if (zRel < 2) continue;
      const persp = 1 / (0.14 + zRel * 0.055);
      const y = horizonY + (h - horizonY) * (1 / (1 + zRel * 0.11));
      const halfW = persp * 62;
      ctx.strokeStyle = '#5c4033';
      ctx.lineWidth = Math.max(2, persp * 3.2);
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - halfW, y);
      ctx.lineTo(w * 0.5 + halfW, y);
      ctx.stroke();
    }

    // Gleaming steel rails
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w * 0.48, horizonY);
    ctx.lineTo(w * 0.28, h);
    ctx.moveTo(w * 0.52, horizonY);
    ctx.lineTo(w * 0.72, h);
    ctx.stroke();

    // Pine trees lining the alpine gorge
    const pineImg = sprites.get('prop_pine');
    for (let i = 0; i < 16; i++) {
      const zRel = ((i * 8.2 - (this.dist % 8.2)) + 130) % 130;
      if (zRel < 4) continue;
      const persp = 1 / (0.14 + zRel * 0.055);
      const y = horizonY + (h - horizonY) * (1 / (1 + zRel * 0.11));
      const th = persp * 68;
      for (const side of [-1, 1]) {
        const tx = w * 0.5 + side * (persp * 135 + 40);
        if (pineImg) {
          ctx.drawImage(pineImg, tx - th * 0.4, y - th, th * 0.8, th);
        }
      }
    }

    // 3. Draw Approaching Track Hazards (far -> near)
    const visible = [...this.hazards]
      .filter((hz) => !hz.hit && hz.z - this.dist > 2 && hz.z - this.dist < 130)
      .sort((a, b) => b.z - a.z);

    for (const hz of visible) {
      const proj = this.projectHazard(hz, w, h);
      if (!proj) continue;
      const { sx: hx, sy: hy, scale } = proj;
      const r = Math.max(16, scale * 22);

      if (hz.kind === 'drift' && !hz.cleared) {
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(hx, hy, r * 1.9, r * 0.85, 0, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.font = `700 ${Math.max(11, Math.round(r * 0.55))}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('TAP DRIFT!', hx, hy - r * 0.28);
      } else if (hz.kind === 'icicle' && !hz.cleared) {
        // Hanging overhead icy stalactite
        ctx.fillStyle = '#7dd3fc';
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(hx - r * 0.7, hy - r * 1.6);
        ctx.lineTo(hx + r * 0.7, hy - r * 1.6);
        ctx.lineTo(hx, hy + r * 0.8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.font = `700 ${Math.max(11, Math.round(r * 0.52))}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('TAP ICICLE!', hx, hy - r * 0.6);
      } else if (hz.kind === 'switch') {
        ctx.fillStyle = '#334155';
        ctx.fillRect(hx - 4, hy - r * 1.4, 8, r * 1.5);
        ctx.fillStyle = hz.cleared ? '#22c55e' : '#ef4444';
        ctx.beginPath();
        ctx.arc(hx, hy - r * 1.5, Math.max(10, r * 0.55), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        if (!hz.cleared) {
          ctx.fillStyle = '#fecaca';
          ctx.font = `700 ${Math.max(10, Math.round(r * 0.48))}px Inter, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText('FLIP!', hx, hy - r * 2.2);
        }
      }
    }

    // 4. Sparks & Dense 3D Snow
    for (const s of this.sparks) {
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    this.snow3d.render(ctx, w, h, 1.35);

    // 5. Steam Locomotive Cab Front Silhouette & Glowing Headlight Cone
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.8);
    ctx.lineTo(w * 0.25, h * 0.76);
    ctx.lineTo(w * 0.75, h * 0.76);
    ctx.lineTo(w, h * 0.8);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Brass boiler rim + armor hearts on cab dash
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w * 0.25, h * 0.76);
    ctx.lineTo(w * 0.75, h * 0.76);
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.font = '700 14px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      `LOCOMOTIVE ARMOR: ${'❤️'.repeat(Math.max(0, this.armor))}${'🖤'.repeat(Math.max(0, 3 - this.armor))}`,
      w * 0.5,
      h * 0.83
    );

    ctx.restore();

    if (this.popupTimer > 0 && this.popupText) {
      ctx.save();
      const alpha = Math.min(1, this.popupTimer * 1.4);
      ctx.font = w < 540 ? '700 12px Inter, sans-serif' : '700 15px Inter, sans-serif';
      const tw = Math.min(w - 44, ctx.measureText(this.popupText).width + 32);
      ctx.fillStyle = `rgba(15, 23, 42, ${(0.84 * alpha).toFixed(3)})`;
      ctx.beginPath();
      ctx.roundRect(w * 0.5 - tw * 0.5, h * 0.14, tw, 36, 18);
      ctx.fill();
      ctx.fillStyle = `rgba(248, 250, 252, ${alpha.toFixed(3)})`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.popupText, w * 0.5, h * 0.14 + 18, tw - 18);
      ctx.restore();
    }
  }

  getHudInfo(): BonusHudInfo {
    const pct = Math.min(100, Math.round((this.dist / ROUTE_END) * 100));
    return {
      title: 'BLIZZARD TRAIN EXPRESS',
      phaseLabel: this.failed
        ? '💥 Train Halted!'
        : this.finished
          ? '🚂 Arrived at Summit Station!'
          : `🚂 Alpine Express (${this.armor}/3 Armor)`,
      progressPct: pct,
      score: Math.round(this.score),
      speedLabel: `${Math.round(this.mph)} mph`,
      hint: 'Tap / Click Snowdrifts, Hanging Icicles & Red Switches ahead of the speeding locomotive!',
      finished: this.finished,
      failed: this.failed,
      finishTitle: this.failed ? '🚂 Derailed by the Blizzard!' : '🚂 Grand Summit Station Reached!',
      finishSubtitle: this.failed
        ? 'Tap incoming snowdrifts, hanging icicles, and red switches early to keep the locomotive rolling!'
        : `You guided the Blizzard Express safely through every alpine hazard (${Math.round(this.score).toLocaleString()} pts) and earned the 🚂 Blizzard Express Snowglobe!`,
      nextActionLabel: 'Continue →',
    };
  }
}
