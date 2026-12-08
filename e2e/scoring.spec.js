// Live score page: the umpire records points and the scoreboard follows the tennis rules.
const { test, expect } = require('@playwright/test');
const { TestData } = require('./helpers');

// Every point is saved to the database (about 2 seconds each on Neon), so give these tests more time.
test.setTimeout(90_000);

let data;
test.beforeEach(({ request }) => { data = new TestData(request); });
test.afterEach(() => data.cleanUp());

// Helpers to read the broadcast scoreboard
const rows = (page) => page.locator('.broadcast .bc-row');
const points = (page, n) => rows(page).nth(n).locator('.bc-points');
const currentSetGames = (page, n) => rows(page).nth(n).locator('.bc-set').last();
const strip = (page) => page.locator('.broadcast .bc-strip');

async function setUp(page) {
  const p1 = await data.player('Server');
  const p2 = await data.player('Returner');
  const match = await data.match(p1, p2);
  await page.goto(`/score.html?id=${match.id}`);
  await expect(page.locator('.broadcast')).toContainText(p1.name);

  // Click "Point" and wait until the server has saved it before the next click.
  // (Waiting for the button to switch back on isn't enough: the page's 3-second refresh
  // switches it back on while a point is still saving.)
  const win = async (player, times = 1) => {
    const button = page.locator(player === 1 ? '#point1' : '#point2');
    for (let i = 0; i < times; i++) {
      const saved = page.waitForResponse((res) => res.url().endsWith(`/api/matches/${match.id}/point`));
      await button.click();
      expect((await saved).ok()).toBeTruthy();
    }
  };
  return { p1, p2, match, win };
}

test('a new match shows "Not started" and asks who serves first', async ({ page }) => {
  const { p1, p2 } = await setUp(page);

  await expect(page.locator('.broadcast')).toContainText('Not started');
  await expect(page.locator('#serve-choice')).toBeVisible();
  await expect(page.locator('#point1')).toHaveText(`Point ${p1.name}`);
  await expect(page.locator('#point2')).toHaveText(`Point ${p2.name}`);
  await expect(page.locator('#undo')).toBeDisabled();
});

test('points count 15, 30, 40 and the match goes live', async ({ page }) => {
  const { win } = await setUp(page);

  await win(1);
  await expect(page.locator('.broadcast')).toContainText('Live');
  await expect(page.locator('#serve-choice')).toBeHidden();
  await expect(points(page, 0)).toHaveText('15');
  await expect(points(page, 1)).toHaveText('0');

  await win(1);
  await expect(points(page, 0)).toHaveText('30');
  await win(2);
  await expect(points(page, 1)).toHaveText('15');
  await win(1);
  await expect(points(page, 0)).toHaveText('40');
});

test('deuce, advantage, and undo back to deuce', async ({ page }) => {
  const { p1, win } = await setUp(page);

  await win(1, 3);
  await win(2, 3);
  await expect(strip(page)).toHaveText('Deuce');

  await win(1);
  await expect(points(page, 0)).toHaveText('AD');
  await expect(strip(page)).toHaveText(`Advantage · ${p1.name}`);

  const undone = page.waitForResponse((res) => res.url().endsWith('/undo'));
  await page.locator('#undo').click();
  await undone;
  await expect(strip(page)).toHaveText('Deuce');
  await expect(points(page, 0)).toHaveText('40');
});

test('winning four points wins the game', async ({ page }) => {
  const { win } = await setUp(page);

  await win(1, 4);
  await expect(currentSetGames(page, 0)).toHaveText('1');
  await expect(currentSetGames(page, 1)).toHaveText('0');
  await expect(points(page, 0)).toHaveText('0');
  await expect(points(page, 1)).toHaveText('0');
});

test('choosing who serves first moves the serve dot', async ({ page }) => {
  const { p2 } = await setUp(page);

  await page.locator('#serve2').click();
  await expect(rows(page).nth(1).locator('.bc-serve')).toHaveClass(/on/);
  await expect(page.locator('#serve2')).not.toHaveClass(/secondary/);
  await expect(page.locator('#serve2')).toHaveText(p2.name);
});

test('a finished match shows the winner and locks the point buttons', async ({ page, request }) => {
  test.setTimeout(240_000); // 48 points at ~2 seconds each
  const { p1, match } = await setUp(page);

  // Player 1 wins 6-0 6-0 (48 points). Sent straight to the API so the test stays quick.
  for (let i = 0; i < 48; i++) {
    const res = await request.post(`/api/matches/${match.id}/point`, { data: { player: 1 } });
    expect(res.ok()).toBeTruthy();
  }
  await page.reload();

  await expect(page.locator('.broadcast')).toContainText('Completed');
  await expect(rows(page).nth(0)).toHaveClass(/winner/);
  await expect(rows(page).nth(0)).toContainText(p1.name);
  await expect(rows(page).nth(0).locator('.bc-set')).toHaveText(['6', '6']);
  await expect(page.locator('#point1')).toBeDisabled();
  await expect(page.locator('#point2')).toBeDisabled();

  // The server refuses more points too
  const extra = await request.post(`/api/matches/${match.id}/point`, { data: { player: 2 } });
  expect(extra.status()).toBe(400);
});

// ---------- Lost points (bug fixed December 2026) ----------

test('the point buttons stay off while a point is saving, even when the page refreshes', async ({ page }) => {
  const { match } = await setUp(page);

  // Make saving a point take 5 seconds: longer than the page's 3-second auto-refresh
  await page.route(`**/api/matches/${match.id}/point`, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 5000));
    await route.continue();
  });

  const saved = page.waitForResponse((res) => res.url().endsWith(`/api/matches/${match.id}/point`));
  await page.locator('#point1').click();
  await expect(page.locator('#point1')).toBeDisabled();

  // Wait past a refresh: the buttons must still be off, so no second point can be sent
  await page.waitForTimeout(3500);
  await expect(page.locator('#point1')).toBeDisabled();
  await expect(page.locator('#point2')).toBeDisabled();

  await saved;
  await expect(page.locator('#point1')).toBeEnabled();
  await expect(points(page, 0)).toHaveText('15');
});

test('points sent at the same moment are never lost', async ({ request }) => {
  const p1 = await data.player('Race1');
  const p2 = await data.player('Race2');
  const match = await data.match(p1, p2);

  // Fire 4 points at once, like a frantic double-click or two umpires scoring the same match
  const responses = await Promise.all(
    [1, 2, 1, 2].map((player) => request.post(`/api/matches/${match.id}/point`, { data: { player } })),
  );
  const saved = responses.filter((res) => res.ok()).length;

  // Each point is either saved, or refused with "score changed" (409). None silently vanish.
  for (const res of responses) expect([200, 409]).toContain(res.status());
  expect(saved).toBeGreaterThanOrEqual(1);

  const final = await (await request.get(`/api/matches/${match.id}`)).json();
  expect(final.pointLog).toHaveLength(saved);
});
