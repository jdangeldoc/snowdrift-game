import type {
  AmbientVehicle,
  HazardProjectile,
  LedgeState,
  LevelDef,
  MagicSnowball,
  MonsterEntity,
  PlowTruckState,
  PointerState,
  RcPlowState,
  SnowmanState,
  ToolId,
} from './types';
import type { SnowWorld } from './snow';
import type { SpriteBank, SpriteKey } from './sprites';

export interface RenderContextState {
  world: SnowWorld;
  level: LevelDef;
  sprites: SpriteBank;
  snowmen: SnowmanState[];
  rcPlows: RcPlowState[];
  plowTruck: PlowTruckState;
  ambientVehicle: AmbientVehicle | null;
  monsters: MonsterEntity[];
  projectiles: HazardProjectile[];
  magicSnowball: MagicSnowball;
  monsterSlowTimer: number;
  thermalCooldown: number;
  thermalFuel: number;
  saltReloadTimer: number;
  pointer: PointerState;
  activeTool: ToolId;
  windX: number;
  blizzardIntensity: number;
  dawnProgress: number;
  damageFlash: number;
  invulnTimer: number;
  shakeX: number;
  shakeY: number;
  time: number;
}

const TOOL_SPRITE_MAP: Record<ToolId, SpriteKey> = {
  rake: 'tool_rake',
  shovel: 'tool_shovel',
  salt: 'tool_salt',
  blower: 'tool_blower',
  rcplow: 'tool_rcplow',
  thermal: 'tool_thermal',
};

const MONSTER_SPRITE_MAP: Record<MonsterEntity['kind'], SpriteKey> = {
  gremlin: 'monster_gremlin',
  wraith: 'monster_wraith',
  yeti: 'monster_yeti',
  elemental: 'monster_elemental',
};

