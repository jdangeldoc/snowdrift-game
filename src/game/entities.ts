import type {
  AmbientVehicle,
  AvalancheBall,
  BuriedTreasure,
  CocoaFlare,
  HazardProjectile,
  LevelDef,
  MagicSnowball,
  MonsterEntity,
  MonsterKind,
  PlowTruckState,
  PointerState,
  PortalKind,
  RcPlowState,
  SecretCaveState,
  SnowmanState,
  SnownadoState,
  SweeperHelperState,
  ToolId,
  TreasureKind,
} from './types';
import type { SnowWorld } from './snow';

export const MAX_RC_PLOWS_PER_LEVEL = 3;

export interface EntityStepEvents {
  rcSnowRemoved: number;
  truckSnowRemoved: number;
  helperSnowRemoved: number;
  avalancheSnowRemoved: number;
  flareSnowRemoved: number;
  avalancheKills: Array<{ x: number; y: number }>;
  treasuresCollected: Array<{ x: number; y: number; kind: TreasureKind }>;
  snowmanAssistPos: { x: number; y: number } | null;
  ambientBonus: number;
  yetiStomp: boolean;
  smallMonsterHit: string | null;
  largeMonsterKill: string | null;
  snownadoKill: boolean;
  snownadoSpawned: boolean;
  snownadoJerked: boolean;
  magicSnowballHit: boolean;
  secretCaveEntered: boolean;
  secretPortalEntered: PortalKind | null;
  snowmanSecretPos: { x: number; y: number } | null;
}

export class EntityManager {
  snowmen: SnowmanState[] = [];
  rcPlows: RcPlowState[] = [];
  rcPlowsRemaining = MAX_RC_PLOWS_PER_LEVEL;

  plowTruck: PlowTruckState = {
    active: false,
    x: -240,
    y: 0,
    vx: 410,
    ledgeIndex: 0,
    headlightFlicker: 0,
  };
  ambientVehicle: AmbientVehicle | null = null;
  monsters: MonsterEntity[] = [];
  projectiles: HazardProjectile[] = [];
  avalanches: AvalancheBall[] = [];
  treasures: BuriedTreasure[] = [];
  flares: CocoaFlare[] = [];

  magicSnowball: MagicSnowball = {
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    spinAngle: 0,
    radius: 22,
    life: 0,
    maxLife: 10,
    curlPhase: 0,
    trail: [],
  };

  snownado: SnownadoState = {
    active: false,
    x: 0,
    y: -120,
    targetX: 0,
    targetY: 0,
    pathOrder: [],
    pathStep: 0,
    sweepDir: 1,
    phase: 'entering',
    radius: 34,
    height: 155,
    spinPhase: 0,
    jerkTimer: 1.2,
    jerkBurstTimer: 0,
    jerkVx: 0,
    jerkVy: 0,
    leanX: 0,
  };

  helper: SweeperHelperState = {
    mode: 'hidden',
    bellX: 0,
    bellY: 0,
    bellTimer: 0,
    x: 0,
    y: 0,
    ledgeIndex: 0,
    dir: 1,
    life: 0,
    maxLife: 14,
    animPhase: 0,
  };

  secretCave: SecretCaveState = {
    visible: false,
    kind: 'cave',
    x: 0,
    y: 0,
    radius: 44,
    sweepProgress: 0,
    entered: false,
    pulsePhase: 0,
  };

  private nextId = 1;
  private gremlinTimer = 3;
  private wraithTimer = 6;
  private yetiTimer = 14;
  private elementalTimer = 12;
  private ambientTimer = 8;
  private snowballSpawnTimer = 5;
  private snownadoSpawnTimer = 10;
  private helperSpawnTimer = 8;
  private caveSpawnTimer = 10;
  private treasureSpawnTimer = 7;
  private snowmanCheers = 0;
  private snowmanSecretGiven = false;

  resetForLevel(level: LevelDef, world: SnowWorld): void {
    this.snowmen = [];
    this.rcPlows = [];
    this.rcPlowsRemaining = MAX_RC_PLOWS_PER_LEVEL;
    this.monsters = [];
    this.projectiles = [];
    this.avalanches = [];
    this.treasures = [];
    this.flares = [];
    this.plowTruck.active = false;
    this.ambientVehicle = null;
    this.magicSnowball.active = false;
    this.magicSnowball.trail = [];
    this.snownado.active = false;
    this.helper.mode = 'hidden';
    this.secretCave.visible = false;
    this.secretCave.kind =
      level.id >= 6 && level.id <= 8
        ? 'icebreaker'
        : level.id >= 9 && level.id <= 11
          ? 'siege'
          : 'cave';
    this.secretCave.sweepProgress = 0;
    this.secretCave.entered = false;
    this.snowmanCheers = 0;
    this.snowmanSecretGiven = false;

    this.gremlinTimer = level.monsters.gremlinInterval ? Math.min(3.5, level.monsters.gremlinInterval * 0.5) : 999;
    this.wraithTimer = level.monsters.wraithInterval ? Math.min(6.0, level.monsters.wraithInterval * 0.6) : 999;
    this.yetiTimer = level.monsters.yetiInterval ? Math.min(9.5, level.monsters.yetiInterval * 0.55) : 999;
    this.elementalTimer = level.monsters.elementalInterval
      ? Math.min(8.5, level.monsters.elementalInterval * 0.55)
      : 999;
    this.ambientTimer = 7;

    // Last 4+ levels: Crazy Slow-Mo Snowball & Clickable Sweeper Helper!
    // Calm interval-snow shaving levels (Level 17 Deep Violet Drift) stay peaceful & hazard-free!
    const isLate = level.id >= 5 && !level.intervalSnow;
    this.snowballSpawnTimer = isLate ? 4.8 : 9999;
    this.snownadoSpawnTimer = isLate ? 9.0 : level.id === 4 ? 15.0 : 9999;
    this.helperSpawnTimer = isLate ? 6.5 : 9999;
    this.caveSpawnTimer = level.id >= 3 && !level.intervalSnow ? (isLate ? 8.0 : 11.5) : 9999;
    this.treasureSpawnTimer = 6.5;

    world.ledges.forEach((ledge, idx) => {
      if (ledge.config.snowmanX !== undefined) {
        const sx = ledge.x + ledge.width * ledge.config.snowmanX;
        this.snowmen.push({
          ledgeIndex: idx,
          x: sx,
          y: world.getBaseYAtX(ledge, sx),
          wobble: 0,
          wobbleVel: 0,
          happyTimer: 0,
          buriedRatio: 0,
          scarfWave: 0,
          hasShades: false,
          throwCooldown: 2,
        });
      }
    });
  }

  repositionForResize(world: SnowWorld): void {
    for (const s of this.snowmen) {
      const ledge = world.ledges[s.ledgeIndex];
      if (!ledge) continue;
      s.x = ledge.x + ledge.width * (ledge.config.snowmanX ?? 0.78);
      s.y = world.getBaseYAtX(ledge, s.x);
    }
    if (this.plowTruck.active) {
      const ledge = world.ledges[this.plowTruck.ledgeIndex];
      if (ledge) this.plowTruck.y = ledge.y;
    }
    if (this.secretCave.visible && world.ledges.length > 0) {
      const bot = this.getLowestLedge(world);
      this.secretCave.x = this.getCaveAnchorX(bot);
      this.secretCave.y = world.getBaseYAtX(bot, this.secretCave.x);
    }
  }

