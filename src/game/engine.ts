import type {
  BlastRing,
  CabinHideoutState,
  FloatingPopup,
  HudSnapshot,
  LevelDef,
  PlayerCosmetics,
  PointerState,
  ShiftSummary,
  ToolCharmId,
  ToolHandleId,
  ToolId,
  ToolTrailId,
  TruckPaintId,
  TruckTopperId,
  VillageUpgradeId,
} from './types';
import { createDailyBlizzardLevel, getTodayDateKey, LEVELS } from './levels';
import {
  createDefaultCosmetics,
  TOOL_CHARMS,
  TOOL_HANDLES,
  TOOL_TRAILS,
  TRUCK_PAINTS,
  TRUCK_TOPPERS,
  VILLAGE_UPGRADES,
} from './village';
import { SnowWorld } from './snow';
import { WeatherSystem } from './weather';
import { EntityManager } from './entities';
import { applyTool, TOOLS } from './tools';
import { GameRenderer } from './renderer';
import { SoundEngine } from './audio';
import { SpriteBank } from './sprites';
import type { BonusGame, BonusHudInfo, BonusId } from './bonus/bonusTypes';
import { BobsledBonusGame } from './bonus/bobsledBonus';
import { FinaleBonusGame } from './bonus/finaleBonus';
import { SecretDriveBonusGame } from './bonus/secretDriveBonus';
import { AvalancheBonusGame } from './bonus/avalancheBonus';
import { TrainBonusGame } from './bonus/trainBonus';
import { SiegeBonusGame } from './bonus/siegeBonus';
import { IcebreakerBonusGame } from './bonus/icebreakerBonus';

export interface ProgressData {
  completedLevels: number[];
  bestScores: Record<number, number>;
  bestStars: Record<number, number>;
  secretsFound: number[];
  bankWarmth: number;
  upgrades: VillageUpgradeId[];
  snowglobes: string[];
  dailyBestScores: Record<string, number>;
  cosmetics: PlayerCosmetics;
}

