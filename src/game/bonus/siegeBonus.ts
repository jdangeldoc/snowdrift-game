import type { SpriteBank } from '../sprites';
import type { BonusAudioEvents, BonusGame, BonusHudInfo, BonusInput } from './bonusTypes';

type CardKind = 'snowball' | 'boulder' | 'wall';

interface Raider {
  id: number;
  lane: 0 | 1 | 2;
  xFrac: number; // 1.0 -> 0.14 (fort!)
  kind: 'gremlin' | 'wraith' | 'yeti';
  hp: number;
  maxHp: number;
  speed: number;
  hitFlash: number;
}

interface DefenderShot {
  id: number;
  lane: 0 | 1 | 2;
  xFrac: number;
  kind: 'snowball' | 'boulder';
  radius: number;
  damage: number;
  pierce: boolean;
  hitIds: Set<number>;
}

interface IceWall {
  lane: 0 | 1 | 2;
  xFrac: number;
  hp: number;
  maxHp: number;
}

const CARD_COSTS: Record<CardKind, number> = {
  snowball: 2,
  boulder: 4,
  wall: 3,
};

const SIEGE_DURATION = 45;

export class SiegeBonusGame implements BonusGame {
  readonly id = 'siege' as const;

  private raiders: Raider[] = [];
  private shots: DefenderShot[] = [];
  private walls: IceWall[] = [];
  private flakes: Array<{ x: number; y: number; r: number; vy: number }> = [];