  private getCaveAnchorX(bot: { x: number; width: number; config: { snowmanX?: number } }): number {
    const pad = Math.min(bot.width * 0.14, 102);
    // Avoid overlapping a snowman placed near the left edge (e.g. Level 7 Mountain Depot)
    if (bot.config.snowmanX !== undefined && bot.config.snowmanX < 0.35) {
      return bot.x + bot.width - pad;
    }
    return bot.x + pad;
  }

  clearHazardsForDawn(): void {
    this.monsters = [];
    this.projectiles = [];
    this.snownado.active = false;
  }

  private getLowestLedge(world: SnowWorld) {
    let lowest = world.ledges[0];
    for (const l of world.ledges) {
      if (l.y > lowest.y) lowest = l;
    }
    return lowest;
  }

  /** Called on pointerdown — checks if player clicked the glowing Helper Bell! */
  tryActivateHelper(x: number, y: number, world: SnowWorld, durationSec = 15): boolean {
    if (this.helper.mode !== 'bell') return false;
    const dist = Math.hypot(x - this.helper.bellX, y - this.helper.bellY);
    if (dist > 58) return false;

    this.helper.mode = 'active';
    this.helper.life = durationSec;
    this.helper.maxLife = durationSec;
    this.helper.ledgeIndex = 0;
    const ledge = world.ledges[0];
    this.helper.x = ledge ? ledge.x + ledge.width * 0.5 : x;
    this.helper.y = ledge ? world.getBaseYAtX(ledge, this.helper.x) : y;
    this.helper.dir = 1;
    this.helper.animPhase = 0;

    for (let k = 0; k < 16; k++) {
      world.spawnParticle(
        this.helper.bellX,
        this.helper.bellY,
        (Math.random() - 0.5) * 180,
        -60 - Math.random() * 120,
        3.2,
        'warmth',
        0.75,
        0,
        0.1
      );
    }
    return true;
  }

  deployRcPlow(x: number, y: number, world: SnowWorld): 'deployed' | 'empty' | 'miss' {
    if (this.rcPlowsRemaining <= 0) return 'empty';
    if (world.ledges.length === 0) return 'miss';

    let bestIdx = 0;
    let bestScore = Infinity;
    world.ledges.forEach((ledge, idx) => {
      const clampedX = Math.max(ledge.x, Math.min(ledge.x + ledge.width, x));
      const baseY = world.getBaseYAtX(ledge, clampedX);
      const dist = Math.hypot(x - clampedX, (y - baseY) * 1.15);
      if (dist < bestScore) {
        bestScore = dist;
        bestIdx = idx;
      }
    });

    if (bestScore > 260) return 'miss';

    const ledge = world.ledges[bestIdx];
    const clampedX = Math.max(ledge.x + 24, Math.min(ledge.x + ledge.width - 24, x));
    this.rcPlows.push({
      id: this.nextId++,
      ledgeIndex: bestIdx,
      x: clampedX,
      dir: Math.random() < 0.5 ? 1 : -1,
      speed: 155,
      life: 20,
      maxLife: 20,
      beaconPhase: 0,
    });
    this.rcPlowsRemaining--;
    return 'deployed';
  }

  /** Launch a Controlled Roof Avalanche snowball off an elevated roof edge! */
  launchAvalanche(x: number, y: number, dir: 1 | -1): void {
    this.avalanches.push({
      id: this.nextId++,
      x,
      y: y - 14,
      vx: dir * 230,
      vy: -85,
      radius: 24,
      spin: 0,
      groundedLedge: -1,
      life: 0,
    });
  }

  /** Drop a glowing Hot Cocoa Flare warmth bubble onto the heaviest snow-burdened roof! */
  deployCocoaFlare(world: SnowWorld): { x: number; y: number } | null {
    if (world.ledges.length === 0) return null;
    let bestLedgeIdx = 0;
    let bestCol = 0;
    let bestDepth = -1;
    world.ledges.forEach((ledge, idx) => {
      for (let c = 2; c < ledge.cols - 2; c += 2) {
        const d = world.getTotalDepth(ledge, c);
        if (d > bestDepth) {
          bestDepth = d;
          bestLedgeIdx = idx;
          bestCol = c;
        }
      }
    });
    const ledge = world.ledges[bestLedgeIdx];
    const fx = ledge.x + (bestCol + 0.5) * ledge.colWidth;
    const fy = world.getBaseYAtX(ledge, fx);
    this.flares.push({
      id: this.nextId++,
      ledgeIndex: bestLedgeIdx,
      x: fx,
      y: fy,
      radius: 140,
      life: 6.5,
      maxLife: 6.5,
    });
    for (let k = 0; k < 20; k++) {
      world.spawnParticle(
        fx + (Math.random() - 0.5) * 32,
        fy - 12,
        (Math.random() - 0.5) * 110,
        -60 - Math.random() * 90,
        3.5,
        'warmth',
        0.9,
        0,
        0.15
      );
    }
    return { x: fx, y: fy };
  }

  summonPlowTruck(world: SnowWorld): boolean {
    if (this.plowTruck.active || world.ledges.length === 0) return false;
    let lowestIdx = 0;
    for (let i = 1; i < world.ledges.length; i++) {
      if (world.ledges[i].y > world.ledges[lowestIdx].y) lowestIdx = i;
    }
    const ledge = world.ledges[lowestIdx];
    this.plowTruck = {
      active: true,
      x: -220,
      y: ledge.y,
      vx: 430,
      ledgeIndex: lowestIdx,
      headlightFlicker: 0,
    };
    return true;
  }

  private spawnSnownado(world: SnowWorld): void {
    if (world.ledges.length === 0) return;
    // Order ledges strictly from highest roof (smallest Y) down to lowest bottom ledge!
    const order = world.ledges
      .map((l, idx) => ({ idx, y: l.y }))
      .sort((a, b) => a.y - b.y)
      .map((item) => item.idx);

    const first = world.ledges[order[0]];
    this.snownado = {
      active: true,
      x: first.x + 12,
      y: -40,
      targetX: first.x + 12,
      targetY: world.getBaseYAtX(first, first.x + 12),
      pathOrder: order,
      pathStep: 0,
      sweepDir: 1,
      phase: 'entering',
      radius: 32,
      height: 150,
      spinPhase: 0,
      jerkTimer: 0.9 + Math.random() * 0.7,
      jerkBurstTimer: 0,
      jerkVx: 0,
      jerkVy: 0,
      leanX: 0,
    };
  }

  private spawnMagicSnowball(world: SnowWorld): void {
    const fromLeft = Math.random() < 0.5;
    const y = world.height * (0.22 + Math.random() * 0.44);
    this.magicSnowball = {
      active: true,
      x: fromLeft ? 28 : world.width - 28,
      y,
      vx: (fromLeft ? 1 : -1) * (540 + Math.random() * 190),
      vy: (Math.random() - 0.5) * 420,
      spinAngle: 0,
      radius: 22,
      life: 0,
      maxLife: 9.5,
      curlPhase: Math.random() * Math.PI * 2,
      trail: [],
    };
  }

