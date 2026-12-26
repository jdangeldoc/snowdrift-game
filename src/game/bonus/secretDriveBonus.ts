import type { SpriteBank } from '../sprites';
import {
  Snow3DField,
  type BonusAudioEvents,
  type BonusGame,
  type BonusHudInfo,
  type BonusInput,
} from './bonusTypes';

type CaveStage = 'sweep_road' | 'jump_in_car' | 'icy_drive' | 'cabin_arrived';

interface RoadFeature {
  z: number;
  lane: number;
  kind: 'pine' | 'fence' | 'curve_sign_l' | 'curve_sign_r' | 'hill_sign';
  scale: number;
}

interface RoadSegmentDef {
  zStart: number;
  zEnd: number;
  curve: number; // -1.4..1.4 (sharp icy curves!)
  grade: number; // 0..1 (0 = flat, >0.45 = steep icy uphill incline!)
  icy: boolean;
  label?: string;
}

interface SnowPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
}

const SWEEP_END = 360;
const DRIVE_END = 1000;

const ROAD_SEGMENTS: RoadSegmentDef[] = [
  // Winding country road while sweeping on foot (0..360)
  { zStart: 0, zEnd: 120, curve: 0.55, grade: 0, icy: false },
  { zStart: 120, zEnd: 240, curve: -0.68, grade: 0, icy: false },
  { zStart: 240, zEnd: 360, curve: 0.4, grade: 0, icy: false },
  // Icy Country Road Drive to Cabin (360..1000): alternating inclines & sharp icy curves!
  { zStart: 360, zEnd: 445, curve: 0.15, grade: 0.05, icy: true, label: 'Build speed for the icy hill ahead!' },
  { zStart: 445, zEnd: 545, curve: 0.1, grade: 0.78, icy: true, label: '▲ STEEP ICY INCLINE — Keep GAS on!' },
  { zStart: 545, zEnd: 635, curve: 1.15, grade: 0.0, icy: true, label: '↪ SHARP ICY CURVE — Ease off gas (< 42 mph)!' },
  { zStart: 635, zEnd: 725, curve: -1.18, grade: 0.0, icy: true, label: '↩ S-CURVE ON ICE — Stay smooth & steady!' },
  { zStart: 725, zEnd: 825, curve: -0.1, grade: 0.88, icy: true, label: '▲ STEEP COUNTRY RIDGE — Climb with momentum!' },
  { zStart: 825, zEnd: 915, curve: 1.08, grade: 0.0, icy: true, label: '↪ FINAL ICY BEND — Careful speed!' },
  { zStart: 915, zEnd: 1020, curve: 0.0, grade: 0.0, icy: true, label: '🏡 Country Cabin ahead through the snow!' },
];

export class SecretDriveBonusGame implements BonusGame {
  readonly id = 'cave' as const;

  private snow3d = new Snow3DField(340); // Extra lush mesmerizing windshield snowfall!
  private features: RoadFeature[] = [];
  private puffs: SnowPuff[] = [];

  private stage: CaveStage = 'sweep_road';
  private dist = 0;
  private time = 0;
  private score = 0;
  private popupText = '';
  private popupTimer = 0;
  private shake = 0;

  // Broom sweeping state (Phase 1)
  private broomSweepPhase = 0;
  private lastSteerX = 0;
  private walkX = 0;
  private jumpInProgress = 0;

  // Icy car driving state (Phase 2)
  private carX = 0; // -1..1 (off-road crash if |carX| > 1.16!)
  private carVx = 0;
  private mph = 28; // real MPH readout (0..68)
  private steerWheel = 0;
  private wiperPhase = 0;
  private slipWarning = 0;
  private stallTimer = 0;
  private cabinProgress = 0;

  private crashed = false;
  private crashTitle = '';
  private crashReason = '';

  // Extra touch pedal flags set from UI buttons
  touchGas = false;
  touchBrake = false;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.stage = 'sweep_road';
    this.dist = 0;
    this.time = 0;
    this.score = 0;
    this.shake = 0;
    this.broomSweepPhase = 0;
    this.lastSteerX = 0;
    this.walkX = 0;
    this.jumpInProgress = 0;

    this.carX = 0;
    this.carVx = 0;
    this.mph = 26;
    this.steerWheel = 0;
    this.wiperPhase = 0;
    this.slipWarning = 0;
    this.stallTimer = 0;
    this.cabinProgress = 0;

    this.crashed = false;
    this.crashTitle = '';
    this.crashReason = '';
    this.touchGas = false;
    this.touchBrake = false;
    this.puffs = [];

