import type { LevelDef, WeatherKind } from './types';
import type { SnowWorld } from './snow';

export class WeatherSystem {
  windX = 0;
  targetWindX = 0;
  blizzardIntensity = 0; // 0..1
  sleetActive = false;
  freezingSnap = false;
  currentKind: WeatherKind = 'powder';
  effectiveRate = 0;

  private gustTimer = 4.5;
  private gustDuration = 0;
  private snowAccumulator = 0;
  private sleetAccumulator = 0;
  private sleetPhaseTimer = 2.5;

  reset(level?: LevelDef): void {
    this.windX = 0;
    this.targetWindX = 0;
    this.blizzardIntensity = 0;
    this.sleetActive = Boolean(level && level.sleetChance >= 0.45);
    this.freezingSnap = this.sleetActive;
    this.currentKind = this.sleetActive ? 'sleet' : level && level.heavyRatio > 0.45 ? 'heavy' : 'powder';
    this.gustTimer = level && level.blizzardFreq >= 1 ? 3.5 : 5.5;
    this.gustDuration = 0;
    this.snowAccumulator = 0;
    this.sleetAccumulator = 0;
    this.sleetPhaseTimer = this.sleetActive ? 7.5 : 3.2;
    this.effectiveRate = level ? level.snowRate : 45;
  }

  update(dt: number, level: LevelDef, world: SnowWorld, zenMode: boolean): void {
    // Even in Zen Mode, respect the level's weather & fall rates so switching levels feels dramatically different!
    const rateScale = zenMode ? 0.8 : 1;

    // Gust / Blizzard cycle
    if (level.blizzardFreq > 0) {
      if (this.gustDuration > 0) {
        this.gustDuration -= dt;
        this.blizzardIntensity = Math.min(1, this.blizzardIntensity + dt * 0.75);
        if (this.gustDuration <= 0) {
          this.gustTimer = Math.max(4.5, 13 / level.blizzardFreq + Math.random() * 4.5);
          this.targetWindX = (Math.random() - 0.5) * level.windStrength * 0.25;
        }
      } else {
        this.gustTimer -= dt;
        this.blizzardIntensity = Math.max(0, this.blizzardIntensity - dt * 0.55);
        if (this.gustTimer <= 0) {
          this.gustDuration = 6.5 + Math.random() * 4.5;
          const dir = Math.random() < 0.5 ? 1 : -1;
          this.targetWindX = dir * level.windStrength;
        }
      }
    } else {
      this.blizzardIntensity = Math.max(0, this.blizzardIntensity - dt * 0.5);
      this.targetWindX = Math.sin(performance.now() * 0.0003) * Math.min(35, level.windStrength * 0.45);
    }

    this.windX += (this.targetWindX - this.windX) * Math.min(1, dt * 1.8);

    // Sleet cycle (triggers rapidly on sleet levels so ice visibly forms!)
    if (level.sleetChance > 0) {
      this.sleetPhaseTimer -= dt;
      if (this.sleetPhaseTimer <= 0) {
        this.sleetActive = !this.sleetActive ? Math.random() < Math.min(0.95, level.sleetChance + 0.35) : false;
        this.sleetPhaseTimer = this.sleetActive ? 6.5 + Math.random() * 4 : 4.5 + Math.random() * 4.5;
      }
    } else {
      this.sleetActive = false;
    }

    this.freezingSnap = this.blizzardIntensity > 0.3 || this.sleetActive;

    if (this.blizzardIntensity > 0.4) {
      this.currentKind = 'blizzard';
    } else if (this.sleetActive) {
      this.currentKind = 'sleet';
    } else if (level.heavyRatio > 0.45) {
      this.currentKind = 'heavy';
    } else {
      this.currentKind = 'powder';
    }

    // Spawn falling snow — dramatically distinct across levels and blizzards!
    // Level 4+ (where Air Blower is unlocked!) also spawns ultra-light airy pale-blue snow!
    const hasBlower = level.unlockedTools.includes('blower');
    this.effectiveRate = level.snowRate * rateScale * (1 + this.blizzardIntensity * 1.15);
    this.snowAccumulator += this.effectiveRate * dt;
    while (this.snowAccumulator >= 1) {
      this.snowAccumulator -= 1;
      const isBgFlake = Math.random() < 0.16;
      const isBlueSnow = !isBgFlake && hasBlower && Math.random() < 0.2;
      const isHeavy = !isBgFlake && !isBlueSnow && Math.random() < level.heavyRatio;
      const size = isBgFlake
        ? 1.5 + Math.random() * 1.2
        : isBlueSnow
          ? 2.8 + Math.random() * 2.2
          : isHeavy
            ? 3.4 + Math.random() * 2.8
            : 2.2 + Math.random() * 2.4;
      const speedY = isBgFlake
        ? 44 + Math.random() * 28
        : isBlueSnow
          ? 42 + Math.random() * 34 + this.blizzardIntensity * 30
          : (isHeavy ? 95 : 64) + Math.random() * 60 + this.blizzardIntensity * 55;
      const mass = isBgFlake ? 0 : isBlueSnow ? level.flakeMass * 0.95 : level.flakeMass * (isHeavy ? 1.45 : 1.0);

      world.spawnParticle(
        Math.random() * (world.width + 100) - 50,
        -10 - Math.random() * 18,
        this.windX * (isBlueSnow ? 0.92 : 0.68),
        speedY,
        size,
        isBlueSnow ? 'blue_snow' : isHeavy ? 'heavy_snow' : 'snow',
        18,
        mass,
        isBlueSnow ? 1.35 : isHeavy ? 0.65 : 0.9 + Math.random() * 0.35
      );
    }

    // Spawn fast freezing sleet streaks that build thick glowing cyan ice!
    if (this.sleetActive) {
      const sleetRate = (45 + level.sleetChance * 75) * rateScale;
      this.sleetAccumulator += sleetRate * dt;
      while (this.sleetAccumulator >= 1) {
        this.sleetAccumulator -= 1;
        world.spawnParticle(
          Math.random() * (world.width + 100) - 50,
          -14,
          this.windX + 70,
          360 + Math.random() * 120,
          2.4,
          'sleet',
          4.0,
          0.5,
          1
        );
      }
    }
  }

  getWeatherDisplay(): { icon: string; label: string; rateTag: string } {
    const rateTag =
      this.effectiveRate >= 210
        ? 'EXTREME'
        : this.effectiveRate >= 135
          ? 'HEAVY'
          : this.effectiveRate >= 80
            ? 'MODERATE'
            : 'GENTLE';

    switch (this.currentKind) {
      case 'blizzard':
        return { icon: '🌬', label: 'BLIZZARD GUST!', rateTag };
      case 'sleet':
        return { icon: '🧊', label: 'Freezing Sleet', rateTag };
      case 'heavy':
        return { icon: '❄', label: 'Heavy Wet Snow', rateTag };
      default:
        return { icon: '🌨', label: 'Soft Powder', rateTag };
    }
  }
}