  update(
    dt: number,
    level: LevelDef,
    world: SnowWorld,
    windX: number,
    pointer: PointerState,
    activeTool: ToolId,
    zenMode: boolean,
    playerInvuln: boolean,
    monsterSlowScale: number
  ): EntityStepEvents {
    const events: EntityStepEvents = {
      rcSnowRemoved: 0,
      truckSnowRemoved: 0,
      helperSnowRemoved: 0,
      avalancheSnowRemoved: 0,
      flareSnowRemoved: 0,
      avalancheKills: [],
      treasuresCollected: [],
      snowmanAssistPos: null,
      ambientBonus: 0,
      yetiStomp: false,
      smallMonsterHit: null,
      largeMonsterKill: null,
      snownadoKill: false,
      snownadoSpawned: false,
      snownadoJerked: false,
      magicSnowballHit: false,
      secretCaveEntered: false,
      secretPortalEntered: null,
      snowmanSecretPos: null,
    };

    // Levels past midpoint (Levels 5-8) run 20% slower!
    const latePace = level.id >= 5 ? 0.8 : 1.0;
    const mDt = dt * monsterSlowScale * latePace;

    // 0A. SNOWNADO — Starts at top, sweeps across ALL roofs & down to bottom; LETHAL if hit!
    if (level.id >= 4 && !level.intervalSnow && !zenMode && world.ledges.length > 0) {
      if (!this.snownado.active) {
        this.snownadoSpawnTimer -= dt;
        if (this.snownadoSpawnTimer <= 0) {
          this.spawnSnownado(world);
          events.snownadoSpawned = true;
          this.snownadoSpawnTimer = 22 + Math.random() * 7;
        }
      } else {
        const sn = this.snownado;
        sn.spinPhase += dt * 18;
        const speed = 155 * latePace;

        if (sn.phase === 'entering') {
          const dy = sn.targetY - sn.y;
          const step = Math.min(Math.abs(dy), 190 * dt);
          sn.y += Math.sign(dy) * step;
          if (Math.abs(sn.targetY - sn.y) < 4) {
            sn.y = sn.targetY;
            sn.phase = 'sweeping';
          }
        } else if (sn.phase === 'sweeping' || sn.phase === 'moving_to_next') {
          // VIOLENT UNPREDICTABLE 360° JERKS — whips suddenly in ANY direction so it's thrilling & hard to dodge!
          sn.jerkTimer -= dt;
          if (sn.jerkTimer <= 0 && sn.jerkBurstTimer <= 0) {
            let ang: number;
            if (pointer.inside && Math.random() < 0.35) {
              // Chaotic lunge loosely angled near player with ±35° wild variance
              ang = Math.atan2(pointer.y - (sn.y - 45), pointer.x - sn.x) + (Math.random() - 0.5) * 1.25;
            } else {
              // Purely unpredictable 360° violent whip in any direction!
              ang = Math.random() * Math.PI * 2;
            }
            const jerkSpeed = 580 + Math.random() * 270;
            sn.jerkVx = Math.cos(ang) * jerkSpeed;
            sn.jerkVy = Math.sin(ang) * jerkSpeed;
            sn.jerkBurstTimer = 0.24 + Math.random() * 0.14;
            sn.jerkTimer = 0.72 + Math.random() * 1.05;
            events.snownadoJerked = true;
            for (let k = 0; k < 14; k++) {
              world.spawnParticle(
                sn.x + (Math.random() - 0.5) * 32,
                sn.y - Math.random() * sn.height * 0.8,
                sn.jerkVx * 0.45 + (Math.random() - 0.5) * 160,
                sn.jerkVy * 0.45 - 60,
                2.8 + Math.random() * 2.2,
                'wind_puff',
                0.45,
                0,
                0.4
              );
            }
          }

          if (sn.jerkBurstTimer > 0) {
            sn.jerkBurstTimer = Math.max(0, sn.jerkBurstTimer - dt);
            sn.spinPhase += dt * 18;
            sn.x = Math.max(36, Math.min(world.width - 36, sn.x + sn.jerkVx * dt));
            sn.y = Math.max(96, Math.min(world.height - 54, sn.y + sn.jerkVy * dt));
            const targetLean = Math.max(-44, Math.min(44, sn.jerkVx * 0.065));
            sn.leanX += (targetLean - sn.leanX) * Math.min(1, dt * 20);
            if (Math.random() < 0.9) {
              world.spawnParticle(
                sn.x + (Math.random() - 0.5) * 40,
                sn.y - Math.random() * sn.height * 0.85,
                -sn.jerkVx * 0.35 + (Math.random() - 0.5) * 90,
                -sn.jerkVy * 0.25 - 40,
                2.8 + Math.random() * 2.4,
                'spray',
                0.6,
                0,
                0.5
              );
            }
          } else {
            sn.leanX *= Math.max(0, 1 - dt * 7.5);
            if (sn.phase === 'sweeping') {
              const ledge = world.ledges[sn.pathOrder[sn.pathStep]];
              if (ledge) {
                sn.x += sn.sweepDir * speed * dt;
                const clampedX = Math.max(ledge.x, Math.min(ledge.x + ledge.width, sn.x));
                const idealY = world.getBaseYAtX(ledge, clampedX);
                sn.y += (idealY - sn.y) * Math.min(1, dt * 7.2);

                // Snownado dumps swirling drift snow & flings snow debris as it rips across the roof!
                if (sn.x >= ledge.x && sn.x <= ledge.x + ledge.width && Math.abs(sn.y - idealY) < 42) {
                  const col = Math.min(ledge.cols - 1, Math.max(0, Math.floor((sn.x - ledge.x) / ledge.colWidth)));
                  if (Math.random() < dt * 14) {
                    world.depositSnow(ledge, col, 1.8, false);
                  }
                }
                if (Math.random() < 0.75) {
                  world.spawnParticle(
                    sn.x + (Math.random() - 0.5) * 44,
                    sn.y - Math.random() * sn.height * 0.85,
                    Math.cos(sn.spinPhase) * 160,
                    -70 - Math.random() * 80,
                    2.5 + Math.random() * 2.5,
                    'spray',
                    0.75,
                    0,
                    0.6
                  );
                }

                const reachedEnd =
                  (sn.sweepDir === 1 && sn.x >= ledge.x + ledge.width - 12) ||
                  (sn.sweepDir === -1 && sn.x <= ledge.x + 12);

                if (reachedEnd) {
                  sn.pathStep++;
                  if (sn.pathStep >= sn.pathOrder.length) {
                    sn.phase = 'exiting';
                  } else {
                    const nextLedge = world.ledges[sn.pathOrder[sn.pathStep]];
                    const distLeft = Math.abs(sn.x - nextLedge.x);
                    const distRight = Math.abs(sn.x - (nextLedge.x + nextLedge.width));
                    if (distLeft <= distRight) {
                      sn.targetX = nextLedge.x + 14;
                      sn.sweepDir = 1;
                    } else {
                      sn.targetX = nextLedge.x + nextLedge.width - 14;
                      sn.sweepDir = -1;
                    }
                    sn.targetY = world.getBaseYAtX(nextLedge, sn.targetX);
                    sn.phase = 'moving_to_next';
                  }
                }
              }
            } else if (sn.phase === 'moving_to_next') {
              const dx = sn.targetX - sn.x;
              const dy = sn.targetY - sn.y;
              const dist = Math.hypot(dx, dy);
              if (dist < 14) {
                sn.x = sn.targetX;
                sn.y = sn.targetY;
                sn.phase = 'sweeping';
              } else {
                const mv = Math.min(dist, 220 * latePace * dt);
                sn.x += (dx / dist) * mv;
                sn.y += (dy / dist) * mv;
              }
            }
          }
        } else if (sn.phase === 'exiting') {
          sn.x += sn.sweepDir * 220 * dt;
          if (sn.x < -120 || sn.x > world.width + 120) {
            sn.active = false;
          }
        }

        // LETHAL collision with player cursor inside the Snownado funnel!
        if (sn.active && pointer.inside && !playerInvuln) {
          const inY = pointer.y >= sn.y - sn.height * 0.9 && pointer.y <= sn.y + 12;
          const funnelHalfW = sn.radius * (0.65 + Math.max(0, (sn.y - pointer.y) / sn.height) * 0.8);
          if (inY && Math.abs(pointer.x - sn.x) <= funnelHalfW) {
            events.snownadoKill = true;
          }
        }
      }
    }

    // 0B. LITTLE SWEEPER HELPER (Clickable popup on last 4 levels: Levels 5, 6, 7, 8!)
    if (level.id >= 5 && world.ledges.length > 0) {
      if (this.helper.mode === 'hidden') {
        this.helperSpawnTimer -= dt;
        if (this.helperSpawnTimer <= 0) {
          this.helper.mode = 'bell';
          this.helper.bellTimer = 9.5;
          this.helper.bellX = world.width * (0.22 + Math.random() * 0.56);
          this.helper.bellY = world.height * (0.2 + Math.random() * 0.22);
          this.helperSpawnTimer = 21 + Math.random() * 6;
        }
      } else if (this.helper.mode === 'bell') {
        this.helper.bellTimer -= dt;
        this.helper.animPhase += dt * 5;
        if (this.helper.bellTimer <= 0) {
          this.helper.mode = 'hidden';
        }
      } else if (this.helper.mode === 'active') {
        this.helper.life -= dt;
        this.helper.animPhase += dt * 11;
        if (this.helper.life <= 0) {
          this.helper.mode = 'hidden';
        } else {
          const ledge = world.ledges[this.helper.ledgeIndex] ?? world.ledges[0];
          const nearFlare = this.flares.some(
            (fl) => fl.ledgeIndex === this.helper.ledgeIndex && Math.abs(fl.x - this.helper.x) < fl.radius
          );
          this.helper.x += this.helper.dir * (nearFlare ? 248 : 165) * dt;
          this.helper.y = world.getBaseYAtX(ledge, this.helper.x);

          // Helper cheerfully sweeps snowdrifts clean!
          const minCol = Math.max(0, Math.floor((this.helper.x - 28 - ledge.x) / ledge.colWidth));
          const maxCol = Math.min(ledge.cols - 1, Math.ceil((this.helper.x + 28 - ledge.x) / ledge.colWidth));
          for (let c = minCol; c <= maxCol; c++) {
            const tp = Math.min(ledge.powder[c], 75 * dt);
            const tpk = Math.min(ledge.packed[c], 26 * dt);
            ledge.powder[c] -= tp;
            ledge.packed[c] -= tpk;
            const tot = tp + tpk;
            events.helperSnowRemoved += tot;
            if (tot > 0.15 && Math.random() < 0.45) {
              world.spawnParticle(
                this.helper.x + this.helper.dir * 14,
                this.helper.y - 8,
                this.helper.dir * (95 + Math.random() * 75),
                -65 - Math.random() * 55,
                2.3,
                'spray',
                1.0,
                0,
                0.4
              );
            }
          }

          // When reaching an edge, hop to the next ledge so helper sweeps across multiple roofs!
          if (this.helper.x <= ledge.x + 18) {
            this.helper.dir = 1;
            this.helper.ledgeIndex = (this.helper.ledgeIndex + 1) % world.ledges.length;
            const nl = world.ledges[this.helper.ledgeIndex];
            this.helper.x = nl.x + 20;
          } else if (this.helper.x >= ledge.x + ledge.width - 18) {
            this.helper.dir = -1;
            this.helper.ledgeIndex = (this.helper.ledgeIndex + 1) % world.ledges.length;
            const nl = world.ledges[this.helper.ledgeIndex];
            this.helper.x = nl.x + nl.width - 20;
          }
        }
      }
    }

    // 0C. SECRET CAVE IN LARGE ROCKS (Sweep with BROOM to uncover & enter!)
    if (level.id >= 3 && world.ledges.length > 0 && !this.secretCave.entered) {
      if (!this.secretCave.visible) {
        this.caveSpawnTimer -= dt;
        if (this.caveSpawnTimer <= 0) {
          const bot = this.getLowestLedge(world);
          this.secretCave.visible = true;
          this.secretCave.x = this.getCaveAnchorX(bot);
          this.secretCave.y = world.getBaseYAtX(bot, this.secretCave.x);
          this.secretCave.sweepProgress = 0;
          this.secretCave.pulsePhase = 0;
        }
      } else {
        this.secretCave.pulsePhase += dt * 4;
        // Player uses the matching tool over the in-game portal to unlock & enter its winter side game!
        const toolMatchesPortal =
          this.secretCave.kind === 'icebreaker'
            ? activeTool === 'pick' || activeTool === 'salt'
            : this.secretCave.kind === 'siege'
              ? activeTool === 'rake' || activeTool === 'shovel'
              : activeTool === 'rake';
        if (
          toolMatchesPortal &&
          pointer.inside &&
          (pointer.speed > 20 || pointer.down) &&
          Math.hypot(pointer.x - this.secretCave.x, pointer.y - (this.secretCave.y - 24)) <
            this.secretCave.radius + 32
        ) {
          this.secretCave.sweepProgress = Math.min(1, this.secretCave.sweepProgress + dt * 0.95);
          if (Math.random() < 0.75) {
            world.spawnParticle(
              this.secretCave.x + (Math.random() - 0.5) * 44,
              this.secretCave.y - 18 - Math.random() * 24,
              pointer.vx * 0.35 + (Math.random() - 0.5) * 110,
              -70 - Math.random() * 80,
              3,
              this.secretCave.kind === 'icebreaker' ? 'ice_shard' : 'spray',
              0.8,
              0,
              0.3
            );
          }
          if (this.secretCave.sweepProgress >= 1) {
            this.secretCave.entered = true;
            events.secretCaveEntered = true;
            events.secretPortalEntered = this.secretCave.kind;
          }
        }
      }
    }

    // 0D. Super-fast Crazy Spinning Slow-Mo Snowball (Last 4 levels: Levels 5, 6, 7, 8!)
    if (level.id >= 5 && !zenMode) {
      if (!this.magicSnowball.active) {
        this.snowballSpawnTimer -= dt;
        if (this.snowballSpawnTimer <= 0) {
          this.spawnMagicSnowball(world);
          this.snowballSpawnTimer = 15 + Math.random() * 5;
        }
      } else {
        const sb = this.magicSnowball;
        sb.life += dt;
        sb.spinAngle += dt * 28;
        sb.curlPhase += dt * 6.5;

        sb.vx += Math.cos(sb.curlPhase * 1.3) * 620 * dt;
        sb.vy += Math.sin(sb.curlPhase * 1.9) * 680 * dt;

        const spd = Math.hypot(sb.vx, sb.vy);
        if (spd < 480) {
          const s = 520 / Math.max(1, spd);
          sb.vx *= s;
          sb.vy *= s;
        } else if (spd > 740) {
          const s = 740 / spd;
          sb.vx *= s;
          sb.vy *= s;
        }

        sb.x += sb.vx * dt;
        sb.y += sb.vy * dt;

        const margin = 34;
        const topBound = 76;
        const botBound = world.height - 105;
        if (sb.x < margin) {
          sb.x = margin;
          sb.vx = Math.abs(sb.vx);
        } else if (sb.x > world.width - margin) {
          sb.x = world.width - margin;
          sb.vx = -Math.abs(sb.vx);
        }
        if (sb.y < topBound) {
          sb.y = topBound;
          sb.vy = Math.abs(sb.vy);
        } else if (sb.y > botBound) {
          sb.y = botBound;
          sb.vy = -Math.abs(sb.vy);
        }

        sb.trail.push({ x: sb.x, y: sb.y });
        if (sb.trail.length > 18) sb.trail.shift();
        if (Math.random() < 0.7) {
          world.spawnParticle(
            sb.x + (Math.random() - 0.5) * 16,
            sb.y + (Math.random() - 0.5) * 16,
            -sb.vx * 0.15 + (Math.random() - 0.5) * 60,
            -sb.vy * 0.15 + (Math.random() - 0.5) * 60,
            2.6 + Math.random() * 2,
            Math.random() < 0.5 ? 'spark' : 'warmth',
            0.45,
            0,
            0.1
          );
        }

        if (pointer.inside) {
          const dx = pointer.x - pointer.prevX;
          const dy = pointer.y - pointer.prevY;
          const lenSq = dx * dx + dy * dy;
          let t = 1;
          if (lenSq > 0.01) {
            t = Math.max(0, Math.min(1, ((sb.x - pointer.prevX) * dx + (sb.y - pointer.prevY) * dy) / lenSq));
          }
          const nearX = pointer.prevX + dx * t;
          const nearY = pointer.prevY + dy * t;
          const hitDist = Math.hypot(sb.x - nearX, sb.y - nearY);
          if (hitDist <= sb.radius + 32) {
            sb.active = false;
            sb.trail = [];
            events.magicSnowballHit = true;
            for (let k = 0; k < 28; k++) {
              const ang = (k / 28) * Math.PI * 2;
              const pSpd = 120 + Math.random() * 220;
              world.spawnParticle(
                sb.x,
                sb.y,
                Math.cos(ang) * pSpd,
                Math.sin(ang) * pSpd,
                3.2 + Math.random() * 2.4,
                k % 2 === 0 ? 'ice_shard' : 'warmth',
                0.85,
                0,
                0.15
              );
            }
          }
        }

        if (sb.life >= sb.maxLife) {
          sb.active = false;
          sb.trail = [];
        }
      }
    }

    // 1. Update Snowmen
    for (const s of this.snowmen) {
      const ledge = world.ledges[s.ledgeIndex];
      if (!ledge) continue;
      s.y = world.getBaseYAtX(ledge, s.x);
      const col = Math.min(ledge.cols - 1, Math.max(0, Math.floor((s.x - ledge.x) / ledge.colWidth)));
      const depth = world.getTotalDepth(ledge, col);
      s.buriedRatio = Math.min(1, depth / Math.max(24, ledge.config.maxDepth * 0.9));
      s.scarfWave += dt * (4 + Math.abs(windX) * 0.045);

      const dist = Math.hypot(pointer.x - s.x, pointer.y - (s.y - 26));
      if (dist < 56 && pointer.speed > 40) {
        s.wobbleVel += Math.sign(pointer.vx || 1) * 5.8 * dt * 15;
        if (s.happyTimer <= 0.4 && !this.snowmanSecretGiven) {
          this.snowmanCheers++;
          if (this.snowmanCheers >= 4) {
            this.snowmanSecretGiven = true;
            s.hasShades = true;
            events.snowmanSecretPos = { x: s.x, y: s.y - 44 };
            for (let k = 0; k < 24; k++) {
              world.spawnParticle(
                s.x,
                s.y - 36,
                (Math.random() - 0.5) * 190,
                -70 - Math.random() * 140,
                3.2,
                'warmth',
                1.0,
                0,
                0.1
              );
            }
          }
        }
        s.happyTimer = 1.6;
      }

      // Cool-Shades Snowman periodically hurls a golden snowball at nearby monsters!
      if (s.hasShades && this.monsters.length > 0) {
        s.throwCooldown -= dt;
        if (s.throwCooldown <= 0) {
          const target = this.monsters.find(
            (m) => !m.knockedOff && Math.hypot(m.x - s.x, m.y - s.y) < 380
          );
          if (target) {
            s.throwCooldown = 4.2;
            s.wobbleVel += Math.sign(target.x - s.x || 1) * 7;
            target.hp -= 10;
            target.hitFlash = 0.35;
            target.vx += Math.sign(target.x - s.x || 1) * 240;
            if (target.hp <= 0) {
              target.knockedOff = true;
              target.vy = -220;
            }
            events.snowmanAssistPos = { x: target.x, y: target.y - 18 };
            for (let k = 0; k < 14; k++) {
              world.spawnParticle(
                target.x,
                target.y,
                (Math.random() - 0.5) * 170,
                -60 - Math.random() * 100,
                3,
                'warmth',
                0.7,
                0,
                0.15
              );
            }
          }
        }
      }
      if (s.happyTimer > 0) s.happyTimer = Math.max(0, s.happyTimer - dt);

      const springAccel = -28 * s.wobble - 5.2 * s.wobbleVel + windX * 0.004;
      s.wobbleVel += springAccel * dt;
      s.wobble += s.wobbleVel * dt;
      s.wobble = Math.max(-0.45, Math.min(0.45, s.wobble));
    }

    // 1B. Controlled Roof Avalanches rolling across lower ledges & bowling over monsters!
    for (let i = this.avalanches.length - 1; i >= 0; i--) {
      const av = this.avalanches[i];
      av.life += dt;
      av.spin += dt * Math.sign(av.vx || 1) * 9.5;
      if (av.groundedLedge === -1) {
        av.vy += 560 * dt;
        av.x += av.vx * dt;
        av.y += av.vy * dt;
        for (let li = 0; li < world.ledges.length; li++) {
          const l = world.ledges[li];
          if (av.vy > 0 && av.x >= l.x && av.x <= l.x + l.width) {
            const by = world.getBaseYAtX(l, av.x);
            if (av.y + av.radius >= by && av.y - av.radius <= by + 26) {
              av.groundedLedge = li;
              av.y = by - av.radius;
              av.vy = 0;
              av.vx = Math.sign(av.vx || 1) * 300;
              break;
            }
          }
        }
      } else {
        const l = world.ledges[av.groundedLedge];
        if (!l || av.x < l.x - 16 || av.x > l.x + l.width + 16) {
          av.groundedLedge = -1;
        } else {
          av.x += av.vx * dt;
          av.y = world.getBaseYAtX(l, av.x) - av.radius;
          const minC = Math.max(0, Math.floor((av.x - av.radius - l.x) / l.colWidth));
          const maxC = Math.min(l.cols - 1, Math.ceil((av.x + av.radius - l.x) / l.colWidth));
          for (let c = minC; c <= maxC; c++) {
            const rem = l.powder[c] + l.packed[c] * 0.85;
            l.powder[c] = 0;
            l.packed[c] *= 0.15;
            events.avalancheSnowRemoved += rem;
            if (rem > 0.2) {
              av.radius = Math.min(38, av.radius + rem * 0.012);
            }
          }
          if (Math.random() < 0.75) {
            world.spawnParticle(
              av.x,
              av.y + av.radius * 0.6,
              -av.vx * 0.25 + (Math.random() - 0.5) * 90,
              -80 - Math.random() * 90,
              3.2,
              'spray',
              0.7,
              0,
              0.35
            );
          }
        }
      }
      // Bowl over any monster in the avalanche's path!
      for (const m of this.monsters) {
        if (!m.knockedOff && Math.hypot(m.x - av.x, m.y - av.y) < av.radius + m.radius + 14) {
          m.knockedOff = true;
          m.vx = Math.sign(av.vx || 1) * 340;
          m.vy = -270;
          events.avalancheKills.push({ x: m.x, y: m.y });
        }
      }
      if (av.y > world.height + 80 || av.x < -120 || av.x > world.width + 120 || av.life > 6) {
        this.avalanches.splice(i, 1);
      }
    }

    // 1C. Buried Variable-Ratio Treasures hidden inside snowdrifts!
    if (world.ledges.length > 0) {
      this.treasureSpawnTimer -= dt;
      if (this.treasureSpawnTimer <= 0 && this.treasures.length < 2) {
        this.treasureSpawnTimer = 10 + Math.random() * 5;
        // Find a snowy column (depth >= 7) on a random ledge
        const lIdx = Math.floor(Math.random() * world.ledges.length);
        const l = world.ledges[lIdx];
        const col = Math.floor(l.cols * (0.15 + Math.random() * 0.7));
        if (world.getTotalDepth(l, col) >= 6.5) {
          const kinds: TreasureKind[] = ['pinecone', 'thermos', 'handwarmer', 'relic'];
          const kind = kinds[Math.floor(Math.random() * kinds.length)];
          const tx = l.x + (col + 0.5) * l.colWidth;
          this.treasures.push({
            id: this.nextId++,
            ledgeIndex: lIdx,
            x: tx,
            y: world.getBaseYAtX(l, tx),
            kind,
            pulsePhase: 0,
            collected: false,
          });
        }
      }
      for (let i = this.treasures.length - 1; i >= 0; i--) {
        const tr = this.treasures[i];
        tr.pulsePhase += dt * 6;
        const l = world.ledges[tr.ledgeIndex];
        if (!l) {
          this.treasures.splice(i, 1);
          continue;
        }
        tr.y = world.getBaseYAtX(l, tr.x);
        const col = Math.min(l.cols - 1, Math.max(0, Math.floor((tr.x - l.x) / l.colWidth)));
        const depth = world.getTotalDepth(l, col);
        const touched =
          pointer.inside && Math.hypot(pointer.x - tr.x, pointer.y - (tr.y - 10)) < 44 && depth < 12;
        if (depth <= 4.2 || touched) {
          events.treasuresCollected.push({ x: tr.x, y: tr.y - 16, kind: tr.kind });
          for (let k = 0; k < 20; k++) {
            world.spawnParticle(
              tr.x,
              tr.y - 10,
              (Math.random() - 0.5) * 190,
              -80 - Math.random() * 130,
              3.2,
              'warmth',
              0.9,
              0,
              0.1
            );
          }
          this.treasures.splice(i, 1);
        }
      }
    }

    // 1D. Active Hot Cocoa Flares (6.5s glowing warmth bubble melting nearby snow & ice!)
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const fl = this.flares[i];
      fl.life -= dt;
      if (fl.life <= 0) {
        this.flares.splice(i, 1);
        continue;
      }
      const l = world.ledges[fl.ledgeIndex];
      if (!l) continue;
      fl.y = world.getBaseYAtX(l, fl.x);
      const minC = Math.max(0, Math.floor((fl.x - fl.radius - l.x) / l.colWidth));
      const maxC = Math.min(l.cols - 1, Math.ceil((fl.x + fl.radius - l.x) / l.colWidth));
      for (let c = minC; c <= maxC; c++) {
        const cx = l.x + (c + 0.5) * l.colWidth;
        const d = Math.abs(cx - fl.x);
        if (d > fl.radius) continue;
        const f = 1 - d / fl.radius;
        const tp = Math.min(l.powder[c], 52 * f * dt);
        const tpk = Math.min(l.packed[c], 34 * f * dt);
        const ti = Math.min(l.ice[c], 26 * f * dt);
        l.powder[c] -= tp;
        l.packed[c] -= tpk;
        l.ice[c] -= ti;
        const tot = tp + tpk + ti;
        if (tot > 0.01) {
          l.wetSheen[c] = Math.min(1, l.wetSheen[c] + tot * 0.2);
          events.flareSnowRemoved += tot;
        }
      }
      if (Math.random() < dt * 14) {
        world.spawnParticle(
          fl.x + (Math.random() - 0.5) * 44,
          fl.y - 14,
          (Math.random() - 0.5) * 28,
          -45 - Math.random() * 55,
          4.5,
          Math.random() < 0.45 ? 'warmth' : 'steam',
          0.95,
          0,
          0.2
        );
      }
    }

