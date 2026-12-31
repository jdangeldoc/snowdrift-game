import type {
  PlayerCosmetics,
  ToolCharmId,
  ToolHandleId,
  ToolTrailId,
  TruckPaintId,
  TruckTopperId,
  VillageUpgradeId,
} from './types';

export interface VillageUpgradeDef {
  id: VillageUpgradeId;
  icon: string;
  name: string;
  cost: number;
  summary: string;
  category: 'village' | 'tool';
}

export const VILLAGE_UPGRADES: VillageUpgradeDef[] = [
  {
    id: 'bakery_hearth',
    icon: '🔥',
    name: 'Bakery Hearth & Glowing Windows',
    cost: 6500,
    summary: 'Relight the Alpine Bakery! Permanently boosts Warmth Points earned by +15%.',
    category: 'village',
  },
  {
    id: 'gilded_broom',
    icon: '🧹',
    name: 'Gilded Broom Bristles',
    cost: 11000,
    summary: 'Artisan brass bristles widen Broom sweep reach by +22% permanently.',
    category: 'tool',
  },
  {
    id: 'glacier_pick',
    icon: '⛏️',
    name: 'Glacier-Edge Cryo Pick',
    cost: 16500,
    summary: 'Upgrades Cryo Ice Pick shatter shockwave from 150px → 215px!',
    category: 'tool',
  },
  {
    id: 'twin_blower',
    icon: '💨',
    name: 'Twin-Jet Air Blower',
    cost: 23000,
    summary: 'Boosts Blower force +25% and triggers Controlled Roof Avalanches faster!',
    category: 'tool',
  },
  {
    id: 'copper_heater',
    icon: '🔥',
    name: 'Copper Hearth Heater',
    cost: 31000,
    summary: 'Extends Heater blazing ON window from 7 seconds → 9 seconds!',
    category: 'tool',
  },
  {
    id: 'festive_square',
    icon: '⛄',
    name: 'Festive Village Square',
    cost: 42000,
    summary: 'Little Sweeper Helper stays 20s (up from 15s) & start every shift with +1 Hot Cocoa Flare!',
    category: 'village',
  },
];

// ============================================================================
// PERSONALIZATION & CUSTOMIZATION SHOP (Tools, Floating Stars & Trucks!)
// ============================================================================

export interface ToolHandleDef {
  id: ToolHandleId;
  name: string;
  cost: number;
  swatch: string;
  accent: string;
  cssFilter: string;
  rainbow?: boolean;
}

export const TOOL_HANDLES: ToolHandleDef[] = [
  { id: 'classic', name: 'Classic Wood', cost: 0, swatch: '#b45309', accent: '#fde68a', cssFilter: 'none' },
  { id: 'candy_red', name: 'Candy Red', cost: 3500, swatch: '#ef4444', accent: '#fecaca', cssFilter: 'hue-rotate(-25deg) saturate(1.45)' },
  { id: 'bubblegum', name: 'Bubblegum Pink', cost: 4800, swatch: '#ec4899', accent: '#fbcfe8', cssFilter: 'hue-rotate(-68deg) saturate(1.5)' },
  { id: 'ocean_blue', name: 'Ocean Blue', cost: 5500, swatch: '#0ea5e9', accent: '#bae6fd', cssFilter: 'hue-rotate(165deg) saturate(1.35)' },
  { id: 'neon_lime', name: 'Neon Lime', cost: 6800, swatch: '#84cc16', accent: '#d9f99d', cssFilter: 'hue-rotate(78deg) saturate(1.55)' },
  { id: 'royal_purple', name: 'Royal Purple', cost: 8500, swatch: '#a855f7', accent: '#e9d5ff', cssFilter: 'hue-rotate(245deg) saturate(1.5)' },
  { id: 'solid_gold', name: 'Solid Gold', cost: 16000, swatch: '#f59e0b', accent: '#fef08a', cssFilter: 'sepia(0.85) saturate(2.3) brightness(1.12)' },
  { id: 'rainbow', name: 'Rainbow Prism', cost: 28000, swatch: 'linear-gradient(135deg,#f43f5e,#f59e0b,#22c55e,#38bdf8,#a855f7)', accent: '#fef08a', cssFilter: 'saturate(1.5)', rainbow: true },
];

export interface ToolTrailDef {
  id: ToolTrailId;
  icon: string;
  name: string;
  cost: number;
  summary: string;
  swatch: string;
}

