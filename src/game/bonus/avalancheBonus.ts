import type { SpriteBank } from '../sprites';
import type { BonusAudioEvents, BonusGame, BonusHudInfo, BonusInput } from './bonusTypes';

interface CorniceTarget {
  id: number;
  xFrac: number; // 0.14..0.86
  yFrac: number; // 0.22..0.52
  radius: number;
  stability: number; // 0..1 (countdown pressure!)
  detonated: boolean;
  fuseTimer: number; // >0 while dynamite stick is fizzing
  blastProgress: number; // 0..1 roaring avalanche cascade down cliff
}

interface BlastParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FlyingStick {
  x: number;
  y: number;
  tx: number;
  ty: number;
  targetId: number;
  progress: number;
}

const TOTAL_WAVES = 3;

export class AvalancheBonusGame implements BonusGame {
  readonly id = 'avalanche' as const;

  private targets: CorniceTarget[] = [];
  private particles: BlastParticle[] = [];
  private sticks: FlyingStick[] = [];
  private flakes: Array<{ x: number; y: number; r: number; vy: number; vx: number }> = [];

  private nextId = 1;
  private wave = 1;
  private clearedCount = 0;
  private totalTargets = 12;
  private timeLeft = 45;
  private time = 0;
  private score = 0;
  private chainCount = 0;
  private shake = 0;
  private aimX = 0.5;
  private aimY = 0.36;
  private convoyX = 0.12;
  private popupText = '';
  private popupTimer = 0;
  private pendingAudio: { thud?: boolean; chime?: boolean; whoosh?: boolean } = {};

