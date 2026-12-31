import type {
  AmbientVehicle,
  AvalancheBall,
  BlastRing,
  BuriedTreasure,
  CabinHideoutState,
  CocoaFlare,
  FloatingPopup,
  HazardProjectile,
  LedgeState,
  LevelDef,
  MagicSnowball,
  MonsterEntity,
  PlayerCosmetics,
  PlowTruckState,
  PointerState,
  RcPlowState,
  SecretCaveState,
  SnowmanState,
  SnownadoState,
  SweeperHelperState,
  ToolId,
} from './types';
import { getToolHandleDef, getTruckPaintDef } from './village';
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
  snownado: SnownadoState;
  helper: SweeperHelperState;
  secretCave: SecretCaveState;
  avalanches: AvalancheBall[];
  treasures: BuriedTreasure[];
  flares: CocoaFlare[];
  frostBowTimer: number;
  broomFinishActive: boolean;
  broomFinishPct: number;
  popups: FloatingPopup[];
  blastRings: BlastRing[];
  feverActive: boolean;
  feverTimer: number;
  dangerLevel: number;
  freezingSnap: boolean;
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
  cosmetics: PlayerCosmetics;
  cabinHideout: CabinHideoutState;
}

const TOOL_SPRITE_MAP: Record<ToolId, SpriteKey> = {
  rake: 'tool_rake',
  shovel: 'tool_shovel',
  salt: 'tool_salt',
  pick: 'tool_pick',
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

interface BokehFlake {
  xFrac: number;
  yFrac: number;
  r: number;
  speed: number;
  drift: number;
  phase: number;
  alpha: number;
}

export class GameRenderer {
  private bgBokeh: BokehFlake[] = [];
  private fgFlakes: BokehFlake[] = [];

  constructor() {
    // Deterministic 3-layer parallax snow (Layer 1: soft bokeh behind skyline; Layer 3: fast near-camera flakes)
    for (let i = 0; i < 38; i++) {
      this.bgBokeh.push({
        xFrac: ((i * 73.13) % 100) / 100,
        yFrac: ((i * 37.71) % 100) / 100,
        r: 4 + (i % 6) * 2.1,
        speed: 0.014 + (i % 5) * 0.004,
        drift: 16 + (i % 4) * 8,
        phase: i * 1.37,
        alpha: 0.08 + (i % 4) * 0.035,
      });
    }
    for (let i = 0; i < 16; i++) {
      this.fgFlakes.push({
        xFrac: ((i * 61.9) % 100) / 100,
        yFrac: ((i * 29.3) % 100) / 100,
        r: 4.5 + (i % 4) * 1.8,
        speed: 0.14 + (i % 5) * 0.032,
        drift: 34 + (i % 3) * 14,
        phase: i * 2.11,
        alpha: 0.18 + (i % 3) * 0.07,
      });
    }
  }

  render(ctx: CanvasRenderingContext2D, s: RenderContextState): void {
    const { width, height } = s.world;
    ctx.save();
    ctx.translate(s.shakeX, s.shakeY);

    // 1. 4-Act Color-Temperature Sky (Amber Twilight / Electric Arctic / Alpine Sunset / Aurora & Dawn)
    this.drawSky(ctx, width, height, s.blizzardIntensity, s.dawnProgress, s.level.act, s.level.id, s.time);

    // 1a. Soft Parallax Background Bokeh Snow (Layer 1 depth!)
    this.drawParallaxSnow(ctx, width, height, this.bgBokeh, s.windX * 0.22, s.time, s.level.act, true);

    // 1b. Sunbreak Fever Golden God-Rays & Secret Winter Frost-Bow!
    if (s.feverActive) {
      this.drawSunbreakRays(ctx, width, height, s.feverTimer, s.time);
    }
    if (s.frostBowTimer > 0) {
      this.drawFrostBow(ctx, width, height, s.frostBowTimer);
    }

    // 2. Backdrop Silhouette: Realistic Piney Creek Country (Town 2) OR City Silhouette OR Homage Card
    if (s.level.countryPond) {
      this.drawCountrysideBackdrop(ctx, width, height, s.dawnProgress, s.level.act, s.time, s.sprites);
    } else if (s.level.id > 1) {
      this.drawCitySilhouette(ctx, width, height, s.dawnProgress, s.level.act);
    } else {
      this.drawScreenshotHomageCards(ctx, width, height, s.time);
    }

    // 2b. Larger Realistic Timber Country Cabin Hideout (Town 2 — shelter here during Extreme Conditions!)
    if (s.cabinHideout.active) {
      this.drawCabinHideout(ctx, s.cabinHideout, s.sprites, s.time);
    }

    // 3. Ledges (with Visual Contrast Reveal + Wet-Sheen Melted Trails + Country Timber & Icicles!)
    for (const ledge of s.world.ledges) {
      this.drawLedge(ctx, ledge, s.world, s.time, s.freezingSnap, Boolean(s.level.countryPond));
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
      if (ledge) this.drawRcPlow(ctx, rc, ledge, s.world, s.sprites, s.cosmetics, s.time);
    }
    if (s.plowTruck.active) {
      this.drawPlowTruck(ctx, s.plowTruck, s.sprites, s.cosmetics, s.time);
    }

    // 6. Smooth Spline Snowdrifts + Heavy Packed Layer + Glowing Cyan Black Ice + Diamond Sparkles
    for (const ledge of s.world.ledges) {
      this.drawSnowdrift(ctx, ledge, s.world, s.time, s.level.act);
    }

    // 6a. Buried Snowdrift Treasure Glints & Glowing Hot Cocoa Flares!
    if (s.treasures.length > 0) {
      this.drawBuriedTreasures(ctx, s.treasures, s.time);
    }
    if (s.flares.length > 0) {
      this.drawCocoaFlares(ctx, s.flares, s.time);
    }
    if (s.avalanches.length > 0) {
      this.drawAvalanches(ctx, s.avalanches);
    }

    // 6b. In-Game Side-Game Portals (Secret Cave / Frozen Harbor / Snowball Fort!)
    if (s.secretCave.visible && !s.secretCave.entered) {
      this.drawSecretCave(ctx, s.secretCave, s.activeTool, s.time);
    }

    // 6c. Active Little Sweeper Helper zipping across roofs!
    if (s.helper.mode === 'active') {
      this.drawActiveHelper(ctx, s.helper, s.sprites, s.time);
    }

    // 7. Imaginative Illustrated Monsters + Slow-Mo Frost Ring
    for (const m of s.monsters) {
      const ledge = s.world.ledges[m.ledgeIndex];
      this.drawMonster(ctx, m, ledge, s.world, s.sprites, s.time, s.monsterSlowTimer > 0);
    }

    // 8. Flying Monster Hazard Projectiles + Crazy Spinning Magic Snowball + LETHAL Snownado!
    this.drawProjectiles(ctx, s.projectiles, s.time);
    if (s.magicSnowball.active) {
      this.drawMagicSnowball(ctx, s.magicSnowball, s.time);
    }
    if (s.snownado.active) {
      this.drawSnownado(ctx, s.snownado, s.time);
    }

    // 9. All Particles + Expanding Shockwave Blast Rings + Near-Camera Foreground Snow (Layer 3!)
    this.drawParticles(ctx, s.world);
    this.drawParallaxSnow(ctx, width, height, this.fgFlakes, s.windX * 0.9, s.time, s.level.act, false);
    if (s.blastRings.length > 0) {
      this.drawBlastRings(ctx, s.blastRings);
    }

    // 10. Blizzard atmospheric haze & wind streaks + Town 2 Extreme Conditions Squall Overlay!
    if (s.blizzardIntensity > 0.04) {
      this.drawBlizzardOverlay(ctx, width, height, s.blizzardIntensity, s.windX, s.time);
    }
    if (s.cabinHideout.active && (s.cabinHideout.squallIntensity > 0.04 || s.cabinHideout.squallPhase !== 'calm')) {
      this.drawExtremeSquallOverlay(ctx, width, height, s.cabinHideout, s.time);
    }

    // 10a0. Near-Miss Crystalline Frost Creep on Viewport Corners (>=78% Snow Load!)
    if (s.dangerLevel > 0.02) {
      this.drawFrostCreepOverlay(ctx, width, height, s.dangerLevel, s.time);
    }

    // 10a. Clickable Floating Helper Bell (Last 4 levels — tap to summon Little Sweeper!)
    if (s.helper.mode === 'bell') {
      this.drawHelperBell(ctx, s.helper, s.sprites, s.time);
    }

    // 10a2. Level 8 Dawn Broom Finish Banner & Golden Shimmer
    if (s.broomFinishActive) {
      this.drawBroomFinishBanner(ctx, width, height, s.broomFinishPct, s.activeTool === 'rake', s.time);
    }

    // 10a3. Punchy Elastic Floating Score & Celebration Popups!
    if (s.popups.length > 0) {
      this.drawFloatingPopups(ctx, s.popups);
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

    // 12. Crisp Directional Illustrated Tool Instrument Cursor (NO ring — personalized handle & charm!)
    if (s.pointer.inside && !s.cabinHideout.playerInside) {
      this.drawCursor(
        ctx,
        s.pointer,
        s.activeTool,
        s.sprites,
        s.time,
        s.invulnTimer,
        s.thermalCooldown,
        s.saltReloadTimer,
        s.cosmetics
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
    act: 1 | 2 | 3 | 4,
    levelId: number,
    time: number
  ): void {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (levelId === 1 && dawn < 0.01) {
      // Act I: Cozy Amber Twilight homage palette
      grad.addColorStop(0, '#161926');
      grad.addColorStop(0.72, '#1f202c');
      grad.addColorStop(1, '#2b242c');
    } else if (act === 1) {
      grad.addColorStop(0, '#151a2e');
      grad.addColorStop(0.65, '#252136');
      grad.addColorStop(1, '#3d2a33');
    } else if (act === 2) {
      // Act II: Electric Arctic glacial steel-blue
      const b = Math.round(blizzard * 20);
      grad.addColorStop(0, `rgb(${10 + b},${24 + b},${46 + b})`);
      grad.addColorStop(0.62, `rgb(${18 + b},${46 + b},${78 + b})`);
      grad.addColorStop(1, `rgb(${26 + b},${62 + b},${96 + b})`);
    } else if (act === 3) {
      // Act III: Alpine Sunset — dramatic plum-violet sky melting into glowing ember coral!
      const b = Math.round(blizzard * 18);
      grad.addColorStop(0, `rgb(${40 + b},${20 + b},${64 + b})`);
      grad.addColorStop(0.55, `rgb(${104 + b},${42 + b},${78 + b})`);
      grad.addColorStop(1, `rgb(${198 + Math.min(35, b)},${104 + b},${82 + b})`);
    } else {
      // Act IV: Aurora & Golden Dawn!
      const topR = Math.round(8 + dawn * 60 + blizzard * 14);
      const topG = Math.round(18 + dawn * 50 + blizzard * 20);
      const topB = Math.round(38 + dawn * 58 + blizzard * 28);
      const botR = Math.round(18 + dawn * 180 + blizzard * 20);
      const botG = Math.round(44 + dawn * 105 + blizzard * 26);
      const botB = Math.round(68 + dawn * 38 + blizzard * 34);
      grad.addColorStop(0, `rgb(${topR},${topG},${topB})`);
      grad.addColorStop(1, `rgb(${botR},${botG},${botB})`);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    // Subtle twinkling twilight/polar stars in upper sky
    ctx.save();
    for (let i = 0; i < 28; i++) {
      const sx = ((i * 197.3) % 1) * w;
      const sy = ((i * 71.7) % 1) * (h * 0.44);
      const tw = (0.28 + 0.72 * Math.abs(Math.sin(time * (1.2 + (i % 4) * 0.5) + i * 2.1))) * (1 - blizzard * 0.75);
      ctx.fillStyle = `rgba(241, 245, 249, ${(tw * 0.55).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 0.9 + (i % 3) * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Animated flowing Northern Lights (Aurora Borealis ribbons) during Act IV!
    if (act === 4 && dawn < 0.85) {
      this.drawAuroraRibbons(ctx, w, h, (1 - dawn * 0.9) * (1 - blizzard * 0.35), time);
    }
  }

  private drawAuroraRibbons(ctx: CanvasRenderingContext2D, w: number, h: number, strength: number, time: number): void {
    if (strength <= 0.03) return;
    ctx.save();
    const bands = [
      { yBase: h * 0.14, amp: 28, freq: 0.0042, speed: 0.55, c0: '45, 212, 191', c1: '56, 189, 248', hBand: 96 },
      { yBase: h * 0.22, amp: 34, freq: 0.0034, speed: -0.42, c0: '168, 85, 247', c1: '45, 212, 191', hBand: 84 },
      { yBase: h * 0.1, amp: 22, freq: 0.0052, speed: 0.35, c0: '52, 211, 153', c1: '253, 224, 71', hBand: 64 },
    ];
    for (const b of bands) {
      const grad = ctx.createLinearGradient(0, b.yBase - b.hBand * 0.5, 0, b.yBase + b.hBand);
      grad.addColorStop(0, `rgba(${b.c0}, 0)`);
      grad.addColorStop(0.35, `rgba(${b.c0}, ${(0.22 * strength).toFixed(3)})`);
      grad.addColorStop(0.7, `rgba(${b.c1}, ${(0.16 * strength).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${b.c1}, 0)`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-20, b.yBase - b.hBand * 0.4);
      for (let x = -20; x <= w + 40; x += 36) {
        const y =
          b.yBase +
          Math.sin(x * b.freq + time * b.speed) * b.amp +
          Math.cos(x * b.freq * 0.6 - time * b.speed * 0.8) * (b.amp * 0.45);
        ctx.lineTo(x, y);
      }
      for (let x = w + 40; x >= -20; x -= 36) {
        const y =
          b.yBase +
          b.hBand +
          Math.sin(x * b.freq + time * b.speed + 0.7) * (b.amp * 0.7);
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /** Layer 1 (soft background bokeh) & Layer 3 (fast near-camera flakes) parallax snow! */
  private drawParallaxSnow(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    flakes: BokehFlake[],
    windShift: number,
    time: number,
    act: 1 | 2 | 3 | 4,
    isBg: boolean
  ): void {
    ctx.save();
    const rgb =
      act === 3
        ? '254, 235, 224'
        : act === 4
          ? '224, 250, 248'
          : act === 1
            ? '254, 246, 232'
            : '232, 244, 255';
    for (const f of flakes) {
      const y = ((f.yFrac + time * f.speed) % 1.12 - 0.06) * h;
      const rawX = (f.xFrac * w + time * windShift * (isBg ? 0.35 : 0.75) + Math.sin(time * 1.1 + f.phase) * f.drift) % (w + 60);
      const x = rawX < -30 ? rawX + w + 60 : rawX;
      ctx.fillStyle = `rgba(${rgb}, ${f.alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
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

  private drawCitySilhouette(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    dawn: number,
    act: 1 | 2 | 3 | 4
  ): void {
    ctx.save();
    const fill =
      act === 3
        ? 'rgba(34, 18, 42, 0.56)'
        : act === 4
          ? dawn > 0.2
            ? 'rgba(28, 30, 44, 0.62)'
            : 'rgba(10, 20, 34, 0.58)'
          : 'rgba(13, 15, 23, 0.56)';
    ctx.fillStyle = fill;
    const step = 95;
    for (let x = -20; x < w + step; x += step) {
      const seed = Math.sin(x * 0.043) * 0.5 + 0.5;
      const bh = 90 + seed * 150;
      const bw = 72 + seed * 34;
      ctx.fillRect(x, h - bh, bw, bh);

      ctx.fillStyle = act === 3 ? 'rgba(253, 186, 116, 0.22)' : 'rgba(251, 191, 36, 0.16)';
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

  /** TOWN 2: Lush Realistic Painterly Piney Creek Country — Alpine Peak, Curved Snowy Hillside, Detailed Pines (Bark & Needles) & Shimmering Pond! */
  private drawCountrysideBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    dawn: number,
    act: 1 | 2 | 3 | 4,
    time: number,
    sprites: SpriteBank
  ): void {
    ctx.save();

    const bgImg = sprites.get('bg_piney_creek');
    if (bgImg) {
      // Seamless full-bleed cover crop keeping peak, hillside pines, pond & right cabin knoll framed at intimate country scale!
      const scale = Math.max(w / bgImg.naturalWidth, h / bgImg.naturalHeight);
      const dw = bgImg.naturalWidth * scale;
      const dh = bgImg.naturalHeight * scale;
      const dx = (w - dw) * 0.5;
      const dy = (h - dh) * 0.48;
      ctx.drawImage(bgImg, dx, dy, dw, dh);

      // Rich Act-responsive natural atmospheric lighting tint over the painting!
      if (act === 1) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(20, 16, 42, 0.34)');
        g.addColorStop(0.55, 'rgba(30, 22, 48, 0.12)');
        g.addColorStop(1, 'rgba(15, 18, 34, 0.22)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      } else if (act === 2) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(8, 30, 56, 0.4)');
        g.addColorStop(0.55, 'rgba(14, 52, 86, 0.16)');
        g.addColorStop(1, 'rgba(10, 28, 48, 0.26)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      } else if (act === 3) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(78, 26, 72, 0.36)');
        g.addColorStop(0.45, 'rgba(234, 88, 12, 0.18)');
        g.addColorStop(1, 'rgba(42, 18, 40, 0.24)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      } else {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, dawn > 0.2 ? 'rgba(48, 36, 60, 0.24)' : 'rgba(6, 20, 40, 0.42)');
        g.addColorStop(0.55, dawn > 0.2 ? 'rgba(245, 158, 11, 0.16)' : 'rgba(14, 48, 56, 0.16)');
        g.addColorStop(1, 'rgba(8, 18, 34, 0.26)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        if (dawn < 0.85) {
          this.drawAuroraRibbons(ctx, w, h, (1 - dawn * 0.85) * 0.9, time);
        }
      }
    } else {
      const hillGrad = ctx.createLinearGradient(0, h * 0.45, 0, h);
      hillGrad.addColorStop(0, '#22384e');
      hillGrad.addColorStop(1, '#0f1c2a');
      ctx.fillStyle = hillGrad;
      ctx.fillRect(0, h * 0.45, w, h * 0.55);
    }

    // Live gently swaying realistic snowy pine trees (furrowed bark, needles & snow clumps) framing behind the cabin!
    const pineImg = sprites.get('prop_realistic_pine');
    if (pineImg) {
      const sway = Math.sin(time * 1.15) * 0.014;
      const p1H = Math.min(340, h * 0.46);
      const p1W = (pineImg.naturalWidth / Math.max(1, pineImg.naturalHeight)) * p1H;
      ctx.save();
      ctx.translate(w * 0.955, h * 0.77);
      ctx.rotate(sway);
      ctx.drawImage(pineImg, -p1W * 0.5, -p1H, p1W, p1H);
      ctx.restore();

      const p2H = Math.min(240, h * 0.33);
      const p2W = (pineImg.naturalWidth / Math.max(1, pineImg.naturalHeight)) * p2H;
      ctx.save();
      ctx.translate(w * 0.755, h * 0.68);
      ctx.rotate(-sway * 0.85);
      ctx.globalAlpha = 0.92;
      ctx.drawImage(pineImg, -p2W * 0.5, -p2H, p2W, p2H);
      ctx.restore();
    }

    // Live animated shimmering water ripples across the realistic Country Pond!
    const pondLeft = w * 0.14;
    const pondRight = w * 0.72;
    const pondTop = h * 0.69;
    const pondBot = h * 0.94;
    ctx.strokeStyle = act === 3 ? 'rgba(254, 215, 170, 0.28)' : 'rgba(224, 242, 254, 0.26)';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    for (let r = 0; r < 11; r++) {
      const rx = pondLeft + ((r * 0.092 + 0.04) % 0.92) * (pondRight - pondLeft) + Math.sin(time * 1.4 + r * 1.7) * 10;
      const ry = pondTop + ((r * 0.19 + 0.08) % 0.85) * (pondBot - pondTop);
      const rLen = 14 + (r % 3) * 10 + Math.sin(time * 2.1 + r) * 5;
      ctx.beginPath();
      ctx.moveTo(rx - rLen, ry);
      ctx.lineTo(rx + rLen, ry);
      ctx.stroke();
    }

    // Gentle valley mist drifting softly across the base of the alpine peak
    const mistGrad = ctx.createRadialGradient(w * 0.62, h * 0.48, 12, w * 0.62, h * 0.48, w * 0.34);
    mistGrad.addColorStop(0, `rgba(241, 245, 249, ${(0.12 + 0.04 * Math.sin(time * 0.7)).toFixed(3)})`);
    mistGrad.addColorStop(1, 'rgba(241, 245, 249, 0)');
    ctx.fillStyle = mistGrad;
    ctx.fillRect(w * 0.2, h * 0.25, w * 0.75, h * 0.38);

    ctx.restore();
  }

  /** TOWN 2: Larger Realistic Timber Country Log Cabin you can HIDE INSIDE during Extreme Conditions! */
  private drawCabinHideout(
    ctx: CanvasRenderingContext2D,
    cb: CabinHideoutState,
    sprites: SpriteBank,
    time: number
  ): void {
    const x = cb.x;
    const y = cb.y;
    const w = cb.width;
    const h = cb.height;
    const urgent = cb.squallPhase === 'warning' || cb.squallPhase === 'active';
    const pulse = 0.74 + 0.26 * Math.sin(time * (urgent ? 10 : 3.2));
    const cabinImg = sprites.get('prop_country_cabin');

    ctx.save();
    ctx.translate(x, y);

    // Soft natural ground shadow anchoring the cabin cleanly into the snowy pondside knoll
    ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, 4, w * 0.5, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Warm golden hearth light spilling out across the snowbank around the cabin!
    const auraR = cb.playerInside ? w * 0.92 : urgent ? w * 0.8 : w * 0.66;
    const aura = ctx.createRadialGradient(-w * 0.08, -h * 0.38, 14, -w * 0.08, -h * 0.38, auraR);
    aura.addColorStop(
      0,
      cb.playerInside
        ? `rgba(253, 224, 71, ${(0.56 * pulse).toFixed(3)})`
        : urgent
          ? `rgba(251, 191, 36, ${(0.44 * pulse).toFixed(3)})`
          : 'rgba(251, 191, 36, 0.24)'
    );
    aura.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(-w * 0.08, -h * 0.38, auraR, 0, Math.PI * 2);
    ctx.fill();

    // Realistic curling woodsmoke rising straight from the river-stone chimney!
    const chimX = w * 0.11;
    const chimY = -h * 0.92;
    for (let s = 0; s < 6; s++) {
      const st = (time * 0.45 + s / 6) % 1;
      const sx = chimX + Math.sin(time * 1.9 + s * 1.6) * (7 + st * 18) + st * 14;
      const sy = chimY - st * 68;
      ctx.fillStyle = `rgba(241, 245, 249, ${((1 - st) * 0.44).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 5.5 + st * 14, 0, Math.PI * 2);
      ctx.fill();
    }

    if (cabinImg) {
      const drawW = w;
      const drawH = (cabinImg.naturalHeight / Math.max(1, cabinImg.naturalWidth)) * drawW;
      ctx.drawImage(cabinImg, -drawW * 0.5, -drawH + 16, drawW, drawH);

      // Flickering warm amber hearth shimmer over the two glowing frosted windows!
      const flick = 0.72 + 0.28 * Math.sin(time * 7.5);
      const win1 = ctx.createRadialGradient(-drawW * 0.04, -drawH * 0.33, 2, -drawW * 0.04, -drawH * 0.33, drawW * 0.16);
      win1.addColorStop(0, `rgba(254, 240, 138, ${(0.36 * flick).toFixed(3)})`);
      win1.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = win1;
      ctx.beginPath();
      ctx.arc(-drawW * 0.04, -drawH * 0.33, drawW * 0.16, 0, Math.PI * 2);
      ctx.fill();

      const win2 = ctx.createRadialGradient(drawW * 0.25, -drawH * 0.32, 2, drawW * 0.25, -drawH * 0.32, drawW * 0.14);
      win2.addColorStop(0, `rgba(254, 240, 138, ${(0.34 * flick).toFixed(3)})`);
      win2.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = win2;
      ctx.beginPath();
      ctx.arc(drawW * 0.25, -drawH * 0.32, drawW * 0.14, 0, Math.PI * 2);
      ctx.fill();

      // Interactive glowing open doorway light pouring out when player shelters inside (or during Extreme Squall beacon!)
      if (cb.doorOpen > 0.04 || urgent) {
        const doorGlowStrength = Math.max(cb.doorOpen, urgent ? 0.45 * pulse : 0);
        const doorX = -drawW * 0.245;
        const doorY = -drawH * 0.31;
        const dg = ctx.createRadialGradient(doorX, doorY, 4, doorX, doorY + 10, drawW * 0.22);
        dg.addColorStop(0, `rgba(254, 249, 195, ${(0.88 * doorGlowStrength).toFixed(3)})`);
        dg.addColorStop(0.55, `rgba(251, 191, 36, ${(0.45 * doorGlowStrength).toFixed(3)})`);
        dg.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.arc(doorX, doorY + 6, drawW * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = '#78350f';
      this.roundRect(ctx, -w * 0.4, -h * 0.6, w * 0.8, h * 0.6, 6);
      ctx.fill();
    }

    // Protective golden hearth shield dome around the Country Cabin while safely sheltering inside!
    if (cb.playerInside) {
      ctx.strokeStyle = `rgba(253, 224, 71, ${(0.85 * pulse).toFixed(3)})`;
      ctx.lineWidth = 3.2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.ellipse(0, -h * 0.44, w * 0.58, h * 0.64, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Crisp status badge floating cleanly above the cabin roofline
    const labelY = -h - 14;
    const labelText = cb.playerInside
      ? '🔥 SAFE INSIDE CABIN!'
      : urgent
        ? '🏠 HIDE IN CABIN NOW!'
        : '🏡 COZY CABIN HIDEOUT';
    ctx.fillStyle = cb.playerInside
      ? 'rgba(20, 83, 45, 0.94)'
      : urgent
        ? 'rgba(180, 83, 9, 0.96)'
        : 'rgba(15, 23, 42, 0.86)';
    this.roundRect(ctx, -88, labelY - 11, 176, 22, 11);
    ctx.fill();
    ctx.strokeStyle = cb.playerInside ? '#86efac' : urgent ? '#fef08a' : 'rgba(251, 191, 36, 0.6)';
    ctx.lineWidth = urgent ? 1.8 : 1.2;
    ctx.stroke();
    ctx.fillStyle = cb.playerInside ? '#dcfce7' : '#fef3c7';
    ctx.font = '700 10px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, 0, labelY);

    ctx.restore();
  }

  /** TOWN 2: Extreme Conditions Polar Whiteout Squall overlay & shelter banner! */
  private drawExtremeSquallOverlay(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    cb: CabinHideoutState,
    time: number
  ): void {
    ctx.save();
    if (cb.squallIntensity > 0.04) {
      // Fierce freezing whiteout gale across the screen (softened cozy tint if safe inside the cabin!)
      const alpha = cb.playerInside ? cb.squallIntensity * 0.14 : cb.squallIntensity * 0.34;
      ctx.fillStyle = `rgba(186, 230, 253, ${alpha.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = `rgba(240, 249, 255, ${(cb.squallIntensity * 0.55).toFixed(3)})`;
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 30; i++) {
        const y = (i * 57 + time * 140) % h;
        const x = (((time * (920 + i * 25) + i * 160) % (w + 360)) + (w + 360)) % (w + 360) - 180;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 150, y + 26);
        ctx.stroke();
      }
    }

    if (cb.squallPhase === 'warning' || cb.squallPhase === 'active') {
      const bw = Math.min(480, w - 32);
      const bx = (w - bw) * 0.5;
      const by = Math.max(82, h * 0.13);
      const pulse = 0.8 + 0.2 * Math.sin(time * 12);

      ctx.fillStyle = cb.playerInside
        ? 'rgba(20, 83, 45, 0.92)'
        : cb.squallPhase === 'active'
          ? 'rgba(153, 27, 27, 0.94)'
          : 'rgba(146, 64, 14, 0.92)';
      this.roundRect(ctx, bx, by, bw, 42, 13);
      ctx.fill();
      ctx.strokeStyle = cb.playerInside ? '#86efac' : `rgba(254, 240, 138, ${pulse.toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 13px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const sec = Math.max(1, Math.ceil(cb.squallTimer));
      const msg = cb.playerInside
        ? `🔥 Cozy & Safe inside the Country Cabin! (${sec}s left)`
        : cb.squallPhase === 'active'
          ? `🥶 EXTREME STORM SQUALL (${sec}s)! Move into the Country Cabin →`
          : `⚠️ EXTREME STORM IN ${sec}s! Shelter inside the Small Country Cabin →`;
      ctx.fillText(msg, w * 0.5, by + 21);
    }

    ctx.restore();
  }

  private drawLedge(
    ctx: CanvasRenderingContext2D,
    ledge: LedgeState,
    world: SnowWorld,
    time: number,
    freezingSnap: boolean,
    isCountry = false
  ): void {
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
      } else if (isCountry) {
        // Warm rustic hand-hewn cedar timber planks for Piney Creek Country!
        const woodGrad = ctx.createLinearGradient(0, y - 40, 0, y + h + 40);
        woodGrad.addColorStop(0, '#7c4a26');
        woodGrad.addColorStop(0.5, '#5c3418');
        woodGrad.addColorStop(1, '#3b1f0d');
        ctx.fillStyle = woodGrad;
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = 'rgba(28, 14, 6, 0.42)';
        ctx.lineWidth = 1.4;
        for (let i = 0; i < cols; i += 8) {
          const cx = x + (i + 0.5) * colWidth;
          ctx.beginPath();
          ctx.moveTo(cx, baseY[i] - 2);
          ctx.lineTo(cx, baseY[i] + h + 2);
          ctx.stroke();
        }
        ctx.restore();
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
      ctx.fillStyle = isCountry ? '#6b3e1f' : config.style === 'roof' ? '#313544' : '#2a2e3b';
      this.roundRect(ctx, x, y, width, h, 8);
      ctx.fill();
      ctx.strokeStyle = isCountry ? 'rgba(253, 224, 71, 0.2)' : 'rgba(255, 255, 255, 0.12)';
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

    // VISUAL CONTRAST REVEAL (Phase 1 Dopamine Pearl):
    // Warm golden string lights & glowing edge trim bloom alive right where you sweep the snow clean!
    const bulbSpacing = Math.max(5, Math.floor(cols / 11));
    for (let i = 2; i < cols - 2; i += bulbSpacing) {
      const depth = world.getTotalDepth(ledge, i);
      const cleanFactor = Math.max(0, Math.min(1, 1 - depth / 11));
      const twinkle = 0.84 + 0.16 * Math.sin(time * 4.5 + i * 0.9);
      const bx = x + (i + 0.5) * colWidth;
      const by = baseY[i] + Math.min(h * 0.42, 8);
      const alpha = (0.14 + cleanFactor * 0.86) * twinkle;

      if (cleanFactor > 0.25) {
        const haloR = 11 + cleanFactor * 15;
        const glow = ctx.createRadialGradient(bx, by, 1, bx, by, haloR);
        glow.addColorStop(0, `rgba(253, 224, 71, ${(0.52 * cleanFactor * twinkle).toFixed(3)})`);
        glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(bx, by, haloR, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle =
        cleanFactor > 0.55
          ? `rgba(254, 240, 138, ${alpha.toFixed(3)})`
          : `rgba(245, 158, 11, ${(alpha * 0.65).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(bx, by, 2.2 + cleanFactor * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // WET-SHEEN MELTED TRAILS & VISIBLE REFREEZE FROST VEINS!
    for (let i = 0; i < cols; i++) {
      const ws = ledge.wetSheen[i];
      if (ws <= 0.06) continue;
      if (world.getTotalDepth(ledge, i) > 2.8) continue;
      const cx = x + (i + 0.5) * colWidth;
      const sy = baseY[i] + 1.5;
      const shimmer = 0.72 + 0.28 * Math.sin(time * 6 + i * 0.7);
      ctx.fillStyle = `rgba(125, 211, 252, ${(ws * 0.42 * shimmer).toFixed(3)})`;
      ctx.fillRect(cx - colWidth * 0.5, sy - 1.5, colWidth + 0.6, 3.6);

      // During Freezing Snap, crystalline frost veins visibly crackle across wet melted puddles!
      if (freezingSnap && ws > 0.24 && i % 3 === 0) {
        ctx.strokeStyle = `rgba(224, 242, 254, ${(ws * 0.85).toFixed(3)})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(cx, sy);
        ctx.lineTo(cx + 4, sy - 3);
        ctx.moveTo(cx, sy);
        ctx.lineTo(cx - 3.5, sy + 2.5);
        ctx.stroke();
      }
    }

    // Rustic hanging translucent icicles underneath country timber eaves & curved bridges!
    if (isCountry) {
      ctx.save();
      for (let i = 3; i < cols - 3; i += 7) {
        const icLen = 6 + ((i * 19) % 12);
        const ix = x + (i + 0.5) * colWidth;
        const iy = baseY[i] + h - 1;
        ctx.fillStyle = 'rgba(210, 238, 255, 0.72)';
        ctx.beginPath();
        ctx.moveTo(ix - 2.4, iy);
        ctx.lineTo(ix + 2.4, iy);
        ctx.lineTo(ix, iy + icLen);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  private drawSnowdrift(
    ctx: CanvasRenderingContext2D,
    ledge: LedgeState,
    world: SnowWorld,
    time: number,
    act: 1 | 2 | 3 | 4
  ): void {
    const { x, cols, colWidth, baseY, powder, packed, blueSnow, purpleSnow, ice, salt } = ledge;
    if (cols < 2) return;

    let maxD = 0;
    let minTopY = Infinity;
    let maxBaseY = -Infinity;
    let hasPacked = false;
    let hasBlue = false;
    let hasPurple = false;
    let hasIce = false;
    let hasSalt = false;
    for (let i = 0; i < cols; i++) {
      const d = powder[i] + packed[i] + blueSnow[i] + purpleSnow[i] + ice[i];
      if (d > maxD) maxD = d;
      const topY = baseY[i] - d;
      if (topY < minTopY) minTopY = topY;
      if (baseY[i] > maxBaseY) maxBaseY = baseY[i];
      if (packed[i] > 1.0) hasPacked = true;
      if (blueSnow[i] > 0.35) hasBlue = true;
      if (purpleSnow[i] > 0.35) hasPurple = true;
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
      if (act === 3) {
        // Alpine Sunset warm rose-ivory crest fading to cool twilight snow shadow
        snowGrad.addColorStop(0, '#fff7ed');
        snowGrad.addColorStop(0.55, '#f4e7ec');
        snowGrad.addColorStop(1, '#c5b8d4');
      } else if (act === 4) {
        // Aurora crystalline frost-white crest
        snowGrad.addColorStop(0, '#f4fffd');
        snowGrad.addColorStop(0.62, '#e2f2f8');
        snowGrad.addColorStop(1, '#b6d2e4');
      } else {
        snowGrad.addColorStop(0, '#ffffff');
        snowGrad.addColorStop(0.65, '#e8eff7');
        snowGrad.addColorStop(1, '#c8d7e8');
      }
      ctx.fillStyle = snowGrad;
      ctx.fill();

      // Natural sculpted snow character: soft curved wind-carved sastrugi shadows & sunlit ridge!
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = act === 3 ? 'rgba(180, 140, 165, 0.28)' : 'rgba(130, 162, 198, 0.32)';
      ctx.lineWidth = 2.2;
      for (const ribOff of [9, 20, 34]) {
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < cols; i++) {
          const d = powder[i] + packed[i] + ice[i];
          if (d < ribOff + 3) {
            started = false;
            continue;
          }
          const cx = x + (i + 0.5) * colWidth;
          const ry = world.getSnowTopY(ledge, i) + ribOff + Math.sin(i * 0.35 + ribOff) * 2.2;
          if (!started) {
            ctx.moveTo(cx, ry);
            started = true;
          } else {
            ctx.lineTo(cx, ry);
          }
        }
        ctx.stroke();
      }
      ctx.restore();

      ctx.beginPath();
      for (let i = 0; i < cols; i++) {
        const cx = x + (i + 0.5) * colWidth;
        const ty = world.getSnowTopY(ledge, i) + 0.8;
        if (i === 0) ctx.moveTo(cx, ty);
        else ctx.lineTo(cx, ty);
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Diamond-Dust Specular Sparkles glinting across settled snowdrifts!
      for (let i = 2; i < cols - 2; i += 7) {
        const d = powder[i] + packed[i] + ice[i];
        if (d < 4) continue;
        const twinkle = Math.sin(time * 5.2 + i * 2.13 + ledge.y * 0.1);
        if (twinkle < 0.72) continue;
        const glintAlpha = (twinkle - 0.72) / 0.28;
        const sx = x + (i + 0.5) * colWidth;
        const sy = world.getSnowTopY(ledge, i) + Math.min(d * 0.35, 6);
        const r = 2.4 + glintAlpha * 2.2;
        ctx.strokeStyle = `rgba(255, 255, 255, ${(glintAlpha * 0.92).toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(sx - r, sy);
        ctx.lineTo(sx + r, sy);
        ctx.moveTo(sx, sy - r);
        ctx.lineTo(sx, sy + r);
        ctx.stroke();
      }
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

    // 2b. Ultra-Light Airy Pale-Blue Feather Snow (ONLY the Air Blower can blow it!)
    if (hasBlue) {
      let bi = 0;
      while (bi < cols) {
        if (blueSnow[bi] <= 0.35) {
          bi++;
          continue;
        }
        const segStart = bi;
        while (bi < cols && blueSnow[bi] > 0.35) bi++;
        const segEnd = bi - 1;

        ctx.beginPath();
        for (let k = segStart; k <= segEnd; k++) {
          const cx = x + (k + 0.5) * colWidth;
          const puffWave = Math.sin(k * 0.85 + time * 2.6) * 1.4;
          const topY = baseY[k] - (powder[k] + packed[k] + blueSnow[k]) - puffWave;
          if (k === segStart) ctx.moveTo(cx, topY);
          else ctx.lineTo(cx, topY);
        }
        for (let k = segEnd; k >= segStart; k--) {
          const cx = x + (k + 0.5) * colWidth;
          const botY = baseY[k] - (powder[k] + packed[k]) + 1.8;
          ctx.lineTo(cx, botY);
        }
        ctx.closePath();

        const blueGrad = ctx.createLinearGradient(0, minTopY - 4, 0, maxBaseY);
        blueGrad.addColorStop(0, 'rgba(232, 249, 255, 0.96)');
        blueGrad.addColorStop(0.45, 'rgba(176, 230, 255, 0.93)');
        blueGrad.addColorStop(1, 'rgba(125, 211, 252, 0.88)');
        ctx.fillStyle = blueGrad;
        ctx.fill();

        // Soft glowing airy baby-blue crest & wispy floating motes
        ctx.beginPath();
        for (let k = segStart; k <= segEnd; k++) {
          const cx = x + (k + 0.5) * colWidth;
          const puffWave = Math.sin(k * 0.85 + time * 2.6) * 1.4;
          const topY = baseY[k] - (powder[k] + packed[k] + blueSnow[k]) - puffWave;
          if (k === segStart) ctx.moveTo(cx, topY);
          else ctx.lineTo(cx, topY);
        }
        ctx.strokeStyle = 'rgba(224, 247, 255, 0.96)';
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.stroke();

        for (let k = segStart + 1; k <= segEnd; k += 4) {
          const cx = x + (k + 0.5) * colWidth;
          const floatY =
            baseY[k] -
            (powder[k] + packed[k] + blueSnow[k]) -
            4 -
            Math.abs(Math.sin(time * 2.8 + k * 0.9)) * 6;
          ctx.fillStyle = 'rgba(186, 235, 255, 0.78)';
          ctx.beginPath();
          ctx.arc(cx + Math.sin(time * 3.1 + k) * 2.5, floatY, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 2c. VELVET PURPLE SNOW (Town 2 Country — ONLY the Broom (1) gently shaves it layer by layer!)
    if (hasPurple) {
      let pi = 0;
      while (pi < cols) {
        if (purpleSnow[pi] <= 0.35) {
          pi++;
          continue;
        }
        const segStart = pi;
        while (pi < cols && purpleSnow[pi] > 0.35) pi++;
        const segEnd = pi - 1;

        ctx.beginPath();
        for (let k = segStart; k <= segEnd; k++) {
          const cx = x + (k + 0.5) * colWidth;
          const topY = baseY[k] - (powder[k] + packed[k] + blueSnow[k] + purpleSnow[k]);
          if (k === segStart) ctx.moveTo(cx, topY);
          else ctx.lineTo(cx, topY);
        }
        for (let k = segEnd; k >= segStart; k--) {
          const cx = x + (k + 0.5) * colWidth;
          const botY = baseY[k] - (powder[k] + packed[k] + blueSnow[k]) + 1.8;
          ctx.lineTo(cx, botY);
        }
        ctx.closePath();

        const purpleGrad = ctx.createLinearGradient(0, minTopY - 4, 0, maxBaseY);
        purpleGrad.addColorStop(0, '#f5e8ff');
        purpleGrad.addColorStop(0.28, '#d8b4fe');
        purpleGrad.addColorStop(0.68, '#a855f7');
        purpleGrad.addColorStop(1, '#6b21a8');
        ctx.fillStyle = purpleGrad;
        ctx.fill();

        // Creamy sculpted lavender top contour & velvety horizontal shaving strata
        ctx.beginPath();
        for (let k = segStart; k <= segEnd; k++) {
          const cx = x + (k + 0.5) * colWidth;
          const topY = baseY[k] - (powder[k] + packed[k] + blueSnow[k] + purpleSnow[k]);
          if (k === segStart) ctx.moveTo(cx, topY);
          else ctx.lineTo(cx, topY);
        }
        ctx.strokeStyle = 'rgba(250, 245, 255, 0.94)';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.stroke();

        // Soft velvety shaving layer lines inside deep purple snowbanks!
        ctx.strokeStyle = 'rgba(243, 232, 255, 0.28)';
        ctx.lineWidth = 1.2;
        for (const layerOff of [14, 28, 44]) {
          ctx.beginPath();
          let started = false;
          for (let k = segStart; k <= segEnd; k++) {
            if (purpleSnow[k] < layerOff + 4) {
              started = false;
              continue;
            }
            const cx = x + (k + 0.5) * colWidth;
            const ly = baseY[k] - (powder[k] + packed[k] + blueSnow[k] + purpleSnow[k]) + layerOff;
            if (!started) {
              ctx.moveTo(cx, ly);
              started = true;
            } else {
              ctx.lineTo(cx, ly);
            }
          }
          ctx.stroke();
        }
      }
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
          const botY = baseY[k] - (powder[k] + packed[k] + blueSnow[k] + purpleSnow[k]) + 1.5;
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

    // Cool aviator shades once cheered 4x (Snowman counter-attack Easter Egg!)
    if (s.hasShades) {
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.2;
      this.roundRect(ctx, -10.5, -46.5, 9, 6.2, 2.5);
      ctx.fill();
      ctx.stroke();
      this.roundRect(ctx, 1.5, -46.5, 9, 6.2, 2.5);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-1.5, -44);
      ctx.lineTo(1.5, -44);
      ctx.stroke();
      // Cool cyan lens glint
      ctx.fillStyle = 'rgba(125, 211, 252, 0.7)';
      ctx.fillRect(-8.5, -45, 3, 1.5);
      ctx.fillRect(3.5, -45, 3, 1.5);
    }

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
    sprites: SpriteBank,
    cosmetics: PlayerCosmetics,
    time: number
  ): void {
    const img = sprites.get('tool_rcplow');
    const paint = getTruckPaintDef(cosmetics.equippedTruckPaint);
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
      ctx.save();
      if (paint.rainbow) {
        ctx.filter = `hue-rotate(${Math.round((time * 140) % 360)}deg) saturate(1.65)`;
      } else if (paint.cssFilter !== 'none') {
        ctx.filter = paint.cssFilter;
      }
      ctx.drawImage(img, -w * 0.5, -h + 4, w, h);
      ctx.restore();
    } else {
      ctx.fillStyle = paint.rainbow ? `hsl(${(time * 140) % 360}, 85%, 56%)` : paint.swatch;
      this.roundRect(ctx, -16, -20, 32, 16, 4);
      ctx.fill();
    }

    // Mini custom topper on RC Plow too!
    if (cosmetics.equippedTruckTopper === 'giant_crown') {
      this.drawMiniCrown(ctx, 0, -34, 0.72);
    } else if (cosmetics.equippedTruckTopper === 'reindeer_antlers') {
      this.drawReindeerAntlers(ctx, 0, -34, 0.55);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(26, -12, 3.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (cosmetics.equippedTruckTopper === 'racing_flames') {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(-24, -14);
      ctx.lineTo(-36 - Math.sin(time * 28) * 5, -18);
      ctx.lineTo(-24, -8);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  private drawPlowTruck(
    ctx: CanvasRenderingContext2D,
    truck: PlowTruckState,
    sprites: SpriteBank,
    cosmetics: PlayerCosmetics,
    time: number
  ): void {
    const img = sprites.get('plow_truck');
    const paint = getTruckPaintDef(cosmetics.equippedTruckPaint);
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
      ctx.save();
      if (paint.rainbow) {
        ctx.filter = `hue-rotate(${Math.round((time * 150) % 360)}deg) saturate(1.7)`;
      } else if (paint.cssFilter !== 'none') {
        ctx.filter = paint.cssFilter;
      }
      ctx.drawImage(img, -w * 0.48, -h + 6, w, h);
      ctx.restore();
    } else {
      ctx.fillStyle = paint.rainbow ? `hsl(${(time * 150) % 360}, 85%, 56%)` : paint.swatch;
      this.roundRect(ctx, -64, -50, 130, 44, 8);
      ctx.fill();
    }

    // Custom Racing Stripe along the truck door matching chosen Paint Wrap!
    if (cosmetics.equippedTruckPaint !== 'classic') {
      ctx.fillStyle = paint.rainbow ? `hsl(${(time * 180 + 90) % 360}, 95%, 65%)` : paint.stripe;
      ctx.globalAlpha = 0.85;
      this.roundRect(ctx, -78, -36, 98, 5, 2.5);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Custom Truck Roof Topper / Accessories!
    if (cosmetics.equippedTruckTopper === 'reindeer_antlers') {
      this.drawReindeerAntlers(ctx, 22, -82, 1.15);
      // Glowing Rudolph Red Nose on the plow grille!
      const noseGlow = ctx.createRadialGradient(84, -34, 2, 84, -34, 16);
      noseGlow.addColorStop(0, 'rgba(239, 68, 68, 0.95)');
      noseGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = noseGlow;
      ctx.beginPath();
      ctx.arc(84, -34, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(84, -34, 6.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (cosmetics.equippedTruckTopper === 'giant_crown') {
      this.drawMiniCrown(ctx, 20, -82, 1.45);
    } else if (cosmetics.equippedTruckTopper === 'racing_flames') {
      // Animated racing exhaust flames + checkered flag on cab!
      for (let f = 0; f < 3; f++) {
        const flen = 28 + Math.sin(time * 32 + f * 2) * 12;
        ctx.fillStyle = f === 0 ? '#ef4444' : f === 1 ? '#f97316' : '#fef08a';
        ctx.beginPath();
        ctx.moveTo(-88, -36 + f * 4);
        ctx.lineTo(-88 - flen, -32 + f * 2);
        ctx.lineTo(-88, -22 + f * 3);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-12, -74);
      ctx.lineTo(-12, -108);
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(-12, -108);
      ctx.lineTo(-42, -100 + Math.sin(time * 18) * 4);
      ctx.lineTo(-12, -91);
      ctx.closePath();
      ctx.fill();
    } else if (cosmetics.equippedTruckTopper === 'shooting_star') {
      for (let s = 0; s < 5; s++) {
        const sx = -96 - s * 22 + Math.sin(time * 12 + s) * 4;
        const sy = -44 + Math.cos(time * 10 + s * 1.4) * 14;
        this.drawFivePointStar(ctx, sx, sy, 7.5 - s * 0.9, `hsl(${(time * 220 + s * 60) % 360}, 95%, 68%)`, time * 4 + s);
      }
    }

    // Personalized Custom Truck Nameplate painted right on the truck side!
    if (cosmetics.truckName) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      this.roundRect(ctx, -84, -64, 108, 20, 6);
      ctx.fill();
      ctx.strokeStyle = paint.rainbow ? `hsl(${(time * 160) % 360}, 95%, 65%)` : paint.stripe;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = '800 10px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cosmetics.truckName, -30, -54);
    }

    ctx.restore();
  }

  private drawMiniCrown(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-12, 4);
    ctx.lineTo(-14, -10);
    ctx.lineTo(-5, -2);
    ctx.lineTo(0, -14);
    ctx.lineTo(5, -2);
    ctx.lineTo(14, -10);
    ctx.lineTo(12, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(0, -1, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawReindeerAntlers(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 6, 4);
      ctx.lineTo(side * 16, -16);
      ctx.lineTo(side * 24, -22);
      ctx.moveTo(side * 12, -8);
      ctx.lineTo(side * 6, -18);
      ctx.moveTo(side * 16, -16);
      ctx.lineTo(side * 14, -26);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawFivePointStar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    fill: string,
    rot: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * 0.44;
      const a = (i * Math.PI) / 5 - Math.PI * 0.5;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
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

  /** Swirling LETHAL Snownado funnel with violent directional whip-jerks! */
  private drawSnownado(ctx: CanvasRenderingContext2D, sn: SnownadoState, time: number): void {
    ctx.save();
    const topY = sn.y - sn.height;
    const isJerking = sn.jerkBurstTimer > 0;
    const swayTop = Math.sin(sn.spinPhase * 0.32) * 16 + sn.leanX;

    // Subtle red lethal danger halo at the base touchpoint (flashes fiercely on violent jerks!)
    const basePulse = isJerking ? 1.15 : 0.72 + 0.28 * Math.sin(time * 16);
    const dangerGlow = ctx.createRadialGradient(sn.x, sn.y - 6, 4, sn.x, sn.y - 6, sn.radius * (isJerking ? 2.4 : 1.9));
    dangerGlow.addColorStop(0, `rgba(239, 68, 68, ${Math.min(0.85, (isJerking ? 0.68 : 0.42) * basePulse)})`);
    dangerGlow.addColorStop(0.55, `rgba(56, 189, 248, ${0.26 * basePulse})`);
    dangerGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = dangerGlow;
    ctx.beginPath();
    ctx.ellipse(sn.x, sn.y - 4, sn.radius * (isJerking ? 2.3 : 1.9), sn.radius * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();

    // Translucent outer snow vortex body (widens smoothly toward top)
    const bodyGrad = ctx.createLinearGradient(sn.x, topY, sn.x, sn.y);
    bodyGrad.addColorStop(0, isJerking ? 'rgba(254, 202, 202, 0.72)' : 'rgba(186, 230, 253, 0.58)');
    bodyGrad.addColorStop(0.45, 'rgba(241, 245, 249, 0.82)');
    bodyGrad.addColorStop(1, 'rgba(224, 242, 254, 0.94)');

    ctx.beginPath();
    ctx.moveTo(sn.x + swayTop - sn.radius * 1.85, topY);
    ctx.quadraticCurveTo(sn.x + swayTop * 0.35 - sn.radius * 0.9, sn.y - sn.height * 0.45, sn.x - sn.radius * 0.46, sn.y);
    ctx.lineTo(sn.x + sn.radius * 0.46, sn.y);
    ctx.quadraticCurveTo(sn.x + swayTop * 0.35 + sn.radius * 0.9, sn.y - sn.height * 0.45, sn.x + swayTop + sn.radius * 1.85, topY);
    ctx.closePath();
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Helical spinning wind bands climbing the tornado cone
    const rings = 9;
    for (let i = 0; i < rings; i++) {
      const t = i / (rings - 1); // 0 = base, 1 = top
      const ry = sn.y - t * sn.height;
      const sway = swayTop * t + Math.sin(sn.spinPhase * 0.6 + i * 0.9) * (6 + t * 8);
      const rx = sn.radius * (0.48 + t * 1.42);
      const thickness = 3.2 + t * 4.5;

      ctx.strokeStyle = isJerking && i % 2 === 1
        ? 'rgba(252, 165, 165, 0.92)'
        : i % 2 === 0
          ? 'rgba(255, 255, 255, 0.85)'
          : 'rgba(125, 211, 252, 0.78)';
      ctx.lineWidth = isJerking ? 3.2 : 2.6;
      ctx.beginPath();
      ctx.ellipse(sn.x + sway, ry, rx, thickness, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Orbiting flying snow chunks around each ring
      const orbAng = sn.spinPhase * (1.2 + (1 - t) * 0.6) + i * 1.7;
      const ox = sn.x + sway + Math.cos(orbAng) * (rx + 6);
      const oy = ry + Math.sin(orbAng) * (thickness + 3);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ox, oy, 2.2 + (1 - t) * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Swirl cloud cap at the top of the funnel
    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.beginPath();
    ctx.ellipse(sn.x + swayTop, topY, sn.radius * 2.05, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp warning label above funnel
    const labelY = Math.max(58, topY - 18);
    ctx.fillStyle = isJerking ? 'rgba(185, 28, 28, 0.95)' : 'rgba(127, 29, 29, 0.88)';
    this.roundRect(ctx, sn.x + swayTop - 58, labelY - 11, 116, 20, 10);
    ctx.fill();
    ctx.strokeStyle = isJerking ? '#fef08a' : 'rgba(252, 165, 165, 0.85)';
    ctx.lineWidth = isJerking ? 1.8 : 1.2;
    ctx.stroke();

    ctx.fillStyle = isJerking ? '#fef08a' : '#fecaca';
    ctx.font = '700 10px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isJerking ? '⚡ SNOWNADO JERK!' : '🌪 SNOWNADO! DODGE', sn.x + swayTop, labelY - 1);

    ctx.restore();
  }

  /** Clickable bouncing Helper Bell popup on last 4 levels! */
  private drawHelperBell(
    ctx: CanvasRenderingContext2D,
    helper: SweeperHelperState,
    sprites: SpriteBank,
    time: number
  ): void {
    const bob = Math.sin(helper.animPhase) * 7;
    const x = helper.bellX;
    const y = helper.bellY + bob;
    const r = 32;
    const pct = Math.max(0, Math.min(1, helper.bellTimer / 9.5));

    ctx.save();
    ctx.translate(x, y);

    // Radiant beacon halo so it's impossible to miss
    const halo = ctx.createRadialGradient(0, 0, 8, 0, 0, r * 2.1);
    halo.addColorStop(0, 'rgba(52, 211, 153, 0.52)');
    halo.addColorStop(0.55, 'rgba(251, 191, 36, 0.25)');
    halo.addColorStop(1, 'rgba(52, 211, 153, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Glowing medallion disc
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Countdown progress ring
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, r - 2, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, r - 2, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * pct);
    ctx.stroke();

    // Cute mini winter helper face + sweeping broom inside medallion
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.arc(0, 10, 12, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(0, -4, 9.5, 0, Math.PI * 2);
    ctx.fill();
    // Cozy orange pom-pom knit cap
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(0, -9, 10, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(0, -20, 4, 0, Math.PI * 2);
    ctx.fill();
    // Eyes & happy grin
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(-3.5, -4, 1.5, 0, Math.PI * 2);
    ctx.arc(3.5, -4, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Mini broom sprite tucked beside helper
    const broomImg = sprites.get('tool_rake');
    if (broomImg) {
      ctx.save();
      ctx.translate(15, 6);
      ctx.rotate(Math.sin(time * 10) * 0.25);
      ctx.drawImage(broomImg, -11, -11, 22, 22);
      ctx.restore();
    }

    // Crisp tap prompt pill below medallion
    ctx.fillStyle = 'rgba(6, 78, 59, 0.92)';
    this.roundRect(ctx, -56, r + 6, 112, 20, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.8)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#a7f3d0';
    ctx.font = '700 10px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🧹 CLICK HELPER!', 0, r + 16);

    ctx.restore();
  }

  /** Cute bundled Little Sweeper Helper actively sweeping snow across roofs! */
  private drawActiveHelper(
    ctx: CanvasRenderingContext2D,
    helper: SweeperHelperState,
    sprites: SpriteBank,
    time: number
  ): void {
    const hop = Math.abs(Math.sin(helper.animPhase)) * 6;
    const sweepSwing = Math.sin(helper.animPhase * 1.4) * 0.45;
    const pct = Math.max(0, helper.life / Math.max(1, helper.maxLife));

    ctx.save();
    ctx.translate(helper.x, helper.y - hop);

    // Remaining time mini bar above head
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    this.roundRect(ctx, -18, -56, 36, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = '#34d399';
    this.roundRect(ctx, -17, -55, 34 * pct, 3, 1.5);
    ctx.fill();

    ctx.scale(helper.dir, 1);

    // Boots
    ctx.fillStyle = '#451a03';
    ctx.beginPath();
    ctx.ellipse(-6, -3, 5, 3.5, 0, 0, Math.PI * 2);
    ctx.ellipse(6, -3, 5, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Puffy teal parka body
    ctx.fillStyle = '#0ea5e9';
    this.roundRect(ctx, -12, -26, 24, 23, 8);
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(-2, -25, 4, 21);

    // Scarf fluttering behind
    ctx.fillStyle = '#f97316';
    this.roundRect(ctx, -11, -28, 22, 5, 2.5);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-9, -26);
    ctx.lineTo(-20, -20 + Math.sin(time * 14) * 3);
    ctx.lineTo(-17, -15 + Math.sin(time * 14) * 3);
    ctx.lineTo(-7, -23);
    ctx.closePath();
    ctx.fill();

    // Rosy head
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(0, -35, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(244, 63, 94, 0.4)';
    ctx.beginPath();
    ctx.arc(5, -33, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(4, -36, 1.6, 0, Math.PI * 2);
    ctx.fill();

    // Pom-pom knit beanie
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(0, -39, 10.5, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(-2, -50, 4.2, 0, Math.PI * 2);
    ctx.fill();

    // Animated broom held out front sweeping snow!
    const broomImg = sprites.get('tool_rake');
    ctx.save();
    ctx.translate(14, -14);
    ctx.rotate(sweepSwing);
    ctx.scale(-1, 1);
    if (broomImg) {
      ctx.drawImage(broomImg, -18, -18, 36, 36);
    } else {
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(0, 14);
      ctx.stroke();
    }
    ctx.restore();

    ctx.restore();
  }

  /** In-game Tool-Gated Side-Game Portals: Secret Cave (Broom), Frozen Harbor (Ice Pick/Salt), Snowball Fort (Broom/Shovel)! */
  private drawSecretCave(
    ctx: CanvasRenderingContext2D,
    cave: SecretCaveState,
    activeTool: ToolId,
    time: number
  ): void {
    const x = cave.x;
    const y = cave.y;
    const pulse = 0.78 + 0.22 * Math.sin(cave.pulsePhase);

    ctx.save();
    ctx.translate(x, y);

    if (cave.kind === 'icebreaker') {
      const toolReady = activeTool === 'pick' || activeTool === 'salt';
      // Shimmering arctic cyan aura
      const aura = ctx.createRadialGradient(0, -28, 6, 0, -28, 74);
      aura.addColorStop(0, `rgba(56, 189, 248, ${0.34 + cave.sweepProgress * 0.42})`);
      aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -28, 74, 0, Math.PI * 2);
      ctx.fill();

      // Wooden dock pilings & brass ship wheel inside frozen crystal block
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-34, -14, 68, 18);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, -34, 20, 0, Math.PI * 2);
      ctx.stroke();
      for (let s = 0; s < 8; s++) {
        const a = (s * Math.PI) / 4 + time * 0.35;
        ctx.beginPath();
        ctx.moveTo(0, -34);
        ctx.lineTo(Math.cos(a) * 26, -34 + Math.sin(a) * 26);
        ctx.stroke();
      }
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(0, -34, 6, 0, Math.PI * 2);
      ctx.fill();

      // Translucent jagged cyan ice casing shrinking as player cracks/salts it!
      const iceCover = Math.max(0, 1 - cave.sweepProgress);
      if (iceCover > 0.03) {
        const iceH = 62 * iceCover;
        ctx.fillStyle = 'rgba(56, 189, 248, 0.62)';
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.94)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-40, 4);
        ctx.lineTo(-34, 4 - iceH * 0.85);
        ctx.lineTo(-10, 4 - iceH);
        ctx.lineTo(18, 4 - iceH * 0.92);
        ctx.lineTo(40, 4 - iceH * 0.55);
        ctx.lineTo(38, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      if (cave.sweepProgress > 0.01) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, -28, 34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, -28, 34, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * cave.sweepProgress);
        ctx.stroke();
      }

      const labelText =
        cave.sweepProgress > 0.05
          ? `⛏️ BREAKING ICE ${Math.round(cave.sweepProgress * 100)}%`
          : toolReady
            ? '🚢 ICE-BREAKER — CRACK!'
            : '🚢 ICE-BREAKER (PICK 4 / SALT 3)';
      ctx.fillStyle = `rgba(12, 28, 46, ${0.88 * pulse + 0.1})`;
      this.roundRect(ctx, -92, -88, 184, 20, 10);
      ctx.fill();
      ctx.strokeStyle = toolReady ? 'rgba(56, 189, 248, 0.95)' : 'rgba(148, 163, 184, 0.65)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = toolReady ? '#bae6fd' : '#e2e8f0';
      ctx.font = '700 10px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, 0, -78);
      ctx.restore();
      return;
    }

    if (cave.kind === 'siege') {
      const toolReady = activeTool === 'rake' || activeTool === 'shovel';
      const aura = ctx.createRadialGradient(0, -26, 6, 0, -26, 74);
      aura.addColorStop(0, `rgba(249, 115, 22, ${0.32 + cave.sweepProgress * 0.42})`);
      aura.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -26, 74, 0, Math.PI * 2);
      ctx.fill();

      // Snowball Fort timber wall battlements + fluttering crimson pennant
      ctx.fillStyle = '#78350f';
      this.roundRect(ctx, -40, -34, 80, 38, 4);
      ctx.fill();
      ctx.fillStyle = '#92400e';
      for (let m = -36; m <= 24; m += 20) {
        ctx.fillRect(m, -46, 14, 14);
      }
      // Flagpole + waving banner
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -34);
      ctx.lineTo(0, -70);
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(0, -70);
      ctx.lineTo(28, -62 + Math.sin(time * 9) * 3);
      ctx.lineTo(0, -52);
      ctx.closePath();
      ctx.fill();

      // Buried snow mound covering fort — shrinks as player clears it!
      const snowCover = Math.max(0, 1 - cave.sweepProgress);
      if (snowCover > 0.03) {
        const plugH = 48 * snowCover;
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(-46, 4);
        ctx.quadraticCurveTo(-18, 4 - plugH * 1.15, 0, 4 - plugH);
        ctx.quadraticCurveTo(22, 4 - plugH * 1.1, 46, 4);
        ctx.closePath();
        ctx.fill();
      }

      if (cave.sweepProgress > 0.01) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, -26, 34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, -26, 34, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * cave.sweepProgress);
        ctx.stroke();
      }

      const labelText =
        cave.sweepProgress > 0.05
          ? `🧹 UNCOVERING FORT ${Math.round(cave.sweepProgress * 100)}%`
          : toolReady
            ? '🏰 FORT SIEGE — UNCOVER!'
            : '🏰 FORT SIEGE (BROOM 1 / SHOVEL 2)';
      ctx.fillStyle = `rgba(34, 16, 18, ${0.88 * pulse + 0.1})`;
      this.roundRect(ctx, -96, -92, 192, 20, 10);
      ctx.fill();
      ctx.strokeStyle = toolReady ? 'rgba(251, 146, 60, 0.95)' : 'rgba(148, 163, 184, 0.65)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = toolReady ? '#fed7aa' : '#e2e8f0';
      ctx.font = '700 10px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, 0, -82);
      ctx.restore();
      return;
    }

    const hasBroomSelected = activeTool === 'rake';

    // Warm golden mystery glow radiating from deep inside the rock formation
    const aura = ctx.createRadialGradient(0, -24, 6, 0, -24, 72);
    aura.addColorStop(0, `rgba(251, 191, 36, ${0.28 + cave.sweepProgress * 0.42})`);
    aura.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -24, 72, 0, Math.PI * 2);
    ctx.fill();

    // Back-left jagged alpine boulder
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.moveTo(-58, 4);
    ctx.lineTo(-48, -40);
    ctx.lineTo(-22, -56);
    ctx.lineTo(-4, -36);
    ctx.lineTo(-10, 4);
    ctx.closePath();
    ctx.fill();

    // Back-right tall craggy boulder
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(6, 4);
    ctx.lineTo(14, -52);
    ctx.lineTo(42, -58);
    ctx.lineTo(58, -28);
    ctx.lineTo(56, 4);
    ctx.closePath();
    ctx.fill();

    // Central capstone arch boulder
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.moveTo(-42, 4);
    ctx.lineTo(-34, -46);
    ctx.lineTo(-4, -64);
    ctx.lineTo(28, -50);
    ctx.lineTo(44, 4);
    ctx.closePath();
    ctx.fill();

    // Crisp snow caps resting atop the large boulders
    ctx.fillStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.moveTo(-48, -40);
    ctx.lineTo(-22, -56);
    ctx.lineTo(-4, -64);
    ctx.lineTo(28, -50);
    ctx.lineTo(42, -58);
    ctx.lineTo(50, -43);
    ctx.lineTo(26, -42);
    ctx.lineTo(-4, -52);
    ctx.lineTo(-30, -38);
    ctx.closePath();
    ctx.fill();

    // Dark recessed Secret Cave archway
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.moveTo(-22, 4);
    ctx.lineTo(-22, -24);
    ctx.arc(0, -24, 22, Math.PI, 0);
    ctx.lineTo(22, 4);
    ctx.closePath();
    ctx.fill();

    // Flickering lantern / campfire shimmer deep inside the cave mouth
    const flicker = 0.75 + 0.25 * Math.sin(time * 9);
    const innerGlow = ctx.createRadialGradient(0, -16, 2, 0, -16, 24);
    innerGlow.addColorStop(0, `rgba(253, 224, 71, ${(0.4 + cave.sweepProgress * 0.55) * flicker})`);
    innerGlow.addColorStop(0.6, `rgba(249, 115, 22, ${0.22 + cave.sweepProgress * 0.3})`);
    innerGlow.addColorStop(1, 'rgba(9, 13, 22, 0)');
    ctx.fillStyle = innerGlow;
    ctx.beginPath();
    ctx.arc(0, -16, 24, 0, Math.PI * 2);
    ctx.fill();

    // Snowdrift plug covering the cave mouth — shrinks as you sweep with the BROOM!
    const snowCover = Math.max(0, 1 - cave.sweepProgress);
    if (snowCover > 0.03) {
      const plugH = 44 * snowCover;
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(-26, 4);
      ctx.quadraticCurveTo(-12, 4 - plugH * 1.15, 0, 4 - plugH);
      ctx.quadraticCurveTo(14, 4 - plugH * 1.08, 26, 4);
      ctx.closePath();
      ctx.fill();
    }

    // Progress ring when actively sweeping open
    if (cave.sweepProgress > 0.01) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, -24, 30, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, -24, 30, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * cave.sweepProgress);
      ctx.stroke();
    }

    // Floating hint badge above rocks
    const labelText =
      cave.sweepProgress > 0.05
        ? `🧹 OPENING CAVE ${Math.round(cave.sweepProgress * 100)}%`
        : hasBroomSelected
          ? '🕳 SECRET CAVE — SWEEP!'
          : '🕳 SECRET CAVE (BROOM 1)';

    ctx.fillStyle = `rgba(15, 23, 42, ${0.86 * pulse + 0.1})`;
    this.roundRect(ctx, -78, -86, 156, 20, 10);
    ctx.fill();
    ctx.strokeStyle = hasBroomSelected ? 'rgba(251, 191, 36, 0.92)' : 'rgba(148, 163, 184, 0.65)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.fillStyle = hasBroomSelected ? '#fef08a' : '#e2e8f0';
    ctx.font = '700 10px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, 0, -76);

    ctx.restore();
  }

  /** Level 8 Dawn Finale Banner: Sweep final frost with the BROOM (1) to finish! */
  private drawBroomFinishBanner(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    pct: number,
    hasBroomSelected: boolean,
    time: number
  ): void {
    const pulse = 0.85 + 0.15 * Math.sin(time * 7);
    ctx.save();

    // Warm golden sunrise ribbon along bottom road
    const roadGlow = ctx.createLinearGradient(0, h * 0.72, 0, h);
    roadGlow.addColorStop(0, 'rgba(251, 191, 36, 0)');
    roadGlow.addColorStop(1, `rgba(251, 191, 36, ${0.22 * pulse})`);
    ctx.fillStyle = roadGlow;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);

    // Floating centered dawn objective banner
    const bw = Math.min(440, w - 32);
    const bx = (w - bw) * 0.5;
    const by = Math.max(82, h * 0.14);

    ctx.fillStyle = 'rgba(20, 22, 34, 0.9)';
    this.roundRect(ctx, bx, by, bw, 56, 14);
    ctx.fill();
    ctx.strokeStyle = hasBroomSelected ? 'rgba(251, 191, 36, 0.9)' : 'rgba(248, 113, 113, 0.9)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = hasBroomSelected ? '#fef08a' : '#fecaca';
    ctx.font = '700 13px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      hasBroomSelected
        ? `🌅 Dawn Broke! Sweep with the BROOM to finish! (${pct}%)`
        : `🧹 Switch to BROOM (Key 1) to sweep final frost & WIN! (${pct}%)`,
      w * 0.5,
      by + 20
    );

    // Progress bar inside banner
    const barW = bw - 48;
    const barX = (w - barW) * 0.5;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    this.roundRect(ctx, barX, by + 36, barW, 8, 4);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    this.roundRect(ctx, barX, by + 36, Math.max(6, (barW * pct) / 100), 8, 4);
    ctx.fill();

    ctx.restore();
  }

  /** Luminous Secret Winter Frost-Bow (ice rainbow) arching across the sky on Blizzard Miracle! */
  private drawFrostBow(ctx: CanvasRenderingContext2D, w: number, h: number, timer: number): void {
    const alpha = Math.min(1, timer * 0.8) * 0.42;
    const cx = w * 0.5;
    const cy = h * 0.92;
    const baseR = Math.min(w * 0.56, h * 0.82);
    const colors = ['#fca5a5', '#fde047', '#6ee7b7', '#7dd3fc', '#c4b5fd'];
    ctx.save();
    colors.forEach((col, i) => {
      ctx.strokeStyle = col;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR - i * 11, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    });
    ctx.restore();
  }

  /** Mysterious twinkling golden glint peeking from inside a snowdrift (Variable-Ratio Treasure!) */
  private drawBuriedTreasures(ctx: CanvasRenderingContext2D, treasures: BuriedTreasure[], time: number): void {
    ctx.save();
    for (const tr of treasures) {
      const pulse = 0.65 + 0.35 * Math.sin(tr.pulsePhase);
      const gx = tr.x;
      const gy = tr.y - 8;
      const halo = ctx.createRadialGradient(gx, gy, 2, gx, gy, 24 * pulse);
      halo.addColorStop(0, `rgba(254, 240, 138, ${(0.75 * pulse).toFixed(3)})`);
      halo.addColorStop(0.55, `rgba(245, 158, 11, ${(0.32 * pulse).toFixed(3)})`);
      halo.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(gx, gy, 24 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Rotating 4-point treasure star glint
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(Math.sin(time * 3 + tr.id) * 0.35);
      const r = 7 + pulse * 4;
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.lineTo(r, 0);
      ctx.moveTo(0, -r);
      ctx.lineTo(0, r);
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  /** Glowing Hot Cocoa Flare warmth bubble melting snow & supercharging Little Helper! */
  private drawCocoaFlares(ctx: CanvasRenderingContext2D, flares: CocoaFlare[], time: number): void {
    ctx.save();
    for (const fl of flares) {
      const pct = Math.max(0, fl.life / fl.maxLife);
      const pulse = 0.92 + 0.08 * Math.sin(time * 8 + fl.id);
      const r = fl.radius * pulse;

      // Cozy radiant warmth bubble
      const g = ctx.createRadialGradient(fl.x, fl.y - 12, 8, fl.x, fl.y - 12, r);
      g.addColorStop(0, `rgba(251, 191, 36, ${(0.34 * pct + 0.1).toFixed(3)})`);
      g.addColorStop(0.6, `rgba(249, 115, 22, ${(0.16 * pct).toFixed(3)})`);
      g.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fl.x, fl.y - 12, r, 0, Math.PI * 2);
      ctx.fill();

      // Subtle dashed bubble rim
      ctx.strokeStyle = `rgba(253, 224, 71, ${(0.48 * pct).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.arc(fl.x, fl.y - 12, r * 0.85, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Steaming brass Hot Cocoa lantern mug sitting on the ledge
      ctx.fillStyle = '#b45309';
      this.roundRect(ctx, fl.x - 11, fl.y - 22, 22, 20, 5);
      ctx.fill();
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(fl.x - 8, fl.y - 20, 16, 4);
      // Mug handle
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(fl.x + 11, fl.y - 12, 5, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Rolling giant snowball launched by Blower Roof Avalanche! */
  private drawAvalanches(ctx: CanvasRenderingContext2D, avalanches: AvalancheBall[]): void {
    ctx.save();
    for (const av of avalanches) {
      ctx.save();
      ctx.translate(av.x, av.y);
      ctx.rotate(av.spin);

      const grad = ctx.createRadialGradient(-av.radius * 0.3, -av.radius * 0.3, 3, 0, 0, av.radius);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.7, '#e2eef8');
      grad.addColorStop(1, '#93c5fd');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, av.radius, 0, Math.PI * 2);
      ctx.fill();

      // Swirling snow texture arcs so rolling rotation pops
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, av.radius * 0.62, 0, Math.PI * 0.85);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, av.radius * 0.36, Math.PI, Math.PI * 1.85);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  /** Diagonal golden god-rays slanting across the sky during 7s Sunbreak Fever! */
  private drawSunbreakRays(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    feverTimer: number,
    time: number
  ): void {
    const fade = Math.min(1, feverTimer * 1.2);
    ctx.save();

    // Warm golden ambient wash
    const wash = ctx.createLinearGradient(0, 0, w * 0.65, h * 0.85);
    wash.addColorStop(0, `rgba(253, 224, 71, ${(0.22 * fade).toFixed(3)})`);
    wash.addColorStop(0.55, `rgba(251, 191, 36, ${(0.08 * fade).toFixed(3)})`);
    wash.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);

    // 4 soft shimmering diagonal sunbeams
    for (let i = 0; i < 4; i++) {
      const sway = Math.sin(time * 1.4 + i * 1.7) * 28;
      const topX = w * (0.06 + i * 0.22) + sway;
      const rayW = 75 + (i % 2) * 45;
      const grad = ctx.createLinearGradient(topX, 0, topX + 260, h * 0.88);
      grad.addColorStop(0, `rgba(254, 249, 195, ${(0.22 * fade).toFixed(3)})`);
      grad.addColorStop(0.7, `rgba(253, 224, 71, ${(0.06 * fade).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(topX, -20);
      ctx.lineTo(topX + rayW, -20);
      ctx.lineTo(topX + rayW + 310, h);
      ctx.lineTo(topX + 210, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /** Crystalline blue-white frost creeping inward from viewport corners during high snow danger! */
  private drawFrostCreepOverlay(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    danger: number,
    time: number
  ): void {
    const pulse = 0.88 + 0.12 * Math.sin(time * 7);
    const reach = (70 + danger * 115) * pulse;
    ctx.save();

    const corners = [
      [0, 0, 1, 1],
      [w, 0, -1, 1],
      [0, h, 1, -1],
      [w, h, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, reach);
      g.addColorStop(0, `rgba(186, 230, 253, ${(0.52 * danger).toFixed(3)})`);
      g.addColorStop(0.5, `rgba(56, 189, 248, ${(0.22 * danger).toFixed(3)})`);
      g.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Delicate crystalline frost needles radiating from corner
      ctx.strokeStyle = `rgba(224, 242, 254, ${(0.55 * danger).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      for (let k = 0; k < 5; k++) {
        const ang = (k / 4) * (Math.PI * 0.44) + 0.06;
        const len = reach * (0.42 + (k % 2) * 0.25);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(ang) * len * dx, cy + Math.sin(ang) * len * dy);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** Expanding luminous shockwave rings for Flash Steam Blast, 92% Snap, Clutch Save & Sunbreak! */
  private drawBlastRings(ctx: CanvasRenderingContext2D, rings: BlastRing[]): void {
    ctx.save();
    for (const r of rings) {
      const alpha = Math.max(0, 1 - r.life / r.maxLife);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = alpha * 0.85;
      ctx.lineWidth = 2 + alpha * 6;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Punchy elastic floating celebration popups (+500 GLEAMING, STEAM BLAST, CLUTCH SAVE, SUNBREAK!) */
  private drawFloatingPopups(ctx: CanvasRenderingContext2D, popups: FloatingPopup[]): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of popups) {
      const t = p.life / p.maxLife;
      // Elastic pop-in over first 14%, smooth fade-out over final 35%
      const popScale =
        t < 0.14 ? 0.55 + Math.sin((t / 0.14) * Math.PI * 0.68) * 0.68 : 1.0;
      const alpha = t > 0.65 ? Math.max(0, (1 - t) / 0.35) : 1;
      const fontSize = Math.round(16 * p.scale * popScale);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${fontSize}px Inter, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    }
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
      } else if (p.kind === 'blue_snow') {
        ctx.fillStyle = 'rgba(147, 217, 255, 0.45)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 1.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(224, 247, 255, 0.96)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'purple_snow' || p.kind === 'purple_shaving') {
        ctx.fillStyle = 'rgba(192, 132, 252, 0.5)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 1.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = p.kind === 'purple_shaving' ? 'rgba(243, 232, 255, 0.96)' : 'rgba(216, 180, 254, 0.94)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'star_trail' || p.kind === 'rainbow_star') {
        ctx.save();
        ctx.globalAlpha = p.alpha;
        const fill =
          p.kind === 'rainbow_star'
            ? `hsl(${Math.round((p.wobblePhase * 75) % 360)}, 95%, 68%)`
            : '#fde047';
        this.drawFivePointStar(ctx, p.x, p.y, p.size, fill, p.wobblePhase * 0.7);
        ctx.restore();
      } else if (p.kind === 'heart_trail') {
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        const s = p.size * 0.75;
        ctx.fillStyle = '#f472b6';
        ctx.beginPath();
        ctx.moveTo(0, s * 0.7);
        ctx.bezierCurveTo(-s * 1.4, -s * 0.2, -s * 0.8, -s * 1.3, 0, -s * 0.45);
        ctx.bezierCurveTo(s * 0.8, -s * 1.3, s * 1.4, -s * 0.2, 0, s * 0.7);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'crystal_trail') {
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.wobblePhase * 0.6);
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 1.6;
        for (let arm = 0; arm < 3; arm++) {
          ctx.rotate(Math.PI / 3);
          ctx.beginPath();
          ctx.moveTo(-p.size, 0);
          ctx.lineTo(p.size, 0);
          ctx.stroke();
        }
        ctx.restore();
      } else if (p.kind === 'ember_trail') {
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.78, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.36, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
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

  /** Crisp illustrated tool sprite directly at cursor — personalized handle color, charms & direction! */
  private drawCursor(
    ctx: CanvasRenderingContext2D,
    pointer: PointerState,
    toolId: ToolId,
    sprites: SpriteBank,
    time: number,
    invulnTimer: number,
    thermalCooldown: number,
    saltReloadTimer: number,
    cosmetics: PlayerCosmetics
  ): void {
    const img = sprites.get(TOOL_SPRITE_MAP[toolId]);
    const handle = getToolHandleDef(cosmetics.equippedHandle);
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
    const handleColor = handle.rainbow ? `hsl(${Math.round((time * 160) % 360)}, 92%, 60%)` : handle.swatch;

    if (img) {
      const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const dw = aspect >= 1 ? size : size * aspect;
      const dh = aspect >= 1 ? size / aspect : size;
      const ox = toolId === 'rcplow' ? -dw * 0.5 : -dw * 0.34;
      const oy = toolId === 'rcplow' ? -dh * 0.5 : -dh * 0.62;
      ctx.save();
      if (handle.rainbow) {
        ctx.filter = `hue-rotate(${Math.round((time * 160) % 360)}deg) saturate(1.55)`;
      } else if (handle.cssFilter !== 'none') {
        ctx.filter = handle.cssFilter;
      }
      ctx.drawImage(img, ox, oy, dw, dh);
      ctx.restore();
    }

    // Vibrant Custom Colored Handle Grip & Accent Band visible on EVERY tool!
    if (cosmetics.equippedHandle !== 'classic') {
      ctx.save();
      if (toolId === 'rake' || toolId === 'shovel' || toolId === 'pick') {
        // Diagonal ergonomic wrapped handle grip along the tool shaft!
        ctx.strokeStyle = handleColor;
        ctx.lineWidth = 5.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(4, -8);
        ctx.lineTo(18, -22);
        ctx.stroke();
        ctx.fillStyle = handle.accent;
        ctx.beginPath();
        ctx.arc(19, -23, 3.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (toolId !== 'rcplow') {
        // Colored grip stripe on Salt Shaker / Blower / Heater handle
        ctx.strokeStyle = handleColor;
        ctx.lineWidth = 4.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(6, -2);
        ctx.lineTo(16, -12);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Custom Tool Charm perched playfully near the handle!
    if (cosmetics.equippedCharm === 'tiny_crown') {
      this.drawMiniCrown(ctx, 14, -27, 0.58);
    } else if (cosmetics.equippedCharm === 'ribbon_bow') {
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.moveTo(12, -16);
      ctx.lineTo(4, -22);
      ctx.lineTo(6, -12);
      ctx.closePath();
      ctx.moveTo(12, -16);
      ctx.lineTo(20, -21);
      ctx.lineTo(18, -11);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fda4af';
      ctx.beginPath();
      ctx.arc(12, -16, 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (cosmetics.equippedCharm === 'jingle_bell') {
      const swing = Math.sin(time * 12) * 2.5;
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(14 + swing, -12, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#78350f';
      ctx.fillRect(11 + swing, -11, 6, 1.5);
    } else if (cosmetics.equippedCharm === 'lightning_crest') {
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(16, -31);
      ctx.lineTo(10, -20);
      ctx.lineTo(15, -20);
      ctx.lineTo(11, -11);
      ctx.lineTo(20, -22);
      ctx.lineTo(15, -22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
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
