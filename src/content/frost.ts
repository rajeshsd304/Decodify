import { registerEntity } from '@/core/Registry';
import { Bird } from '@/entities/frost/Bird';
import { Bomb } from '@/entities/frost/Bomb';
import { Checkpoint } from '@/entities/frost/Checkpoint';
import { IceCactus } from '@/entities/frost/IceCactus';
import { Cocoa, ShieldBubble } from '@/entities/frost/Pickups';

/**
 * Frost content used by Level 1-3. Registered like the built-ins, so any level
 * can use these types; the pickups and checkpoints need a level with
 * `features` (they live in the extension groups).
 */

registerEntity('hazard.cactus', (scene, spec) => new IceCactus(scene, spec.x, spec.y, Number(spec.height ?? 2)));

registerEntity('hazard.bomb', (scene, spec) => new Bomb(scene, spec.x, spec.y, {
  trigger: spec.trigger === undefined ? undefined : Number(spec.trigger),
}));

registerEntity('enemy.bird', (scene, spec) => new Bird(scene, spec.x, spec.y, {
  range: spec.range === undefined ? undefined : Number(spec.range),
  mode: spec.mode === 'bomber' ? 'bomber' : 'swoop',
  speed: spec.speed === undefined ? undefined : Number(spec.speed),
}));

registerEntity('pickup.cocoa', (scene, spec) => new Cocoa(scene, spec.x, spec.y, Number(spec.amount ?? 30)));

registerEntity('pickup.bubble', (scene, spec) => new ShieldBubble(scene, spec.x, spec.y, Number(spec.seconds ?? 8)));

registerEntity('checkpoint', (scene, spec) => new Checkpoint(scene, spec.x, spec.y));
