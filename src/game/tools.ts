import type { MonsterEntity, PointerState, ToolDef, ToolId } from './types';
import type { SnowWorld } from './snow';

export const TOOLS: ToolDef[] = [
  {
    id: 'rake',
    name: 'Broom',
    sprite: './sprites/tool_rake.png',
    key: '1',
    unlockLevel: 1,
    description: 'Clears SNOW smoothly, gently shaves Velvet Purple Snow layer-by-layer & opens Secret Caves!',
    radius: 56,
    color: '#e2e8f0',
  },
  {
    id: 'shovel',
    name: 'Shovel',
    sprite: './sprites/tool_shovel.png',
    key: '2',
    unlockLevel: 2,
    description: 'Heavy deep scoop for dense wet snow; flings clumps far.',
    radius: 46,
    color: '#38bdf8',
  },
  {
    id: 'salt',
    name: 'Salt',
    sprite: './sprites/tool_salt.png',
    key: '3',
    unlockLevel: 3,
    description: 'Melts lots of cyan ICE fast & nibbles a little snow! Reloads every 10s.',
    radius: 54,
    color: '#fbbf24',
  },
  {
    id: 'pick',
    name: 'Ice Pick',
    sprite: './sprites/tool_pick.png',
    key: '4',
    unlockLevel: 3,
    description: 'Precision Cryo Chisel — SHATTERS whole cyan black-ice slabs in one crystal crack!',
    radius: 48,
    color: '#0ea5e9',
  },
  {
    id: 'blower',
    name: 'Blower',
    sprite: './sprites/tool_blower.png',
    key: '5',
    unlockLevel: 4,
    description: 'Stronger! ONLY tool that blows ultra-light Blue Snow + blasts regular snow & Roof Avalanches!',
    radius: 82,
    color: '#7dd3fc',
  },
  {
    id: 'rcplow',
    name: 'RC Plow',
    sprite: './sprites/tool_rcplow.png',
    key: '6',
    unlockLevel: 5,
    description: 'Deploy an autonomous mini plow (limit: 3 per shift).',
    radius: 34,
    color: '#fb923c',
  },
  {
    id: 'thermal',
    name: 'Heater',
    sprite: './sprites/tool_thermal.png',
    key: '7',
    unlockLevel: 7,
    description: 'Blazing fire melts snow & ice fast + triggers Steam Blasts on Salt!',
    radius: 64,
    color: '#f97316',
  },
];

export function getToolDef(id: ToolId): ToolDef {
  return TOOLS.find((t) => t.id === id) ?? TOOLS[0];
}

export interface ToolAvailability {
  thermalReady: boolean;
  saltReady: boolean;
  feverActive?: boolean;
  steamBlastReady?: boolean;
  pickShatterReady?: boolean;
  upgrades?: {
    gildedBroom?: boolean;
    glacierPick?: boolean;
    twinBlower?: boolean;
  };
}

export interface ToolStepResult {
  snowRemoved: number;
  iceHit: boolean;
  blueSnowBlocked: boolean;
  purpleSnowBlocked: boolean;
  iceShattered: number;
  iceMelted: number;
  saltSprinkled: boolean;
  blowerActive: boolean;
  thermalActive: boolean;
  monstersHit: number;
  monstersDefeated: number;
  defeatedMonsters: Array<{ x: number; y: number; isLarge: boolean }>;
  steamBlastPos: { x: number; y: number } | null;
  cryoShatterPos: { x: number; y: number } | null;
  avalancheLaunch: { x: number; y: number; dir: 1 | -1 } | null;
}

