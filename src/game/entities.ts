import type {
  AmbientVehicle,
  HazardProjectile,
  LevelDef,
  MagicSnowball,
  MonsterEntity,
  MonsterKind,
  PlowTruckState,
  PointerState,
  RcPlowState,
  SnowmanState,
} from './types';
import type { SnowWorld } from './snow';

export const MAX_RC_PLOWS_PER_LEVEL = 3;

export interface EntityStepEvents {
  rcSnowRemoved: number;
  truckSnowRemoved: number;
  ambientBonus: number;
  yetiStomp: boolean;
  smallMonsterHit: string | null;
  largeMonsterKill: string | null;
  magicSnowballHit: boolean;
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

  private nextId = 1;
  private gremlinTimer = 3;
  private wraithTimer = 6;
  private yetiTimer = 14;
  private elementalTimer = 12;
  private ambientTimer = 8;
  private snowballSpawnTimer = 5;

  resetForLevel(level: LevelDef, world: SnowWorld): void {
    this.snowmen = [];
    this.rcPlows = [];
    this.rcPlowsRemaining = MAX_RC_PLOWS_PER_LEVEL;
    this.monsters = [];
    this.projectiles = [];
    this.plowTruck.active = false;
    this.ambientVehicle = null;
    this.magicSnowball.active = false;
    this.magicSnowball.trail = [];

    this.gremlinTimer = level.monsters.gremlinInterval ? Math.min(3.5, level.monsters.gremlinInterval * 0.5) : 999;
    this.wraithTimer = level.monsters.wraithInterval ? Math.min(6.0, level.monsters.wraithInterval * 0.6) : 999;
    this.yetiTimer = level.monsters.yetiInterval ? Math.min(9.5, level.monsters.yetiInterval * 0.55) : 999;
    this.elementalTimer = level.monsters.elementalInterval
      ? Math.min(8.5, level.monsters.elementalInterval * 0.55)
      : 999;
    this.ambientTimer = 7;
    // Crazy spinning slow-mo snowball appears on the last 4 levels (Levels 5, 6, 7, 8)!
    this.snowballSpawnTimer = level.id >= 5 ? 4.2 : 9999;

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
    zenMode: boolean,
    playerInvuln: boolean,
    monsterSlowScale: number
  ): EntityStepEvents {
    const events: EntityStepEvents = {
      rcSnowRemoved: 0,
      truckSnowRemoved: 0,
      ambientBonus: 0,
      yetiStomp: false,
      smallMonsterHit: null,
      largeMonsterKill: null,
      magicSnowballHit: false,
    };

    const mDt = dt * monsterSlowScale;

    // 0. Super-fast Crazy Spinning Slow-Mo Snowball (Last 4 levels: Levels 5, 6, 7, 8!)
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
        sb.spinAngle += dt * 28; // Superfast crazy spin!
        sb.curlPhase += dt * 6.5;

        // Wild looping/swooping acceleration so it zips crazily across the scenery!
        sb.vx += Math.cos(sb.curlPhase * 1.3) * 620 * dt;
        sb.vy += Math.sin(sb.curlPhase * 1.9) * 680 * dt;

        // Keep speed super fast & exhilarating (500..780 px/s)
        const spd = Math.hypot(sb.vx, sb.vy);
        if (spd < 500) {
          const s = 540 / Math.max(1, spd);
          sb.vx *= s;
          sb.vy *= s;
        } else if (spd > 780) {
          const s = 780 / spd;
          sb.vx *= s;
          sb.vy *= s;
        }

        sb.x += sb.vx * dt;
        sb.y += sb.vy * dt;

        // Bounce energetically off screen borders while active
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

        // Comet trail & flying sparkle snow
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

        // Check if player hit/intercepted the crazy snowball!
        if (pointer.inside) {
          // Check closest point on swept pointer segment (prevX,prevY) -> (x,y)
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
            // Big crystalline starburst!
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
      if (dist < 50 && pointer.speed > 40) {
        s.wobbleVel += Math.sign(pointer.vx || 1) * 5.8 * dt * 15;
        s.happyTimer = 1.6;
      }
      if (s.happyTimer > 0) s.happyTimer = Math.max(0, s.happyTimer - dt);

      const springAccel = -28 * s.wobble - 5.2 * s.wobbleVel + windX * 0.004;
      s.wobbleVel += springAccel * dt;
      s.wobble += s.wobbleVel * dt;
      s.wobble = Math.max(-0.45, Math.min(0.45, s.wobble));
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
            vx: isTrain ? 265 : isBus ? 145 : 195,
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

    // 5. Monster Spawning (slowed during super slow-mo too!)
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

    // Update active monsters using mDt (0.22x super slow mode for 10s after snowball hit!)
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

    // 6. Monster Projectiles (also slowed cleanly during super slow-mo!)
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