  private finished = false;
  private failed = false;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.targets = [];
    this.particles = [];
    this.sticks = [];
    this.flakes = Array.from({ length: 110 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.5 + Math.random() * 2.5,
      vy: 0.08 + Math.random() * 0.14,
      vx: -0.04 + Math.random() * 0.08,
    }));
    this.wave = 1;
    this.clearedCount = 0;
    this.totalTargets = 12;
    this.timeLeft = 45;
    this.time = 0;
    this.score = 0;
    this.chainCount = 0;
    this.shake = 0;
    this.aimX = 0.5;
    this.aimY = 0.36;
    this.convoyX = 0.08;
    this.finished = false;
    this.failed = false;
    this.pendingAudio = {};
    this.spawnWave(1);
    this.popupText = '🧨 Click / Tap glowing unstable snow cornices to blast controlled avalanches!';
    this.popupTimer = 3.8;
  }

  private spawnWave(waveNum: number): void {
    this.targets = [];
    const count = 4;
    for (let i = 0; i < count; i++) {
      const baseSlot = 0.16 + (i / (count - 1)) * 0.68;
      this.targets.push({
        id: this.nextId++,
        xFrac: baseSlot + (Math.random() - 0.5) * 0.07,
        yFrac: 0.25 + ((i + waveNum) % 2) * 0.13 + Math.random() * 0.06,
        radius: 36 - waveNum * 2,
        stability: 1.0,
        detonated: false,
        fuseTimer: 0,
        blastProgress: 0,
      });
    }
  }

  onActionClick(x: number, y: number, width: number, height: number): void {
    if (this.finished) return;
    const nx = x / Math.max(1, width);
    const ny = y / Math.max(1, height);
    this.aimX = nx;
    this.aimY = ny;

    // Find closest active cornice target within generous tap radius
    let best: CorniceTarget | null = null;
    let bestDist = Infinity;
    for (const t of this.targets) {
      if (t.detonated || t.fuseTimer > 0) continue;
      const d = Math.hypot(t.xFrac * width - x, t.yFrac * height - y);
      if (d < Math.max(76, t.radius * 2.2) && d < bestDist) {
        best = t;
        bestDist = d;
      }
    }

    if (best) {
      this.sticks.push({
        x: width * 0.5,
        y: height * 0.92,
        tx: best.xFrac * width,
        ty: best.yFrac * height,
        targetId: best.id,
        progress: 0,
      });
      this.pendingAudio.whoosh = true;
    }
  }

  private detonateTarget(t: CorniceTarget, width: number, height: number, isChain: boolean): void {
    if (t.detonated) return;
    t.detonated = true;
    t.fuseTimer = 0;
    t.blastProgress = 0.01;
    this.clearedCount++;
    this.chainCount = isChain ? this.chainCount + 1 : 1;

    const pts = (isChain ? 550 : 350) * this.chainCount;
    this.score += pts;
    this.shake = Math.max(this.shake, isChain ? 14 : 9.5);
    this.pendingAudio.thud = true;
    if (isChain) this.pendingAudio.chime = true;

    const cx = t.xFrac * width;
    const cy = t.yFrac * height;
    this.popupText =
      this.chainCount >= 2
        ? `💥 CHAIN AVALANCHE x${this.chainCount}! +${pts}`
        : `🧨 BOOM! Controlled Avalanche! +${pts}`;
    this.popupTimer = 1.9;

    // Fiery dynamite flash + massive roaring snow explosion burst!
    for (let k = 0; k < 42; k++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 80 + Math.random() * 260;
      const isFire = k < 14;
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 28,
        y: cy + (Math.random() - 0.5) * 20,
        vx: Math.cos(ang) * spd,
        vy: isFire ? Math.sin(ang) * spd - 60 : Math.abs(Math.sin(ang) * spd) * 0.7 + 40,
        size: isFire ? 5 + Math.random() * 7 : 4 + Math.random() * 8,
        color: isFire ? (k % 2 === 0 ? '#f97316' : '#fef08a') : k % 3 === 0 ? '#bae6fd' : '#f8fafc',
        life: 0,
        maxLife: isFire ? 0.45 + Math.random() * 0.25 : 1.0 + Math.random() * 0.5,
      });
    }

    // Chain-detonate nearby unstable cornices within 260px!
    for (const other of this.targets) {
      if (other.id === t.id || other.detonated || other.fuseTimer > 0) continue;
      const dist = Math.hypot((other.xFrac - t.xFrac) * width, (other.yFrac - t.yFrac) * height);
      if (dist < 265) {
        other.fuseTimer = 0.28; // crisp chain-reaction delay!
      }
    }
  }

  update(dt: number, input: BonusInput, width: number, height: number): BonusAudioEvents {
    this.time += dt;
    if (this.popupTimer > 0) this.popupTimer = Math.max(0, this.popupTimer - dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 24);

    const audio: BonusAudioEvents = {
      windLevel: 0.34,
      scrapeLevel: 0,
      engineLevel: 0.12,
      fireCrackle: 0,
      thud: this.pendingAudio.thud,
      chime: this.pendingAudio.chime,
      whoosh: this.pendingAudio.whoosh,
    };
    this.pendingAudio = {};

    // Ambient snow
    for (const f of this.flakes) {
      f.y += f.vy * dt;
      f.x += f.vx * dt;
      if (f.y > 1.05) {
        f.y = -0.05;
        f.x = Math.random();
      }
      if (f.x < -0.05) f.x = 1.05;
      if (f.x > 1.05) f.x = -0.05;
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 290 * dt;
      if (p.life >= p.maxLife) this.particles.splice(i, 1);
    }

    if (this.finished) return audio;

    // Aim reticle follows pointer or keyboard
    if (input.pointerX > 0 && input.pointerY > 0) {
      this.aimX = input.pointerX / Math.max(1, width);
      this.aimY = input.pointerY / Math.max(1, height);
    }
    if (input.leftKey) this.aimX = Math.max(0.08, this.aimX - dt * 0.7);
    if (input.rightKey) this.aimX = Math.min(0.92, this.aimX + dt * 0.7);
    if (input.upKey) this.aimY = Math.max(0.15, this.aimY - dt * 0.6);
    if (input.downKey) this.aimY = Math.min(0.65, this.aimY + dt * 0.6);

    // Countdown & convoy progress along mountain highway
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    this.convoyX = (this.convoyX + dt * 0.045) % 1.05;

    // Flying dynamite sticks
    for (let i = this.sticks.length - 1; i >= 0; i--) {
      const st = this.sticks[i];
      st.progress += dt * 4.5;
      if (st.progress >= 1) {
        const tgt = this.targets.find((t) => t.id === st.targetId);
        if (tgt && !tgt.detonated) {
          tgt.fuseTimer = 0.22;
        }
        this.sticks.splice(i, 1);
      }
    }

    // Update cornice fuses & roaring avalanche waves
    let remainingInWave = 0;
    for (const t of this.targets) {
      if (t.detonated) {
        if (t.blastProgress < 1) {
          t.blastProgress = Math.min(1, t.blastProgress + dt * 0.95);
          audio.scrapeLevel = Math.max(audio.scrapeLevel, 0.5);
        }
        continue;
      }
      remainingInWave++;
      if (t.fuseTimer > 0) {
        t.fuseTimer -= dt;
        if (t.fuseTimer <= 0) {
          this.detonateTarget(t, width, height, this.targets.some((o) => o.detonated && o.blastProgress < 0.6));
        }
      }
    }

    // Advance waves!
    if (remainingInWave === 0 && this.targets.every((t) => t.blastProgress >= 0.75)) {
      if (this.wave < TOTAL_WAVES) {
        this.wave++;
        this.score += 500;
        this.chainCount = 0;
        this.spawnWave(this.wave);
        audio.chime = true;
        this.popupText = `🏔️ Ridge ${this.wave} of ${TOTAL_WAVES}! Blast the next unstable snow overhangs!`;
        this.popupTimer = 2.6;
      } else {
        this.finished = true;
        this.failed = false;
        this.score += Math.round(this.timeLeft * 60) + 1200;
        audio.chime = true;
      }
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

    // 1. Dramatic Alpine Sunset Sky
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.78);
    sky.addColorStop(0, '#1e1036');
    sky.addColorStop(0.55, '#682852');
    sky.addColorStop(1, '#dc6d4a');
    ctx.fillStyle = sky;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    // 2. Towering Jagged Snowy Alpine Mountain Ridge
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(-20, h * 0.76);
    ctx.lineTo(w * 0.08, h * 0.24);
    ctx.lineTo(w * 0.26, h * 0.34);
    ctx.lineTo(w * 0.44, h * 0.17);
    ctx.lineTo(w * 0.62, h * 0.31);
    ctx.lineTo(w * 0.8, h * 0.19);
    ctx.lineTo(w * 1.04, h * 0.42);
    ctx.lineTo(w + 20, h * 0.76);
    ctx.closePath();
    ctx.fill();

    // Snow-draped alpine slopes
    const slopeGrad = ctx.createLinearGradient(0, h * 0.2, 0, h * 0.78);
    slopeGrad.addColorStop(0, '#f8fafc');
    slopeGrad.addColorStop(0.65, '#cbd5e1');
    slopeGrad.addColorStop(1, '#94a3b8');
    ctx.fillStyle = slopeGrad;
    ctx.beginPath();
    ctx.moveTo(-20, h * 0.76);
    ctx.lineTo(w * 0.08, h * 0.26);
    ctx.lineTo(w * 0.26, h * 0.36);
    ctx.lineTo(w * 0.44, h * 0.2);
    ctx.lineTo(w * 0.62, h * 0.33);
    ctx.lineTo(w * 0.8, h * 0.22);
    ctx.lineTo(w * 1.04, h * 0.45);
    ctx.lineTo(w + 20, h * 0.76);
    ctx.closePath();
    ctx.fill();

    // 3. Roaring White Cascading Avalanche Waves for Detonated Cornices!
    for (const t of this.targets) {
      if (!t.detonated) continue;
      const cx = t.xFrac * w;
      const cy = t.yFrac * h;
      const waveLen = t.blastProgress * (h * 0.52);
      const fade = 1 - t.blastProgress * 0.75;
      const avGrad = ctx.createLinearGradient(cx, cy, cx, cy + waveLen);
      avGrad.addColorStop(0, `rgba(255,255,255,${(0.9 * fade).toFixed(3)})`);
      avGrad.addColorStop(1, `rgba(186,230,253,0)`);
      ctx.fillStyle = avGrad;
      ctx.beginPath();
      ctx.moveTo(cx - t.radius * 0.8, cy);
      ctx.lineTo(cx + t.radius * 0.8, cy);
      ctx.lineTo(cx + t.radius * (1.5 + t.blastProgress * 2.4), cy + waveLen);
      ctx.lineTo(cx - t.radius * (1.5 + t.blastProgress * 2.4), cy + waveLen);
      ctx.closePath();
      ctx.fill();
    }

    // 4. Unstable Glowing Snow Cornice Targets
    for (const t of this.targets) {
      if (t.detonated) continue;
      const cx = t.xFrac * w;
      const cy = t.yFrac * h;
      const pulse = 0.8 + 0.2 * Math.sin(this.time * 10 + t.id);

      // Glowing amber-red target halo
      const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, t.radius * 1.8);
      halo.addColorStop(0, t.fuseTimer > 0 ? 'rgba(254, 240, 138, 0.85)' : `rgba(249, 115, 22, ${(0.55 * pulse).toFixed(3)})`);
      halo.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, t.radius * 1.8, 0, Math.PI * 2);
      ctx.fill();

      // Thick overhanging snow cornice mass
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(cx, cy, t.radius * 1.15, t.radius * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Glowing target crosshair + dynamite badge
      ctx.strokeStyle = t.fuseTimer > 0 ? '#fef08a' : '#ef4444';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, t.radius * 0.55 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = '700 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(t.fuseTimer > 0 ? '💥' : '🧨', cx, cy);
    }

    // 5. Flying Lit Dynamite Sticks
    for (const st of this.sticks) {
      const px = st.x + (st.tx - st.x) * st.progress;
      const py = st.y + (st.ty - st.y) * st.progress - Math.sin(st.progress * Math.PI) * 120;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(st.progress * 12);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-10, -4, 20, 8);
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(13, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 6. Mountain Highway & Rescue Convoy Below
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-20, h * 0.76, w + 40, h * 0.28);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.65)';
    for (let rx = 20; rx < w; rx += 56) {
      ctx.fillRect(rx, h * 0.85, 28, 4);
    }
    // Rescue Convoy trucks gliding along the highway
    for (let k = 0; k < 2; k++) {
      const tx = ((this.convoyX - k * 0.14 + 1.1) % 1.1 - 0.05) * w;
      const ty = h * 0.82;
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(tx, ty - 16, 44, 16);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(tx + 34, ty - 13, 8, 6);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(tx + 10, ty + 2, 5, 0, Math.PI * 2);
      ctx.arc(tx + 34, ty + 2, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. Blast & Snow Particles
    for (const p of this.particles) {
      const a = Math.max(0, 1 - p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 8. Falling snow
    ctx.fillStyle = 'rgba(248, 250, 252, 0.75)';
    for (const f of this.flakes) {
      ctx.beginPath();
      ctx.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 9. Aim Reticle
    const ax = this.aimX * w;
    const ay = this.aimY * h;
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.88)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ax, ay, 22, 0, Math.PI * 2);
    ctx.moveTo(ax - 30, ay);
    ctx.lineTo(ax - 12, ay);
    ctx.moveTo(ax + 12, ay);
    ctx.lineTo(ax + 30, ay);
    ctx.moveTo(ax, ay - 30);
    ctx.lineTo(ax, ay - 12);
    ctx.moveTo(ax, ay + 12);
    ctx.lineTo(ax, ay + 30);
    ctx.stroke();

    ctx.restore();

    // Popup banner
    if (this.popupTimer > 0 && this.popupText) {
      ctx.save();
      const alpha = Math.min(1, this.popupTimer * 1.4);
      ctx.font = w < 540 ? '700 12px Inter, sans-serif' : '700 15px Inter, sans-serif';
      const tw = Math.min(w - 44, ctx.measureText(this.popupText).width + 32);
      ctx.fillStyle = `rgba(15, 23, 42, ${(0.84 * alpha).toFixed(3)})`;
      ctx.beginPath();
      ctx.roundRect(w * 0.5 - tw * 0.5, h * 0.14, tw, 36, 18);
      ctx.fill();
      ctx.fillStyle = `rgba(254, 240, 138, ${alpha.toFixed(3)})`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.popupText, w * 0.5, h * 0.14 + 18, tw - 18);
      ctx.restore();
    }
  }

  getHudInfo(): BonusHudInfo {
    const pct = Math.min(100, Math.round((this.clearedCount / Math.max(1, this.totalTargets)) * 100));
    return {
      title: 'DYNAMITE AVALANCHE BLASTER',
      phaseLabel: `🧨 Ridge ${this.wave}/${TOTAL_WAVES} • ${Math.ceil(this.timeLeft)}s Left`,
      progressPct: pct,
      score: Math.round(this.score),
      speedLabel: `${this.clearedCount}/${this.totalTargets} Blasted`,
      hint: 'Click / Tap glowing unstable snow cornices — blast close ones for Chain-Reaction Avalanches!',
      finished: this.finished,
      failed: this.failed,
      finishTitle: this.failed ? '⏰ Time Up — Ridge Still Unstable!' : '🧨 Alpine Highway Safe & Clear!',
      finishSubtitle: this.failed
        ? 'Blasting nearby cornices together triggers massive x2/x3 chain avalanches — hit Replay to nail it!'
        : `You blasted all ${this.totalTargets} overhangs with roaring controlled avalanches (${Math.round(this.score).toLocaleString()} pts) and unlocked the 🧨 Avalanche Blaster Snowglobe!`,
      nextActionLabel: 'Continue →',
    };
  }
}
