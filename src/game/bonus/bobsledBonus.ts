import type { SpriteBank } from '../sprites';
import {
  Snow3DField,
  type BonusAudioEvents,
  type BonusGame,
  type BonusHudInfo,
  type BonusInput,
} from './bonusTypes';

interface WorldObstacle {
  z: number;
  lane: number;
  kind: 'boost' | 'ice_chunk' | 'tree' | 'side_tree' | 'rock' | 'side_rock' | 'fatal_boulder';
  scale: number;
  hit: boolean;
  nearMissed: boolean;
}

interface SprayPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  ice: boolean;
}

const TOTAL_DISTANCE = 1000;
const CHUTE_END = 420;
const ICE_START = 655;
const ICE_END = 805;
const CAMP_START = 935;

export class BobsledBonusGame implements BonusGame {
  readonly id = 'bobsled' as const;

  private snow3d = new Snow3DField(280);
  private obstacles: WorldObstacle[] = [];
  private sprays: SprayPuff[] = [];

  private dist = 0;
  private speed = 22;
  private playerX = 0;
  private playerVx = 0;
  private bankAngle = 0;
  private jumpHeight = 0;
  private jumpVel = 0;
  private hitShake = 0;
  private score = 0;
  private time = 0;
  private popupText = '';
  private popupTimer = 0;

  private campProgress = 0;
  private arrived = false;
  private crashed = false;
  private crashReason = '';

  constructor() {
    this.reset();
  }

  reset(): void {
    this.dist = 0;
    this.speed = 24;
    this.playerX = 0;
    this.playerVx = 0;
    this.bankAngle = 0;
    this.jumpHeight = 0;
    this.jumpVel = 0;
    this.hitShake = 0;
    this.score = 0;
    this.time = 0;
    this.campProgress = 0;
    this.arrived = false;
    this.crashed = false;
    this.crashReason = '';
    this.popupText = 'Lean left & right with Mouse or A/D to carve the chute!';
    this.popupTimer = 3.5;
    this.sprays = [];
    this.generateCourse();
  }

  private generateCourse(): void {
    this.obstacles = [];

    // 0. Thick scenic snow-laden pine walls framing outside the icy chute (20..415)
    for (let z = 25; z < CHUTE_END; z += 11) {
      this.obstacles.push({
        z,
        lane: -1.65 - Math.random() * 0.9,
        kind: 'side_tree',
        scale: 0.95 + Math.random() * 0.55,
        hit: false,
        nearMissed: false,
      });
      this.obstacles.push({
        z: z + 4,
        lane: 1.65 + Math.random() * 0.9,
        kind: 'side_tree',
        scale: 0.95 + Math.random() * 0.55,
        hit: false,
        nearMissed: false,
      });
    }

    // 1. Chute speed boosts & small ice bumps (45..400)
    for (let z = 45; z < CHUTE_END - 20; z += 32) {
      this.obstacles.push({
        z,
        lane: (Math.random() - 0.5) * 1.1,
        kind: Math.random() < 0.58 ? 'boost' : 'ice_chunk',
        scale: 1,
        hit: false,
        nearMissed: false,
      });
    }

    // 2. Open Snowy Alpine Valley AFTER leaving track (430..925):
    //    - THICK multi-layered pine forests lining both sides
    //    - Craggy alpine rocks lining both borders
    for (let z = CHUTE_END + 10; z < CAMP_START - 8; z += 7) {
      // Inner & outer dense forest wall on LEFT & RIGHT
      this.obstacles.push({
        z,
        lane: -1.32 - Math.random() * 0.45,
        kind: 'side_tree',
        scale: 1.0 + Math.random() * 0.5,
        hit: false,
        nearMissed: false,
      });
      this.obstacles.push({
        z: z + 3,
        lane: -1.85 - Math.random() * 0.85,
        kind: 'side_tree',
        scale: 1.15 + Math.random() * 0.55,
        hit: false,
        nearMissed: false,
      });
      this.obstacles.push({
        z: z + 1.5,
        lane: 1.32 + Math.random() * 0.45,
        kind: 'side_tree',
        scale: 1.0 + Math.random() * 0.5,
        hit: false,
        nearMissed: false,
      });
      this.obstacles.push({
        z: z + 4.5,
        lane: 1.85 + Math.random() * 0.85,
        kind: 'side_tree',
        scale: 1.15 + Math.random() * 0.55,
        hit: false,
        nearMissed: false,
      });

      // Rocks lining the trail edges!
      if (Math.floor(z) % 14 < 7) {
        this.obstacles.push({
          z: z + 2,
          lane: -1.16 - Math.random() * 0.14,
          kind: 'side_rock',
          scale: 0.9 + Math.random() * 0.5,
          hit: false,
          nearMissed: false,
        });
        this.obstacles.push({
          z: z + 5,
          lane: 1.16 + Math.random() * 0.14,
          kind: 'side_rock',
          scale: 0.9 + Math.random() * 0.5,
          hit: false,
          nearMissed: false,
        });
      }
    }

    // 3. Trail obstacles in Forest Hill (448..645): Trees, guiding rocks & a few FATAL jagged boulders!
    const fatalSpots = [495, 565, 622, 845, 892];
    for (const fz of fatalSpots) {
      const safeLane = Math.sin(fz * 0.045) * 0.52;
      const lane = safeLane >= 0 ? -0.42 - Math.random() * 0.35 : 0.42 + Math.random() * 0.35;
      this.obstacles.push({
        z: fz,
        lane,
        kind: 'fatal_boulder',
        scale: 1.35,
        hit: false,
        nearMissed: false,
      });
    }

    for (let z = CHUTE_END + 26; z < ICE_START - 12; z += 15) {
      if (fatalSpots.some((fz) => Math.abs(fz - z) < 12)) continue;
      const safeLane = Math.sin(z * 0.045) * 0.56;
      let lane = (Math.random() - 0.5) * 1.95;
      if (Math.abs(lane - safeLane) < 0.36) {
        lane += lane >= safeLane ? 0.46 : -0.46;
      }
      const roll = Math.random();
      this.obstacles.push({
        z: z + Math.random() * 5,
        lane,
        kind: roll < 0.55 ? 'tree' : 'rock',
        scale: 0.85 + Math.random() * 0.4,
        hit: false,
        nearMissed: false,
      });
    }

    // 4. Frozen Pond Ice (660..800): boosts & icy boulders to drift around
    for (let z = ICE_START + 14; z < ICE_END - 12; z += 22) {
      this.obstacles.push({
        z,
        lane: (Math.random() - 0.5) * 1.15,
        kind: Math.random() < 0.52 ? 'boost' : 'rock',
        scale: 1.05,
        hit: false,
        nearMissed: false,
      });
    }

    // 5. Final rocky pine glade before Camp (814..922)
    for (let z = ICE_END + 12; z < CAMP_START - 18; z += 16) {
      if (fatalSpots.some((fz) => Math.abs(fz - z) < 12)) continue;
      const safeLane = Math.cos(z * 0.05) * 0.45;
      let lane = (Math.random() - 0.5) * 1.9;
      if (Math.abs(lane - safeLane) < 0.36) {
        lane += lane >= safeLane ? 0.46 : -0.46;
      }
      this.obstacles.push({
        z,
        lane,
        kind: Math.random() < 0.55 ? 'tree' : 'rock',
        scale: 0.9 + Math.random() * 0.4,
        hit: false,
        nearMissed: false,
      });
    }
  }

