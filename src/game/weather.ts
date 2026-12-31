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
  private intervalActive = false;
  private intervalTimer = 10;
  private isIntervalLevel = false;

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
    this.isIntervalLevel = Boolean(level?.intervalSnow);
    this.intervalActive = false;
    this.intervalTimer = level?.intervalSnow ? level.intervalSnow.quietSec : 10;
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

    // Spawn falling snow — supports calm periodic Interval Snowfall (Town 2 Deep Violet Drift!)
    const hasBlower = level.unlockedTools.includes('blower');
    const hasPurple = Boolean(level.initialPurpleRatio && level.initialPurpleRatio > 0);
    if (level.intervalSnow) {
      this.intervalTimer -= dt;
      if (this.intervalTimer <= 0) {
        this.intervalActive = !this.intervalActive;
        this.intervalTimer = this.intervalActive ? level.intervalSnow.flurrySec : level.intervalSnow.quietSec;
      }
      this.effectiveRate = this.intervalActive ? level.intervalSnow.rate * rateScale : 3.5;
    } else {
      this.effectiveRate = level.snowRate * rateScale * (1 + this.blizzardIntensity * 1.15);
    }

    this.snowAccumulator += this.effectiveRate * dt;
    while (this.snowAccumulator >= 1) {
      this.snowAccumulator -= 1;
      // During quiet pauses on Interval Snow levels, only drift ambient scenic flakes (zero accumulation!)
      const isQuietAmbient = Boolean(level.intervalSnow && !this.intervalActive);
      const isBgFlake = isQuietAmbient || Math.random() < 0.16;
      const purpleProb = level.intervalSnow?.purpleChance ?? (hasPurple ? 0.22 : 0);
      const isPurpleSnow = !isBgFlake && purpleProb > 0 && Math.random() < purpleProb;
      const isBlueSnow = !isBgFlake && !isPurpleSnow && hasBlower && !level.intervalSnow && Math.random() < 0.2;
      const isHeavy = !isBgFlake && !isPurpleSnow && !isBlueSnow && Math.random() < level.heavyRatio;
      const size = isBgFlake
        ? 1.5 + Math.random() * 1.2
        : isPurpleSnow
          ? 3.0 + Math.random() * 2.2
          : isBlueSnow
            ? 2.8 + Math.random() * 2.2
            : isHeavy
              ? 3.4 + Math.random() * 2.8
              : 2.2 + Math.random() * 2.4;
      const speedY = isBgFlake
        ? 38 + Math.random() * 24
        : isPurpleSnow
          ? 38 + Math.random() * 26
          : isBlueSnow
            ? 42 + Math.random() * 34 + this.blizzardIntensity * 30
            : (isHeavy ? 95 : 64) + Math.random() * 60 + this.blizzardIntensity * 55;
      const mass = isBgFlake
        ? 0
        : isPurpleSnow
          ? level.flakeMass * 0.9
          : isBlueSnow
            ? level.flakeMass * 0.95
            : level.flakeMass * (isHeavy ? 1.45 : 1.0);

      world.spawnParticle(
        Math.random() * (world.width + 100) - 50,
        -10 - Math.random() * 18,
        this.windX * (isBlueSnow ? 0.92 : 0.68),
        speedY,
        size,
        isPurpleSnow ? 'purple_snow' : isBlueSnow ? 'blue_snow' : isHeavy ? 'heavy_snow' : 'snow',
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
    if (this.isIntervalLevel) {
      return this.intervalActive
        ? { icon: '💜', label: 'Slow Purple Flurry', rateTag: 'SLOW' }
        : { icon: '🌙', label: 'Calm Interval Pause', rateTag: 'PAUSE' };
    }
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