export const TOOL_TRAILS: ToolTrailDef[] = [
  { id: 'none', icon: '❄️', name: 'Classic Snow', cost: 0, summary: 'Crisp natural snow spray only.', swatch: '#94a3b8' },
  { id: 'gold_stars', icon: '⭐', name: 'Floating Stars', cost: 5000, summary: 'Twinkling golden 5-point stars float off every tool!', swatch: '#fbbf24' },
  { id: 'cozy_hearts', icon: '💖', name: 'Cozy Hearts', cost: 6500, summary: 'Warm pink & rose hearts drift upward as you sweep!', swatch: '#f472b6' },
  { id: 'frost_crystals', icon: '💠', name: 'Frost Crystals', cost: 7500, summary: 'Glittering cyan snowflake crystals shimmer from your tool!', swatch: '#38bdf8' },
  { id: 'rainbow_stars', icon: '🌟', name: 'Rainbow Stars', cost: 12000, summary: 'Colorful rainbow star confetti trails behind every move!', swatch: 'linear-gradient(135deg,#f43f5e,#fbbf24,#34d399,#38bdf8,#c084fc)' },
  { id: 'comet_embers', icon: '☄️', name: 'Comet Embers', cost: 14500, summary: 'Glowing shooting-star sparks dance off every sweep!', swatch: '#fb923c' },
];

export interface ToolCharmDef {
  id: ToolCharmId;
  icon: string;
  name: string;
  cost: number;
  summary: string;
}

export const TOOL_CHARMS: ToolCharmDef[] = [
  { id: 'none', icon: '—', name: 'No Charm', cost: 0, summary: 'Clean classic tool silhouette.' },
  { id: 'ribbon_bow', icon: '🎀', name: 'Winter Ribbon Bow', cost: 4200, summary: 'Ties a festive crimson ribbon bow onto every tool!' },
  { id: 'jingle_bell', icon: '🔔', name: 'Golden Jingle Bell', cost: 6000, summary: 'Hangs a shiny swinging jingle bell on your tool!' },
  { id: 'tiny_crown', icon: '👑', name: 'Tiny Royal Crown', cost: 10500, summary: 'Crowns every shovel, broom & blower with a golden crown!' },
  { id: 'lightning_crest', icon: '⚡', name: 'Storm Bolt Crest', cost: 13500, summary: 'Crackling electric bolt badge perched on your tool!' },
];

export interface TruckPaintDef {
  id: TruckPaintId;
  icon: string;
  name: string;
  cost: number;
  swatch: string;
  stripe: string;
  cssFilter: string;
  rainbow?: boolean;
}

export const TRUCK_PAINTS: TruckPaintDef[] = [
  { id: 'classic', icon: '🚜', name: 'Rescue Yellow', cost: 0, swatch: '#f59e0b', stripe: '#fef08a', cssFilter: 'none' },
  { id: 'fire_red', icon: '🚒', name: 'Fire Engine Red', cost: 6000, swatch: '#dc2626', stripe: '#fef08a', cssFilter: 'hue-rotate(-36deg) saturate(1.55)' },
  { id: 'arctic_shark', icon: '🦈', name: 'Arctic Shark Blue', cost: 7500, swatch: '#0284c7', stripe: '#e0f2fe', cssFilter: 'hue-rotate(175deg) saturate(1.35)' },
  { id: 'forest_camo', icon: '🌲', name: 'Piney Forest Green', cost: 8500, swatch: '#16a34a', stripe: '#bbf7d0', cssFilter: 'hue-rotate(85deg) saturate(1.25)' },
  { id: 'unicorn_pink', icon: '🦄', name: 'Unicorn Bubblegum', cost: 10000, swatch: '#ec4899', stripe: '#fbcfe8', cssFilter: 'hue-rotate(-80deg) saturate(1.5) brightness(1.08)' },
  { id: 'midnight_gold', icon: '✨', name: 'Midnight & Gold', cost: 18000, swatch: '#1e293b', stripe: '#fbbf24', cssFilter: 'brightness(0.75) contrast(1.28) saturate(1.3)' },
  { id: 'candy_rainbow', icon: '🌈', name: 'Turbo Rainbow', cost: 30000, swatch: 'linear-gradient(135deg,#f43f5e,#f59e0b,#22c55e,#38bdf8,#a855f7)', stripe: '#ffffff', cssFilter: 'saturate(1.6)', rainbow: true },
];

export interface TruckTopperDef {
  id: TruckTopperId;
  icon: string;
  name: string;
  cost: number;
  summary: string;
}

export const TRUCK_TOPPERS: TruckTopperDef[] = [
  { id: 'classic', icon: '🚨', name: 'Amber Beacon', cost: 0, summary: 'Standard flashing snowplow beacon.' },
  { id: 'reindeer_antlers', icon: '🦌', name: 'Reindeer Antlers', cost: 6500, summary: 'Mounts festive antlers on the cab & a glowing red nose on the grille!' },
  { id: 'racing_flames', icon: '🔥', name: 'Racing Flames & Flag', cost: 9500, summary: 'Blazing exhaust flames + fluttering racing flag on your trucks!' },
  { id: 'giant_crown', icon: '👑', name: 'Giant Truck Crown', cost: 13000, summary: 'Bolts a gleaming golden crown onto the Heavy Plow & RC Plows!' },
  { id: 'shooting_star', icon: '🌠', name: 'Shooting Star Booster', cost: 17500, summary: 'Launches sparkling rainbow star rockets from your trucks!' },
];

