import type { SpriteBank } from '../sprites';
import type { BonusAudioEvents, BonusGame, BonusHudInfo, BonusInput } from './bonusTypes';

interface BoatTarget {
  gx: number;
  gy: number;
  rescued: boolean;
  pulse: number;
}

interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
}

const COLS = 22;
const ROWS = 14;
const HARBOR_TIME = 50;

export class IcebreakerBonusGame implements BonusGame {
  readonly id = 'icebreaker' as const;

  // 0 = open harbor water, 0.01..1.0 = solid cyan ice sheet (slowly refreezes!)
  private iceGrid = new Float32Array(COLS * ROWS);
  private boats: BoatTarget[] = [];
  private shards: Shard[] = [];
  private flakes: Array<{ x: number; y: number; r: number; vy: number }> = [];

  private shipX = 0.5;
  private shipY = 0.82;
  private shipAngle = -Math.PI * 0.5;
  private shipSpeed = 0;
  private rescued = 0;
  private timeLeft = HARBOR_TIME;
  private time = 0;
  private score = 0;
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
    this.iceGrid.fill(1.0);
    // Open starting harbor channel around tugboat
    for (let r = ROWS - 3; r < ROWS; r++) {
      for (let c = 9; c <= 12; c++) {
        this.iceGrid[r * COLS + c] = 0;
      }
    }
    this.boats = [
      { gx: 3, gy: 2, rescued: false, pulse: 0 },
      { gx: 18, gy: 2, rescued: false, pulse: 1.2 },
      { gx: 11, gy: 3, rescued: false, pulse: 2.4 },
      { gx: 4, gy: 8, rescued: false, pulse: 3.1 },
      { gx: 17, gy: 8, rescued: false, pulse: 4.5 },
    ];
    this.shards = [];
    this.flakes = Array.from({ length: 85 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.4 + Math.random() * 2.2,
      vy: 0.08 + Math.random() * 0.14,
    }));
    this.shipX = 0.5;
    this.shipY = 0.84;
    this.shipAngle = -Math.PI * 0.5;
    this.shipSpeed = 0;
    this.rescued = 0;
    this.timeLeft = HARBOR_TIME;
    this.time = 0;
    this.score = 0;
    this.shake = 0;
    this.finished = false;
    this.failed = false;
    this.pendingAudio = {};
    this.popupText = '🚢 Steer the Arctic Ice-Breaker to smash ice floes & rescue all 5 stranded sailboats!';
    this.popupTimer = 4.2;
  }

  onActionClick(_x: number, _y: number, _w: number, _h: number): void {
    // Steam-ram turbo burst!
    if (!this.finished) {
      this.shipSpeed = Math.min(0.45, this.shipSpeed + 0.14);
      this.pendingAudio.whoosh = true;
    }
  }

  update(dt: number, input: BonusInput, width: number, height: number): BonusAudioEvents {
    this.time += dt;
    if (this.popupTimer > 0) this.popupTimer = Math.max(0, this.popupTimer - dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 20);

    const audio: BonusAudioEvents = {
      windLevel: 0.3,
      scrapeLevel: 0,
      engineLevel: this.finished ? 0.08 : 0.36,
      fireCrackle: 0,
      chime: this.pendingAudio.chime,
      thud: this.pendingAudio.thud,
      whoosh: this.pendingAudio.whoosh,
    };
    this.pendingAudio = {};

    for (const f of this.flakes) {
      f.y += f.vy * dt;
      if (f.y > 1.04) {
        f.y = -0.04;
        f.x = Math.random();
      }
    }

    for (let i = this.shards.length - 1; i >= 0; i--) {
      const sh = this.shards[i];
      sh.life -= dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      if (sh.life <= 0) this.shards.splice(i, 1);
    }

    if (this.finished) return audio;

    this.timeLeft = Math.max(0, this.timeLeft - dt);

    // Steering toward cursor/finger OR WASD/Arrows!
    let dx = 0;
    let dy = 0;
    if (input.leftKey) dx -= 1;
    if (input.rightKey) dx += 1;
    if (input.upKey) dy -= 1;
    if (input.downKey) dy += 1;

    if (dx === 0 && dy === 0 && input.pointerX > 0 && input.pointerY > 0) {
      const tx = input.pointerX / Math.max(1, width);
      const ty = input.pointerY / Math.max(1, height);
      const ddx = tx - this.shipX;
      const ddy = ty - this.shipY;
      const d = Math.hypot(ddx, ddy);
      if (d > 0.025) {
        dx = ddx / d;
        dy = ddy / d;
      }
    } else if (dx !== 0 || dy !== 0) {
      const d = Math.hypot(dx, dy);
      dx /= d;
      dy /= d;
    }

    if (dx !== 0 || dy !== 0) {
      const targetAngle = Math.atan2(dy, dx);
      let diff = targetAngle - this.shipAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.shipAngle += diff * Math.min(1, dt * 7);
      this.shipSpeed += (0.28 - this.shipSpeed) * Math.min(1, dt * 4);
    } else {
      this.shipSpeed = Math.max(0, this.shipSpeed - dt * 0.45);
    }

    this.shipX = Math.max(0.05, Math.min(0.95, this.shipX + Math.cos(this.shipAngle) * this.shipSpeed * dt));
    this.shipY = Math.max(0.14, Math.min(0.92, this.shipY + Math.sin(this.shipAngle) * this.shipSpeed * dt));

    // Smash harbor ice cells right around the reinforced ice-breaker bow!
    const col = Math.min(COLS - 1, Math.max(0, Math.floor(this.shipX * COLS)));
    const row = Math.min(ROWS - 1, Math.max(0, Math.floor(((this.shipY - 0.1) / 0.85) * ROWS)));
    let brokeAny = false;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const rr = row + dr;
        const cc = col + dc;
        if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) continue;
        const idx = rr * COLS + cc;
        if (this.iceGrid[idx] > 0.15) {
          const hit = dr === 0 && dc === 0 ? 1.0 : 0.45;
          this.iceGrid[idx] = Math.max(0, this.iceGrid[idx] - hit);
          if (this.iceGrid[idx] <= 0.05) {
            this.iceGrid[idx] = 0;
            brokeAny = true;
            this.score += 35;
            const px = ((cc + 0.5) / COLS) * width;
            const py = (0.1 + ((rr + 0.5) / ROWS) * 0.85) * height;
            for (let k = 0; k < 5; k++) {
              this.shards.push({
                x: px,
                y: py,
                vx: (Math.random() - 0.5) * 180,
                vy: (Math.random() - 0.5) * 180,
                size: 4 + Math.random() * 5,
                life: 0.55,
              });
            }
          }
        }
      }
    }
    if (brokeAny) {
      audio.scrapeLevel = 0.55;
      this.shake = Math.max(this.shake, 3.2);
    }

    // Arctic cold slowly refreezes open harbor wake behind you!
    for (let i = 0; i < this.iceGrid.length; i++) {
      if (this.iceGrid[i] < 1.0) {
        this.iceGrid[i] = Math.min(1.0, this.iceGrid[i] + dt * 0.025);
      }
    }

    // Check sailboat rescues!
    for (const b of this.boats) {
      b.pulse += dt * 4;
      if (b.rescued) continue;
      const bx = (b.gx + 0.5) / COLS;
      const by = 0.1 + ((b.gy + 0.5) / ROWS) * 0.85;
      if (Math.hypot(this.shipX - bx, this.shipY - by) < 0.075) {
        b.rescued = true;
        this.rescued++;
        this.score += 650;
        audio.chime = true;
        this.popupText = `⛵ Sailboat Rescued! (${this.rescued}/${this.boats.length}) +650`;
        this.popupTimer = 2.0;
      }
    }

    if (this.rescued >= this.boats.length) {
      this.finished = true;
      this.failed = false;
      this.score += Math.round(this.timeLeft * 50) + 1200;
      audio.chime = true;
    } else if (this.timeLeft <= 0) {
      this.finished = true;
      this.failed = true;
      audio.thud = true;
    }

    return audio;
  }

  render(ctx: CanvasRenderingContext2D, w: number, h: number, _sprites: SpriteBank): void {
    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 2 : 0;
    const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 2 : 0;

    ctx.save();
    ctx.translate(sx, sy);

    // 1. Deep Arctic Harbor Water
    const water = ctx.createLinearGradient(0, 0, 0, h);
    water.addColorStop(0, '#07243b');
    water.addColorStop(1, '#0c3b5e');
    ctx.fillStyle = water;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    // 2. Geometric Ice Floe Grid!
    const topY = h * 0.1;
    const gridH = h * 0.85;
    const cw = w / COLS;
    const ch = gridH / ROWS;

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const val = this.iceGrid[r * COLS + c];
        if (val <= 0.04) continue;
        const x = c * cw;
        const y = topY + r * ch;
        ctx.fillStyle =
          val > 0.72
            ? `rgba(186, 230, 253, ${(0.55 + val * 0.35).toFixed(2)})`
            : `rgba(56, 189, 248, ${(val * 0.52).toFixed(2)})`;
        ctx.fillRect(x + 1, y + 1, cw - 2, ch - 2);
        if (val > 0.65) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 1.5, y + 1.5, cw - 3, ch - 3);
        }
      }
    }

    // 3. Stranded Golden Sailboats
    for (const b of this.boats) {
      if (b.rescued) continue;
      const bx = ((b.gx + 0.5) / COLS) * w;
      const by = topY + ((b.gy + 0.5) / ROWS) * gridH;
      const p = 0.8 + 0.2 * Math.sin(b.pulse);

      const halo = ctx.createRadialGradient(bx, by, 4, bx, by, 38 * p);
      halo.addColorStop(0, 'rgba(253, 224, 71, 0.7)');
      halo.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(bx, by, 38 * p, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '28px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⛵', bx, by);
    }

    // 4. Chunky Red Arctic Ice-Breaker Tugboat
    const px = this.shipX * w;
    const py = this.shipY * h;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(this.shipAngle);

    // Foamy harbor wake
    ctx.fillStyle = 'rgba(224, 242, 254, 0.35)';
    ctx.beginPath();
    ctx.moveTo(-22, -10);
    ctx.lineTo(-56, -22);
    ctx.lineTo(-56, 22);
    ctx.lineTo(-22, 10);
    ctx.closePath();
    ctx.fill();

    // Reinforced steel red hull pointing right (+X)
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(28, 0);
    ctx.lineTo(10, -15);
    ctx.lineTo(-24, -14);
    ctx.lineTo(-24, 14);
    ctx.lineTo(10, 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // White bridge wheelhouse + amber searchlight
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-12, -8, 16, 16);
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(14, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 5. Shattered Ice Shards & Snow
    ctx.fillStyle = '#e0f2fe';
    for (const sh of this.shards) {
      ctx.fillRect(sh.x - sh.size * 0.5, sh.y - sh.size * 0.5, sh.size, sh.size);
    }
    ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
    for (const f of this.flakes) {
      ctx.beginPath();
      ctx.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    if (this.popupTimer > 0 && this.popupText) {
      ctx.save();
      const alpha = Math.min(1, this.popupTimer * 1.4);
      ctx.font = w < 540 ? '700 12px Inter, sans-serif' : '700 15px Inter, sans-serif';
      const tw = Math.min(w - 44, ctx.measureText(this.popupText).width + 32);
      ctx.fillStyle = `rgba(15, 23, 42, ${(0.84 * alpha).toFixed(3)})`;
      ctx.beginPath();
      ctx.roundRect(w * 0.5 - tw * 0.5, h * 0.13, tw, 36, 18);
      ctx.fill();
      ctx.fillStyle = `rgba(254, 240, 138, ${alpha.toFixed(3)})`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.popupText, w * 0.5, h * 0.13 + 18, tw - 18);
      ctx.restore();
    }
  }

  getHudInfo(): BonusHudInfo {
    const pct = Math.min(100, Math.round((this.rescued / Math.max(1, this.boats.length)) * 100));
    return {
      title: 'FROZEN HARBOR ICE-BREAKER',
      phaseLabel: `🚢 Rescued ${this.rescued}/${this.boats.length} • ${Math.ceil(this.timeLeft)}s`,
      progressPct: pct,
      score: Math.round(this.score),
      speedLabel: `${Math.round(this.shipSpeed * 65)} kt`,
      hint: 'Steer with Mouse / Finger or WASD to smash ice floes & rescue all 5 stranded sailboats!',
      finished: this.finished,
      failed: this.failed,
      finishTitle: this.failed ? '🧊 Harbor Froze Over!' : '🚢 All 5 Sailboats Rescued!',
      finishSubtitle: this.failed
        ? 'Tap / Click for a steam-ram burst to smash thick floes faster — hit Replay!'
        : `You carved through the frozen harbor and saved every sailboat (${Math.round(this.score).toLocaleString()} pts), unlocking the 🚢 Arctic Ice-Breaker Snowglobe!`,
      nextActionLabel: 'Continue →',
    };
  }
}