  private getCurveAt(z: number): number {
    if (z < CHUTE_END) {
      return Math.sin(z * 0.024) * 1.35 + Math.cos(z * 0.013) * 0.75;
    }
    if (z < ICE_START) {
      return Math.sin(z * 0.015) * 0.62;
    }
    if (z < ICE_END) {
      return Math.sin(z * 0.01) * 0.28;
    }
    return 0;
  }

  onActionClick(_x: number, _y: number, _w: number, _h: number): void {
    if (!this.arrived && !this.crashed && this.jumpHeight <= 0.01 && this.dist > CHUTE_END && this.dist < CAMP_START) {
      this.jumpVel = 2.0;
    }
  }

  update(dt: number, input: BonusInput, width: number, height: number): BonusAudioEvents {
    this.time += dt;
    if (this.popupTimer > 0) this.popupTimer = Math.max(0, this.popupTimer - dt);
    if (this.hitShake > 0) this.hitShake = Math.max(0, this.hitShake - dt * 20);

    const audio: BonusAudioEvents = {
      windLevel: 0.2,
      scrapeLevel: 0,
      engineLevel: 0,
      fireCrackle: 0,
    };

    if (this.crashed) {
      this.snow3d.update(dt, 0.08, 0, 0.34);
      for (let i = this.sprays.length - 1; i >= 0; i--) {
        const sp = this.sprays[i];
        sp.life += dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 320 * dt;
        if (sp.life >= sp.maxLife) this.sprays.splice(i, 1);
      }
      return audio;
    }

    const inChute = this.dist < CHUTE_END;
    const onIce = this.dist >= ICE_START && this.dist <= ICE_END;
    const approachingCamp = this.dist >= CAMP_START;

    if (!this.arrived) {
      let targetSteer = input.steerX * 1.2;
      if (input.leftKey) targetSteer = -1.05;
      if (input.rightKey) targetSteer = 1.05;
      targetSteer = Math.max(-1.08, Math.min(1.08, targetSteer));

      const curvePull = this.getCurveAt(this.dist) * (inChute ? 0.32 : 0.08);
      const grip = onIce ? 2.5 : inChute ? 7.5 : 6.4;

      if (approachingCamp) {
        this.playerX += (0 - this.playerX) * Math.min(1, dt * 2.5);
        this.playerVx *= Math.max(0, 1 - dt * 4);
      } else {
        const desiredVx = (targetSteer - this.playerX) * grip - curvePull;
        this.playerVx += (desiredVx - this.playerVx) * Math.min(1, dt * (onIce ? 2.8 : 9));
        this.playerX += this.playerVx * dt;

        const maxBound = inChute ? 0.94 : 1.08;
        if (this.playerX < -maxBound) {
          this.playerX = -maxBound;
          this.playerVx = Math.max(0, this.playerVx);
        } else if (this.playerX > maxBound) {
          this.playerX = maxBound;
          this.playerVx = Math.min(0, this.playerVx);
        }
      }

      const targetBank = inChute
        ? this.playerX * 0.24 + this.playerVx * 0.06
        : this.playerVx * 0.14;
      this.bankAngle += (targetBank - this.bankAngle) * Math.min(1, dt * 8);

      const targetSpeed = approachingCamp
        ? Math.max(0, ((TOTAL_DISTANCE - this.dist) / (TOTAL_DISTANCE - CAMP_START)) * 24)
        : inChute
          ? 27 + (this.dist / CHUTE_END) * 9
          : onIce
            ? 34
            : 27;

      this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 2.2);

      const prevDist = this.dist;
      this.dist += this.speed * dt;
      if (prevDist < CHUTE_END && this.dist >= CHUTE_END) {
        this.jumpVel = 2.6;
        this.popupText = 'CHUTE EXIT! Dodge pines & AVOID red-glint lethal boulders!';
        this.popupTimer = 3.8;
        audio.whoosh = true;
      } else if (prevDist < ICE_START && this.dist >= ICE_START) {
        this.popupText = 'FROZEN POND! Slick ice drift ahead!';
        this.popupTimer = 3.2;
        audio.whoosh = true;
      } else if (prevDist < CAMP_START && this.dist >= CAMP_START) {
        this.popupText = 'Campfire ahead! Braking into camp...';
        this.popupTimer = 3.0;
      }

      if (this.jumpHeight > 0 || this.jumpVel !== 0) {
        this.jumpHeight += this.jumpVel * dt;
        this.jumpVel -= 5.8 * dt;
        if (this.jumpHeight <= 0) {
          this.jumpHeight = 0;
          this.jumpVel = 0;
          this.hitShake = 3;
        }
      }

      this.score += this.speed * dt * 8;

      // Collisions & fatal boulder Game Over checks!
      for (const ob of this.obstacles) {
        if (ob.hit || ob.kind === 'side_tree' || ob.kind === 'side_rock') continue;
        const dz = ob.z - this.dist;
        if (dz > -2.4 && dz < 3.0) {
          const lat = Math.abs(ob.lane - this.playerX);
          if (ob.kind === 'boost') {
            if (lat < 0.34) {
              ob.hit = true;
              this.speed = Math.min(44, this.speed + 8);
              this.score += 350;
              this.popupText = 'SPEED BOOST! +350';
              this.popupTimer = 1.4;
              audio.chime = true;
            }
          } else if (ob.kind === 'fatal_boulder') {
            if (lat < 0.24 && this.jumpHeight < 0.4) {
              ob.hit = true;
              this.crashed = true;
              this.speed = 0;
              this.hitShake = 18;
              this.crashReason = 'Your bobsled smashed straight into a massive alpine boulder!';
              this.popupText = '💥 CRASHED INTO A MASSIVE BOULDER!';
              this.popupTimer = 3.5;
              audio.thud = true;
              this.spawnBurst(width * 0.5, height * 0.72, 36, false);
              break;
            } else if (!ob.nearMissed && lat < 0.48 && dz < 0.4) {
              ob.nearMissed = true;
              this.score += 300;
              this.popupText = 'DANGER BOULDER DODGED! +300';
              this.popupTimer = 1.1;
              audio.chime = true;
            }
          } else {
            const hitRadius = ob.kind === 'tree' ? 0.21 : 0.19;
            if (lat < hitRadius && this.jumpHeight < 0.35) {
              ob.hit = true;
              this.speed = Math.max(13, this.speed * 0.58);
              this.hitShake = 10;
              this.popupText = ob.kind === 'tree' ? 'Clipped a snowy pine!' : 'Scraped a trail rock!';
              this.popupTimer = 1.2;
              audio.thud = true;
              this.spawnBurst(width * 0.5, height * 0.72, 20, onIce);
            } else if (!ob.nearMissed && lat < hitRadius + 0.24 && dz < 0.5 && (ob.kind === 'tree' || ob.kind === 'rock')) {
              ob.nearMissed = true;
              this.score += 180;
              this.popupText = 'CLOSE CALL! +180';
              this.popupTimer = 0.9;
              audio.chime = true;
            }
          }
        }
      }

      if (!this.crashed && (Math.abs(this.playerVx) > 0.22 || approachingCamp)) {
        const side = this.playerVx >= 0 ? -1 : 1;
        for (let i = 0; i < (approachingCamp ? 4 : 2); i++) {
          this.sprays.push({
            x: width * 0.5 + side * (55 + Math.random() * 65),
            y: height * 0.84 + (Math.random() - 0.5) * 20,
            vx: side * (110 + Math.random() * 140),
            vy: -90 - Math.random() * 110,
            size: 3 + Math.random() * 4,
            life: 0,
            maxLife: 0.55 + Math.random() * 0.3,
            ice: inChute || onIce,
          });
        }
      }

      audio.windLevel = Math.min(1, this.speed / 36);
      audio.scrapeLevel =
        this.jumpHeight > 0.05
          ? 0
          : Math.min(0.85, (inChute || onIce ? 0.32 : 0.14) + Math.abs(this.playerVx) * 0.45);

      if (!this.crashed && (this.dist >= TOTAL_DISTANCE - 4 || (approachingCamp && this.speed < 1.2))) {
        this.arrived = true;
        this.speed = 0;
        this.dist = TOTAL_DISTANCE;
        this.score += 1000;
        audio.chime = true;
        this.popupText = 'Stepping out of the bobsled to meet friends by the fire!';
        this.popupTimer = 4.0;
      }
    } else {
      this.campProgress = Math.min(1, this.campProgress + dt * 0.48);
      this.bankAngle *= Math.max(0, 1 - dt * 5);
      audio.windLevel = 0.12;
      audio.fireCrackle = 0.45;
    }