    this.popupText = '🕳️ Inside the Secret Cave! Sweep left & right in front of you down the winding road!';
    this.popupTimer = 4.2;
    this.generateScenery();
  }

  private getSegmentAt(z: number): RoadSegmentDef {
    for (const seg of ROAD_SEGMENTS) {
      if (z >= seg.zStart && z < seg.zEnd) return seg;
    }
    return ROAD_SEGMENTS[ROAD_SEGMENTS.length - 1];
  }

  private generateScenery(): void {
    this.features = [];
    for (let z = 14; z < DRIVE_END - 20; z += 9) {
      // Dense snowy country pines lining both sides of the winding road
      this.features.push({
        z,
        lane: -1.42 - Math.random() * 0.65,
        kind: 'pine',
        scale: 0.95 + Math.random() * 0.55,
      });
      this.features.push({
        z: z + 4,
        lane: -2.15 - Math.random() * 0.9,
        kind: 'pine',
        scale: 1.15 + Math.random() * 0.55,
      });
      this.features.push({
        z: z + 2,
        lane: 1.42 + Math.random() * 0.65,
        kind: 'pine',
        scale: 0.95 + Math.random() * 0.55,
      });
      this.features.push({
        z: z + 5,
        lane: 2.15 + Math.random() * 0.9,
        kind: 'pine',
        scale: 1.15 + Math.random() * 0.55,
      });

      // Rustic snow-covered split-rail country fence posts along road edge
      if (Math.floor(z) % 18 < 9) {
        this.features.push({ z, lane: -1.16, kind: 'fence', scale: 1 });
        this.features.push({ z, lane: 1.16, kind: 'fence', scale: 1 });
      }
    }

    // Helpful warning road signs right before steep hills & sharp icy curves!
    this.features.push({ z: 432, lane: 1.12, kind: 'hill_sign', scale: 1 });
    this.features.push({ z: 534, lane: -1.12, kind: 'curve_sign_r', scale: 1 });
    this.features.push({ z: 626, lane: 1.12, kind: 'curve_sign_l', scale: 1 });
    this.features.push({ z: 714, lane: 1.12, kind: 'hill_sign', scale: 1 });
    this.features.push({ z: 816, lane: -1.12, kind: 'curve_sign_r', scale: 1 });
  }

  onActionClick(_x: number, _y: number, _w: number, _h: number): void {
    if (this.stage === 'jump_in_car') {
      this.jumpInProgress = Math.max(this.jumpInProgress, 0.5);
    }
  }

  update(dt: number, input: BonusInput, width: number, height: number): BonusAudioEvents {
    this.time += dt;
    if (this.popupTimer > 0) this.popupTimer = Math.max(0, this.popupTimer - dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 18);

    const audio: BonusAudioEvents = {
      windLevel: 0.25,
      scrapeLevel: 0,
      engineLevel: 0,
      fireCrackle: 0,
    };

    if (this.crashed) {
      this.snow3d.update(dt, 0.08, 0.08, 0.36);
      return audio;
    }

    if (this.stage === 'sweep_road') {
      // First-person sweeping down the long winding snowy road!
      let targetX = input.steerX * 0.9;
      if (input.leftKey) targetX = -0.85;
      if (input.rightKey) targetX = 0.85;

      const sweepMotion = Math.abs(targetX - this.lastSteerX) / Math.max(0.01, dt);
      this.lastSteerX = targetX;
      this.walkX += (targetX - this.walkX) * Math.min(1, dt * 6);

      // Sweeping left & right makes you sweep faster down the winding road!
      const sweepBoost = Math.min(18, sweepMotion * 7.5);
      const pace = 14 + sweepBoost;
      this.dist += pace * dt;
      this.broomSweepPhase += dt * (4.5 + sweepBoost * 0.45);
      this.score += pace * dt * 12;

      // Lush snow plumes spraying off the first-person broom right in front of you!
      if (sweepBoost > 1.5 || Math.random() < 0.45) {
        const swingDir = Math.cos(this.broomSweepPhase) >= 0 ? 1 : -1;
        this.puffs.push({
          x: width * 0.5 + Math.sin(this.broomSweepPhase) * 95,
          y: height * 0.84,
          vx: swingDir * (90 + Math.random() * 110),
          vy: -80 - Math.random() * 95,
          size: 3.5 + Math.random() * 4.5,
          life: 0,
          maxLife: 0.65,
        });
      }

      audio.scrapeLevel = Math.min(0.65, 0.16 + sweepBoost * 0.03);
      audio.windLevel = 0.28;

      if (this.dist >= SWEEP_END) {
        this.dist = SWEEP_END;
        this.stage = 'jump_in_car';
        this.popupText = '🚗 Car waiting at the end of the path! Jumping in to drive to the cabin!';
        this.popupTimer = 3.2;
        audio.chime = true;
      }
    } else if (this.stage === 'jump_in_car') {
      this.jumpInProgress += dt * 0.55;
      audio.engineLevel = this.jumpInProgress * 0.35;
      audio.windLevel = 0.22;
      if (this.jumpInProgress >= 1) {
        this.stage = 'icy_drive';
        this.mph = 32;
        this.carX = 0;
        this.carVx = 0;
        this.popupText = 'Hold W / Click for GAS, S for BRAKE! Slow for icy curves, speed up for steep hills!';
        this.popupTimer = 4.6;
        audio.whoosh = true;
      }
    } else if (this.stage === 'icy_drive') {
      const seg = this.getSegmentAt(this.dist);
      const nextSeg = this.getSegmentAt(this.dist + 38);

      // Show upcoming curve/hill alert smoothly when approaching
      if (nextSeg.label && nextSeg !== seg && this.popupTimer < 0.6) {
        this.popupText = nextSeg.label;
        this.popupTimer = 2.4;
      }

      // Windshield wipers rhythmically sweeping mesmerizing snow!
      this.wiperPhase += dt * 2.4;

      // Gas & Brake controls (Keyboard W/S, Arrows, Mouse Click, or iPhone touch pedals!)
      const gas = input.upKey || input.pointerDown || this.touchGas;
      const brake = input.downKey || this.touchBrake;

      // Acceleration, rolling drag, AND steep icy incline gravity pull!
      let accel = -3.8; // gentle coast drag
      if (gas) {
        // Icy tires have less grip acceleration on steep uphill inclines — you MUST carry momentum!
        accel = seg.grade > 0.45 ? 11.5 : 22.0;
      }
      if (brake) {
        accel = -28.0;
      }
      // Uphill icy incline pulls hard against slow cars!
      const hillDrag = seg.grade * 19.5;
      this.mph = Math.max(0, Math.min(68, this.mph + (accel - hillDrag) * dt));

      // Check STALL on steep uphill incline (too slow to climb!)
      if (seg.grade > 0.45 && this.mph < 10) {
        this.stallTimer += dt;
        this.slipWarning = 1;
        if (this.stallTimer > 1.35) {
          this.crashed = true;
          this.crashTitle = '⛰️ Stalled on the Icy Incline!';
          this.crashReason =
            'You entered the steep icy hill too slow and lost traction! Build momentum (42–55 mph) before hills.';
          this.popupText = '⚠️ TOO SLOW FOR THE ICY INCLINE — GAME OVER!';
          this.popupTimer = 3.5;
          audio.thud = true;
        }
      } else {
        this.stallTimer = Math.max(0, this.stallTimer - dt * 2);
      }

      // Steering & Icy Curve Centrifugal Drift!
      let targetSteer = input.steerX * 1.15;
      if (input.leftKey) targetSteer = -1.0;
      if (input.rightKey) targetSteer = 1.0;
      targetSteer = Math.max(-1.05, Math.min(1.05, targetSteer));
      this.steerWheel += (targetSteer - this.steerWheel) * Math.min(1, dt * 8);

      // Speed-dependent centrifugal pull on sharp icy curves!
      const curveAbs = Math.abs(seg.curve);
      const speedRatio = this.mph / 42;
      const overSpeed = Math.max(0, (this.mph - 38) / 22);
      // If going way too fast into a sharp curve, icy tires break loose outward!
      const centrifugalPush = seg.curve * (0.42 * speedRatio + 1.45 * overSpeed * overSpeed);
      const iceGrip = overSpeed > 0.25 && curveAbs > 0.7 ? 1.85 : 4.8;

      const steerForce = (targetSteer * 1.05 - this.carX * 0.25) * iceGrip;
      this.carVx += (steerForce - centrifugalPush - this.carVx * 2.1) * dt;
      this.carX += this.carVx * dt;

      if (overSpeed > 0.2 && curveAbs > 0.7) {
        this.slipWarning = Math.min(1, this.slipWarning + dt * 3);
        this.shake = Math.max(this.shake, 2.2);
      } else {
        this.slipWarning = Math.max(0, this.slipWarning - dt * 2.5);
      }

      // Check RUN OFF CURVE into snowy ditch!
      if (Math.abs(this.carX) > 1.18) {
        this.crashed = true;
        this.mph = 0;
        this.shake = 16;
        this.crashTitle = '❄️ Ran Off the Icy Curve!';
        this.crashReason =
          'Too fast into the icy country bend! Ease off the gas or tap Brake below 40 mph before sharp curves.';
        this.popupText = '💥 SLID OFF THE ICY CURVE — GAME OVER!';
        this.popupTimer = 3.5;
        audio.thud = true;
      }

      // Advance down country road
      const prevDist = this.dist;
      this.dist += (this.mph * 0.62) * dt;
      this.score += this.mph * dt * 6;

      audio.engineLevel = 0.16 + (this.mph / 68) * 0.45;
      audio.windLevel = 0.25 + (this.mph / 68) * 0.55;
      audio.scrapeLevel = this.slipWarning * 0.55;

      if (prevDist < DRIVE_END && this.dist >= DRIVE_END) {
        this.dist = DRIVE_END;
        this.stage = 'cabin_arrived';
        this.score += 1500;
        this.popupText = '🏡 Arrived safely at the cozy country cabin in the snow!';
        this.popupTimer = 5.0;
        audio.chime = true;
      }
    } else if (this.stage === 'cabin_arrived') {
      this.mph = Math.max(0, this.mph - 36 * dt);
      this.cabinProgress = Math.min(1, this.cabinProgress + dt * 0.5);
      this.carX += (0 - this.carX) * Math.min(1, dt * 3);
      audio.windLevel = 0.14;
      audio.engineLevel = Math.max(0, (this.mph / 40) * 0.2);
      audio.fireCrackle = 0.4;
    }

    // Mesmerizing 3D snow blowing directly into the windshield!
    const snowFwd =
      this.stage === 'icy_drive'
        ? 0.45 + (this.mph / 45) * 1.45
        : this.stage === 'sweep_road'
          ? 0.45
          : 0.1;
    const lateralWind =
      this.stage === 'icy_drive'
        ? Math.sin(this.time * 0.7) * 0.35 - this.carVx * 0.16
        : Math.sin(this.time * 0.5) * 0.15;
    this.snow3d.update(dt, snowFwd, lateralWind, this.stage === 'icy_drive' ? 0.16 : 0.32);

    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const pf = this.puffs[i];
      pf.life += dt;
      pf.x += pf.vx * dt;
      pf.y += pf.vy * dt;
      pf.vy += 290 * dt;
      if (pf.life >= pf.maxLife) this.puffs.splice(i, 1);
    }

    return audio;
  }

  render(ctx: CanvasRenderingContext2D, w: number, h: number, sprites: SpriteBank): void {
    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 2 : 0;
    const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 2 : 0;
    const seg = this.getSegmentAt(this.dist);

    // Horizon drops dramatically when climbing steep uphill inclines so you FEEL the hill!
    const hillShift = this.stage === 'icy_drive' ? seg.grade * h * 0.12 : 0;
    const horizonY = h * 0.4 + hillShift;

    ctx.save();
    ctx.translate(sx, sy);

    // 1. Deep Starry Country Winter Sky
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 30);
    sky.addColorStop(0, '#070d1c');
    sky.addColorStop(0.6, '#13213c');
    sky.addColorStop(1, '#263c5e');
    ctx.fillStyle = sky;
    ctx.fillRect(-30, -30, w + 60, horizonY + 70);

    // Soft moonlit clouds & distant rolling country hills
    const hillX = -(this.stage === 'icy_drive' ? this.carX : this.walkX) * 35;
    ctx.fillStyle = '#152236';
    ctx.beginPath();
    ctx.moveTo(-40, horizonY + 14);
    for (let x = -40; x <= w + 60; x += 48) {
      const y = horizonY - 22 - Math.sin((x - hillX) * 0.01) * 28 - Math.cos((x - hillX) * 0.025) * 14;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w + 60, horizonY + 14);
    ctx.closePath();
    ctx.fill();

    // 2. Snowy Country Ground & Pseudo-3D Winding Road!
    this.drawWindingRoad(ctx, w, h, horizonY);

    // 3. Trees, Rustic Fences & Curve/Incline Warning Signs
    this.drawRoadFeatures(ctx, w, h, horizonY, sprites);

    // 4. Parked Car Waiting at end of Swept Road (during Phase 1 / Jump-in)
    if ((this.stage === 'sweep_road' && this.dist > SWEEP_END - 90) || this.stage === 'jump_in_car') {
      this.drawWaitingCar(ctx, w, h, horizonY);
    }

    // 5. Cozy Country Log Cabin emerging at the end of the Icy Drive!
    if ((this.stage === 'icy_drive' && this.dist > DRIVE_END - 130) || this.stage === 'cabin_arrived') {
      this.drawCountryCabin(ctx, w, h, horizonY);
    }

    // Local snow broom spray puffs
    for (const pf of this.puffs) {
      const a = Math.max(0, 1 - pf.life / pf.maxLife);
      ctx.fillStyle = `rgba(248, 250, 252, ${a * 0.9})`;
      ctx.beginPath();
      ctx.arc(pf.x, pf.y, pf.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Warm Glowing Dual Headlight Cones during Car Drive (illuminating the snow!)
    if (this.stage === 'icy_drive' || this.stage === 'cabin_arrived') {
      this.drawHeadlightBeams(ctx, w, h, horizonY);
    }

    // 7. Mesmerizing 3D Swirling Snow Blowing Straight Into Your Face / Windshield!
    this.snow3d.render(
      ctx,
      w,
      h,
      horizonY,
      this.stage === 'icy_drive' ? Math.min(1.65, 0.35 + this.mph / 32) : 0.22,
      this.stage === 'cabin_arrived' ? 0.55 : 0.1
    );

    // 8. First-Person View Overlay: Wooden Broom (Phase 1) OR Car Cockpit + Wipers + Wheel (Phase 2 & 3)!
    if (this.stage === 'sweep_road' || this.stage === 'jump_in_car') {
      this.drawFirstPersonBroom(ctx, w, h, sprites);
    } else {
      this.drawCarCockpit(ctx, w, h, seg);
    }

    ctx.restore();

    // Floating alert / milestone banner (responsive wrapping so it never clips on iPhone!)
    if (this.popupTimer > 0 && this.popupText) {
      ctx.save();
      const alpha = Math.min(1, this.popupTimer * 1.4);
      const compact = w < 540;
      ctx.font = compact ? '700 12.5px Inter, sans-serif' : '700 15px Inter, sans-serif';
      const maxTextW = Math.max(180, w - 52);
      const words = this.popupText.split(' ');
      const lines: string[] = [];
      let cur = '';
      for (const word of words) {
        const test = cur ? `${cur} ${word}` : word;
        if (ctx.measureText(test).width <= maxTextW || !cur) {
          cur = test;
        } else {
          lines.push(cur);
          cur = word;
        }
      }
      if (cur) lines.push(cur);

      const lineH = compact ? 17 : 20;
      const boxW = Math.min(
        w - 24,
        Math.max(...lines.map((l) => ctx.measureText(l).width)) + 32
      );
      const boxH = lines.length * lineH + 16;
      const boxY = compact ? Math.max(108, h * 0.14) : h * 0.15;

      ctx.fillStyle = this.crashed
        ? `rgba(153, 27, 27, ${0.88 * alpha})`
        : this.slipWarning > 0.3
          ? `rgba(180, 83, 9, ${0.85 * alpha})`
          : `rgba(15, 23, 42, ${0.82 * alpha})`;
      this.roundRect(ctx, w * 0.5 - boxW * 0.5, boxY, boxW, boxH, 16);
      ctx.fill();
      ctx.fillStyle = `rgba(248, 250, 252, ${alpha})`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      lines.forEach((line, idx) => {
        ctx.fillText(line, w * 0.5, boxY + 8 + lineH * (idx + 0.5));
      });
      ctx.restore();
    }
  }

  private drawWindingRoad(ctx: CanvasRenderingContext2D, w: number, h: number, horizonY: number): void {
    const ground = ctx.createLinearGradient(0, horizonY, 0, h);
    ground.addColorStop(0, '#b8cadc');
    ground.addColorStop(0.4, '#dae6f2');
    ground.addColorStop(1, '#f8fafc');
    ctx.fillStyle = ground;
    ctx.fillRect(-30, horizonY, w + 60, h - horizonY + 40);

    const slices = 44;
    const viewDepth = 95;
    const camX = this.stage === 'icy_drive' || this.stage === 'cabin_arrived' ? this.carX : this.walkX;
    let prev: { y: number; cx: number; halfW: number } | null = null;
    let accumCurve = 0;

    // Precompute curved road centers from near -> far so curves bend smoothly into the distance
    const slicePts: Array<{ y: number; cx: number; halfW: number; worldZ: number; icy: boolean; grade: number }> = [];
    for (let s = 1; s <= slices; s++) {
      const t = s / slices;
      const zRel = t * t * viewDepth;
      const worldZ = this.dist + zRel;
      const seg = this.getSegmentAt(worldZ);
      accumCurve += seg.curve * t * 14;

      const persp = 1 / (0.14 + zRel * 0.052);
      const y = horizonY + (h - horizonY) * (1 / (1 + zRel * 0.11)) - seg.grade * t * h * 0.08;
      const cx = w * 0.5 - camX * persp * 64 + accumCurve * (1 - t * 0.25);
      const halfW = persp * 88;
      slicePts.push({ y, cx, halfW, worldZ, icy: seg.icy, grade: seg.grade });
    }

    // Draw far -> near
    for (let i = slicePts.length - 1; i >= 0; i--) {
      const cur = slicePts[i];
      if (prev) {
        const stripe = Math.floor(cur.worldZ / 8) % 2 === 0;
        const sweptPhase = cur.worldZ < SWEEP_END;

        // Road surface: snowy un-swept blanket on Phase 1 (cleared near bottom!), glossy icy country road on Phase 2!
        if (sweptPhase) {
          const isClearedNear = cur.worldZ - this.dist < 14;
          ctx.fillStyle = isClearedNear
            ? stripe ? '#334155' : '#3f4d63'
            : stripe ? '#e2edf8' : '#f1f6fb';
        } else {
          // Glossy blue-gray icy country road!
          ctx.fillStyle = stripe ? '#2c415c' : '#365070';
        }

        ctx.beginPath();
        ctx.moveTo(prev.cx - prev.halfW, prev.y);
        ctx.lineTo(prev.cx + prev.halfW, prev.y);
        ctx.lineTo(cur.cx + cur.halfW, cur.y);
        ctx.lineTo(cur.cx - cur.halfW, cur.y);
        ctx.closePath();
        ctx.fill();

        // Glossy cyan ice patches glistening on the country road!
        if (cur.icy && stripe) {
          ctx.fillStyle = 'rgba(125, 211, 252, 0.26)';
          ctx.beginPath();
          ctx.moveTo(prev.cx - prev.halfW * 0.72, prev.y);
          ctx.lineTo(prev.cx + prev.halfW * 0.72, prev.y);
          ctx.lineTo(cur.cx + cur.halfW * 0.72, cur.y);
          ctx.lineTo(cur.cx - cur.halfW * 0.72, cur.y);
          ctx.closePath();
          ctx.fill();
        }

        // Crisp white snowbanks / road edges & dashed yellow center line
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(prev.cx - prev.halfW, prev.y);
        ctx.lineTo(cur.cx - cur.halfW, cur.y);
        ctx.moveTo(prev.cx + prev.halfW, prev.y);
        ctx.lineTo(cur.cx + cur.halfW, cur.y);
        ctx.stroke();

        if (!sweptPhase && stripe) {
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(prev.cx, prev.y);
          ctx.lineTo(cur.cx, cur.y);
          ctx.stroke();
        }
      }
      prev = cur;
    }
  }

  private drawRoadFeatures(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    horizonY: number,
    sprites: SpriteBank
  ): void {
    const viewDepth = 95;
    const camX = this.stage === 'icy_drive' || this.stage === 'cabin_arrived' ? this.carX : this.walkX;
    const pineImg = sprites.get('prop_pine');
    const vis = this.features
      .filter((f) => f.z > this.dist + 2 && f.z < this.dist + viewDepth)
      .sort((a, b) => b.z - a.z);

    for (const f of vis) {
      const zRel = f.z - this.dist;
      const t = Math.sqrt(zRel / viewDepth);
      const seg = this.getSegmentAt(f.z);
      const persp = 1 / (0.14 + zRel * 0.052);
      const y = horizonY + (h - horizonY) * (1 / (1 + zRel * 0.11)) - seg.grade * t * h * 0.08;
      const curveShift = seg.curve * t * t * 210;
      const roadCx = w * 0.5 - camX * persp * 64 + curveShift;
      const sx = roadCx + f.lane * persp * 88;

      if (f.kind === 'pine' && pineImg) {
        const th = persp * 98 * f.scale;
        const tw = th * (pineImg.naturalWidth / Math.max(1, pineImg.naturalHeight));
        ctx.drawImage(pineImg, sx - tw * 0.5, y - th + 4, tw, th);
      } else if (f.kind === 'fence') {
        const fh = persp * 16;
        ctx.fillStyle = '#5c3a21';
        ctx.fillRect(sx - 2.5, y - fh, 5, fh);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(sx - 3, y - fh - 2, 6, 3);
      } else if (f.kind === 'curve_sign_l' || f.kind === 'curve_sign_r' || f.kind === 'hill_sign') {
        const sh = persp * 34;
        ctx.fillStyle = '#64748b';
        ctx.fillRect(sx - 2, y - sh, 4, sh);
        const r = Math.max(8, persp * 14);
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, y - sh - r * 2);
        ctx.lineTo(sx + r, y - sh - r);
        ctx.lineTo(sx, y - sh);
        ctx.lineTo(sx - r, y - sh - r);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#0f172a';
        ctx.font = `700 ${Math.max(8, Math.round(r * 0.9))}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(f.kind === 'hill_sign' ? '▲' : f.kind === 'curve_sign_r' ? '↪' : '↩', sx, y - sh - r);
      }
    }
  }

  private drawWaitingCar(ctx: CanvasRenderingContext2D, w: number, h: number, horizonY: number): void {
    const zRel = Math.max(4, SWEEP_END - this.dist);
    const approach = Math.max(0, Math.min(1, 1 - zRel / 95));
    const scale = 0.25 + approach * 0.95 + this.jumpInProgress * 0.45;
    const cx = w * 0.5 - this.walkX * 65 * (1 - this.jumpInProgress);
    const baseY = horizonY + (h - horizonY) * (0.16 + approach * 0.58);

    ctx.save();
    ctx.translate(cx, baseY);
    ctx.scale(scale, scale);

    // Warm idling headlights glowing in the snow!
    const hl = ctx.createRadialGradient(0, -18, 12, 0, -18, 160);
    hl.addColorStop(0, 'rgba(254, 240, 138, 0.5)');
    hl.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = hl;
    ctx.beginPath();
    ctx.arc(0, -18, 160, 0, Math.PI * 2);
    ctx.fill();

    // Cozy crimson winter hatchback parked in snow clearing
    ctx.fillStyle = '#b91c1c';
    this.roundRect(ctx, -78, -56, 156, 42, 12);
    ctx.fill();
    ctx.fillStyle = '#991b1b';
    this.roundRect(ctx, -56, -86, 112, 36, 14);
    ctx.fill();
    ctx.fillStyle = '#bae6fd';
    this.roundRect(ctx, -46, -80, 92, 24, 8);
    ctx.fill();

    // Glowing taillights / headlights & tires
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-68, -42, 20, 11);
    ctx.fillRect(48, -42, 20, 11);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-66, -16, 26, 16);
    ctx.fillRect(40, -16, 26, 16);

    ctx.restore();
  }

  private drawCountryCabin(ctx: CanvasRenderingContext2D, w: number, h: number, horizonY: number): void {
    const zRel = Math.max(4, DRIVE_END - this.dist);
    const approach = Math.max(0, Math.min(1, 1 - zRel / 130));
    const scale = 0.22 + approach * 0.85 + this.cabinProgress * 0.2;
    const cx = w * 0.5 - this.carX * 75 * (1 - this.cabinProgress);
    const baseY = horizonY + (h - horizonY) * (0.14 + approach * 0.52);

    ctx.save();
    ctx.translate(cx, baseY);
    ctx.scale(scale, scale);

    // Warm golden cabin window hearth glow
    const glow = ctx.createRadialGradient(0, -65, 16, 0, -65, 260);
    glow.addColorStop(0, 'rgba(251, 191, 36, 0.45)');
    glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -65, 260, 0, Math.PI * 2);
    ctx.fill();

    // Stone chimney + gentle curling woodsmoke
    ctx.fillStyle = '#475569';
    ctx.fillRect(75, -210, 30, 80);
    for (let s = 0; s < 4; s++) {
      const sy = -220 - s * 22 - ((this.time * 18) % 22);
      const sx = 90 + Math.sin(this.time * 2 + s) * 14;
      ctx.fillStyle = `rgba(226, 232, 240, ${0.32 - s * 0.06})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 12 + s * 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rustic log cabin walls
    ctx.fillStyle = '#6b3e1e';
    this.roundRect(ctx, -165, -120, 330, 120, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(42, 22, 8, 0.45)';
    ctx.lineWidth = 2;
    for (let ly = -104; ly < -8; ly += 16) {
      ctx.beginPath();
      ctx.moveTo(-165, ly);
      ctx.lineTo(165, ly);
      ctx.stroke();
    }

    // Snowy gable roof
    ctx.fillStyle = '#3b2414';
    ctx.beginPath();
    ctx.moveTo(-190, -118);
    ctx.lineTo(0, -215);
    ctx.lineTo(190, -118);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-194, -120);
    ctx.lineTo(0, -222);
    ctx.lineTo(194, -120);
    ctx.lineTo(178, -108);
    ctx.lineTo(0, -200);
    ctx.lineTo(-178, -108);
    ctx.closePath();
    ctx.fill();

    // Warm lit cabin windows & porch door
    ctx.fillStyle = '#fde047';
    this.roundRect(ctx, -128, -88, 60, 46, 4);
    ctx.fill();
    this.roundRect(ctx, 68, -88, 60, 46, 4);
    ctx.fill();
    ctx.fillStyle = '#78350f';
    this.roundRect(ctx, -26, -86, 52, 86, 5);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, -104, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawHeadlightBeams(ctx: CanvasRenderingContext2D, w: number, h: number, horizonY: number): void {
    ctx.save();
    for (const side of [-1, 1]) {
      const ox = w * (0.5 + side * 0.24);
      const oy = h * 0.78;
      const g = ctx.createRadialGradient(ox, oy, 10, w * 0.5 + side * 60, horizonY + 80, h * 0.65);
      g.addColorStop(0, 'rgba(254, 249, 195, 0.24)');
      g.addColorStop(0.55, 'rgba(254, 240, 138, 0.08)');
      g.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(ox - 24, oy);
      ctx.lineTo(w * 0.5 + side * w * 0.45, horizonY + 20);
      ctx.lineTo(w * 0.5 - side * w * 0.1, horizonY + 20);
      ctx.lineTo(ox + 24, oy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFirstPersonBroom(ctx: CanvasRenderingContext2D, w: number, h: number, sprites: SpriteBank): void {
    const img = sprites.get('tool_rake');
    const swing = Math.sin(this.broomSweepPhase);
    const exitFade = this.stage === 'jump_in_car' ? Math.max(0, 1 - this.jumpInProgress * 1.6) : 1;
    if (exitFade <= 0.01) return;

    ctx.save();
    ctx.globalAlpha = exitFade;
    ctx.translate(w * 0.5 + swing * Math.min(130, w * 0.16), h * 0.86 + Math.abs(swing) * 14);
    ctx.rotate(swing * 0.42);
    if (img) {
      const sz = 165;
      ctx.drawImage(img, -sz * 0.5, -sz * 0.65, sz, sz);
    }
    ctx.restore();
  }

  private drawCarCockpit(ctx: CanvasRenderingContext2D, w: number, h: number, seg: RoadSegmentDef): void {
    ctx.save();

    // Windshield wipers rhythmically sweeping across the snowy glass!
    const wiperSwing = Math.sin(this.wiperPhase) * 0.82;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const wx of [w * 0.34, w * 0.66]) {
      ctx.save();
      ctx.translate(wx, h * 0.74);
      ctx.rotate(-0.45 + wiperSwing);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -Math.min(210, h * 0.34));
      ctx.stroke();
      ctx.restore();
    }

    // Car A-pillars framing the windshield
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.moveTo(w * 0.02, h * 0.78);
    ctx.lineTo(w * 0.1, -10);
    ctx.moveTo(w * 0.98, h * 0.78);
    ctx.lineTo(w * 0.9, -10);
    ctx.stroke();

    // Top roof headliner & rearview mirror
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, 24);
    this.roundRect(ctx, w * 0.5 - 48, 22, 96, 26, 6);
    ctx.fill();

    // Curved car dashboard
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.76);
    ctx.quadraticCurveTo(w * 0.5, h * 0.69, w, h * 0.76);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Steering wheel rotating cleanly with steering input!
    const wheelX = w * 0.3;
    const wheelY = h * 0.9;
    const wheelR = Math.min(92, h * 0.13);
    ctx.save();
    ctx.translate(wheelX, wheelY);
    ctx.rotate(this.steerWheel * 0.95);
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(0, 0, wheelR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#374151';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(-wheelR + 8, 0);
    ctx.lineTo(wheelR - 8, 0);
    ctx.moveTo(0, 0);
    ctx.lineTo(0, wheelR - 8);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Backlit Dashboard Gauges: SPEEDOMETER & ROAD GRADE / ICE WARNING (positioned cleanly above drive pedals!)
    const compact = w < 560;
    const dialR = compact ? 29 : 34;
    const drawDial = (gx: number, gy: number, label: string, val: string, color: string) => {
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(gx, gy, dialR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.font = compact ? '600 8px JetBrains Mono, monospace' : '600 9px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(label, gx, gy - 9);
      ctx.fillStyle = '#f8fafc';
      ctx.font = compact ? '700 11px JetBrains Mono, monospace' : '700 13px JetBrains Mono, monospace';
      ctx.fillText(val, gx, gy + 8);
    };

    const dialY = compact ? h * 0.78 : h * 0.81;
    const mphX = compact ? w * 0.62 : w * 0.67;
    const roadX = compact ? w * 0.83 : w * 0.78;

    const mphColor =
      this.slipWarning > 0.3
        ? '#ef4444'
        : seg.grade > 0.45 && this.mph < 24
          ? '#f59e0b'
          : '#38bdf8';
    drawDial(mphX, dialY, 'MPH', `${Math.round(this.mph)}`, mphColor);

    const roadState =
      seg.grade > 0.45
        ? 'HILL ▲'
        : Math.abs(seg.curve) > 0.7
          ? 'CURVE!'
          : 'ICY';
    drawDial(
      roadX,
      dialY,
      'ROAD',
      roadState,
      roadState === 'HILL ▲' ? '#fbbf24' : roadState === 'CURVE!' ? '#f87171' : '#7dd3fc'
    );

    ctx.restore();
  }

  getHudInfo(): BonusHudInfo {
    const pct = Math.min(100, Math.round((this.dist / DRIVE_END) * 100));

    if (this.crashed) {
      return {
        title: 'SECRET CAVE — Winding Road & Icy Drive',
        phaseLabel: this.crashTitle || '💥 Off Road!',
        progressPct: pct,
        score: Math.round(this.score),
        speedLabel: '0 mph',
        hint: 'Hit Replay to master the icy curves & inclines!',
        finished: true,
        failed: true,
        finishTitle: this.crashTitle || '💥 Game Over!',
        finishSubtitle: this.crashReason,
        nextActionLabel: 'Return to Snowdrift',
      };
    }

    const phaseLabel =
      this.stage === 'sweep_road'
        ? '🧹 Sweeping the Winding Road'
        : this.stage === 'jump_in_car'
          ? '🚗 Jumping Into Car...'
          : this.stage === 'icy_drive'
            ? '❄️ Icy Country Road Drive'
            : '🏡 Country Cabin Reached!';

    const hint =
      this.stage === 'sweep_road'
        ? 'Sweep Mouse / Finger left & right in front of you down the winding road!'
        : this.stage === 'jump_in_car'
          ? 'Hopping into the warm driver seat...'
          : this.stage === 'icy_drive'
            ? 'Hold W / Click / GAS to climb hills • Slow down (< 40 mph) for sharp icy curves!'
            : 'Warm cabin fire awaits while mesmerizing snow drifts past the windshield!';

    return {
      title: 'SECRET CAVE — Winding Road & Icy Drive',
      phaseLabel,
      progressPct: this.stage === 'cabin_arrived' ? 100 : pct,
      score: Math.round(this.score),
      speedLabel: this.stage === 'sweep_road' ? 'Sweeping' : `${Math.round(this.mph)} mph`,
      hint,
      finished: this.stage === 'cabin_arrived' && this.cabinProgress >= 0.9,
      failed: false,
      finishTitle: '🏡 Welcome to the Country Cabin!',
      finishSubtitle: `You discovered the Secret Cave, swept the long winding road, and conquered every icy curve & steep incline to reach the cabin with ${Math.round(this.score).toLocaleString()} points!`,
      nextActionLabel: 'Return to Snowdrift',
    };
  }

  private roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
}
