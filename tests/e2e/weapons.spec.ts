import { expect, test, type Page } from '@playwright/test';

type W = { __DECODIFY__?: any };

async function texts(page: Page, sceneKey: string): Promise<string[]> {
  return page.evaluate((key) => {
    const out: string[] = [];
    const walk = (list: any[]) => {
      for (const o of list) {
        if (o.type === 'Text') out.push(o.text);
        if (o.list) walk(o.list);
      }
    };
    walk((window as W).__DECODIFY__.scene.getScene(key).children.list);
    return out;
  }, sceneKey);
}

async function finishLevel(page: Page, levelId: string): Promise<void> {
  await page.evaluate((id) => {
    const game = (window as W).__DECODIFY__;
    game.scene.getScenes(true).forEach((s: any) => game.scene.stop(s.sys.settings.key));
    game.scene.start('Game', { levelId: id });
  }, levelId);
  await page.waitForFunction(
    (id) => {
      const game = (window as W).__DECODIFY__;
      return game.scene.isActive('Hud') && game.scene.getScene('Game')?.levelDef?.id === id;
    },
    levelId,
  );
  await page.evaluate(() => {
    const s = (window as W).__DECODIFY__.scene.getScene('Game');
    s.player.body.reset(s.level.goal.x, s.level.goal.y - 30);
  });
  await page.waitForFunction(() => (window as W).__DECODIFY__.scene.isActive('Result'));
  await page.waitForTimeout(900);
}

const savedWeapons = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('decodify.save.v1') ?? '{}').weapons ?? []);

test('finishing 1-1, 1-2 and 1-3 awards one weapon each, once, and they reach Level 1-4', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });

  await page.goto('/');
  await page.waitForFunction(() => (window as W).__DECODIFY__?.scene.isActive('Title'));
  await page.evaluate(() => localStorage.clear());

  await finishLevel(page, '1-1');
  expect(await texts(page, 'Result')).toEqual(expect.arrayContaining(['NEW WEAPON!', 'Dawnblade', 'LEVEL COMPLETE']));
  expect(await savedWeapons(page)).toEqual(['sword']);

  // Replaying never awards a duplicate (and shows no reward card).
  await finishLevel(page, '1-1');
  expect(await texts(page, 'Result')).not.toContain('NEW WEAPON!');
  expect(await savedWeapons(page)).toEqual(['sword']);

  await finishLevel(page, '1-2');
  expect(await texts(page, 'Result')).toEqual(expect.arrayContaining(['NEW WEAPON!', 'Echo Bow']));
  await finishLevel(page, '1-3');
  expect(await texts(page, 'Result')).toEqual(expect.arrayContaining(['NEW WEAPON!', 'Frost Staff']));
  expect(await savedWeapons(page)).toEqual(['sword', 'bow', 'staff']);

  // Level Select shows the relics, and the judges' U shortcut still unlocks everything.
  await page.evaluate(() => {
    const game = (window as W).__DECODIFY__;
    game.scene.getScenes(true).forEach((s: any) => game.scene.stop(s.sys.settings.key));
    localStorage.setItem(
      'decodify.save.v1',
      JSON.stringify({ ...JSON.parse(localStorage.getItem('decodify.save.v1') ?? '{}'), unlocked: ['1-1'] }),
    );
    game.scene.start('LevelSelect');
  });
  await page.waitForFunction(() => (window as W).__DECODIFY__.scene.isActive('LevelSelect'));
  expect(await texts(page, 'LevelSelect')).toEqual(expect.arrayContaining(['RELICS', 'Dawnblade', 'Echo Bow', 'Frost Staff']));
  await page.keyboard.press('u');
  await page.waitForTimeout(300);
  const locked = await page.evaluate(() =>
    (window as W).__DECODIFY__.scene.getScene('LevelSelect').cards.map((c: any) => c.locked),
  );
  // (Level Select keeps its old cards across a restart, so check every entry.)
  expect(locked.length).toBeGreaterThanOrEqual(4);
  expect(locked.every((l: boolean) => !l)).toBe(true);

  // In Level 1-4 all three are owned (none lent).
  await page.evaluate(() => {
    const game = (window as W).__DECODIFY__;
    game.scene.stop('LevelSelect');
    game.scene.start('Game', { levelId: '1-4' });
  });
  await page.waitForFunction(() => (window as W).__DECODIFY__.scene.getScene('Game')?.ext?.weapons);
  const loadout = await page.evaluate(() => (window as W).__DECODIFY__.scene.getScene('Game').ext.weapons.loadout);
  expect(loadout).toEqual(['sword', 'bow', 'staff']);
  expect(errors).toEqual([]);
});