    // 2. Update Mini RC Plows
    for (let pIdx = this.rcPlows.length - 1; pIdx >= 0; pIdx--) {
      const rc = this.rcPlows[pIdx];
      rc.life -= dt;
      rc.beaconPhase += dt * 12;
      if (rc.life <= 0) {
        this.rcPlows.splice(pIdx, 1);
        continue;
      }
      const ledge = world.ledges[rc.ledgeIndex];
      if (!ledge) continue;

      rc.x += rc.dir * rc.speed * dt;
      if (rc.x <= ledge.x + 22) {
        rc.x = ledge.x + 22;
        rc.dir = 1;
      } else if (rc.x >= ledge.x + ledge.width - 22) {
        rc.x = ledge.x + ledge.width - 22;
        rc.dir = -1;
      }

      const bladeX = rc.x + rc.dir * 22;
      const bladeBaseY = world.getBaseYAtX(ledge, bladeX);
      const minCol = Math.max(0, Math.floor((bladeX - 22 - ledge.x) / ledge.colWidth));
      const maxCol = Math.min(ledge.cols - 1, Math.ceil((bladeX + 22 - ledge.x) / ledge.colWidth));
      for (let c = minCol; c <= maxCol; c++) {
        const takeP = Math.min(ledge.powder[c], 55 * dt);
        const takePk = Math.min(ledge.packed[c], 22 * dt);
        const takeI = Math.min(ledge.ice[c], 10 * dt);
        ledge.powder[c] -= takeP;
        ledge.packed[c] -= takePk;
        ledge.ice[c] -= takeI;
        const tot = takeP + takePk + takeI;
        events.rcSnowRemoved += tot;
        if (tot > 0.2 && Math.random() < 0.45) {
          world.spawnParticle(
            bladeX,
            bladeBaseY - 8,
            rc.dir * (115 + Math.random() * 90),
            -75 - Math.random() * 65,
            2.4 + Math.random() * 2,
            'spray',
            1.1,
            0,
            0.4
          );
        }
      }

      for (const m of this.monsters) {
        if (!m.knockedOff && !m.isLarge && m.ledgeIndex === rc.ledgeIndex && Math.abs(m.x - bladeX) < 34) {
          m.hp -= 12 * dt;
          m.vx = rc.dir * 200;
          m.hitFlash = 0.2;
          if (m.hp <= 0) {
            m.knockedOff = true;
            m.vy = -210;
          }
        }
      }
    }

