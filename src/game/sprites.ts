export type SpriteKey =
  | 'monster_gremlin'
  | 'monster_wraith'
  | 'monster_yeti'
  | 'monster_elemental'
  | 'tool_rake'
  | 'tool_shovel'
  | 'tool_salt'
  | 'tool_pick'
  | 'tool_blower'
  | 'tool_rcplow'
  | 'tool_thermal'
  | 'plow_truck'
  | 'bonus_camp_friends'
  | 'bonus_cocoa_girl'
  | 'prop_pine'
  | 'bg_piney_creek'
  | 'prop_country_cabin'
  | 'prop_realistic_pine';

const SPRITE_PATHS: Record<SpriteKey, string> = {
  monster_gremlin: './sprites/monster_gremlin.png',
  monster_wraith: './sprites/monster_wraith.png',
  monster_yeti: './sprites/monster_yeti.png',
  monster_elemental: './sprites/monster_elemental.png',
  tool_rake: './sprites/tool_rake.png',
  tool_shovel: './sprites/tool_shovel.png',
  tool_salt: './sprites/tool_salt.png',
  tool_pick: './sprites/tool_pick.png',
  tool_blower: './sprites/tool_blower.png',
  tool_rcplow: './sprites/tool_rcplow.png',
  tool_thermal: './sprites/tool_thermal.png',
  plow_truck: './sprites/plow_truck.png',
  bonus_camp_friends: './sprites/bonus_camp_friends.png',
  bonus_cocoa_girl: './sprites/bonus_cocoa_girl.png',
  prop_pine: './sprites/prop_pine.png',
  bg_piney_creek: './sprites/bg_piney_creek.jpg',
  prop_country_cabin: './sprites/prop_country_cabin.png',
  prop_realistic_pine: './sprites/prop_realistic_pine.png',
};

export class SpriteBank {
  private images = new Map<SpriteKey, HTMLImageElement>();

  constructor() {
    (Object.keys(SPRITE_PATHS) as SpriteKey[]).forEach((key) => {
      const img = new Image();
      img.src = SPRITE_PATHS[key];
      this.images.set(key, img);
    });
  }

  get(key: SpriteKey): HTMLImageElement | null {
    const img = this.images.get(key);
    if (!img || !img.complete || img.naturalWidth === 0) return null;
    return img;
  }
}