export function createDefaultCosmetics(): PlayerCosmetics {
  return {
    ownedHandles: ['classic'],
    equippedHandle: 'classic',
    ownedTrails: ['none'],
    equippedTrail: 'none',
    ownedCharms: ['none'],
    equippedCharm: 'none',
    ownedTruckPaints: ['classic'],
    equippedTruckPaint: 'classic',
    ownedTruckToppers: ['classic'],
    equippedTruckTopper: 'classic',
    truckName: '',
  };
}

export function getToolHandleDef(id: ToolHandleId): ToolHandleDef {
  return TOOL_HANDLES.find((h) => h.id === id) ?? TOOL_HANDLES[0];
}

export function getTruckPaintDef(id: TruckPaintId): TruckPaintDef {
  return TRUCK_PAINTS.find((p) => p.id === id) ?? TRUCK_PAINTS[0];
}

export interface SnowglobeDef {
  id: string;
  icon: string;
  name: string;
  unlockRule: string;
  skyTop: string;
  skyBot: string;
  accent: string;
}

export const SNOWGLOBES: SnowglobeDef[] = [
  {
    id: 'quiet_window',
    icon: '🏠',
    name: 'Amber Twilight Window',
    unlockRule: 'Clear Level 1 (Quiet Window)',
    skyTop: '#161b2e',
    skyBot: '#3d2a33',
    accent: '#fbbf24',
  },
  {
    id: 'cool_snowman',
    icon: '🕶️',
    name: 'Cool Shades Snowman',
    unlockRule: 'Cheer a Snowman 4 times until he puts on aviator shades',
    skyTop: '#0d1e34',
    skyBot: '#1d4468',
    accent: '#38bdf8',
  },
  {
    id: 'secret_cabin',
    icon: '🕳️',
    name: 'Secret Country Cabin',
    unlockRule: 'Uncover & enter the Secret Cave with your Broom',
    skyTop: '#2a1440',
    skyBot: '#c9624a',
    accent: '#f59e0b',
  },
  {
    id: 'steam_alchemist',
    icon: '💨',
    name: 'Flash Steam Alchemist',
    unlockRule: 'Trigger a Salt + Heater Flash Steam Blast',
    skyTop: '#0c233a',
    skyBot: '#164e63',
    accent: '#7dd3fc',
  },
  {
    id: 'avalanche_master',
    icon: '🏔️',
    name: 'Roof Avalanche Ace',
    unlockRule: 'Blast snow off an upper roof to trigger a Controlled Roof Avalanche',
    skyTop: '#1e1b4b',
    skyBot: '#4338ca',
    accent: '#e0e7ff',
  },
  {
    id: 'storm_tamer',
    icon: '🌈',
    name: 'Frost-Bow Storm Tamer',
    unlockRule: 'Clear all roofs clean during a raging Blizzard to summon a Winter Frost-Bow!',
    skyTop: '#071124',
    skyBot: '#134e4a',
    accent: '#2dd4bf',
  },
  {
    id: 'dynamite_ace',
    icon: '🧨',
    name: 'Avalanche Blaster',
    unlockRule: 'Clear the alpine highway in Dynamite Avalanche Blaster',
    skyTop: '#2b1542',
    skyBot: '#c95c48',
    accent: '#f97316',
  },
  {
    id: 'train_conductor',
    icon: '🚂',
    name: 'Blizzard Express Ace',
    unlockRule: 'Guide the steam train safely to Summit Station in Blizzard Train Express',
    skyTop: '#0c1b33',
    skyBot: '#1e3a5f',
    accent: '#facc15',
  },
  {
    id: 'fort_defender',
    icon: '🏰',
    name: 'Cocoa Fort Champion',
    unlockRule: 'Defend the Cozy Cocoa Fort for 45s in Snowball Fort Siege',
    skyTop: '#172554',
    skyBot: '#312e81',
    accent: '#60a5fa',
  },
  {
    id: 'arctic_captain',
    icon: '🚢',
    name: 'Arctic Ice-Breaker',
    unlockRule: 'Rescue all 5 frozen sailboats in Frozen Harbor Ice-Breaker',
    skyTop: '#082f49',
    skyBot: '#155e75',
    accent: '#38bdf8',
  },
  {
    id: 'velvet_shaver',
    icon: '💜',
    name: 'Velvet Violet Shaver',
    unlockRule: 'Clear Level 17 (Deep Violet Drift) in Piney Creek Country!',
    skyTop: '#1e1038',
    skyBot: '#581c87',
    accent: '#d8b4fe',
  },
  {
    id: 'country_pond',
    icon: '🏡',
    name: 'Piney Creek Cabin',
    unlockRule: 'Shelter inside the Small Country Cabin during an Extreme Storm Squall!',
    skyTop: '#0f2936',
    skyBot: '#1e4e4a',
    accent: '#fbbf24',
  },
];