const STORAGE_KEY = 'snowdrift_progress_v1';
const PLOW_TRUCK_COOLDOWN_SEC = 18;
const PLAYER_MAX_HP = 3;
const THERMAL_ON_DURATION = 7; // 7s ON
const THERMAL_OFF_COOLDOWN = 5; // 5s OFF
const SALT_SHAKER_CYCLE = 10; // Refill every 10s of use
const SALT_RELOAD_WAIT = 3.5; // Wait while salt loads into shaker
const MONSTER_SLOW_DURATION = 10; // 10s super slow-mo when crazy snowball is hit!

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onBonusHudUpdate: (info: BonusHudInfo | null) => void;
  onToast: (message: string) => void;
  onShiftEnd: (
    won: boolean,
    level: LevelDef,
    score: number,
    failReason?: string,
    summary?: ShiftSummary
  ) => void;
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;

  readonly world = new SnowWorld();
  readonly weather = new WeatherSystem();
  readonly entities = new EntityManager();
  readonly renderer = new GameRenderer();
  readonly audio = new SoundEngine();
  readonly sprites = new SpriteBank();

  private bobsledBonus = new BobsledBonusGame();
  private finaleBonus = new FinaleBonusGame();
  private secretDriveBonus = new SecretDriveBonusGame();
  private avalancheBonus = new AvalancheBonusGame();
  private trainBonus = new TrainBonusGame();
  private siegeBonus = new SiegeBonusGame();
  private icebreakerBonus = new IcebreakerBonusGame();
  activeBonus: BonusGame | null = null;
  private bonusRewarded = false;
  private customLevel: LevelDef | null = null;

  levelIndex = 0;
  zenMode = false;
  paused = false;
  ended = false;
  activeTool: ToolId = 'rake';

  score = 0;
  combo = 1;
  hp = PLAYER_MAX_HP;
  private invulnTimer = 0;
  private damageFlash = 0;
  private comboTimer = 0;
  private timeRemaining = 22;
  /** Seconds remaining before Heavy Plow Truck can be summoned again (0 = ready!) */
  private plowCooldown = 0;
  private thermalFuel = THERMAL_ON_DURATION;
  private thermalCooldown = 0;
  private saltSupply = SALT_SHAKER_CYCLE;
  private saltReloadTimer = 0;
  private monsterSlowTimer = 0;
  private broomFinishActive = false;
  private broomFinishProgress = 0;
  private broomNudgeCooldown = 0;
  private blueSnowNudgeCooldown = 0;
  private purpleSnowNudgeCooldown = 0;
  private trailSpawnAccumulator = 0;
  private squallDamageCooldown = 0;

  cabinHideout: CabinHideoutState = {
    active: false,
    x: 0,
    y: 0,
    width: 126,
    height: 102,
    playerInside: false,
    doorOpen: 0,
    squallPhase: 'calm',
    squallTimer: 16,
    squallIntensity: 0,
  };
  private activeCanvasPointerId: number | null = null;
  private shakeMag = 0;

  // Phase 1 Dopamine & Game-Feel Juice State
  private popups: FloatingPopup[] = [];
  private blastRings: BlastRing[] = [];
  private nextPopupId = 1;
  private hitStopTimer = 0;
  private feverCharge = 0; // 0..100
  private feverTimer = 0; // 0..7s active Sunbreak Fever
  private steamBlastCooldown = 0;
  private streakAccumulator = 0;
  private pentatonicStep = 0;
  private dangerLevel = 0; // 0..1 smooth frost-creep intensity
  private wasInDanger = false;
  private clutchCooldown = 0;

  // Phase 2 & 3: Mastery Telemetry, Tool Alchemy & Village State
  private peakLoadPct = 0;
  private damageTaken = 0;
  private combosTriggered = 0;
  private secretFoundThisRun = false;
  private pickShatterCooldown = 0;
  private avalancheCooldown = 0;
  private cocoaFlares = 0;
  private nextFlareScoreMilestone = 2500;
  private frostBowTimer = 0;
  private frostBowEarnedThisRun = false;
  private runBankedWarmth = 0;

  private elapsed = 0;
  private lastHudPush = 0;
  private rafId = 0;
  private lastFrameTime = 0;

  private keys = {
    left: false,
    right: false,
    up: false,
    down: false,
    space: false,
  };

  progress: ProgressData = {
    completedLevels: [],
    bestScores: {},
    bestStars: {},
    secretsFound: [],
    bankWarmth: 0,
    upgrades: [],
    snowglobes: [],
    dailyBestScores: {},
    cosmetics: createDefaultCosmetics(),
  };

  pointer: PointerState = {
    x: 0,
    y: 0,
    prevX: 0,
    prevY: 0,
    vx: 0,
    vy: 0,
    speed: 0,
    facing: 1,
    isTouch: false,
    down: false,
    inside: false,
  };

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D Canvas context unavailable');
    this.ctx = ctx;
    this.callbacks = callbacks;

    this.loadProgress();
    this.resize(false);
    this.bindEvents();
    this.loadLevel(0, false);
  }

  get currentLevel(): LevelDef {
    return this.customLevel ?? LEVELS[this.levelIndex] ?? LEVELS[0];
  }

  get isDailyChallenge(): boolean {
    return this.customLevel !== null;
  }

  getTimeRemaining(): number {
    return this.timeRemaining;
  }

  hasUpgrade(id: VillageUpgradeId): boolean {
    return this.progress.upgrades.includes(id);
  }

  buyUpgrade(id: VillageUpgradeId, cost: number): boolean {
    if (this.hasUpgrade(id)) return false;
    if (this.progress.bankWarmth < cost) return false;
    this.progress.bankWarmth -= cost;
    this.progress.upgrades.push(id);
    this.saveProgress();
    this.audio.playChordBurst(true);
    this.pushHud();
    return true;
  }

  buyOrEquipHandle(id: ToolHandleId, cost: number): 'equipped' | 'bought' | 'cant_afford' {
    const c = this.progress.cosmetics;
    if (c.ownedHandles.includes(id)) {
      c.equippedHandle = id;
      this.saveProgress();
      this.audio.playChime(1.05);
      this.pushHud();
      return 'equipped';
    }
    if (this.progress.bankWarmth < cost) return 'cant_afford';
    this.progress.bankWarmth -= cost;
    c.ownedHandles.push(id);
    c.equippedHandle = id;
    this.saveProgress();
    this.audio.playChordBurst(true);
    this.pushHud();
    return 'bought';
  }

  buyOrEquipTrail(id: ToolTrailId, cost: number): 'equipped' | 'bought' | 'cant_afford' {
    const c = this.progress.cosmetics;
    if (c.ownedTrails.includes(id)) {
      c.equippedTrail = id;
      this.saveProgress();
      this.audio.playChime(1.1);
      this.pushHud();
      return 'equipped';
    }
    if (this.progress.bankWarmth < cost) return 'cant_afford';
    this.progress.bankWarmth -= cost;
    c.ownedTrails.push(id);
    c.equippedTrail = id;
    this.saveProgress();
    this.audio.playChordBurst(true);
    this.pushHud();
    return 'bought';
  }

  buyOrEquipCharm(id: ToolCharmId, cost: number): 'equipped' | 'bought' | 'cant_afford' {
    const c = this.progress.cosmetics;
    if (c.ownedCharms.includes(id)) {
      c.equippedCharm = id;
      this.saveProgress();
      this.audio.playChime(1.15);
      this.pushHud();
      return 'equipped';
    }
    if (this.progress.bankWarmth < cost) return 'cant_afford';
    this.progress.bankWarmth -= cost;
    c.ownedCharms.push(id);
    c.equippedCharm = id;
    this.saveProgress();
    this.audio.playChordBurst(true);
    this.pushHud();
    return 'bought';
  }

  buyOrEquipTruckPaint(id: TruckPaintId, cost: number): 'equipped' | 'bought' | 'cant_afford' {
    const c = this.progress.cosmetics;
    if (c.ownedTruckPaints.includes(id)) {
      c.equippedTruckPaint = id;
      this.saveProgress();
      this.audio.playChime(1.0);
      this.pushHud();
      return 'equipped';
    }
    if (this.progress.bankWarmth < cost) return 'cant_afford';
    this.progress.bankWarmth -= cost;
    c.ownedTruckPaints.push(id);
    c.equippedTruckPaint = id;
    this.saveProgress();
    this.audio.playChordBurst(true);
    this.pushHud();
    return 'bought';
  }

  buyOrEquipTruckTopper(id: TruckTopperId, cost: number): 'equipped' | 'bought' | 'cant_afford' {
    const c = this.progress.cosmetics;
    if (c.ownedTruckToppers.includes(id)) {
      c.equippedTruckTopper = id;
      this.saveProgress();
      this.audio.playChime(1.15);
      this.pushHud();
      return 'equipped';
    }
    if (this.progress.bankWarmth < cost) return 'cant_afford';
    this.progress.bankWarmth -= cost;
    c.ownedTruckToppers.push(id);
    c.equippedTruckTopper = id;
    this.saveProgress();
    this.audio.playChordBurst(true);
    this.pushHud();
    return 'bought';
  }

  setTruckName(raw: string): void {
    this.progress.cosmetics.truckName = raw.trim().slice(0, 14).toUpperCase();
    this.saveProgress();
  }

  private hasAffordableShopItem(): boolean {
    const bank = this.progress.bankWarmth;
    const c = this.progress.cosmetics;
    if (VILLAGE_UPGRADES.some((u) => !this.hasUpgrade(u.id) && bank >= u.cost)) return true;
    if (TOOL_HANDLES.some((h) => !c.ownedHandles.includes(h.id) && bank >= h.cost)) return true;
    if (TOOL_TRAILS.some((t) => !c.ownedTrails.includes(t.id) && bank >= t.cost)) return true;
    if (TOOL_CHARMS.some((ch) => !c.ownedCharms.includes(ch.id) && bank >= ch.cost)) return true;
    if (TRUCK_PAINTS.some((p) => !c.ownedTruckPaints.includes(p.id) && bank >= p.cost)) return true;
    if (TRUCK_TOPPERS.some((tp) => !c.ownedTruckToppers.includes(tp.id) && bank >= tp.cost)) return true;
    return false;
  }

  private positionCabinHideout(): void {
    // Intimate country scale: larger, cozy timber cabin perched proudly on the snowy right pond knoll!
    const cabW = Math.round(Math.min(278, Math.max(170, this.world.width * 0.22)));
    const cabH = Math.round(cabW * 0.73);
    this.cabinHideout.width = cabW;
    this.cabinHideout.height = cabH;
    this.cabinHideout.x = Math.round(this.world.width - cabW * 0.54 - 12);
    this.cabinHideout.y = Math.round(this.world.height * 0.845);
  }

  unlockSnowglobe(id: string): void {
    if (this.progress.snowglobes.includes(id)) return;
    this.progress.snowglobes.push(id);
    this.saveProgress();
  }

  private getThermalMaxFuel(): number {
    return this.hasUpgrade('copper_heater') ? 9 : THERMAL_ON_DURATION;
  }

  private bankNewScore(): void {
    const delta = Math.max(0, Math.floor(this.score) - this.runBankedWarmth);
    if (delta > 0) {
      this.runBankedWarmth += delta;
      // Convert 40% of arcade shift score into Village Bank Warmth so store items feel genuinely rewarding to earn!
      this.progress.bankWarmth += Math.max(1, Math.round(delta * 0.4));
      this.saveProgress();
    }
  }

  deployCocoaFlare(): void {
    if (this.activeBonus || this.paused) return;
    if (this.cocoaFlares <= 0) {
      this.callbacks.onToast('☕ Earn 2,500 Warmth or uncover a Buried Thermos to get a Hot Cocoa Flare!');
      return;
    }
    const pos = this.entities.deployCocoaFlare(this.world);
    if (pos) {
      this.cocoaFlares--;
      this.audio.playChordBurst(false);
      this.audio.triggerHaptic(15);
      this.addBlastRing(pos.x, pos.y - 12, 145, '#fbbf24');
      this.addPopup(pos.x, pos.y - 34, '☕ COCOA FLARE!', '#fde68a', 1.25);
      this.callbacks.onToast('☕ Hot Cocoa Flare deployed! Melting snow & supercharging Helpers for 6.5s!');
      this.pushHud();
    }
  }

  private addPopup(x: number, y: number, text: string, color: string, scale = 1): void {
    const cx = Math.max(96, Math.min(this.world.width - 96, x));
    const cy = Math.max(88, Math.min(this.world.height - 110, y));
    this.popups.push({
      id: this.nextPopupId++,
      x: cx,
      y: cy,
      text,
      color,
      scale,
      life: 0,
      maxLife: 1.35,
    });
    if (this.popups.length > 18) this.popups.shift();
  }

  private addBlastRing(x: number, y: number, maxRadius: number, color: string): void {
    this.blastRings.push({
      x,
      y,
      radius: 16,
      maxRadius,
      color,
      life: 0,
      maxLife: 0.48,
    });
    if (this.blastRings.length > 12) this.blastRings.shift();
  }

  private awardLevelSecret(x: number, y: number, label: string): void {
    if (this.secretFoundThisRun) return;
    this.secretFoundThisRun = true;
    const lvlId = this.currentLevel.id;
    if (!this.progress.secretsFound.includes(lvlId)) {
      this.progress.secretsFound.push(lvlId);
      this.saveProgress();
    }
    this.score += 750;
    this.audio.playChordBurst(true);
    this.audio.triggerHaptic(22);
    this.addBlastRing(x, y, 185, '#fde047');
    this.addPopup(x, y - 16, `🔑 SECRET! +750`, '#fef08a', 1.38);
    this.callbacks.onToast(`🔑 HIDDEN SECRET FOUND: ${label}! (+750 Warmth)`);
  }

  private buildShiftSummary(): ShiftSummary {
    const lvl = this.currentLevel;
    const star1 = true;
    const star2 = this.peakLoadPct < 65;
    const star3 = this.damageTaken === 0 && this.combosTriggered >= 1;
    const stars = (star1 ? 1 : 0) + (star2 ? 1 : 0) + (star3 ? 1 : 0);
    const secretFound = this.secretFoundThisRun || this.progress.secretsFound.includes(lvl.id);
    return {
      stars,
      star1,
      star2,
      star3,
      peakLoadPct: this.peakLoadPct,
      damageTaken: this.damageTaken,
      combosTriggered: this.combosTriggered,
      secretFound,
      secretLabel: lvl.secretHint,
    };
  }

  getUnlockedTools(): ToolId[] {
    if (this.zenMode) {
      return TOOLS.map((t) => t.id);
    }
    return this.currentLevel.unlockedTools;
  }

  start(): void {
    this.lastFrameTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;
      this.step(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop(): void {
    cancelAnimationFrame(this.rafId);
  }

  startBonus(id: BonusId): void {
    this.paused = false;
    this.ended = false;
    this.bonusRewarded = false;
    const map: Record<BonusId, BonusGame> = {
      bobsled: this.bobsledBonus,
      finale: this.finaleBonus,
      cave: this.secretDriveBonus,
      avalanche: this.avalancheBonus,
      train: this.trainBonus,
      siege: this.siegeBonus,
      icebreaker: this.icebreakerBonus,
    };
    this.activeBonus = map[id];
    this.activeBonus.reset();
    this.canvas.classList.add('bonus-cursor');
    this.audio.playWhoosh();
    this.callbacks.onBonusHudUpdate(this.activeBonus.getHudInfo());
  }

  resetActiveBonus(): void {
    if (!this.activeBonus) return;
    this.bonusRewarded = false;
    this.activeBonus.reset();
  }

  startDailyBlizzard(): void {
    this.customLevel = createDailyBlizzardLevel();
    this.zenMode = false;
    this.loadLevelInternal(true);
  }

  setDrivePedals(gas: boolean, brake: boolean): void {
    this.secretDriveBonus.touchGas = gas;
    this.secretDriveBonus.touchBrake = brake;
  }

  exitBonus(loadLevelIdx?: number): void {
    this.activeBonus = null;
    this.secretDriveBonus.touchGas = false;
    this.secretDriveBonus.touchBrake = false;
    this.canvas.classList.remove('bonus-cursor');
    this.audio.silenceContinuous();
    this.callbacks.onBonusHudUpdate(null);
    if (loadLevelIdx !== undefined) {
      this.loadLevel(loadLevelIdx, true);
    } else {
      this.paused = false;
      this.pushHud();
    }
  }

  loadLevel(index: number, showToast = true): void {
    this.customLevel = null;
    this.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, index));
    this.loadLevelInternal(showToast);
  }

  private loadLevelInternal(showToast = true): void {
    this.activeBonus = null;
    this.canvas.classList.remove('bonus-cursor');
    this.callbacks.onBonusHudUpdate(null);

    const level = this.currentLevel;

    this.ended = false;
    this.paused = false;
    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.hp = PLAYER_MAX_HP;
    this.invulnTimer = 0;
    this.damageFlash = 0;
    this.timeRemaining = level.durationSec;
    this.plowCooldown = 0;
    this.thermalFuel = this.getThermalMaxFuel();
    this.thermalCooldown = 0;
    this.saltSupply = SALT_SHAKER_CYCLE;
    this.saltReloadTimer = 0;
    this.monsterSlowTimer = 0;
    this.broomFinishActive = false;
    this.broomFinishProgress = 0;
    this.broomNudgeCooldown = 0;
    this.blueSnowNudgeCooldown = 0;
    this.purpleSnowNudgeCooldown = 0;
    this.squallDamageCooldown = 0;
    this.cabinHideout.active = Boolean(level.cabinHideout);
    this.cabinHideout.playerInside = false;
    this.cabinHideout.doorOpen = 0;
    this.cabinHideout.squallPhase = 'calm';
    this.cabinHideout.squallTimer = level.extremeSquallInterval ? Math.max(9, level.extremeSquallInterval * 0.65) : 9999;
    this.cabinHideout.squallIntensity = 0;
    this.positionCabinHideout();
    this.shakeMag = 0;
    this.popups = [];
    this.blastRings = [];
    this.hitStopTimer = 0;
    this.feverCharge = 0;
    this.feverTimer = 0;
    this.steamBlastCooldown = 0;
    this.pickShatterCooldown = 0;
    this.avalancheCooldown = 0;
    this.cocoaFlares = (level.id >= 3 || this.zenMode ? 1 : 0) + (this.hasUpgrade('festive_square') ? 1 : 0);
    this.nextFlareScoreMilestone = 2500;
    this.frostBowTimer = 0;
    this.frostBowEarnedThisRun = false;
    this.runBankedWarmth = 0;
    this.streakAccumulator = 0;
    this.pentatonicStep = 0;
    this.dangerLevel = 0;
    this.wasInDanger = false;
    this.clutchCooldown = 0;
    this.peakLoadPct = 0;
    this.damageTaken = 0;
    this.combosTriggered = 0;
    this.secretFoundThisRun = false;

    const unlocked = this.getUnlockedTools();
    if (!unlocked.includes(this.activeTool)) {
      this.activeTool = unlocked[0] ?? 'rake';
    }

    this.weather.reset(level);
    this.world.clearParticles();
    this.world.buildLedges(level.ledges, this.world.width, this.world.height, false);
    const bluePatches = level.unlockedTools.includes('blower') && !level.intervalSnow ? 2 : 0;
    this.world.seedInitialDrift(
      level.initialDepth ?? 15,
      level.heavyRatio,
      level.initialIcePatches,
      bluePatches,
      level.initialPurpleRatio ?? 0
    );
    this.entities.resetForLevel(level, this.world);

    if (showToast && level.unlockMessage) {
      this.callbacks.onToast(level.unlockMessage);
    } else if (showToast) {
      this.callbacks.onToast(`${level.id}. ${level.name} — ${level.subtitle}`);
    }

    this.pushHud();
  }

  setZenMode(enabled: boolean): void {
    this.zenMode = enabled;
    this.ended = false;
    this.paused = false;
    if (enabled) {
      this.entities.monsters = [];
      this.entities.projectiles = [];
      this.hp = PLAYER_MAX_HP;
      this.callbacks.onToast('Zen Mode ON — All tools unlocked & no fail state! Switch levels for faster storms & ice.');
    } else {
      this.loadLevel(this.levelIndex, false);
      this.callbacks.onToast('Shift Mode ON — Survive the storm, dodge monsters & keep snow load below 100%!');
    }
    this.pushHud();
  }

  selectTool(toolId: ToolId): void {
    if (!this.getUnlockedTools().includes(toolId)) return;
    this.activeTool = toolId;
    this.pushHud();
  }

  summonPlowTruck(): void {
    if (this.activeBonus) return;
    if (!this.currentLevel.allowPlowTruck && !this.zenMode) return;
    if (this.plowCooldown > 0) {
      this.callbacks.onToast(`Heavy Plow Truck recharging — ${Math.ceil(this.plowCooldown)}s left (1 per 18s).`);
      return;
    }
    if (this.entities.summonPlowTruck(this.world)) {
      this.plowCooldown = PLOW_TRUCK_COOLDOWN_SEC;
      this.shakeMag = 8;
      this.audio.playTruckHorn();
      this.audio.playThud();
      this.callbacks.onToast('Heavy Plow Truck roaring through! Next truck available in 18s.');
      this.pushHud();
    }
  }

  private step(dt: number): void {
    this.elapsed += dt;

    const dx = this.pointer.x - this.pointer.prevX;
    const dy = this.pointer.y - this.pointer.prevY;
    if (dx > 1.5) {
      this.pointer.facing = 1; // Traveling right -> tool faces right!
    } else if (dx < -1.5) {
      this.pointer.facing = -1; // Traveling right-to-left -> tool faces left!
    }
    const instVx = dx / dt;
    const instVy = dy / dt;
    this.pointer.vx += (instVx - this.pointer.vx) * Math.min(1, dt * 18);
    this.pointer.vy += (instVy - this.pointer.vy) * Math.min(1, dt * 18);
    this.pointer.speed = Math.hypot(this.pointer.vx, this.pointer.vy);

    if (this.shakeMag > 0) this.shakeMag = Math.max(0, this.shakeMag - dt * 22);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);

    if (this.paused) {
      this.pointer.prevX = this.pointer.x;
      this.pointer.prevY = this.pointer.y;
      this.audio.silenceContinuous();
      return;
    }

    // BONUS GAME LOOP
    if (this.activeBonus) {
      const steerX = this.pointer.inside
        ? Math.max(-1, Math.min(1, (this.pointer.x / Math.max(1, this.world.width) - 0.5) * 2))
        : 0;
      const steerY = this.pointer.inside
        ? Math.max(-1, Math.min(1, (this.pointer.y / Math.max(1, this.world.height) - 0.5) * 2))
        : 0;

      const audioEvents = this.activeBonus.update(
        dt,
        {
          steerX,
          steerY,
          pointerX: this.pointer.x,
          pointerY: this.pointer.y,
          pointerSpeed: this.pointer.speed,
          // In Secret Cave icy drive, touch steering uses dedicated GAS/BRAKE pedals so steering never jams gas on curves!
          pointerDown:
            this.activeBonus.id === 'cave'
              ? this.pointer.down && !this.pointer.isTouch
              : this.pointer.down,
          leftKey: this.keys.left,
          rightKey: this.keys.right,
          upKey: this.keys.up,
          downKey: this.keys.down,
          actionKey: this.keys.space,
        },
        this.world.width,
        this.world.height
      );

      this.pointer.prevX = this.pointer.x;
      this.pointer.prevY = this.pointer.y;
      this.audio.updateBonusAudio(dt, audioEvents);

      if (this.elapsed - this.lastHudPush > 0.08) {
        this.lastHudPush = this.elapsed;
        const info = this.activeBonus.getHudInfo();
        if (info.finished && !info.failed && !this.bonusRewarded) {
          this.bonusRewarded = true;
          this.progress.bankWarmth += Math.round(info.score * 0.5);
          const globeMap: Partial<Record<BonusId, string>> = {
            avalanche: 'dynamite_ace',
            train: 'train_conductor',
            siege: 'fort_defender',
            icebreaker: 'arctic_captain',
            cave: 'secret_cabin',
          };
          const gid = globeMap[this.activeBonus.id];
          if (gid) this.unlockSnowglobe(gid);
          this.saveProgress();
        }
        this.callbacks.onBonusHudUpdate(info);
      }
      return;
    }

    const level = this.currentLevel;
    // Slow all screens past the midpoint (Levels 5–8) down by 20%!
    const latePace = level.id >= 5 ? 0.8 : 1.0;

    // Step floating popups & shockwave rings every frame (even across micro hit-stop!)
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life += dt;
      p.y -= 42 * dt;
      if (p.life >= p.maxLife) this.popups.splice(i, 1);
    }
    for (let i = this.blastRings.length - 1; i >= 0; i--) {
      const br = this.blastRings[i];
      br.life += dt;
      const t = Math.min(1, br.life / br.maxLife);
      br.radius = 16 + (br.maxRadius - 16) * (1 - Math.pow(1 - t, 3));
      if (br.life >= br.maxLife) this.blastRings.splice(i, 1);
    }

    // 40ms Hit-Stop micro-freeze on huge impacts (Steam Blast, Boss KO, Crazy Snowball!)
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return;
    }

    if (this.steamBlastCooldown > 0) this.steamBlastCooldown = Math.max(0, this.steamBlastCooldown - dt);
    if (this.pickShatterCooldown > 0) this.pickShatterCooldown = Math.max(0, this.pickShatterCooldown - dt);
    if (this.avalancheCooldown > 0) this.avalancheCooldown = Math.max(0, this.avalancheCooldown - dt);
    if (this.frostBowTimer > 0) this.frostBowTimer = Math.max(0, this.frostBowTimer - dt);
    if (this.clutchCooldown > 0) this.clutchCooldown = Math.max(0, this.clutchCooldown - dt);
    if (this.blueSnowNudgeCooldown > 0) this.blueSnowNudgeCooldown = Math.max(0, this.blueSnowNudgeCooldown - dt);
    if (this.purpleSnowNudgeCooldown > 0) this.purpleSnowNudgeCooldown = Math.max(0, this.purpleSnowNudgeCooldown - dt);
    if (this.squallDamageCooldown > 0) this.squallDamageCooldown = Math.max(0, this.squallDamageCooldown - dt);

    // TOWN 2: SMALL COUNTRY CABIN HIDEOUT & EXTREME CONDITIONS SQUALLS!
    if (this.cabinHideout.active) {
      const cb = this.cabinHideout;
      const inCabin =
        this.pointer.inside &&
        Math.abs(this.pointer.x - cb.x) <= cb.width * 0.52 &&
        this.pointer.y >= cb.y - cb.height - 6 &&
        this.pointer.y <= cb.y + 18;
      cb.playerInside = inCabin;
      cb.doorOpen += ((inCabin ? 1 : 0) - cb.doorOpen) * Math.min(1, dt * 10);

      if (level.extremeSquallInterval && !this.zenMode && !this.ended) {
        cb.squallTimer -= dt;
        if (cb.squallPhase === 'calm') {
          cb.squallIntensity = Math.max(0, cb.squallIntensity - dt * 1.4);
          if (cb.squallTimer <= 0) {
            cb.squallPhase = 'warning';
            cb.squallTimer = 4.5;
            this.audio.playWhoosh();
            this.audio.playChime(0.75);
            this.callbacks.onToast('⚠️ EXTREME STORM SQUALL INCOMING! Move into the Small Country Cabin on the right!');
          }
        } else if (cb.squallPhase === 'warning') {
          cb.squallIntensity = Math.min(0.45, cb.squallIntensity + dt * 0.25);
          if (cb.squallTimer <= 0) {
            cb.squallPhase = 'active';
            cb.squallTimer = 6.2;
            this.audio.playWhoosh();
            this.shakeMag = Math.max(this.shakeMag, 6.5);
          }
        } else if (cb.squallPhase === 'active') {
          cb.squallIntensity = Math.min(1, cb.squallIntensity + dt * 2.2);
          if (cb.playerInside) {
            // Safe & cozy inside the Small Country Cabin during Extreme Conditions!
            this.unlockSnowglobe('country_pond');
            if (!this.secretFoundThisRun) {
              this.awardLevelSecret(cb.x, cb.y - cb.height - 16, 'Sheltered in the Country Cabin!');
            }
          } else if (this.pointer.inside && this.invulnTimer <= 0 && this.squallDamageCooldown <= 0) {
            this.squallDamageCooldown = 1.65;
            this.hp = Math.max(0, this.hp - 1);
            this.damageTaken++;
            this.invulnTimer = 1.3;
            this.damageFlash = 0.9;
            this.shakeMag = 11;
            this.audio.playThud();
            this.addPopup(this.pointer.x, this.pointer.y - 26, '🥶 EXTREME SQUALL! HIDE IN CABIN!', '#fca5a5', 1.2);
            if (this.hp <= 0) {
              this.ended = true;
              this.paused = true;
              this.bankNewScore();
              this.pushHud();
              this.callbacks.onShiftEnd(
                false,
                level,
                this.score,
                'Caught outside in an Extreme Country Storm Squall! Move your tool into the Small Country Cabin on the right to shelter safely.'
              );
              return;
            }
            this.callbacks.onToast(`🥶 Extreme Squall frostbite! (${this.hp}♥ left) — Hide inside the Small Country Cabin!`);
          }
          if (cb.squallTimer <= 0) {
            cb.squallPhase = 'calm';
            cb.squallTimer = level.extremeSquallInterval;
            this.callbacks.onToast('☀️ Extreme Squall passed! Safe to head back outside and clear the drifts!');
          }
        }
      } else {
        cb.squallIntensity = Math.max(0, cb.squallIntensity - dt * 1.5);
      }
    }

    // FLOATING COSMETIC TOOL TRAILS (Stars, Hearts, Frost Crystals, Rainbow Stars, Comet Embers!)
    const eqTrail = this.progress.cosmetics.equippedTrail;
    if (eqTrail !== 'none' && this.pointer.inside && !this.cabinHideout.playerInside && (this.pointer.speed > 20 || this.pointer.down)) {
      this.trailSpawnAccumulator += dt * (this.pointer.down ? 22 : 14);
      while (this.trailSpawnAccumulator >= 1) {
        this.trailSpawnAccumulator -= 1;
        const kind =
          eqTrail === 'gold_stars'
            ? 'star_trail'
            : eqTrail === 'rainbow_stars'
              ? 'rainbow_star'
              : eqTrail === 'cozy_hearts'
                ? 'heart_trail'
                : eqTrail === 'frost_crystals'
                  ? 'crystal_trail'
                  : 'ember_trail';
        this.world.spawnParticle(
          this.pointer.x + (Math.random() - 0.5) * 24,
          this.pointer.y + (Math.random() - 0.5) * 20,
          (Math.random() - 0.5) * 44 - this.pointer.vx * 0.08,
          -26 - Math.random() * 48,
          4.8 + Math.random() * 3.4,
          kind,
          0.95 + Math.random() * 0.55,
          0,
          0.15
        );
      }
    }

    // Sunbreak Fever Mode timer (7s of golden wide-tool 2x bliss!)
    const feverActive = this.feverTimer > 0;
    if (feverActive) {
      this.feverTimer = Math.max(0, this.feverTimer - dt);
      this.feverCharge = (this.feverTimer / 7) * 100;
      if (Math.random() < dt * 16) {
        this.world.spawnParticle(
          Math.random() * this.world.width,
          Math.random() * this.world.height * 0.78,
          18 + Math.random() * 24,
          -24 - Math.random() * 34,
          2.6 + Math.random() * 2.2,
          'warmth',
          0.95,
          0,
          0.08
        );
      }
    }

    // Adaptive 4-Act procedural winter soundtrack with Tetris-style tension tempo ramp!
    this.audio.updateAdaptiveMusic(dt, level.act, this.dangerLevel, feverActive, this.paused || this.ended);

    // 18-second Heavy Plow Truck cooldown
    if (this.plowCooldown > 0) {
      this.plowCooldown = Math.max(0, this.plowCooldown - dt);
    }

    // Heater 5-second OFF cooldown -> refills to 7s (or 9s with Copper Hearth upgrade!)
    if (this.thermalCooldown > 0) {
      this.thermalCooldown = Math.max(0, this.thermalCooldown - dt);
      if (this.thermalCooldown === 0) {
        this.thermalFuel = this.getThermalMaxFuel();
        this.audio.playChime(1.05);
        this.callbacks.onToast(`🔥 Heater ready — ${this.getThermalMaxFuel()}s of high-power fire!`);
      }
    }

    // Salt Shaker reload wait -> refills to 10s supply
    if (this.saltReloadTimer > 0) {
      this.saltReloadTimer = Math.max(0, this.saltReloadTimer - dt);
      if (this.saltReloadTimer === 0) {
        this.saltSupply = SALT_SHAKER_CYCLE;
        this.audio.playChime(0.95);
        this.callbacks.onToast('🧂 Salt Shaker reloaded!');
      }
    }

    // 10-second Super Slow-Mo timer for monsters
    if (this.monsterSlowTimer > 0) {
      this.monsterSlowTimer = Math.max(0, this.monsterSlowTimer - dt);
    }

    // Weather spawning & gusts (20% slower past midpoint; calmed during Sunbreak Fever & Level 8 Dawn)
    const weatherPace = this.broomFinishActive ? 0.25 : feverActive ? latePace * 0.55 : latePace;
    this.weather.update(dt * weatherPace, level, this.world, this.zenMode);

    // Apply player tool (with Heater, Salt, Cryo Pick Shatter, Sunbreak Fever & Village Craftsmanship Upgrades!)
    const toolRes = applyTool(
      this.activeTool,
      this.pointer,
      this.world,
      this.entities.monsters,
      dt,
      {
        thermalReady: feverActive || (this.thermalCooldown <= 0 && this.thermalFuel > 0),
        saltReady: feverActive || (this.saltReloadTimer <= 0 && this.saltSupply > 0),
        feverActive,
        steamBlastReady: this.steamBlastCooldown <= 0,
        pickShatterReady: this.pickShatterCooldown <= 0,
        upgrades: {
          gildedBroom: this.hasUpgrade('gilded_broom'),
          glacierPick: this.hasUpgrade('glacier_pick'),
          twinBlower: this.hasUpgrade('twin_blower'),
        },
      }
    );

    if (toolRes.blueSnowBlocked && this.blueSnowNudgeCooldown <= 0) {
      this.blueSnowNudgeCooldown = 3.2;
      this.callbacks.onToast('💨 Ultra-light Blue Snow! Only the AIR BLOWER (5) can blow it away!');
    }
    if (toolRes.purpleSnowBlocked && this.purpleSnowNudgeCooldown <= 0) {
      this.purpleSnowNudgeCooldown = 3.2;
      this.callbacks.onToast('💜 Velvet Purple Snow! Only the BROOM (1) can gently shave it layer by layer!');
    }

    const hearthMult = this.hasUpgrade('bakery_hearth') ? 1.15 : 1.0;

    // CRYO ICE PICK: Precision Glacier-Slab Shatter!
    if (toolRes.cryoShatterPos) {
      const sp = toolRes.cryoShatterPos;
      this.pickShatterCooldown = 0.42;
      this.hitStopTimer = 0.04;
      this.shakeMag = Math.max(this.shakeMag, 7.5);
      this.combosTriggered++;
      const pts = Math.round(450 * this.combo * (feverActive ? 2 : 1) * hearthMult);
      this.score += pts;
      if (!feverActive) this.feverCharge = Math.min(100, this.feverCharge + 14);
      this.audio.playIceShatter();
      this.audio.playPentatonicStep(Math.min(8, this.pentatonicStep + 2));
      this.audio.triggerHaptic(18);
      this.addBlastRing(sp.x, sp.y, this.hasUpgrade('glacier_pick') ? 215 : 155, '#38bdf8');
      this.addPopup(sp.x, sp.y - 22, `⛏️ CRYO SHATTER! +${pts}`, '#bae6fd', 1.28);
    }

    // TOOL ALCHEMY #2: Blower + Elevated Roof = CONTROLLED ROOF AVALANCHE!
    if (toolRes.avalancheLaunch && this.avalancheCooldown <= 0) {
      const av = toolRes.avalancheLaunch;
      this.avalancheCooldown = 1.6;
      this.combosTriggered++;
      this.entities.launchAvalanche(av.x, av.y, av.dir);
      this.unlockSnowglobe('avalanche_master');
      this.audio.playWhoosh();
      this.audio.playChordBurst(false);
      this.audio.triggerHaptic(16);
      this.addBlastRing(av.x, av.y, 130, '#e0f2fe');
      this.addPopup(av.x, av.y - 24, '🏔️ ROOF AVALANCHE!', '#e0f2fe', 1.3);
      this.callbacks.onToast('🏔️ TOOL ALCHEMY: Controlled Roof Avalanche rolling down onto lower ledges!');
    }

    // TOOL ALCHEMY #1: Salt + Heater Flame = FLASH STEAM BLAST!
    if (toolRes.steamBlastPos) {
      const bp = toolRes.steamBlastPos;
      this.steamBlastCooldown = 0.85;
      this.hitStopTimer = 0.044;
      this.shakeMag = Math.max(this.shakeMag, 10.5);
      this.combosTriggered++;
      this.unlockSnowglobe('steam_alchemist');
      const pts = Math.round(600 * this.combo * (feverActive ? 2 : 1) * hearthMult);
      this.score += pts;
      if (!feverActive) this.feverCharge = Math.min(100, this.feverCharge + 18);
      this.audio.playSteamBlast();
      this.audio.playChordBurst(true);
      this.audio.triggerHaptic(24);
      this.addBlastRing(bp.x, bp.y, 220, '#38bdf8');
      this.addBlastRing(bp.x, bp.y, 155, '#fde047');
      this.addPopup(bp.x, bp.y - 24, `💨 STEAM BLAST! +${pts}`, '#fef08a', 1.35);
      if (level.id >= 7 && !this.secretFoundThisRun) {
        this.awardLevelSecret(bp.x, bp.y - 44, 'Salt + Heater Flash Steam Alchemy');
      } else {
        this.callbacks.onToast('💨 TOOL ALCHEMY: Salt + Heater triggered a FLASH STEAM BLAST!');
      }
    }

    // Drain Heater fuel when firing (7s ON -> 5s OFF! Paused during Sunbreak Fever!)
    if (!feverActive && toolRes.thermalActive && this.thermalCooldown <= 0) {
      this.thermalFuel = Math.max(0, this.thermalFuel - dt);
      if (this.thermalFuel <= 0) {
        this.thermalCooldown = THERMAL_OFF_COOLDOWN;
        this.audio.playMeltSizzle();
        this.callbacks.onToast('🔥 Heater ran 7s — cooling OFF for 5 seconds!');
      }
    }

    // Drain Salt Shaker supply every 10s -> reload wait! (Paused during Sunbreak Fever!)
    if (!feverActive && toolRes.saltSprinkled && this.saltReloadTimer <= 0) {
      this.saltSupply = Math.max(0, this.saltSupply - dt);
      if (this.saltSupply <= 0) {
        this.saltReloadTimer = SALT_RELOAD_WAIT;
        this.audio.playSaltShake();
        this.callbacks.onToast('🧂 Salt empty — waiting for salt to load into shaker...');
      }
    }

    // Entities, Snownado, Clickable Helper, Secret Cave & Crazy Snowball
    const entRes = this.entities.update(
      dt,
      level,
      this.world,
      this.weather.windX,
      this.pointer,
      this.activeTool,
      this.zenMode || this.broomFinishActive,
      this.invulnTimer > 0 || this.cabinHideout.playerInside,
      this.monsterSlowTimer > 0 ? 0.22 : 1.0
    );

    this.pointer.prevX = this.pointer.x;
    this.pointer.prevY = this.pointer.y;

    if (entRes.snownadoSpawned) {
      this.audio.playWhoosh();
      this.callbacks.onToast('🌪️ SNOWNADO descending from the top roofs — watch out for violent jerks!');
    }
    if (entRes.snownadoJerked) {
      this.audio.playWhoosh();
      this.shakeMag = Math.max(this.shakeMag, 3.6);
    }

    if (entRes.snowmanSecretPos) {
      this.unlockSnowglobe('cool_snowman');
      this.awardLevelSecret(entRes.snowmanSecretPos.x, entRes.snowmanSecretPos.y, 'Cool Aviator Shades Snowman');
    }

    if (entRes.snowmanAssistPos) {
      this.audio.playPentatonicStep(6);
      this.addPopup(entRes.snowmanAssistPos.x, entRes.snowmanAssistPos.y, '🕶️ SNOWMAN ASSIST!', '#fde68a', 1.15);
    }

    if (entRes.avalancheKills.length > 0) {
      this.hitStopTimer = 0.04;
      this.audio.playChordBurst(true);
      this.audio.triggerHaptic(20);
      for (const ak of entRes.avalancheKills) {
        const pts = Math.round(500 * this.combo * (feverActive ? 2 : 1) * hearthMult);
        this.score += pts;
        this.addPopup(ak.x, ak.y - 18, `🎳 AVALANCHE KO! +${pts}`, '#fef08a', 1.28);
      }
    }

    // Variable-Ratio Buried Treasures uncovered inside snowdrifts!
    for (const tr of entRes.treasuresCollected) {
      this.audio.playChordBurst(true);
      this.audio.triggerHaptic(18);
      this.addBlastRing(tr.x, tr.y, 130, '#fde047');
      if (tr.kind === 'pinecone') {
        const pts = Math.round(750 * hearthMult);
        this.score += pts;
        if (!feverActive) this.feverCharge = Math.min(100, this.feverCharge + 18);
        this.addPopup(tr.x, tr.y, `🌰 GOLDEN PINECONE! +${pts}`, '#fef08a', 1.28);
        this.callbacks.onToast('🌰 Uncovered a buried Golden Pinecone (+750 Warmth & +18% Fever)!');
      } else if (tr.kind === 'thermos') {
        this.thermalCooldown = 0;
        this.thermalFuel = this.getThermalMaxFuel();
        this.saltReloadTimer = 0;
        this.saltSupply = SALT_SHAKER_CYCLE;
        this.cocoaFlares = Math.min(3, this.cocoaFlares + 1);
        this.addPopup(tr.x, tr.y, '☕ STEAMING THERMOS! +1 FLARE', '#fdba74', 1.28);
        this.callbacks.onToast('☕ Buried Thermos found! Heater & Salt refilled + 1 Hot Cocoa Flare!');
      } else if (tr.kind === 'handwarmer') {
        this.monsterSlowTimer = Math.max(this.monsterSlowTimer, 6.0);
        this.addPopup(tr.x, tr.y, '🧤 HAND-WARMER! SLOW-MO 6s', '#7dd3fc', 1.25);
        this.callbacks.onToast('🧤 Pocket Hand-Warmer uncovered! Monsters slowed for 6s!');
      } else {
        const pts = Math.round(1200 * hearthMult);
        this.score += pts;
        this.progress.bankWarmth += 250;
        this.saveProgress();
        this.addPopup(tr.x, tr.y, `💎 FROZEN RELIC! +${pts}`, '#c4b5fd', 1.32);
        this.callbacks.onToast('💎 Rare Frozen Relic uncovered (+1,200 Warmth & +250 Village Bank)!');
      }
    }

    if (entRes.secretPortalEntered) {
      const portalKind = entRes.secretPortalEntered;
      this.bankNewScore();
      this.audio.playChime(1.35);
      if (portalKind === 'icebreaker') {
        this.unlockSnowglobe('arctic_captain');
        this.awardLevelSecret(this.entities.secretCave.x, this.entities.secretCave.y - 36, 'Frozen Harbor Portal');
        this.callbacks.onToast('🚢 Ice Portal cracked! Boarding the Frozen Harbor Ice-Breaker...');
        this.startBonus('icebreaker');
      } else if (portalKind === 'siege') {
        this.unlockSnowglobe('fort_defender');
        this.awardLevelSecret(this.entities.secretCave.x, this.entities.secretCave.y - 36, 'Buried Snowball Fort');
        this.callbacks.onToast('🏰 Snowball Fort uncovered! Defend the battlements!');
        this.startBonus('siege');
      } else {
        this.unlockSnowglobe('secret_cabin');
        this.awardLevelSecret(this.entities.secretCave.x, this.entities.secretCave.y - 36, 'Secret Alpine Cave');
        this.callbacks.onToast('🕳️ Secret Cave opened with your Broom! Entering the winding country road...');
        this.startBonus('cave');
      }
      return;
    }

    if (entRes.magicSnowballHit) {
      this.monsterSlowTimer = MONSTER_SLOW_DURATION;
      this.hitStopTimer = 0.04;
      const pts = Math.round(500 * this.combo * (feverActive ? 2 : 1));
      this.score += pts;
      if (!feverActive) this.feverCharge = Math.min(100, this.feverCharge + 16);
      this.audio.playChordBurst(true);
      this.audio.playWhoosh();
      this.audio.triggerHaptic(18);
      this.addBlastRing(this.pointer.x, this.pointer.y, 175, '#7dd3fc');
      this.addPopup(this.pointer.x, this.pointer.y - 24, `⏱ SLOW-MO 10s! +${pts}`, '#fef08a', 1.3);
      this.callbacks.onToast('⏱ CRAZY SNOWBALL HIT! All monsters slowed for 10 seconds!');
    }

    // Heightfield physics & particles (20% calmer pace past midpoint!)
    const fieldRes = this.world.stepHeightfields(dt * latePace, this.weather.windX, this.weather.freezingSnap);
    const offScreenSnow = this.world.stepParticles(dt * latePace, this.weather.windX, level.heavyRatio);

    // Audio
    const totalRemoved =
      toolRes.snowRemoved +
      fieldRes.saltMelted * 0.5 +
      entRes.rcSnowRemoved * 0.4 +
      entRes.helperSnowRemoved * 0.45 +
      entRes.truckSnowRemoved * 0.5;

    this.audio.updateContinuous(
      dt,
      this.activeTool,
      totalRemoved,
      this.pointer.speed,
      this.weather.windX,
      toolRes.blowerActive,
      toolRes.thermalActive,
      toolRes.saltSprinkled
    );

    if (toolRes.iceHit) this.audio.playIceClink();
    if (toolRes.iceShattered > 0.25) {
      this.audio.playIceShatter();
      this.audio.triggerHaptic(10);
    }
    if (toolRes.iceMelted > 0.1 || fieldRes.saltMelted > 0.45) this.audio.playMeltSizzle();

    // 92% Completion Snap Celebration!
    if (fieldRes.snappedLedges.length > 0) {
      this.combosTriggered += fieldRes.snappedLedges.length;
      this.audio.playChordBurst(false);
      this.audio.triggerHaptic(14);
      for (const snap of fieldRes.snappedLedges) {
        const pts = Math.round(500 * this.combo * (feverActive ? 2 : 1));
        this.score += pts;
        this.addBlastRing(snap.x, snap.y + 18, 165, '#fbbf24');
        this.addPopup(snap.x, snap.y, `✨ GLEAMING! +${pts}`, '#fde68a', 1.25);
      }
      if (!feverActive) {
        this.feverCharge = Math.min(100, this.feverCharge + fieldRes.snappedLedges.length * 14);
      }
    }

    // Monster Knock-Off Popups & Boss Hit-Stop!
    if (toolRes.defeatedMonsters.length > 0) {
      this.audio.playPentatonicStep(Math.min(8, this.pentatonicStep + 2));
      for (const dm of toolRes.defeatedMonsters) {
        const pts = Math.round((dm.isLarge ? 750 : 350) * this.combo * (feverActive ? 2 : 1));
        this.score += pts;
        this.addPopup(dm.x, dm.y - 18, dm.isLarge ? `💥 BOSS KO! +${pts}` : `💥 +${pts}`, '#7dd3fc', dm.isLarge ? 1.35 : 1.1);
        if (dm.isLarge) {
          this.hitStopTimer = 0.044;
          this.shakeMag = Math.max(this.shakeMag, 9);
          this.audio.triggerHaptic(24);
        }
      }
      if (!feverActive) {
        this.feverCharge = Math.min(100, this.feverCharge + toolRes.defeatedMonsters.length * 12);
      }
    }

    // Musical Pentatonic Pitch-Climbing Combo Chimes as you sweep!
    if (toolRes.snowRemoved > 0.25) {
      this.streakAccumulator += toolRes.snowRemoved;
      if (this.streakAccumulator >= 38) {
        this.streakAccumulator = 0;
        this.audio.playPentatonicStep(this.pentatonicStep);
        this.pentatonicStep = Math.min(8, this.pentatonicStep + 1);
      }
    }
    if (entRes.yetiStomp) {
      this.shakeMag = Math.max(this.shakeMag, 6.5);
      this.audio.playThud();
    }

    // Player Snownado / monster hit handling (Snownado & Large monster = instant death, Small = 3 hits!)
    if (!this.zenMode && !this.ended && !this.broomFinishActive) {
      if (entRes.snownadoKill) {
        this.hp = 0;
        this.damageFlash = 1;
        this.shakeMag = 16;
        this.audio.playThud();
        this.ended = true;
        this.paused = true;
        this.pushHud();
        this.callbacks.onShiftEnd(
          false,
          level,
          this.score,
          'You were swept away by the Snownado! Pull your tool clear as the funnel sweeps across every roof from top to bottom.'
        );
        return;
      } else if (entRes.largeMonsterKill) {
        this.hp = 0;
        this.damageFlash = 1;
        this.shakeMag = 14;
        this.audio.playThud();
        this.ended = true;
        this.paused = true;
        this.pushHud();
        this.callbacks.onShiftEnd(
          false,
          level,
          this.score,
          `You were taken out in 1 hit by ${entRes.largeMonsterKill}! Keep large monsters at range or flatten them with the Heavy Plow Truck.`
        );
        return;
      } else if (entRes.smallMonsterHit) {
        this.hp = Math.max(0, this.hp - 1);
        this.damageTaken++;
        this.invulnTimer = 1.4;
        this.damageFlash = 0.85;
        this.shakeMag = 9;
        this.audio.playThud();
        if (this.hp <= 0) {
          this.ended = true;
          this.paused = true;
          this.pushHud();
          this.callbacks.onShiftEnd(
            false,
            level,
            this.score,
            `You took 3 hits from smaller frost monsters (final blow: ${entRes.smallMonsterHit})! Dodge their glowing attacks and sweep them off the ledges.`
          );
          return;
        } else {
          this.callbacks.onToast(
            `Hit by ${entRes.smallMonsterHit}! ${this.hp} ${this.hp === 1 ? 'heart' : 'hearts'} left!`
          );
        }
      }
    }

    const gainedSnow =
      toolRes.snowRemoved +
      fieldRes.saltMelted +
      offScreenSnow * 1.4 +
      entRes.rcSnowRemoved +
      entRes.helperSnowRemoved +
      entRes.avalancheSnowRemoved +
      entRes.flareSnowRemoved +
      entRes.truckSnowRemoved;

    if (gainedSnow > 0.25) {
      this.comboTimer = 1.75;
      this.score += Math.round(gainedSnow * 1.6 * this.combo * (feverActive ? 2 : 1) * hearthMult);
      this.combo = Math.min(8, this.combo + dt * 0.45);
      if (!feverActive) {
        this.feverCharge = Math.min(100, this.feverCharge + Math.min(24, gainedSnow * 0.085));
      }
    } else {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = Math.max(1, this.combo - dt * 2.2);
        this.pentatonicStep = 0;
        this.streakAccumulator = 0;
        if (!feverActive) {
          this.feverCharge = Math.max(0, this.feverCharge - dt * 2.2);
        }
      }
    }

    // Trigger 7-second SUNBREAK FEVER MODE at 100% Warmth Charge!
    if (!feverActive && this.feverCharge >= 100 && !this.ended) {
      this.feverTimer = 7.0;
      this.feverCharge = 100;
      this.combosTriggered++;
      this.shakeMag = Math.max(this.shakeMag, 6);
      this.audio.playChordBurst(true);
      this.audio.triggerHaptic(22);
      this.addBlastRing(this.world.width * 0.5, this.world.height * 0.36, 340, '#fde047');
      this.addPopup(this.world.width * 0.5, this.world.height * 0.28, '☀️ SUNBREAK FEVER! 2x', '#fef08a', 1.48);
      this.callbacks.onToast('☀️ SUNBREAK FEVER! Wide tools, infinite heat/salt & 2x Warmth for 7s!');
    }

    if (entRes.ambientBonus > 0) {
      const bonus = entRes.ambientBonus * (feverActive ? 2 : 1);
      this.score += bonus;
      this.addPopup(this.world.width * 0.5, this.world.height * 0.72, `🚌 +${bonus}`, '#fde68a', 1.15);
    }

    // Near-Miss Frost Creep (>=78% load) + CLUTCH SAVE (+1,000 when pulling back below 56%!)
    const { load: curLoad } = this.world.computeSnowLoad();
    if (!this.zenMode && !this.ended) {
      this.peakLoadPct = Math.max(this.peakLoadPct, Math.min(100, Math.round(curLoad * 100)));
    }
    const dangerTarget =
      !this.zenMode && !this.broomFinishActive && !this.ended && curLoad >= 0.78
        ? Math.min(1, (curLoad - 0.78) / 0.2)
        : 0;
    this.dangerLevel += (dangerTarget - this.dangerLevel) * Math.min(1, dt * 4.5);
    if (dangerTarget > 0.22) {
      this.audio.playHeartbeatTick(dangerTarget);
    }
    if (!this.zenMode && !this.broomFinishActive && curLoad >= 0.82) {
      this.wasInDanger = true;
    } else if (this.wasInDanger && curLoad <= 0.56 && this.clutchCooldown <= 0 && !this.ended) {
      this.wasInDanger = false;
      this.clutchCooldown = 14;
      const pts = Math.round(1000 * (feverActive ? 2 : 1));
      this.score += pts;
      this.audio.playChordBurst(true);
      this.audio.triggerHaptic(20);
      this.addBlastRing(this.world.width * 0.5, this.world.height * 0.5, 290, '#34d399');
      this.addPopup(this.world.width * 0.5, this.world.height * 0.32, `🔥 CLUTCH SAVE! +${pts}`, '#6ee7b7', 1.45);
      this.callbacks.onToast('🔥 CLUTCH SAVE! Rescued from the blizzard brink (+1,000 Warmth)!');
    }

    // Award +1 Hot Cocoa Flare every 2,500 Warmth earned (up to 3 held)!
    if (this.score >= this.nextFlareScoreMilestone) {
      this.nextFlareScoreMilestone += 2500;
      if (this.cocoaFlares < 3) {
        this.cocoaFlares++;
        this.callbacks.onToast('☕ Earned a Hot Cocoa Flare! Tap ☕ Flare (or press F) to warm the snowiest roof!');
      }
    }

    // Hidden Weather Miracle: Clear ALL roofs clean (<4% load) during a raging Blizzard -> SECRET FROST-BOW!
    if (
      !this.frostBowEarnedThisRun &&
      this.weather.blizzardIntensity > 0.35 &&
      curLoad < 0.04 &&
      !this.ended
    ) {
      this.frostBowEarnedThisRun = true;
      this.frostBowTimer = 5.5;
      const pts = Math.round(1500 * hearthMult);
      this.score += pts;
      this.unlockSnowglobe('storm_tamer');
      this.audio.playChordBurst(true);
      this.audio.triggerHaptic(24);
      this.addBlastRing(this.world.width * 0.5, this.world.height * 0.3, 360, '#5eead4');
      this.addPopup(this.world.width * 0.5, this.world.height * 0.24, `🌈 FROST-BOW MIRACLE! +${pts}`, '#5eead4', 1.48);
      this.callbacks.onToast('🌈 STORM TAMER! You tamed a blizzard — Secret Winter Frost-Bow & Snowglobe unlocked!');
    }

    if (!this.zenMode && !this.ended) {
      if (!this.broomFinishActive) {
        this.timeRemaining = Math.max(0, this.timeRemaining - dt);
        const { load } = this.world.computeSnowLoad();

        if (load >= 1.0) {
          this.ended = true;
          this.paused = true;
          this.bankNewScore();
          this.callbacks.onShiftEnd(false, level, this.score);
        } else if (this.timeRemaining <= 0) {
          if (level.broomFinishRequired) {
            // Level 8 Finale: BROOM required to sweep the final dawn frost clean & win!
            this.broomFinishActive = true;
            this.broomFinishProgress = 0;
            this.entities.clearHazardsForDawn();
            const botLedge = this.world.ledges[this.world.ledges.length - 1];
            if (botLedge) {
              for (let c = 0; c < botLedge.cols; c++) {
                botLedge.ice[c] = 0;
                botLedge.powder[c] = Math.max(botLedge.powder[c], 14);
              }
            }
            this.audio.playChime(1.15);
            this.callbacks.onToast('🌅 Dawn broke! Grab the BROOM (1) and sweep the final snow clear to finish!');
            this.pushHud();
          } else {
            this.ended = true;
            this.paused = true;
            const summary = this.buildShiftSummary();
            this.bankNewScore();
            if (this.customLevel) {
              // Daily Blizzard Challenge grants 2x Village Bank Warmth & saves daily high score!
              this.progress.bankWarmth += Math.round(this.score);
              const today = getTodayDateKey();
              const prevDaily = this.progress.dailyBestScores[today] ?? 0;
              if (this.score > prevDaily) {
                this.progress.dailyBestScores[today] = Math.round(this.score);
              }
              this.saveProgress();
            } else {
              if (level.id === 1) this.unlockSnowglobe('quiet_window');
              if (level.id === 17) this.unlockSnowglobe('velvet_shaver');
              this.recordWin(level.id, this.score, summary.stars);
            }
            this.audio.playChime(1.25);
            this.callbacks.onShiftEnd(true, level, this.score, undefined, summary);
          }
        }
      } else {
        // Active Level 8 Dawn Broom Finish phase
        if (this.broomNudgeCooldown > 0) {
          this.broomNudgeCooldown = Math.max(0, this.broomNudgeCooldown - dt);
        }
        if (this.activeTool === 'rake') {
          if (toolRes.snowRemoved > 0.08) {
            this.broomFinishProgress = Math.min(
              1,
              this.broomFinishProgress + toolRes.snowRemoved * 0.0065 + dt * 0.24
            );
          } else if (this.pointer.inside && this.pointer.speed > 35) {
            this.broomFinishProgress = Math.min(1, this.broomFinishProgress + dt * 0.22);
          }
        } else if (
          this.pointer.inside &&
          (this.pointer.down || this.pointer.speed > 75) &&
          this.broomNudgeCooldown <= 0
        ) {
          this.broomNudgeCooldown = 2.6;
          this.callbacks.onToast('🧹 Only the BROOM (Key 1) can finish Level 8! Switch to the Broom!');
        }

        if (this.broomFinishProgress >= 1) {
          this.ended = true;
          this.paused = true;
          const summary = this.buildShiftSummary();
          this.bankNewScore();
          this.recordWin(level.id, this.score, summary.stars);
          this.audio.playChime(1.3);
          this.callbacks.onShiftEnd(true, level, this.score, undefined, summary);
        }
      }
    }

    if (this.elapsed - this.lastHudPush > 0.065) {
      this.lastHudPush = this.elapsed;
      this.pushHud();
    }
  }

  private render(): void {
    if (this.activeBonus) {
      this.activeBonus.render(this.ctx, this.world.width, this.world.height, this.sprites);
      return;
    }

    const level = this.currentLevel;
    const dawnProgress = this.broomFinishActive
      ? 1
      : level.dawnFinish && !this.zenMode
        ? Math.max(0, Math.min(1, (18 - this.timeRemaining) / 18))
        : 0;

    const shakeX = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    const shakeY = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;

    this.renderer.render(this.ctx, {
      world: this.world,
      level,
      sprites: this.sprites,
      snowmen: this.entities.snowmen,
      rcPlows: this.entities.rcPlows,
      plowTruck: this.entities.plowTruck,
      ambientVehicle: this.entities.ambientVehicle,
      monsters: this.entities.monsters,
      projectiles: this.entities.projectiles,
      magicSnowball: this.entities.magicSnowball,
      snownado: this.entities.snownado,
      helper: this.entities.helper,
      secretCave: this.entities.secretCave,
      avalanches: this.entities.avalanches,
      treasures: this.entities.treasures,
      flares: this.entities.flares,
      frostBowTimer: this.frostBowTimer,
      broomFinishActive: this.broomFinishActive,
      broomFinishPct: Math.round(this.broomFinishProgress * 100),
      popups: this.popups,
      blastRings: this.blastRings,
      feverActive: this.feverTimer > 0,
      feverTimer: this.feverTimer,
      dangerLevel: this.dangerLevel,
      freezingSnap: this.weather.freezingSnap,
      monsterSlowTimer: this.monsterSlowTimer,
      thermalCooldown: this.thermalCooldown,
      thermalFuel: this.thermalFuel,
      saltReloadTimer: this.saltReloadTimer,
      pointer: this.pointer,
      activeTool: this.activeTool,
      windX: this.weather.windX,
      blizzardIntensity: this.weather.blizzardIntensity,
      dawnProgress,
      damageFlash: this.damageFlash,
      invulnTimer: this.invulnTimer,
      shakeX,
      shakeY,
      time: this.elapsed,
      cosmetics: this.progress.cosmetics,
      cabinHideout: this.cabinHideout,
    });
  }

  private pushHud(): void {
    const weatherDisp = this.weather.getWeatherDisplay();
    const { load, iceRatio } = this.world.computeSnowLoad();
    this.callbacks.onHudUpdate({
      levelId: this.currentLevel.id,
      levelName: `${this.currentLevel.id}. ${this.currentLevel.name}`,
      act: this.currentLevel.act,
      actName: this.currentLevel.actName,
      weatherIcon: weatherDisp.icon,
      weatherLabel: weatherDisp.label,
      fallRateTag: weatherDisp.rateTag,
      timeRemaining: this.timeRemaining,
      loadPct: Math.min(100, Math.round(load * 100)),
      icePct: Math.min(100, Math.round(iceRatio * 100)),
      score: Math.round(this.score),
      combo: Math.floor(this.combo),
      hp: this.hp,
      maxHp: PLAYER_MAX_HP,
      monsterSlowTimer: this.monsterSlowTimer,
      snownadoActive: this.entities.snownado.active,
      broomFinishActive: this.broomFinishActive,
      broomFinishPct: Math.round(this.broomFinishProgress * 100),
      feverCharge: Math.round(this.feverCharge),
      feverActive: this.feverTimer > 0,
      feverTimer: this.feverTimer,
      dangerLevel: this.dangerLevel,
      zenMode: this.zenMode,
      activeTool: this.activeTool,
      unlockedTools: this.getUnlockedTools(),
      rcPlowsRemaining: this.entities.rcPlowsRemaining,
      thermalFuel: this.thermalFuel,
      thermalCooldown: this.thermalCooldown,
      saltSupply: this.saltSupply,
      saltReloadTimer: this.saltReloadTimer,
      plowTruckVisible: this.currentLevel.allowPlowTruck || this.zenMode,
      plowTruckCooldown: this.plowCooldown,
      plowTruckMaxCooldown: PLOW_TRUCK_COOLDOWN_SEC,
      cocoaFlares: this.cocoaFlares,
      bankWarmth: this.progress.bankWarmth,
      canBuyUpgrade: this.hasAffordableShopItem(),
      audioUnlocked: this.audio.unlocked,
      audioMuted: this.audio.muted,
      musicMuted: this.audio.musicMuted,
      secretFound: this.secretFoundThisRun || this.progress.secretsFound.includes(this.currentLevel.id),
    });
  }

  private resize(preserveSnow: boolean): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.world.buildLedges(this.currentLevel.ledges, w, h, preserveSnow);
    this.entities.repositionForResize(this.world);
    this.positionCabinHideout();
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => this.resize(true));

    const unlockAudio = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('#btn-audio')) return;
      if (!this.audio.unlocked) {
        this.audio.unlockFromGesture();
        this.pushHud();
      } else {
        this.audio.unlockFromGesture();
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { capture: true });
    window.addEventListener('touchstart', unlockAudio, { capture: true, passive: true });
    window.addEventListener('keydown', unlockAudio, { capture: true });

    const TOUCH_FINGER_OFFSET_Y = 34;

    const updateCoords = (clientX: number, clientY: number, isTouch: boolean) => {
      const rect = this.canvas.getBoundingClientRect();
      this.pointer.isTouch = isTouch;
      this.pointer.x = clientX - rect.left;
      // Offset tool slightly ABOVE fingertip during snow-raking so thumb never hides snow/ice/curves!
      const yOffset = isTouch && !this.activeBonus ? TOUCH_FINGER_OFFSET_Y : 0;
      this.pointer.y = Math.max(10, clientY - rect.top - yOffset);
      this.pointer.inside = true;
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      const isTouch = e.pointerType === 'touch';
      if (isTouch) this.activeCanvasPointerId = e.pointerId;
      const rect = this.canvas.getBoundingClientRect();
      const rawX = e.clientX - rect.left;
      const rawY = e.clientY - rect.top;
      updateCoords(e.clientX, e.clientY, isTouch);
      this.pointer.prevX = this.pointer.x;
      this.pointer.prevY = this.pointer.y;
      this.pointer.down = true;

      if (this.activeBonus && !this.paused) {
        this.activeBonus.onActionClick(this.pointer.x, this.pointer.y, this.world.width, this.world.height);
        return;
      }

      // Check clickable Little Sweeper Helper Bell first! (works with both raw finger tap & offset cursor)
      const helperSec = this.hasUpgrade('festive_square') ? 20 : 15;
      if (
        !this.paused &&
        (this.entities.tryActivateHelper(this.pointer.x, this.pointer.y, this.world, helperSec) ||
          (isTouch && this.entities.tryActivateHelper(rawX, rawY, this.world, helperSec)))
      ) {
        this.audio.playChime(1.25);
        this.callbacks.onToast(`🧹 Little Sweeper Helper jumped in to sweep snowdrifts for ${helperSec}s!`);
        this.pushHud();
        return;
      }

      if (this.activeTool === 'rcplow' && !this.paused) {
        const res = this.entities.deployRcPlow(this.pointer.x, this.pointer.y, this.world);
        if (res === 'deployed') {
          this.audio.playChime(0.95);
          this.callbacks.onToast(
            `Mini RC Plow deployed! (${this.entities.rcPlowsRemaining} left this shift)`
          );
          this.pushHud();
        } else if (res === 'empty') {
          this.callbacks.onToast('All 3 Mini RC Plows used for this shift!');
        } else {
          this.callbacks.onToast('Tap closer to any ledge to deploy a Mini RC Plow!');
        }
      }
    });

    window.addEventListener('pointermove', (e) => {
      const isTouch = e.pointerType === 'touch';
      if (isTouch) {
        if (!this.pointer.down) return;
        if (this.activeCanvasPointerId !== null && e.pointerId !== this.activeCanvasPointerId) return;
      }
      updateCoords(e.clientX, e.clientY, isTouch);
    });

    const handlePointerRelease = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        if (this.activeCanvasPointerId !== null && e.pointerId !== this.activeCanvasPointerId) return;
        this.activeCanvasPointerId = null;
        this.pointer.down = false;
        // On touchscreens (iPhone), lifting your finger hides the cursor & shields you from parked-cursor monster hits!
        this.pointer.inside = false;
      } else {
        this.pointer.down = false;
      }
    };
    window.addEventListener('pointerup', handlePointerRelease);
    window.addEventListener('pointercancel', handlePointerRelease);

    this.canvas.addEventListener('pointerleave', () => {
      this.pointer.inside = false;
      this.pointer.down = false;
    });

    window.addEventListener(
      'wheel',
      (e) => {
        if (this.paused || this.activeBonus) return;
        const unlocked = this.getUnlockedTools();
        if (unlocked.length <= 1) return;
        const curIdx = unlocked.indexOf(this.activeTool);
        const nextIdx = (curIdx + (e.deltaY > 0 ? 1 : -1) + unlocked.length) % unlocked.length;
        this.selectTool(unlocked[nextIdx]);
      },
      { passive: true }
    );

    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const k = e.key.toLowerCase();
      if (k === 'a' || e.key === 'ArrowLeft') this.keys.left = true;
      if (k === 'd' || e.key === 'ArrowRight') this.keys.right = true;
      if (k === 'w' || e.key === 'ArrowUp') this.keys.up = true;
      if (k === 's' || e.key === 'ArrowDown') this.keys.down = true;
      if (e.code === 'Space') {
        this.keys.space = true;
        if (this.activeBonus && !this.paused) {
          e.preventDefault();
          this.activeBonus.onActionClick(
            this.world.width * 0.5,
            this.world.height * 0.5,
            this.world.width,
            this.world.height
          );
          return;
        }
      }

      if (this.activeBonus) {
        if (k === 'r') this.resetActiveBonus();
        return;
      }

      if (e.key >= '1' && e.key <= '7') {
        const tool = TOOLS[Number(e.key) - 1];
        if (tool) this.selectTool(tool.id);
      } else if (k === 'f') {
        this.deployCocoaFlare();
      } else if (e.code === 'Space') {
        e.preventDefault();
        this.summonPlowTruck();
      } else if (k === 'r') {
        this.loadLevel(this.levelIndex, false);
      }
    });

    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      if (k === 'a' || e.key === 'ArrowLeft') this.keys.left = false;
      if (k === 'd' || e.key === 'ArrowRight') this.keys.right = false;
      if (k === 'w' || e.key === 'ArrowUp') this.keys.up = false;
      if (k === 's' || e.key === 'ArrowDown') this.keys.down = false;
      if (e.code === 'Space') this.keys.space = false;
    });
  }

  private loadProgress(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<ProgressData>;
      this.progress = {
        completedLevels: Array.isArray(parsed.completedLevels) ? parsed.completedLevels : [],
        bestScores: parsed.bestScores ?? {},
        bestStars: parsed.bestStars ?? {},
        secretsFound: Array.isArray(parsed.secretsFound) ? parsed.secretsFound : [],
        bankWarmth: typeof parsed.bankWarmth === 'number' ? parsed.bankWarmth : 0,
        upgrades: Array.isArray(parsed.upgrades) ? parsed.upgrades : [],
        snowglobes: Array.isArray(parsed.snowglobes) ? parsed.snowglobes : [],
        dailyBestScores: parsed.dailyBestScores ?? {},
        cosmetics: {
          ...createDefaultCosmetics(),
          ...(parsed.cosmetics ?? {}),
        },
      };
    } catch {
      // ignore
    }
  }

  private saveProgress(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.progress));
    } catch {
      // ignore
    }
  }

  private recordWin(levelId: number, score: number, stars = 1): void {
    if (!this.progress.completedLevels.includes(levelId)) {
      this.progress.completedLevels.push(levelId);
    }
    const prev = this.progress.bestScores[levelId] ?? 0;
    if (score > prev) {
      this.progress.bestScores[levelId] = score;
    }
    const prevStars = this.progress.bestStars[levelId] ?? 0;
    if (stars > prevStars) {
      this.progress.bestStars[levelId] = stars;
    }
    this.saveProgress();
  }
}