export function applyTool(
  toolId: ToolId,
  pointer: PointerState,
  world: SnowWorld,
  monsters: MonsterEntity[],
  dt: number,
  availability: ToolAvailability
): ToolStepResult {
  const result: ToolStepResult = {
    snowRemoved: 0,
    iceHit: false,
    blueSnowBlocked: false,
    purpleSnowBlocked: false,
    iceShattered: 0,
    iceMelted: 0,
    saltSprinkled: false,
    blowerActive: false,
    thermalActive: false,
    monstersHit: 0,
    monstersDefeated: 0,
    defeatedMonsters: [],
    steamBlastPos: null,
    cryoShatterPos: null,
    avalancheLaunch: null,
  };

  if (!pointer.inside || toolId === 'rcplow') return result;

  // Respect Heater 5s OFF cooldown & Salt Shaker reload wait!
  if (toolId === 'thermal' && !availability.thermalReady) {
    // Emit faint cooling steam wisps while Heater is in its 5s OFF window
    if (Math.random() < dt * 10) {
      world.spawnParticle(
        pointer.x + pointer.facing * 12,
        pointer.y + 8,
        (Math.random() - 0.5) * 28,
        -35 - Math.random() * 25,
        3.5 + Math.random() * 2.5,
        'steam',
        0.55,
        0,
        0.2
      );
    }
    return result;
  }

  if (toolId === 'salt' && !availability.saltReady) {
    return result;
  }

  const tool = getToolDef(toolId);
  const feverScale = availability.feverActive ? 1.35 : 1.0;
  const broomUpgrade = toolId === 'rake' && availability.upgrades?.gildedBroom ? 1.22 : 1.0;
  const effRadius = tool.radius * feverScale * broomUpgrade;
  const segDx = pointer.x - pointer.prevX;
  const segDy = pointer.y - pointer.prevY;
  const segDist = Math.hypot(segDx, segDy);
  const isMoving = segDist > 0.8 || pointer.speed > 12;

  const active =
    toolId === 'salt' || toolId === 'blower' || toolId === 'thermal'
      ? pointer.down || isMoving
      : isMoving || pointer.down;

  if (!active) return result;

  const boost = (pointer.down ? 1.42 : 1.0) * (availability.feverActive ? 1.3 : 1.0);
  const speedNorm = Math.min(2.4, Math.max(0.65, pointer.speed / 280));
  const dirX = pointer.facing;

  // Emit directional particles right from the facing tip of the tool!
  if (toolId === 'salt') {
    result.saltSprinkled = true;
    const count = pointer.down ? 13 : 7;
    for (let i = 0; i < count; i++) {
      world.spawnParticle(
        pointer.x + dirX * 14 + (Math.random() - 0.5) * 28,
        pointer.y + 10 + (Math.random() - 0.5) * 12,
        pointer.vx * 0.22 + (Math.random() - 0.5) * 80,
        75 + Math.random() * 95,
        2.5 + Math.random() * 1.7,
        'salt',
        1.5,
        0,
        0.2
      );
    }
  } else if (toolId === 'blower') {
    result.blowerActive = true;
    const puffs = pointer.down ? 5 : 3;
    for (let i = 0; i < puffs; i++) {
      world.spawnParticle(
        pointer.x + dirX * 16 + (Math.random() - 0.5) * 14,
        pointer.y + (Math.random() - 0.5) * 16,
        dirX * (270 + Math.random() * 200),
        (Math.random() - 0.5) * 70,
        3.5 + Math.random() * 3.5,
        'wind_puff',
        0.34 + Math.random() * 0.16,
        0,
        0.1
      );
    }
  } else if (toolId === 'thermal') {
    // Blazing stronger fire plume shooting from facing torch tip!
    result.thermalActive = true;
    const flames = pointer.down ? 12 : 8;
    for (let i = 0; i < flames; i++) {
      world.spawnParticle(
        pointer.x + dirX * 16 + (Math.random() - 0.5) * 22,
        pointer.y + 10 + (Math.random() - 0.5) * 16,
        dirX * (55 + Math.random() * 95) + pointer.vx * 0.15,
        -10 + (Math.random() - 0.5) * 55,
        5.5 + Math.random() * 5.5,
        'flame',
        0.32 + Math.random() * 0.2,
        0,
        0.2
      );
    }
  }

  const steps = Math.min(16, Math.max(1, Math.ceil(segDist / 14)));
  const stepDt = dt / steps;

  for (let s = 0; s < steps; s++) {
    const t = steps === 1 ? 1 : (s + 1) / steps;
    const px = pointer.prevX + segDx * t;
    const py = pointer.prevY + segDy * t;

    for (const ledge of world.ledges) {
      if (px < ledge.x - effRadius || px > ledge.x + ledge.width + effRadius) continue;

      const minCol = Math.max(0, Math.floor((px - effRadius - ledge.x) / ledge.colWidth));
      const maxCol = Math.min(ledge.cols - 1, Math.ceil((px + effRadius - ledge.x) / ledge.colWidth));

      for (let i = minCol; i <= maxCol; i++) {
        const cx = ledge.x + (i + 0.5) * ledge.colWidth;
        const depth = world.getTotalDepth(ledge, i);
        if (depth <= 0.05) continue;

        const colBaseY = ledge.baseY[i];
        const surfaceY = colBaseY - depth;
        const dx = cx - px;
        const clampedY = Math.max(surfaceY, Math.min(colBaseY, py));
        const dy = py - clampedY;
        const dist = Math.hypot(dx, dy);
        if (dist > effRadius) continue;

        const falloff = Math.pow(1 - dist / effRadius, 0.65);

        // Ultra-light Pale-Blue Snow: ONLY the Air Blower (5) can blow it away!
        if (toolId !== 'blower' && ledge.blueSnow[i] > 0.5) {
          result.blueSnowBlocked = true;
          if (Math.random() < 0.14 / steps) {
            // Feather-light blue puff swirls gently right back down — needs the Blower!
            world.spawnParticle(
              cx,
              surfaceY - 2,
              (Math.random() - 0.5) * 65,
              -30 - Math.random() * 40,
              2.6,
              'blue_snow',
              0.42,
              0,
              1.1
            );
          }
        }

        // Velvet Purple Snow: ONLY the Broom (1) can gently shave it layer-by-layer!
        if (toolId !== 'rake' && ledge.purpleSnow[i] > 0.5) {
          result.purpleSnowBlocked = true;
          if (Math.random() < 0.12 / steps) {
            world.spawnParticle(
              cx,
              surfaceY - 2,
              (Math.random() - 0.5) * 50,
              -28 - Math.random() * 35,
              2.8,
              'purple_shaving',
              0.45,
              0,
              0.4
            );
          }
        }

        if (toolId === 'rake') {
          if (ledge.ice[i] > 0.6) {
            result.iceHit = true;
            if (Math.random() < 0.26 / steps) {
              world.spawnParticle(
                cx,
                surfaceY,
                pointer.vx * 0.35 + (Math.random() - 0.5) * 130,
                -90 - Math.random() * 90,
                2.5,
                'spark',
                0.4,
                0,
                0.1
              );
            }
            continue;
          }

          // Satisfying gentle shaving of Velvet Purple Snow (peels off a thin creamy layer each pass!)
          let shavedPurple = 0;
          if (ledge.purpleSnow[i] > 0.05) {
            shavedPurple = Math.min(
              ledge.purpleSnow[i],
              (3.1 + speedNorm * 2.5) * falloff * boost * (1 / Math.max(1, steps * 0.55))
            );
            ledge.purpleSnow[i] -= shavedPurple;
            result.snowRemoved += shavedPurple * 1.15;
            if (shavedPurple > 0.12 && Math.random() < 0.52 / steps + 0.18) {
              world.spawnParticle(
                cx,
                surfaceY + 1,
                pointer.vx * 0.42 + dirX * (62 + Math.random() * 88),
                -58 - Math.random() * 82 + pointer.vy * 0.12,
                2.8 + Math.random() * 2.6,
                'purple_shaving',
                1.25 + Math.random() * 0.55,
                0,
                0.55
              );
            }
          }

          const takePowder = Math.min(
            ledge.powder[i],
            Math.max(ledge.powder[i] * 0.85 * falloff, (11 + speedNorm * 14) * falloff * boost)
          );
          const takePacked = Math.min(ledge.packed[i], 3.2 * falloff * boost);
          ledge.powder[i] -= takePowder;
          ledge.packed[i] -= takePacked;
          const removed = takePowder + takePacked;
          result.snowRemoved += removed;

          if (removed > 0.3 && Math.random() < 0.42 / steps + 0.14) {
            world.spawnParticle(
              cx,
              surfaceY + 2,
              pointer.vx * 0.45 + dirX * (55 + Math.random() * 95),
              -60 - Math.random() * 95 + pointer.vy * 0.14,
              2.2 + Math.random() * 2.5,
              'spray',
              1.3 + Math.random() * 0.6,
              removed * 0.12,
              0.7
            );
          }
        } else if (toolId === 'shovel') {
          if (ledge.ice[i] > 0.6) {
            result.iceHit = true;
            const chip = Math.min(ledge.ice[i], 2.2 * falloff * boost);
            ledge.ice[i] -= chip;
            result.iceShattered += chip;
            result.snowRemoved += chip;
            if (Math.random() < 0.3 / steps) {
              world.spawnParticle(cx, surfaceY, dirX * 95, -135, 3.0, 'ice_shard', 0.75, 0, 0.2);
            }
            continue;
          }
          const takePowder = Math.min(ledge.powder[i], (14 + speedNorm * 12) * falloff * boost);
          const takePacked = Math.min(ledge.packed[i], (13 + speedNorm * 11) * falloff * boost);
          ledge.powder[i] -= takePowder;
          ledge.packed[i] -= takePacked;
          const removed = takePowder + takePacked;
          result.snowRemoved += removed;

          if (removed > 0.4 && Math.random() < 0.48 / steps + 0.14) {
            world.spawnParticle(
              cx,
              surfaceY + 2,
              pointer.vx * 0.55 + dirX * (150 + Math.random() * 165),
              -175 - Math.random() * 135,
              3.4 + Math.random() * 2.8,
              'clump',
              1.65 + Math.random() * 0.55,
              removed * 0.14,
              0.35
            );
          }
        } else if (toolId === 'salt') {
          // SALT: Melts MORE ice super fast, plus takes off a little snow!
          ledge.salt[i] = Math.min(1, ledge.salt[i] + 5.2 * stepDt * falloff * boost);
          ledge.wetness[i] = Math.max(0, ledge.wetness[i] - 3.8 * stepDt * falloff);
          const meltIce = Math.min(ledge.ice[i], 76 * stepDt * falloff * boost);
          const meltPow = Math.min(ledge.powder[i], 9.5 * stepDt * falloff * boost);
          const meltPack = Math.min(ledge.packed[i], 5.0 * stepDt * falloff * boost);
          ledge.ice[i] -= meltIce;
          ledge.powder[i] -= meltPow;
          ledge.packed[i] -= meltPack;
          const removed = meltIce + meltPow + meltPack;
          if (removed > 0.02) {
            ledge.wetSheen[i] = Math.min(1, ledge.wetSheen[i] + Math.min(0.65, removed * 0.22 + stepDt * 1.4));
          }
          result.iceMelted += meltIce;
          result.snowRemoved += removed;

          if (removed > 0.04 && Math.random() < 0.44) {
            world.spawnParticle(
              cx,
              surfaceY - 2,
              (Math.random() - 0.5) * 55,
              -45 - Math.random() * 55,
              2.6 + Math.random() * 2,
              meltIce > 0.02 ? 'fizz' : 'steam',
              0.55,
              0,
              0.2
            );
          }
        } else if (toolId === 'pick') {
          // CRYO ICE PICK: Shatters entire continuous cyan ice slabs in ONE crystal burst!
          if (ledge.ice[i] > 0.7) {
            if (availability.pickShatterReady && !result.cryoShatterPos) {
              const shatterRadius = availability.upgrades?.glacierPick ? 215 : 150;
              const sh = world.triggerCryoShatterAt(ledge, cx, shatterRadius);
              result.iceShattered += sh.iceShattered;
              result.snowRemoved += sh.totalRemoved;
              result.cryoShatterPos = { x: cx, y: surfaceY };
            } else {
              const chip = Math.min(ledge.ice[i], 14 * falloff * boost);
              ledge.ice[i] -= chip;
              result.iceShattered += chip;
              result.snowRemoved += chip;
            }
          } else {
            // Light chisel through packed snow
            const chipPk = Math.min(ledge.packed[i], 8 * falloff * boost);
            ledge.packed[i] -= chipPk;
            result.snowRemoved += chipPk;
          }
        } else if (toolId === 'blower') {
          if (ledge.ice[i] > 0.6) {
            result.iceHit = true;
            if (Math.random() < 0.12 / steps) {
              world.spawnParticle(cx, surfaceY - 2, dirX * 140, -60, 2.2, 'spark', 0.25, 0, 0.1);
            }
            continue;
          }

          const twinMult = availability.upgrades?.twinBlower ? 1.25 : 1.0;
          const pushCols = dirX * 3;
          const targetIdx = i + pushCols;
          // Stronger Blower! Effortlessly blasts ultra-light Blue Snow AND pushes more regular/packed snow!
          const blowBlue = Math.min(ledge.blueSnow[i], 160 * stepDt * falloff * boost * twinMult);
          const shiftPowder = Math.min(ledge.powder[i], 94 * stepDt * falloff * boost * twinMult);
          const liftPacked = Math.min(ledge.packed[i], 34 * stepDt * falloff * boost * twinMult);
          ledge.blueSnow[i] -= blowBlue;
          ledge.powder[i] -= shiftPowder;
          ledge.packed[i] -= liftPacked;

          if (targetIdx >= 0 && targetIdx < ledge.cols) {
            ledge.powder[targetIdx] += shiftPowder * 0.35;
            result.snowRemoved += blowBlue + shiftPowder * 0.65 + liftPacked;
          } else {
            result.snowRemoved += blowBlue + shiftPowder + liftPacked;
            // TOOL ALCHEMY #2: Blowing snow off an elevated roof edge launches a CONTROLLED ROOF AVALANCHE!
            const avThreshold = availability.upgrades?.twinBlower ? 0.32 : 0.55;
            if (
              !result.avalancheLaunch &&
              ledge.y < world.height * 0.72 &&
              blowBlue + shiftPowder + liftPacked > avThreshold
            ) {
              result.avalancheLaunch = {
                x: dirX > 0 ? ledge.x + ledge.width + 6 : ledge.x - 6,
                y: surfaceY,
                dir: dirX,
              };
            }
          }

          if (blowBlue + shiftPowder + liftPacked > 0.1 && Math.random() < 0.56) {
            world.spawnParticle(
              cx,
              surfaceY + 1,
              dirX * (280 + Math.random() * 220) + pointer.vx * 0.35,
              -105 - Math.random() * 125,
              2.4 + Math.random() * 2.4,
              blowBlue > 0.05 ? 'blue_snow' : 'spray',
              1.05 + Math.random() * 0.45,
              blowBlue > 0.05 ? 0 : 0.22,
              1.1
            );
          }
        } else if (toolId === 'thermal') {
          // TOOL ALCHEMY COMBO: Salt + Heater Flame = FLASH STEAM BLAST (210px vaporize!)
          if (availability.steamBlastReady && !result.steamBlastPos && ledge.salt[i] > 0.08 && depth > 0.25) {
            const blasted = world.triggerSteamBlastAt(ledge, cx, 210);
            result.snowRemoved += blasted;
            result.iceMelted += blasted * 0.6;
            result.steamBlastPos = { x: cx, y: surfaceY };
            // Shockwave damages & knocks back nearby monsters!
            for (const m of monsters) {
              if (!m.knockedOff && Math.hypot(m.x - cx, m.y - surfaceY) < 220) {
                m.hp -= 12;
                m.vx += Math.sign(m.x - cx || 1) * 320;
                m.hitFlash = 0.35;
                if (m.hp <= 0) {
                  m.knockedOff = true;
                  m.vy = -260;
                  result.monstersDefeated++;
                  result.defeatedMonsters.push({ x: m.x, y: m.y, isLarge: m.isLarge });
                }
              }
            }
            continue;
          }

          // STRONGER FIRE / HEATER: Melts BOTH ice & snow fast during its 7s ON window!
          const meltIce = Math.min(ledge.ice[i], 68 * stepDt * falloff * boost);
          const meltPacked = Math.min(ledge.packed[i], 105 * stepDt * falloff * boost);
          const meltPowder = Math.min(ledge.powder[i], 135 * stepDt * falloff * boost);
          ledge.ice[i] -= meltIce;
          ledge.packed[i] -= meltPacked;
          ledge.powder[i] -= meltPowder;
          ledge.wetness[i] = 0;
          const removed = meltIce + meltPacked + meltPowder;
          if (removed > 0.02) {
            ledge.wetSheen[i] = Math.min(1, ledge.wetSheen[i] + Math.min(0.85, removed * 0.25 + stepDt * 2.2));
          }
          result.iceMelted += meltIce + removed * 0.3;
          result.snowRemoved += removed;

          if (removed > 0.08 && Math.random() < 0.5) {
            world.spawnParticle(
              cx,
              surfaceY - 3,
              (Math.random() - 0.5) * 58,
              -68 - Math.random() * 82,
              6 + Math.random() * 6,
              'steam',
              0.9 + Math.random() * 0.45,
              0,
              0.45
            );
          }
        }
      }
    }
  }

  // Tool vs. Monsters interaction
  for (const m of monsters) {
    if (m.knockedOff) continue;
    const dist = Math.hypot(m.x - pointer.x, m.y - pointer.y);
    if (dist > m.radius + tool.radius * 1.15) continue;

    let dmg = 0;
    let pushX = dirX * 110;

    if (toolId === 'rake') {
      dmg = m.kind === 'gremlin' ? (speedNorm > 0.6 ? 5.5 : 2.2) * dt * 10 : 0.6 * dt * 6;
    } else if (toolId === 'shovel') {
      dmg = (m.kind === 'yeti' ? 3.2 : 4.2) * speedNorm * dt * 10;
      pushX = dirX * 220;
    } else if (toolId === 'salt') {
      dmg = m.kind === 'wraith' ? 11 * dt * 4 : 3.2 * dt * 4;
      pushX = dirX * 65;
    } else if (toolId === 'pick') {
      dmg = (m.kind === 'wraith' || m.kind === 'yeti' ? 12 : 6.5) * dt * 5;
      pushX = dirX * 210;
    } else if (toolId === 'blower') {
      dmg = m.kind === 'gremlin' || m.kind === 'elemental' ? 7.8 * dt * 5 : 3.0 * dt * 4;
      pushX = dirX * 485;
    } else if (toolId === 'thermal') {
      dmg = 22 * dt * 5; // Stronger fire melts monsters fast!
      pushX = dirX * 185;
    }

    if (dmg > 0) {
      m.hp -= dmg;
      m.vx += pushX * dt * 4.5;
      m.hitFlash = 0.25;
      result.monstersHit++;

      if (Math.random() < 0.45) {
        world.spawnParticle(
          m.x + (Math.random() - 0.5) * m.radius,
          m.y + (Math.random() - 0.5) * m.radius,
          dirX * (85 + Math.random() * 110),
          -95 - Math.random() * 85,
          toolId === 'thermal' ? 6 : 3,
          toolId === 'thermal' ? 'steam' : m.kind === 'wraith' ? 'ice_shard' : 'spray',
          0.65,
          0,
          0.3
        );
      }

      if (m.hp <= 0) {
        m.knockedOff = true;
        m.vx = dirX * 260;
        m.vy = -240;
        result.monstersDefeated++;
        result.defeatedMonsters.push({ x: m.x, y: m.y, isLarge: m.isLarge });
        for (let k = 0; k < 18; k++) {
          world.spawnParticle(
            m.x,
            m.y,
            (Math.random() - 0.5) * 240,
            -70 - Math.random() * 170,
            2.8 + Math.random() * 3,
            m.kind === 'wraith' || m.kind === 'elemental' ? 'ice_shard' : 'spray',
            0.95,
            0,
            0.3
          );
        }
      }
    }
  }

  return result;
}
