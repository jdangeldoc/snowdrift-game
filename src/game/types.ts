export type ToolId = 'rake' | 'shovel' | 'salt' | 'pick' | 'blower' | 'rcplow' | 'thermal';

export interface ToolDef {
  id: ToolId;
  name: string;
  sprite: string;
  key: string;
  unlockLevel: number;
  description: string;
  radius: number;
  color: string;
}

export type WeatherKind = 'powder' | 'heavy' | 'sleet' | 'blizzard';

export type ToneAct = 1 | 2 | 3 | 4;

export type CurveKind = 'arch' | 'wave' | 'dip';

export interface LedgeConfig {
  id: string;
  label?: string;
  xStart: number;
  xEnd: number;
  y: number;
  height: number;
  style: 'chatbar' | 'roof' | 'awning' | 'walkway' | 'bridge' | 'platform' | 'road';
  hasWarmGlow?: boolean;
  maxDepth: number;
  snowmanX?: number;
  decor?: 'chat_ui' | 'porch' | 'cafe' | 'bus_stop' | 'bridge' | 'lamps' | 'depot' | 'town';
  curve?: CurveKind;
  curveAmp?: number;
}

export interface LedgeState {
  config: LedgeConfig;
  x: number;
  y: number;
  width: number;
  colWidth: number;
  cols: number;
  baseY: Float32Array;
  powder: Float32Array;
  packed: Float32Array;
  blueSnow: Float32Array;
  ice: Float32Array;
  wetness: Float32Array;
  wetSheen: Float32Array;
  salt: Float32Array;
  clearFlash: number;
  wasClear: boolean;
}

export interface SnowParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  kind:
    | 'snow'
    | 'heavy_snow'
    | 'blue_snow'
    | 'sleet'
    | 'spray'
    | 'clump'
    | 'ice_shard'
    | 'salt'
    | 'fizz'
    | 'steam'
    | 'flame'
    | 'wind_puff'
    | 'spark'
    | 'warmth';
  alpha: number;
  life: number;
  maxLife: number;
  mass: number;
  windFactor: number;
  wobblePhase: number;
}

export interface SnowmanState {
  ledgeIndex: number;
  x: number;
  y: number;
  wobble: number;
  wobbleVel: number;
  happyTimer: number;
  buriedRatio: number;
  scarfWave: number;
  hasShades: boolean;
  throwCooldown: number;
}

export interface AvalancheBall {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  spin: number;
  groundedLedge: number; // -1 while arcing through air
  life: number;
}

export type TreasureKind = 'pinecone' | 'thermos' | 'handwarmer' | 'relic';

export interface BuriedTreasure {
  id: number;
  ledgeIndex: number;
  x: number;
  y: number;
  kind: TreasureKind;
  pulsePhase: number;
  collected: boolean;
}

export interface CocoaFlare {
  id: number;
  ledgeIndex: number;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
}

export type VillageUpgradeId =
  | 'bakery_hearth'
  | 'gilded_broom'
  | 'glacier_pick'
  | 'twin_blower'
  | 'copper_heater'
  | 'festive_square';

export interface RcPlowState {
  id: number;
  ledgeIndex: number;
  x: number;
  dir: 1 | -1;
  speed: number;
  life: number;
  maxLife: number;
  beaconPhase: number;
}

export interface PlowTruckState {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  ledgeIndex: number;
  headlightFlicker: number;
}

export interface AmbientVehicle {
  active: boolean;
  kind: 'bus' | 'car' | 'train';
  x: number;
  y: number;
  vx: number;
  width: number;
  height: number;
  color: string;
  stoppedTimer: number;
  ledgeIndex: number;
}

export type MonsterKind = 'gremlin' | 'wraith' | 'yeti' | 'elemental';

export interface MonsterEntity {
  id: number;
  kind: MonsterKind;
  isLarge: boolean;
  ledgeIndex: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  radius: number;
  animPhase: number;
  actionTimer: number;
  attackTimer: number;
  hitFlash: number;
  knockedOff: boolean;
  facing: 1 | -1;
  castGlow: number;
}

