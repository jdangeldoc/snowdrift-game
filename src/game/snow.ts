import type { LedgeConfig, LedgeState, SnowParticle } from './types';

const COL_WIDTH = 5;
const MAX_PARTICLES = 2600;

export function evalCurveOffset(cfg: LedgeConfig, t: number): number {
  const amp = cfg.curveAmp ?? 0;
  if (!cfg.curve || amp === 0) return 0;
  if (cfg.curve === 'arch') {
    return -Math.sin(t * Math.PI) * amp;
  }
  if (cfg.curve === 'wave') {
    return -Math.sin(t * Math.PI * 2) * amp;
  }
  if (cfg.curve === 'dip') {
    return Math.sin(t * Math.PI) * amp;
  }
  return 0;
}

export class SnowWorld {
  ledges: LedgeState[] = [];
  particles: SnowParticle[] = [];
  private particleCursor = 0;

  width = 1280;
  height = 720;

  constructor() {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 2,
        kind: 'snow',
        alpha: 1,
        life: 0,
        maxLife: 1,
        mass: 0,
        windFactor: 1,
        wobblePhase: Math.random() * Math.PI * 2,
      });
    }
  }

  buildLedges(configs: LedgeConfig[], width: number, height: number, preserveSnow = false): void {
    this.width = width;
    this.height = height;

    const oldLedges = preserveSnow ? this.ledges : [];
    this.ledges = configs.map((cfg, idx) => {
      const x = Math.round(cfg.xStart * width);
      const xEnd = Math.round(cfg.xEnd * width);
      const ledgeWidth = Math.max(80, xEnd - x);
      const y = Math.round(cfg.y * height);
      const cols = Math.max(16, Math.floor(ledgeWidth / COL_WIDTH));

      const baseY = new Float32Array(cols);
      for (let i = 0; i < cols; i++) {
        const t = cols > 1 ? i / (cols - 1) : 0.5;
        baseY[i] = y + evalCurveOffset(cfg, t);
      }

      const powder = new Float32Array(cols);
      const packed = new Float32Array(cols);
      const blueSnow = new Float32Array(cols);
      const purpleSnow = new Float32Array(cols);
      const ice = new Float32Array(cols);
      const wetness = new Float32Array(cols);
      const wetSheen = new Float32Array(cols);
      const salt = new Float32Array(cols);

      if (preserveSnow && oldLedges[idx]) {
        const old = oldLedges[idx];
        for (let i = 0; i < cols; i++) {
          const srcIdx = Math.min(old.cols - 1, Math.floor((i / cols) * old.cols));
          powder[i] = old.powder[srcIdx];
          packed[i] = old.packed[srcIdx];
          blueSnow[i] = old.blueSnow[srcIdx];
          purpleSnow[i] = old.purpleSnow[srcIdx];
          ice[i] = old.ice[srcIdx];
          wetness[i] = old.wetness[srcIdx];
          wetSheen[i] = old.wetSheen[srcIdx];
          salt[i] = old.salt[srcIdx];
        }
      }

      return {
        config: cfg,
        x,
        y,
        width: ledgeWidth,
        colWidth: ledgeWidth / cols,
        cols,
        baseY,
        powder,
        packed,
        blueSnow,
        purpleSnow,
        ice,
        wetness,
        wetSheen,
        salt,
        clearFlash: 0,
        wasClear: true,
      };
    });
  }

  /** Get exact curved base surface Y at any world X along this ledge */
  getBaseYAtX(ledge: LedgeState, x: number): number {
    const col = Math.min(ledge.cols - 1, Math.max(0, Math.floor((x - ledge.x) / ledge.colWidth)));
    return ledge.baseY[col];
  }

  getTotalDepth(ledge: LedgeState, col: number): number {
    return (
      ledge.powder[col] +
      ledge.packed[col] +
      ledge.blueSnow[col] +
      ledge.purpleSnow[col] +
      ledge.ice[col]
    );
  }

  /** World screen Y of the very top of snow/ice at column `col` */
  getSnowTopY(ledge: LedgeState, col: number): number {
    return ledge.baseY[col] - this.getTotalDepth(ledge, col);
  }

  seedInitialDrift(
    amount = 15,
    heavyRatio = 0,
    icePatches = 0,
    blueSnowPatches = 0,
    purpleRatio = 0
  ): void {
    for (const ledge of this.ledges) {
      for (let i = 0; i < ledge.cols; i++) {
        const t = i / (ledge.cols - 1);
        const edgeFade = purpleRatio > 0.5 ? 0.48 + 0.52 * Math.sin(t * Math.PI) : Math.sin(t * Math.PI);
        const wave = 0.78 + 0.22 * Math.sin(t * 9.5 + ledge.y * 0.02);
        const h = amount * edgeFade * wave;
        if (purpleRatio > 0) {
          ledge.purpleSnow[i] = h * purpleRatio;
          const rest = h * (1 - purpleRatio);
          ledge.powder[i] = rest * (1 - heavyRatio * 0.65);
          ledge.packed[i] = rest * heavyRatio * 0.65;
        } else {
          ledge.powder[i] = h * (1 - heavyRatio * 0.65);
          ledge.packed[i] = h * heavyRatio * 0.65;
        }
      }

      for (let p = 0; p < icePatches; p++) {
        const center = Math.floor(ledge.cols * (0.18 + ((p + 0.5) / Math.max(1, icePatches)) * 0.64));
        const halfW = Math.max(8, Math.floor(ledge.cols * 0.1));
        for (let i = Math.max(2, center - halfW); i < Math.min(ledge.cols - 2, center + halfW); i++) {
          const edge = 1 - Math.abs(i - center) / halfW;
          ledge.ice[i] = Math.max(ledge.ice[i], 6.5 + edge * 6.0);
        }
      }

      // Ultra-light airy pale-blue snow patches (ONLY the Air Blower can blow them!)
      for (let b = 0; b < blueSnowPatches; b++) {
        const center = Math.floor(ledge.cols * (0.24 + ((b + 0.35) / Math.max(1, blueSnowPatches)) * 0.54));
        const halfW = Math.max(7, Math.floor(ledge.cols * 0.095));
        for (let i = Math.max(2, center - halfW); i < Math.min(ledge.cols - 2, center + halfW); i++) {
          const edge = 1 - Math.abs(i - center) / halfW;
          ledge.blueSnow[i] = Math.max(ledge.blueSnow[i], 7.0 + edge * 8.5);
        }
      }

      ledge.wasClear = false;
    }
  }

  clearParticles(): void {
    for (const p of this.particles) {
      p.active = false;
    }
  }

  spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    kind: SnowParticle['kind'],
    maxLife = 4,
    mass = 0,
    windFactor = 1
  ): void {
    for (let attempt = 0; attempt < 36; attempt++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      if (!p.active || attempt === 35) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = vx;
        p.vy = vy;
        p.size = size;
        p.kind = kind;
        p.alpha = 1;
        p.life = 0;
        p.maxLife = maxLife;
        p.mass = mass;
        p.windFactor = windFactor;
        p.wobblePhase = Math.random() * Math.PI * 2;
        return;
      }
    }
  }

  depositSnow(ledge: LedgeState, col: number, amount: number, isHeavy = false): void {
    const weights = [0.14, 0.22, 0.28, 0.22, 0.14];
    const maxCap = ledge.config.maxDepth * 1.45;
    for (let o = -2; o <= 2; o++) {
      const idx = col + o;
      if (idx < 0 || idx >= ledge.cols) continue;
      const add = amount * weights[o + 2];
      const cur = this.getTotalDepth(ledge, idx);
      if (cur >= maxCap) continue;
      if (isHeavy) {
        ledge.packed[idx] += add * 0.65;
        ledge.powder[idx] += add * 0.35;
      } else {
        ledge.powder[idx] += add;
      }
    }
  }

  depositBlueSnow(ledge: LedgeState, col: number, amount: number): void {
    const weights = [0.14, 0.22, 0.28, 0.22, 0.14];
    const maxCap = ledge.config.maxDepth * 1.45;
    for (let o = -2; o <= 2; o++) {
      const idx = col + o;
      if (idx < 0 || idx >= ledge.cols) continue;
      if (this.getTotalDepth(ledge, idx) >= maxCap) continue;
      ledge.blueSnow[idx] += amount * weights[o + 2];
    }
  }

  depositPurpleSnow(ledge: LedgeState, col: number, amount: number): void {
    const weights = [0.14, 0.22, 0.28, 0.22, 0.14];
    const maxCap = ledge.config.maxDepth * 1.45;
    for (let o = -2; o <= 2; o++) {
      const idx = col + o;
      if (idx < 0 || idx >= ledge.cols) continue;
      if (this.getTotalDepth(ledge, idx) >= maxCap) continue;
      ledge.purpleSnow[idx] += amount * weights[o + 2];
    }
  }

  depositIce(ledge: LedgeState, col: number, amount: number, spread = 3): void {
    for (let o = -spread; o <= spread; o++) {
      const idx = col + o;
      if (idx < 0 || idx >= ledge.cols) continue;
      const falloff = 1 - Math.abs(o) / (spread + 1);
      ledge.ice[idx] = Math.min(18, ledge.ice[idx] + amount * falloff);
      ledge.wetness[idx] = Math.min(1, ledge.wetness[idx] + 0.22 * falloff);
    }
  }

  /** Cryo Ice Pick: shatters a wide continuous cyan ice slab in ONE glittering burst! */
  triggerCryoShatterAt(
    ledge: LedgeState,
    centerX: number,
    radius = 150
  ): { iceShattered: number; totalRemoved: number } {
    let iceShattered = 0;
    let totalRemoved = 0;
    const minCol = Math.max(0, Math.floor((centerX - radius - ledge.x) / ledge.colWidth));
    const maxCol = Math.min(ledge.cols - 1, Math.ceil((centerX + radius - ledge.x) / ledge.colWidth));
    for (let c = minCol; c <= maxCol; c++) {
      const cx = ledge.x + (c + 0.5) * ledge.colWidth;
      const d = Math.abs(cx - centerX);
      if (d > radius) continue;
      const falloff = Math.pow(1 - d / radius, 0.4);
      const takeI = ledge.ice[c];
      const takePk = ledge.packed[c] * 0.45 * falloff;
      const takeP = ledge.powder[c] * 0.25 * falloff;
      ledge.ice[c] = 0;
      ledge.packed[c] -= takePk;
      ledge.powder[c] -= takeP;
      iceShattered += takeI;
      totalRemoved += takeI + takePk + takeP;
    }

    const baseY = this.getBaseYAtX(ledge, centerX);
    for (let k = 0; k < 28; k++) {
      const ang = -Math.PI * 0.1 - Math.random() * Math.PI * 0.8;
      const spd = 120 + Math.random() * 230;
      this.spawnParticle(
        centerX + (Math.random() - 0.5) * Math.min(radius, 120),
        baseY - 8 - Math.random() * 14,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - 40,
        3.2 + Math.random() * 3.2,
        k % 4 === 0 ? 'spark' : 'ice_shard',
        0.75 + Math.random() * 0.4,
        0,
        0.2
      );
    }
    return { iceShattered, totalRemoved };
  }

  /** Tool Alchemy: Salt + Heater Flame triggers a massive 210px FLASH STEAM BLAST! */
  triggerSteamBlastAt(ledge: LedgeState, centerX: number, radius = 210): number {
    let removed = 0;
    const minCol = Math.max(0, Math.floor((centerX - radius - ledge.x) / ledge.colWidth));
    const maxCol = Math.min(ledge.cols - 1, Math.ceil((centerX + radius - ledge.x) / ledge.colWidth));
    for (let c = minCol; c <= maxCol; c++) {
      const cx = ledge.x + (c + 0.5) * ledge.colWidth;
      const d = Math.abs(cx - centerX);
      if (d > radius) continue;
      const strength = Math.pow(1 - d / radius, 0.45);
      const takeI = ledge.ice[c] * Math.min(1, strength * 1.4);
      const takePk = ledge.packed[c] * Math.min(1, strength * 1.3);
      const takeP = ledge.powder[c] * Math.min(1, strength * 1.3);
      ledge.ice[c] = Math.max(0, ledge.ice[c] - takeI);
      ledge.packed[c] = Math.max(0, ledge.packed[c] - takePk);
      ledge.powder[c] = Math.max(0, ledge.powder[c] - takeP);
      ledge.salt[c] = Math.max(0, ledge.salt[c] - 0.75 * strength);
      ledge.wetness[c] = 0;
      ledge.wetSheen[c] = Math.min(1, ledge.wetSheen[c] + 0.92 * strength);
      removed += takeI + takePk + takeP;
    }

    const baseY = this.getBaseYAtX(ledge, centerX);
    for (let k = 0; k < 36; k++) {
      const ang = (k / 36) * Math.PI * 2;
      const spd = 75 + Math.random() * 195;
      this.spawnParticle(
        centerX + (Math.random() - 0.5) * 44,
        baseY - 8 - Math.random() * 18,
        Math.cos(ang) * spd,
        -Math.abs(Math.sin(ang) * spd) - 45,
        k % 3 === 0 ? 4.2 : 8 + Math.random() * 6,
        k % 3 === 0 ? 'warmth' : k % 2 === 0 ? 'steam' : 'fizz',
        0.75 + Math.random() * 0.5,
        0,
        0.35
      );
    }
    return removed;
  }

  /** Angle-of-repose relaxation, lateral wind drift, active salt melting, sleet freezing, and 92% Completion Snap! */
  stepHeightfields(
    dt: number,
    windX: number,
    freezing: boolean
  ): { newlyCleared: number; saltMelted: number; snappedLedges: Array<{ x: number; y: number }> } {
    let newlyCleared = 0;
    let saltMelted = 0;
    const snappedLedges: Array<{ x: number; y: number }> = [];
    const reposePowder = 1.45;
    const relaxRate = Math.min(0.45, dt * 16);
    const windShift = windX * dt * 0.011;

    for (const ledge of this.ledges) {
      const { cols, baseY, powder, packed, blueSnow, purpleSnow, ice, wetness, wetSheen, salt } = ledge;
      if (ledge.clearFlash > 0) {
        ledge.clearFlash = Math.max(0, ledge.clearFlash - dt * 1.6);
      }

      // Pass 1: Smooth angle of repose respecting snow thickness on curved surfaces
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < cols - 1; i++) {
          const hA = powder[i] + packed[i];
          const hB = powder[i + 1] + packed[i + 1];
          // Gentle downhill pull along curved slopes + local pile leveling
          const slopeBias = (baseY[i + 1] - baseY[i]) * 0.22;
          const diff = hA - hB + slopeBias;
          if (diff > reposePowder && powder[i] > 0.05) {
            const flow = Math.min(powder[i], (diff - reposePowder) * relaxRate);
            powder[i] -= flow;
            powder[i + 1] += flow;
          } else if (-diff > reposePowder && powder[i + 1] > 0.05) {
            const flow = Math.min(powder[i + 1], (-diff - reposePowder) * relaxRate);
            powder[i + 1] -= flow;
            powder[i] += flow;
          }
        }
      }

      // Edge spill-off
      if (powder[0] > 3.2) {
        const spill = (powder[0] - 3.2) * Math.min(0.55, dt * 9);
        powder[0] -= spill;
        if (Math.random() < spill * 0.65) {
          this.spawnParticle(
            ledge.x - 2,
            baseY[0] - Math.min(16, powder[0]),
            -35 - Math.random() * 40 + windX * 0.28,
            -12 + Math.random() * 20,
            2.5 + Math.random() * 1.8,
            'spray',
            2.1,
            0.75,
            0.5
          );
        }
      }
      if (powder[cols - 1] > 3.2) {
        const spill = (powder[cols - 1] - 3.2) * Math.min(0.55, dt * 9);
        powder[cols - 1] -= spill;
        if (Math.random() < spill * 0.65) {
          this.spawnParticle(
            ledge.x + ledge.width + 2,
            baseY[cols - 1] - Math.min(16, powder[cols - 1]),
            35 + Math.random() * 40 + windX * 0.28,
            -12 + Math.random() * 20,
            2.5 + Math.random() * 1.8,
            'spray',
            2.1,
            0.75,
            0.5
          );
        }
      }

      // Pass 2: Wind lateral drift
      if (Math.abs(windX) > 40) {
        const dir = windX > 0 ? 1 : -1;
        const mag = Math.min(0.32, Math.abs(windShift));
        if (dir > 0) {
          for (let i = cols - 2; i >= 0; i--) {
            if (ice[i] > 1.2) continue;
            const move = powder[i] * mag;
            powder[i] -= move;
            powder[i + 1] += move;
          }
        } else {
          for (let i = 1; i < cols; i++) {
            if (ice[i] > 1.2) continue;
            const move = powder[i] * mag;
            powder[i] -= move;
            powder[i - 1] += move;
          }
        }
      }

      // Pass 3: Active rock-salt melts MORE ice + a little snow!
      let totalSnow = 0;
      let totalBlue = 0;
      let totalPurple = 0;
      for (let i = 0; i < cols; i++) {
        if (salt[i] > 0.02) {
          const power = 0.75 + salt[i] * 1.65;
          const mIce = Math.min(ice[i], 26 * power * dt);
          const mPow = Math.min(powder[i], 2.4 * power * dt);
          const mPack = Math.min(packed[i], 1.2 * power * dt);
          ice[i] -= mIce;
          powder[i] -= mPow;
          packed[i] -= mPack;
          wetness[i] = Math.max(0, wetness[i] - dt * 2.4);
          const melted = mIce + mPow + mPack;
          saltMelted += melted;
          if (melted > 0.01) {
            wetSheen[i] = Math.min(1, wetSheen[i] + melted * 0.14);
          }

          salt[i] = Math.max(0, salt[i] - dt * (melted > 0.01 ? 0.34 : 0.16));

          if (melted > 0.01 && Math.random() < dt * 8) {
            const cx = ledge.x + (i + 0.5) * ledge.colWidth;
            const sy = this.getSnowTopY(ledge, i);
            this.spawnParticle(
              cx + (Math.random() - 0.5) * 6,
              sy - 2,
              (Math.random() - 0.5) * 28,
              -30 - Math.random() * 38,
              2.4 + Math.random() * 1.8,
              mIce > 0.01 ? 'fizz' : 'steam',
              0.55 + Math.random() * 0.35,
              0,
              0.2
            );
          }
        } else if (wetness[i] > 0.08) {
          if (freezing) {
            const freezeAmt = Math.min(wetness[i], dt * 0.65);
            wetness[i] -= freezeAmt;
            ice[i] = Math.min(18, ice[i] + freezeAmt * 14);
          } else {
            wetness[i] = Math.max(0, wetness[i] - dt * 0.03);
          }
        }

        // Melted wet-sheen trails evaporate slowly OR visibly refreeze into frost veins during a Freezing Snap!
        if (wetSheen[i] > 0.01) {
          if (freezing && salt[i] <= 0.02 && wetSheen[i] > 0.28) {
            const refreeze = Math.min(wetSheen[i], dt * 0.14);
            wetSheen[i] = Math.max(0, wetSheen[i] - refreeze);
            ice[i] = Math.min(16, ice[i] + refreeze * 3.8);
          } else {
            wetSheen[i] = Math.max(0, wetSheen[i] - dt * 0.13);
          }
        }

        if (powder[i] > ledge.config.maxDepth * 0.58) {
          const compact = dt * 0.9;
          powder[i] -= compact;
          packed[i] += compact;
        }
        totalSnow += powder[i] + packed[i] + blueSnow[i] + purpleSnow[i] + ice[i];
        totalBlue += blueSnow[i];
        totalPurple += purpleSnow[i];
      }

      // 92% COMPLETION SNAP (Zeigarnik Closure): when remaining snow drops below 8%, vaporize final wisps in a golden wave!
      // Blue snow requires Air Blower & Purple snow requires Broom (only snaps once both are nearly cleared!)
      const avgDepth = totalSnow / cols;
      const avgBlue = totalBlue / cols;
      const avgPurple = totalPurple / cols;
      const snapThreshold = Math.max(2.6, ledge.config.maxDepth * 0.08);
      const rearmThreshold = Math.max(7.2, ledge.config.maxDepth * 0.16);
      if (avgDepth < snapThreshold && avgBlue < 0.8 && avgPurple < 0.8 && !ledge.wasClear) {
        ledge.wasClear = true;
        ledge.clearFlash = 1;
        newlyCleared++;
        // Auto-vaporize stray leftover snow crumbs so the ledge gleams 100% clean!
        for (let i = 0; i < cols; i++) {
          powder[i] = 0;
          packed[i] = 0;
          blueSnow[i] = 0;
          purpleSnow[i] = 0;
          ice[i] = 0;
        }
        const midX = ledge.x + ledge.width * 0.5;
        snappedLedges.push({ x: midX, y: this.getBaseYAtX(ledge, midX) - 24 });
        for (let s = 0; s < 26; s++) {
          const rx = ledge.x + (s / 25) * ledge.width;
          this.spawnParticle(
            rx,
            this.getBaseYAtX(ledge, rx) - 5,
            (Math.random() - 0.5) * 60,
            -55 - Math.random() * 85,
            2.8 + Math.random() * 2.4,
            s % 3 === 0 ? 'spark' : 'warmth',
            0.95 + Math.random() * 0.5,
            0,
            0.15
          );
        }
      } else if (avgDepth > rearmThreshold) {
        ledge.wasClear = false;
      }
    }

    return { newlyCleared, saltMelted, snappedLedges };
  }

  /** Step particles, landings on curved surfaces, and salt splashes (ICE ONLY) */
  stepParticles(dt: number, windX: number, heavyRatio: number): number {
    let snowPushedOffScreen = 0;
    const gravity = 340;

    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }

      const prevY = p.y;

      if (
        p.kind === 'snow' ||
        p.kind === 'heavy_snow' ||
        p.kind === 'blue_snow' ||
        p.kind === 'purple_snow'
      ) {
        p.wobblePhase +=
          dt * (p.kind === 'blue_snow' ? 3.8 : p.kind === 'purple_snow' ? 1.8 : p.kind === 'heavy_snow' ? 1.5 : 2.3);
        const drift =
          Math.sin(p.wobblePhase) *
          (p.kind === 'blue_snow' ? 34 : p.kind === 'purple_snow' ? 16 : p.kind === 'heavy_snow' ? 10 : 20);
        p.vx += ((windX * p.windFactor + drift) - p.vx) * Math.min(1, dt * 3.5);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      } else if (
        p.kind === 'star_trail' ||
        p.kind === 'rainbow_star' ||
        p.kind === 'heart_trail' ||
        p.kind === 'crystal_trail' ||
        p.kind === 'ember_trail'
      ) {
        p.wobblePhase += dt * 4.5;
        p.vx += (Math.sin(p.wobblePhase) * 28 - p.vx * 0.85) * dt;
        p.vy -= 30 * dt; // Float gently upward like magic stars!
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.alpha = Math.max(0, 1 - p.life / p.maxLife);
      } else if (p.kind === 'sleet') {
        p.vx = windX * 0.95 + 65;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      } else if (p.kind === 'steam' || p.kind === 'warmth' || p.kind === 'fizz' || p.kind === 'flame') {
        p.vx += windX * p.windFactor * dt * 0.45;
        p.vy -= (p.kind === 'flame' ? 55 : 28) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.alpha = Math.max(0, 1 - p.life / p.maxLife);
      } else if (p.kind === 'wind_puff') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.alpha = Math.max(0, 1 - p.life / p.maxLife);
      } else {
        p.vx += windX * p.windFactor * dt * 0.7;
        p.vy += gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'spark' || p.kind === 'ice_shard') {
          p.alpha = Math.max(0, 1 - p.life / p.maxLife);
        }
      }

      if (
        p.kind === 'snow' ||
        p.kind === 'heavy_snow' ||
        p.kind === 'blue_snow' ||
        p.kind === 'purple_snow' ||
        p.kind === 'sleet'
      ) {
        if (p.x < -50) p.x = this.width + 45;
        if (p.x > this.width + 50) p.x = -45;
      }

      if (
        p.vy > 0 &&
        (p.kind === 'snow' ||
          p.kind === 'heavy_snow' ||
          p.kind === 'blue_snow' ||
          p.kind === 'purple_snow' ||
          p.kind === 'sleet' ||
          p.kind === 'spray' ||
          p.kind === 'clump' ||
          p.kind === 'salt')
      ) {
        let landed = false;
        for (const ledge of this.ledges) {
          if (p.x >= ledge.x && p.x <= ledge.x + ledge.width) {
            const col = Math.min(ledge.cols - 1, Math.max(0, Math.floor((p.x - ledge.x) / ledge.colWidth)));
            const surfaceY = this.getSnowTopY(ledge, col);
            if (prevY <= surfaceY + 14 && p.y >= surfaceY) {
              if (p.kind === 'blue_snow') {
                if (p.mass > 0) {
                  this.depositBlueSnow(ledge, col, p.mass);
                }
              } else if (p.kind === 'purple_snow') {
                if (p.mass > 0) {
                  this.depositPurpleSnow(ledge, col, p.mass);
                }
              } else if (p.kind === 'snow' || p.kind === 'heavy_snow') {
                if (p.mass > 0) {
                  this.depositSnow(ledge, col, p.mass, p.kind === 'heavy_snow' || Math.random() < heavyRatio);
                }
              } else if ((p.kind === 'spray' || p.kind === 'clump') && p.life > 0.16 && p.mass > 0) {
                this.depositSnow(ledge, col, p.mass * 0.55, p.kind === 'clump');
              } else if (p.kind === 'sleet') {
                this.depositIce(ledge, col, 1.35, 3);
                if (Math.random() < 0.25) {
                  this.spawnParticle(p.x, surfaceY - 2, (Math.random() - 0.5) * 45, -45, 2, 'spark', 0.25, 0, 0.1);
                }
              } else if (p.kind === 'salt') {
                // Salt splash melts MORE ice + takes off a little snow!
                let hitSomething = false;
                for (let o = -3; o <= 3; o++) {
                  const idx = col + o;
                  if (idx < 0 || idx >= ledge.cols) continue;
                  const f = 1 - Math.abs(o) / 4;
                  ledge.salt[idx] = Math.min(1, ledge.salt[idx] + 0.6 * f);
                  if (ledge.ice[idx] > 0.05) {
                    ledge.ice[idx] = Math.max(0, ledge.ice[idx] - 4.6 * f);
                    hitSomething = true;
                  }
                  if (ledge.powder[idx] > 0.05) {
                    ledge.powder[idx] = Math.max(0, ledge.powder[idx] - 0.55 * f);
                    hitSomething = true;
                  }
                  if (ledge.packed[idx] > 0.05) {
                    ledge.packed[idx] = Math.max(0, ledge.packed[idx] - 0.3 * f);
                  }
                  ledge.wetness[idx] = Math.max(0, ledge.wetness[idx] - 0.65 * f);
                }
                if (hitSomething && Math.random() < 0.6) {
                  this.spawnParticle(
                    p.x,
                    surfaceY - 2,
                    (Math.random() - 0.5) * 40,
                    -38 - Math.random() * 35,
                    2.6,
                    'fizz',
                    0.45,
                    0,
                    0.2
                  );
                }
              }
              p.active = false;
              landed = true;
              break;
            }
          }
        }
        if (landed) continue;
      }

      if (p.y > this.height + 35 || p.x < -140 || p.x > this.width + 140) {
        if ((p.kind === 'spray' || p.kind === 'clump') && p.mass > 0) {
          snowPushedOffScreen += p.mass;
        }
        p.active = false;
      }
    }

    return snowPushedOffScreen;
  }

  computeSnowLoad(): { load: number; iceRatio: number } {
    if (this.ledges.length === 0) return { load: 0, iceRatio: 0 };
    let sumRatio = 0;
    let totalIce = 0;
    let totalCols = 0;
    for (const ledge of this.ledges) {
      let colSum = 0;
      for (let i = 0; i < ledge.cols; i++) {
        colSum +=
          ledge.powder[i] +
          ledge.packed[i] * 1.15 +
          ledge.blueSnow[i] * 1.1 +
          ledge.purpleSnow[i] * 0.92 +
          ledge.ice[i] * 1.75;
        totalIce += ledge.ice[i];
      }
      totalCols += ledge.cols;
      const avg = colSum / ledge.cols;
      sumRatio += avg / ledge.config.maxDepth;
    }
    return {
      load: sumRatio / this.ledges.length,
      iceRatio: totalCols > 0 ? Math.min(1, totalIce / (totalCols * 9)) : 0,
    };
  }
}
