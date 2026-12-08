import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

/**
 * Regression guard for Levels 1-1, 1-2 and 1-3.
 *
 * Builds each level and records a structural fingerprint: static bodies,
 * every spawned entity (type, position, body size), physics colliders,
 * tuning numbers, the player class, background layers, and HUD text.
 *
 * The fixture was recorded from the original two-level build. Any change to
 * how those levels are built or played shows up here as a diff.
 *
 * Re-record (only when a change to 1-1/1-2 is intended):
 *   UPDATE_FINGERPRINT=1 npx playwright test regression
 */

const here = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(here, 'fixtures', 'l1-l2-fingerprint.json');

async function fingerprint(page: Page, levelId: string): Promise<unknown> {
  await page.goto('/');
  await page.waitForFunction(() => (window as { __DECODIFY__?: any }).__DECODIFY__?.scene.isActive('Title'));

  await page.evaluate((id) => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    localStorage.clear();
    game.scene.stop('Title');
    game.scene.start('Game', { levelId: id });
  }, levelId);

  await page.waitForFunction(
    (id) => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const scene = game.scene.getScene('Game');
      return game.scene.isActive('Game') && game.scene.isActive('Hud') && scene?.levelDef?.id === id;
    },
    levelId,
    { timeout: 8000 },
  );
  await page.waitForTimeout(150);

  return page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    const hud = game.scene.getScene('Hud');
    const r = (n: number) => Math.round(n);
    const tile = (n: number) => Math.floor(n / 32);

    const bodies = (group: any) =>
      group
        .getChildren()
        .map((o: any) => `${r(o.body.x)},${r(o.body.y)},${r(o.body.width)}x${r(o.body.height)}`)
        .sort();

    const entities = (group: any, moving: boolean) =>
      group
        .getChildren()
        .map((o: any) =>
          [
            o.texture?.key,
            moving ? 'moving' : `${r(o.x)},${tile(o.y)}`,
            `${r(o.body?.width ?? 0)}x${r(o.body?.height ?? 0)}`,
            o.points ?? '',
            o.speed ?? '',
          ].join('|'),
        )
        .sort();

    const g = scene.groups;
    return {
      level: scene.levelDef.id,
      size: [scene.level.widthPx, scene.level.heightPx],
      gravity: scene.physics.world.gravity.y,
      solids: bodies(scene.level.solids),
      oneways: bodies(scene.level.oneways),
      groupKeys: Object.keys(g).sort(),
      coins: entities(g.coins, false),
      enemies: entities(g.enemies, true),
      enemyCount: g.enemies.getChildren().length,
      npcs: entities(g.npcs, false),
      springs: entities(g.springs, false),
      hazards: entities(g.hazards, false),
      platforms: g.platforms.getChildren().length,
      goal: scene.level.goal ? [r(scene.level.goal.x), r(scene.level.goal.y)] : null,
      colliders: scene.physics.world.colliders
        .getActive()
        .map((c: any) => `${c.overlapOnly ? 'overlap' : 'collide'}`)
        .join(','),
      player: {
        // Method set of the player's class: a subclass (e.g. IcePlayer) changes it.
        methods: Object.getOwnPropertyNames(Object.getPrototypeOf(scene.player)).sort().join(','),
        texture: scene.player.texture.key,
        body: [scene.player.body.width, scene.player.body.height],
        tileX: tile(scene.player.x),
      },
      camera: {
        bounds: [scene.cameras.main.getBounds().width, scene.cameras.main.getBounds().height],
        deadzone: [scene.cameras.main.deadzone?.width, scene.cameras.main.deadzone?.height],
        lerp: [scene.cameras.main.lerp.x, scene.cameras.main.lerp.y],
      },
      background: scene.children.list
        .filter((o: any) => o.depth < 0)
        .map((o: any) => `${o.type}@${o.depth}/${o.scrollFactorX}`),
      hudText: hud.children.list
        .filter((o: any) => o.type === 'Text')
        .map((o: any) => o.text)
        .filter((t: string) => t !== ''),
      hudObjects: hud.children.list.length,
    };
  });
}

for (const levelId of ['1-1', '1-2', '1-3']) {
  test(`level ${levelId} is built exactly as the original`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    const actual = await fingerprint(page, levelId);

    const fixtures: Record<string, unknown> = existsSync(FIXTURE)
      ? JSON.parse(readFileSync(FIXTURE, 'utf8'))
      : {};

    if (process.env.UPDATE_FINGERPRINT) {
      fixtures[levelId] = actual;
      mkdirSync(dirname(FIXTURE), { recursive: true });
      writeFileSync(FIXTURE, JSON.stringify(fixtures, null, 2) + '\n');
    } else {
      expect(actual).toEqual(fixtures[levelId]);
    }
    expect(errors).toEqual([]);
  });
}