    // 3. Update Heavy Plow Truck
    if (this.plowTruck.active) {
      const truck = this.plowTruck;
      truck.x += truck.vx * dt;
      truck.headlightFlicker += dt * 15;
      const ledge = world.ledges[truck.ledgeIndex];
      if (ledge) {
        const bladeX = truck.x + 92;
        const minCol = Math.max(0, Math.floor((bladeX - 48 - ledge.x) / ledge.colWidth));
        const maxCol = Math.min(ledge.cols - 1, Math.ceil((bladeX + 34 - ledge.x) / ledge.colWidth));
        for (let c = minCol; c <= maxCol; c++) {
          const total = ledge.powder[c] + ledge.packed[c] + ledge.ice[c];
          if (total > 0.1) {
            ledge.powder[c] = 0;
            ledge.packed[c] = 0;
            ledge.ice[c] = 0;
            ledge.wetness[c] = 0;
            events.truckSnowRemoved += total;
            if (Math.random() < 0.78) {
              world.spawnParticle(
                bladeX,
                ledge.baseY[c] - 16 - Math.random() * 18,
                190 + Math.random() * 190,
                -170 - Math.random() * 140,
                3.2 + Math.random() * 3.2,
                'spray',
                1.4,
                0,
                0.4
              );
            }
          }
        }
        for (const m of this.monsters) {
          if (!m.knockedOff && m.ledgeIndex === truck.ledgeIndex && Math.abs(m.x - bladeX) < 95) {
            m.knockedOff = true;
            m.vx = 400;
            m.vy = -290;
          }
        }
      }
      if (truck.x > world.width + 250) {
        truck.active = false;
      }
    }