    const snowFwd = this.arrived ? 0.08 : Math.max(0.2, this.speed * 0.055);
    const snowFall = this.arrived ? 0.36 : 0.18;
    this.snow3d.update(dt, snowFwd, -this.playerVx * 0.12, snowFall);

    for (let i = this.sprays.length - 1; i >= 0; i--) {
      const sp = this.sprays[i];
      sp.life += dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 320 * dt;
      if (sp.life >= sp.maxLife) this.sprays.splice(i, 1);
    }

    return audio;
  }

  private spawnBurst(x: number, y: number, count: number, ice: boolean): void {
    for (let i = 0; i < count; i++) {
      this.sprays.push({
        x: x + (Math.random() - 0.5) * 90,
        y: y + (Math.random() - 0.5) * 40,
        vx: (Math.random() - 0.5) * 360,
        vy: -120 - Math.random() * 200,
        size: 3 + Math.random() * 4.5,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.35,
        ice,
      });
    }
  }

  render(ctx: CanvasRenderingContext2D, w: number, h: number, sprites: SpriteBank): void {
    const shakeX = this.hitShake > 0 ? (Math.random() - 0.5) * this.hitShake * 2 : 0;
    const shakeY = this.hitShake > 0 ? (Math.random() - 0.5) * this.hitShake * 2 : 0;
    const standOffset = this.campProgress * h * 0.08;
    const horizonY = h * 0.39 + this.jumpHeight * h * 0.09 - standOffset;

    ctx.save();
    ctx.translate(w * 0.5 + shakeX, h * 0.5 + shakeY);
    ctx.rotate(-this.bankAngle * 0.55);
    ctx.translate(-w * 0.5, -h * 0.5);

    this.drawSkyAndMountains(ctx, w, h, horizonY);
    this.drawTerrainAndTrack(ctx, w, h, horizonY);
    this.drawWorldObjects(ctx, w, h, horizonY, sprites);

    if (this.dist > CAMP_START - 65) {
      this.drawCampScene(ctx, w, h, horizonY, sprites);
    }

    for (const sp of this.sprays) {
      const a = Math.max(0, 1 - sp.life / sp.maxLife);
      ctx.fillStyle = sp.ice ? `rgba(186, 230, 253, ${a})` : `rgba(248, 250, 252, ${a})`;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    this.drawFirstPersonBobsled(ctx, w, h);

    this.snow3d.render(
      ctx,
      w,
      h,
      horizonY,
      this.arrived || this.crashed ? 0 : Math.min(1.1, this.speed / 30),
      this.arrived ? 0.55 : 0
    );

    if (this.popupTimer > 0 && this.popupText) {
      ctx.save();
      const alpha = Math.min(1, this.popupTimer * 1.5);
      ctx.font = '700 18px Inter, sans-serif';
      const tw = ctx.measureText(this.popupText).width;
      ctx.fillStyle = this.crashed ? `rgba(153, 27, 27, ${0.88 * alpha})` : `rgba(15, 23, 42, ${0.74 * alpha})`;
      this.roundRect(ctx, w * 0.5 - tw * 0.5 - 18, h * 0.17, tw + 36, 38, 19);
      ctx.fill();
      ctx.fillStyle = `rgba(248, 250, 252, ${alpha})`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.popupText, w * 0.5, h * 0.17 + 19);
      ctx.restore();
    }
  }

  /** Rich alpine scenery: starry aurora twilight sky, moonlit snow-faceted peaks, layered ridges! */
  private drawSkyAndMountains(ctx: CanvasRenderingContext2D, w: number, h: number, horizonY: number): void {
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 30);
    sky.addColorStop(0, '#091021');
    sky.addColorStop(0.5, '#172542');
    sky.addColorStop(1, '#334e6e');
    ctx.fillStyle = sky;
    ctx.fillRect(-140, -140, w + 280, horizonY + 200);

    // Subtle shimmering Northern Lights aurora ribbon!
    ctx.save();
    const aur = ctx.createLinearGradient(0, horizonY * 0.12, w, horizonY * 0.55);
    aur.addColorStop(0, 'rgba(52, 211, 153, 0)');
    aur.addColorStop(0.35, 'rgba(52, 211, 153, 0.14)');
    aur.addColorStop(0.65, 'rgba(56, 189, 248, 0.16)');
    aur.addColorStop(1, 'rgba(129, 140, 248, 0)');
    ctx.fillStyle = aur;
    ctx.beginPath();
    ctx.moveTo(-100, horizonY * 0.4);
    ctx.bezierCurveTo(
      w * 0.3,
      horizonY * 0.05 + Math.sin(this.time * 0.6) * 20,
      w * 0.65,
      horizonY * 0.52 - Math.cos(this.time * 0.5) * 18,
      w + 100,
      horizonY * 0.18
    );
    ctx.lineTo(w + 100, horizonY * 0.62);
    ctx.lineTo(-100, horizonY * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Twinkling alpine stars
    ctx.fillStyle = 'rgba(248, 250, 252, 0.55)';
    for (let i = 0; i < 34; i++) {
      const sx = ((i * 197.3) % (w + 120)) - 60;
      const sy = ((i * 73.1) % Math.max(40, horizonY * 0.72));
      ctx.fillRect(sx, sy, i % 3 === 0 ? 2 : 1.3, i % 3 === 0 ? 2 : 1.3);
    }

    // Crisp moon halo
    const moonX = w * 0.78;
    const moonY = horizonY * 0.34;
    const moon = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, 130);
    moon.addColorStop(0, 'rgba(240, 249, 255, 0.65)');
    moon.addColorStop(0.3, 'rgba(186, 230, 253, 0.25)');
    moon.addColorStop(1, 'rgba(186, 230, 253, 0)');
    ctx.fillStyle = moon;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 130, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 14, 0, Math.PI * 2);
    ctx.fill();

    // Back majestic snow-capped mountain range with lit & shadowed faces
    const shiftFar = -this.getCurveAt(this.dist) * 32 - this.playerX * 22;
    const farPeaks = [
      [-0.12, 0.42],
      [0.08, 0.88],
      [0.24, 0.52],
      [0.44, 0.96],
      [0.64, 0.56],
      [0.82, 0.92],
      [1.04, 0.52],
      [1.22, 0.74],
    ];
    for (let i = 0; i < farPeaks.length - 1; i++) {
      const [x1, h1] = farPeaks[i];
      const [x2, h2] = farPeaks[i + 1];
      const peakX = ((x1 + x2) * 0.5) * w + shiftFar;
      const peakY = horizonY - Math.max(h1, h2) * 165;
      const lx = x1 * w + shiftFar - 60;
      const rx = x2 * w + shiftFar + 60;

      // Shaded left face
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(lx, horizonY + 14);
      ctx.lineTo(peakX, peakY);
      ctx.lineTo(peakX + 18, horizonY + 14);
      ctx.closePath();
      ctx.fill();

      // Moonlit snowy right face
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(peakX, peakY);
      ctx.lineTo(rx, horizonY + 14);
      ctx.lineTo(peakX + 18, horizonY + 14);
      ctx.closePath();
      ctx.fill();

      // Bright snow cap near summit
      ctx.fillStyle = 'rgba(241, 245, 249, 0.82)';
      ctx.beginPath();
      ctx.moveTo(peakX, peakY);
      ctx.lineTo(peakX + (rx - peakX) * 0.38, peakY + (horizonY - peakY) * 0.36);
      ctx.lineTo(peakX + 4, peakY + (horizonY - peakY) * 0.28);
      ctx.lineTo(peakX - (peakX - lx) * 0.26, peakY + (horizonY - peakY) * 0.34);
      ctx.closePath();
      ctx.fill();
    }

    // Closer dark pine-ridge foothills hugging the horizon
    const shiftNear = -this.getCurveAt(this.dist) * 55 - this.playerX * 36;
    ctx.fillStyle = '#13262f';
    ctx.beginPath();
    ctx.moveTo(-140, horizonY + 18);
    for (let x = -140; x <= w + 180; x += 38) {
      const hill = 18 + Math.sin((x - shiftNear) * 0.014) * 16 + Math.cos((x - shiftNear) * 0.042) * 8;
      ctx.lineTo(x, horizonY - hill);
    }
    ctx.lineTo(w + 180, horizonY + 18);
    ctx.closePath();
    ctx.fill();
  }

  private drawTerrainAndTrack(ctx: CanvasRenderingContext2D, w: number, h: number, horizonY: number): void {
    const ground = ctx.createLinearGradient(0, horizonY, 0, h);
    ground.addColorStop(0, '#bfd0e2');
    ground.addColorStop(0.35, '#dce7f3');
    ground.addColorStop(1, '#f8fafc');
    ctx.fillStyle = ground;
    ctx.fillRect(-140, horizonY, w + 280, h - horizonY + 140);

    const slices = 46;
    const viewDepth = 95;
    let prev: { y: number; cx: number; halfW: number; wallH: number; z: number } | null = null;

    for (let s = slices; s >= 1; s--) {
      const t = s / slices;
      const zRel = t * t * viewDepth;
      const worldZ = this.dist + zRel;
      const persp = 1 / (0.14 + zRel * 0.052);
      const y = horizonY + (h - horizonY) * (1 / (1 + zRel * 0.11));

      const curveDelta = (this.getCurveAt(worldZ) - this.getCurveAt(this.dist)) * 55;
      const cx = w * 0.5 - this.playerX * persp * 62 + curveDelta * t * t * 3.2;
      const inChuteSlice = worldZ < CHUTE_END;
      const onIceSlice = worldZ >= ICE_START && worldZ <= ICE_END;

      const halfW = persp * (inChuteSlice ? 78 : onIceSlice ? 132 : 112);
      const wallH = inChuteSlice ? persp * 42 : 0;

      if (prev) {
        const stripe = Math.floor(worldZ / 8) % 2 === 0;

        if (inChuteSlice) {
          ctx.fillStyle = stripe ? '#bae6fd' : '#e0f2fe';
          ctx.beginPath();
          ctx.moveTo(prev.cx - prev.halfW, prev.y);
          ctx.lineTo(prev.cx + prev.halfW, prev.y);
          ctx.lineTo(cx + halfW, y);
          ctx.lineTo(cx - halfW, y);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = stripe ? '#38bdf8' : '#7dd3fc';
          ctx.beginPath();
          ctx.moveTo(prev.cx - prev.halfW, prev.y);
          ctx.lineTo(prev.cx - prev.halfW * 1.24, prev.y - prev.wallH);
          ctx.lineTo(cx - halfW * 1.24, y - wallH);
          ctx.lineTo(cx - halfW, y);
          ctx.closePath();
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(prev.cx + prev.halfW, prev.y);
          ctx.lineTo(prev.cx + prev.halfW * 1.24, prev.y - prev.wallH);
          ctx.lineTo(cx + halfW * 1.24, y - wallH);
          ctx.lineTo(cx + halfW, y);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = stripe ? 'rgba(239, 68, 68, 0.85)' : 'rgba(255, 255, 255, 0.9)';
          ctx.lineWidth = Math.max(1.5, persp * 0.9);
          ctx.beginPath();
          ctx.moveTo(prev.cx - prev.halfW * 1.24, prev.y - prev.wallH);
          ctx.lineTo(cx - halfW * 1.24, y - wallH);
          ctx.moveTo(prev.cx + prev.halfW * 1.24, prev.y - prev.wallH);
          ctx.lineTo(cx + halfW * 1.24, y - wallH);
          ctx.stroke();
        } else if (onIceSlice) {
          ctx.fillStyle = stripe ? 'rgba(56, 189, 248, 0.68)' : 'rgba(125, 211, 252, 0.6)';
          ctx.beginPath();
          ctx.moveTo(prev.cx - prev.halfW * 1.22, prev.y);
          ctx.lineTo(prev.cx + prev.halfW * 1.22, prev.y);
          ctx.lineTo(cx + halfW * 1.22, y);
          ctx.lineTo(cx - halfW * 1.22, y);
          ctx.closePath();
          ctx.fill();
        } else {
          // Carved snowy valley floor with subtle shaded forest banks on both sides!
          ctx.fillStyle = stripe ? 'rgba(186, 204, 224, 0.35)' : 'rgba(241, 245, 249, 0.25)';
          ctx.beginPath();
          ctx.moveTo(-140, prev.y);
          ctx.lineTo(w + 140, prev.y);
          ctx.lineTo(w + 140, y);
          ctx.lineTo(-140, y);
          ctx.closePath();
          ctx.fill();

          // Bright groomed center snow path flanked by darker pine-shadow banks
          ctx.fillStyle = stripe ? 'rgba(255, 255, 255, 0.55)' : 'rgba(241, 245, 249, 0.42)';
          ctx.beginPath();
          ctx.moveTo(prev.cx - prev.halfW, prev.y);
          ctx.lineTo(prev.cx + prev.halfW, prev.y);
          ctx.lineTo(cx + halfW, y);
          ctx.lineTo(cx - halfW, y);
          ctx.closePath();
          ctx.fill();
        }
      }

      prev = { y, cx, halfW, wallH, z: worldZ };
    }
  }

  private drawWorldObjects(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    horizonY: number,
    sprites: SpriteBank
  ): void {
    const viewDepth = 95;
    const visible = this.obstacles
      .filter((o) => !o.hit && o.z > this.dist + 1.5 && o.z < this.dist + viewDepth)
      .sort((a, b) => b.z - a.z);

    const pineImg = sprites.get('prop_pine');

    for (const ob of visible) {
      const zRel = ob.z - this.dist;
      const t = Math.sqrt(zRel / viewDepth);
      const persp = 1 / (0.14 + zRel * 0.052);
      const y = horizonY + (h - horizonY) * (1 / (1 + zRel * 0.11));
      const curveDelta = (this.getCurveAt(ob.z) - this.getCurveAt(this.dist)) * 55;
      const trackCx = w * 0.5 - this.playerX * persp * 62 + curveDelta * t * t * 3.2;
      const inChuteSlice = ob.z < CHUTE_END;
      const laneSpread = persp * (inChuteSlice ? 65 : 92);
      const sx = trackCx + ob.lane * laneSpread;

      if (ob.kind === 'boost') {
        const bw = persp * 26;
        const bh = persp * 9;
        ctx.fillStyle = 'rgba(245, 158, 11, 0.88)';
        ctx.beginPath();
        ctx.moveTo(sx, y - bh);
        ctx.lineTo(sx + bw, y + bh * 0.5);
        ctx.lineTo(sx, y + bh * 0.1);
        ctx.lineTo(sx - bw, y + bh * 0.5);
        ctx.closePath();
        ctx.fill();
      } else if (ob.kind === 'fatal_boulder') {
        // Massive jagged alpine crag boulder with crisp danger red/amber glint (GAME OVER if hit!)
        const r = persp * 24 * ob.scale;
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
        ctx.beginPath();
        ctx.ellipse(sx, y + 3, r * 1.15, Math.max(3, r * 0.28), 0, 0, Math.PI * 2);
        ctx.fill();

        // Dark granite jagged rock face
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.moveTo(sx - r * 1.1, y + 2);
        ctx.lineTo(sx - r * 0.85, y - r * 0.85);
        ctx.lineTo(sx - r * 0.15, y - r * 1.42);
        ctx.lineTo(sx + r * 0.65, y - r * 1.05);
        ctx.lineTo(sx + r * 1.12, y + 2);
        ctx.closePath();
        ctx.fill();

        // Chiseled slate facet & snow dusting
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.moveTo(sx - r * 0.15, y - r * 1.42);
        ctx.lineTo(sx + r * 0.65, y - r * 1.05);
        ctx.lineTo(sx + r * 0.3, y + 2);
        ctx.lineTo(sx - r * 0.25, y - r * 0.45);
        ctx.closePath();
        ctx.fill();

        // Clear red danger outline so players recognize fatal boulders immediately!
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.88)';
        ctx.lineWidth = Math.max(1.5, persp * 0.9);
        ctx.beginPath();
        ctx.moveTo(sx - r * 1.1, y + 2);
        ctx.lineTo(sx - r * 0.85, y - r * 0.85);
        ctx.lineTo(sx - r * 0.15, y - r * 1.42);
        ctx.lineTo(sx + r * 0.65, y - r * 1.05);
        ctx.lineTo(sx + r * 1.12, y + 2);
        ctx.stroke();

        // Snow cap
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(sx - r * 0.15, y - r * 1.42);
        ctx.lineTo(sx + r * 0.35, y - r * 1.15);
        ctx.lineTo(sx - r * 0.05, y - r * 0.95);
        ctx.lineTo(sx - r * 0.52, y - r * 1.02);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (ob.kind === 'ice_chunk' || ob.kind === 'rock' || ob.kind === 'side_rock') {
        const r = persp * (ob.kind === 'side_rock' ? 18 : 15) * ob.scale;
        ctx.save();
        ctx.fillStyle = ob.kind === 'ice_chunk' ? '#38bdf8' : '#334155';
        ctx.beginPath();
        ctx.moveTo(sx - r, y + 1);
        ctx.lineTo(sx - r * 0.55, y - r * 1.05);
        ctx.lineTo(sx + r * 0.35, y - r * 0.9);
        ctx.lineTo(sx + r, y + 1);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = ob.kind === 'ice_chunk' ? '#e0f2fe' : '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(sx - r * 0.55, y - r * 1.05);
        ctx.lineTo(sx + r * 0.08, y - r * 0.55);
        ctx.lineTo(sx + r * 0.35, y - r * 0.9);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (ob.kind === 'tree' || ob.kind === 'side_tree') {
        const treeH = persp * (ob.kind === 'side_tree' ? 105 : 88) * ob.scale;
        if (pineImg) {
          const aspect = pineImg.naturalWidth / Math.max(1, pineImg.naturalHeight);
          const treeW = treeH * aspect;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.2)';
          ctx.beginPath();
          ctx.ellipse(sx, y + 2, treeW * 0.34, Math.max(2, treeH * 0.05), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.drawImage(pineImg, sx - treeW * 0.5, y - treeH + 4, treeW, treeH);
        }
      }
    }
  }

  private drawCampScene(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    horizonY: number,
    sprites: SpriteBank
  ): void {
    const zRel = Math.max(2, TOTAL_DISTANCE - this.dist);
    const approach = Math.max(0, Math.min(1, 1 - zRel / 120));
    const scale = 0.25 + approach * 0.78 + this.campProgress * 0.28;
    const baseY = horizonY + (h - horizonY) * (0.14 + approach * 0.54 + this.campProgress * 0.08);
    const cx = w * 0.5 - this.playerX * 80 * (1 - this.campProgress);

    ctx.save();
    const flicker = 0.9 + Math.sin(this.time * 13) * 0.1;
    const glowR = 230 * scale * flicker;
    const fireGlow = ctx.createRadialGradient(cx, baseY - 30 * scale, 10, cx, baseY - 30 * scale, glowR);
    fireGlow.addColorStop(0, 'rgba(251, 146, 60, 0.55)');
    fireGlow.addColorStop(0.5, 'rgba(245, 158, 11, 0.2)');
    fireGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = fireGlow;
    ctx.beginPath();
    ctx.arc(cx, baseY - 30 * scale, glowR, 0, Math.PI * 2);
    ctx.fill();

    const drawTent = (tx: number, ty: number, ts: number) => {
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 95 * ts);
      ctx.lineTo(tx + 75 * ts, ty);
      ctx.lineTo(tx - 75 * ts, ty);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 52 * ts);
      ctx.lineTo(tx + 22 * ts, ty);
      ctx.lineTo(tx - 22 * ts, ty);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 97 * ts);
      ctx.lineTo(tx + 34 * ts, ty - 54 * ts);
      ctx.lineTo(tx, ty - 64 * ts);
      ctx.lineTo(tx - 34 * ts, ty - 54 * ts);
      ctx.closePath();
      ctx.fill();
    };
    drawTent(cx - 210 * scale, baseY - 12 * scale, scale * 0.9);
    drawTent(cx + 220 * scale, baseY - 16 * scale, scale * 0.82);

    ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 210 * scale, baseY - 96 * scale);
    ctx.quadraticCurveTo(cx, baseY - 58 * scale, cx + 220 * scale, baseY - 92 * scale);
    ctx.stroke();

    const friendsImg = sprites.get('bonus_camp_friends');
    if (friendsImg) {
      const fh = 225 * scale;
      const fw = fh * (friendsImg.naturalWidth / Math.max(1, friendsImg.naturalHeight));
      ctx.drawImage(friendsImg, cx - fw * 0.5, baseY - fh + 14 * scale, fw, fh);
    }

    if (this.campProgress > 0.35) {
      const sledAlpha = Math.min(1, (this.campProgress - 0.35) * 2);
      ctx.globalAlpha = sledAlpha;
      const sx = cx - 250 * scale;
      const sy = baseY + 42 * scale;
      ctx.fillStyle = '#dc2626';
      this.roundRect(ctx, sx - 58, sy - 24, 116, 22, 11);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(sx - 44, sy - 16, 88, 5);
      ctx.globalAlpha = 1;
    }

    if (this.campProgress > 0.75) {
      const bubbleAlpha = Math.min(1, (this.campProgress - 0.75) * 4);
      ctx.globalAlpha = bubbleAlpha;
      const msg = '🔥 "What a run!! Come warm up by the campfire!"';
      ctx.font = '600 15px Inter, sans-serif';
      const mw = ctx.measureText(msg).width;
      const bx = cx - mw * 0.5 - 16;
      const by = baseY - 255 * scale;
      ctx.fillStyle = 'rgba(255, 251, 235, 0.96)';
      this.roundRect(ctx, bx, by, mw + 32, 38, 16);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(msg, cx, by + 19);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private drawFirstPersonBobsled(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (this.campProgress >= 0.95) return;

    const exitSlide = this.campProgress * 260;
    const rumble = this.arrived || this.crashed ? 0 : Math.sin(this.time * 48) * Math.min(2.5, this.speed * 0.06);

    ctx.save();
    ctx.translate(w * 0.5 - this.playerVx * 18, h + 12 + rumble + exitSlide);
    ctx.rotate(-this.bankAngle * 0.45);

    const sledW = Math.min(440, w * 0.42);
    const sledH = Math.min(165, h * 0.23);

    const hullGrad = ctx.createLinearGradient(0, -sledH, 0, 0);
    hullGrad.addColorStop(0, '#ef4444');
    hullGrad.addColorStop(0.45, '#b91c1c');
    hullGrad.addColorStop(1, '#450a0a');
    ctx.fillStyle = hullGrad;
    ctx.beginPath();
    ctx.moveTo(-sledW * 0.64, 15);
    ctx.quadraticCurveTo(-sledW * 0.52, -sledH * 0.85, -sledW * 0.22, -sledH);
    ctx.quadraticCurveTo(0, -sledH * 1.12, sledW * 0.22, -sledH);
    ctx.quadraticCurveTo(sledW * 0.52, -sledH * 0.85, sledW * 0.64, 15);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
    ctx.beginPath();
    ctx.moveTo(-26, -sledH * 1.05);
    ctx.lineTo(26, -sledH * 1.05);
    ctx.lineTo(44, -22);
    ctx.lineTo(-44, -22);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(0, -14, sledW * 0.44, sledH * 0.34, 0, Math.PI, 0, false);
    ctx.lineTo(sledW * 0.48, 20);
    ctx.lineTo(-sledW * 0.48, 20);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(-sledW * 0.33, -sledH * 0.34, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sledW * 0.33, -sledH * 0.34, 16, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-sledW * 0.24, -sledH * 0.92);
    ctx.quadraticCurveTo(0, -sledH * 1.08, sledW * 0.24, -sledH * 0.92);
    ctx.stroke();

    ctx.restore();
  }

  getHudInfo(): BonusHudInfo {
    const pct = Math.min(100, Math.round((this.dist / TOTAL_DISTANCE) * 100));
    const phaseLabel = this.crashed
      ? '💥 Bobsled Wrecked!'
      : this.arrived
        ? '🔥 Campfire with Friends'
        : this.dist < CHUTE_END
          ? '🛷 Icy Bobsled Chute'
          : this.dist < ICE_START
            ? '🌲 Rocky Pine Valley'
            : this.dist < ICE_END
              ? '🧊 Frozen Pond Drift'
              : '⛺ Approaching Camp';

    if (this.crashed) {
      return {
        title: 'MIDPOINT BONUS — Bobsled Run',
        phaseLabel,
        progressPct: pct,
        score: Math.round(this.score),
        speedLabel: '0 mph',
        hint: 'Game Over — Hit Replay to try again!',
        finished: true,
        failed: true,
        finishTitle: '💥 Game Over — Boulder Crash!',
        finishSubtitle: `${this.crashReason} Watch for the red-outlined massive boulders after leaving the track!`,
        nextActionLabel: 'Skip to Level 5 →',
      };
    }

    return {
      title: 'MIDPOINT BONUS — Bobsled Run',
      phaseLabel,
      progressPct: pct,
      score: Math.round(this.score),
      speedLabel: `${Math.round(this.speed * 2.1)} mph`,
      hint: this.arrived
        ? 'Enjoy the campfire!'
        : 'Steer with Mouse or A/D • Avoid red-rimmed fatal boulders!',
      finished: this.arrived && this.campProgress >= 0.92,
      failed: false,
      finishTitle: '🔥 Campfire Reached!',
      finishSubtitle: `You conquered the icy chute, dodged the rocks & alpine pines, drifted across the frozen pond, and met your friends by the fire with ${Math.round(this.score).toLocaleString()} points!`,
      nextActionLabel: 'Continue to Level 5 →',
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
