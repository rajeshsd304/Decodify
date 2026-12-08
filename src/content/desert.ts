import { registerEntity } from '@/core/Registry';
import { EvilKing } from '@/entities/boss/EvilKing';
import { Dragon } from '@/entities/companion/Dragon';
import { CollapsingBridge } from '@/entities/level4/CollapsingBridge';
import { MagicCarpet } from '@/entities/level4/MagicCarpet';
import { Raider } from '@/entities/level4/Raider';

/**
 * Level 1-4 content: the Evil King, Ember the dragon, the collapsing bridge,
 * its raiders and the magic carpet. The king, Ember and the set pieces need a
 * level with `features` (they register with LevelExtensions).
 */

registerEntity('boss.king', (scene, spec) => new EvilKing(scene, spec.x, spec.y, Number(spec.hp ?? 60)));

registerEntity('companion.dragon', (scene, spec) => new Dragon(scene, spec.x, spec.y));

registerEntity('enemy.raider', (scene, spec) => new Raider(scene, spec.x, spec.y));

registerEntity('bridge.collapsing', (scene, spec) => {
  const bridge = new CollapsingBridge(scene, spec.x, spec.y, Number(spec.length ?? 20), {
    speed: spec.speed === undefined ? undefined : Number(spec.speed),
    lag: spec.lag === undefined ? undefined : Number(spec.lag),
    delay: spec.delay === undefined ? undefined : Number(spec.delay),
  });
  // The registry expects a game object; the bridge's rope graphics stands in.
  return bridge.handle;
});

registerEntity('carpet.magic', (scene, spec) => {
  const carpet = new MagicCarpet(scene, spec.x, spec.y, {
    toX: Number(spec.toX),
    top: Number(spec.top ?? 4),
    bottom: Number(spec.bottom ?? 12),
    speed: spec.speed === undefined ? undefined : Number(spec.speed),
  });
  return carpet.handle;
});