    // 4. Ambient Vehicles
    if (level.ambientVehicle && !zenMode && world.ledges.length > 0) {
      if (!this.ambientVehicle || !this.ambientVehicle.active) {
        this.ambientTimer -= dt;
        if (this.ambientTimer <= 0) {
          const targetIdx = world.ledges.length - 1;
          const ledge = world.ledges[targetIdx];
          const kind = level.ambientVehicle;
          const isBus = kind === 'bus';
          const isTrain = kind === 'train';
          this.ambientVehicle = {
            active: true,
            kind,
            x: -200,
            y: ledge.y,
            vx: (isTrain ? 265 : isBus ? 145 : 195) * latePace,
            width: isTrain ? 230 : isBus ? 122 : 76,
            height: isTrain ? 42 : isBus ? 40 : 26,
            color: isTrain ? '#3b82f6' : isBus ? '#eab308' : '#f43f5e',
            stoppedTimer: 0,
            ledgeIndex: targetIdx,
          };
          this.ambientTimer = 13 + Math.random() * 7;
        }
      } else {
        const v = this.ambientVehicle;
        const ledge = world.ledges[v.ledgeIndex];
        if (ledge) {
          v.y = ledge.y;
          const frontCol = Math.min(
            ledge.cols - 1,
            Math.max(0, Math.floor((v.x + v.width - ledge.x) / ledge.colWidth))
          );
          const aheadDepth = world.getTotalDepth(ledge, frontCol);
          const speedScale = aheadDepth > 24 ? 0.3 : aheadDepth > 13 ? 0.65 : 1.0;
          v.x += v.vx * speedScale * dt;
          if (aheadDepth < 9 && Math.random() < dt * 2.5) {
            events.ambientBonus += 25;
            world.spawnParticle(
              v.x + v.width * 0.5,
              v.y - v.height - 6,
              0,
              -42,
              3,
              'warmth',
              0.9,
              0,
              0.1
            );
          }
        }
        if (v.x > world.width + 250) {
          v.active = false;
        }
      }
    }

