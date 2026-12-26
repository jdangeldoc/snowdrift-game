import type { SpriteBank } from '../sprites';
import {
  Snow3DField,
  type BonusAudioEvents,
  type BonusGame,
  type BonusHudInfo,
  type BonusInput,
} from './bonusTypes';

type FinaleStage =
  | 'flight'
  | 'landing'
  | 'step_out'
  | 'ski_wall'
  | 'ski_bowl'
  | 'ski_black'
  | 'lodge_skis_on'
  | 'lodge_cocoa';

interface SkiProp {
  z: number;
  lane: number;
  kind: 'tree' | 'side_tree' | 'mogul' | 'diamond_sign' | 'pillow';
  scale: number;
  hit: boolean;
}

interface GroundFeature {
  z: number;
  lane: number; // -3.5..3.5
  kind: 'pine' | 'rock' | 'cabin';
  scale: number;
}

interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  kind: 'snow' | 'steam';
}

const FLIGHT_END = 360;
const LANDING_END = 500;
const WALL_END = 640;
const BOWL_END = 775;
const BLACK_END = 935;

export class FinaleBonusGame implements BonusGame {
  readonly id = 'finale' as const;

  private snow3d = new Snow3DField(310);
  private groundFeatures: GroundFeature[] = [];
  private skiProps: SkiProp[] = [];
  private puffs: Puff[] = [];

  private stage: FinaleStage = 'flight';
  private dist = 0;
  private time = 0;
  private score = 0;
  private popupText = '';
  private popupTimer = 0;
  private shake = 0;
  private crashed = false;

  // Plane state
  private planeX = 0;
  private planeRoll = 0;
  private planePitch = 0;
  private altitude = 1200;
  private propAngle = 0;
  private propSpeed = 42;
  private leftWingSnow = 0.18;
  private rightWingSnow = 0.18;
  private landingRollout = 0;
  private stepOutProgress = 0;

  // Ski state (slower, smoother, more controllable!)
  private skiX = 0;
  private skiVx = 0;
  private skiSpeed = 19;
  private skiCarve = 0;
  private skiJump = 0;
  private skiJumpVel = 0;

  // Lodge finale state
  private skisOffProgress = 0;
  private cocoaProgress = 0;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.stage = 'flight';
    this.dist = 0;
    this.time = 0;
    this.score = 0;
    this.shake = 0;
    this.crashed = false;

    this.planeX = 0;
    this.planeRoll = 0;
    this.planePitch = 0;
    this.altitude = 1200;
    this.propAngle = 0;
    this.propSpeed = 44;
    this.leftWingSnow = 0.15;
    this.rightWingSnow = 0.15;
    this.landingRollout = 0;
    this.stepOutProgress = 0;

    this.skiX = 0;
    this.skiVx = 0;
    this.skiSpeed = 19;
    this.skiCarve = 0;
    this.skiJump = 0;
    this.skiJumpVel = 0;

    this.skisOffProgress = 0;
    this.cocoaProgress = 0;
    this.puffs = [];

