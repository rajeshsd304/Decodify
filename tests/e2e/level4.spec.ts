import { expect, test, type Page } from '@playwright/test';

type W = { __DECODIFY__?: any };

async function startLevel4(page: Page): Promise<void> {
  await page.evaluate(() => {
    const game = (window as W).__DECODIFY__;
    game.scene.getScenes(true).forEach((s: any) => game.scene.stop(s.sys.settings.key));
    game.scene.start('Game', { levelId: '1-4' });
  });
  await page.waitForFunction(() => {
    const game = (window as W).__DECODIFY__;
    return game.scene.isActive('Hud') && game.scene.getScene('Game')?.levelDef?.id === '1-4';
  });
  await page.waitForTimeout(300);
}

const hero = (page: Page) =>
  page.evaluate(() => {
    const p = (window as W).__DECODIFY__.scene.getScene('Game').player;
    return { x: p.x, y: p.y, dead: p.dead, gravity: p.body.allowGravity, grounded: p.body.blocked.down };
  });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => (window as W).__DECODIFY__?.scene.isActive('Title'));
  await page.evaluate(() => localStorage.clear());
});

test('1-4 bridge: forward only, and it collapses under a hero who stops', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startLevel4(page);
  await page.evaluate(() => {
    const s = (window as W).__DECODIFY__.scene.getScene('Game');
    s.player.body.reset(17 * 32, 14 * 32);
  });
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(600);
  await page.keyboard.up('ArrowRight');
  const before = await hero(page);
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(700);
  await page.keyboard.up('ArrowLeft');
  expect((await hero(page)).x).toBeGreaterThanOrEqual(before.x - 1);

  // Standing still: the collapse front reaches the hero, who falls and loses a life.
  await page.waitForFunction(() => (window as W).__DECODIFY__.scene.getScene('Game').player.dead, null, {
    timeout: 15_000,
  });
  await page.waitForFunction(() => {
    const game = (window as W).__DECODIFY__;
    return game.scene.isActive('Game') && !game.scene.getScene('Game').player.dead;
  });
  const lives = await page.evaluate(() => (window as W).__DECODIFY__.scene.getScene('Hud').livesText.text);
  expect(lives).toBe('♥♥♡');
  expect(errors).toEqual([]);
});

test('1-4 magic carpet: carries the hero, shows a timer, protects from spikes, lands safely', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await startLevel4(page);
  await page.evaluate(() => {
    const s = (window as W).__DECODIFY__.scene.getScene('Game');
    s.player.body.reset(56 * 32, 14 * 32);
  });
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(500);
  await page.keyboard.up('ArrowRight');
  await page.waitForTimeout(900);
  const riding = await hero(page);
  expect(riding.gravity).toBe(false);
  const meter = await page.evaluate(() =>
    (window as W).__DECODIFY__.scene
      .getScene('Hud')
      .children.list.filter((o: any) => o.type === 'Container' && o.visible)
      .flatMap((c: any) => c.list.filter((t: any) => t.type === 'Text').map((t: any) => t.text)),
  );
  expect(meter.join(' ')).toContain('MAGIC CARPET');

  // Dive into the spike basin: the carpet keeps the hero safe.
  await page.keyboard.down('ArrowDown');
  await page.waitForTimeout(1500);
  await page.keyboard.up('ArrowDown');
  expect((await hero(page)).dead).toBe(false);

  await page.waitForFunction(
    () => {
      const p = (window as W).__DECODIFY__.scene.getScene('Game').player;
      return p.body.allowGravity && p.body.blocked.down && p.x > 96 * 32;
    },
    null,
    { timeout: 12_000 },
  );
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(400);
  await page.keyboard.up('ArrowRight');
  const after = await hero(page);
  expect(after.dead).toBe(false);
  expect(after.x).toBeGreaterThan(98 * 32);
  expect(errors).toEqual([]);
});

test('1-4 Evil King: needs all three weapons, then victory and the ending', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await startLevel4(page);
  const start = await page.evaluate(() => {
    const s = (window as W).__DECODIFY__.scene.getScene('Game');
    return { goal: s.level.goal.body.enable, loadout: s.ext.weapons.loadout };
  });
  expect(start).toEqual({ goal: false, loadout: ['sword', 'bow', 'staff'] });

  await page.evaluate(() => {
    const s = (window as W).__DECODIFY__.scene.getScene('Game');
    s.player.hurt = () => false; // the test watches the rules, not the dodging
    s.player.body.reset(110 * 32, 14 * 32);
  });
  await page.waitForFunction(() => (window as W).__DECODIFY__.scene.getScene('Game').ext.boss.mode === 'idle');

  // Outside an opening the sword glances off.
  const glance = await page.evaluate(() => (window as W).__DECODIFY__.scene.getScene('Game').ext.boss.takeWeaponHit('sword'));
  expect(glance).toBe('glance');

  const seen = new Set<string>();
  let rotation = 0;
  const plan = ['sword', 'sword', 'staff', 'sword', 'sword', 'bow', 'staff'];
  await expect
    .poll(
      async () => {
        const result = await page.evaluate(
          ([planned]) => {
            const s = (window as W).__DECODIFY__.scene.getScene('Game');
            const k = s.ext.boss;
            const w = s.ext.weapons;
            const p = s.player;
            if (k.defeated) return { defeated: true, outcome: '', used: false };
            const arena = s.ext.arena;
            const side = k.x - arena.left > 300 ? -1 : 1;
            let weapon: string | null = null;
            let x = k.x;
            let y = k.y - 20;
            if (k.warded) {
              weapon = 'staff';
              x = k.x + side * 200;
            } else if (k.gemLit) {
              weapon = 'bow';
              x = k.x + side * 240;
              y = k.gemPos.y + 4;
            } else if (k.vulnerable) {
              weapon = planned;
              x = k.x + side * (weapon === 'sword' ? 50 : 200);
            }
            if (!weapon) return { defeated: false, outcome: '', used: false };
            p.body.reset(x, y);
            p.facing = -side;
            w.select(weapon);
            const before = w.readyAt[weapon];
            w.attack();
            return { defeated: false, outcome: k.warded ? 'ward' : weapon, used: w.readyAt[weapon] !== before && k.vulnerable };
          },
          [plan[rotation % plan.length]],
        );
        if (result.used) rotation++;
        if (result.outcome) seen.add(result.outcome);
        return result.defeated;
      },
      { timeout: 150_000, intervals: [110] },
    )
    .toBe(true);
  expect([...seen]).toEqual(expect.arrayContaining(['sword', 'bow', 'staff']));

  // Victory: attacks stop, the banner shows once, then the exit beacon.
  await page.waitForFunction(() =>
    (window as W).__DECODIFY__.scene
      .getScene('Game')
      .children.list.some((o: any) => o.type === 'Text' && o.text === 'THE EVIL KING HAS BEEN DEFEATED!'),
  );
  expect(
    await page.evaluate(() => (window as W).__DECODIFY__.scene.getScene('Game').ext.groups.bossHazards.getChildren().length),
  ).toBe(0);
  await page.waitForFunction(() => (window as W).__DECODIFY__.scene.getScene('Game').level.goal.body?.enable, null, {
    timeout: 10_000,
  });
  await page.evaluate(() => {
    const s = (window as W).__DECODIFY__.scene.getScene('Game');
    s.player.body.reset(s.level.goal.x, s.level.goal.y - 30);
  });
  await page.waitForFunction(() => (window as W).__DECODIFY__.scene.isActive('Ending'), null, { timeout: 10_000 });
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => (window as W).__DECODIFY__.scene.isActive('Title'));
  expect(errors).toEqual([]);
});