    // 5. Monster Spawning
    if (!zenMode && world.ledges.length > 0) {
      if (level.monsters.gremlinInterval) {
        this.gremlinTimer -= mDt;
        if (this.gremlinTimer <= 0 && this.monsters.length < 7) {
          this.spawnMonster('gremlin', world);
          this.gremlinTimer = level.monsters.gremlinInterval * (0.8 + Math.random() * 0.35);
        }
      }
      if (level.monsters.wraithInterval) {
        this.wraithTimer -= mDt;
        if (this.wraithTimer <= 0 && this.monsters.length < 7) {
          this.spawnMonster('wraith', world);
          this.wraithTimer = level.monsters.wraithInterval * (0.8 + Math.random() * 0.35);
        }
      }
      if (level.monsters.yetiInterval) {
        this.yetiTimer -= mDt;
        if (this.yetiTimer <= 0 && !this.monsters.some((m) => m.kind === 'yeti' && !m.knockedOff)) {
          this.spawnMonster('yeti', world);
          this.yetiTimer = level.monsters.yetiInterval * (0.85 + Math.random() * 0.3);
        }
      }
      if (level.monsters.elementalInterval) {
        this.elementalTimer -= mDt;
        if (this.elementalTimer <= 0 && !this.monsters.some((m) => m.kind === 'elemental' && !m.knockedOff)) {
          this.spawnMonster('elemental', world);
          this.elementalTimer = level.monsters.elementalInterval * (0.85 + Math.random() * 0.3);
        }
      }
    }

    // Update active monsters
    for (let i = this.monsters.length - 1; i >= 0; i--) {
      const m = this.monsters[i];
      m.animPhase += mDt * 6;
      if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);
      if (m.castGlow > 0) m.castGlow = Math.max(0, m.castGlow - dt * 1.8);

