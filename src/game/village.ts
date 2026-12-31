import type { VillageUpgradeId } from './types';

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
    cost: 1500,
    summary: 'Relight the Alpine Bakery! Permanently boosts Warmth Points earned by +15%.',
    category: 'village',
  },
  {
    id: 'gilded_broom',
    icon: '🧹',
    name: 'Gilded Broom Bristles',
    cost: 2500,
    summary: 'Artisan brass bristles widen Broom sweep reach by +22% permanently.',
    category: 'tool',
  },
  {
    id: 'glacier_pick',
    icon: '⛏️',
    name: 'Glacier-Edge Cryo Pick',
    cost: 3500,
    summary: 'Upgrades Cryo Ice Pick shatter shockwave from 150px → 215px!',
    category: 'tool',
  },
  {
    id: 'twin_blower',
    icon: '💨',
    name: 'Twin-Jet Air Blower',
    cost: 4500,
    summary: 'Boosts Blower force +25% and triggers Controlled Roof Avalanches faster!',
    category: 'tool',
  },
  {
    id: 'copper_heater',
    icon: '🔥',
    name: 'Copper Hearth Heater',
    cost: 6000,
    summary: 'Extends Heater blazing ON window from 7 seconds → 9 seconds!',
    category: 'tool',
  },
  {
    id: 'festive_square',
    icon: '⛄',
    name: 'Festive Village Square',
    cost: 8000,
    summary: 'Little Sweeper Helper stays 20s (up from 15s) & start every shift with +1 Hot Cocoa Flare!',
    category: 'village',
  },
];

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
];