  private nextId = 1;
  private selectedCard: CardKind = 'snowball';
  private energy = 5;
  private fortHp = 3;
  private timeLeft = SIEGE_DURATION;
  private spawnTimer = 1.6;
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
    this.raiders = [];
    this.shots = [];
    this.walls = [];
    this.flakes = Array.from({ length: 90 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.5 + Math.random() * 2.4,
      vy: 0.08 + Math.random() * 0.14,
    }));
    this.selectedCard = 'snowball';
    this.energy = 6;
    this.fortHp = 3;
    this.timeLeft = SIEGE_DURATION;
    this.spawnTimer = 1.2;
    this.time = 0;
    this.score = 0;
    this.shake = 0;
    this.finished = false;
    this.failed = false;
    this.pendingAudio = {};
    this.popupText = '🏰 Pick a Card below, then Click / Tap any of the 3 lanes to defend the Cocoa Fort!';
    this.popupTimer = 4.0;
  }

  private getLaneY(lane: number, h: number): number {
    return h * (0.31 + lane * 0.185);
  }

  onActionClick(x: number, y: number, width: number, height: number): void {
    if (this.finished) return;

    // Check bottom tactical card bar clicks first (y >= 0.78*h)
    if (y >= height * 0.76) {
      const cardW = Math.min(165, (width - 44) / 3);
      const totalW = cardW * 3 + 20;
      const startX = (width - totalW) * 0.5;
      const cards: CardKind[] = ['snowball', 'boulder', 'wall'];
      for (let i = 0; i < 3; i++) {
        const cx0 = startX + i * (cardW + 10);
        if (x >= cx0 && x <= cx0 + cardW) {
          this.selectedCard = cards[i];
          this.pendingAudio.whoosh = true;
          return;
        }
      }
    }

    // Determine which of the 3 lanes was tapped/clicked!
    let bestLane: 0 | 1 | 2 = 1;
    let bestDist = Infinity;
    for (const lane of [0, 1, 2] as const) {
      const d = Math.abs(y - this.getLaneY(lane, height));
      if (d < bestDist) {
        bestDist = d;
        bestLane = lane;
      }
    }

    const cost = CARD_COSTS[this.selectedCard];
    if (this.energy < cost) {
      this.popupText = `⚡ Need ${cost} Snow Energy!`;
      this.popupTimer = 1.0;
      return;
    }

    this.energy -= cost;
    if (this.selectedCard === 'wall') {
      const placeX = Math.max(0.24, Math.min(0.68, x / Math.max(1, width)));
      this.walls.push({ lane: bestLane, xFrac: placeX, hp: 24, maxHp: 24 });
      this.pendingAudio.chime = true;
    } else if (this.selectedCard === 'boulder') {
      this.shots.push({
        id: this.nextId++,
        lane: bestLane,
        xFrac: 0.16,
        kind: 'boulder',
        radius: 26,
        damage: 16,
        pierce: true,
        hitIds: new Set(),
      });
      this.pendingAudio.whoosh = true;
      this.shake = 5;
    } else {
      this.shots.push({
        id: this.nextId++,
        lane: bestLane,
        xFrac: 0.16,
        kind: 'snowball',
        radius: 13,
        damage: 8,
        pierce: false,
        hitIds: new Set(),
      });
      this.pendingAudio.whoosh = true;
    }
  }

  update(dt: number, input: BonusInput, _width: number, _height: number): BonusAudioEvents {
    this.time += dt;
    if (this.popupTimer > 0) this.popupTimer = Math.max(0, this.popupTimer - dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 20);

    const audio: BonusAudioEvents = {
      windLevel: 0.28,
      scrapeLevel: 0,
      engineLevel: 0,
      fireCrackle: 0.25,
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

    if (this.finished) return audio;

    // Keyboard shortcuts: Left/Right cycle cards cleanly
    if (input.leftKey && this.selectedCard !== 'snowball') this.selectedCard = 'snowball';
    if (input.upKey && this.selectedCard !== 'boulder') this.selectedCard = 'boulder';
    if (input.rightKey && this.selectedCard !== 'wall') this.selectedCard = 'wall';

    this.timeLeft = Math.max(0, this.timeLeft - dt);
    this.energy = Math.min(10, this.energy + dt * 1.75);

    // Spawn waves of frost raiders across 3 lanes!
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const progress = 1 - this.timeLeft / SIEGE_DURATION;
      this.spawnTimer = Math.max(0.85, 2.1 - progress * 1.05);
      const lane = Math.floor(Math.random() * 3) as 0 | 1 | 2;
      const roll = Math.random();
      const kind: Raider['kind'] =
        progress > 0.45 && roll < 0.22 ? 'yeti' : roll < 0.52 ? 'wraith' : 'gremlin';
      const maxHp = kind === 'yeti' ? 24 : kind === 'wraith' ? 13 : 7;
      const speed = kind === 'yeti' ? 0.055 : kind === 'wraith' ? 0.08 : 0.11;
      this.raiders.push({
        id: this.nextId++,
        lane,
        xFrac: 1.02,
        kind,
        hp: maxHp,
        maxHp,
        speed,
        hitFlash: 0,
      });
    }

    // Move defender snowballs & giant boulders
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const sh = this.shots[i];
      sh.xFrac += (sh.kind === 'boulder' ? 0.42 : 0.65) * dt;
      let remove = sh.xFrac > 1.06;

      for (const r of this.raiders) {
        if (r.lane !== sh.lane || sh.hitIds.has(r.id)) continue;
        if (Math.abs(r.xFrac - sh.xFrac) < (sh.kind === 'boulder' ? 0.055 : 0.038)) {
          sh.hitIds.add(r.id);
          r.hp -= sh.damage;
          r.hitFlash = 0.22;
          r.xFrac += sh.kind === 'boulder' ? 0.06 : 0.025;
          audio.thud = true;
          if (!sh.pierce) {
            remove = true;
            break;
          }
        }
      }
      if (remove) this.shots.splice(i, 1);
    }

    // Update raiders vs. Ice Walls & Cocoa Fort
    for (let i = this.raiders.length - 1; i >= 0; i--) {
      const r = this.raiders[i];
      if (r.hitFlash > 0) r.hitFlash = Math.max(0, r.hitFlash - dt);
      if (r.hp <= 0) {
        this.score += r.kind === 'yeti' ? 450 : r.kind === 'wraith' ? 250 : 150;
        audio.chime = true;
        this.raiders.splice(i, 1);
        continue;
      }

      const blocker = this.walls.find(
        (wl) => wl.lane === r.lane && r.xFrac - wl.xFrac > 0 && r.xFrac - wl.xFrac < 0.045
      );
      if (blocker) {
        blocker.hp -= (r.kind === 'yeti' ? 9 : 4.5) * dt;
        if (blocker.hp <= 0) {
          const idx = this.walls.indexOf(blocker);
          if (idx >= 0) this.walls.splice(idx, 1);
        }
      } else {
        r.xFrac -= r.speed * dt;
      }

      if (r.xFrac <= 0.14) {
        this.fortHp--;
        this.shake = 14;
        audio.thud = true;
        this.popupText = `💥 ${r.kind.toUpperCase()} breached the Cocoa Fort! (${this.fortHp}/3 left)`;
        this.popupTimer = 2.0;
        this.raiders.splice(i, 1);
        if (this.fortHp <= 0) {
          this.finished = true;
          this.failed = true;
          return audio;
        }
      }
    }

    if (this.timeLeft <= 0) {
      this.finished = true;
      this.failed = false;
      this.score += 1500 + this.fortHp * 350;
      audio.chime = true;
    }

    return audio;
  }

  render(ctx: CanvasRenderingContext2D, w: number, h: number, sprites: SpriteBank): void {
    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 2 : 0;
    const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 2 : 0;

    ctx.save();
    ctx.translate(sx, sy);

    // 1. Royal Winter Night Arena Sky
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(0.5, '#1e293b');
    bg.addColorStop(1, '#0f172a');
    ctx.fillStyle = bg;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    // 2. Three Crisp Snowy Battle Lanes
    for (let lane = 0; lane < 3; lane++) {
      const ly = this.getLaneY(lane, h);
      const laneH = h * 0.145;
      ctx.fillStyle = lane % 2 === 0 ? 'rgba(226, 238, 250, 0.15)' : 'rgba(186, 230, 253, 0.1)';
      ctx.beginPath();
      ctx.roundRect(w * 0.12, ly - laneH * 0.5, w * 0.84, laneH, 16);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = 'rgba(148, 163, 184, 0.5)';
      ctx.font = '700 11px JetBrains Mono, monospace';
      ctx.fillText(`LANE ${lane + 1}`, w * 0.16, ly - laneH * 0.5 + 16);
    }

    // 3. Cozy Hot Cocoa Fort on the Left
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.roundRect(w * 0.03, h * 0.22, w * 0.11, h * 0.52, 16);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.font = '700 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🏰', w * 0.085, h * 0.44);
    ctx.font = '700 12px Inter, sans-serif';
    ctx.fillText('❤️'.repeat(Math.max(0, this.fortHp)), w * 0.085, h * 0.51);

    // 4. Ice Shield Walls
    for (const wl of this.walls) {
      const wx = wl.xFrac * w;
      const wy = this.getLaneY(wl.lane, h);
      const pct = Math.max(0.2, wl.hp / wl.maxHp);
      ctx.fillStyle = `rgba(56, 189, 248, ${(0.45 + pct * 0.45).toFixed(2)})`;
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(wx - 10, wy - 36, 20, 72, 6);
      ctx.fill();
      ctx.stroke();
    }

    // 5. Marching Frost Raiders
    for (const r of this.raiders) {
      const rx = r.xFrac * w;
      const ry = this.getLaneY(r.lane, h);
      const key =
        r.kind === 'yeti' ? 'monster_yeti' : r.kind === 'wraith' ? 'monster_wraith' : 'monster_gremlin';
      const img = sprites.get(key);
      const sz = r.kind === 'yeti' ? 76 : r.kind === 'wraith' ? 58 : 48;
      ctx.save();
      ctx.translate(rx, ry);
      if (r.hitFlash > 0) ctx.filter = 'brightness(1.9)';
      if (img) {
        ctx.drawImage(img, -sz * 0.5, -sz * 0.5, sz, sz);
      } else {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(0, 0, sz * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Mini HP bar
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(rx - 20, ry - sz * 0.5 - 8, 40, 5);
      ctx.fillStyle = r.kind === 'yeti' ? '#ef4444' : '#38bdf8';
      ctx.fillRect(rx - 20, ry - sz * 0.5 - 8, 40 * Math.max(0, r.hp / r.maxHp), 5);
    }

    // 6. Snowballs & Giant Rolling Boulders
    for (const sh of this.shots) {
      const px = sh.xFrac * w;
      const py = this.getLaneY(sh.lane, h);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(px, py, sh.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 7. Falling snow
    ctx.fillStyle = 'rgba(241, 245, 249, 0.68)';
    for (const f of this.flakes) {
      ctx.beginPath();
      ctx.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 8. Castle-Crush-Style Tactical Card Bar + Snow Energy Meter!
    const barY = h * 0.78;
    const cardW = Math.min(165, (w - 44) / 3);
    const totalW = cardW * 3 + 20;
    const startX = (w - totalW) * 0.5;

    // Energy meter right above cards
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.roundRect(startX, barY - 24, totalW, 14, 7);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.roundRect(startX + 2, barY - 22, (totalW - 4) * (this.energy / 10), 10, 5);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 10px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`⚡ SNOW ENERGY: ${Math.floor(this.energy)} / 10`, w * 0.5, barY - 14);

    const cards: Array<{ id: CardKind; label: string; cost: number; desc: string }> = [
      { id: 'snowball', label: '❄️ Snowball', cost: 2, desc: 'Fast volley' },
      { id: 'boulder', label: '🎳 Giant Roll', cost: 4, desc: 'Flattens lane!' },
      { id: 'wall', label: '🧊 Ice Wall', cost: 3, desc: 'Blocks raiders' },
    ];
    cards.forEach((c, idx) => {
      const cx0 = startX + idx * (cardW + 10);
      const selected = this.selectedCard === c.id;
      const affordable = this.energy >= c.cost;
      ctx.fillStyle = selected ? 'rgba(56, 189, 248, 0.28)' : 'rgba(15, 23, 42, 0.86)';
      ctx.strokeStyle = selected ? '#fde047' : affordable ? 'rgba(148,163,184,0.45)' : 'rgba(100,116,139,0.22)';
      ctx.lineWidth = selected ? 2.5 : 1.2;
      ctx.beginPath();
      ctx.roundRect(cx0, barY, cardW, 56, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = affordable ? '#f8fafc' : '#64748b';
      ctx.font = '700 12px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${c.label} (${c.cost})`, cx0 + cardW * 0.5, barY + 22);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 10px Inter, sans-serif';
      ctx.fillText(c.desc, cx0 + cardW * 0.5, barY + 41);
    });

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
    const pct = Math.min(100, Math.round(((SIEGE_DURATION - this.timeLeft) / SIEGE_DURATION) * 100));
    return {
      title: 'SNOWBALL FORT SIEGE',
      phaseLabel: `🏰 Defend Fort • ${Math.ceil(this.timeLeft)}s`,
      progressPct: pct,
      score: Math.round(this.score),
      speedLabel: `⚡ ${Math.floor(this.energy)}/10`,
      hint: 'Pick Snowball / Giant Roll / Ice Wall below, then tap any of the 3 lanes to launch!',
      finished: this.finished,
      failed: this.failed,
      finishTitle: this.failed ? '🏰 Fort Overrun by Raiders!' : '🏰 Cozy Cocoa Fort Defended!',
      finishSubtitle: this.failed
        ? 'Use Ice Walls to stall Giant Yetis and Giant Rolling Snowballs to flatten packed lanes!'
        : `You defended the Cocoa Fort for all 45 seconds (${Math.round(this.score).toLocaleString()} pts) and unlocked the 🏰 Cocoa Fort Snowglobe!`,
      nextActionLabel: 'Continue →',
    };
  }
}