      if (m.knockedOff) {
        m.vy += 500 * dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.y > world.height + 100 || m.x < -150 || m.x > world.width + 150) {
          this.monsters.splice(i, 1);
        }
        continue;
      }

      const ledge = world.ledges[m.ledgeIndex];
      if (!ledge) {
        this.monsters.splice(i, 1);
        continue;
      }

      const baseSpeed =
        m.kind === 'gremlin' ? 68 : m.kind === 'wraith' ? 52 : m.kind === 'elemental' ? 74 : 34;
      const desiredVx = Math.sign(m.vx || 1) * baseSpeed;
      m.vx += (desiredVx - m.vx) * Math.min(1, dt * 3.5);
      m.x += m.vx * mDt;
      m.facing = m.vx >= 0 ? 1 : -1;

      if (m.x < ledge.x + m.radius) {
        m.x = ledge.x + m.radius;
        m.vx = Math.abs(baseSpeed);
      } else if (m.x > ledge.x + ledge.width - m.radius) {
        m.x = ledge.x + ledge.width - m.radius;
        m.vx = -Math.abs(baseSpeed);
      }

      const col = Math.min(ledge.cols - 1, Math.max(0, Math.floor((m.x - ledge.x) / ledge.colWidth)));
      const groundY = world.getSnowTopY(ledge, col);

      if (m.kind === 'gremlin') {
        const hop = Math.abs(Math.sin(m.animPhase * 1.1)) * 16;
        m.y = groundY - m.radius + 5 - hop;
        m.actionTimer -= mDt;
        if (m.actionTimer <= 0) {
          m.actionTimer = 0.72;
          world.depositSnow(ledge, col, 4.2, false);
        }
      } else if (m.kind === 'wraith') {
        m.y = groundY - 58 + Math.sin(m.animPhase * 0.65) * 10;
        m.actionTimer -= mDt;
        if (m.actionTimer <= 0) {
          m.actionTimer = 0.55;
          m.castGlow = 1;
          world.depositIce(ledge, col, 2.8, 4);
          for (let k = 0; k < 3; k++) {
            world.spawnParticle(
              m.x + (Math.random() - 0.5) * 16,
              m.y + 18,
              (Math.random() - 0.5) * 20,
              140 + Math.random() * 60,
              2.6,
              'ice_shard',
              0.42,
              0,
              0.1
            );
          }
        }
      } else if (m.kind === 'elemental') {
        m.y = groundY - 54 + Math.sin(m.animPhase * 0.9) * 12;
        m.actionTimer -= mDt;
        if (m.actionTimer <= 0) {
          m.actionTimer = 0.42;
          m.castGlow = 0.85;
          for (let k = 0; k < 4; k++) {
            world.spawnParticle(
              m.x + (Math.random() - 0.5) * 44,
              m.y + 8,
              (Math.random() - 0.5) * 90 + windX * 0.3,
              95 + Math.random() * 80,
              3.5,
              Math.random() < 0.35 ? 'sleet' : 'heavy_snow',
              1.4,
              2.8,
              0.5
            );
          }
        }
      } else if (m.kind === 'yeti') {
        const trudge = Math.abs(Math.sin(m.animPhase * 0.55)) * 5;
        m.y = groundY - m.radius + 6 - trudge;
        m.actionTimer -= mDt;
        if (m.actionTimer <= 0) {
          m.actionTimer = 1.85;
          m.castGlow = 1;
          events.yetiStomp = true;
          for (let o = -6; o <= 6; o++) {
            const idx = col + o;
            if (idx >= 0 && idx < ledge.cols) {
              const f = 1 - Math.abs(o) / 7;
              ledge.packed[idx] = Math.min(ledge.config.maxDepth, ledge.packed[idx] + 6.5 * f);
              ledge.ice[idx] = Math.min(18, ledge.ice[idx] + 3.2 * f);
            }
          }
        }
      }

      if (!zenMode && pointer.inside) {
        m.attackTimer -= mDt;
        if (m.attackTimer <= 0) {
          const dx = pointer.x - m.x;
          const dy = pointer.y - m.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 60 && dist < 560) {
            const spd = m.isLarge ? 235 : 210;
            this.projectiles.push({
              id: this.nextId++,
              x: m.x,
              y: m.y - 6,
              vx: (dx / dist) * spd,
              vy: (dy / dist) * spd,
              radius: m.isLarge ? 14 : 9,
              lethal: m.isLarge,
              life: 0,
              maxLife: 3.4,
              kind: m.isLarge ? 'boulder' : m.kind === 'wraith' ? 'frostbolt' : 'snowball',
            });
          }
          m.attackTimer = m.isLarge ? 3.8 + Math.random() * 1.4 : 3.4 + Math.random() * 1.5;
        }

        if (!playerInvuln) {
          const hitDist = Math.hypot(pointer.x - m.x, pointer.y - m.y);
          const dangerCore = m.radius * (m.isLarge ? 0.72 : 0.65);
          if (hitDist < dangerCore) {
            const label = this.monsterLabel(m.kind);
            if (m.isLarge) {
              events.largeMonsterKill = label;
            } else if (!events.smallMonsterHit) {
              events.smallMonsterHit = label;
            }
          }
        }
      }
    }

    // 6. Monster Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life += mDt;
      pr.x += pr.vx * mDt;
      pr.y += pr.vy * mDt;

      if (
        pr.life >= pr.maxLife ||
        pr.x < -40 ||
        pr.x > world.width + 40 ||
        pr.y < -40 ||
        pr.y > world.height + 40
      ) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (!zenMode && pointer.inside && !playerInvuln) {
        const d = Math.hypot(pointer.x - pr.x, pointer.y - pr.y);
        if (d < pr.radius + 14) {
          if (pr.lethal) {
            events.largeMonsterKill = 'a Massive Monster Ice Strike';
          } else if (!events.smallMonsterHit) {
            events.smallMonsterHit = pr.kind === 'frostbolt' ? 'a Glacier Wraith Bolt' : 'a Frost Gremlin Snowball';
          }
          this.projectiles.splice(i, 1);
        }
      }
    }

    return events;
  }

  private monsterLabel(kind: MonsterKind): string {
    switch (kind) {
      case 'yeti':
        return 'an Abominable Frost Yeti';
      case 'elemental':
        return 'a Blizzard Storm Elemental';
      case 'wraith':
        return 'a Glacier Wraith';
      default:
        return 'a Frost Gremlin';
    }
  }

  private spawnMonster(kind: MonsterKind, world: SnowWorld): void {
    const ledgeIndex =
      kind === 'yeti' ? world.ledges.length - 1 : Math.floor(Math.random() * world.ledges.length);
    const ledge = world.ledges[ledgeIndex];
    const fromLeft = Math.random() < 0.5;
    const x = fromLeft ? ledge.x + 34 : ledge.x + ledge.width - 34;
    const vx = fromLeft ? 55 : -55;
    const isLarge = kind === 'yeti' || kind === 'elemental';

    const specs: Record<MonsterKind, { hp: number; radius: number }> = {
      gremlin: { hp: 5, radius: 24 },
      wraith: { hp: 8.5, radius: 28 },
      elemental: { hp: 12, radius: 34 },
      yeti: { hp: 26, radius: 44 },
    };

    this.monsters.push({
      id: this.nextId++,
      kind,
      isLarge,
      ledgeIndex,
      x,
      y: world.getBaseYAtX(ledge, x) - 36,
      vx,
      vy: 0,
      hp: specs[kind].hp,
      maxHp: specs[kind].hp,
      radius: specs[kind].radius,
      animPhase: Math.random() * Math.PI * 2,
      actionTimer: 0.7,
      attackTimer: 2.2 + Math.random() * 1.4,
      hitFlash: 0,
      knockedOff: false,
      facing: fromLeft ? 1 : -1,
      castGlow: 0,
    });
  }
}