    this.popupText = 'Snow building on wings! Swipe wings or press Space/Click to shed ice!';
    this.popupTimer = 4.2;
    this.generateGroundScenery();
    this.generateSkiCourse();
  }

  private generateGroundScenery(): void {
    this.groundFeatures = [];
    // Dense scrolling pine forests, craggy ridges & warm lit airstrip cabins visible RIGHT through the windshield!
    for (let z = 12; z <= LANDING_END + 80; z += 9) {
      for (const side of [-1, 1]) {
        // Inner forest bordering the snowy landing meadow
        this.groundFeatures.push({
          z: z + Math.random() * 6,
          lane: side * (0.95 + Math.random() * 0.95),
          kind: Math.random() < 0.84 ? 'pine' : 'rock',
          scale: 0.95 + Math.random() * 0.55,
        });
        // Outer deeper valley pine forest
        this.groundFeatures.push({
          z: z + Math.random() * 6,
          lane: side * (1.85 + Math.random() * 1.4),
          kind: 'pine',
          scale: 1.05 + Math.random() * 0.6,
        });
      }
      // Occasional cozy warm lit wilderness cabin & airstrip shack
      if (z > 40 && z < LANDING_END + 20 && Math.floor(z) % 63 < 9) {
        this.groundFeatures.push({
          z,
          lane: Math.random() < 0.5 ? -1.15 : 1.15,
          kind: 'cabin',
          scale: 1.25,
        });
      }
    }
  }

  private generateSkiCourse(): void {
    this.skiProps = [];

    // 1. Vertical Wall Couloir (515..636): snowy pillows
    for (let z = LANDING_END + 22; z < WALL_END - 8; z += 24) {
      this.skiProps.push({
        z,
        lane: (Math.random() - 0.5) * 0.85,
        kind: 'pillow',
        scale: 1,
        hit: false,
      });
    }

    // 2. Thick dense pine forests lining BOTH sides throughout Powder Bowl & Black Diamond (642..925)!
    for (let z = WALL_END + 4; z < BLACK_END - 8; z += 6.5) {
      const innerEdge = z < BOWL_END ? 1.38 : 1.18;
      this.skiProps.push({
        z,
        lane: -innerEdge - Math.random() * 0.45,
        kind: 'side_tree',
        scale: 1.05 + Math.random() * 0.5,
        hit: false,
      });
      this.skiProps.push({
        z: z + 3,
        lane: -innerEdge - 0.65 - Math.random() * 0.85,
        kind: 'side_tree',
        scale: 1.2 + Math.random() * 0.55,
        hit: false,
      });
      this.skiProps.push({
        z: z + 1.5,
        lane: innerEdge + Math.random() * 0.45,
        kind: 'side_tree',
        scale: 1.05 + Math.random() * 0.5,
        hit: false,
      });
      this.skiProps.push({
        z: z + 4.5,
        lane: innerEdge + 0.65 + Math.random() * 0.85,
        kind: 'side_tree',
        scale: 1.2 + Math.random() * 0.55,
        hit: false,
      });
    }

    // 3. Powder Bowl features (648..770)
    for (let z = WALL_END + 14; z < BOWL_END - 10; z += 18) {
      this.skiProps.push({
        z,
        lane: (Math.random() - 0.5) * 1.65,
        kind: 'pillow',
        scale: 1.1 + Math.random() * 0.4,
        hit: false,
      });
    }

    // 4. Black Diamond Run (776..925): Black Diamond signs, moguls, and LETHAL snowy pines to weave around!
    for (let z = BOWL_END + 10; z < BLACK_END - 18; z += 15) {
      if (Math.floor(z) % 45 < 15) {
        this.skiProps.push({
          z,
          lane: Math.random() < 0.5 ? -1.04 : 1.04,
          kind: 'diamond_sign',
          scale: 1,
          hit: false,
        });
      }
      const safeLane = Math.sin(z * 0.05) * 0.48;
      let lane = (Math.random() - 0.5) * 1.85;
      if (Math.abs(lane - safeLane) < 0.4) {
        lane += lane >= safeLane ? 0.48 : -0.48;
      }
      this.skiProps.push({
        z,
        lane,
        kind: Math.random() < 0.68 ? 'tree' : 'mogul',
        scale: 0.9 + Math.random() * 0.4,
        hit: false,
      });
    }
  }

  onActionClick(_x: number, _y: number, width: number, height: number): void {
    if (this.crashed) return;
    if (this.stage === 'flight') {
      const shed = this.leftWingSnow + this.rightWingSnow;
      this.leftWingSnow = Math.max(0, this.leftWingSnow - 0.38);
      this.rightWingSnow = Math.max(0, this.rightWingSnow - 0.38);
      if (shed > 0.08) {
        this.score += 140;
        this.spawnWingShedPuffs(width, height, 16);
      }
    } else if (this.stage === 'lodge_skis_on') {
      this.stage = 'lodge_cocoa';
      this.popupText = 'Skis off! Stepping onto the warm lodge porch...';
      this.popupTimer = 3.0;
      this.score += 500;
    } else if (
      (this.stage === 'ski_wall' || this.stage === 'ski_bowl' || this.stage === 'ski_black') &&
      this.skiJump <= 0.01
    ) {
      this.skiJumpVel = 2.0;
    }
  }

  private spawnWingShedPuffs(w: number, h: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const left = i % 2 === 0;
      this.puffs.push({
        x: left ? w * (0.08 + Math.random() * 0.18) : w * (0.74 + Math.random() * 0.18),
        y: h * (0.52 + Math.random() * 0.12),
        vx: (left ? -1 : 1) * (120 + Math.random() * 140),
        vy: -50 - Math.random() * 100,
        size: 3.5 + Math.random() * 4.5,
        life: 0,
        maxLife: 0.65,
        kind: 'snow',
      });
    }
  }

  update(dt: number, input: BonusInput, width: number, height: number): BonusAudioEvents {
    this.time += dt;
    if (this.popupTimer > 0) this.popupTimer = Math.max(0, this.popupTimer - dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 18);

    const audio: BonusAudioEvents = {
      windLevel: 0.22,
      scrapeLevel: 0,
      engineLevel: 0,
      fireCrackle: 0,
    };

    if (this.crashed) {
      this.snow3d.update(dt, 0.06, 0, 0.34);
      for (let i = this.puffs.length - 1; i >= 0; i--) {
        const pf = this.puffs[i];
        pf.life += dt;
        pf.x += pf.vx * dt;
        pf.y += pf.vy * dt;
        pf.vy += 300 * dt;
        if (pf.life >= pf.maxLife) this.puffs.splice(i, 1);
      }
      return audio;
    }

    if (this.stage === 'flight') {
      this.propAngle += this.propSpeed * dt;
      const accum = 0.115 * dt;
      this.leftWingSnow = Math.min(1, this.leftWingSnow + accum * (0.85 + Math.random() * 0.3));
      this.rightWingSnow = Math.min(1, this.rightWingSnow + accum * (0.85 + Math.random() * 0.3));

      if (input.pointerSpeed > 45 && input.pointerY > height * 0.42 && input.pointerY < height * 0.78) {
        if (input.pointerX < width * 0.34 && this.leftWingSnow > 0.02) {
          this.leftWingSnow = Math.max(0, this.leftWingSnow - dt * 1.9);
          this.score += Math.round(dt * 240);
          this.spawnWingShedPuffs(width, height, 2);
        } else if (input.pointerX > width * 0.66 && this.rightWingSnow > 0.02) {
          this.rightWingSnow = Math.max(0, this.rightWingSnow - dt * 1.9);
          this.score += Math.round(dt * 240);
          this.spawnWingShedPuffs(width, height, 2);
        }
      }
      if (input.actionKey) {
        this.leftWingSnow = Math.max(0, this.leftWingSnow - dt * 1.3);
        this.rightWingSnow = Math.max(0, this.rightWingSnow - dt * 1.3);
      }

      let steer = input.steerX * 0.9;
      if (input.leftKey) steer = -0.9;
      if (input.rightKey) steer = 0.9;
      const windPush = Math.sin(this.time * 0.85) * 0.28;
      const wingImbalance = (this.rightWingSnow - this.leftWingSnow) * 0.45;
      this.planeX += ((steer - this.planeX) * 2.5 + (windPush + wingImbalance) * 0.45) * dt;
      this.planeX = Math.max(-1, Math.min(1, this.planeX));

      const targetRoll = (steer - this.planeX) * 0.55 + wingImbalance * 0.35;
      this.planeRoll += (targetRoll - this.planeRoll) * Math.min(1, dt * 4.5);

      const avgWingSnow = (this.leftWingSnow + this.rightWingSnow) * 0.5;
      const targetPitch = -avgWingSnow * 0.32 + Math.sin(this.time * 1.7) * 0.04;
      this.planePitch += (targetPitch - this.planePitch) * Math.min(1, dt * 4);

      this.dist += 19 * dt;
      this.altitude = Math.max(260, 1200 - (this.dist / FLIGHT_END) * 940 - avgWingSnow * 110);
      this.score += (1 - avgWingSnow * 0.5) * dt * 140;

      audio.engineLevel = 0.55;
      audio.windLevel = 0.72;

      if (this.dist >= FLIGHT_END) {
        this.stage = 'landing';
        this.popupText = 'Snowfield ahead! Engine gliding down — lift nose gently for a soft snow landing!';
        this.popupTimer = 4.2;
        audio.whoosh = true;
      }
    } else if (this.stage === 'landing') {
      this.propSpeed = Math.max(0, this.propSpeed - (this.altitude <= 2 ? 26 : 3.2) * dt);
      this.propAngle += this.propSpeed * dt;

      let flare = -input.steerY * 0.45;
      if (input.upKey) flare = 0.35;
      if (input.downKey) flare = -0.2;
      this.planePitch += (Math.max(-0.2, Math.min(0.4, flare + 0.12)) - this.planePitch) * Math.min(1, dt * 3.5);
      this.planeX += (0 - this.planeX) * Math.min(1, dt * 1.6);
      this.planeRoll += (0 - this.planeRoll) * Math.min(1, dt * 3.5);

      if (this.altitude > 0) {
        this.dist += 16 * dt;
        this.altitude = Math.max(0, this.altitude - 58 * dt);
        audio.engineLevel = Math.max(0.08, (this.altitude / 260) * 0.35);
        audio.windLevel = 0.5;
        if (this.altitude === 0) {
          this.shake = 5;
          this.score += 800;
          this.popupText = '✨ Silky soft snow touchdown! Gliding to a halt...';
          this.popupTimer = 3.2;
          audio.chime = true;
          this.spawnWingShedPuffs(width, height, 34);
        }
      } else {
        this.landingRollout += dt * 0.32;
        this.dist = Math.min(LANDING_END, this.dist + (1 - this.landingRollout) * 14 * dt);
        audio.scrapeLevel = Math.max(0, (1 - this.landingRollout) * 0.5);
        audio.windLevel = 0.25;
        if (this.landingRollout < 0.85 && Math.random() < 0.7) {
          this.spawnWingShedPuffs(width, height, 3);
        }
        if (this.landingRollout >= 1) {
          this.stage = 'step_out';
          this.dist = LANDING_END;
          this.popupText = 'Stepping out of the plane & clipping into skis at the summit!';
          this.popupTimer = 2.8;
        }
      }
    } else if (this.stage === 'step_out') {
      this.stepOutProgress += dt * 0.45;
      audio.windLevel = 0.35;
      if (this.stepOutProgress >= 1) {
        this.stage = 'ski_wall';
        this.skiSpeed = 19;
        this.popupText = '🎿 DROP IN! Carve down the Vertical Wall!';
        this.popupTimer = 3.0;
        audio.whoosh = true;
      }
    } else if (this.stage === 'ski_wall' || this.stage === 'ski_bowl' || this.stage === 'ski_black') {
      let targetSteer = input.steerX * 1.15;
      if (input.leftKey) targetSteer = -1.05;
      if (input.rightKey) targetSteer = 1.05;
      targetSteer = Math.max(-1.08, Math.min(1.08, targetSteer));

      const grip = this.stage === 'ski_bowl' ? 4.8 : 6.5;
      const desiredVx = (targetSteer - this.skiX) * grip;
      this.skiVx += (desiredVx - this.skiVx) * Math.min(1, dt * 8);
      this.skiX += this.skiVx * dt;

      const maxBound = this.stage === 'ski_wall' ? 0.78 : this.stage === 'ski_bowl' ? 1.18 : 1.02;
      this.skiX = Math.max(-maxBound, Math.min(maxBound, this.skiX));
      this.skiCarve += (this.skiVx * 0.36 - this.skiCarve) * Math.min(1, dt * 10);

      // Slower, smoother, more graceful skiing speed!
      const targetSpeed = this.stage === 'ski_wall' ? 19 : this.stage === 'ski_bowl' ? 17 : 20.5;
      this.skiSpeed += (targetSpeed - this.skiSpeed) * Math.min(1, dt * 2.5);
      this.dist += this.skiSpeed * dt;
      this.score += this.skiSpeed * dt * 12;

      if (this.skiJump > 0 || this.skiJumpVel !== 0) {
        this.skiJump += this.skiJumpVel * dt;
        this.skiJumpVel -= 5.2 * dt;
        if (this.skiJump <= 0) {
          this.skiJump = 0;
          this.skiJumpVel = 0;
          this.shake = 2.5;
        }
      }

      if (Math.abs(this.skiVx) > 0.22 && this.skiJump < 0.05) {
        const side = this.skiVx >= 0 ? -1 : 1;
        for (let k = 0; k < 2; k++) {
          this.puffs.push({
            x: width * 0.5 + side * (45 + Math.random() * 55),
            y: height * 0.88,
            vx: side * (100 + Math.random() * 120),
            vy: -90 - Math.random() * 105,
            size: 3.5 + Math.random() * 4,
            life: 0,
            maxLife: 0.55,
            kind: 'snow',
          });
        }
      }

      // Ski collision checks — HITTING A TREE IS GAME OVER!
      for (const p of this.skiProps) {
        if (p.hit || p.kind === 'side_tree' || p.kind === 'diamond_sign') continue;
        const dz = p.z - this.dist;
        if (dz > -2.2 && dz < 2.8) {
          const lat = Math.abs(p.lane - this.skiX);
          if (p.kind === 'pillow' && lat < 0.34) {
            p.hit = true;
            this.skiJumpVel = 2.2;
            this.score += 250;
            this.popupText = 'POWDER PILLOW AIR! +250';
            this.popupTimer = 1.1;
            audio.whoosh = true;
          } else if (p.kind === 'tree' && lat < 0.21) {
            p.hit = true;
            this.crashed = true;
            this.skiSpeed = 0;
            this.shake = 18;
            this.popupText = '💥 CRASHED INTO A PINE TREE — GAME OVER!';
            this.popupTimer = 3.5;
            audio.thud = true;
            this.spawnWingShedPuffs(width, height, 34);
            break;
          } else if (p.kind === 'mogul' && lat < 0.2 && this.skiJump < 0.3) {
            p.hit = true;
            this.skiSpeed = Math.max(12, this.skiSpeed * 0.65);
            this.shake = 6;
            audio.thud = true;
          }
        }
      }

      audio.windLevel = Math.min(1, this.skiSpeed / 30);
      audio.scrapeLevel = this.skiJump > 0.05 ? 0 : Math.min(0.8, 0.16 + Math.abs(this.skiVx) * 0.5);

      if (!this.crashed) {
        if (this.stage === 'ski_wall' && this.dist >= WALL_END) {
          this.stage = 'ski_bowl';
          this.popupText = '❄️ WIDE OPEN POWDER BOWL — Carve big sweeping turns!';
          this.popupTimer = 3.2;
          audio.chime = true;
        } else if (this.stage === 'ski_bowl' && this.dist >= BOWL_END) {
          this.stage = 'ski_black';
          this.popupText = '◆ BLACK DIAMOND RUN — Dodge every pine tree (hit = Game Over)!';
          this.popupTimer = 3.5;
          audio.whoosh = true;
        } else if (this.stage === 'ski_black' && this.dist >= BLACK_END) {
          this.stage = 'lodge_skis_on';
          this.skiSpeed = 0;
          this.score += 1200;
          this.popupText = '🎿 Arrived at the Ski Lodge! Click or press Space to take your skis off!';
          this.popupTimer = 6.0;
          audio.chime = true;
        }
      }
    } else if (this.stage === 'lodge_skis_on') {
      this.skiCarve *= Math.max(0, 1 - dt * 5);
      audio.windLevel = 0.14;
      audio.fireCrackle = 0.25;
      if (input.actionKey) {
        this.stage = 'lodge_cocoa';
        this.popupText = 'Skis off! Stepping onto the warm lodge porch...';
        this.popupTimer = 2.8;
        this.score += 500;
        audio.chime = true;
      }
    } else if (this.stage === 'lodge_cocoa') {
      this.skisOffProgress = Math.min(1, this.skisOffProgress + dt * 1.15);
      if (this.skisOffProgress > 0.55) {
        this.cocoaProgress = Math.min(1, this.cocoaProgress + dt * 0.6);
      }
      audio.windLevel = 0.12;
      audio.fireCrackle = 0.45;
      if (this.cocoaProgress > 0.5 && Math.random() < dt * 7) {
        this.puffs.push({
          x: width * 0.5 + (Math.random() - 0.5) * 18,
          y: height * 0.62,
          vx: (Math.random() - 0.5) * 16,
          vy: -38 - Math.random() * 24,
          size: 4 + Math.random() * 4,
          life: 0,
          maxLife: 1.3,
          kind: 'steam',
        });
      }
    }

    const snowFwd =
      this.stage === 'flight'
        ? 1.95
        : this.stage === 'landing'
          ? 0.9 * (1 - this.landingRollout * 0.85)
          : this.stage === 'ski_wall' || this.stage === 'ski_bowl' || this.stage === 'ski_black'
            ? 0.85
            : 0.08;
    const snowFall =
      this.stage === 'flight' ? 0.1 : this.stage === 'lodge_skis_on' || this.stage === 'lodge_cocoa' ? 0.36 : 0.22;
    this.snow3d.update(dt, snowFwd, -(this.planeRoll + this.skiVx * 0.12), snowFall);

    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const pf = this.puffs[i];
      pf.life += dt;
      pf.x += pf.vx * dt;
      pf.y += pf.vy * dt;
      if (pf.kind === 'snow') pf.vy += 300 * dt;
      if (pf.life >= pf.maxLife) this.puffs.splice(i, 1);
    }

    return audio;
  }

  render(ctx: CanvasRenderingContext2D, w: number, h: number, sprites: SpriteBank): void {
    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 2 : 0;
    const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 2 : 0;

    ctx.save();
    ctx.translate(sx, sy);

    if (this.stage === 'flight' || this.stage === 'landing' || this.stage === 'step_out') {
      this.renderPlanePhase(ctx, w, h, sprites);
    } else if (this.stage === 'ski_wall' || this.stage === 'ski_bowl' || this.stage === 'ski_black') {
      this.renderSkiPhase(ctx, w, h, sprites);
    } else {
      this.renderSkiLodgeFinale(ctx, w, h, sprites);
    }

    for (const pf of this.puffs) {
      const a = Math.max(0, 1 - pf.life / pf.maxLife);
      ctx.fillStyle =
        pf.kind === 'steam' ? `rgba(255, 250, 240, ${a * 0.45})` : `rgba(248, 250, 252, ${a * 0.9})`;
      ctx.beginPath();
      ctx.arc(pf.x, pf.y, pf.size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    if (this.popupTimer > 0 && this.popupText) {
      ctx.save();
      const alpha = Math.min(1, this.popupTimer * 1.4);
      ctx.font = '700 17px Inter, sans-serif';
      const tw = ctx.measureText(this.popupText).width;
      ctx.fillStyle = this.crashed ? `rgba(153, 27, 27, ${0.88 * alpha})` : `rgba(15, 23, 42, ${0.76 * alpha})`;
      this.roundRect(ctx, w * 0.5 - tw * 0.5 - 18, h * 0.16, tw + 36, 38, 19);
      ctx.fill();
      ctx.fillStyle = `rgba(248, 250, 252, ${alpha})`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.popupText, w * 0.5, h * 0.16 + 19);
      ctx.restore();
    }
  }

  private renderPlanePhase(ctx: CanvasRenderingContext2D, w: number, h: number, sprites: SpriteBank): void {
    // Raised alpine horizon so the snowy forest valley, river, mountains & cabins fill the windshield!
    const horizonY = h * (0.37 + this.planePitch * 0.16);
    const descentRatio =
      this.stage === 'flight'
        ? Math.max(0, 1 - this.altitude / 1200) * 0.6
        : 0.6 + (1 - this.altitude / 260) * 0.4;
    const fieldTopY = horizonY + (1 - descentRatio) * h * 0.06;

    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.rotate(-this.planeRoll * 0.45);
    ctx.translate(-w * 0.5, -h * 0.5);

    // 1. Stormy Alpine Blizzard Sky
    const sky = ctx.createLinearGradient(0, -140, 0, fieldTopY + 40);
    sky.addColorStop(0, '#0a1224');
    sky.addColorStop(0.55, '#1b2d4d');
    sky.addColorStop(1, '#3b5778');
    ctx.fillStyle = sky;
    ctx.fillRect(-180, -180, w + 360, h + 360);

    // 2. Majestic Snow-Capped Mountain Range towering right across the windshield!
    const mShift = -this.planeX * 55;
    const peaks = [
      [-0.14, 0.55],
      [0.08, 0.98],
      [0.26, 0.58],
      [0.46, 0.92],
      [0.68, 0.62],
      [0.86, 1.0],
      [1.06, 0.64],
      [1.24, 0.82],
    ];
    for (let i = 0; i < peaks.length - 1; i++) {
      const [x1, h1] = peaks[i];
      const [x2, h2] = peaks[i + 1];
      const px = ((x1 + x2) * 0.5) * w + mShift;
      const py = fieldTopY - Math.max(h1, h2) * 165;
      const lx = x1 * w + mShift - 55;
      const rx = x2 * w + mShift + 55;
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(lx, fieldTopY + 10);
      ctx.lineTo(px, py);
      ctx.lineTo(px + 18, fieldTopY + 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(rx, fieldTopY + 10);
      ctx.lineTo(px + 18, fieldTopY + 10);
      ctx.closePath();
      ctx.fill();
      // Crisp bright summit snowcap
      ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + (rx - px) * 0.36, py + (fieldTopY - py) * 0.35);
      ctx.lineTo(px + 4, py + (fieldTopY - py) * 0.28);
      ctx.lineTo(px - (px - lx) * 0.25, py + (fieldTopY - py) * 0.33);
      ctx.closePath();
      ctx.fill();
    }

    // 3. Vast Snow-Covered Alpine Valley Floor + Winding Frozen River!
    const fieldGrad = ctx.createLinearGradient(0, fieldTopY, 0, h);
    fieldGrad.addColorStop(0, '#c3d5e8');
    fieldGrad.addColorStop(0.35, '#e2ebf4');
    fieldGrad.addColorStop(1, '#f8fafc');
    ctx.fillStyle = fieldGrad;
    ctx.fillRect(-180, fieldTopY, w + 360, h - fieldTopY + 200);

    const beaconCx = w * 0.5 - this.planeX * w * 0.34;
    // Winding icy alpine river glinting through the snowy forest
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(beaconCx - w * 0.22, fieldTopY + 6);
    ctx.quadraticCurveTo(beaconCx - w * 0.08, fieldTopY + (h - fieldTopY) * 0.36, beaconCx - w * 0.24, h * 0.82);
    ctx.stroke();

    // Cleared bright snow-meadow landing corridor between the forests
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.beginPath();
    ctx.moveTo(beaconCx - 22, fieldTopY);
    ctx.lineTo(beaconCx + 22, fieldTopY);
    ctx.lineTo(beaconCx + w * 0.24, h * 0.86);
    ctx.lineTo(beaconCx - w * 0.24, h * 0.86);
    ctx.closePath();
    ctx.fill();

    // 4. Scrolling 3D Ground Pine Trees, Alpine Rocks & Cozy Cabins right across the windshield!
    const pineImg = sprites.get('prop_pine');
    const viewDepth = 115;
    const altScale = 0.58 + descentRatio * 0.62;
    const visGround = this.groundFeatures
      .filter((f) => f.z > this.dist + 2 && f.z < this.dist + viewDepth)
      .sort((a, b) => b.z - a.z);

    for (const f of visGround) {
      const zRel = f.z - this.dist;
      const persp = (1 / (0.14 + zRel * 0.042)) * altScale;
      const gy = fieldTopY + (h * 0.84 - fieldTopY) * (1 / (1 + zRel * 0.085));
      const gx = beaconCx + f.lane * persp * 95;

      if (f.kind === 'pine') {
        const th = persp * 74 * f.scale;
        if (pineImg) {
          const tw = th * (pineImg.naturalWidth / Math.max(1, pineImg.naturalHeight));
          ctx.drawImage(pineImg, gx - tw * 0.5, gy - th + 3, tw, th);
        }
      } else if (f.kind === 'rock') {
        const r = persp * 18 * f.scale;
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.moveTo(gx - r, gy);
        ctx.lineTo(gx - r * 0.3, gy - r * 0.9);
        ctx.lineTo(gx + r * 0.5, gy - r * 0.7);
        ctx.lineTo(gx + r, gy);
        ctx.closePath();
        ctx.fill();
      } else if (f.kind === 'cabin') {
        const cw = persp * 42;
        const ch = persp * 28;
        ctx.fillStyle = '#5c3a21';
        ctx.fillRect(gx - cw * 0.5, gy - ch, cw, ch);
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(gx - cw * 0.62, gy - ch);
        ctx.lineTo(gx, gy - ch * 1.65);
        ctx.lineTo(gx + cw * 0.62, gy - ch);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.fillRect(gx - cw * 0.18, gy - ch * 0.62, cw * 0.36, ch * 0.36);
      }
    }

    // 5. Glowing Landing Meadow Runway Beacons
    for (let i = 0; i < 6; i++) {
      const t = (i + ((this.dist * 0.15) % 1)) / 6;
      const by = fieldTopY + t * t * (h * 0.8 - fieldTopY);
      const spread = 22 + t * t * 210;
      const br = 2.2 + t * 5;
      ctx.fillStyle = `rgba(251, 191, 36, ${0.42 + t * 0.58})`;
      ctx.beginPath();
      ctx.arc(beaconCx - spread, by, br, 0, Math.PI * 2);
      ctx.arc(beaconCx + spread, by, br, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // 6. Heavy 3D Snow Rushing Straight At The Windshield!
    this.snow3d.render(
      ctx,
      w,
      h,
      horizonY,
      this.stage === 'flight' ? 1.55 : Math.max(0.15, (1 - this.landingRollout) * 0.95),
      0
    );

    // 7. Barely-Visible Blurred Spinning Propeller!
    ctx.save();
    const propCx = w * 0.5;
    const propCy = h * 0.62;
    const propR = Math.min(w, h) * 0.29;
    const propAlpha = this.propSpeed > 8 ? 0.11 : 0.24;
    ctx.strokeStyle = `rgba(203, 213, 225, ${propAlpha * 0.7})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(propCx, propCy, propR, 0, Math.PI * 2);
    ctx.stroke();

    for (let b = 0; b < 3; b++) {
      const ang = this.propAngle + (b * Math.PI * 2) / 3;
      ctx.save();
      ctx.translate(propCx, propCy);
      ctx.rotate(ang);
      const bladeGrad = ctx.createLinearGradient(0, 0, 0, -propR);
      bladeGrad.addColorStop(0, `rgba(148, 163, 184, ${propAlpha * 1.4})`);
      bladeGrad.addColorStop(0.85, `rgba(226, 232, 240, ${propAlpha})`);
      bladeGrad.addColorStop(1, `rgba(248, 250, 252, ${propAlpha * 1.6})`);
      ctx.fillStyle = bladeGrad;
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.quadraticCurveTo(-13, -propR * 0.55, -4, -propR);
      ctx.lineTo(4, -propR);
      ctx.quadraticCurveTo(13, -propR * 0.55, 6, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 8. Left & Right Wings with Accumulating Snow + Cockpit Overlay
    this.drawWingWithSnow(ctx, w, h, true, this.leftWingSnow);
    this.drawWingWithSnow(ctx, w, h, false, this.rightWingSnow);
    this.drawCockpitOverlay(ctx, w, h);

    if (this.stage === 'step_out') {
      const fade = Math.sin(this.stepOutProgress * Math.PI);
      ctx.fillStyle = `rgba(241, 245, 249, ${fade * 0.78})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  private drawWingWithSnow(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    isLeft: boolean,
    snowAmount: number
  ): void {
    ctx.save();
    const wingY = h * 0.62;
    const innerX = isLeft ? w * 0.24 : w * 0.76;
    const outerX = isLeft ? -10 : w + 10;
    const outerY = h * 0.56 - (isLeft ? -this.planeRoll : this.planeRoll) * 35;

    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.moveTo(innerX, wingY + 18);
    ctx.lineTo(outerX, outerY + 14);
    ctx.lineTo(outerX, outerY);
    ctx.lineTo(innerX, wingY - 2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(innerX, wingY + 88);
    ctx.lineTo(isLeft ? w * 0.1 : w * 0.9, outerY + 12);
    ctx.stroke();

    if (snowAmount > 0.02) {
      const thick = 6 + snowAmount * 28;
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(innerX, wingY - 1);
      ctx.quadraticCurveTo((innerX + outerX) * 0.5, (wingY + outerY) * 0.5 - thick * 1.15, outerX, outerY - thick * 0.7);
      ctx.lineTo(outerX, outerY + 2);
      ctx.lineTo(innerX, wingY + 2);
      ctx.closePath();
      ctx.fill();

      if (snowAmount > 0.45) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(innerX, wingY - 2);
        ctx.quadraticCurveTo((innerX + outerX) * 0.5, (wingY + outerY) * 0.5 - thick * 1.15, outerX, outerY - thick * 0.7);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawCockpitOverlay(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.save();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(w * 0.22, h * 0.76);
    ctx.lineTo(w * 0.14, 0);
    ctx.moveTo(w * 0.78, h * 0.76);
    ctx.lineTo(w * 0.86, 0);
    ctx.moveTo(w * 0.5, h * 0.72);
    ctx.lineTo(w * 0.5, 0);
    ctx.stroke();

    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.8, w * 0.25, h * 0.14, 0, Math.PI, 0, false);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.77);
    ctx.quadraticCurveTo(w * 0.5, h * 0.69, w, h * 0.77);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const gy = h * 0.87;
    const drawGauge = (gx: number, label: string, val: string, color: string) => {
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(gx, gy, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 9px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(label, gx, gy - 11);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 13px JetBrains Mono, monospace';
      ctx.fillText(val, gx, gy + 8);
    };

    const avgSnowPct = Math.round(((this.leftWingSnow + this.rightWingSnow) * 0.5) * 100);
    drawGauge(w * 0.36, 'ALT FT', `${Math.round(this.altitude)}`, '#38bdf8');
    drawGauge(
      w * 0.5,
      'WING ICE',
      `${avgSnowPct}%`,
      avgSnowPct > 55 ? '#ef4444' : avgSnowPct > 30 ? '#f59e0b' : '#34d399'
    );
    drawGauge(w * 0.64, this.stage === 'landing' ? 'GLIDE' : 'PROP', this.stage === 'landing' ? 'SOFT' : '94%', '#fbbf24');
    ctx.restore();
  }

  private renderSkiPhase(ctx: CanvasRenderingContext2D, w: number, h: number, sprites: SpriteBank): void {
    const horizonY =
      this.stage === 'ski_wall'
        ? h * 0.24 + this.skiJump * h * 0.08
        : this.stage === 'ski_bowl'
          ? h * 0.35 + this.skiJump * h * 0.09
          : h * 0.31 + this.skiJump * h * 0.08;

    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.rotate(-this.skiCarve * 0.35);
    ctx.translate(-w * 0.5, -h * 0.5);

    const sky = ctx.createLinearGradient(0, -100, 0, horizonY + 30);
    sky.addColorStop(0, '#0f172a');
    sky.addColorStop(0.6, '#1e3a5f');
    sky.addColorStop(1, '#475569');
    ctx.fillStyle = sky;
    ctx.fillRect(-160, -160, w + 320, horizonY + 200);

    const slopeGrad = ctx.createLinearGradient(0, horizonY, 0, h + 120);
    slopeGrad.addColorStop(0, this.stage === 'ski_wall' ? '#dbeafe' : '#e2e8f0');
    slopeGrad.addColorStop(0.5, '#f1f5f9');
    slopeGrad.addColorStop(1, '#ffffff');
    ctx.fillStyle = slopeGrad;
    ctx.fillRect(-160, horizonY, w + 320, h - horizonY + 180);

    const slices = 38;
    const viewDepth = 90;
    for (let s = slices; s >= 1; s--) {
      const t = s / slices;
      const zRel = t * t * viewDepth;
      const worldZ = this.dist + zRel;
      const persp = 1 / (0.14 + zRel * 0.052);
      const y = horizonY + (h - horizonY) * (1 / (1 + zRel * 0.11));
      const nextZ = ((s - 1) / slices) ** 2 * viewDepth;
      const nextY = horizonY + (h - horizonY) * (1 / (1 + nextZ * 0.11));
      const stripe = Math.floor(worldZ / 7) % 2 === 0;

      if (this.stage === 'ski_wall') {
        const cx = w * 0.5 - this.skiX * persp * 65;
        const halfW = persp * 74;
        ctx.fillStyle = stripe ? '#1e293b' : '#334155';
        ctx.fillRect(-160, y, cx - halfW + 160, Math.max(2, nextY - y + 2));
        ctx.fillRect(cx + halfW, y, w + 160 - (cx + halfW), Math.max(2, nextY - y + 2));
      } else if (this.stage === 'ski_bowl') {
        ctx.strokeStyle = stripe ? 'rgba(148, 163, 184, 0.24)' : 'rgba(186, 230, 253, 0.28)';
        ctx.lineWidth = Math.max(1.5, persp * 0.6);
        ctx.beginPath();
        ctx.moveTo(-140, y - persp * 12);
        ctx.quadraticCurveTo(w * 0.5 - this.skiX * persp * 40, y + persp * 10, w + 140, y - persp * 12);
        ctx.stroke();
      } else {
        if (stripe) {
          ctx.fillStyle = 'rgba(203, 213, 225, 0.28)';
          ctx.fillRect(-160, y, w + 320, Math.max(2, nextY - y + 1));
        }
      }
    }

    const pineImg = sprites.get('prop_pine');
    const visible = this.skiProps
      .filter((p) => !p.hit && p.z > this.dist + 1.5 && p.z < this.dist + viewDepth)
      .sort((a, b) => b.z - a.z);

    for (const p of visible) {
      const zRel = p.z - this.dist;
      const persp = 1 / (0.14 + zRel * 0.052);
      const y = horizonY + (h - horizonY) * (1 / (1 + zRel * 0.11));
      const sx = w * 0.5 + (p.lane - this.skiX) * persp * 86;

      if (p.kind === 'pillow' || p.kind === 'mogul') {
        const rw = persp * (p.kind === 'pillow' ? 28 : 20) * p.scale;
        const rh = persp * (p.kind === 'pillow' ? 11 : 12) * p.scale;
        ctx.fillStyle = p.kind === 'pillow' ? '#ffffff' : '#cbd5e1';
        ctx.beginPath();
        ctx.ellipse(sx, y, rw, rh, 0, Math.PI, 0, false);
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (p.kind === 'diamond_sign') {
        const sh = persp * 34;
        ctx.fillStyle = '#475569';
        ctx.fillRect(sx - 2, y - sh, 4, sh);
        const sw = sh * 0.65;
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(sx - sw * 0.5, y - sh - sw * 0.65, sw, sw * 0.72);
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.moveTo(sx, y - sh - sw * 0.54);
        ctx.lineTo(sx + sw * 0.24, y - sh - sw * 0.29);
        ctx.lineTo(sx, y - sh - sw * 0.04);
        ctx.lineTo(sx - sw * 0.24, y - sh - sw * 0.29);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'tree' || p.kind === 'side_tree') {
        const th = persp * (p.kind === 'side_tree' ? 108 : 90) * p.scale;
        if (pineImg) {
          const tw = th * (pineImg.naturalWidth / Math.max(1, pineImg.naturalHeight));
          ctx.drawImage(pineImg, sx - tw * 0.5, y - th + 4, tw, th);
        }
      }
    }

    if (this.stage === 'ski_black' && this.dist > BOWL_END + 60) {
      const approach = (this.dist - (BOWL_END + 60)) / (BLACK_END - (BOWL_END + 60));
      this.drawAlpineLodge(ctx, w * 0.5 - this.skiX * 90, horizonY + approach * (h - horizonY) * 0.42, 0.22 + approach * 0.62);
    }

    ctx.restore();

    this.drawFirstPersonSkis(ctx, w, h, 0);
    this.snow3d.render(ctx, w, h, horizonY, this.crashed ? 0 : 0.72, 0);
  }

  private renderSkiLodgeFinale(ctx: CanvasRenderingContext2D, w: number, h: number, sprites: SpriteBank): void {
    const horizonY = h * 0.36;

    const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 40);
    sky.addColorStop(0, '#0f172a');
    sky.addColorStop(0.65, '#1e293b');
    sky.addColorStop(1, '#334155');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizonY + 40);

    const snowGround = ctx.createLinearGradient(0, horizonY, 0, h);
    snowGround.addColorStop(0, '#cbd5e1');
    snowGround.addColorStop(0.45, '#e2e8f0');
    snowGround.addColorStop(1, '#f8fafc');
    ctx.fillStyle = snowGround;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // Framing pine trees around the Alpine Ski Lodge
    const pineImg = sprites.get('prop_pine');
    if (pineImg) {
      const aspect = pineImg.naturalWidth / Math.max(1, pineImg.naturalHeight);
      const positions = [
        [w * 0.12, h * 0.66, 220],
        [w * 0.24, h * 0.63, 185],
        [w * 0.76, h * 0.63, 190],
        [w * 0.88, h * 0.66, 225],
      ];
      for (const [px, py, ph] of positions) {
        const pw = ph * aspect;
        ctx.drawImage(pineImg, px - pw * 0.5, py - ph, pw, ph);
      }
    }

    this.drawAlpineLodge(ctx, w * 0.5, h * 0.68, 1.05);

    if (this.stage === 'lodge_skis_on' || this.skisOffProgress < 0.98) {
      this.drawFirstPersonSkis(ctx, w, h, this.skisOffProgress);
    }

    if (this.stage === 'lodge_cocoa' && this.cocoaProgress > 0.02) {
      const p = this.cocoaProgress;
      const girlImg = sprites.get('bonus_cocoa_girl');
      const gx = w * 0.5;
      const gy = h * (0.7 + p * 0.14);
      const gh = h * (0.28 + p * 0.24);

      ctx.save();
      ctx.globalAlpha = Math.min(1, p * 2.2);

      const glow = ctx.createRadialGradient(gx, gy - gh * 0.45, 10, gx, gy - gh * 0.45, gh * 0.72);
      glow.addColorStop(0, 'rgba(251, 191, 36, 0.36)');
      glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(gx, gy - gh * 0.45, gh * 0.72, 0, Math.PI * 2);
      ctx.fill();

      if (girlImg) {
        const gw = gh * (girlImg.naturalWidth / Math.max(1, girlImg.naturalHeight));
        ctx.drawImage(girlImg, gx - gw * 0.5, gy - gh, gw, gh);
      }

      if (p > 0.72) {
        const ba = Math.min(1, (p - 0.72) * 3.6);
        ctx.globalAlpha = ba;
        const msg = '☕ "What an incredible flight & ski run! Fresh hot cocoa just for you!"';
        ctx.font = '600 15px Inter, sans-serif';
        const mw = ctx.measureText(msg).width;
        const bx = gx - mw * 0.5 - 16;
        const by = gy - gh - 46;
        ctx.fillStyle = 'rgba(255, 251, 235, 0.96)';
        this.roundRect(ctx, bx, by, mw + 32, 38, 16);
        ctx.fill();
        ctx.fillStyle = '#1e293b';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(msg, gx, by + 19);
      }

      ctx.restore();
    }

    this.snow3d.render(ctx, w, h, horizonY, 0, 0.55);
  }

  private drawAlpineLodge(ctx: CanvasRenderingContext2D, cx: number, baseY: number, scale: number): void {
    ctx.save();
    ctx.translate(cx, baseY);
    ctx.scale(scale, scale);

    const glow = ctx.createRadialGradient(0, -70, 20, 0, -70, 290);
    glow.addColorStop(0, 'rgba(251, 191, 36, 0.35)');
    glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -70, 290, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#475569';
    ctx.fillRect(92, -235, 34, 85);

    ctx.fillStyle = '#5c3a21';
    this.roundRect(ctx, -185, -135, 370, 135, 6);
    ctx.fill();

    ctx.fillStyle = '#3b2414';
    ctx.beginPath();
    ctx.moveTo(-215, -130);
    ctx.lineTo(0, -245);
    ctx.lineTo(215, -130);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-218, -132);
    ctx.lineTo(0, -252);
    ctx.lineTo(218, -132);
    ctx.lineTo(202, -120);
    ctx.lineTo(0, -228);
    ctx.lineTo(-202, -120);
    ctx.closePath();
    ctx.fill();

    const drawWin = (wx: number, wy: number, ww: number, wh: number) => {
      ctx.fillStyle = '#fde047';
      this.roundRect(ctx, wx, wy, ww, wh, 5);
      ctx.fill();
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(wx + ww * 0.5, wy);
      ctx.lineTo(wx + ww * 0.5, wy + wh);
      ctx.moveTo(wx, wy + wh * 0.5);
      ctx.lineTo(wx + ww, wy + wh * 0.5);
      ctx.stroke();
    };
    drawWin(-150, -96, 72, 54);
    drawWin(78, -96, 72, 54);
    drawWin(-34, -188, 68, 44);

    ctx.fillStyle = '#78350f';
    this.roundRect(ctx, -32, -98, 64, 98, 6);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-20, -82, 16, 26);
    ctx.fillRect(4, -82, 16, 26);

    ctx.fillStyle = '#1e293b';
    this.roundRect(ctx, -64, -128, 128, 22, 5);
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.font = '700 11px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ALPINE SKI LODGE', 0, -117);

    ctx.fillStyle = '#451a03';
    ctx.fillRect(-195, -4, 390, 14);
    ctx.restore();
  }

  private drawFirstPersonSkis(ctx: CanvasRenderingContext2D, w: number, h: number, unclipProgress: number): void {
    ctx.save();
    const slideY = unclipProgress * 190;
    const spreadOut = unclipProgress * 140;
    const angle = this.skiCarve * 0.65;
    const bob = Math.sin(this.time * 16) * (this.skiSpeed > 2 ? 2.5 : 0);

    const drawOneSki = (offsetX: number) => {
      ctx.save();
      ctx.translate(w * 0.5 + offsetX, h + 18 + bob + slideY);
      ctx.rotate(angle + (offsetX < 0 ? -unclipProgress * 0.45 : unclipProgress * 0.45));

      const skiGrad = ctx.createLinearGradient(0, -170, 0, 0);
      skiGrad.addColorStop(0, '#0ea5e9');
      skiGrad.addColorStop(0.55, '#0284c7');
      skiGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = skiGrad;
      ctx.beginPath();
      ctx.moveTo(-16, 10);
      ctx.lineTo(-14, -135);
      ctx.quadraticCurveTo(0, -172, 14, -135);
      ctx.lineTo(16, 10);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-3.5, -144, 7, 132);
      ctx.restore();
    };

    drawOneSki(-68 - spreadOut);
    drawOneSki(68 + spreadOut);
    ctx.restore();
  }

  getHudInfo(): BonusHudInfo {
    const pct = Math.min(100, Math.round((this.dist / BLACK_END) * 100));

    if (this.crashed) {
      return {
        title: 'FINAL BONUS — Blizzard Flight & Alpine Descent',
        phaseLabel: '💥 Tree Collision!',
        progressPct: pct,
        score: Math.round(this.score),
        speedLabel: '0 mph',
        hint: 'Game Over — Hit Replay to try again!',
        finished: true,
        failed: true,
        finishTitle: '💥 Game Over — Ski Wipeout!',
        finishSubtitle: 'You collided with a snowy pine tree on the Black Diamond descent! Hit Replay to carve cleanly down to the Ski Lodge.',
        nextActionLabel: 'Return to Snowdrift',
      };
    }

    const phaseMap: Record<FinaleStage, string> = {
      flight: '✈️ Blizzard Bush-Plane Flight',
      landing: '🛬 Soft Snow Glide Landing',
      step_out: '🎿 Summit Ridge Drop-In',
      ski_wall: '🏔 Vertical Wall Couloir',
      ski_bowl: '❄️ Deep Powder Bowl',
      ski_black: '◆ Black Diamond Run',
      lodge_skis_on: '🏠 Ski Lodge — Take Skis Off!',
      lodge_cocoa: '☕ Warm Hot Cocoa at the Lodge',
    };

    const hintMap: Record<FinaleStage, string> = {
      flight: 'Swipe wings or press Space/Click to shed wing snow • Steer with Mouse or A/D',
      landing: 'Gently lift nose (Mouse Y / W) for a soft snow landing!',
      step_out: 'Stepping out onto the snowy ridge...',
      ski_wall: 'Carve with Mouse or A/D • Click/Space to jump-turn!',
      ski_bowl: 'Hit white powder pillows for air!',
      ski_black: 'Watch out — hitting a pine tree is Game Over!',
      lodge_skis_on: 'Click anywhere or press Space to take your skis off!',
      lodge_cocoa: 'Enjoy your steaming hot cocoa while the snow falls!',
    };

    const speedLabel =
      this.stage === 'flight'
        ? `${Math.round(92 - (this.leftWingSnow + this.rightWingSnow) * 18)} kts`
        : this.stage === 'landing'
          ? `${Math.round(Math.max(0, 65 * (1 - this.landingRollout)))} kts`
          : this.stage === 'lodge_skis_on' || this.stage === 'lodge_cocoa'
            ? '0 mph'
            : `${Math.round(this.skiSpeed * 1.65)} mph`;

    return {
      title: 'FINAL BONUS — Blizzard Flight & Alpine Descent',
      phaseLabel: phaseMap[this.stage],
      progressPct: this.stage === 'lodge_cocoa' ? 100 : pct,
      score: Math.round(this.score),
      speedLabel,
      hint: hintMap[this.stage],
      finished: this.stage === 'lodge_cocoa' && this.cocoaProgress >= 0.92,
      failed: false,
      finishTitle: '☕ Grand Alpine Finale Complete!',
      finishSubtitle: `You cleared wing snow through the blizzard, nailed a soft powder landing, carved the vertical wall, bowl & black diamond, and earned fresh hot cocoa at the Ski Lodge with ${Math.round(this.score).toLocaleString()} points!`,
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