export class GameRenderer {
  render(ctx: CanvasRenderingContext2D, s: RenderContextState): void {
    const { width, height } = s.world;
    ctx.save();
    ctx.translate(s.shakeX, s.shakeY);

    // 1. Sky & Backdrop
    this.drawSky(ctx, width, height, s.blizzardIntensity, s.dawnProgress, s.level.id);

    // 2. Backdrop Silhouette or Screenshot Homage Card
    if (s.level.id > 1) {
      this.drawCitySilhouette(ctx, width, height, s.dawnProgress);
    } else {
      this.drawScreenshotHomageCards(ctx, width, height, s.time);
    }

    // 3. Ledges (both Flat & Curved Arch/Wave/Dip Architectural Surfaces!)
    for (const ledge of s.world.ledges) {
      this.drawLedge(ctx, ledge, s.time);
    }

    // 4. Snowmen nestled behind the front snow rim
    for (const snowman of s.snowmen) {
      this.drawSnowman(ctx, snowman, s.windX, s.blizzardIntensity);
    }

    // 5. Ambient Vehicles, RC Plows (tilt along curves!), and Heavy Plow Truck
    if (s.ambientVehicle && s.ambientVehicle.active) {
      this.drawAmbientVehicle(ctx, s.ambientVehicle);
    }
    for (const rc of s.rcPlows) {
      const ledge = s.world.ledges[rc.ledgeIndex];
      if (ledge) this.drawRcPlow(ctx, rc, ledge, s.world, s.sprites);
    }
    if (s.plowTruck.active) {
      this.drawPlowTruck(ctx, s.plowTruck, s.sprites);
    }

    // 6. Smooth Spline Snowdrifts + Heavy Packed Layer + Glowing Cyan Black Ice + Active Salt
    for (const ledge of s.world.ledges) {
      this.drawSnowdrift(ctx, ledge, s.world, s.time);
    }

    // 7. Imaginative Illustrated Monsters + Slow-Mo Frost Ring
    for (const m of s.monsters) {
      const ledge = s.world.ledges[m.ledgeIndex];
      this.drawMonster(ctx, m, ledge, s.world, s.sprites, s.time, s.monsterSlowTimer > 0);
    }

    // 8. Flying Monster Hazard Projectiles + Crazy Spinning Magic Snowball!
    this.drawProjectiles(ctx, s.projectiles, s.time);
    if (s.magicSnowball.active) {
      this.drawMagicSnowball(ctx, s.magicSnowball, s.time);
    }

    // 9. All Particles
    this.drawParticles(ctx, s.world);

    // 10. Blizzard atmospheric haze & wind streaks
    if (s.blizzardIntensity > 0.04) {
      this.drawBlizzardOverlay(ctx, width, height, s.blizzardIntensity, s.windX, s.time);
    }

    // 10b. Super Slow-Mo crystalline time-freeze border tint
    if (s.monsterSlowTimer > 0) {
      const slowPulse = 0.75 + 0.25 * Math.sin(s.time * 6);
      const edge = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        width * 0.34,
        width * 0.5,
        height * 0.5,
        width * 0.72
      );
      edge.addColorStop(0, 'rgba(56, 189, 248, 0)');
      edge.addColorStop(1, `rgba(56, 189, 248, ${0.22 * slowPulse})`);
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, width, height);
    }

    // 11. Red Damage Vignette Flash when hit by a monster
    if (s.damageFlash > 0.01) {
      const v = ctx.createRadialGradient(width * 0.5, height * 0.5, width * 0.2, width * 0.5, height * 0.5, width * 0.72);
      v.addColorStop(0, 'rgba(239, 68, 68, 0)');
      v.addColorStop(1, `rgba(239, 68, 68, ${s.damageFlash * 0.55})`);
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, width, height);
    }

    // 12. Crisp Directional Illustrated Tool Instrument Cursor (NO ring!)
    if (s.pointer.inside) {
      this.drawCursor(
        ctx,
        s.pointer,
        s.activeTool,
        s.sprites,
        s.time,
        s.invulnTimer,
        s.thermalCooldown,
        s.saltReloadTimer
      );
    }

    ctx.restore();
  }

  private drawSky(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    blizzard: number,
    dawn: number,
    levelId: number
  ): void {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (levelId === 1 && dawn < 0.01) {
      grad.addColorStop(0, '#191a1f');
      grad.addColorStop(1, '#212228');
    } else {
      const topR = Math.round(18 + dawn * 50 + blizzard * 16);
      const topG = Math.round(22 + dawn * 44 + blizzard * 24);
      const topB = Math.round(33 + dawn * 56 + blizzard * 34);
      const botR = Math.round(28 + dawn * 148 + blizzard * 24);
      const botG = Math.round(34 + dawn * 78 + blizzard * 32);
      const botB = Math.round(48 + dawn * 40 + blizzard * 42);
      grad.addColorStop(0, `rgb(${topR},${topG},${topB})`);
      grad.addColorStop(1, `rgb(${botR},${botG},${botB})`);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(-20, -20, w + 40, h + 40);
  }

  private drawScreenshotHomageCards(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    time: number
  ): void {
    const cardW = Math.min(680, w * 0.66);
    const cardX = (w - cardW) * 0.5;
    const cardY = Math.max(82, h * 0.16);
    const cardH = Math.min(245, h * 0.35);

    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.032)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    this.roundRect(ctx, cardX, cardY, cardW, cardH, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.075)';
    const lineWidths = [0.62, 0.84, 0.72, 0.48];
    lineWidths.forEach((lw, idx) => {
      this.roundRect(ctx, cardX + 28, cardY + 34 + idx * 28, (cardW - 56) * lw, 10, 5);
      ctx.fill();
    });

    const hintAlpha = Math.max(0, Math.min(1, (60 - time) / 2.5));
    if (hintAlpha > 0.01) {
      ctx.fillStyle = `rgba(226, 232, 240, ${(0.48 * hintAlpha).toFixed(3)})`;
      ctx.font = '500 13px Inter, sans-serif';
      ctx.fillText(
        'Sweep smoothly across the snowdrift below — click anywhere to wake up crisp snow sound.',
        cardX + 28,
        cardY + cardH - 26
      );
    }
    ctx.restore();
  }

  private drawCitySilhouette(ctx: CanvasRenderingContext2D, w: number, h: number, dawn: number): void {
    ctx.save();
    const fill = dawn > 0.2 ? 'rgba(28, 30, 44, 0.65)' : 'rgba(13, 15, 23, 0.58)';
    ctx.fillStyle = fill;
    const step = 95;
    for (let x = -20; x < w + step; x += step) {
      const seed = Math.sin(x * 0.043) * 0.5 + 0.5;
      const bh = 90 + seed * 150;
      const bw = 72 + seed * 34;
      ctx.fillRect(x, h - bh, bw, bh);

      ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
      for (let wy = h - bh + 18; wy < h - 30; wy += 24) {
        for (let wx = x + 12; wx < x + bw - 14; wx += 18) {
          if (Math.sin(wx * 12.9 + wy * 7.1) > 0.2) {
            ctx.fillRect(wx, wy, 7, 10);
          }
        }
      }
      ctx.fillStyle = fill;
    }
    ctx.restore();
  }

  private drawLedge(ctx: CanvasRenderingContext2D, ledge: LedgeState, time: number): void {
    const { x, y, width, config, cols, colWidth, baseY } = ledge;
    const h = config.height;
    const isCurved = Boolean(config.curve && (config.curveAmp ?? 0) !== 0);
    ctx.save();

    if (config.hasWarmGlow || ledge.clearFlash > 0) {
      const alpha = (config.hasWarmGlow ? 0.12 : 0) + ledge.clearFlash * 0.28;
      const midY = baseY[Math.floor(cols * 0.5)];
      const glow = ctx.createRadialGradient(
        x + width * 0.5,
        midY + h * 0.5,
        10,
        x + width * 0.5,
        midY + h * 0.5,
        width * 0.55
      );
      glow.addColorStop(0, `rgba(251, 191, 36, ${alpha})`);
      glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 40, midY - 70, width + 80, h + 150);
    }

    if (isCurved) {
      // Smooth thick curved ribbon following baseY[0..cols-1]!
      ctx.beginPath();
      for (let i = 0; i < cols; i++) {
        const cx = x + (i + 0.5) * colWidth;
        if (i === 0) ctx.moveTo(x, baseY[0]);
        else ctx.lineTo(cx, baseY[i]);
      }
      ctx.lineTo(x + width, baseY[cols - 1]);
      ctx.lineTo(x + width, baseY[cols - 1] + h);
      for (let i = cols - 1; i >= 0; i--) {
        const cx = x + (i + 0.5) * colWidth;
        ctx.lineTo(cx, baseY[i] + h);
      }
      ctx.lineTo(x, baseY[0] + h);
      ctx.closePath();

      if (config.style === 'awning') {
        ctx.fillStyle = '#7c2d12';
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = '#9a3412';
        for (let sx = x; sx < x + width; sx += 28) {
          ctx.fillRect(sx, y - 120, 14, h + 240);
        }
        ctx.restore();
      } else if (config.style === 'bridge') {
        ctx.fillStyle = '#334155';
        ctx.fill();
        // Curved bridge girder ribs
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < cols - 6; i += 6) {
          const x1 = x + (i + 0.5) * colWidth;
          const x2 = x + (i + 3.5) * colWidth;
          const x3 = x + (i + 6.5) * colWidth;
          ctx.moveTo(x1, baseY[i] + h);
          ctx.lineTo(x2, baseY[i + 3] + 3);
          ctx.lineTo(x3, baseY[i + 6] + h);
        }
        ctx.stroke();
      } else {
        ctx.fillStyle = '#313544';
        ctx.fill();
      }

      ctx.strokeStyle =
        ledge.clearFlash > 0 ? 'rgba(251, 191, 36, 0.7)' : 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    } else if (config.style === 'chatbar') {
      ctx.fillStyle = '#2b2c32';
      ctx.strokeStyle = ledge.clearFlash > 0 ? 'rgba(251, 191, 36, 0.65)' : 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1.5;
      this.roundRect(ctx, x, y, width, h, 18);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.font = '500 20px Inter, sans-serif';
      ctx.fillText('+', x + 22, y + 34);
      const hintAlpha = Math.max(0, Math.min(1, (60 - time) / 2.5));
      if (hintAlpha > 0.01) {
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.35 * hintAlpha).toFixed(3)})`;
        ctx.font = '400 15px Inter, sans-serif';
        ctx.fillText('Rake the snowdrift clear...', x + 54, y + 33);
      }

      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      this.roundRect(ctx, x + width - 48, y + 11, 32, 32, 10);
      ctx.fill();
      ctx.fillStyle = '#1f2026';
      ctx.fillRect(x + width - 34, y + 20, 4, 14);
      ctx.fillRect(x + width - 40, y + 23, 3, 8);
      ctx.fillRect(x + width - 27, y + 23, 3, 8);
    } else if (config.style === 'awning') {
      this.roundRect(ctx, x, y, width, h, 6);
      ctx.fillStyle = '#7c2d12';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#9a3412';
      for (let sx = x; sx < x + width; sx += 28) {
        ctx.fillRect(sx, y, 14, h);
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (config.style === 'road') {
      ctx.fillStyle = '#252833';
      this.roundRect(ctx, x, y, width, h, 8);
      ctx.fill();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.45)';
      for (let sx = x + 24; sx < x + width - 30; sx += 54) {
        ctx.fillRect(sx, y + h * 0.5 - 2, 26, 4);
      }
    } else if (config.style === 'bridge') {
      ctx.fillStyle = '#334155';
      this.roundRect(ctx, x, y, width, h, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let sx = x + 12; sx < x + width - 12; sx += 36) {
        ctx.moveTo(sx, y + h);
        ctx.lineTo(sx + 18, y + 4);
        ctx.lineTo(sx + 36, y + h);
      }
      ctx.stroke();
    } else {
      ctx.fillStyle = config.style === 'roof' ? '#313544' : '#2a2e3b';
      this.roundRect(ctx, x, y, width, h, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    if (config.decor === 'lamps' || config.decor === 'bridge' || config.decor === 'cafe') {
      const lampCols = [Math.min(cols - 1, 5), Math.max(0, cols - 6)];
      for (const lc of lampCols) {
        const lx = x + (lc + 0.5) * colWidth;
        const ly = baseY[lc];
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx, ly - 44);
        ctx.stroke();

        const pulse = 0.85 + Math.sin(time * 3 + lx) * 0.15;
        const lampGlow = ctx.createRadialGradient(lx, ly - 46, 2, lx, ly - 46, 36);
        lampGlow.addColorStop(0, `rgba(253, 224, 71, ${0.85 * pulse})`);
        lampGlow.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = lampGlow;
        ctx.beginPath();
        ctx.arc(lx, ly - 46, 36, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(lx, ly - 46, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawSnowdrift(
    ctx: CanvasRenderingContext2D,
    ledge: LedgeState,
    world: SnowWorld,
    time: number
  ): void {
    const { x, cols, colWidth, baseY, powder, packed, ice, salt } = ledge;
    if (cols < 2) return;

    let maxD = 0;
    let minTopY = Infinity;
    let maxBaseY = -Infinity;
    let hasPacked = false;
    let hasIce = false;
    let hasSalt = false;
    for (let i = 0; i < cols; i++) {
      const d = powder[i] + packed[i] + ice[i];
      if (d > maxD) maxD = d;
      const topY = baseY[i] - d;
      if (topY < minTopY) minTopY = topY;
      if (baseY[i] > maxBaseY) maxBaseY = baseY[i];
      if (packed[i] > 1.0) hasPacked = true;
      if (ice[i] > 0.5) hasIce = true;
      if (salt[i] > 0.05) hasSalt = true;
    }
    if (maxD < 0.25 && !hasSalt) return;

    ctx.save();

    // 1. Main smooth powder + packed body contouring seamlessly along curved baseY!
    if (maxD >= 0.25) {
      ctx.beginPath();
      ctx.moveTo(x, baseY[0] + 3);
      ctx.lineTo(x, world.getSnowTopY(ledge, 0));

      for (let i = 0; i < cols - 1; i++) {
        const x0 = x + (i + 0.5) * colWidth;
        const y0 = world.getSnowTopY(ledge, i);
        const x1 = x + (i + 1.5) * colWidth;
        const y1 = world.getSnowTopY(ledge, i + 1);
        ctx.quadraticCurveTo(x0, y0, (x0 + x1) * 0.5, (y0 + y1) * 0.5);
      }

      ctx.lineTo(x + ledge.width, world.getSnowTopY(ledge, cols - 1));
      ctx.lineTo(x + ledge.width, baseY[cols - 1] + 3);
      for (let i = cols - 1; i >= 0; i--) {
        ctx.lineTo(x + (i + 0.5) * colWidth, baseY[i] + 3);
      }
      ctx.closePath();

      const snowGrad = ctx.createLinearGradient(0, minTopY, 0, maxBaseY + 4);
      snowGrad.addColorStop(0, '#ffffff');
      snowGrad.addColorStop(0.65, '#e8eff7');
      snowGrad.addColorStop(1, '#c8d7e8');
      ctx.fillStyle = snowGrad;
      ctx.fill();
    }

    // 2. Heavy Packed / Wet Snow layer
    if (hasPacked) {
      ctx.beginPath();
      ctx.moveTo(x, baseY[0] + 2);
      for (let i = 0; i < cols; i++) {
        ctx.lineTo(x + (i + 0.5) * colWidth, baseY[i] - packed[i]);
      }
      ctx.lineTo(x + ledge.width, baseY[cols - 1] + 2);
      for (let i = cols - 1; i >= 0; i--) {
        ctx.lineTo(x + (i + 0.5) * colWidth, baseY[i] + 2);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(116, 152, 198, 0.52)';
      ctx.fill();
    }

    // 3. Glossy Translucent Cyan BLACK ICE Slab following curved top!
    if (hasIce) {
      let i = 0;
      while (i < cols) {
        if (ice[i] <= 0.5) {
          i++;
          continue;
        }
        const segStart = i;
        while (i < cols && ice[i] > 0.5) i++;
        const segEnd = i - 1;

        ctx.beginPath();
        for (let k = segStart; k <= segEnd; k++) {
          const cx = x + (k + 0.5) * colWidth;
          const topY = world.getSnowTopY(ledge, k);
          if (k === segStart) ctx.moveTo(cx, topY);
          else ctx.lineTo(cx, topY);
        }
        for (let k = segEnd; k >= segStart; k--) {
          const cx = x + (k + 0.5) * colWidth;
          const botY = baseY[k] - (powder[k] + packed[k]) + 1.5;
          ctx.lineTo(cx, botY);
        }
        ctx.closePath();

        const iceGrad = ctx.createLinearGradient(0, minTopY - 4, 0, maxBaseY);
        iceGrad.addColorStop(0, 'rgba(125, 211, 252, 0.92)');
        iceGrad.addColorStop(0.5, 'rgba(14, 165, 233, 0.84)');
        iceGrad.addColorStop(1, 'rgba(3, 105, 161, 0.78)');
        ctx.fillStyle = iceGrad;
        ctx.fill();

        ctx.beginPath();
        for (let k = segStart; k <= segEnd; k++) {
          const cx = x + (k + 0.5) * colWidth;
          const topY = world.getSnowTopY(ledge, k);
          if (k === segStart) ctx.moveTo(cx, topY);
          else ctx.lineTo(cx, topY);
        }
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.95)';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 1;
        for (let k = segStart + 1; k < segEnd; k += 4) {
          const cx = x + (k + 0.5) * colWidth;
          const topY = world.getSnowTopY(ledge, k);
          const thick = Math.min(10, ice[k]);
          ctx.beginPath();
          ctx.moveTo(cx, topY + 1);
          ctx.lineTo(cx + 3, topY + thick * 0.8);
          ctx.stroke();
        }
      }
    }

    // 4. Glowing Golden-Amber Rock Salt Crystals
    if (hasSalt) {
      for (let i = 0; i < cols; i++) {
        if (salt[i] <= 0.05) continue;
        const cx = x + (i + 0.5) * colWidth;
        const topY = world.getSnowTopY(ledge, i);
        const pulse = 0.7 + 0.3 * Math.sin(time * 14 + i * 1.3);
        ctx.fillStyle = `rgba(251, 191, 36, ${Math.min(1, salt[i] * 1.1) * pulse})`;
        ctx.fillRect(cx - 2, topY - 2, 4, 4);
        ctx.fillStyle = `rgba(254, 243, 199, ${Math.min(1, salt[i]) * pulse})`;
        ctx.fillRect(cx - 1, topY - 1, 2, 2);
      }
    }

    ctx.restore();
  }

  private drawSnowman(
    ctx: CanvasRenderingContext2D,
    s: SnowmanState,
    windX: number,
    blizzard: number
  ): void {
    ctx.save();
    const shiver = blizzard > 0.4 ? Math.sin(performance.now() * 0.045) * 1.4 : 0;
    ctx.translate(s.x + shiver, s.y + 4);
    ctx.rotate(s.wobble);

    ctx.fillStyle = '#eef3f9';
    ctx.beginPath();
    ctx.arc(0, -16, 19, 0, Math.PI * 2);
    ctx.fill();

    const wave = s.happyTimer > 0 ? Math.sin(performance.now() * 0.025) * 0.45 : 0;
    ctx.strokeStyle = '#785a46';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-15, -20);
    ctx.lineTo(-28, -28 + wave * 12);
    ctx.moveTo(15, -20);
    ctx.lineTo(28, -28 - wave * 12);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, -40, 13.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ea580c';
    this.roundRect(ctx, -12, -30, 24, 6.5, 3);
    ctx.fill();

    const scarfDir = windX >= -10 ? 1 : -1;
    const flutter = Math.sin(s.scarfWave) * (3 + Math.min(8, Math.abs(windX) * 0.05));
    ctx.beginPath();
    ctx.moveTo(scarfDir * 6, -27);
    ctx.quadraticCurveTo(scarfDir * 16, -24 + flutter * 0.4, scarfDir * 22, -16 + flutter);
    ctx.lineTo(scarfDir * 17, -13 + flutter);
    ctx.quadraticCurveTo(scarfDir * 11, -20, scarfDir * 4, -24);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(-4.5, -43, 1.8, 0, Math.PI * 2);
    ctx.arc(4.5, -43, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(0, -40);
    ctx.lineTo(9, -38.5);
    ctx.lineTo(0, -37);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private drawRcPlow(
    ctx: CanvasRenderingContext2D,
    rc: RcPlowState,
    ledge: LedgeState,
    world: SnowWorld,
    sprites: SpriteBank
  ): void {
    const img = sprites.get('tool_rcplow');
    const ly = world.getBaseYAtX(ledge, rc.x);
    const yLeft = world.getBaseYAtX(ledge, rc.x - 10);
    const yRight = world.getBaseYAtX(ledge, rc.x + 10);
    const slopeAngle = Math.atan2(yRight - yLeft, 20);

    ctx.save();
    ctx.translate(rc.x, ly);

    const pct = Math.max(0, rc.life / rc.maxLife);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(-18, -48, 36, 4);
    ctx.fillStyle = '#34d399';
    ctx.fillRect(-18, -48, 36 * pct, 4);

    ctx.rotate(slopeAngle);
    ctx.scale(rc.dir, 1);

    const glowAlpha = 0.4 + 0.4 * Math.sin(rc.beaconPhase);
    ctx.fillStyle = `rgba(251, 191, 36, ${glowAlpha})`;
    ctx.beginPath();
    ctx.arc(2, -32, 12, 0, Math.PI * 2);
    ctx.fill();

    if (img) {
      const w = 64;
      const h = (img.naturalHeight / img.naturalWidth) * w;
      ctx.drawImage(img, -w * 0.5, -h + 4, w, h);
    } else {
      ctx.fillStyle = '#f97316';
      this.roundRect(ctx, -16, -20, 32, 16, 4);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawPlowTruck(
    ctx: CanvasRenderingContext2D,
    truck: PlowTruckState,
    sprites: SpriteBank
  ): void {
    const img = sprites.get('plow_truck');
    ctx.save();
    ctx.translate(truck.x, truck.y);

    const beam = ctx.createLinearGradient(75, -34, 290, -14);
    beam.addColorStop(0, 'rgba(254, 240, 138, 0.5)');
    beam.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(75, -42);
    ctx.lineTo(290, -78);
    ctx.lineTo(290, 4);
    ctx.lineTo(75, -18);
    ctx.closePath();
    ctx.fill();

    const beaconAlpha = 0.45 + 0.45 * Math.sin(truck.headlightFlicker);
    ctx.fillStyle = `rgba(251, 191, 36, ${beaconAlpha})`;
    ctx.beginPath();
    ctx.arc(26, -74, 20, 0, Math.PI * 2);
    ctx.fill();

    if (img) {
      const w = 210;
      const h = (img.naturalHeight / img.naturalWidth) * w;
      ctx.drawImage(img, -w * 0.48, -h + 6, w, h);
    } else {
      ctx.fillStyle = '#f59e0b';
      this.roundRect(ctx, -64, -50, 130, 44, 8);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawAmbientVehicle(ctx: CanvasRenderingContext2D, v: AmbientVehicle): void {
    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.fillStyle = v.color;
    this.roundRect(ctx, 0, -v.height - 6, v.width, v.height, 8);
    ctx.fill();

    ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
    const winCount = v.kind === 'train' ? 6 : v.kind === 'bus' ? 4 : 2;
    const gap = (v.width - 20) / winCount;
    for (let i = 0; i < winCount; i++) {
      this.roundRect(ctx, 10 + i * gap, -v.height + 2, gap - 8, v.height * 0.42, 3);
      ctx.fill();
    }

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(20, -6, 7, 0, Math.PI * 2);
    ctx.arc(v.width - 20, -6, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawMonster(
    ctx: CanvasRenderingContext2D,
    m: MonsterEntity,
    ledge: LedgeState | undefined,
    world: SnowWorld,
    sprites: SpriteBank,
    time: number,
    slowed: boolean
  ): void {
    ctx.save();

    if (!m.knockedOff && ledge) {
      const ly = world.getBaseYAtX(ledge, m.x);
      if (m.kind === 'wraith' && m.castGlow > 0.05) {
        const beamGrad = ctx.createLinearGradient(m.x, m.y + 12, m.x, ly);
        beamGrad.addColorStop(0, `rgba(56, 189, 248, ${m.castGlow * 0.65})`);
        beamGrad.addColorStop(1, `rgba(186, 230, 253, ${m.castGlow * 0.15})`);
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(m.x - 6, m.y + 16);
        ctx.lineTo(m.x + 6, m.y + 16);
        ctx.lineTo(m.x + 28, ly);
        ctx.lineTo(m.x - 28, ly);
        ctx.closePath();
        ctx.fill();
      } else if (m.kind === 'elemental') {
        const aura = ctx.createRadialGradient(m.x, m.y, 6, m.x, m.y, 48);
        aura.addColorStop(0, 'rgba(239, 68, 68, 0.35)');
        aura.addColorStop(0.55, 'rgba(56, 189, 248, 0.25)');
        aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(m.x, m.y, 48 + Math.sin(time * 10) * 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (m.kind === 'yeti') {
        // Subtle lethal crimson boss aura beneath Yeti
        const aura = ctx.createRadialGradient(m.x, m.y, 10, m.x, m.y, 56);
        aura.addColorStop(0, 'rgba(239, 68, 68, 0.28)');
        aura.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(m.x, m.y, 56, 0, Math.PI * 2);
        ctx.fill();
        if (m.castGlow > 0.1) {
          ctx.strokeStyle = `rgba(125, 211, 252, ${m.castGlow * 0.8})`;
          ctx.lineWidth = 3;
          const r = (1 - m.castGlow) * 75 + 16;
          ctx.beginPath();
          ctx.ellipse(m.x, ly - 4, r, r * 0.25, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    ctx.translate(m.x, m.y);
    if (m.knockedOff) {
      ctx.rotate(m.animPhase * 1.4);
    } else {
      const tilt =
        m.kind === 'gremlin'
          ? Math.sin(m.animPhase * 1.1) * 0.12
          : m.kind === 'yeti'
            ? Math.sin(m.animPhase * 0.55) * 0.08
            : Math.sin(m.animPhase * 0.7) * 0.06;
      ctx.rotate(tilt);
    }

    const img = sprites.get(MONSTER_SPRITE_MAP[m.kind]);
    const drawSize =
      m.kind === 'yeti' ? 98 : m.kind === 'elemental' ? 76 : m.kind === 'wraith' ? 72 : 56;

    ctx.save();
    ctx.scale(m.facing, 1);
    if (m.hitFlash > 0) {
      ctx.filter = 'brightness(1.85) saturate(0.6)';
    } else if (slowed && !m.knockedOff) {
      ctx.filter = 'hue-rotate(15deg) saturate(1.35) brightness(1.12)';
    }

    if (img) {
      const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const dw = aspect >= 1 ? drawSize : drawSize * aspect;
      const dh = aspect >= 1 ? drawSize / aspect : drawSize;
      ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
    } else {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (!m.knockedOff && (m.hp < m.maxHp || m.isLarge)) {
      const barW = m.kind === 'yeti' ? 58 : 40;
      const barY = -drawSize * 0.5 - 12;
      const hpPct = Math.max(0, m.hp / m.maxHp);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      this.roundRect(ctx, -barW * 0.5, barY, barW, 6, 3);
      ctx.fill();
      ctx.fillStyle = m.isLarge ? '#ef4444' : '#38bdf8';
      this.roundRect(ctx, -barW * 0.5 + 1, barY + 1, (barW - 2) * hpPct, 4, 2);
      ctx.fill();

      if (m.isLarge) {
        ctx.fillStyle = '#fca5a5';
        ctx.font = '700 9px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('☠ LETHAL', 0, barY - 4);
      }
    }

    if (slowed && !m.knockedOff) {
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.78)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, drawSize * 0.52, time * 1.5, time * 1.5 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  private drawMagicSnowball(ctx: CanvasRenderingContext2D, sb: MagicSnowball, time: number): void {
    ctx.save();

    // Sparkling comet tail ribbon
    if (sb.trail.length > 2) {
      for (let i = 1; i < sb.trail.length; i++) {
        const t = i / sb.trail.length;
        ctx.strokeStyle = `rgba(125, 211, 252, ${t * 0.65})`;
        ctx.lineWidth = Math.max(2, sb.radius * 1.35 * t);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sb.trail[i - 1].x, sb.trail[i - 1].y);
        ctx.lineTo(sb.trail[i].x, sb.trail[i].y);
        ctx.stroke();
      }
    }

    ctx.translate(sb.x, sb.y);

    // Radiant pulsing magical glow halo
    const pulse = 0.88 + 0.12 * Math.sin(time * 24);
    const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, sb.radius * 2.5);
    halo.addColorStop(0, `rgba(254, 240, 138, ${0.8 * pulse})`);
    halo.addColorStop(0.45, `rgba(56, 189, 248, ${0.6 * pulse})`);
    halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, sb.radius * 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Rapidly spinning snow-vortex sphere!
    ctx.save();
    ctx.rotate(sb.spinAngle);

    const ballGrad = ctx.createRadialGradient(-5, -5, 2, 0, 0, sb.radius);
    ballGrad.addColorStop(0, '#ffffff');
    ballGrad.addColorStop(0.65, '#e0f2fe');
    ballGrad.addColorStop(1, '#38bdf8');
    ctx.fillStyle = ballGrad;
    ctx.beginPath();
    ctx.arc(0, 0, sb.radius, 0, Math.PI * 2);
    ctx.fill();

    // High-contrast spinning spiral fins so the superfast spin is unmistakable!
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2.6;
    for (let arm = 0; arm < 4; arm++) {
      ctx.rotate(Math.PI * 0.5);
      ctx.beginPath();
      ctx.moveTo(3, 0);
      ctx.quadraticCurveTo(sb.radius * 0.55, sb.radius * 0.55, sb.radius * 0.88, 2);
      ctx.stroke();
    }

    // Orbiting frosty gold glints
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(sb.radius + 5, 0, 3.2, 0, Math.PI * 2);
    ctx.arc(-sb.radius - 5, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#fef08a';
    ctx.font = '700 10px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('⏱ SLOW-MO!', 0, sb.radius + 15);

    ctx.restore();
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, projectiles: HazardProjectile[], time: number): void {
    if (projectiles.length === 0) return;
    ctx.save();
    for (const pr of projectiles) {
      const pulse = 0.85 + 0.15 * Math.sin(time * 24 + pr.id);
      const glow = ctx.createRadialGradient(pr.x, pr.y, 2, pr.x, pr.y, pr.radius * 2.1);
      if (pr.lethal) {
        glow.addColorStop(0, `rgba(239, 68, 68, ${0.95 * pulse})`);
        glow.addColorStop(1, 'rgba(239, 68, 68, 0)');
      } else {
        glow.addColorStop(0, `rgba(251, 146, 60, ${0.85 * pulse})`);
        glow.addColorStop(1, 'rgba(251, 146, 60, 0)');
      }
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius * 2.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pr.lethal ? '#fecaca' : pr.kind === 'frostbolt' ? '#bae6fd' : '#f8fafc';
      ctx.strokeStyle = pr.lethal ? '#ef4444' : '#fb923c';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, world: SnowWorld): void {
    ctx.save();
    for (const p of world.particles) {
      if (!p.active) continue;
      if (p.kind === 'snow') {
        ctx.fillStyle = `rgba(241, 245, 249, ${p.mass === 0 ? 0.36 : 0.88})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'heavy_snow') {
        ctx.fillStyle = 'rgba(203, 221, 240, 0.92)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'spray' || p.kind === 'clump') {
        ctx.fillStyle = p.kind === 'clump' ? 'rgba(226, 238, 250, 0.95)' : 'rgba(248, 250, 252, 0.92)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'sleet') {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.88)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.036, p.y - p.vy * 0.036);
        ctx.stroke();
      } else if (p.kind === 'salt') {
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(p.x - p.size * 0.25, p.y - p.size * 0.25, p.size * 0.5, p.size * 0.5);
      } else if (p.kind === 'fizz') {
        ctx.strokeStyle = `rgba(253, 224, 71, ${p.alpha * 0.9})`;
        ctx.fillStyle = `rgba(186, 230, 253, ${p.alpha * 0.55})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'ice_shard') {
        ctx.fillStyle = `rgba(125, 211, 252, ${p.alpha})`;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - p.size);
        ctx.lineTo(p.x + p.size * 0.8, p.y);
        ctx.lineTo(p.x, p.y + p.size);
        ctx.lineTo(p.x - p.size * 0.8, p.y);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'spark') {
        ctx.fillStyle = `rgba(224, 242, 254, ${p.alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'steam') {
        ctx.fillStyle = `rgba(226, 232, 240, ${p.alpha * 0.45})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'flame') {
        ctx.fillStyle = `rgba(249, 115, 22, ${p.alpha * 0.85})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(254, 240, 138, ${p.alpha * 0.9})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.48, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'wind_puff') {
        ctx.strokeStyle = `rgba(186, 230, 253, ${p.alpha * 0.6})`;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.06, p.y - p.vy * 0.06);
        ctx.stroke();
      } else if (p.kind === 'warmth') {
        ctx.fillStyle = `rgba(253, 224, 71, ${p.alpha * 0.95})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawBlizzardOverlay(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    intensity: number,
    windX: number,
    time: number
  ): void {
    ctx.save();
    ctx.fillStyle = `rgba(186, 215, 245, ${intensity * 0.14})`;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = `rgba(226, 240, 255, ${intensity * 0.3})`;
    ctx.lineWidth = 1.5;
    const dir = Math.sign(windX || 1);
    for (let i = 0; i < 20; i++) {
      const y = (i * 83 + time * 45) % h;
      const x =
        (((time * (560 + i * 30) * dir + i * 190) % (w + 340)) + (w + 340)) % (w + 340) - 170;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dir * (85 + intensity * 85), y + 12);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Crisp illustrated tool sprite directly at cursor — faces RIGHT when traveling right, LEFT when traveling left! */
  private drawCursor(
    ctx: CanvasRenderingContext2D,
    pointer: PointerState,
    toolId: ToolId,
    sprites: SpriteBank,
    time: number,
    invulnTimer: number,
    thermalCooldown: number,
    saltReloadTimer: number
  ): void {
    const img = sprites.get(TOOL_SPRITE_MAP[toolId]);
    const isOff =
      (toolId === 'thermal' && thermalCooldown > 0) ||
      (toolId === 'salt' && saltReloadTimer > 0);

    ctx.save();
    ctx.translate(pointer.x, pointer.y);

    if (invulnTimer > 0 && Math.floor(time * 16) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    } else if (isOff) {
      ctx.globalAlpha = 0.62;
    }

    // Flip horizontally to match travel direction!
    // (rake/shovel/salt/blower/thermal sprites naturally face LEFT; rcplow faces RIGHT)
    const flipX = toolId === 'rcplow' ? pointer.facing : pointer.facing === 1 ? -1 : 1;

    let rot = Math.max(-0.28, Math.min(0.28, pointer.vx * 0.0004));
    if (toolId === 'salt' && !isOff && (pointer.down || pointer.speed > 18)) {
      rot += Math.sin(time * 34) * 0.22;
    } else if (pointer.down && !isOff) {
      rot -= 0.14 * pointer.facing;
    }

    ctx.save();
    ctx.rotate(rot);
    ctx.scale(flipX, 1);

    if (toolId === 'thermal' && !isOff) {
      const g = ctx.createRadialGradient(-16, 14, 2, -16, 14, 44);
      g.addColorStop(0, 'rgba(249, 115, 22, 0.58)');
      g.addColorStop(0.5, 'rgba(251, 191, 36, 0.28)');
      g.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(-16, 14, 44, 0, Math.PI * 2);
      ctx.fill();
    }

    const size = toolId === 'rcplow' ? 50 : 48;
    if (img) {
      const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const dw = aspect >= 1 ? size : size * aspect;
      const dh = aspect >= 1 ? size / aspect : size;
      const ox = toolId === 'rcplow' ? -dw * 0.5 : -dw * 0.34;
      const oy = toolId === 'rcplow' ? -dh * 0.5 : -dh * 0.62;
      ctx.drawImage(img, ox, oy, dw, dh);
    }
    ctx.restore();

    // Small unobtrusive status label right under tool ONLY when cooling down or loading salt
    if (toolId === 'thermal' && thermalCooldown > 0) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      this.roundRect(ctx, -34, 22, 68, 18, 9);
      ctx.fill();
      ctx.fillStyle = '#fca5a5';
      ctx.font = '700 10px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`OFF ${Math.ceil(thermalCooldown)}s`, 0, 31);
    } else if (toolId === 'salt' && saltReloadTimer > 0) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      this.roundRect(ctx, -40, 22, 80, 18, 9);
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.font = '700 10px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`LOAD ${Math.ceil(saltReloadTimer)}s`, 0, 31);
    }

    ctx.restore();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    const radius = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }
}