export interface HazardProjectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  lethal: boolean;
  life: number;
  maxLife: number;
  kind: 'snowball' | 'frostbolt' | 'boulder';
}

export interface MagicSnowball {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  spinAngle: number;
  radius: number;
  life: number;
  maxLife: number;
  curlPhase: number;
  trail: Array<{ x: number; y: number }>;
}

export interface SnownadoState {
  active: boolean;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  /** Ordered list of ledge indices from top roof down to bottom */
  pathOrder: number[];
  pathStep: number;
  sweepDir: 1 | -1;
  phase: 'entering' | 'sweeping' | 'moving_to_next' | 'exiting';
  radius: number;
  height: number;
  spinPhase: number;
  /** Violent erratic directional jerk state! */
  jerkTimer: number;
  jerkBurstTimer: number;
  jerkVx: number;
  jerkVy: number;
  leanX: number;
}

export interface SweeperHelperState {
  mode: 'hidden' | 'bell' | 'active';
  bellX: number;
  bellY: number;
  bellTimer: number;
  x: number;
  y: number;
  ledgeIndex: number;
  dir: 1 | -1;
  life: number;
  maxLife: number;
  animPhase: number;
}

export type PortalKind = 'cave' | 'icebreaker' | 'siege';

export interface SecretCaveState {
  visible: boolean;
  kind: PortalKind;
  x: number;
  y: number;
  radius: number;
  /** 0 = sealed/buried, 1 = opened with matching tool -> enter side game! */
  sweepProgress: number;
  entered: boolean;
  pulsePhase: number;
}

export interface FloatingPopup {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface BlastRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface LevelDef {
  id: number;
  name: string;
  subtitle: string;
  act: ToneAct;
  actName: string;
  secretHint: string;
  durationSec: number;
  snowRate: number;
  flakeMass: number;
  heavyRatio: number;
  sleetChance: number;
  initialIcePatches: number;
  blizzardFreq: number;
  windStrength: number;
  monsters: {
    gremlinInterval?: number;
    wraithInterval?: number;
    yetiInterval?: number;
    elementalInterval?: number;
  };
  ambientVehicle?: 'bus' | 'car' | 'train';
  allowPlowTruck: boolean;
  unlockedTools: ToolId[];
  unlockMessage?: string;
  ledges: LedgeConfig[];
  dawnFinish?: boolean;
  /** Level 8: requires sweeping the final golden dawn frost with the Broom to finish! */
  broomFinishRequired?: boolean;
}

export interface PointerState {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  speed: number;
  facing: 1 | -1;
  isTouch: boolean;
  down: boolean;
  inside: boolean;
}

export interface ShiftSummary {
  stars: number;
  star1: boolean;
  star2: boolean;
  star3: boolean;
  peakLoadPct: number;
  damageTaken: number;
  combosTriggered: number;
  secretFound: boolean;
  secretLabel: string;
}

export interface HudSnapshot {
  levelId: number;
  levelName: string;
  act: ToneAct;
  actName: string;
  weatherIcon: string;
  weatherLabel: string;
  fallRateTag: string;
  timeRemaining: number;
  loadPct: number;
  icePct: number;
  score: number;
  combo: number;
  hp: number;
  maxHp: number;
  monsterSlowTimer: number;
  snownadoActive: boolean;
  broomFinishActive: boolean;
  broomFinishPct: number;
  feverCharge: number;
  feverActive: boolean;
  feverTimer: number;
  dangerLevel: number;
  zenMode: boolean;
  activeTool: ToolId;
  unlockedTools: ToolId[];
  rcPlowsRemaining: number;
  thermalFuel: number;
  thermalCooldown: number;
  saltSupply: number;
  saltReloadTimer: number;
  plowTruckVisible: boolean;
  plowTruckCooldown: number;
  plowTruckMaxCooldown: number;
  cocoaFlares: number;
  bankWarmth: number;
  canBuyUpgrade: boolean;
  audioUnlocked: boolean;
  audioMuted: boolean;
  musicMuted: boolean;
  secretFound: boolean;
}
