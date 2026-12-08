import { expect, test } from '@playwright/test';

/** Level 1-3 "Frostfall Pass": boots clean, shows the health HUD, and can be completed. */
test('1-3 boots with health HUD and completes to the result screen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });

  await page.goto('/');
  await page.waitForFunction(() => (window as { __DECODIFY__?: any }).__DECODIFY__?.scene.isActive('Title'));
  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    localStorage.clear();
    game.scene.stop('Title');
    game.scene.start('Game', { levelId: '1-3' });
  });
  await page.waitForFunction(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return game.scene.isActive('Hud') && game.scene.getScene('Game')?.levelDef?.id === '1-3';
  });

  const hud = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return game.scene
      .getScene('Hud')
      .children.list.filter((o: any) => o.type === 'Text')
      .map((o: any) => o.text);
  });
  expect(hud).toContain('100%');

  // Run right for a moment on ice, then jump to the goal.
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(500);
  await page.keyboard.up('ArrowRight');
  await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    scene.player.body.reset(scene.level.goal.x, scene.level.goal.y - 30);
  });
  await page.waitForFunction(() => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.isActive('Result'), null, {
    timeout: 8000,
  });
  const unlocked = await page.evaluate(() => JSON.parse(localStorage.getItem('decodify.save.v1') ?? '{}').unlocked);
  expect(unlocked).toEqual(expect.arrayContaining(['1-1']));
  expect(errors).toEqual([]);
});
